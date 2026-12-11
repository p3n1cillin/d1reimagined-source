// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - the facts of this PC and Windows' crash records of our programs (see diag_win.h). The text formats and the rules
// about which records count are d1l/diag.h (unit tested); this file only reads Windows. Never read here: the computer name, the user
// name, e-mail, serial numbers, network addresses, installed programs, window titles.
#include "diag_win.h"

#include <dxgi.h>
#include <intrin.h>
#include <winevt.h>

#include <algorithm>
#include <cctype>
#include <chrono>
#include <condition_variable>
#include <cstdio>
#include <cstring>
#include <cwctype>
#include <filesystem>
#include <mutex>
#include <thread>

#include "d1l/diag.h"
#include "d1l/session.h"
#include "win_util.h"

namespace d1_diag {

namespace fs = std::filesystem;
using d1lw::narrow;
using d1lw::widen;

namespace {

std::string errorText(const char* what, DWORD error) { return std::string(what) + " (Windows error " + std::to_string(error) + ")"; }

// A text value of the registry ("" when missing).
std::wstring regText(HKEY root, const std::wstring& sub, const wchar_t* name) {
    DWORD size = 0;
    if (RegGetValueW(root, sub.c_str(), name, RRF_RT_REG_SZ, nullptr, nullptr, &size) != ERROR_SUCCESS || size < sizeof(wchar_t)) return {};
    std::wstring v(size / sizeof(wchar_t), L'\0');
    if (RegGetValueW(root, sub.c_str(), name, RRF_RT_REG_SZ, nullptr, v.data(), &size) != ERROR_SUCCESS) return {};
    while (!v.empty() && v.back() == L'\0') v.pop_back();
    return v;
}

bool regNumber(HKEY root, const std::wstring& sub, const wchar_t* name, DWORD& out) {
    DWORD size = sizeof out;
    return RegGetValueW(root, sub.c_str(), name, RRF_RT_REG_DWORD, nullptr, &out, &size) == ERROR_SUCCESS;
}

std::string trimmed(std::string s) {
    while (!s.empty() && (s.back() == ' ' || s.back() == '\t')) s.pop_back();
    size_t i = 0;
    while (i < s.size() && (s[i] == ' ' || s[i] == '\t')) ++i;
    return s.substr(i);
}

std::string hex4(unsigned v) {
    char buf[16];
    std::snprintf(buf, sizeof buf, "%04X", v & 0xFFFFu);
    return buf;
}

// A small file as bytes, but never an online-only one (opening it would make Windows download it): "" for those and for a missing file.
std::string readLocalFile(const std::wstring& path) { return d1l::mayOpenForReport(GetFileAttributesW(path.c_str())) ? d1lw::readFile(path) : std::string(); }

// The file version "a.b.c.d" of a file, or false.
bool fileVersion(const std::wstring& path, std::string& out) {
    if (!d1l::mayOpenForReport(GetFileAttributesW(path.c_str()))) return false;  // missing, or online-only: never opened
    DWORD ignored = 0;
    const DWORD n = GetFileVersionInfoSizeW(path.c_str(), &ignored);
    if (n == 0) return false;
    std::vector<char> buf(n);
    if (!GetFileVersionInfoW(path.c_str(), 0, n, buf.data())) return false;
    VS_FIXEDFILEINFO* info = nullptr;
    UINT len = 0;
    if (!VerQueryValueW(buf.data(), L"\\", reinterpret_cast<LPVOID*>(&info), &len) || !info || len < sizeof(VS_FIXEDFILEINFO)) return false;
    out = std::to_string(HIWORD(info->dwFileVersionMS)) + "." + std::to_string(LOWORD(info->dwFileVersionMS)) + "." + std::to_string(HIWORD(info->dwFileVersionLS)) + "." +
          std::to_string(LOWORD(info->dwFileVersionLS));
    return true;
}

std::wstring systemFolder() {
    wchar_t buf[MAX_PATH];
    const UINT n = GetSystemDirectoryW(buf, static_cast<UINT>(std::size(buf)));
    return n > 0 && n < std::size(buf) ? std::wstring(buf, n) : std::wstring();
}

d1l::Val windowsVersion() {
    using Fn = LONG(WINAPI*)(PRTL_OSVERSIONINFOW);
    const auto fn = reinterpret_cast<Fn>(reinterpret_cast<void*>(GetProcAddress(GetModuleHandleW(L"ntdll.dll"), "RtlGetVersion")));
    RTL_OSVERSIONINFOW v{};
    v.dwOSVersionInfoSize = sizeof v;
    if (!fn || fn(&v) != 0) return d1l::Val::fail("RtlGetVersion is not available");
    const std::wstring key = L"SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion";
    std::string product = narrow(regText(HKEY_LOCAL_MACHINE, key, L"ProductName"));
    const std::string display = narrow(regText(HKEY_LOCAL_MACHINE, key, L"DisplayVersion"));
    DWORD ubr = 0;
    const bool haveUbr = regNumber(HKEY_LOCAL_MACHINE, key, L"UBR", ubr);
    if (v.dwBuildNumber >= 22000 && product.rfind("Windows 10", 0) == 0) product.replace(0, 10, "Windows 11");  // the registry keeps the old name
    SYSTEM_INFO si{};
    GetNativeSystemInfo(&si);
    const char* arch = si.wProcessorArchitecture == PROCESSOR_ARCHITECTURE_AMD64 ? "x64" : si.wProcessorArchitecture == PROCESSOR_ARCHITECTURE_ARM64 ? "ARM64" : "other architecture";
    std::string t = product.empty() ? std::string("Windows") : product;
    if (!display.empty()) t += " " + display;
    t += " (" + std::to_string(v.dwMajorVersion) + "." + std::to_string(v.dwMinorVersion) + "." + std::to_string(v.dwBuildNumber) + (haveUbr ? "." + std::to_string(ubr) : "") + "), " + arch;
    return d1l::Val::of(t);
}

d1l::Val isElevated() {
    HANDLE token = nullptr;
    if (!OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &token)) return d1l::Val::fail(errorText("the process token could not be opened", GetLastError()));
    TOKEN_ELEVATION e{};
    DWORD n = 0;
    const BOOL ok = GetTokenInformation(token, TokenElevation, &e, sizeof e, &n);
    const DWORD error = GetLastError();
    CloseHandle(token);
    if (!ok) return d1l::Val::fail(errorText("the token's elevation could not be read", error));
    return d1l::Val::of(e.TokenIsElevated ? "yes" : "no");
}

d1l::Val cpuName() {
    std::string name = trimmed(narrow(regText(HKEY_LOCAL_MACHINE, L"HARDWARE\\DESCRIPTION\\System\\CentralProcessor\\0", L"ProcessorNameString")));
    return name.empty() ? d1l::Val::fail("the processor name is not in the registry") : d1l::Val::of(name);
}

d1l::Val cpuCount() {
    DWORD len = 0;
    GetLogicalProcessorInformationEx(RelationProcessorCore, nullptr, &len);
    if (GetLastError() != ERROR_INSUFFICIENT_BUFFER || len == 0) return d1l::Val::fail(errorText("the processor layout could not be read", GetLastError()));
    std::vector<char> buf(len);
    if (!GetLogicalProcessorInformationEx(RelationProcessorCore, reinterpret_cast<PSYSTEM_LOGICAL_PROCESSOR_INFORMATION_EX>(buf.data()), &len)) {
        return d1l::Val::fail(errorText("the processor layout could not be read", GetLastError()));
    }
    int cores = 0;
    for (DWORD off = 0; off < len;) {
        const auto* p = reinterpret_cast<const SYSTEM_LOGICAL_PROCESSOR_INFORMATION_EX*>(buf.data() + off);
        if (p->Size == 0) break;
        ++cores;
        off += p->Size;
    }
    const DWORD threads = GetActiveProcessorCount(ALL_PROCESSOR_GROUPS);
    return d1l::Val::of(std::to_string(cores) + " cores, " + std::to_string(threads) + " threads");
}

d1l::Val cpuFeatures() {
#if defined(_M_X64) || defined(_M_IX86)
    int r[4] = {0, 0, 0, 0};
    __cpuid(r, 0);
    const int maxLeaf = r[0];
    d1l::CpuidBits bits;
    __cpuid(r, 1);
    bits.leaf1Ecx = static_cast<std::uint32_t>(r[2]);
    if (maxLeaf >= 7) {
        __cpuidex(r, 7, 0);
        bits.leaf7Ebx = static_cast<std::uint32_t>(r[1]);
        bits.leaf7 = true;
    }
    // 39 and 40: PF_AVX_INSTRUCTIONS_AVAILABLE and PF_AVX2_INSTRUCTIONS_AVAILABLE (what Windows has switched on, not just what the chip has).
    const char* avx = IsProcessorFeaturePresent(39) ? "yes" : "no";
    const char* avx2 = IsProcessorFeaturePresent(40) ? "yes" : "no";
    return d1l::Val::of(d1l::cpuFeatureText(bits) + "; Windows has AVX switched on: " + avx + ", AVX2: " + avx2);
#else
    return d1l::Val::fail("this build cannot ask the processor (not an x86 build)");
#endif
}

struct RegAdapter {
    std::string description, ven, dev, version, date;
};

// The display adapters of the registry's display class: description, ids, driver version and date.
std::vector<RegAdapter> registryAdapters() {
    std::vector<RegAdapter> out;
    const std::wstring base = L"SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}";
    HKEY k = nullptr;
    if (RegOpenKeyExW(HKEY_LOCAL_MACHINE, base.c_str(), 0, KEY_READ, &k) != ERROR_SUCCESS) return out;
    for (DWORD i = 0; i < 64; ++i) {
        wchar_t name[64];
        DWORD n = static_cast<DWORD>(std::size(name));
        if (RegEnumKeyExW(k, i, name, &n, nullptr, nullptr, nullptr, nullptr) != ERROR_SUCCESS) break;
        if (n != 4 || !iswdigit(name[0])) continue;
        const std::wstring sub = base + L"\\" + name;
        RegAdapter a;
        a.description = narrow(regText(HKEY_LOCAL_MACHINE, sub, L"DriverDesc"));
        a.version = narrow(regText(HKEY_LOCAL_MACHINE, sub, L"DriverVersion"));
        a.date = narrow(regText(HKEY_LOCAL_MACHINE, sub, L"DriverDate"));
        std::string match = narrow(regText(HKEY_LOCAL_MACHINE, sub, L"MatchingDeviceId"));
        for (char& c : match) c = static_cast<char>(std::tolower(static_cast<unsigned char>(c)));
        if (const size_t v = match.find("ven_"); v != std::string::npos && match.size() >= v + 8) a.ven = match.substr(v + 4, 4);
        if (const size_t d = match.find("dev_"); d != std::string::npos && match.size() >= d + 8) a.dev = match.substr(d + 4, 4);
        if (!a.description.empty()) out.push_back(std::move(a));
    }
    RegCloseKey(k);
    return out;
}

std::string upperHex(std::string s) {
    for (char& c : s) c = static_cast<char>(std::toupper(static_cast<unsigned char>(c)));
    return s;
}

void gatherGraphics(d1l::SystemFacts& f) {
    const std::vector<RegAdapter> reg = registryAdapters();
    IDXGIFactory1* factory = nullptr;
    const HRESULT hr = CreateDXGIFactory1(__uuidof(IDXGIFactory1), reinterpret_cast<void**>(&factory));
    if (FAILED(hr) || !factory) {
        f.gpuList = d1l::Val::fail("DXGI could not list the adapters (HRESULT " + d1l::hexCode(static_cast<unsigned long>(hr)) + "); the registry's list follows");
        bool first = true;
        for (const RegAdapter& a : reg) {
            d1l::GpuFacts g;
            g.name = a.description;
            g.vendorId = upperHex(a.ven);
            g.deviceId = upperHex(a.dev);
            g.dedicatedMemory = d1l::Val::fail("DXGI is not available");
            g.driverVersion = a.version;
            g.driverDate = a.date;
            g.main = first;
            first = false;
            f.gpus.push_back(std::move(g));
        }
        return;
    }
    bool mainTaken = false;
    IDXGIAdapter1* adapter = nullptr;
    for (UINT i = 0; factory->EnumAdapters1(i, &adapter) == S_OK; ++i) {
        DXGI_ADAPTER_DESC1 d{};
        if (SUCCEEDED(adapter->GetDesc1(&d))) {
            d1l::GpuFacts g;
            g.name = narrow(d.Description);
            g.vendorId = hex4(d.VendorId);
            g.deviceId = hex4(d.DeviceId);
            g.dedicatedMemory = d1l::Val::of(d1l::formatBytes(d.DedicatedVideoMemory) + ", shared system memory " + d1l::formatBytes(d.SharedSystemMemory));
            const bool software = (d.Flags & DXGI_ADAPTER_FLAG_SOFTWARE) != 0;
            if (software) g.name += " (software adapter)";
            const std::string ven = d1l::hexCode(d.VendorId).substr(6), dev = d1l::hexCode(d.DeviceId).substr(6);  // last 4 hex digits, upper case
            for (const RegAdapter& a : reg) {
                if (!a.ven.empty() && upperHex(a.ven) == ven && upperHex(a.dev) == dev) {
                    g.driverVersion = a.version;
                    g.driverDate = a.date;
                    break;
                }
            }
            if (!software && !mainTaken) {  // DXGI lists the adapter that has the primary display first
                g.main = true;
                mainTaken = true;
            }
            f.gpus.push_back(std::move(g));
        }
        adapter->Release();
        adapter = nullptr;
    }
    factory->Release();
    if (f.gpus.empty()) f.gpuList = d1l::Val::fail("DXGI listed no adapters");
}

BOOL CALLBACK monitorProc(HMONITOR m, HDC, LPRECT, LPARAM param) {
    auto* out = reinterpret_cast<std::vector<std::string>*>(param);
    MONITORINFOEXW mi{};
    mi.cbSize = sizeof mi;
    if (!GetMonitorInfoW(m, &mi)) return TRUE;
    DEVMODEW dm{};
    dm.dmSize = sizeof dm;
    std::string t = std::to_string(mi.rcMonitor.right - mi.rcMonitor.left) + "x" + std::to_string(mi.rcMonitor.bottom - mi.rcMonitor.top);
    if (EnumDisplaySettingsW(mi.szDevice, ENUM_CURRENT_SETTINGS, &dm) && dm.dmDisplayFrequency > 1) t += " at " + std::to_string(dm.dmDisplayFrequency) + " Hz";
    if (mi.dwFlags & MONITORINFOF_PRIMARY) t += " (primary)";
    out->push_back(t);
    return TRUE;
}

// "off, on": Windows' advanced colour (HDR) state of each active display, in Windows' own order; "" when it cannot be read.
std::string hdrStates() {
    UINT32 np = 0, nm = 0;
    if (GetDisplayConfigBufferSizes(QDC_ONLY_ACTIVE_PATHS, &np, &nm) != ERROR_SUCCESS || np == 0) return {};
    std::vector<DISPLAYCONFIG_PATH_INFO> paths(np);
    std::vector<DISPLAYCONFIG_MODE_INFO> modes(nm);
    if (QueryDisplayConfig(QDC_ONLY_ACTIVE_PATHS, &np, paths.data(), &nm, modes.data(), nullptr) != ERROR_SUCCESS) return {};
    std::string out;
    for (UINT32 i = 0; i < np; ++i) {
        DISPLAYCONFIG_GET_ADVANCED_COLOR_INFO info{};
        info.header.type = DISPLAYCONFIG_DEVICE_INFO_GET_ADVANCED_COLOR_INFO;
        info.header.size = sizeof info;
        info.header.adapterId = paths[i].targetInfo.adapterId;
        info.header.id = paths[i].targetInfo.id;
        const bool ok = DisplayConfigGetDeviceInfo(&info.header) == ERROR_SUCCESS;
        out += (out.empty() ? "" : ", ") + std::string(!ok ? "unknown" : info.advancedColorEnabled ? "on" : "off");
    }
    return out;
}

d1l::Val dllVersion(const std::wstring& path) {
    const DWORD attributes = GetFileAttributesW(path.c_str());
    if (attributes == INVALID_FILE_ATTRIBUTES) return d1l::Val::fail("not found");
    // An online-only file is never opened (not even for its version): that would make Windows download it.
    if (!d1l::mayOpenForReport(attributes)) return d1l::Val::fail("online only, not read");
    std::string v;
    return fileVersion(path, v) ? d1l::Val::of(v) : d1l::Val::fail("found, but its version could not be read");
}

std::string driveTypeText(UINT t) {
    switch (t) {
    case DRIVE_FIXED: return "fixed disk";
    case DRIVE_REMOVABLE: return "removable drive";
    case DRIVE_REMOTE: return "network drive";
    case DRIVE_CDROM: return "optical drive";
    case DRIVE_RAMDISK: return "RAM disk";
    default: return "unknown type";
    }
}

std::vector<std::string> oneDriveRoots() {
    std::vector<std::string> roots;
    for (const wchar_t* name : {L"OneDrive", L"OneDriveCommercial", L"OneDriveConsumer"}) {
        if (const std::wstring v = d1lw::envVar(name); !v.empty()) roots.push_back(narrow(v));
    }
    return roots;
}

std::string lowerAscii(std::string s) {
    for (char& c : s) c = static_cast<char>(std::tolower(static_cast<unsigned char>(c)));
    return s;
}

bool wantProgramOrLibrary(const std::string& lowerName) {
    const auto ends = [&](const char* s) { return lowerName.size() > std::strlen(s) && lowerName.compare(lowerName.size() - std::strlen(s), std::strlen(s), s) == 0; };
    return ends(".exe") || ends(".dll");
}

bool wantServerProgram(const std::string& lowerName) {
    return lowerName == "shadps4.exe" || lowerName == "shadnet-server.exe" || (lowerName.rfind("d1-", 0) == 0 && lowerName.size() > 7 && lowerName.compare(lowerName.size() - 4, 4, ".exe") == 0);
}

// Looks at the attributes of files under `dir` (never opens or reads one, so nothing is fetched from a cloud): counts the ones `want`
// accepts and lists the online-only ones. At most `*budget` directory entries in all.
void scanForOnlineOnly(const fs::path& dir, int depth, int maxDepth, int* budget, bool (*want)(const std::string&), int& checked, std::vector<std::string>& online) {
    std::error_code ec;
    for (fs::directory_iterator it(dir, fs::directory_options::skip_permission_denied, ec), end; !ec && it != end; it.increment(ec)) {
        if (--*budget < 0) return;
        const DWORD a = GetFileAttributesW(it->path().c_str());
        if (a == INVALID_FILE_ATTRIBUTES) continue;
        if (a & FILE_ATTRIBUTE_DIRECTORY) {
            if (depth < maxDepth && !(a & FILE_ATTRIBUTE_REPARSE_POINT)) scanForOnlineOnly(it->path(), depth + 1, maxDepth, budget, want, checked, online);
            continue;
        }
        const std::string name = narrow(it->path().filename().wstring());
        if (!want(lowerAscii(name))) continue;
        ++checked;
        if (d1l::isRecallAttribute(a) && online.size() < 30) online.push_back(name);
    }
}

// The game dump's package files (the base's and the update's "packages" folders, see d1l::gamePackageDirs) are looked at as well: a package
// OneDrive fetches while the game reads it can fail the game's own header check. Attributes only.
void scanGamePackages(const std::wstring& game, d1l::FolderFacts& f) {
    const std::vector<fs::path> dirs = d1l::gamePackageDirs(fs::path(game));
    if (dirs.empty()) {
        f.notChecked = "packages folder not found";
        return;
    }
    const d1l::PackageScan scan = d1l::scanPackageDirs(dirs, d1l::kPackageScanBudget, [](const fs::path& p) -> unsigned long { return GetFileAttributesW(p.c_str()); });
    f.onlineOnly = scan.names;
    f.onlineOnlyTotal = scan.onlineTotal;
    f.checked = d1l::packageScanText(scan, dirs.size());
}

d1l::FolderFacts folderFacts(const std::string& label, const std::wstring& path, const std::vector<std::string>& oneDrive) {
    d1l::FolderFacts f;
    f.label = label;
    f.path = path.empty() ? "(not known)" : narrow(path);
    f.pathLength = static_cast<int>(path.size());
    f.nonAscii = d1l::hasNonAscii(f.path);
    f.inOneDrive = !path.empty() && d1l::pathInOneDrive(f.path, oneDrive);
    if (path.empty()) {
        f.driveType = f.fileSystem = f.freeSpace = d1l::Val::fail("the folder is not known yet");
        return f;
    }
    wchar_t volume[MAX_PATH + 2] = L"";
    if (GetVolumePathNameW(path.c_str(), volume, static_cast<DWORD>(std::size(volume)))) {
        f.driveType = d1l::Val::of(driveTypeText(GetDriveTypeW(volume)));
        wchar_t fsName[MAX_PATH + 2] = L"";
        if (GetVolumeInformationW(volume, nullptr, 0, nullptr, nullptr, nullptr, fsName, static_cast<DWORD>(std::size(fsName)))) f.fileSystem = d1l::Val::of(narrow(fsName));
        else f.fileSystem = d1l::Val::fail(errorText("the file system could not be read", GetLastError()));
    } else {
        f.driveType = f.fileSystem = d1l::Val::fail(errorText("the drive could not be found", GetLastError()));
    }
    ULARGE_INTEGER freeToCaller{}, total{}, totalFree{};
    if (GetDiskFreeSpaceExW(path.c_str(), &freeToCaller, &total, &totalFree)) f.freeSpace = d1l::Val::of(d1l::formatBytes(freeToCaller.QuadPart) + " free of " + d1l::formatBytes(total.QuadPart));
    else f.freeSpace = d1l::Val::fail(errorText("the free space could not be read", GetLastError()));
    return f;
}

}  // namespace

d1l::SystemFacts gatherSystemFacts(const Inputs& in) {
    d1l::SystemFacts f;
    f.windows = windowsVersion();
    f.elevated = isElevated();
    f.cpuName = cpuName();
    f.cpuCount = cpuCount();
    f.cpuFeatures = cpuFeatures();

    MEMORYSTATUSEX m{};
    m.dwLength = sizeof m;
    if (GlobalMemoryStatusEx(&m)) {
        ULONGLONG kb = 0;
        std::string total = d1l::formatBytes(m.ullTotalPhys) + " usable";
        if (GetPhysicallyInstalledSystemMemory(&kb) && kb > 0) total += ", " + d1l::formatBytes(kb * 1024ull) + " installed";
        f.ramTotal = d1l::Val::of(total);
        f.ramFree = d1l::Val::of(d1l::formatBytes(m.ullAvailPhys));
        f.commitLimit = d1l::Val::of(d1l::formatBytes(m.ullTotalPageFile) + ", of which " + d1l::formatBytes(m.ullAvailPageFile) + " free");
    } else {
        const d1l::Val why = d1l::Val::fail(errorText("the memory status could not be read", GetLastError()));
        f.ramTotal = f.ramFree = f.commitLimit = why;
    }

    gatherGraphics(f);
    const std::wstring sys = systemFolder();
    f.vulkanLoader = sys.empty() ? d1l::Val::fail("the system folder is not known") : dllVersion(sys + L"\\vulkan-1.dll");
    if (!f.vulkanLoader.ok && f.vulkanLoader.text == "not found") f.vulkanLoader = d1l::Val::fail("not found in the Windows system folder (a graphics driver normally installs it)");
    for (const wchar_t* name : {L"vcruntime140.dll", L"vcruntime140_1.dll", L"msvcp140.dll"}) {
        d1l::DllFacts d;
        d.name = narrow(name) + " (Windows system folder)";
        d.version = sys.empty() ? d1l::Val::fail("the system folder is not known") : dllVersion(sys + L"\\" + name);
        f.runtimes.push_back(std::move(d));
        if (!in.emulator.empty()) {
            d1l::DllFacts e;
            e.name = narrow(name) + " (emulator folder)";
            e.version = dllVersion(in.emulator + L"\\" + name);
            f.runtimes.push_back(std::move(e));
        }
    }

    EnumDisplayMonitors(nullptr, nullptr, monitorProc, reinterpret_cast<LPARAM>(&f.monitors));
    if (f.monitors.empty()) f.monitorList = d1l::Val::fail("Windows listed no monitors");
    else if (const std::string hdr = hdrStates(); !hdr.empty()) f.monitors.push_back("HDR (Windows advanced colour) of the active displays, in Windows' order: " + hdr);

    const std::vector<std::string> oneDrive = oneDriveRoots();
    {
        d1l::FolderFacts rel = folderFacts("release", in.release, oneDrive);
        int checked = 0, budget = 3000;
        if (!in.release.empty()) {
            scanForOnlineOnly(fs::path(in.release), 0, 0, &budget, wantProgramOrLibrary, checked, rel.onlineOnly);
            scanForOnlineOnly(fs::path(in.release) / L"bin", 0, 3, &budget, wantProgramOrLibrary, checked, rel.onlineOnly);
            rel.checked = std::to_string(checked) + " programs and libraries (the release folder and its bin folder)";
        }
        f.folders.push_back(std::move(rel));
    }
    if (!in.emulator.empty()) {
        d1l::FolderFacts emu = folderFacts("emulator", in.emulator, oneDrive);
        int checked = 0, budget = 2000;
        scanForOnlineOnly(fs::path(in.emulator), 0, 0, &budget, wantProgramOrLibrary, checked, emu.onlineOnly);
        emu.checked = std::to_string(checked) + " programs and libraries (shadPS4.exe and its DLLs)";
        f.folders.push_back(std::move(emu));
    }
    {
        d1l::FolderFacts data = folderFacts("data", in.data, oneDrive);
        if (!in.data.empty()) {
            int checked = 0, budget = 4000;
            scanForOnlineOnly(fs::path(in.data), 0, 3, &budget, wantServerProgram, checked, data.onlineOnly);
            data.checked = std::to_string(checked) + " server programs and shadPS4.exe copies (up to " + std::to_string(4000) + " entries looked at)";
        }
        f.folders.push_back(std::move(data));
    }
    {
        d1l::FolderFacts game = folderFacts("game", in.game, oneDrive);
        if (!in.game.empty()) scanGamePackages(in.game, game);
        f.folders.push_back(std::move(game));
    }

    const std::wstring appdata = d1lw::envVar(L"APPDATA");
    if (!appdata.empty()) f.settings = d1l::knownKnobLines(d1l::parseKnobs(readLocalFile(appdata + L"\\d1reimagined\\launcher.env")));

    const bool started = !in.session.mode.empty();
    f.mode = started ? d1l::Val::of(in.session.mode) : d1l::Val::fail("no session was started since the launcher opened");
    f.session = !in.session.session.empty() ? d1l::Val::of(in.session.session) : d1l::Val::fail("no session was started since the launcher opened");
    f.sessionStarted = !in.session.startedUtc.empty() ? d1l::Val::of(in.session.startedUtc) : d1l::Val::fail("no session was started since the launcher opened");
    return f;
}

int gameOnlineOnlyCount(const std::wstring& game) {
    if (game.empty()) return 0;
    d1l::FolderFacts f;
    scanGamePackages(game, f);
    return f.onlineOnlyTotal;
}

std::string systemText(const Inputs& in) { return d1l::formatSystemText(gatherSystemFacts(in)); }

CommitReading readCommit() {
    CommitReading r;
    MEMORYSTATUSEX m{};
    m.dwLength = sizeof m;
    if (!GlobalMemoryStatusEx(&m)) {
        r.error = "the memory status could not be read (Windows error " + std::to_string(GetLastError()) + ")";
        return r;
    }
    r.ok = true;
    r.availBytes = m.ullAvailPageFile;
    // The page files from the registry (REG_MULTI_SZ). Unreadable = growth not known (the caller warns and does not refuse).
    const wchar_t* key = L"SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Memory Management";
    std::vector<std::string> lines;
    bool listRead = false;
    DWORD size = 0;
    if (RegGetValueW(HKEY_LOCAL_MACHINE, key, L"PagingFiles", RRF_RT_REG_MULTI_SZ, nullptr, nullptr, &size) == ERROR_SUCCESS && size >= sizeof(wchar_t)) {
        std::vector<wchar_t> buf(size / sizeof(wchar_t) + 2, L'\0');
        DWORD got = size;
        if (RegGetValueW(HKEY_LOCAL_MACHINE, key, L"PagingFiles", RRF_RT_REG_MULTI_SZ, nullptr, buf.data(), &got) == ERROR_SUCCESS) {
            listRead = true;
            for (const wchar_t* p = buf.data(); *p; p += wcslen(p) + 1) lines.push_back(narrow(p));
        }
    }
    wchar_t sys[MAX_PATH + 2] = L"";
    const char systemDrive = (GetWindowsDirectoryW(sys, static_cast<UINT>(std::size(sys))) && sys[0] && sys[1] == L':') ? static_cast<char>(sys[0]) : 'C';
    r.growth = d1l::pageFileGrowth(listRead, d1l::parsePagingFiles(lines), systemDrive, [](char drive, unsigned long long& out) {
        const wchar_t root[4] = {static_cast<wchar_t>(drive), L':', L'\\', L'\0'};
        ULARGE_INTEGER freeToCaller{}, total{}, totalFree{};
        if (!GetDiskFreeSpaceExW(root, &freeToCaller, &total, &totalFree)) return false;
        out = freeToCaller.QuadPart;
        return true;
    });
    return r;
}

// --- Windows' event log -------------------------------------------------------------------------------------------------------------

namespace {

// Reads up to `scanMax` newest events of a log that the XPath names; appends why it could not to `note`.
void readChannel(const wchar_t* channel, const std::string& channelName, size_t scanMax, std::vector<d1l::WinEvent>& out, std::string& note) {
    const std::wstring xpath = widen(d1l::eventsXPath(channelName, 14));
    EVT_HANDLE query = EvtQuery(nullptr, channel, xpath.c_str(), EvtQueryChannelPath | EvtQueryReverseDirection);
    if (!query) {
        note += (note.empty() ? "" : "\n") + errorText(("the " + channelName + " log could not be queried").c_str(), GetLastError());
        return;
    }
    size_t scanned = 0;
    while (scanned < scanMax) {
        EVT_HANDLE events[16] = {};
        DWORD got = 0;
        if (!EvtNext(query, static_cast<DWORD>(std::size(events)), events, 2000, 0, &got) || got == 0) {
            const DWORD e = GetLastError();
            if (e != ERROR_NO_MORE_ITEMS && e != ERROR_TIMEOUT) note += (note.empty() ? "" : "\n") + errorText(("the " + channelName + " log could not be read to the end").c_str(), e);
            break;
        }
        for (DWORD i = 0; i < got; ++i) {
            ++scanned;
            DWORD used = 0, props = 0;
            EvtRender(nullptr, events[i], EvtRenderEventXml, 0, nullptr, &used, &props);
            if (GetLastError() == ERROR_INSUFFICIENT_BUFFER && used > 0 && used < (1u << 20)) {
                std::wstring xml(used / sizeof(wchar_t) + 1, L'\0');
                if (EvtRender(nullptr, events[i], EvtRenderEventXml, static_cast<DWORD>(xml.size() * sizeof(wchar_t)), xml.data(), &used, &props)) {
                    d1l::WinEvent ev;
                    if (d1l::parseEventXml(narrow(xml.c_str()), channelName, ev)) out.push_back(std::move(ev));
                }
            }
            EvtClose(events[i]);
        }
    }
    EvtClose(query);
}

}  // namespace

std::string windowsEventsText(const std::vector<std::string>& roots) {
    std::vector<d1l::WinEvent> all;
    std::string note;
    readChannel(L"Application", "Application", 600, all, note);
    readChannel(L"System", "System", 300, all, note);
    return d1l::formatWindowsEvents(d1l::selectOurEvents(std::move(all), roots, 40, 20), note);
}

// --- Async -----------------------------------------------------------------------------------------------------------------------------

struct Async::State {
    std::mutex lock;
    std::condition_variable done;
    bool finished = false;
    std::string text;
};

Async::Async(std::function<std::string()> make) : state_(std::make_shared<State>()) {
    std::thread([s = state_, make = std::move(make)] {
        std::string t;
        try {
            t = make();
        } catch (...) {
            t = "could not be read: an error was thrown";
        }
        {
            std::lock_guard<std::mutex> g(s->lock);
            s->text = std::move(t);
            s->finished = true;
        }
        s->done.notify_all();
    }).detach();
}

bool Async::wait(ULONGLONG deadlineTick, std::string& out) const {
    std::unique_lock<std::mutex> g(state_->lock);
    while (!state_->finished) {
        const ULONGLONG now = GetTickCount64();
        if (now >= deadlineTick) return false;
        state_->done.wait_for(g, std::chrono::milliseconds(deadlineTick - now));
    }
    out = state_->text;
    return true;
}

}  // namespace d1_diag

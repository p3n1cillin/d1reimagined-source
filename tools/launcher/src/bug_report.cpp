// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - the bug report's files and the Desktop (the portable parts are in d1l/report.h and tested there).
#include "bug_report.h"

#include <windows.h>
#include <shellapi.h>
#include <shlobj.h>

#include <algorithm>
#include <filesystem>

#include "d1l/report.h"
#include "d1l/session.h"
#include "win_util.h"

namespace d1_report {
namespace {

namespace fs = std::filesystem;
using d1lw::narrow;
using d1lw::widen;

constexpr size_t kPerFile = 512 * 1024;      // the tail of each log
constexpr size_t kTotal = 8 * 1024 * 1024;   // all logs together
constexpr size_t kMaxFiles = 80;

// The tail of a file (reads only what it keeps).
std::string readTail(const fs::path& p, size_t maxBytes) {
    HANDLE f = CreateFileW(p.c_str(), GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, nullptr, OPEN_EXISTING, 0, nullptr);
    if (f == INVALID_HANDLE_VALUE) return {};
    LARGE_INTEGER size{};
    GetFileSizeEx(f, &size);
    if (static_cast<unsigned long long>(size.QuadPart) > maxBytes + 4096) {
        LARGE_INTEGER to{};
        to.QuadPart = size.QuadPart - static_cast<long long>(maxBytes + 4096);
        SetFilePointerEx(f, to, nullptr, FILE_BEGIN);
    }
    std::string out;
    char buf[65536];
    DWORD got = 0;
    while (ReadFile(f, buf, sizeof buf, &got, nullptr) && got) out.append(buf, got);
    CloseHandle(f);
    return d1l::tailBytes(out, maxBytes);
}

std::wstring desktopFolder() {
    PWSTR p = nullptr;
    std::wstring out;
    if (SUCCEEDED(SHGetKnownFolderPath(FOLDERID_Desktop, 0, nullptr, &p)) && p) out = p;
    CoTaskMemFree(p);
    return out;
}

// Log files of the run folder (two levels: the run's own and boot\), allowed by d1l::reportFileAllowed.
void collectRunLogs(const fs::path& run, std::vector<std::pair<std::string, fs::path>>& found) {
    std::error_code ec;
    for (fs::recursive_directory_iterator it(run, fs::directory_options::skip_permission_denied, ec), end; !ec && it != end; it.increment(ec)) {
        if (it.depth() > 2) {
            it.disable_recursion_pending();
            continue;
        }
        std::error_code e2;
        if (it->is_symlink(e2) || !it->is_regular_file(e2)) continue;
        const std::string rel = narrow(fs::relative(it->path(), run, e2).wstring());
        if (e2 || !d1l::reportFileAllowed(rel)) continue;
        found.push_back({"run/" + rel, it->path()});
        if (found.size() >= kMaxFiles) return;
    }
}

}  // namespace

std::wstring launcherLogFolder() {
    std::wstring base = d1lw::envVar(L"LOCALAPPDATA");
    if (base.empty()) base = d1lw::envVar(L"TEMP");
    return base.empty() ? std::wstring() : base + L"\\d1reimagined";
}

std::wstring lastRunFolder(const std::wstring& launcherLog) {
    const std::wstring run = widen(d1l::runFolderFromLog(d1lw::readFile(launcherLog)));
    std::error_code ec;
    return !run.empty() && fs::is_directory(fs::path(run), ec) ? run : std::wstring();
}

void openFolder(const std::wstring& folder) {
    if (folder.empty()) return;
    ShellExecuteW(nullptr, L"open", folder.c_str(), nullptr, nullptr, SW_SHOWNORMAL);
}

std::wstring write(const std::wstring& root, const std::string& releaseLabel, const std::vector<d1l::CheckResult>& checks,
                   const std::wstring& launcherLog, std::wstring& zipPath) {
    const std::wstring desktop = desktopFolder();
    if (desktop.empty()) return L"The Desktop folder could not be found, so the report was not written.";
    const std::string profile = narrow(d1lw::envVar(L"USERPROFILE"));

    std::vector<std::pair<std::string, fs::path>> sources;
    const std::wstring run = lastRunFolder(launcherLog);
    if (!run.empty()) collectRunLogs(fs::path(run), sources);
    for (const wchar_t* name : {L"destiny-launcher.log", L"destiny-launcher-events.log"}) {
        const fs::path p = fs::path(launcherLogFolder()) / name;
        std::error_code ec;
        if (!launcherLogFolder().empty() && fs::is_regular_file(p, ec)) sources.push_back({"launcher/" + narrow(name), p});
    }

    std::vector<d1l::ReportFile> logs;
    size_t total = 0;
    for (const auto& [name, path] : sources) {
        std::string bytes = readTail(path, kPerFile);
        if (bytes.empty() || total + bytes.size() > kTotal) continue;
        total += bytes.size();
        logs.push_back({name, d1l::redactUserPaths(bytes, profile)});
    }
    d1l::orderReportFiles(logs);

    std::vector<std::string> names;
    for (const d1l::ReportFile& f : logs) names.push_back(f.name);
    std::vector<d1l::ReportFile> all;
    all.push_back({"report.txt", d1l::buildReportText(releaseLabel, d1lw::readFile(root + L"\\RELEASE.txt"), checks, names, profile)});
    for (d1l::ReportFile& f : logs) all.push_back(std::move(f));

    SYSTEMTIME t;
    GetLocalTime(&t);
    wchar_t stamp[40];
    swprintf(stamp, std::size(stamp), L"%04d%02d%02d-%02d%02d%02d", t.wYear, t.wMonth, t.wDay, t.wHour, t.wMinute, t.wSecond);
    const std::wstring file = desktop + L"\\D1Reimagined-report-" + stamp + L".zip";
    if (!d1lw::writeFile(file, d1l::makeZip(all))) return L"The report could not be written to " + file + L".";
    zipPath = file;
    const std::wstring args = L"/select,\"" + file + L"\"";
    ShellExecuteW(nullptr, L"open", L"explorer.exe", args.c_str(), nullptr, SW_SHOWNORMAL);
    return {};
}

}  // namespace d1_report

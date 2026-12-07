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
#include "hosted_win.h"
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

// A junction, a symbolic link or any other reparse point: never followed (it can lead out of the run folder).
bool isReparse(const fs::path& p) {
    const DWORD a = GetFileAttributesW(p.c_str());
    return a == INVALID_FILE_ATTRIBUTES || (a & FILE_ATTRIBUTE_REPARSE_POINT) != 0;
}

// Log files of the run folder (two levels: the run's own and boot\), allowed by d1l::reportFileAllowed.
void collectRunLogs(const fs::path& run, std::vector<std::pair<std::string, fs::path>>& found) {
    if (isReparse(run)) return;
    std::error_code ec;
    for (fs::recursive_directory_iterator it(run, fs::directory_options::skip_permission_denied, ec), end; !ec && it != end; it.increment(ec)) {
        if (isReparse(it->path())) {  // a link or junction, to a file or a folder: not read, not entered
            it.disable_recursion_pending();
            continue;
        }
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

std::wstring& emulatorFolder() {
    static std::wstring folder;
    return folder;
}

// The emulator's live log, when it can be found safely: <emulator folder>\user\log\shad_log.txt, with no link or junction on the way
// below the emulator folder. Returns "" and says why in `why` otherwise. Never a path from anywhere else.
fs::path liveEmulatorLog(std::string& why) {
    const std::wstring& folder = emulatorFolder();
    if (folder.empty()) {
        why = "the emulator's live log was left out: the launcher does not know the emulator folder yet (it is set when a start is checked)";
        return {};
    }
    fs::path p(folder);
    for (const wchar_t* part : {L"user", L"log", L"shad_log.txt"}) {
        p /= part;
        const DWORD a = GetFileAttributesW(p.c_str());
        if (a == INVALID_FILE_ATTRIBUTES) {
            why = "the emulator's live log was left out: the emulator has not written one yet (" + narrow(part) + " is missing)";
            return {};
        }
        if (a & FILE_ATTRIBUTE_REPARSE_POINT) {
            why = "the emulator's live log was left out: " + narrow(part) + " in the emulator folder is a link";
            return {};
        }
    }
    std::error_code ec;
    if (!fs::is_regular_file(p, ec)) {
        why = "the emulator's live log was left out: it is not a plain file";
        return {};
    }
    return p;
}

// The bytes of a wide string in the ANSI code page ("" when it cannot be converted).
std::string ansiBytes(const std::wstring& w) {
    if (w.empty()) return {};
    const int n = WideCharToMultiByte(CP_ACP, 0, w.data(), static_cast<int>(w.size()), nullptr, 0, nullptr, nullptr);
    if (n <= 0) return {};
    std::string s(static_cast<size_t>(n), '\0');
    WideCharToMultiByte(CP_ACP, 0, w.data(), static_cast<int>(w.size()), s.data(), n, nullptr, nullptr);
    return s;
}

void addPath(d1l::Redaction& r, const std::wstring& path, const char* replacement) {
    if (path.empty()) return;
    r.paths.push_back({narrow(path), replacement});
    const std::string ansi = ansiBytes(path);
    if (!ansi.empty() && ansi != r.paths.back().first) r.paths.push_back({ansi, replacement});
}

void addName(d1l::Redaction& r, const std::wstring& name, const char* replacement) {
    if (name.size() < 3) return;
    r.names.push_back({narrow(name), replacement});
    const std::string ansi = ansiBytes(name);
    if (!ansi.empty() && ansi != r.names.back().first) r.names.push_back({ansi, replacement});
}

std::wstring knownFolder(const KNOWNFOLDERID& id) {
    PWSTR p = nullptr;
    std::wstring out;
    if (SUCCEEDED(SHGetKnownFolderPath(id, 0, nullptr, &p)) && p) out = p;
    CoTaskMemFree(p);
    return out;
}

}  // namespace

d1l::Redaction thisPcRedaction() {
    d1l::Redaction r;
    const std::wstring profile = d1lw::envVar(L"USERPROFILE");
    addPath(r, profile, "%USERPROFILE%");
    addPath(r, d1lw::envVar(L"LOCALAPPDATA"), "%LOCALAPPDATA%");
    addPath(r, d1lw::envVar(L"APPDATA"), "%APPDATA%");
    addPath(r, d1lw::envVar(L"HOMESHARE"), "%HOMESHARE%");
    addPath(r, d1lw::envVar(L"OneDrive"), "%ONEDRIVE%");
    addPath(r, d1lw::envVar(L"OneDriveCommercial"), "%ONEDRIVECOMMERCIAL%");
    addPath(r, d1lw::envVar(L"OneDriveConsumer"), "%ONEDRIVECONSUMER%");
    // Desktop, Documents and Downloads may be redirected away from the profile (a OneDrive or a server folder).
    const struct {
        const KNOWNFOLDERID& id;
        const char* repl;
    } folders[] = {{FOLDERID_Desktop, "%DESKTOP%"}, {FOLDERID_Documents, "%DOCUMENTS%"}, {FOLDERID_Downloads, "%DOWNLOADS%"}};
    for (const auto& f : folders) {
        const std::wstring p = knownFolder(f.id);
        if (!p.empty() && (profile.empty() || !d1l::pathInside(fs::path(p), fs::path(profile)))) addPath(r, p, f.repl);
    }
    addName(r, d1lw::envVar(L"USERNAME"), "%USERNAME%");
    addName(r, d1lw::envVar(L"COMPUTERNAME"), "%COMPUTERNAME%");
    r.secrets = d1_hosted::secretsForRedaction();  // the tester key and the relay address, as this process knows them
    return r;
}

std::wstring launcherLogFolder() {
    std::wstring base = d1lw::envVar(L"LOCALAPPDATA");
    if (base.empty()) base = d1lw::envVar(L"TEMP");
    return base.empty() ? std::wstring() : base + L"\\d1reimagined";
}

std::wstring previousLogPath(const std::wstring& launcherLog) {
    fs::path p(launcherLog);
    return p.replace_extension(L".prev.log").wstring();
}

std::wstring lastRunFolder(const std::wstring& launcherLog, bool* fromPrevious) {
    const d1l::RunPick pick = d1l::chooseRunFolder(d1lw::readFile(launcherLog), d1lw::readFile(previousLogPath(launcherLog)), [](const std::string& folder) {
        std::error_code ec;
        return fs::is_directory(fs::path(widen(folder)), ec);
    });
    if (fromPrevious) *fromPrevious = pick.fromPrevious;
    return widen(pick.folder);
}

std::string relaySessionOf(const std::wstring& runFolder) {
    if (runFolder.empty()) return {};
    for (const std::string& rel : d1l::relaySessionFiles()) {
        std::wstring name = widen(rel);
        std::replace(name.begin(), name.end(), L'/', L'\\');
        const fs::path file = fs::path(runFolder) / name;
        if (isReparse(file)) continue;  // missing, or a link
        std::string text = d1lw::readFile(file.wstring());
        const size_t end = text.find_first_of("\r\n");
        if (end != std::string::npos) text.resize(end);
        while (!text.empty() && (text.back() == ' ' || text.back() == '\t')) text.pop_back();
        while (!text.empty() && (text.front() == ' ' || text.front() == '\t')) text.erase(0, 1);
        if (!text.empty()) return text;
    }
    return {};
}

void setEmulatorFolder(const std::wstring& folder) { emulatorFolder() = folder; }

void openFolder(const std::wstring& folder) {
    if (folder.empty()) return;
    ShellExecuteW(nullptr, L"open", folder.c_str(), nullptr, nullptr, SW_SHOWNORMAL);
}

std::wstring collect(const std::wstring& root, const std::string& releaseLabel, const std::vector<d1l::CheckResult>& checks,
                     const std::wstring& launcherLog, const std::vector<std::wstring>& runRoots, std::vector<d1l::ReportFile>& all) {
    const d1l::Redaction hide = thisPcRedaction();
    std::vector<std::string> notes;

    std::vector<std::pair<std::string, fs::path>> sources;
    bool fromPrevious = false;
    const std::wstring run = lastRunFolder(launcherLog, &fromPrevious);
    if (run.empty()) {
        notes.push_back("no run folder is named in the start log or in the previous one: only the launcher's own logs are included");
    } else {
        bool inside = false;
        for (const std::wstring& r : runRoots) inside = inside || d1l::pathInside(fs::path(run), fs::path(r));
        notes.push_back(d1l::runFolderNote(fromPrevious));
        if (const std::string n = d1l::chooseRelaySession(fromPrevious, relaySessionOf(run)).note; !n.empty()) notes.push_back(n);
        if (inside) collectRunLogs(fs::path(run), sources);
        else notes.push_back("the last run folder named in the start log is not inside the data folder, so its logs were left out");
    }
    // The emulator's own log: the boot copies it into the run folder only when it ends, so a game still sitting on an error
    // screen has none there. Its live log (tail, same limits and redaction) stands in.
    {
        std::vector<std::string> names;
        for (const auto& s : sources) names.push_back(s.first);
        if (d1l::needsLiveEmulatorLog(names)) {
            std::string why;
            const fs::path live = liveEmulatorLog(why);
            if (live.empty()) {
                notes.push_back(why);
            } else {
                sources.push_back({d1l::kLiveEmulatorLogName, live});
                notes.push_back("the run folder has no emulator.log yet, so the tail of the emulator's live log is included (emulator/shad_log.txt); "
                                "it may be from an earlier start if the game did not run this time");
            }
        }
    }
    for (const wchar_t* name : {L"destiny-launcher.log", L"destiny-launcher.prev.log", L"destiny-launcher-events.log"}) {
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
        logs.push_back({name, d1l::redactUserPaths(bytes, hide)});
    }
    d1l::orderReportFiles(logs);

    std::vector<std::string> names;
    for (const d1l::ReportFile& f : logs) names.push_back(f.name);
    all.clear();
    all.push_back({"report.txt", d1l::buildReportText(releaseLabel, d1lw::readFile(root + L"\\RELEASE.txt"), checks, names, hide, notes)});
    for (d1l::ReportFile& f : logs) all.push_back(std::move(f));
    return {};
}

std::wstring write(const std::wstring& root, const std::string& releaseLabel, const std::vector<d1l::CheckResult>& checks,
                   const std::wstring& launcherLog, const std::vector<std::wstring>& runRoots, std::wstring& zipPath) {
    const std::wstring desktop = desktopFolder();
    if (desktop.empty()) return L"The Desktop folder could not be found, so the report was not written.";
    std::vector<d1l::ReportFile> all;
    if (const std::wstring problem = collect(root, releaseLabel, checks, launcherLog, runRoots, all); !problem.empty()) return problem;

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

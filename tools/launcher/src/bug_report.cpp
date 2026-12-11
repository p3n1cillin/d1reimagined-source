// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - the bug report's files and the Desktop (the portable parts are in d1l/report.h and d1l/diag.h and tested there).
#include "bug_report.h"

#include <windows.h>
#include <shellapi.h>
#include <shlobj.h>

#include <algorithm>
#include <atomic>
#include <cctype>
#include <cstring>
#include <filesystem>
#include <mutex>

#include "d1l/diag.h"
#include "d1l/first_playthrough.h"
#include "d1l/json.h"
#include "d1l/report.h"
#include "d1l/session.h"
#include "d1l/upload.h"
#include "diag_win.h"
#include "event_log.h"
#include "hosted_win.h"
#include "win_util.h"

namespace d1_report {
namespace {

namespace fs = std::filesystem;
using d1lw::narrow;
using d1lw::widen;

// What is read of each kind of file. The emulator's log is the one that matters most: whole whenever the report still fits.
constexpr size_t kEmulatorLogMax = 24 * 1024 * 1024;  // the emulator's own log (the tail when longer)
constexpr size_t kLogMax = 4 * 1024 * 1024;           // any other log
constexpr size_t kSmallMax = 256 * 1024;              // the small files of a run (receipt, plan, environment...)
constexpr size_t kPreviousEmulatorTail = 256 * 1024;  // the previous runs' emulator logs: the end only
constexpr size_t kTotal = 48 * 1024 * 1024;           // everything read; the zip is then cut to the upload limit (d1l::trimReportFilesStaged)
constexpr size_t kMaxFiles = 120;
constexpr size_t kMaxVisited = 20000;                 // directory entries looked at in one run folder
constexpr DWORD kFactsSeconds = 10;                   // how long system.txt and windows-events.txt may take

// Whether a report may hold the play trace: only while the tester terms are accepted (setIncludePlayTrace). A trace left by an earlier
// session stays out of a report made after the terms were withdrawn.
std::atomic<bool> includeTrace{false};

// A file to read: its name in the zip, where it is, how much of its end to keep.
struct Source {
    std::string name;
    fs::path path;
    size_t maxBytes = kLogMax;
};

// A file's bytes only when it may be opened: never an online-only one (opening it would make Windows download it). "" otherwise.
std::string readLocal(const std::wstring& path) { return d1l::mayOpenForReport(GetFileAttributesW(path.c_str())) ? d1lw::readFile(path) : std::string(); }

// The tail of a file as UTF-8 text (reads only what it keeps): UTF-16 is converted, a UTF-8 byte order mark dropped, and when the read
// began in the middle of the file its partial first line is dropped, all before any redaction sees the text. "" for an online-only file.
std::string readTail(const fs::path& p, size_t maxBytes) {
    if (!d1l::mayOpenForReport(GetFileAttributesW(p.c_str()))) return {};
    HANDLE f = CreateFileW(p.c_str(), GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, nullptr, OPEN_EXISTING, 0, nullptr);
    if (f == INVALID_HANDLE_VALUE) return {};
    LARGE_INTEGER size{};
    GetFileSizeEx(f, &size);
    char head[4096];
    DWORD headGot = 0;
    if (!ReadFile(f, head, sizeof head, &headGot, nullptr)) headGot = 0;
    const d1l::TextEncoding encoding = d1l::sniffEncoding(std::string_view(head, headGot));  // decided once, from the head; the tail follows it
    const bool wide = encoding != d1l::TextEncoding::Utf8;  // two bytes a character: read and cut on an even offset
    const unsigned long long window = (wide ? 2ull * maxBytes : maxBytes) + 4096;
    LARGE_INTEGER to{};
    bool began = false;
    if (static_cast<unsigned long long>(size.QuadPart) > window) {
        to.QuadPart = static_cast<long long>(static_cast<unsigned long long>(size.QuadPart) - window);
        if (wide) to.QuadPart &= ~1ll;
        began = true;
    }
    SetFilePointerEx(f, to, nullptr, FILE_BEGIN);
    std::string raw;
    char buf[65536];
    DWORD got = 0;
    while (ReadFile(f, buf, sizeof buf, &got, nullptr) && got) raw.append(buf, got);
    CloseHandle(f);
    std::string text = d1l::toUtf8Text(raw, encoding);
    if (began) text = d1l::dropFirstPartialLine(text);
    return d1l::tailBytes(text, maxBytes);
}

// The play trace (playtrace.txt) as read for a report: the whole file up to kTraceReadMax (10 MB), else (the cap is 200 MB) its first and last
// bytes with the marker line "E <t> note trimmed <n> bytes" between them (d1l::cutPlaytrace), so the start and the end of the run both
// survive. A trace is UTF-8 text with LF ends; it is read as it is. "" for an online-only or unreadable file.
constexpr size_t kTraceReadMax = d1l::kTraceKeepHead + d1l::kTraceKeepTail;  // a trace over 10 MB is always cut, whatever the zip size
std::string readTrace(const fs::path& p) {
    if (!d1l::mayOpenForReport(GetFileAttributesW(p.c_str()))) return {};
    HANDLE f = CreateFileW(p.c_str(), GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, nullptr, OPEN_EXISTING, 0, nullptr);
    if (f == INVALID_HANDLE_VALUE) return {};
    LARGE_INTEGER size{};
    GetFileSizeEx(f, &size);
    const unsigned long long total = static_cast<unsigned long long>(size.QuadPart);
    const auto readN = [&](unsigned long long want) {
        std::string out;
        char buf[65536];
        DWORD got = 0;
        while (want && ReadFile(f, buf, static_cast<DWORD>(std::min<unsigned long long>(want, sizeof buf)), &got, nullptr) && got) {
            out.append(buf, got);
            want -= got;
        }
        return out;
    };
    std::string text;
    if (total <= kTraceReadMax) {
        text = readN(total);
    } else {
        const std::string head = readN(d1l::kTraceKeepHead);
        LARGE_INTEGER to{};
        to.QuadPart = static_cast<long long>(total - d1l::kTraceKeepTail);
        SetFilePointerEx(f, to, nullptr, FILE_BEGIN);
        const std::string tail = readN(d1l::kTraceKeepTail);
        text = d1l::joinPlaytraceEnds(head, tail, static_cast<size_t>(total), false);
    }
    CloseHandle(f);
    return text;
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

bool isPlainFile(const fs::path& p) {
    const DWORD a = GetFileAttributesW(p.c_str());
    return a != INVALID_FILE_ATTRIBUTES && !(a & (FILE_ATTRIBUTE_REPARSE_POINT | FILE_ATTRIBUTE_DIRECTORY));
}

bool isPlainFolder(const fs::path& p) {
    const DWORD a = GetFileAttributesW(p.c_str());
    return a != INVALID_FILE_ATTRIBUTES && (a & FILE_ATTRIBUTE_DIRECTORY) && !(a & FILE_ATTRIBUTE_REPARSE_POINT);
}

std::string lowerPath(std::string s) {
    for (char& c : s) c = c == '\\' ? '/' : static_cast<char>(std::tolower(static_cast<unsigned char>(c)));
    return s;
}

size_t limitForName(const std::string& rel) {
    const std::string p = lowerPath(rel);
    const size_t slash = p.rfind('/');
    const std::string base = slash == std::string::npos ? p : p.substr(slash + 1);
    if (base == "emulator.log") return kEmulatorLogMax;
    const auto ends = [&](const char* s) { return base.size() > std::strlen(s) && base.compare(base.size() - std::strlen(s), std::strlen(s), s) == 0; };
    return ends(".log") || ends(".err") || ends(".console") ? kLogMax : kSmallMax;
}

// The files of the run folder that a report may hold (d1l::reportFileAllowed): the run's own, boot\ and below, two levels down; a
// guest-files folder deeper (its crash_info.txt). Never a link. Returns false when the walk stopped at kMaxVisited entries.
bool collectRunLogs(const fs::path& run, std::vector<Source>& found) {
    if (isReparse(run)) return true;
    std::error_code ec;
    size_t visited = 0;
    for (fs::recursive_directory_iterator it(run, fs::directory_options::skip_permission_denied, ec), end; !ec && it != end; it.increment(ec)) {
        if (++visited > kMaxVisited) return false;
        if (isReparse(it->path())) {  // a link or junction, to a file or a folder: not read, not entered
            it.disable_recursion_pending();
            continue;
        }
        std::error_code e2;
        const std::string rel = narrow(fs::relative(it->path(), run, e2).wstring());
        const bool guest = lowerPath(rel).find("guest-files") != std::string::npos;
        if (it.depth() > (guest ? 7 : 2)) {
            it.disable_recursion_pending();
            continue;
        }
        if (e2 || it->is_symlink(e2) || !it->is_regular_file(e2)) continue;
        if (!d1l::reportFileAllowed(rel)) continue;
        found.push_back({"run/" + rel, it->path(), limitForName(rel)});
        if (found.size() >= kMaxFiles) return true;
    }
    return true;
}

// The folder a start check set. Guarded by a mutex (a report may be gathered on a worker thread while a check sets it) and handed out as
// a copy. Both objects are leaked on purpose: a worker still running at exit must not meet a destroyed one.
std::mutex& emulatorFolderLock() {
    static std::mutex* m = new std::mutex;
    return *m;
}

std::wstring& emulatorFolderStore() {
    static std::wstring* folder = new std::wstring;
    return *folder;
}

std::wstring emulatorFolder() {
    std::lock_guard<std::mutex> guard(emulatorFolderLock());
    return emulatorFolderStore();
}

// The emulator's live log, when it can be found safely: <emulator folder>\user\log\shad_log.txt, with no link or junction on the way
// below the emulator folder. Returns "" and says why in `why` otherwise. Never a path from anywhere else.
// The emulator folder: the one a start check set; before any check, a release install's own <release>\bin\shadPS4 (next to Destiny.exe)
// when shadPS4.exe is there. "" when neither is known.
std::wstring knownEmulatorFolder(const std::wstring& root) {
    if (const std::wstring set = emulatorFolder(); !set.empty()) return set;
    for (const std::wstring& base : {d1lw::ownExeDir(), root}) {
        if (base.empty()) continue;
        const fs::path cand = fs::path(base) / L"bin" / L"shadPS4";
        std::error_code ec;
        if (fs::is_regular_file(cand / L"shadPS4.exe", ec)) return cand.wstring();
    }
    return {};
}

fs::path emulatorUserLogFile(const std::wstring& folder, const wchar_t* const (&parts)[3], const char* label, std::string& why) {
    if (folder.empty()) {
        why = std::string("the emulator's ") + label + " was left out: the launcher does not know the emulator folder yet (it is set when a start is checked)";
        return {};
    }
    fs::path p(folder);
    for (const wchar_t* part : parts) {
        p /= part;
        const DWORD a = GetFileAttributesW(p.c_str());
        if (a == INVALID_FILE_ATTRIBUTES) {
            why = std::string("the emulator's ") + label + " was left out: the emulator has not written one yet (" + narrow(part) + " is missing)";
            return {};
        }
        if (a & FILE_ATTRIBUTE_REPARSE_POINT) {
            why = std::string("the emulator's ") + label + " was left out: " + narrow(part) + " in the emulator folder is a link";
            return {};
        }
    }
    std::error_code ec;
    if (!fs::is_regular_file(p, ec)) {
        why = std::string("the emulator's ") + label + " was left out: it is not a plain file";
        return {};
    }
    return p;
}

fs::path liveEmulatorLog(const std::wstring& folder, std::string& why) {
    return emulatorUserLogFile(folder, {L"user", L"log", L"shad_log.txt"}, "live log", why);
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
    if (name.empty()) return;  // a short name (under 3 characters) is kept: redactUserPaths matches it only as a path segment (or the computer-name token)
    r.names.push_back({narrow(name), replacement});
    const std::string ansi = ansiBytes(name);
    if (!ansi.empty() && ansi != r.names.back().first) r.names.push_back({ansi, replacement});
}

// A name from the host name or the Unix home folder: never a generic one (localhost, root, tmp ...), which would blank ordinary words.
void addHostOrHomeName(d1l::Redaction& r, const std::wstring& name, const char* replacement) {
    if (name.empty() || d1l::isGenericName(narrow(name))) return;
    addName(r, name, replacement);
}

std::wstring knownFolder(const KNOWNFOLDERID& id) {
    PWSTR p = nullptr;
    std::wstring out;
    if (SUCCEEDED(SHGetKnownFolderPath(id, 0, nullptr, &p)) && p) out = p;
    CoTaskMemFree(p);
    return out;
}

// The same file tools/ps4_setup/D1Paths.ps1 reads. Only its "game" folder is used (as a place to ask about, never its text).
std::wstring gameFolderFromPathsJson() {
    std::wstring file = d1lw::envVar(L"D1_PATHS_CONFIG");
    if (file.empty()) {
        const std::wstring appdata = d1lw::envVar(L"APPDATA");
        if (appdata.empty()) return {};
        file = appdata + L"\\d1reimagined\\paths.json";
    }
    d1l::Json j;
    std::string err;
    const std::string text = readLocal(file);
    if (text.empty() || !d1l::Json::parse(text, j, err) || !j.isObject()) return {};
    const d1l::Json* g = j.find("game");
    return g && g->isString() ? widen(g->asString()) : std::wstring();
}

unsigned long long fileTimeOf(const fs::path& p, bool creationTime) {
    WIN32_FILE_ATTRIBUTE_DATA info{};
    if (!GetFileAttributesExW(p.c_str(), GetFileExInfoStandard, &info)) return 0;
    const FILETIME& time = creationTime ? info.ftCreationTime : info.ftLastWriteTime;
    return (static_cast<unsigned long long>(time.dwHighDateTime) << 32) | time.dwLowDateTime;
}

// A folder that looks like a run's: it has boot\, or one of the files a run writes.
bool looksLikeRun(const fs::path& dir) {
    for (const wchar_t* name : {L"boot", L"plan.txt", L"receipt.json", L"launcher.log", L"boot.err", L"boot.console"}) {
        if (GetFileAttributesW((dir / name).c_str()) != INVALID_FILE_ATTRIBUTES) return true;
    }
    return false;
}

// The small files of an earlier run (and the end of its emulator log), named previous-<n>/...
void addPreviousRun(const fs::path& dir, int n, std::vector<Source>& sources) {
    const std::string prefix = "previous-" + std::to_string(n) + "/";
    for (const wchar_t* sub : {L"", L"boot"}) {
        const fs::path base = *sub ? dir / sub : dir;
        if (*sub && !isPlainFolder(base)) continue;
        const std::string shown = *sub ? narrow(sub) + "/" : std::string();
        for (const wchar_t* name : {L"launcher.log", L"boot.err", L"boot.console", L"emulator-exit.log", L"receipt.json"}) {
            if (isPlainFile(base / name)) sources.push_back({prefix + shown + narrow(name), base / name, kSmallMax});
        }
        if (isPlainFile(base / L"emulator.log")) sources.push_back({prefix + shown + "emulator.log", base / L"emulator.log", kPreviousEmulatorTail});
    }
}

}  // namespace

d1l::SessionFacts& sessionFacts() {
    static d1l::SessionFacts facts;
    return facts;
}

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
    addName(r, d1lw::envVar(L"COMPUTERNAME"), "%COMPUTERNAME%");  // under Wine this is cut to 15 characters: the full host name follows
    addHostOrHomeName(r, d1lw::envVar(L"HOSTNAME"), "%COMPUTERNAME%");
    for (const COMPUTER_NAME_FORMAT format : {ComputerNameDnsHostname, ComputerNamePhysicalDnsHostname}) {
        wchar_t host[256] = {};
        DWORD size = static_cast<DWORD>(sizeof(host) / sizeof(host[0]));
        if (GetComputerNameExW(format, host, &size)) addHostOrHomeName(r, std::wstring(host, size), "%COMPUTERNAME%");
    }
    // Under Wine the account is a Unix one: $HOME (/home/<user>) and its last folder name. (Z:\home\<user>\ and /home/<user>/ in the text
    // are also caught by the rule in redactUserPaths.)
    const std::wstring unixHome = d1lw::envVar(L"HOME");
    if (!unixHome.empty() && unixHome != profile) {
        addPath(r, unixHome, "%USERPROFILE%");
        std::wstring last = unixHome;
        while (!last.empty() && (last.back() == L'/' || last.back() == L'\\')) last.pop_back();
        const size_t cut = last.find_last_of(L"/\\");
        if (cut != std::wstring::npos && cut + 1 < last.size()) addHostOrHomeName(r, last.substr(cut + 1), "%USERNAME%");
    }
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

std::wstring lastRunFolder(const std::wstring& launcherLog, bool* fromPrevious, unsigned long long startedFileTime) {
    const d1l::RunPick pick = d1l::chooseRunFolder(
        readLocal(launcherLog), startedFileTime ? std::string() : readLocal(previousLogPath(launcherLog)), [&](const std::string& folder) {
            const fs::path candidate(widen(folder));
            return isPlainFolder(candidate) && (!startedFileTime || fileTimeOf(candidate, true) >= startedFileTime);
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
        std::string text = readLocal(file.wstring());
        const size_t end = text.find_first_of("\r\n");
        if (end != std::string::npos) text.resize(end);
        while (!text.empty() && (text.back() == ' ' || text.back() == '\t')) text.pop_back();
        while (!text.empty() && (text.front() == ' ' || text.front() == '\t')) text.erase(0, 1);
        if (!text.empty()) return text;
    }
    return {};
}

// The folders the network setup may have written its logs to: D1Paths.ps1's Staging (rules in d1l::networkSetupLogFolders), else TEMP.
std::vector<std::wstring> networkSetupLogFolders() {
    d1l::StagingInputs in;
    std::wstring config = d1lw::envVar(L"D1_PATHS_CONFIG");
    if (config.empty()) {
        const std::wstring appdata = d1lw::envVar(L"APPDATA");
        if (!appdata.empty()) config = appdata + L"\\d1reimagined\\paths.json";
    }
    d1l::Json j;
    std::string err;
    const std::string text = config.empty() ? std::string() : readLocal(config);
    const bool haveConfig = !text.empty() && d1l::Json::parse(text, j, err) && j.isObject();
    const auto key = [&](const char* name) {
        const d1l::Json* v = haveConfig ? j.find(name) : nullptr;
        return v && v->isString() ? v->asString() : std::string();
    };
    // As D1Paths.ps1's ConvertTo-D1CleanPath: %VAR% is expanded and a leading ~ is the user's profile folder.
    const auto clean = [](const std::wstring& value) {
        if (value.empty()) return std::string();
        wchar_t buf[4096];
        const DWORD n = ExpandEnvironmentStringsW(value.c_str(), buf, static_cast<DWORD>(std::size(buf)));
        std::wstring v = n > 0 && n <= std::size(buf) ? std::wstring(buf) : value;
        if (v == L"~" || v.rfind(L"~\\", 0) == 0 || v.rfind(L"~/", 0) == 0) v = d1lw::envVar(L"USERPROFILE") + v.substr(1);
        return narrow(v);
    };
    in.envStaging = clean(d1lw::envVar(L"D1_STAGING"));
    in.envWorkspace = clean(d1lw::envVar(L"D1_WORKSPACE"));
    in.envRoot = clean(d1lw::envVar(L"D1_ROOT"));
    in.cfgStaging = clean(widen(key("staging")));
    in.cfgWorkspace = clean(widen(key("workspace")));
    in.cfgRoot = clean(widen(key("root")));
    if (!config.empty()) in.pathsJsonFolder = narrow(fs::path(config).parent_path().wstring());
    in.defaultRoot = d1l::defaultDataRoot(narrow(d1lw::envVar(L"LOCALAPPDATA")));
    in.tempFolder = narrow(d1lw::envVar(L"TEMP"));
    std::vector<std::wstring> folders;
    for (const std::string& f : d1l::networkSetupLogFolders(in)) folders.push_back(widen(f));
    return folders;
}

std::wstring newestNetworkSetupLog(const wchar_t* name, unsigned long long* writeTime) {
    std::wstring best;
    unsigned long long bestTime = 0;
    for (const std::wstring& dir : networkSetupLogFolders()) {
        const fs::path file = fs::path(dir) / name;
        if (!isPlainFolder(fs::path(dir)) || !isPlainFile(file)) continue;  // never through a link, as the script itself refuses
        WIN32_FILE_ATTRIBUTE_DATA info{};
        if (!GetFileAttributesExW(file.c_str(), GetFileExInfoStandard, &info)) continue;
        const unsigned long long t = (static_cast<unsigned long long>(info.ftLastWriteTime.dwHighDateTime) << 32) | info.ftLastWriteTime.dwLowDateTime;
        if (best.empty() || t > bestTime) {
            best = file.wstring();
            bestTime = t;
        }
    }
    if (writeTime) *writeTime = bestTime;
    return best;
}

std::string networkSetupLogText(unsigned long long notBefore, bool& fresh) {
    fresh = false;
    unsigned long long t = 0;
    const std::wstring file = newestNetworkSetupLog(L"d1-lab-net.log", &t);
    if (file.empty()) return {};
    fresh = t >= notBefore;
    return readTail(file, 256 * 1024);  // refuses an online-only file; converts UTF-16 and drops a byte order mark
}

void setEmulatorFolder(const std::wstring& folder) {
    std::lock_guard<std::mutex> guard(emulatorFolderLock());
    emulatorFolderStore() = folder;
}

void setIncludePlayTrace(bool include) { includeTrace = include; }

void openFolder(const std::wstring& folder) {
    if (folder.empty()) return;
    ShellExecuteW(nullptr, L"open", folder.c_str(), nullptr, nullptr, SW_SHOWNORMAL);
}

std::wstring collect(const std::wstring& root, const std::string& releaseLabel, const std::vector<d1l::CheckResult>& checks,
                     const std::wstring& launcherLog, const std::vector<std::wstring>& runRoots, std::vector<d1l::ReportFile>& all, const d1l::SessionFacts* session) {
    const d1l::SessionFacts sf = session ? *session : sessionFacts();  // a copy: a worker thread must not read the UI thread's facts while they change
    const d1l::Redaction hide = thisPcRedaction();
    std::vector<std::string> notes;

    // The PC's facts and Windows' records are read on their own threads, with a time limit, while the logs are read here.
    d1_diag::Inputs facts;
    facts.release = root;
    facts.data = runRoots.empty() ? std::wstring() : runRoots.front();
    facts.game = gameFolderFromPathsJson();
    const std::wstring emulatorDir = knownEmulatorFolder(root);
    facts.emulator = emulatorDir;
    facts.session = sf;
    const ULONGLONG deadline = GetTickCount64() + kFactsSeconds * 1000ull;
    const d1_diag::Async systemFacts([facts] { return d1_diag::systemText(facts); });
    const std::vector<std::string> releaseRoots = {narrow(root), narrow(d1lw::ownExeDir())};
    const d1_diag::Async windowsEvents([releaseRoots] { return d1_diag::windowsEventsText(releaseRoots); });

    std::vector<Source> sources;
    bool fromPrevious = false;
    const std::wstring run = lastRunFolder(launcherLog, &fromPrevious, sf.startedFileTime);
    if (run.empty()) {
        notes.push_back(sf.startedFileTime ? "no run folder for this start" : "no run folder is named in the start log or in the previous one");
    } else {
        const auto insideRoots = [&](const fs::path& p) {
            for (const std::wstring& r : runRoots) {
                if (d1l::pathInside(p, fs::path(r))) return true;
            }
            return false;
        };
        notes.push_back(d1l::runFolderNote(fromPrevious));
        if (const std::string n = d1l::chooseRelaySession(fromPrevious, relaySessionOf(run)).note; !n.empty()) notes.push_back(n);
        if (!insideRoots(fs::path(run))) {
            notes.push_back("the last run folder named in the start log is not inside the data folder, so its logs were left out");
        } else {
            if (!collectRunLogs(fs::path(run), sources)) notes.push_back("the run folder holds very many entries: only the first " + std::to_string(kMaxVisited) + " were looked at");
            const fs::path runPath(run);
            const fs::path parent = runPath.parent_path();
            const std::string runName = narrow(runPath.filename().wstring());
            // The session's own logs: the contained boot's folder "<time>-<name>" has "<name>\launcher.log" and "<name>.console" beside it
            // (an older layout) or one folder above it (a hosted start, under the staging folder).
            bool sessionLogs = false;
            for (const d1l::SessionLogPath& c : d1l::sessionLogPaths(runPath)) {
                bool any = false;
                if (isPlainFolder(c.dir) && insideRoots(c.dir) && isPlainFile(c.dir / L"launcher.log")) {
                    sources.push_back({"run-sibling/" + c.name + "/launcher.log", c.dir / L"launcher.log", kLogMax});
                    any = true;
                    // A mission1 session records its play trace in this folder (Start-D1Session.ps1: the contained boot's own folder is not known when
                    // the emulator's environment is set); the orbit and tower sessions record into the run folder, collected above.
                    if (isPlainFile(c.dir / L"playtrace.txt")) sources.push_back({"run-sibling/" + c.name + "/playtrace.txt", c.dir / L"playtrace.txt", kSmallMax});
                }
                if (isPlainFile(c.console) && insideRoots(c.console) && d1l::reportFileAllowed(narrow(c.console.filename().wstring()))) {
                    sources.push_back({"run-sibling/" + c.name + ".console", c.console, kLogMax});
                    any = true;
                }
                if (any) { sessionLogs = true; break; }
            }
            // A full-game run keeps them inside its own folder (boot.console, launcher.log), collected with the run's logs above.
            if (!sessionLogs && !isPlainFile(runPath / L"boot.console") && !isPlainFile(runPath / L"launcher.log")) notes.push_back("the session's console and launcher log were not found beside the run folder or the folder above it");
            // The two runs before this one: only their small files and the end of the emulator log.
            std::vector<d1l::DirInfo> dirs;
            std::error_code ec;
            size_t looked = 0;
            for (fs::directory_iterator it(parent, fs::directory_options::skip_permission_denied, ec), end; !ec && it != end && ++looked <= 2000; it.increment(ec)) {
                const std::string name = narrow(it->path().filename().wstring());
                if (isPlainFolder(it->path()) && (name == runName || looksLikeRun(it->path()))) dirs.push_back({name, fileTimeOf(it->path(), true)});
            }
            const std::vector<std::string> previous = d1l::pickPreviousRuns(dirs, runName, 2);
            for (size_t i = 0; i < previous.size(); ++i) addPreviousRun(parent / widen(previous[i]), static_cast<int>(i) + 1, sources);
            if (previous.size() < 2) notes.push_back(previous.empty() ? "no earlier run was found beside this one" : "only one earlier run was found beside this one");
        }
    }
    // The emulator's own log: the boot copies it into the run folder only when it ends, so a game still sitting on an error
    // screen has none there. Its live log (tail, same limits and redaction) stands in.
    {
        std::vector<std::string> names;
        for (const auto& s : sources) names.push_back(s.name);
        if (d1l::needsLiveEmulatorLog(names)) {
            std::string why;
            const fs::path live = liveEmulatorLog(emulatorDir, why);
            if (live.empty()) {
                notes.push_back(why);
            } else if (sf.startedFileTime && fileTimeOf(live, false) < sf.startedFileTime) {
                notes.push_back("the emulator's live log predates this start");
            } else {
                sources.push_back({d1l::kLiveEmulatorLogName, live, kEmulatorLogMax});
                notes.push_back("the run folder has no emulator.log yet, so the tail of the emulator's live log is included (emulator/shad_log.txt)");
            }
        }
        // Unhandled-fault summary (d1_crash.txt) written directly by the emulator if it crashed before flushing logs.
        std::string crashWhy;
        const fs::path crash = emulatorUserLogFile(emulatorDir, {L"user", L"log", L"d1_crash.txt"}, "crash summary", crashWhy);
        if (!crash.empty() && (!sf.startedFileTime || fileTimeOf(crash, false) >= sf.startedFileTime)) {
            sources.push_back({d1l::kEmulatorCrashName, crash, kSmallMax});
        }
    }
    for (const wchar_t* name : {L"destiny-launcher.log", L"destiny-launcher.prev.log", L"destiny-launcher-events.log", L"destiny-launcher-events.prev.log"}) {
        const fs::path p = fs::path(launcherLogFolder()) / name;
        std::error_code ec;
        if (!launcherLogFolder().empty() && fs::is_regular_file(p, ec)) sources.push_back({"launcher/" + narrow(name), p, kLogMax});
    }
    // The network setup's own logs (d1-lab-net.ps1): the newest of each, from the staging folder or the temp folder.
    {
        bool any = false;
        for (const wchar_t* name : {L"d1-lab-net.log", L"d1-lab-net-removed-rules.log"}) {
            const std::wstring found = newestNetworkSetupLog(name, nullptr);
            if (found.empty()) continue;
            sources.push_back({"setup/" + narrow(name), fs::path(found), kLogMax});
            any = true;
        }
        if (!any) notes.push_back("no network setup log was found (the network setup has not been run, or its log was removed; if Windows asked for another administrator "
                                      "account, the log is in that account's temp folder)");
    }

    std::vector<d1l::ReportFile> logs;
    size_t total = 0;
    std::string exitLogText, emulatorLogText;
    if (checks.empty()) {
        notes.push_back("the setup checks had not been run when this report was made, so no check results are listed (the launcher does not keep when the last ones ran)");
    }
    for (const Source& s : sources) {
        // An online-only file is looked at by its attributes only: it is never opened, so Windows never downloads it for a report.
        const DWORD attributes = GetFileAttributesW(s.path.c_str());
        if (attributes != INVALID_FILE_ATTRIBUTES && !d1l::mayOpenForReport(attributes)) {
            notes.push_back(d1l::onlineOnlyNote(d1l::redactUserPaths(s.name, hide)));
            continue;
        }
        std::string bytes = d1l::isPlaytraceName(s.name) ? readTrace(s.path) : readTail(s.path, s.maxBytes);
        if (bytes.empty()) continue;  // missing or empty: nothing to say
        if (d1l::isPlaytraceName(s.name) && !includeTrace) continue;
        const bool trace = d1l::isPlaytraceName(s.name);  // the play trace has its own cut (d1l::cutPlaytrace) and does not use up the logs' share
        if (!trace && total + bytes.size() > kTotal) {
            notes.push_back(s.name + " was left out: the report already holds " + std::to_string(total / (1024 * 1024)) + " MB of logs, which is as much as is read");
            continue;
        }
        if (!trace) total += bytes.size();
        if (!fromPrevious && s.name.size() >= 17 && s.name.compare(0, 4, "run/") == 0 && s.name.compare(s.name.size() - 17, 17, "emulator-exit.log") == 0 && exitLogText.empty()) exitLogText = bytes;
        if (!fromPrevious && (s.name == "run/emulator.log" || s.name == d1l::kLiveEmulatorLogName) && emulatorLogText.empty()) emulatorLogText = bytes;
        logs.push_back({d1l::redactUserPaths(s.name, hide), d1l::redactUserPaths(bytes, hide)});  // the entry's name is redacted like its text
    }
    d1l::orderReportFiles(logs);

    // The two fact files; a reader that ran out of time says so instead of being left out silently.
    std::string systemText, eventsText;
    if (!systemFacts.wait(deadline, systemText)) systemText = "system.txt: the PC's facts could not be read in " + std::to_string(kFactsSeconds) + " seconds, so they were left out.\n";
    if (!windowsEvents.wait(deadline, eventsText)) {
        eventsText = "windows-events.txt: Windows' event log could not be read in " + std::to_string(kFactsSeconds) + " seconds, so its records were left out.\n";
    }
    std::vector<d1l::ReportFile> files;
    files.push_back({"system.txt", d1l::redactUserPaths(systemText, hide)});
    files.push_back({"windows-events.txt", d1l::redactUserPaths(eventsText, hide)});
    for (d1l::ReportFile& f : logs) files.push_back(std::move(f));

    std::vector<std::string> names;
    for (const d1l::ReportFile& f : files) names.push_back(f.name);
    const std::string summary =
        d1l::buildSummaryText(releaseLabel, sf, d1l::parseEmulatorExitLog(exitLogText)) + d1l::fatalLinesText(emulatorLogText, hide);
    all.clear();
    all.push_back({"report.txt", d1l::buildReportText(releaseLabel, readLocal(root + L"\\RELEASE.txt"), checks, names, hide, notes, d1l::redactUserPaths(summary, hide))});
    for (d1l::ReportFile& f : files) all.push_back(std::move(f));
    // Server addresses the exact-value hiding could not know (a URL in a PowerShell error, a resolved address), then the names of the
    // entries once more, whatever put them there.
    d1l::hideServerAddresses(all);
    d1l::redactFileNames(all, hide);

    // Within the upload limit, shortened in a fixed order (see d1l::trimReportFilesStaged); report.txt says what was cut.
    d1l::StagedTrim trimmed = d1l::trimReportFilesStaged(std::move(all), d1l::kReportMaxBytes - d1l::kMetaReserve);
    all = std::move(trimmed.files);
    return {};
}

std::string emulatorLogForFailure(const std::wstring& runFolder, const std::wstring& root, unsigned long long maxLiveAgeSeconds) {
    constexpr size_t kHead = 1024 * 1024, kTail = 256 * 1024;
    // The run folder's copy (the boot copies it when the emulator ends); else the live log, but only one written since this session began, so an earlier start's
    // error is never shown for this one.
    std::vector<fs::path> candidates;
    if (!runFolder.empty()) {
        candidates.push_back(fs::path(runFolder) / L"emulator.log");
        candidates.push_back(fs::path(runFolder) / L"boot" / L"emulator.log");
    }
    std::string why;
    const fs::path live = liveEmulatorLog(knownEmulatorFolder(root), why);
    for (size_t i = 0; i <= candidates.size(); ++i) {
        const bool isLive = i == candidates.size();
        const fs::path& p = isLive ? live : candidates[i];
        if (p.empty() || !isPlainFile(p) || !d1l::mayOpenForReport(GetFileAttributesW(p.c_str()))) continue;  // never an online-only file
        if (isLive) {
            WIN32_FILE_ATTRIBUTE_DATA data{};
            if (!GetFileAttributesExW(p.c_str(), GetFileExInfoStandard, &data)) continue;
            FILETIME now{};
            GetSystemTimeAsFileTime(&now);
            const auto ticks = [](const FILETIME& t) { return (static_cast<unsigned long long>(t.dwHighDateTime) << 32) | t.dwLowDateTime; };
            if (ticks(now) > ticks(data.ftLastWriteTime) && ticks(now) - ticks(data.ftLastWriteTime) > maxLiveAgeSeconds * 10000000ull) continue;
        }
        HANDLE f = CreateFileW(p.c_str(), GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, nullptr, OPEN_EXISTING, 0, nullptr);
        if (f == INVALID_HANDLE_VALUE) continue;
        LARGE_INTEGER size{};
        GetFileSizeEx(f, &size);
        const unsigned long long total = static_cast<unsigned long long>(size.QuadPart);
        std::string out;
        const auto readUpTo = [&](size_t want) {
            char buf[65536];
            DWORD got = 0;
            size_t left = want;
            while (left && ReadFile(f, buf, static_cast<DWORD>(std::min(left, sizeof buf)), &got, nullptr) && got) {
                out.append(buf, got);
                left -= got;
            }
        };
        readUpTo(kHead);  // at most the first 1 MB ...
        if (total > kHead + kTail) {  // ... and the last 256 KB
            LARGE_INTEGER to{};
            to.QuadPart = static_cast<long long>(total - kTail);
            if (SetFilePointerEx(f, to, nullptr, FILE_BEGIN)) {
                out.push_back('\n');
                readUpTo(kTail);
            }
        } else if (total > kHead) {
            readUpTo(static_cast<size_t>(total - kHead));
        }
        CloseHandle(f);
        if (!out.empty()) return out;
    }
    return {};
}

bool emulatorRunLogReachedTower(const std::wstring& runFolder) {
    if (runFolder.empty()) return false;
    // This run's own copy only (the boot copies it when the emulator ends); never the live log, which another session may have written. Which files:
    // d1l::runLogFiles (emulator.log in the run folder, or boot/emulator.log when the start named the folder above it).
    return d1l::runFolderReachedTower(fs::path(runFolder), [](const fs::path& p) { return isPlainFile(p) && d1l::mayOpenForReport(GetFileAttributesW(p.c_str())); });
}

LiveLogRead readLiveEmulatorLog(const std::wstring& root, LiveLogCursor& cursor, unsigned long long notBefore) {
    LiveLogRead r;
    std::string why;
    const fs::path p = liveEmulatorLog(knownEmulatorFolder(root), why);  // no link on the way, a plain file
    if (p.empty() || !d1l::mayOpenForReport(GetFileAttributesW(p.c_str()))) return r;
    WIN32_FILE_ATTRIBUTE_DATA data{};
    if (!GetFileAttributesExW(p.c_str(), GetFileExInfoStandard, &data)) return r;
    const auto ticks = [](const FILETIME& t) { return (static_cast<unsigned long long>(t.dwHighDateTime) << 32) | t.dwLowDateTime; };
    if (ticks(data.ftLastWriteTime) < notBefore) return r;  // written before the emulator of this session started: an earlier session's log
    HANDLE f = CreateFileW(p.c_str(), GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, nullptr, OPEN_EXISTING, 0, nullptr);
    if (f == INVALID_HANDLE_VALUE) return r;
    LARGE_INTEGER size{};
    GetFileSizeEx(f, &size);
    const unsigned long long total = static_cast<unsigned long long>(size.QuadPart);
    // The file's identity (its creation time and its index on the volume): a new file under the same name, or the same one recreated, is not a
    // continuation even when it is already longer than what was read.
    BY_HANDLE_FILE_INFORMATION info{};
    unsigned long long created = 0, index = 0;
    if (GetFileInformationByHandle(f, &info)) {
        created = ticks(info.ftCreationTime);
        index = (static_cast<unsigned long long>(info.nFileIndexHigh) << 32) | info.nFileIndexLow;
    }
    unsigned long long& offset = cursor.offset;
    if (total < offset || (cursor.known && (created != cursor.created || index != cursor.index))) {  // the log starts again
        offset = 0;
        r.restarted = true;
    }
    cursor.known = true;
    cursor.created = created;
    cursor.index = index;
    r.usable = true;
    LARGE_INTEGER to{};
    to.QuadPart = static_cast<long long>(offset);
    if (total > offset && SetFilePointerEx(f, to, nullptr, FILE_BEGIN)) {
        const unsigned long long want = std::min<unsigned long long>(total - offset, 8u << 20);  // at most 8 MB a poll
        std::vector<char> buf(1 << 20);
        unsigned long long left = want;
        DWORD got = 0;
        while (left && ReadFile(f, buf.data(), static_cast<DWORD>(std::min<unsigned long long>(left, buf.size())), &got, nullptr) && got) {
            r.bytes.append(buf.data(), got);
            left -= got;
        }
        offset += r.bytes.size();
    }
    CloseHandle(f);
    return r;
}

std::wstring write(const std::wstring& root, const std::string& releaseLabel, const std::vector<d1l::CheckResult>& checks,
                   const std::wstring& launcherLog, const std::vector<std::wstring>& runRoots, std::wstring& zipPath, const d1l::SessionFacts* session, bool showInExplorer) {
    const std::wstring desktop = desktopFolder();
    if (desktop.empty()) {
        d1_events::write(L"bug report not written: the Desktop folder was not found");
        return L"The Desktop folder could not be found, so the report was not written.";
    }
    std::vector<d1l::ReportFile> all;
    if (const std::wstring problem = collect(root, releaseLabel, checks, launcherLog, runRoots, all, session); !problem.empty()) return problem;

    SYSTEMTIME t;
    GetLocalTime(&t);
    wchar_t stamp[40];
    swprintf(stamp, std::size(stamp), L"%04d%02d%02d-%02d%02d%02d", t.wYear, t.wMonth, t.wDay, t.wHour, t.wMinute, t.wSecond);
    const std::wstring file = desktop + L"\\ProjectTiger-report-" + stamp + L".zip";
    const std::string zip = d1l::makeZip(all);
    if (!d1lw::writeFile(file, zip)) {
        d1_events::write(L"bug report not written: the zip could not be written to the Desktop");
        return L"The report could not be written to " + file + L".";
    }
    d1_events::write(L"bug report saved to the Desktop: " + std::to_wstring(all.size()) + L" files, " + std::to_wstring(zip.size()) + L" bytes");
    zipPath = file;
    if (showInExplorer) {
        const std::wstring args = L"/select,\"" + file + L"\"";
        ShellExecuteW(nullptr, L"open", L"explorer.exe", args.c_str(), nullptr, SW_SHOWNORMAL);
    }
    return {};
}

std::wstring writeTo(const std::wstring& root, const std::string& releaseLabel, const std::vector<d1l::CheckResult>& checks,
                     const std::wstring& launcherLog, const std::vector<std::wstring>& runRoots, const std::wstring& file, const d1l::SessionFacts* session) {
    std::vector<d1l::ReportFile> all;
    if (const std::wstring problem = collect(root, releaseLabel, checks, launcherLog, runRoots, all, session); !problem.empty()) return problem;
    if (!d1lw::writeFile(file, d1l::makeZip(all))) return L"The report could not be written to " + file + L".";
    return {};
}

}  // namespace d1_report

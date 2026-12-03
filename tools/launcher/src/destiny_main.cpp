// SPDX-FileCopyrightText: Copyright 2026 xpbeats00-sudo (Platinum Banner)
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe: one Windows program to double-click.
//
// Adapted for D1 Reimagined from the Platinum Banner launcher by xpbeats00-sudo (window, job object,
// game-window watch and error dialogs are theirs). It starts this repository's own contained boot
// path (tools/launcher/Start-D1Session.ps1, which runs tools/ps4_setup/d1-full-game.ps1 or
// d1-agr-run.ps1) as a hidden child inside a job object that kills everything it started when the
// game window closes, the start is cancelled or this program ends. It shows a small start window until
// the game's own window appears and reports a failed start in a readable dialog.
//
// It changes no firewall rule, network adapter, hosts entry or system setting. Destiny.exe never elevates
// itself; in a tester release the Setup window can start tools\ps4_setup\d1-lab-net.cmd as administrator
// through Windows' own UAC prompt, only when the tester presses "Set up network (administrator)". The
// contained boot checks the lab network itself.
//
//   Destiny.exe                      the start window
//   Destiny.exe --orbit              start at once: the geared Guardian at orbit, the Director open
//   Destiny.exe --mission1           start at once: A Guardian Rises, hand-played
//   Destiny.exe --tower              start at once: the Tower, by the story's own door
//   Destiny.exe --dry-run [session]  print the commands each session would run; start nothing
#include <windows.h>
#include <shellapi.h>
#include <tlhelp32.h>

#include <algorithm>
#include <atomic>
#include <cstring>
#include <string>
#include <thread>
#include <vector>

#include <filesystem>
#include <memory>

#include "d1l/file_guard.h"
#include "d1l/session.h"
#include "destiny_settings.h"
#include "setup_wizard.h"
#include "win_util.h"

namespace {

constexpr wchar_t kClass[] = L"D1ReimaginedDestinyLauncher";
constexpr wchar_t kTitle[] = L"Destiny";
constexpr int kIdOrbit = 101, kIdMission = 102, kIdCancel = 103, kIdSettings = 104, kIdTower = 105, kIdSetup = 106;
constexpr UINT_PTR kTimer = 1;
constexpr UINT kMsgChecked = WM_APP + 1;  // the file check finished

enum class Phase { Choose, Checking, Starting, Playing };

struct App {
    std::wstring root;      // the repository (the folder above tools\launcher)
    std::wstring pwsh;      // PowerShell 7
    std::wstring logPath;   // what the start script wrote
    HWND window = nullptr, status = nullptr, detail = nullptr, orbit = nullptr, mission = nullptr, cancel = nullptr,
         settings = nullptr, tower = nullptr, setup = nullptr, towerNote = nullptr;
    HFONT titleFont = nullptr, textFont = nullptr;
    HANDLE job = nullptr, process = nullptr;
    Phase phase = Phase::Choose;
    d1l::Session session = d1l::Session::Orbit;
    ULONGLONG startedAt = 0;
    bool gameSeen = false;
    int exitCode = 0;
    std::atomic<bool> checking{false};
    std::wstring checkResult;  // set by the checking thread before kMsgChecked is posted
    std::wstring emulatorDir;  // where D1Paths.ps1 puts the emulator; set by the checking thread too
    // The emulator's files (config.json, the input_config ini files) while they are changed for the session.
    std::vector<std::unique_ptr<d1l::FileGuard>> guards;
    bool setupNeeded = false;  // tester mode: the preflight failed on something the setup window fixes
    std::wstring notice;  // shown on the start window: a stale recovery ran, a setting was ignored
} app;

using d1lw::exists;
using d1lw::narrow;
using d1lw::readFile;
using d1lw::widen;

constexpr wchar_t kScriptRel[] = L"\\tools\\launcher\\Start-D1Session.ps1";

// The repository: D1_REPO if it names one, else the nearest folder at or above the program that holds
// the session script and the lab's launcher (so Destiny.exe may sit in tools\launcher\build\bin).
std::wstring findRoot() {
    const auto holdsRepo = [](const std::wstring& dir) {
        return exists(dir + kScriptRel) && exists(dir + L"\\tools\\ps4_setup\\d1-full-game.ps1");
    };
    const std::wstring fromEnv = d1lw::envVar(L"D1_REPO");
    if (!fromEnv.empty() && holdsRepo(fromEnv)) return fromEnv;
    wchar_t exe[MAX_PATH * 4];
    GetModuleFileNameW(nullptr, exe, static_cast<DWORD>(std::size(exe)));
    std::wstring dir = exe;
    for (int i = 0; i < 8; ++i) {
        const size_t cut = dir.find_last_of(L"\\/");
        if (cut == std::wstring::npos) break;
        dir.resize(cut);
        if (holdsRepo(dir)) return dir;
    }
    return {};
}

std::wstring settingsFile() {
    const std::wstring appdata = d1lw::envVar(L"APPDATA");
    return appdata.empty() ? std::wstring() : appdata + L"\\d1reimagined\\launcher.env";
}

std::wstring logFile() {
    std::wstring base = d1lw::envVar(L"LOCALAPPDATA");
    if (base.empty()) base = d1lw::envVar(L"TEMP");
    d1lw::makeDirs(base + L"\\d1reimagined");
    return base + L"\\d1reimagined\\destiny-launcher.log";
}

std::string nowName() {
    SYSTEMTIME t;
    GetLocalTime(&t);
    return d1l::runName(t.wYear, t.wMonth, t.wDay, t.wHour, t.wMinute, t.wSecond);
}

d1l::Command commandFor(d1l::Session s, bool dryRun) {
    return d1l::sessionCommand(s, narrow(app.pwsh.empty() ? L"pwsh.exe" : app.pwsh), narrow(app.root + kScriptRel), nowName(),
                               exists(settingsFile()) ? narrow(settingsFile()) : std::string(), dryRun);
}

struct ProcessEntry {
    DWORD id;
    std::wstring name;
};
std::vector<ProcessEntry> allProcesses() {
    std::vector<ProcessEntry> list;
    HANDLE snap = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
    if (snap == INVALID_HANDLE_VALUE) return list;
    PROCESSENTRY32W e{};
    e.dwSize = sizeof e;
    for (BOOL ok = Process32FirstW(snap, &e); ok; ok = Process32NextW(snap, &e)) list.push_back({e.th32ProcessID, e.szExeFile});
    CloseHandle(snap);
    return list;
}

bool anyNamed(const std::vector<ProcessEntry>& all, std::initializer_list<const wchar_t*> names) {
    for (const ProcessEntry& p : all) {
        for (const wchar_t* n : names) {
            if (_wcsicmp(p.name.c_str(), n) == 0) return true;
        }
    }
    return false;
}

// The ids of every process in the job (the script, the servers, the emulator and what they started).
std::vector<DWORD> jobProcessIds() {
    std::vector<DWORD> ids;
    if (!app.job) return ids;
    constexpr size_t kMax = 512;
    std::vector<char> buffer(sizeof(JOBOBJECT_BASIC_PROCESS_ID_LIST) + kMax * sizeof(ULONG_PTR));
    auto* list = reinterpret_cast<JOBOBJECT_BASIC_PROCESS_ID_LIST*>(buffer.data());
    if (!QueryInformationJobObject(app.job, JobObjectBasicProcessIdList, list, static_cast<DWORD>(buffer.size()), nullptr)) return ids;
    for (DWORD i = 0; i < list->NumberOfProcessIdsInList; ++i) ids.push_back(static_cast<DWORD>(list->ProcessIdList[i]));
    return ids;
}

struct FindWindowState {
    const std::vector<DWORD>* ids;
    HWND found;
};
BOOL CALLBACK findGameWindow(HWND w, LPARAM p) {
    auto* s = reinterpret_cast<FindWindowState*>(p);
    DWORD pid = 0;
    GetWindowThreadProcessId(w, &pid);
    if (!IsWindowVisible(w) || GetWindow(w, GW_OWNER) != nullptr) return TRUE;
    if (std::find(s->ids->begin(), s->ids->end(), pid) == s->ids->end()) return TRUE;
    RECT r{};
    GetWindowRect(w, &r);
    if (r.right - r.left < 320 || r.bottom - r.top < 200) return TRUE;
    s->found = w;
    return FALSE;
}

// The emulator's window, among the processes this launcher started (never another shadPS4 on the PC).
HWND gameWindow(const std::vector<DWORD>& emulatorIds) {
    if (emulatorIds.empty()) return nullptr;
    FindWindowState s{&emulatorIds, nullptr};
    EnumWindows(findGameWindow, reinterpret_cast<LPARAM>(&s));
    return s.found;
}

void setStatus(const std::wstring& line, const std::wstring& detail = L"") {
    SetWindowTextW(app.status, line.c_str());
    SetWindowTextW(app.detail, detail.c_str());
}
void showChoice(bool choosing) {
    for (HWND h : {app.orbit, app.mission, app.tower, app.settings}) ShowWindow(h, choosing ? SW_SHOW : SW_HIDE);
    if (app.setup) ShowWindow(app.setup, choosing ? SW_SHOW : SW_HIDE);
    if (app.towerNote) ShowWindow(app.towerNote, choosing ? SW_SHOW : SW_HIDE);
    ShowWindow(app.cancel, choosing ? SW_HIDE : SW_SHOW);
}
void fail(const std::wstring& text) {
    MessageBoxW(app.window, text.c_str(), L"Destiny could not start", MB_OK | MB_ICONERROR);
}

// A line in %LOCALAPPDATA%\d1reimagined\destiny-launcher-events.log (kept across sessions, unlike the start log).
void logEvent(const std::wstring& line) {
    std::wstring base = d1lw::envVar(L"LOCALAPPDATA");
    if (base.empty()) base = d1lw::envVar(L"TEMP");
    d1lw::makeDirs(base + L"\\d1reimagined");
    HANDLE f = CreateFileW((base + L"\\d1reimagined\\destiny-launcher-events.log").c_str(), FILE_APPEND_DATA,
                           FILE_SHARE_READ | FILE_SHARE_WRITE, nullptr, OPEN_ALWAYS, FILE_ATTRIBUTE_NORMAL, nullptr);
    if (f == INVALID_HANDLE_VALUE) return;
    SYSTEMTIME t;
    GetLocalTime(&t);
    wchar_t stamp[40];
    swprintf(stamp, std::size(stamp), L"%04d-%02d-%02d %02d:%02d:%02d ", t.wYear, t.wMonth, t.wDay, t.wHour, t.wMinute, t.wSecond);
    const std::string bytes = narrow(stamp + line + L"\r\n");
    DWORD put = 0;
    WriteFile(f, bytes.data(), static_cast<DWORD>(bytes.size()), &put, nullptr);
    CloseHandle(f);
}

// Puts the emulator's files back to their original bytes (checked by length and hash) after a session changed them.
void restoreFiles() {
    std::wstring problems;
    for (auto& g : app.guards) {
        std::string error;
        if (!g->restore(error)) problems += widen(error) + L"\n";
    }
    app.guards.clear();
    if (!problems.empty()) {
        logEvent(L"restore failed: " + problems);
        MessageBoxW(app.window, problems.c_str(), L"Destiny: the emulator's files", MB_OK | MB_ICONERROR);
    }
}

void stopEverything() {
    if (app.job) {
        TerminateJobObject(app.job, 1);
        // The emulator rewrites config.json as it ends: wait until every process is gone (10 s, then up to 20 s
        // more if one is still alive) before the original files are put back.
        for (int i = 0; i < 600; ++i) {
            JOBOBJECT_BASIC_ACCOUNTING_INFORMATION info{};
            if (!QueryInformationJobObject(app.job, JobObjectBasicAccountingInformation, &info, sizeof info, nullptr) ||
                info.ActiveProcesses == 0) {
                break;
            }
            Sleep(50);
        }
        CloseHandle(app.job);
        app.job = nullptr;
    }
    if (app.process) {
        CloseHandle(app.process);
        app.process = nullptr;
    }
    restoreFiles();
}

const wchar_t* describe(d1l::Session s) {
    switch (s) {
    case d1l::Session::Mission1: return L"Mission 1: A Guardian Rises";
    case d1l::Session::Tower: return L"The Tower: the mission completes itself; hold CONTINUE when it appears";
    default: return L"Orbit, with the Director open";
    }
}

// Everything that can be checked before anything is started. Empty = ready. Runs on a worker thread:
// it starts PowerShell a few times (the lab's own path resolver, then the session's -DryRun, which
// checks every input the scripts need).
std::wstring preflight(d1l::Session s, std::wstring root, std::wstring pwsh) {
    // In tester mode a failure of the setup (not "already running") opens the setup window instead of an error dialog.
    app.setupNeeded = false;
    const bool tester = d1l_wizard::testerMode();
    const auto needsSetup = [tester](std::wstring message) {
        app.setupNeeded = tester;
        return message;
    };
    if (pwsh.empty()) {
        return needsSetup(L"PowerShell 7 (pwsh.exe) was not found.\n\nInstall it (https://aka.ms/powershell) and start Destiny again.");
    }
    const auto all = allProcesses();
    if (anyNamed(all, {L"shadPS4.exe", L"d1-responder.exe", L"shadnet-server.exe", L"d1-activity-host.exe"})) {
        return L"Destiny or its local servers are already running.\n\nClose the game window, wait a few seconds and try again.";
    }
    std::string out;
    DWORD code = 0;
    // The lab's own resolver: D1_ROOT (or %APPDATA%\\d1reimagined\\paths.json) names the lab folder.
    const std::wstring paths = L"\"" + pwsh + L"\" -NoProfile -ExecutionPolicy Bypass -File \"" + root + L"\\tools\\ps4_setup\\D1Paths.ps1\" ShadPS4";
    if (!d1lw::runCapture(paths, root, 60000, out, code) || code != 0) {
        const std::string tail = d1l::lastLines(out, 6);
        return needsSetup(L"The D1 folders are not set up.\n\nSet the environment variable D1_ROOT to your lab folder, or create "
               L"%APPDATA%\\d1reimagined\\paths.json (see \"Local paths\" in ps4\\README.md and tools\\ps4_setup\\README.md).\n\n" +
               widen(tail));
    }
    std::wstring emulatorDir = widen(d1l::lastLines(out, 1));
    if (!exists(emulatorDir + L"\\shadPS4.exe")) {
        return needsSetup(L"The emulator was not found.\n\nExpected shadPS4.exe in " + emulatorDir +
               L".\nBuild or install the project's shadPS4 fork there (tools\\ps4_setup\\README.md) or set D1_SHADPS4.");
    }
    app.emulatorDir = emulatorDir;
    // Tester mode: the setup's own checks too (the network block for this emulator, the pinned manifest...). The
    // dry run below cannot see them, and the contained boot refuses a start without them after the servers are up.
    if (tester) {
        const std::wstring setupProblems = d1l_wizard::blockingProblems(root, pwsh);
        if (!setupProblems.empty()) {
            return needsSetup(L"The setup is not finished.\n\n" + setupProblems);
        }
    }
    // The session's own dry run lists every input it needs and says MISSING or NOT READY for the ones it lacks.
    out.clear();
    const d1l::Command dry = d1l::sessionCommand(s, narrow(pwsh), narrow(root + kScriptRel), nowName(),
                                                 exists(settingsFile()) ? narrow(settingsFile()) : std::string(), true);
    if (!d1lw::runCapture(widen(dry.line()), root, 240000, out, code)) {
        return L"Checking the files for this start did not finish in four minutes.\n\n" + widen(d1l::lastLines(out, 8));
    }
    std::string problems;
    size_t pos = 0;
    while (pos < out.size()) {
        size_t end = out.find('\n', pos);
        if (end == std::string::npos) end = out.size();
        const std::string line = d1l::lastLines(out.substr(pos, end - pos), 1);
        pos = end + 1;
        if (line.find("MISSING") != std::string::npos || line.find("NOT READY") != std::string::npos ||
            line.rfind("  - ", 0) == 0) {
            problems += line + "\n";
        }
    }
    if (code != 0 && problems.empty()) problems = d1l::lastLines(out, 10);
    if (!problems.empty()) {
        return needsSetup(L"Something this start needs is missing.\n\n" + widen(d1l::lastLines(problems, 14)) +
                          L"\n\nThe lab network is set up once with tools\\ps4_setup\\d1-lab-net.cmd (see docs\\full-game-test.md).");
    }
    return {};
}

// What a session changes in the emulator's folder, all of it undone when the session ends (FileGuard): the render
// size in user\config.json and the player's key bindings in user\input_config. Backups left by a session that
// was killed are put back first (a partial or mismatching one is not: that file is left alone and the change is
// skipped for it). Returns false (with the reason) when the start must stop.
bool applySessionFiles(std::wstring& problem) {
    app.notice.clear();
    if (app.emulatorDir.empty()) return true;
    const std::filesystem::path user = std::filesystem::path(app.emulatorDir) / L"user";
    const std::wstring appdata = d1lw::envVar(L"APPDATA");
    const std::filesystem::path owned = std::filesystem::path(appdata) / L"d1reimagined" / L"input";

    std::vector<std::string> warnings;
    const d1l::LauncherSettings v = d1l::settingsFromKnobs(d1l::parseKnobs(readFile(settingsFile()), &warnings));
    for (const std::string& w : warnings) logEvent(L"settings: " + widen(w));
    if (!warnings.empty()) app.notice = L"some settings were ignored (see destiny-launcher-events.log)";

    struct Target {
        std::filesystem::path file;
        std::string newBytes;  // the bytes this session wants there ("" = leave it alone)
        bool wantsSize;
    };
    std::vector<Target> targets;
    targets.push_back({user / L"config.json", {}, v.width != 1920 || v.height != 1080});
    for (const wchar_t* name : {L"d1-pc.ini", L"d1-kbm-prompts.ini"}) {
        std::string bytes;
        if (v.pcLayout && d1l::readFileBytes(owned / name, bytes) && !bytes.empty()) targets.push_back({user / L"input_config" / name, bytes, false});
        else targets.push_back({user / L"input_config" / name, {}, false});
    }
    for (Target& t : targets) {
        auto guard = std::make_unique<d1l::FileGuard>(t.file);
        std::string error;
        bool recovered = false;
        if (!guard->recoverStale(error, recovered)) {
            // Left alone and logged; this session does not change that file on top of an unverified backup.
            logEvent(widen(error));
            app.notice = widen(error);
            continue;
        }
        if (recovered) {
            const std::wstring what = L"restored " + t.file.filename().wstring() + L" left by an earlier session that did not end cleanly";
            logEvent(what);
            app.notice = what;
        }
        if (t.wantsSize) {
            // No size chosen (the default 1920 x 1080): config.json is never touched.
            if (!guard->applyVideoSize(v.width, v.height, error) && !error.empty()) {
                problem = L"The render size could not be applied for this session: " + widen(error) + L".";
                app.guards.push_back(std::move(guard));
                return false;
            }
        } else if (!t.newBytes.empty()) {
            if (!guard->apply(t.newBytes, error) && !error.empty()) {
                problem = L"Your key bindings could not be applied for this session: " + widen(error) + L".";
                app.guards.push_back(std::move(guard));
                return false;
            }
        }
        if (guard->active()) app.guards.push_back(std::move(guard));
    }
    return true;
}

// Never runs the script outside the job: any failure to make the job or to put the (suspended) script in it
// terminates the script and stops the start.
void launch() {
    std::wstring problem;
    if (!applySessionFiles(problem)) {
        restoreFiles();
        app.phase = Phase::Choose;
        showChoice(true);
        setStatus(L"Choose where to start");
        fail(problem);
        return;
    }
    const auto giveUp = [&](const std::wstring& why) {
        stopEverything();
        app.phase = Phase::Choose;
        showChoice(true);
        setStatus(L"Choose where to start");
        fail(why);
    };
    const d1l::Command cmd = commandFor(app.session, false);
    std::wstring wide = widen(cmd.line());

    app.job = CreateJobObjectW(nullptr, nullptr);
    if (!app.job) return giveUp(L"The job object that stops everything with the game could not be created (Windows error " + std::to_wstring(GetLastError()) + L").");
    JOBOBJECT_EXTENDED_LIMIT_INFORMATION limits{};
    limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;  // nothing outlives this program
    if (!SetInformationJobObject(app.job, JobObjectExtendedLimitInformation, &limits, sizeof limits)) {
        return giveUp(L"The job object could not be set to stop everything on close (Windows error " + std::to_wstring(GetLastError()) + L").");
    }

    SECURITY_ATTRIBUTES inherit{sizeof(SECURITY_ATTRIBUTES), nullptr, TRUE};
    HANDLE log = CreateFileW(app.logPath.c_str(), GENERIC_WRITE, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, &inherit,
                             CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, nullptr);
    HANDLE nul = CreateFileW(L"NUL", GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE, &inherit, OPEN_EXISTING, 0, nullptr);
    STARTUPINFOW si{};
    si.cb = sizeof si;
    si.dwFlags = STARTF_USESTDHANDLES;
    si.hStdInput = nul;
    si.hStdOutput = log;
    si.hStdError = log;
    PROCESS_INFORMATION pi{};
    const BOOL ok = CreateProcessW(nullptr, wide.data(), nullptr, nullptr, TRUE, CREATE_NO_WINDOW | CREATE_SUSPENDED, nullptr,
                                   app.root.c_str(), &si, &pi);
    const DWORD error = GetLastError();
    if (log != INVALID_HANDLE_VALUE) CloseHandle(log);
    if (nul != INVALID_HANDLE_VALUE) CloseHandle(nul);
    if (!ok) return giveUp(L"The start script could not be run (Windows error " + std::to_wstring(error) + L").");
    if (!AssignProcessToJobObject(app.job, pi.hProcess)) {
        const DWORD e = GetLastError();
        TerminateProcess(pi.hProcess, 1);  // it never ran: it was created suspended
        CloseHandle(pi.hThread);
        CloseHandle(pi.hProcess);
        return giveUp(L"The start script could not be put in the job object, so it was not started (Windows error " + std::to_wstring(e) + L").");
    }
    ResumeThread(pi.hThread);
    CloseHandle(pi.hThread);
    app.process = pi.hProcess;
    app.phase = Phase::Starting;
    app.startedAt = GetTickCount64();
    app.gameSeen = false;
    setStatus(L"Starting the local servers\x2026", app.notice.empty() ? std::wstring(describe(app.session)) : app.notice);
    SetTimer(app.window, kTimer, 500, nullptr);
}

void start(d1l::Session s) {
    if (s == d1l::Session::Tower && d1l_wizard::testerMode()) {  // the release does not bring the Tower's setup yet
        MessageBoxW(app.window, L"The Tower needs extra setup (coming later).", kTitle, MB_OK | MB_ICONINFORMATION);
        return;
    }
    if (app.phase != Phase::Choose || app.checking.exchange(true)) return;
    app.session = s;
    app.phase = Phase::Checking;
    showChoice(false);
    setStatus(L"Checking your files\x2026", describe(s));
    HWND window = app.window;
    std::thread([s, window, root = app.root, pwsh = app.pwsh] {
        app.checkResult = preflight(s, root, pwsh);
        PostMessageW(window, kMsgChecked, 0, 0);
    }).detach();
}

void checked() {
    app.checking = false;
    if (app.phase != Phase::Checking) return;  // cancelled meanwhile
    if (!app.checkResult.empty()) {
        app.phase = Phase::Choose;
        showChoice(true);
        setStatus(L"Choose where to start");
        if (app.setupNeeded) {
            setStatus(L"Setup is not finished", L"The setup window shows what to fix");
            d1l_wizard::open(app.window, app.root, app.pwsh, app.textFont, true);
        } else {
            fail(app.checkResult);
        }
        return;
    }
    launch();
}

// The last line the start script wrote, for the start window (the first start builds the servers).
std::wstring lastLogLine() {
    std::string text = readFile(app.logPath);
    if (text.size() > 8192) text.erase(0, text.size() - 8192);
    std::wstring line = widen(d1l::lastLines(text, 1));
    if (line.size() > 70) line = line.substr(0, 67) + L"...";
    return line;
}

void tick() {
    if (!app.process) return;
    const bool scriptEnded = WaitForSingleObject(app.process, 0) == WAIT_OBJECT_0;
    const auto all = allProcesses();
    const auto inJob = jobProcessIds();
    std::vector<DWORD> emulators;
    for (const ProcessEntry& p : all) {
        if (_wcsicmp(p.name.c_str(), L"shadPS4.exe") == 0 && std::find(inJob.begin(), inJob.end(), p.id) != inJob.end()) {
            emulators.push_back(p.id);
        }
    }
    HWND game = gameWindow(emulators);
    if (game) {
        if (!app.gameSeen) {
            app.gameSeen = true;
            app.phase = Phase::Playing;
            ShowWindow(app.window, SW_HIDE);
            SetForegroundWindow(game);
        }
        wchar_t title[64] = L"";
        GetWindowTextW(game, title, static_cast<int>(std::size(title)));
        if (wcscmp(title, kTitle) != 0) SetWindowTextW(game, kTitle);
    } else if (!app.gameSeen) {
        const ULONGLONG seconds = (GetTickCount64() - app.startedAt) / 1000;
        const std::wstring head = (emulators.empty() ? L"Starting the local servers\x2026  " : L"Starting the game\x2026  ") +
                                  std::to_wstring(seconds) + L" s";
        setStatus(head, app.notice.empty() ? lastLogLine() : app.notice);
    }

    // The session is over when the game window has closed (the emulator is gone), or when the start
    // failed before any window appeared.
    const bool gameClosed = app.gameSeen && emulators.empty();
    // A pwsh left in the job after the script ended is the contained boot, still checking containment: not a failure yet
    // (stopping it then would also lose its refusal message).
    bool bootAlive = false;
    for (const ProcessEntry& p : all) {
        if (_wcsicmp(p.name.c_str(), L"pwsh.exe") == 0 && std::find(inJob.begin(), inJob.end(), p.id) != inJob.end()) bootAlive = true;
    }
    const bool startFailed = !app.gameSeen && scriptEnded && inJob.size() <= 1 && emulators.empty() && !bootAlive;
    DWORD code = 0;
    if (scriptEnded) GetExitCodeProcess(app.process, &code);
    const bool scriptFailed = !app.gameSeen && scriptEnded && code != 0;
    if (!gameClosed && !startFailed && !scriptFailed) return;

    KillTimer(app.window, kTimer);
    stopEverything();  // the job: also ends every server and helper the script left behind
    if (!app.gameSeen) {
        const std::string log = readFile(app.logPath);
        const std::string tail = d1l::lastLines(log, 14);
        // The contained boot's refusal ("Refusing ...") is in the run folder, not in the start log.
        std::string refused, bootErr;
        const std::wstring runFolder = widen(d1l::runFolderFromLog(log));
        if (!runFolder.empty()) {
            refused = readFile(runFolder + L"\\boot-refused.txt");
            bootErr = readFile(runFolder + L"\\boot.err");
        }
        const bool tester = d1l_wizard::testerMode();
        const std::string text = d1l::startFailureText(refused, bootErr, tail, narrow(app.logPath), tester);
        ShowWindow(app.window, SW_SHOW);
        app.exitCode = 1;
        app.phase = Phase::Choose;  // let the player fix the cause and try again
        showChoice(true);
        setStatus(L"Choose where to start");
        fail(widen(text));
        if (tester && !(refused.empty() && bootErr.empty())) d1l_wizard::open(app.window, app.root, app.pwsh, app.textFont, true);
        return;
    }
    DestroyWindow(app.window);
}

LRESULT CALLBACK wndProc(HWND w, UINT msg, WPARAM wp, LPARAM lp) {
    switch (msg) {
    case WM_COMMAND:
        if (LOWORD(wp) == kIdOrbit) start(d1l::Session::Orbit);
        if (LOWORD(wp) == kIdMission) start(d1l::Session::Mission1);
        if (LOWORD(wp) == kIdSetup) d1l_wizard::open(w, app.root, app.pwsh, app.textFont, false);
        if (LOWORD(wp) == kIdTower) start(d1l::Session::Tower);
        if (LOWORD(wp) == kIdSettings) d1l_settings::open(w, app.root, app.pwsh, app.textFont);
        if (LOWORD(wp) == kIdCancel) SendMessageW(w, WM_CLOSE, 0, 0);
        return 0;
    case WM_TIMER:
        tick();
        return 0;
    case kMsgChecked:
        checked();
        return 0;
    case WM_QUERYENDSESSION:
        return TRUE;  // allowed; the job is stopped and the emulator's files restored when the session really ends
    case WM_ENDSESSION:
        if (wp) {
            KillTimer(w, kTimer);
            stopEverything();
        }
        return 0;
    case WM_CTLCOLORSTATIC: {
        HDC dc = reinterpret_cast<HDC>(wp);
        SetBkMode(dc, TRANSPARENT);
        SetTextColor(dc, reinterpret_cast<HWND>(lp) == app.detail ? RGB(150, 160, 175) : RGB(235, 238, 243));
        return static_cast<LRESULT>(GetClassLongPtrW(w, GCLP_HBRBACKGROUND));
    }
    case WM_PAINT: {
        PAINTSTRUCT ps;
        HDC dc = BeginPaint(w, &ps);
        RECT r;
        GetClientRect(w, &r);
        r.top = 26;
        r.bottom = 86;
        SetBkMode(dc, TRANSPARENT);
        SetTextColor(dc, RGB(255, 255, 255));
        HGDIOBJ old = SelectObject(dc, app.titleFont);
        DrawTextW(dc, L"D E S T I N Y", -1, &r, DT_CENTER | DT_SINGLELINE | DT_VCENTER);
        SelectObject(dc, old);
        EndPaint(w, &ps);
        return 0;
    }
    case WM_CLOSE:
        KillTimer(w, kTimer);
        stopEverything();
        DestroyWindow(w);
        return 0;
    case WM_DESTROY:
        PostQuitMessage(0);
        return 0;
    default:
        return DefWindowProcW(w, msg, wp, lp);
    }
}

HWND child(const wchar_t* cls, const wchar_t* text, DWORD style, int x, int y, int cx, int cy, int id) {
    HWND h = CreateWindowExW(0, cls, text, WS_CHILD | style, x, y, cx, cy, app.window,
                             reinterpret_cast<HMENU>(static_cast<INT_PTR>(id)), GetModuleHandleW(nullptr), nullptr);
    SendMessageW(h, WM_SETFONT, reinterpret_cast<WPARAM>(app.textFont), TRUE);
    return h;
}

// --- --dry-run: print, start nothing -------------------------------------------------------------------

void emit(const std::string& text) {
    HANDLE h = GetStdHandle(STD_OUTPUT_HANDLE);
    if (!h || h == INVALID_HANDLE_VALUE) {
        AttachConsole(ATTACH_PARENT_PROCESS);
        h = CreateFileW(L"CONOUT$", GENERIC_WRITE, FILE_SHARE_WRITE, nullptr, OPEN_EXISTING, 0, nullptr);
    }
    if (!h || h == INVALID_HANDLE_VALUE) return;
    DWORD mode = 0;
    DWORD done = 0;
    if (GetConsoleMode(h, &mode)) {
        const std::wstring w = widen(text);
        WriteConsoleW(h, w.data(), static_cast<DWORD>(w.size()), &done, nullptr);
    } else {
        WriteFile(h, text.data(), static_cast<DWORD>(text.size()), &done, nullptr);
    }
}

int dryRun(const std::vector<d1l::Session>& sessions) {
    std::string out = "Destiny.exe --dry-run: nothing is started, written or changed.\n";
    out += "repository:        " + (app.root.empty() ? std::string("<not found: Destiny.exe must sit inside the repository>") : narrow(app.root)) + "\n";
    out += "PowerShell:        " + (app.pwsh.empty() ? std::string("<pwsh.exe not found: install PowerShell 7>") : narrow(app.pwsh)) + "\n";
    out += "settings file:     " + narrow(settingsFile()) + (exists(settingsFile()) ? "" : "  (not written yet: the profile's own values)") + "\n";
    out += "start log:         " + narrow(logFile()) + "\n";
    out += "job object:        every process the command starts is put in one job, killed when the game window closes\n";
    if (app.root.empty()) {
        emit(out);
        return 1;
    }
    {
        // The emulator's config.json: touched only when a size is chosen, and put back byte for byte afterwards.
        std::vector<std::string> warnings;
        const d1l::LauncherSettings v = d1l::settingsFromKnobs(d1l::parseKnobs(readFile(settingsFile()), &warnings));
        for (const std::string& w : warnings) out += "settings warning:  " + w + "\n";
        if (v.width == 1920 && v.height == 1080) {
            out += "emulator config:   user\\config.json is not touched (no render size chosen in Settings)\n";
        } else {
            out += "emulator config:   would set D1Video " + std::to_string(v.width) + "x" + std::to_string(v.height) +
                   " in <emulator>\\user\\config.json for the session, after saving the original bytes (length and hash recorded) beside it; "
                   "the original is put back (verified) when the game closes, on cancel or error, or at the next start if the launcher was killed\n";
        }
        const std::wstring appdata = d1lw::envVar(L"APPDATA");
        const bool ownBindings = v.pcLayout && !appdata.empty() && exists(appdata + L"\\d1reimagined\\input\\d1-pc.ini");
        out += ownBindings ? "emulator input:    would copy your key bindings (%APPDATA%\\d1reimagined\\input) into <emulator>\\user\\input_config for the "
                             "session only, and put the originals back at its end\n"
                           : "emulator input:    user\\input_config is not touched (no key bindings of your own)\n";
    }
    for (const d1l::Session s : sessions) {
        const d1l::Command cmd = commandFor(s, false);
        out += std::string("\n== ") + d1l::sessionId(s) + " ==\n";
        out += "launcher runs (hidden, working directory = the repository):\n  " + cmd.line() + "\n";
        if (!app.pwsh.empty()) {
            // The script's own -DryRun says what it would run in turn (the lab scripts' command lines).
            std::string text;
            DWORD code = 0;
            const d1l::Command dry = commandFor(s, true);
            if (d1lw::runCapture(widen(dry.line()), app.root, 240000, text, code)) {
                out += "which, in turn, would run (" + dry.line() + "):\n";
                std::string line;
                for (const char c : text) {
                    if (c == '\n') {
                        out += "  " + line + "\n";
                        line.clear();
                    } else if (c != '\r') {
                        line.push_back(c);
                    }
                }
                if (!line.empty()) out += "  " + line + "\n";
            } else {
                out += "  (the script's own dry run did not finish)\n" + text;
            }
        }
    }
    emit(out);
    return 0;
}

}  // namespace

int WINAPI wWinMain(HINSTANCE instance, HINSTANCE, PWSTR, int) {
    app.root = findRoot();
    app.pwsh = d1lw::findPwsh();

    // Arguments.
    bool wantDry = false;
    std::vector<d1l::Session> picked;
    int autostart = 0;
    int argc = 0;
    if (LPWSTR* argv = CommandLineToArgvW(GetCommandLineW(), &argc)) {
        for (int i = 1; i < argc; ++i) {
            if (_wcsicmp(argv[i], L"--dry-run") == 0) wantDry = true;
            if (_wcsicmp(argv[i], L"--orbit") == 0) { picked.push_back(d1l::Session::Orbit); autostart = kIdOrbit; }
            if (_wcsicmp(argv[i], L"--mission1") == 0) { picked.push_back(d1l::Session::Mission1); autostart = kIdMission; }
            if (_wcsicmp(argv[i], L"--tower") == 0) { picked.push_back(d1l::Session::Tower); autostart = kIdTower; }
        }
        LocalFree(argv);
    }
    if (wantDry) {
        if (picked.empty()) picked = {d1l::Session::Orbit, d1l::Session::Mission1, d1l::Session::Tower};
        return dryRun(picked);
    }

    // One launcher at a time.
    HANDLE once = CreateMutexW(nullptr, TRUE, L"Local\\D1ReimaginedDestinyLauncher");
    if (GetLastError() == ERROR_ALREADY_EXISTS) {
        MessageBoxW(nullptr, L"Destiny is already starting or running.", kTitle, MB_OK | MB_ICONINFORMATION);
        return 1;
    }
    if (app.root.empty()) {
        MessageBoxW(nullptr,
                    L"Destiny.exe must stay inside the D1 Reimagined repository (it looks for tools\\launcher\\Start-D1Session.ps1 "
                    L"in the folders above it), or set D1_REPO to the repository.",
                    L"Destiny could not start", MB_OK | MB_ICONERROR);
        return 1;
    }
    app.logPath = logFile();

    WNDCLASSW wc{};
    wc.lpfnWndProc = wndProc;
    wc.hInstance = instance;
    wc.lpszClassName = kClass;
    wc.hCursor = LoadCursorW(nullptr, IDC_ARROW);
    wc.hbrBackground = CreateSolidBrush(RGB(18, 22, 30));
    RegisterClassW(&wc);

    const int width = 520, height = 320;
    const int x = (GetSystemMetrics(SM_CXSCREEN) - width) / 2, y = (GetSystemMetrics(SM_CYSCREEN) - height) / 2;
    app.window = CreateWindowExW(0, kClass, kTitle, WS_OVERLAPPED | WS_CAPTION | WS_SYSMENU | WS_MINIMIZEBOX, x, y, width, height,
                                 nullptr, nullptr, instance, nullptr);
    app.titleFont = CreateFontW(34, 0, 0, 0, FW_LIGHT, 0, 0, 0, DEFAULT_CHARSET, 0, 0, CLEARTYPE_QUALITY, 0, L"Segoe UI");
    app.textFont = CreateFontW(18, 0, 0, 0, FW_NORMAL, 0, 0, 0, DEFAULT_CHARSET, 0, 0, CLEARTYPE_QUALITY, 0, L"Segoe UI");
    RECT client;
    GetClientRect(app.window, &client);
    const int cw = client.right;
    app.status = child(L"STATIC", L"Choose where to start", SS_CENTER | WS_VISIBLE, 0, 104, cw, 24, 0);
    app.detail = child(L"STATIC", L"", SS_CENTER | WS_VISIBLE, 0, 130, cw, 22, 0);
    app.orbit = child(L"BUTTON", L"Play (orbit)", BS_DEFPUSHBUTTON | WS_VISIBLE | WS_TABSTOP, cw / 2 - 235, 176, 130, 40, kIdOrbit);
    app.mission = child(L"BUTTON", L"Mission 1", BS_PUSHBUTTON | WS_VISIBLE | WS_TABSTOP, cw / 2 - 65, 176, 130, 40, kIdMission);
    app.tower = child(L"BUTTON", L"The Tower", BS_PUSHBUTTON | WS_VISIBLE | WS_TABSTOP, cw / 2 + 105, 176, 130, 40, kIdTower);
    const bool tester = d1l_wizard::testerMode();
    app.settings = child(L"BUTTON", L"Settings", BS_PUSHBUTTON | WS_VISIBLE | WS_TABSTOP, tester ? cw / 2 - 130 : cw / 2 - 60, 226, 120, 30, kIdSettings);
    if (tester) {
        // The tester release: first-run setup is re-runnable, and the Tower needs setup the release does not bring yet.
        app.setup = child(L"BUTTON", L"Setup", BS_PUSHBUTTON | WS_VISIBLE | WS_TABSTOP, cw / 2 + 10, 226, 120, 30, kIdSetup);
        EnableWindow(app.tower, FALSE);
        app.towerNote = child(L"STATIC", L"The Tower needs extra setup (coming later)", SS_CENTER | WS_VISIBLE, 0, 264, cw, 22, 0);
    }
    app.cancel = child(L"BUTTON", L"Cancel", BS_PUSHBUTTON, cw / 2 - 60, 180, 120, 34, kIdCancel);
    ShowWindow(app.window, SW_SHOW);

    // Destiny.exe --orbit / --mission1 / --tower starts at once (for shortcuts).
    if (autostart) PostMessageW(app.window, WM_COMMAND, autostart, 0);

    MSG msg;
    while (GetMessageW(&msg, nullptr, 0, 0) > 0) {
        if (d1l_settings::preTranslate(msg)) continue;
        if (d1l_wizard::preTranslate(msg)) continue;
        if (d1l_wizard::window() && IsDialogMessageW(d1l_wizard::window(), &msg)) continue;
        if (d1l_settings::window() && IsDialogMessageW(d1l_settings::window(), &msg)) continue;
        if (!IsDialogMessageW(app.window, &msg)) {
            TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
    }
    stopEverything();
    if (once) CloseHandle(once);
    return app.exitCode;
}

// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - the first-run Setup screen (see setup_wizard.h and d1l/setup.h for the logic).
//
// Saving writes %APPDATA%\d1reimagined\paths.json (the other keys already there are kept), then runs
//   pwsh -NoProfile -File <release>\tools\ps4_setup\d1-tester-setup.ps1 -Json
// on a worker thread and shows one row per check. The one-time steps run on worker threads too: the
// game-data manifest (the same script with -MakeManifest) and the lab network (d1-lab-net.cmd, started with
// the "runas" verb so Windows asks the tester to approve it). This program never gains administrator
// rights itself. The screen is drawn with Dear ImGui inside the main window (ui_draw.h); the workers and
// every check of the former Win32 window are unchanged.
#include "setup_wizard.h"

#include <shellapi.h>
#include <shlobj.h>

#include <algorithm>
#include <atomic>
#include <chrono>
#include <cmath>
#include <condition_variable>
#include <cstdio>
#include <cstring>
#include <filesystem>
#include <fstream>
#include <memory>
#include <mutex>
#include <string>
#include <thread>
#include <vector>

#include "bug_report.h"
#include "event_log.h"
#include "hosted_win.h"
#include "report_upload.h"
#include "ui_controls.h"
#include "d1l/json.h"
#include "d1l/setup.h"
#include "ui_draw.h"
#include "win_util.h"

namespace d1l_wizard {
namespace {

using d1lw::exists;
using d1lw::narrow;
using d1lw::widen;

enum class Job { Check, Prepare, Network, Find, InstallPwsh, RenameUpdate };
enum class View { Checks, Found };  // what the right-hand panel lists

// What one worker produces. Owned by shared_ptr so a worker never touches memory the screen has dropped.
struct JobState {
    Job job = Job::Check;
    std::wstring root, pwsh;
    std::wstring dataRoot;  // the data folder box, for the free-space check
    d1l::FindResult found;  // Job::Find
    bool findRan = false;
    std::wstring warning;   // shown with the result, does not stop the job (low disk space)
    std::vector<d1l::CheckResult> checks;
    unsigned long exitCode = 1;
    std::string servers;  // "hosted" or "local" from the check output's first line, "" when the script printed none
    std::wstring note;  // a problem that stopped the job (script missing, UAC declined...)
    bool networkLeftRunning = false;  // the elevated network setup outlived the wait
    bool networkFailed = false;  // the network setup ended with a non-zero exit code (its button stays on the screen)
    Summary::Problem problem = Summary::Problem::None;
    std::wstring newPwsh;  // Job::InstallPwsh: where pwsh.exe is after the install ("" when it still is not found)
};

constexpr size_t kBox = 2048;

struct Wizard {
    bool open = false;
    HWND notify = nullptr;  // the main window: gets kMsgDone
    std::wstring root, pwsh;
    char data[kBox] = "";  // UTF-8 text of the two boxes
    char game[kBox] = "";
    bool busy = false;  // UI thread only: set by run(), cleared by onWorkerDone()
    bool networkLeftRunning = false;  // UI thread only: never start a second elevated setup while one may run
    bool networkFailed = false;  // UI thread only: the last network setup failed, so "Set up network" is drawn even if the checks no longer ask for it
    std::shared_ptr<JobState> state;
    std::vector<d1l::CheckResult> checks;  // what the right-hand panel lists
    std::string message;                   // a problem or note shown above the rows
    std::string status;                    // the line under the buttons
    float scroll = 0.0f;
    int pendingBrowse = 0;  // 1 data folder, 2 game dump: opened after the frame
    int pendingAct = 0;     // 1 PowerShell help, 2 bug report, 3 logs folder, 4 data folder: done after the frame
    bool firstFind = false;    // the search was started by itself on the first run: a single dump is filled in and checked, nothing else starts
    bool autoPrepare = false;  // a dump was just picked: when the checks then ask for Prepare game data, run it
    View view = View::Checks;
    d1l::FindResult found;
    bool haveFound = false;
    bool pendingClose = false;  // the Close button: handled after the frame (it may show a message box)
    // "Set up everything": which jobs this run has already done, and where it stopped for the tester.
    bool guided = false;
    d1l::GuidedProgress prog;
    int needStep = -1;           // the step the tester must act on (0..3), -1 none
    bool celebrate = false;      // everything passed at the end of a guided run: Home opens with Play focused
    double celebrateAt = 0.0;
    bool playRequest = false;    // main: close Setup and focus Play
    std::vector<std::string> openDetails;  // check ids whose Details are open
    bool preview = false;        // snapshot mode: sample data, no disk access
    bool previewUsable = true;
    Job previewJob = Job::Check;
    // The hosted servers: the tester key box. The typed or pasted text is wiped as soon as it is taken (saved or refused).
    bool hosted = false;         // this screen sets up for the hosted servers (launcher.env D1_SERVERS, else the tester release's default)
    bool keySaved = false;       // a key of the right shape is kept on this PC
    bool keyEditing = false;     // the entry box is shown (no key yet, or "Change key" was pressed)
    std::string keyMasked;       // the saved key as shown: all but its last four characters hidden
    char keyBox[128] = "";
    // The key from the clipboard: examined when the window gets focus and once when the box first shows (see clipboardKey()).
    bool keyBoxSeen = false;       // the key box was drawn last frame
    bool windowActive = false;     // the launcher window was active last frame
    bool wasBusy = false;          // a job was running last frame (a key copied meanwhile is looked at when it ends)
    unsigned long clipSeqSeen = 0; // the clipboard sequence number last examined while the box was open with no key
    bool keyFromClipboard = false; // the saved key came from the clipboard: one line says so
} w;

// What the home screen's pill and tile need without reading files at every frame (set by refreshHosted, read by summary()).
std::atomic<bool> g_hosted{false}, g_keyOk{false};

// The outcome of the last check, whoever ran it (guarded: workers write it).
struct Last {
    std::mutex lock;
    bool have = false;
    std::vector<d1l::CheckResult> checks;
    unsigned long exitCode = 1;
    Summary::Problem problem = Summary::Problem::None;  // the last check could not produce results
} last;
std::mutex bgLock;  // the startup check: preflight waits for it instead of running a second one
std::condition_variable bgDone;
bool bgRunning = false;

// Every check the Setup code runs is put in one kill-on-close job, so a check still running when the launcher ends is not left behind.
HANDLE checkJob() {
    static HANDLE job = [] {
        HANDLE h = CreateJobObjectW(nullptr, nullptr);
        if (h) {
            JOBOBJECT_EXTENDED_LIMIT_INFORMATION limits{};
            limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
            SetInformationJobObject(h, JobObjectExtendedLimitInformation, &limits, sizeof limits);
        }
        return h;
    }();
    return job;
}
std::atomic<int> checking{0};
std::atomic<bool> firstRunFindDone{false};
std::atomic<bool> firstRunFindAuto{false};  // takeFirstRunStep asked for the search: open() starts it as the first run's own, not a click's
std::string releaseLabelText = "Tester release";

void recordLast(const JobState& j) {
    std::lock_guard<std::mutex> g(last.lock);
    last.problem = j.problem;
    last.have = j.problem == Summary::Problem::None || j.problem == Summary::Problem::ScriptMissing;
    last.checks = j.checks;
    last.exitCode = j.exitCode;
    if (!j.servers.empty() && j.problem == Summary::Problem::None) g_hosted = j.servers == "hosted";  // the script's own answer (rule E)
}

struct CheckingScope {  // counts the running checks for the "Checking" state of the home status
    CheckingScope() { ++checking; }
    ~CheckingScope() { --checking; }
};

std::wstring exeDir() {
    wchar_t exe[MAX_PATH * 4];
    GetModuleFileNameW(nullptr, exe, static_cast<DWORD>(std::size(exe)));
    return std::filesystem::path(exe).parent_path().wstring();
}

// The same file tools/ps4_setup/D1Paths.ps1 reads: D1_PATHS_CONFIG when set (a developer who also tests keeps
// their lab's own paths.json apart), else %APPDATA%\d1reimagined\paths.json.
std::wstring pathsJsonFile() {
    const std::wstring custom = d1lw::envVar(L"D1_PATHS_CONFIG");
    if (!custom.empty()) return custom;
    const std::wstring appdata = d1lw::envVar(L"APPDATA");
    return appdata.empty() ? std::wstring() : appdata + L"\\d1reimagined\\paths.json";
}

std::wstring boxText(const char* box) { return widen(box); }
void setBox(char* box, const std::wstring& text) {
    const std::string utf8 = narrow(text);
    const size_t n = std::min(utf8.size(), kBox - 1);
    std::memcpy(box, utf8.data(), n);
    box[n] = '\0';
}

std::wstring toBackslashes(std::wstring s) {
    for (wchar_t& c : s) {
        if (c == L'/') c = L'\\';
    }
    return s;
}

void setStatus(const std::wstring& s) { w.status = narrow(s); }
// Everything else is ready but the sku_config warning row must be read: Setup stays open, Go to Play is the player's choice.
const wchar_t* const kWarnStatus = L"You can play, but sku_config.txt looks damaged. Read the note next to it, or press Go to Play.";

// --- the hosted servers' tester key ------------------------------------------------------------------------------

bool hostedNow() { return w.hosted; }

// Reads the servers choice and the key file once (never every frame) into the screen and into what the home screen shows.
void refreshHosted() {
    if (w.preview) return;
    w.hosted = testerMode() && d1_hosted::servers(true) == d1l::Servers::Hosted;
    const d1_hosted::KeyState k = d1_hosted::keyState();
    w.keySaved = k.present;
    w.keyMasked = k.masked;
    if (!w.hosted) w.keyEditing = false;
    else if (!w.keySaved) w.keyEditing = true;
    g_hosted = w.hosted;
    g_keyOk = w.keySaved;
}

void wipeKeyBox() { SecureZeroMemory(w.keyBox, sizeof w.keyBox); }

// The pasted or typed text is taken: refused at once (nothing is sent anywhere) or kept. Returns true when the key was saved.
bool takeKeyText(const std::string& text) {
    const d1l::KeyParse p = d1l::parseTesterKey(text);
    if (!p.ok) {
        setStatus(widen(d1l::keyProblemText(p.problem)));
        return false;
    }
    std::string key = p.key, error;
    const bool saved = d1_hosted::saveKey(key, error);
    d1_hosted::wipe(key);
    if (!saved) {
        setStatus(widen(error));
        return false;
    }
    wipeKeyBox();
    w.keySaved = true;
    w.keyEditing = false;
    w.keyMasked = d1_hosted::keyState().masked;
    g_keyOk = true;
    setStatus(L"Your key is saved.");
    if (d1l::allChecksPassed(w.checks, 0)) {
        if (d1l::hasWarning(w.checks)) {
            setStatus(kWarnStatus);
        } else {
            w.celebrate = true;
            w.celebrateAt = ImGui::GetTime();
            setStatus(L"Everything is ready. Taking you to Play\x2026");
        }
    }
    return true;
}

// Script output as UTF-8 text: as is when well-formed, else read as the console's OEM code page.
std::string utf8Output(const std::string& raw) {
    if (raw.empty() || d1l::isValidUtf8(raw)) return raw;
    const int n = MultiByteToWideChar(CP_OEMCP, 0, raw.data(), static_cast<int>(raw.size()), nullptr, 0);
    if (n <= 0) return raw;
    std::wstring wide(static_cast<size_t>(n), L'\0');
    MultiByteToWideChar(CP_OEMCP, 0, raw.data(), static_cast<int>(raw.size()), wide.data(), n);
    return narrow(wide);
}

bool dirExists(const std::wstring& path) {
    const DWORD a = GetFileAttributesW(path.c_str());
    return a != INVALID_FILE_ATTRIBUTES && (a & FILE_ATTRIBUTE_DIRECTORY);
}

// A file's bytes. `present` says whether it exists; false is returned when it exists but cannot be read.
bool readExisting(const std::wstring& path, std::string& out, bool& present) {
    present = GetFileAttributesW(path.c_str()) != INVALID_FILE_ATTRIBUTES;
    if (!present) return true;
    HANDLE f = CreateFileW(path.c_str(), GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, nullptr, OPEN_EXISTING, 0, nullptr);
    if (f == INVALID_HANDLE_VALUE) return false;
    char buf[65536];
    DWORD got = 0;
    BOOL ok = TRUE;
    while ((ok = ReadFile(f, buf, sizeof buf, &got, nullptr)) && got) out.append(buf, got);
    CloseHandle(f);
    return ok != FALSE;
}

std::wstring browse(HWND parent, const wchar_t* title) {
    BROWSEINFOW bi{};
    bi.hwndOwner = parent;
    bi.lpszTitle = title;
    bi.ulFlags = BIF_RETURNONLYFSDIRS | BIF_NEWDIALOGSTYLE | BIF_EDITBOX;
    PIDLIST_ABSOLUTE pidl = SHBrowseForFolderW(&bi);
    if (!pidl) return {};
    wchar_t path[MAX_PATH * 2] = L"";
    const bool ok = SHGetPathFromIDListW(pidl, path) != FALSE;
    CoTaskMemFree(pidl);
    return ok ? std::wstring(path) : std::wstring();
}

// Reads root and game back out of an existing paths.json for the two boxes.
void loadBoxes() {
    std::wstring dataRoot = widen(d1l::defaultDataRoot(narrow(d1lw::envVar(L"LOCALAPPDATA"))));
    std::wstring game;
    d1l::Json j;
    std::string err;
    const std::string existing = d1lw::readFile(pathsJsonFile());
    if (!existing.empty() && d1l::Json::parse(existing, j, err) && j.isObject()) {
        if (const d1l::Json* r = j.find("root"); r && r->isString() && !r->asString().empty()) dataRoot = widen(r->asString());
        if (const d1l::Json* g = j.find("game"); g && g->isString()) game = widen(g->asString());
    }
    setBox(w.data, toBackslashes(dataRoot));
    setBox(w.game, toBackslashes(game));
}

// The rename fix of the last picked split dump whose update folder is not named for the emulator (empty otherwise); shown as the message.
std::string g_pickNote;

// Validates the boxes and writes paths.json. Returns "" on success, else what is wrong.
std::wstring savePaths() {
    const std::wstring dataRoot = widen(d1l::cleanPathInput(narrow(boxText(w.data))));
    if (dataRoot.empty()) return L"Choose a data folder.";
    if (!std::filesystem::path(dataRoot).is_absolute()) return L"Give the full path of the data folder (for example D:/D1Reimagined), not a relative one.";
    const d1l::DumpPick pick = d1l::pickDumpFolderText(narrow(boxText(w.game)));
    if (!pick.ok) return widen(pick.error);
    g_pickNote = pick.note;
    const std::wstring file = pathsJsonFile();
    if (file.empty()) return L"%APPDATA% is not set, so paths.json cannot be written.";
    std::string existing;
    bool present = false;
    if (!readExisting(file, existing, present)) return L"paths.json exists but could not be read, so it was not changed: " + file;
    const d1l::ReleasePaths rel = d1l::releasePaths(std::filesystem::path(exeDir()));
    std::string merged, err;
    if (!d1l::mergePathsJson(existing, narrow(std::filesystem::path(dataRoot).generic_wstring()), pick.folder, rel.shadps4,
                             rel.serverBin, merged, err)) {
        return L"paths.json was not changed: " + widen(err) + L". Fix or delete " + file + L" and try again.";
    }
    const std::wstring dir = std::filesystem::path(file).parent_path().wstring();
    d1lw::makeDirs(dir);
    d1lw::makeDirs(dataRoot);
    if (!dirExists(dataRoot)) return L"The data folder could not be created: " + dataRoot;
    if (!dirExists(dir)) return L"The folder for paths.json could not be created: " + dir;
    // Written beside the file, then renamed over it, so a failure never leaves half a paths.json.
    const std::wstring tmp = file + L".tmp";
    if (!d1lw::writeFile(tmp, merged) || !MoveFileExW(tmp.c_str(), file.c_str(), MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH)) {
        DeleteFileW(tmp.c_str());
        return L"paths.json could not be written to " + file + L".";
    }
    setBox(w.data, toBackslashes(dataRoot));
    setBox(w.game, toBackslashes(widen(pick.folder)));  // the CUSA00219 folder itself
    return {};
}

// --- workers (they touch only their JobState) ------------------------------------------------------------

// A release that was updated or moved: paths.json (written only when Setup saves) still names the old folder's emulator and servers, so the
// checks and the network setup would name files of a release that may be gone. Points them at the running release first (d1l::refreshReleasePathsJson;
// best effort, a file that cannot be read or written is left as it is).
void refreshReleasePaths() {
    if (!testerMode()) return;
    const std::wstring file = pathsJsonFile();
    if (file.empty()) return;
    std::string existing, updated;
    bool present = false;
    if (!readExisting(file, existing, present) || !present) return;
    const d1l::ReleasePaths rel = d1l::releasePaths(std::filesystem::path(exeDir()));
    if (!d1l::refreshReleasePathsJson(existing, rel.shadps4, rel.serverBin, updated)) return;
    const std::wstring tmp = file + L".tmp";
    if (!d1lw::writeFile(tmp, updated) || !MoveFileExW(tmp.c_str(), file.c_str(), MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH)) DeleteFileW(tmp.c_str());
}

// The launcher's own check of sku_config.txt (the setup script has only the text-mode warning): in the chosen game folder (the update folder's copy
// when the dump has one, else the base folder's, as the script picks it) the file must be there, 440 bytes, and start with 01 00 00 00 00 00 00 00
// (d1l::skuConfigCheck). Added as one more row of the check results when the game folder is set and is a usable dump; sizes and 8 bytes are read,
// never kept.
void appendSkuCheck(std::vector<d1l::CheckResult>& checks) {
    if (d1l::checkFailed(checks, "game") || checks.empty()) return;
    d1l::Json j;
    std::string err;
    const std::string text = d1lw::readFile(pathsJsonFile());
    if (text.empty() || !d1l::Json::parse(text, j, err) || !j.isObject()) return;
    const d1l::Json* g = j.find("game");
    if (!g || !g->isString() || g->asString().empty()) return;
    const d1l::DumpPick pick = d1l::pickDumpFolderText(g->asString());
    if (!pick.ok) return;
    bool exists = false, readable = true;
    unsigned long long size = 0;
    std::string head;
    for (const std::string& dir : {pick.update, pick.folder}) {
        if (dir.empty()) continue;
        const std::filesystem::path file = d1l::pathFromUtf8(dir) / L"sku_config.txt";
        std::error_code ec;
        if (!std::filesystem::is_regular_file(file, ec)) continue;
        exists = true;
        size = std::filesystem::file_size(file, ec);
        std::ifstream in(file, std::ios::binary);
        char buf[8] = {};
        if (ec || !in) {  // it is there but cannot be read: the check says so as a note
            readable = false;
            break;
        }
        in.read(buf, sizeof buf);
        head.assign(buf, static_cast<size_t>(in.gcount()));
        if (head.size() < 8 && size >= 8) readable = false;  // a short read of a longer file
        break;
    }
    checks.push_back(d1l::skuConfigCheck(exists, readable, size, head));
}

void workCheck(JobState& j) {
    CheckingScope counting;
    refreshReleasePaths();
    j.checks.clear();
    j.exitCode = 1;
    const std::wstring script = j.root + L"\\tools\\ps4_setup\\d1-tester-setup.ps1";
    if (j.pwsh.empty()) {
        j.checks.push_back({"pwsh", false, "PowerShell 7 (pwsh.exe) was not found.",
                            "Install PowerShell 7 with the command below, then press Check again."});
        recordLast(j);
        return;
    }
    if (!exists(script)) {
        j.note = L"The setup script is missing: " + script + L"\nThis copy of Destiny is incomplete. Download the release again.";
        j.problem = Summary::Problem::ScriptMissing;
        recordLast(j);
        return;
    }
    std::string out;
    DWORD code = 1;
    const d1l::Command cmd = d1l::setupCheckCommand(narrow(j.pwsh), narrow(script));
    const bool finished = d1lw::runCapture(widen(cmd.line()), j.root, 240000, out, code, checkJob());
    out = utf8Output(out);
    if (!finished) {
        j.note = L"The checks did not finish in four minutes.\n" + widen(d1l::lastLines(out, 8));
        j.problem = Summary::Problem::TimedOut;
        recordLast(j);
        return;
    }
    j.exitCode = code;
    j.checks = d1l::parseCheckOutput(out);
    if (!j.checks.empty()) appendSkuCheck(j.checks);
    j.servers = d1l::serversFromCheckOutput(out);
    if (j.checks.empty()) {
        j.note = L"The setup script printed no check results.\n" + widen(d1l::lastLines(out, 8));
        j.problem = Summary::Problem::NoResults;
    }
    recordLast(j);
}

// A warning when the data folder's drive has under 1 GB free ("" otherwise, or when it cannot be told).
std::wstring diskWarning(const std::wstring& dataRoot) {
    std::filesystem::path p(dataRoot);
    std::error_code ec;
    while (!p.empty() && !std::filesystem::exists(p, ec)) {
        const std::filesystem::path parent = p.parent_path();
        if (parent == p) break;
        p = parent;
    }
    ULARGE_INTEGER freeBytes{};
    if (p.empty() || !GetDiskFreeSpaceExW(p.c_str(), &freeBytes, nullptr, nullptr)) return {};
    const std::wstring drive = dataRoot.size() >= 2 && dataRoot[1] == L':' ? dataRoot.substr(0, 2) : std::wstring();
    return widen(d1l::lowDiskWarning(freeBytes.QuadPart, narrow(drive)));
}

// d1-tester-setup.ps1 -FindGame -Json: the script stops its own search at about 20 seconds; this waits a little longer.
void workFind(JobState& j) {
    const std::wstring script = j.root + L"\\tools\\ps4_setup\\d1-tester-setup.ps1";
    if (j.pwsh.empty()) {
        j.note = L"PowerShell 7 (pwsh.exe) is needed to search for your game. Install it, then press Find my game.";
        return;
    }
    if (!exists(script)) {
        j.note = L"The setup script is missing: " + script + L"\nThis copy of Destiny is incomplete. Download the release again.";
        return;
    }
    std::string out;
    DWORD code = 1;
    const d1l::Command cmd = d1l::setupFindGameCommand(narrow(j.pwsh), narrow(script));
    const bool finished = d1lw::runCapture(widen(cmd.line()), j.root, 60000, out, code, checkJob());
    out = utf8Output(out);
    if (!finished) {
        j.note = L"The search for your game did not finish in time. Press Browse and choose your dump folder.";
        return;
    }
    if (!d1l::parseFindGame(out, j.found)) {
        j.note = L"The search printed no result.\n" + widen(d1l::lastLines(out, 8));
        return;
    }
    j.findRan = true;
}

void workPrepare(JobState& j) {
    j.warning = diskWarning(j.dataRoot);
    // Progress comes from the script; nothing here parses it. The checks are re-run afterwards.
    const std::wstring script = j.root + L"\\tools\\ps4_setup\\d1-tester-setup.ps1";
    if (!exists(script)) {
        j.note = L"The setup script is missing: " + script;
        return;
    }
    std::string out;
    DWORD code = 1;
    const d1l::Command cmd = d1l::setupMakeManifestCommand(narrow(j.pwsh), narrow(script));
    const bool finished = d1lw::runCapture(widen(cmd.line()), j.root, 3600000, out, code, checkJob());
    out = utf8Output(out);
    if (!finished) {
        j.note = L"Preparing the game data did not finish within an hour.\n" + widen(d1l::lastLines(out, 8));
    } else if (code != 0) {
        j.note = L"Preparing the game data failed.\n" + widen(d1l::lastLines(out, 8));
    }
    if (j.note.empty()) workCheck(j);
}

// Renames a split dump's update folder (d1-tester-setup.ps1 -RenameUpdate), then re-checks.
void workRenameUpdate(JobState& j) {
    const std::wstring script = j.root + L"\\tools\\ps4_setup\\d1-tester-setup.ps1";
    if (!exists(script)) {
        j.note = L"The setup script is missing: " + script;
        return;
    }
    std::string out;
    DWORD code = 1;
    const d1l::Command cmd = d1l::setupRenameUpdateCommand(narrow(j.pwsh), narrow(script));
    const bool finished = d1lw::runCapture(widen(cmd.line()), j.root, 60000, out, code, checkJob());
    out = utf8Output(out);
    if (!finished) {
        j.note = L"Renaming the update folder did not finish in time.\n" + widen(d1l::lastLines(out, 8));
    } else if (code != 0) {
        j.note = L"The update folder was not renamed.\n" + widen(d1l::lastLines(out, 8));
    }
    if (j.note.empty()) workCheck(j);
}

void workNetwork(JobState& j) {
    const std::wstring cmd = j.root + L"\\tools\\ps4_setup\\d1-lab-net.cmd";
    if (!exists(cmd)) {
        j.note = L"The network setup script is missing: " + cmd;
        return;
    }
    const bool com = SUCCEEDED(CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE));
    SHELLEXECUTEINFOW sei{};
    sei.cbSize = sizeof sei;
    sei.fMask = SEE_MASK_NOCLOSEPROCESS | SEE_MASK_NOASYNC;
    sei.lpVerb = L"runas";  // Windows asks the tester to approve it (UAC)
    sei.lpFile = cmd.c_str();
    sei.lpDirectory = j.root.c_str();
    sei.nShow = SW_SHOWNORMAL;
    FILETIME startedAt{};
    GetSystemTimeAsFileTime(&startedAt);
    const unsigned long long notBefore = (static_cast<unsigned long long>(startedAt.dwHighDateTime) << 32) | startedAt.dwLowDateTime;
    if (!ShellExecuteExW(&sei) || !sei.hProcess) {
        const DWORD e = GetLastError();
        j.networkFailed = true;
        j.note = e == ERROR_CANCELLED ? L"The administrator prompt was declined, so the network was not set up. Press \"Set up network\" to try again."
                                      : L"The network setup could not be started (Windows error " + std::to_wstring(e) + L").";
    } else {
        // Waits up to ten minutes; a longer run is left alone (never killed) and reported.
        const DWORD waited = WaitForSingleObject(sei.hProcess, 10 * 60 * 1000);
        DWORD code = 0;
        GetExitCodeProcess(sei.hProcess, &code);
        CloseHandle(sei.hProcess);
        if (waited != WAIT_OBJECT_0) {
            j.networkLeftRunning = true;
            j.note = L"The network setup is still running after ten minutes. Destiny stopped waiting but did not stop it. "
                     L"When it has finished, press Check again. To run it again, restart Destiny.";
        } else {
            workCheck(j);
            if (code != 0) j.networkFailed = true;
            if (code != 0 && j.note.empty()) {
                bool fresh = false;
                const std::string log = d1_report::networkSetupLogText(notBefore, fresh);
                j.note = widen(d1l::networkSetupNote(code, log, fresh));
            }
        }
    }
    if (com) CoUninitialize();
}

// Installs PowerShell 7 with winget in a console the tester can see (it may ask a question), and waits for it. Without winget the
// download page opens instead. Nothing here elevates anything: winget asks Windows itself if it needs to.
void workInstallPwsh(JobState& j) {
    wchar_t winget[MAX_PATH * 2];
    if (!SearchPathW(nullptr, L"winget.exe", nullptr, static_cast<DWORD>(std::size(winget)), winget, nullptr)) {
        ShellExecuteW(nullptr, L"open", widen(d1l::kPwshDownloadUrl).c_str(), nullptr, nullptr, SW_SHOWNORMAL);
        j.note = L"winget is not available on this PC, so the PowerShell download page was opened in your browser. Install PowerShell 7 from "
                 L"there, then press Check again.";
        return;
    }
    // The console runs winget; a failure keeps it open so the message can be read, a success closes it by itself.
    std::wstring line = L"cmd.exe /d /c \"title Install PowerShell 7 & echo Installing PowerShell 7 with winget. & echo If it asks a question, type Y and press Enter. & echo. & " +
                        widen(d1l::kInstallPwshWingetCommand) +
                        L" & if errorlevel 1 (echo. & echo The install did not finish. Read the message above, then close this window. & pause) else (echo. & echo Done. This window closes by itself. & timeout /t 4 >nul)\"";
    STARTUPINFOW si{};
    si.cb = sizeof si;
    PROCESS_INFORMATION pi{};
    if (!CreateProcessW(nullptr, line.data(), nullptr, nullptr, FALSE, CREATE_NEW_CONSOLE, nullptr, nullptr, &si, &pi)) {
        j.note = L"The PowerShell installer could not be started (Windows error " + std::to_wstring(GetLastError()) + L").";
        return;
    }
    CloseHandle(pi.hThread);
    const DWORD waited = WaitForSingleObject(pi.hProcess, 30 * 60 * 1000);
    CloseHandle(pi.hProcess);
    if (waited != WAIT_OBJECT_0) {
        j.note = L"The PowerShell install is still running after half an hour. When its window has finished, press Check again.";
        return;
    }
    j.newPwsh = d1lw::findPwsh();
    if (j.newPwsh.empty()) {
        j.note = L"PowerShell 7 is not installed yet. If the install window reported a problem, try Install PowerShell 7 again; otherwise press Check again.";
    }
}

void run(Job job, const std::wstring& status) {
    if (w.busy) return;
    auto st = std::make_shared<JobState>();
    st->job = job;
    st->root = w.root;
    st->pwsh = w.pwsh;
    st->dataRoot = widen(d1l::cleanPathInput(narrow(boxText(w.data))));
    w.state = st;
    w.busy = true;
    if (w.guided) {
        if (job == Job::Find) w.prog.findTried = true;
        if (job == Job::Check) w.prog.checked = true;
        if (job == Job::Prepare) w.prog.prepareTried = true;
        if (job == Job::Network) w.prog.networkTried = true;
        if (job == Job::RenameUpdate) w.prog.renameTried = true;
    }
    setStatus(status);
    HWND hwnd = w.notify;
    std::thread([job, hwnd, st] {
        if (job == Job::Check) workCheck(*st);
        if (job == Job::Prepare) workPrepare(*st);
        if (job == Job::Network) workNetwork(*st);
        if (job == Job::RenameUpdate) workRenameUpdate(*st);
        if (job == Job::Find) workFind(*st);
        if (job == Job::InstallPwsh) workInstallPwsh(*st);
        PostMessageW(hwnd, kMsgDone, 0, 0);
    }).detach();
}

void checkNow() {
    const std::wstring problem = savePaths();
    if (!problem.empty()) {
        w.message = narrow(problem);
        setStatus(L"Fix the folder, then press Check again.");
        return;
    }
    w.message = g_pickNote;
    run(Job::Check, L"Checking\x2026");
}

void startFind() {
    w.message.clear();
    run(Job::Find, L"Looking for your game dump on this PC (up to about 20 seconds)\x2026");
}

// Prepare game data: the paths are saved first (the script reads paths.json).
void startPrepare(const wchar_t* status) {
    const std::wstring problem = savePaths();
    if (!problem.empty()) {
        w.message = narrow(problem);
        setStatus(L"Fix the folder, then try again.");
        return;
    }
    w.message = g_pickNote;
    run(Job::Prepare, status);
}

// A dump was chosen (found, picked from the list or browsed): save it, check, and prepare the game data when the checks ask for it.
void useGame(const std::wstring& path, bool prepareNext = true) {
    setBox(w.game, path);
    w.view = View::Checks;
    w.autoPrepare = prepareNext;
    checkNow();
}

// Whether the Game dump box names a usable dump (a snapshot says so without looking at the disk).
bool dumpUsable() { return w.preview ? w.previewUsable : d1l::pickDumpFolderText(narrow(boxText(w.game))).ok; }

// --- "Set up everything" ------------------------------------------------------------------------------------------

void stopGuided(int step, const wchar_t* status) {
    w.guided = false;
    w.needStep = step;
    setStatus(status);
}

// Does the next thing the guided run needs (see d1l::guidedNext), or stops and says what the tester has to do.
void advanceGuided() {
    if (!w.guided || w.busy) return;
    switch (d1l::guidedNext(w.checks, !w.pwsh.empty(), dumpUsable(), w.prog, w.hosted && !w.keySaved)) {
    case d1l::GuidedDo::NeedsKey:
        w.keyEditing = true;
        stopGuided(4, L"Paste your tester key in the box. It is saved as soon as you paste it.");
        break;
    case d1l::GuidedDo::Find:
        startFind();
        break;
    case d1l::GuidedDo::Check:
        checkNow();
        if (!w.busy) stopGuided(0, L"Fix the folder named above, then press Set up everything again.");
        break;
    case d1l::GuidedDo::Prepare:
        startPrepare(L"Preparing the game data: this can take a while. Keep this window open\x2026");
        if (!w.busy) stopGuided(1, L"Fix the folder named above, then press Set up everything again.");
        break;
    case d1l::GuidedDo::Network:
        run(Job::Network, L"Waiting for the administrator network setup to finish\x2026");
        break;
    case d1l::GuidedDo::RenameUpdate:
        run(Job::RenameUpdate, L"Giving the update folder the name the emulator looks for\x2026");
        break;
    case d1l::GuidedDo::Done:
        w.guided = false;
        w.needStep = -1;
        if (d1l::hasWarning(w.checks)) {  // ready, but a note must be read first: stay here, Go to Play is the player's choice
            setStatus(kWarnStatus);
            break;
        }
        w.celebrate = true;
        w.celebrateAt = ImGui::GetTime();
        setStatus(L"Everything is ready. Taking you to Play\x2026");
        break;
    case d1l::GuidedDo::NeedsPowerShell:
        stopGuided(0, L"PowerShell 7 is needed first. Press Install PowerShell 7.");
        break;
    case d1l::GuidedDo::NeedsGame:
        stopGuided(0, L"Destiny could not find your game by itself. Press Browse and choose your dump folder, or pick one from the list.");
        break;
    case d1l::GuidedDo::NeedsData:
        stopGuided(1, L"Preparing the game data did not work. Open Details on the rows that failed, or save a bug report.");
        break;
    case d1l::GuidedDo::NeedsNetwork:
        stopGuided(2, L"The network was not set up. Press Set up network to try again. Windows asks for permission once.");
        break;
    case d1l::GuidedDo::NeedsRelease:
        stopGuided(3, L"Something that should come with this release is missing. Download the release again, or save a bug report.");
        break;
    case d1l::GuidedDo::StepFailed:
        // The note under the status (kept as the message) says what happened (bug report saves it). UAC is never asked again here.
        if (w.message.empty() && w.prog.renameTried) w.message = "The update folder still does not have a name the emulator uses. Rename it by hand to the base folder's name plus -UPDATE.";
        if (w.message.empty()) w.message = "A step ended without any results, so setup stopped instead of trying again.";
        stopGuided(w.prog.networkTried ? 2 : w.prog.prepareTried ? 1 : 0,
                   L"Setup stopped because a step did not finish. Read the message above, then press Set up everything to try again.");
        break;
    }
}

void startGuided() {
    if (w.busy) return;
    w.guided = true;
    w.prog = {};
    w.needStep = -1;
    w.celebrate = false;
    w.message.clear();
    w.view = View::Checks;
    advanceGuided();
}

}  // namespace

bool takePlayRequest() {
    const bool asked = w.playRequest;
    w.playRequest = false;
    return asked;
}

std::wstring pwshPath() { return w.pwsh; }

bool testerMode() {
    static const bool tester = d1l::testerModeAt(std::filesystem::path(exeDir()));
    return tester;
}

Summary summary() {
    Summary s;
    std::lock_guard<std::mutex> g(last.lock);
    s.problem = last.problem;
    if (last.have && last.problem == Summary::Problem::None) {
        const bool hosted = g_hosted.load(), keyMissing = hosted && !g_keyOk.load();
        s.next = d1l::nextStepFor(last.checks, true, keyMissing);
        const d1l::CheckCount n = d1l::countChecks(last.checks, hosted, !keyMissing);
        s.total = n.total;
        s.passed = n.passed;
        for (const d1l::CheckResult& c : last.checks) {
            if (!c.ok) s.failed.push_back(d1l::plainCheckLabel(c.id));
            if (c.ok && c.id == "param_sfo") s.dumpTitleId = d1l::titleIdFromParamSfoDetail(c.detail);
        }
        if (keyMissing) s.failed.push_back(d1l::plainCheckLabel(d1l::kKeyCheckId));
        s.hosted = hosted;
        s.state = d1l::allChecksPassed(last.checks, last.exitCode) && !keyMissing ? Summary::State::Complete : Summary::State::Needed;
    } else if (last.problem == Summary::Problem::ScriptMissing) {
        s.state = Summary::State::Needed;
    } else if (last.problem != Summary::Problem::None) {
        s.state = Summary::State::Unknown;  // timed out or no results: not checked
    } else if (checking.load() > 0) {
        s.state = Summary::State::Checking;
    }
    return s;
}

std::vector<d1l::CheckResult> lastChecks() {
    std::lock_guard<std::mutex> g(last.lock);
    return last.checks;
}

d1l::NextStep takeFirstRunStep() {
    d1l::NextStep step = d1l::NextStep::None;
    {
        std::lock_guard<std::mutex> g(last.lock);
        if (!last.have || last.problem != Summary::Problem::None) return d1l::NextStep::None;
        if (d1l::checkFailed(last.checks, "game")) step = d1l::NextStep::FindGame;
        else if (g_hosted.load() && !g_keyOk.load()) step = d1l::NextStep::EnterKey;  // game fine, no key yet
    }
    if (step == d1l::NextStep::None) return step;
    if (firstRunFindDone.exchange(true)) return d1l::NextStep::None;
    firstRunFindAuto = step == d1l::NextStep::FindGame;
    return step;
}

void reloadServers() { refreshHosted(); }

void setReleaseLabel(const std::string& label) { releaseLabelText = label; }

// Where run folders live: the data folder (paths.json "root", else the default) and the folder of paths.json (tester runs are
// written beside it), plus D1_ROOT and D1_STAGING for a developer checkout. A run folder anywhere else is not read.
std::vector<std::wstring> runFolderRoots() {
    std::vector<std::wstring> roots;
    std::wstring dataRoot = widen(d1l::defaultDataRoot(narrow(d1lw::envVar(L"LOCALAPPDATA"))));
    d1l::Json j;
    std::string err;
    const std::string existing = d1lw::readFile(pathsJsonFile());
    if (!existing.empty() && d1l::Json::parse(existing, j, err) && j.isObject()) {
        if (const d1l::Json* r = j.find("root"); r && r->isString() && !r->asString().empty()) dataRoot = widen(r->asString());
    }
    roots.push_back(dataRoot);
    if (const std::wstring file = pathsJsonFile(); !file.empty()) roots.push_back(std::filesystem::path(file).parent_path().wstring());
    for (const wchar_t* name : {L"D1_ROOT", L"D1_STAGING"}) {
        if (const std::wstring v = d1lw::envVar(name); !v.empty()) roots.push_back(v);
    }
    return roots;
}

namespace {
// "Save bug report" gathers on a worker thread, so the window keeps drawing; the answer is shown when kMsgReportSaved arrives.
struct SaveJob {
    std::mutex lock;
    bool running = false;
    std::wstring problem, zip;
};
SaveJob& saveJob() {
    static SaveJob* job = new SaveJob;  // never destroyed: the worker may still run when the process ends
    return *job;
}
}  // namespace

void bugReport(HWND parent, const std::wstring& root) {
    SaveJob& job = saveJob();
    {
        std::lock_guard<std::mutex> g(job.lock);
        if (job.running) return;  // one at a time
        job.running = true;
    }
    d1_events::write(L"bug report requested: gathering the files");
    d1ui::modalShow("Save bug report", "Gathering the files for your report. This takes a few seconds; the window stays usable.", {{"OK", 1, true}});
    // Everything the worker reads is copied here, on the UI thread.
    const d1l::SessionFacts facts = d1_report::sessionFacts();
    const std::string label = releaseLabelText;
    const std::vector<d1l::CheckResult> checks = lastChecks();
    const std::wstring log = d1_report::launcherLogFolder() + L"\\destiny-launcher.log";
    const std::vector<std::wstring> roots = runFolderRoots();
    std::thread([parent, root, label, checks, log, roots, facts, &job] {
        std::wstring zip;
        const std::wstring problem = d1_report::write(root, label, checks, log, roots, zip, &facts, false);  // Explorer is opened on the UI thread
        {
            std::lock_guard<std::mutex> g(job.lock);
            job.problem = problem;
            job.zip = zip;
        }
        PostMessageW(parent, kMsgReportSaved, 0, 0);
    }).detach();
}

void onReportSaved() {
    SaveJob& job = saveJob();
    std::wstring problem, zip;
    {
        std::lock_guard<std::mutex> g(job.lock);
        problem = job.problem;
        zip = job.zip;
        job.running = false;
    }
    if (!problem.empty()) {
        d1ui::modalShow("Destiny bug report", narrow(problem), {{"OK", 1, true}}, d1ui::ModalKind::Problem, true);
        return;
    }
    const std::wstring args = L"/select,\"" + zip + L"\"";
    ShellExecuteW(nullptr, L"open", L"explorer.exe", args.c_str(), nullptr, SW_SHOWNORMAL);
    d1_events::write(L"dialog shown: your bug report is on the Desktop");
    d1ui::modalShow("Your bug report is on the Desktop",
                    narrow(zip + L"\n\nIt holds a summary, the setup check results, facts about your PC (Windows, processor, memory, graphics card and driver, "
                                 L"monitors, the folders the game uses), Windows' own crash records of our programs, and the logs of the last three runs "
                                 L"(errors first), with your home folder replaced by %USERPROFILE%. It never holds game files, screenshots, the manifest "
                                 L"or ELF, config.json, paths.json or your key. Look through it, then attach it to your report."),
                    {{"OK", 1, true}});
}

std::wstring bugReportTo(const std::wstring& root, const std::wstring& file) {
    return d1_report::writeTo(root, releaseLabelText, lastChecks(), d1_report::launcherLogFolder() + L"\\destiny-launcher.log", runFolderRoots(), file);
}

d1_upload::Inputs reportInputs(const std::wstring& root) {
    d1_upload::Inputs in;
    in.root = root;
    in.releaseLabel = releaseLabelText;
    in.checks = lastChecks();
    in.launcherLog = d1_report::launcherLogFolder() + L"\\destiny-launcher.log";
    in.runRoots = runFolderRoots();
    return in;
}

void sendReport(HWND, const std::wstring& root, const char* kind) {
    d1_upload::open(reportInputs(root), kind);
}

void autoSubmitReport(const std::wstring& root, const char* kind, const std::string& description, bool blocking) {
    d1_upload::submitAuto(reportInputs(root), kind, description, blocking);
}

void startBackgroundCheck(HWND notify, const std::wstring& root, const std::wstring& pwsh) {
    {
        std::lock_guard<std::mutex> g(bgLock);
        bgRunning = true;
    }
    std::thread([notify, root, pwsh] {
        JobState j;
        j.root = root;
        j.pwsh = pwsh;
        workCheck(j);
        {
            std::lock_guard<std::mutex> g(bgLock);
            bgRunning = false;
        }
        bgDone.notify_all();
        PostMessageW(notify, kMsgSummary, 0, 0);
    }).detach();
}

void preview(const Preview& p) {
    w = Wizard{};
    w.open = true;
    w.preview = true;
    w.previewUsable = p.dumpUsable;
    w.pwsh = p.pwshMissing ? std::wstring() : std::wstring(L"pwsh.exe");
    setBox(w.game, widen(p.game));
    setBox(w.data, widen(p.data));
    w.checks = p.checks;
    w.status = p.status;
    w.message = p.message;
    w.busy = p.busy;
    w.found = p.found;
    w.haveFound = !p.found.candidates.empty();
    w.view = p.showFound ? View::Found : View::Checks;
    const Job jobs[] = {Job::Find, Job::Prepare, Job::Network, Job::Check, Job::InstallPwsh};
    if (p.job >= 0 && p.job < 5) w.previewJob = jobs[p.job];
    w.needStep = p.needStep;
    w.guided = p.guided;
    w.celebrate = p.celebrate;
    w.openDetails = p.openDetails;
    w.hosted = p.hosted;
    w.keySaved = p.keyState == 1;
    w.keyEditing = p.hosted && p.keyState != 1;
    w.keyMasked = p.keyMasked;
}

bool hostedServers() { return g_hosted.load(); }
bool keySaved() { return g_keyOk.load(); }

bool isOpen() { return w.open; }
bool busy() { return w.open && w.busy; }

std::wstring blockingProblems(const std::wstring& root, const std::wstring& pwsh) {
    {
        // The startup check is still running: wait for it and use its result instead of running a second one. Deliberately only
        // while it runs: a finished startup result may be stale (the tester can have changed things since), so it is never reused.
        std::unique_lock<std::mutex> g(bgLock);
        if (bgRunning && bgDone.wait_for(g, std::chrono::minutes(5), [] { return !bgRunning; })) {
            std::lock_guard<std::mutex> l(last.lock);
            if (last.have && last.problem == Summary::Problem::None && !last.checks.empty()) return widen(d1l::blockingChecksText(last.checks));
        }
    }
    JobState j;
    j.root = root;
    j.pwsh = pwsh;
    workCheck(j);  // the wizard's own check run: d1-tester-setup.ps1 -Json, parsed by d1l::parseCheckOutput
    if (!j.note.empty()) return j.note;
    if (j.checks.empty()) return L"The setup script printed no check results.";
    return widen(d1l::blockingChecksText(j.checks));
}

// The search finished: one supported dump is used at once, several or none supported are listed, none found says so.
void handleFound(const JobState& j) {
    if (!j.findRan) {
        setStatus(L"The search did not run. Read the message above, or press Browse.");
        return;
    }
    w.found = j.found;
    w.haveFound = true;
    const std::vector<d1l::GameCandidate> supported = d1l::supportedCandidates(w.found);
    if (supported.size() == 1) {
        const std::wstring path = widen(supported.front().path);
        setStatus(L"Found your game: " + path);
        const bool byItself = w.firstFind;  // the search the first run started: no Prepare game data until the tester presses something
        w.firstFind = false;
        useGame(path, !byItself);  // saves, checks, and prepares the data when needed (replaces the job state: j is not used after this)
        return;
    }
    if (!w.found.candidates.empty()) {
        w.view = View::Found;
        setStatus(supported.empty() ? L"Dumps were found, but none is the supported build. The list on the right says why."
                                    : L"More than one supported dump was found. Pick the one to use from the list on the right.");
        return;
    }
    setStatus(L"No game dump was found. Press Browse and choose your dump folder.");
    w.message = w.found.timedOut ? "The search stopped at its time limit before it had looked everywhere. Press Browse and choose your dump folder."
                                 : "Nothing that looks like a dump (eboot.bin, sce_sys\\param.sfo and a packages folder) is in the usual places. "
                                   "Press Browse and choose your dump folder.";
}

void onWorkerDone() {
    w.busy = false;
    if (!w.state) return;
    const JobState& j = *w.state;
    w.message = narrow(j.note);
    w.scroll = 0.0f;
    if (j.job == Job::Find) {
        handleFound(j);
        if (w.guided && !w.busy) advanceGuided();  // not found, or several: it stops there and says what the tester does
        return;
    }
    if (j.job == Job::InstallPwsh) {
        if (!j.newPwsh.empty()) w.pwsh = j.newPwsh;
        if (w.pwsh.empty()) {
            setStatus(L"PowerShell 7 is not installed yet.");
        } else if (dumpUsable()) {
            setStatus(L"PowerShell 7 is installed. Checking everything\x2026");
            w.message.clear();
            checkNow();  // replaces the job state: j is not used after this
            return;
        } else {
            setStatus(L"PowerShell 7 is installed. Now press Find my game.");
            w.message.clear();
        }
        if (w.guided && !w.pwsh.empty()) advanceGuided();
        else w.guided = false;
        return;
    }
    // The rename script moved the saved game folder from the update folder to the base (paths.json); show that, so the next save keeps it.
    if (j.job == Job::RenameUpdate && j.note.empty()) loadBoxes();
    w.checks = j.checks;
    if (!j.servers.empty()) {
        w.hosted = j.servers == "hosted";
        if (w.hosted && !w.keySaved) w.keyEditing = true;
    }
    w.view = View::Checks;
    if (!j.warning.empty()) w.message += std::string(w.message.empty() ? "" : "\n") + narrow(j.warning);
    if (j.networkLeftRunning) w.networkLeftRunning = true;
    if (j.job == Job::Network) w.networkFailed = j.networkFailed;
    if (w.guided && !j.note.empty()) w.prog.failed = true;  // timeout, no results, declined UAC, script error: the guided run stops and shows the note
    const bool prepareNext = w.autoPrepare && j.job == Job::Check && j.note.empty() &&
                             d1l::nextStepFor(j.checks, !w.pwsh.empty()) == d1l::NextStep::PrepareData;
    w.autoPrepare = false;
    if (d1l::allChecksPassed(j.checks, j.exitCode) && j.note.empty() && w.hosted && !w.keySaved) {
        setStatus(L"Your game is ready. Now paste your tester key in the box.");
    } else if (d1l::allChecksPassed(j.checks, j.exitCode) && j.note.empty()) {
        setStatus(d1l::hasWarning(j.checks) ? kWarnStatus : L"Everything is ready.");
    } else if (j.note.empty()) {
        setStatus(L"Some checks failed. Follow the fix under each, then press Check again.");
    } else {
        setStatus(L"Something stopped. Read the message above, then try again.");
    }
    // Last, because it replaces the job state j refers to.
    if (prepareNext) startPrepare(L"Preparing the game data for you: this can take a while. Keep this window open\x2026");
    else if (w.guided) advanceGuided();
}

bool requestClose(HWND) {
    if (!w.open) return true;
    if (w.busy) {
        d1ui::modalShow("A step is still running", "Setup is working on something. Wait for it to finish, then close this screen.", {{"OK", 1, true}});
        return false;
    }
    w.open = false;
    w.state.reset();
    wipeKeyBox();
    return true;
}

void open(HWND notify, const std::wstring& root, const std::wstring& pwsh, bool runChecks, d1l::NextStep action) {
    if (w.open) return;
    w.open = true;
    w.notify = notify;
    w.root = root;
    w.pwsh = pwsh;
    w.state.reset();
    w.busy = false;
    w.message.clear();
    w.scroll = 0.0f;
    w.pendingBrowse = 0;
    w.pendingAct = 0;
    w.autoPrepare = false;
    w.firstFind = false;
    w.keyBoxSeen = false;
    w.keyFromClipboard = false;
    w.guided = false;
    w.prog = {};
    w.needStep = -1;
    w.celebrate = false;
    w.playRequest = false;
    w.openDetails.clear();
    w.view = View::Checks;
    w.haveFound = false;
    w.found = {};
    {
        std::lock_guard<std::mutex> g(last.lock);
        w.checks = last.checks;  // what the last check found, until this screen checks again
    }
    loadBoxes();
    wipeKeyBox();
    refreshHosted();
    if (action == d1l::NextStep::EnterKey && w.hosted) w.keyEditing = true;  // also with a saved key: it was refused, or "Change key"
    const bool usable = d1l::pickDumpFolderText(narrow(boxText(w.game))).ok && !boxText(w.data).empty();
    if (action == d1l::NextStep::EnterKey) {
        setStatus(L"Paste your tester key in the box.");
    } else if (action == d1l::NextStep::FindGame) {
        w.firstFind = firstRunFindAuto.exchange(false);
        startFind();
    } else if (action == d1l::NextStep::PrepareData && usable) {
        startPrepare(L"Preparing the game data: this can take a while. Keep this window open\x2026");
    } else if (action == d1l::NextStep::SetupNetwork && usable) {
        run(Job::Network, L"Waiting for the administrator network setup to finish\x2026");
    } else if (action == d1l::NextStep::InstallPowerShell) {
        setStatus(L"PowerShell 7 is needed first. Press Install PowerShell 7.");
    } else if (runChecks) {
        // The paths may be unset or wrong (that is why we are here): check when the boxes hold usable folders, else look for the dump.
        if (usable) checkNow();
        else if (!w.pwsh.empty()) startFind();
        else setStatus(L"Choose your game dump folder, then press Check again.");
    } else {
        setStatus(L"Choose your folders, then press Check again.");
    }
}

bool afterFrame(HWND parent) {
    bool did = false;
    if (w.pendingClose) {
        w.pendingClose = false;
        requestClose(parent);
        did = true;
    }
    const int act = w.pendingAct;
    w.pendingAct = 0;
    if (act != 0 && w.open) {
        if (act == 2) bugReport(parent, w.root);
        if (act == 5) d1_hosted::openDiscordInvite();
        if (act == 3) {
            const std::wstring run = d1_report::lastRunFolder(d1_report::launcherLogFolder() + L"\\destiny-launcher.log");
            d1_report::openFolder(run.empty() ? d1_report::launcherLogFolder() : run);
        }
        if (act == 4) {
            const std::wstring data = widen(d1l::cleanPathInput(narrow(boxText(w.data))));
            if (dirExists(data)) d1_report::openFolder(data);
            else d1ui::modalShow("The data folder does not exist yet", "Press Check again, or Set up everything, and it is created.", {{"OK", 1, true}});
        }
        if (act == 6 && d1_hosted::underWine()) setStatus(widen(d1l::kThisPcNeedsWindows));
        else if ((act == 6 || act == 7) && !w.busy && !w.preview) {
            const d1l::Servers mode = act == 6 ? d1l::Servers::Local : d1l::Servers::Hosted;
            std::string err;
            if (!d1_hosted::saveServers(mode, err)) {
                setStatus(widen(err));
            } else {
                d1_events::write(mode == d1l::Servers::Local ? L"setup: switched servers to This PC" : L"setup: switched servers to our servers");
                refreshHosted();
                w.guided = false;
                w.prog = {};
                w.needStep = -1;
                w.celebrate = false;
                w.playRequest = false;
                w.checks.clear();
                w.message.clear();
                if (dumpUsable()) {
                    checkNow();
                    setStatus(mode == d1l::Servers::Local ? L"Switched to This PC (no tester key needed). Checking setup\x2026"
                                                          : L"Switched to our servers. Checking setup\x2026");
                } else if (!w.pwsh.empty()) {
                    run(Job::Check, mode == d1l::Servers::Local ? L"Switched to This PC (no tester key needed). Checking setup\x2026"
                                                                  : L"Switched to our servers. Checking setup\x2026");
                } else {
                    setStatus(mode == d1l::Servers::Local ? L"Switched to This PC (no tester key needed)." : L"Switched to our servers.");
                }
            }
        }
        ImGui::GetIO().ClearInputKeys();
        ImGui::GetIO().ClearInputMouse();
        did = true;
    }
    const int what = w.pendingBrowse;
    w.pendingBrowse = 0;
    if (what == 0 || !w.open) return did;
    if (what == 1) {
        if (const std::wstring p = browse(parent, L"Choose the data folder (game data and run files are kept here)"); !p.empty()) setBox(w.data, p);
    } else {
        if (const std::wstring p = browse(parent, L"Choose your game dump: the title folder (such as CUSA00219), or the folder that contains it"); !p.empty()) {
            setBox(w.game, p);
            if (d1l::pickDumpFolderText(narrow(p)).ok && !w.busy) useGame(p);  // a usable dump: save, check, prepare the data when needed
        }
    }
    ImGui::GetIO().ClearInputKeys();
    ImGui::GetIO().ClearInputMouse();
    return true;
}


// --- the screen --------------------------------------------------------------------------------------------

namespace {

using namespace d1ui;

Job currentJob() { return w.preview ? w.previewJob : (w.state ? w.state->job : Job::Check); }
int stepOfJob(Job j) {
    switch (j) {
    case Job::Find:
    case Job::RenameUpdate:
    case Job::InstallPwsh: return 0;
    case Job::Prepare: return 1;
    case Job::Network: return 2;
    case Job::Check: return 3;
    }
    return 3;
}

bool detailsOpen(const std::string& id) { return std::find(w.openDetails.begin(), w.openDetails.end(), id) != w.openDetails.end(); }
void toggleDetails(const std::string& id) {
    const auto it = std::find(w.openDetails.begin(), w.openDetails.end(), id);
    if (it == w.openDetails.end()) w.openDetails.push_back(id);
    else w.openDetails.erase(it);
}

// A text-only link (muted, brighter on hover); true when pressed. `x`,`cy` is the left edge and centre line.
bool link(const char* id, float x, float cy, const char* label, bool enabled = true) {
    const float tw = textWidth(fonts.inter600, 12.5f, label), h = S(24);
    ImGui::SetCursorScreenPos(ImVec2(x - S(4), cy - h * 0.5f));
    const bool clicked = ImGui::InvisibleButton(id, ImVec2(tw + S(8), h));
    const bool hovered = ImGui::IsItemHovered() && enabled;
    if (hovered) ImGui::SetMouseCursor(ImGuiMouseCursor_Hand);
    ImDrawList* dl = ImGui::GetWindowDrawList();
    drawTextMid(dl, fonts.inter600, 12.5f, x, cy, hovered ? colour::text : colour::gold, label);
    if (hovered) dl->AddLine(ImVec2(x, cy + S(9)), ImVec2(x + tw, cy + S(9)), colour::text, S(1));
    if (enabled && keyboardFocused()) drawFocusRing(dl, ImVec2(x - S(4), cy - h * 0.5f), ImVec2(x + tw + S(4), cy + h * 0.5f), S(8));
    return clicked && enabled;
}

// One labelled input: the caption above, the field, and a Browse button to its right. Returns the y under it.
float labelledInput(const char* caption, const char* id, char* buffer, float x, float y, float width, int browseId, bool enabled, const char* hint) {
    ImDrawList* dl = ImGui::GetWindowDrawList();
    drawText(dl, fonts.inter600, ds::caption, ImVec2(x, y), colour::secondary, caption);
    y += S(22);
    const float browseW = S(112), gap = S(12), h = S(ds::medium);
    textField(id, ImVec2(x, y), width - browseW - gap, buffer, kBox, enabled, false, hint);
    if (button((std::string("Browse##") + id).c_str(), ImVec2(x + width - browseW, y), ImVec2(browseW, h), "Browse...", ButtonKind::Outline, enabled).pressed) {
        w.pendingBrowse = browseId;
    }
    return y + h;
}

// While the key box is open with no key saved: when the window has just got focus (or the box has just appeared) look at the clipboard once
// per content. A text that passes the Paste check is taken exactly as Paste does; anything else is ignored without a word. The text is never
// logged, shown or kept: the copy is wiped.
void clipboardKey() {
    if (w.busy) return;
    const unsigned long seq = GetClipboardSequenceNumber();
    if (seq == 0 || seq == w.clipSeqSeen) return;
    // A key is a few dozen characters: a long clipboard (a copied file or page) is not copied out.
    const char* clip = ImGui::GetClipboardText();
    std::string text = clip && strnlen(clip, 512) < 512 ? clip : "";
    const bool take = d1l::shouldTakeClipboardKey(true, w.keySaved, seq, w.clipSeqSeen, text);
    w.clipSeqSeen = seq;
    if (take && takeKeyText(text)) w.keyFromClipboard = true;
    d1_hosted::wipe(text);
}

// The tester key (hosted servers): a masked entry box with Paste while there is no key (or Change key was pressed), else the saved key with
// all but its last four characters hidden and Change key. Under the entry box one line says where the key comes from. What is wrong with a
// pasted text is said at once, in the status line, without any request. Returns the y under it.
float keyBlock(ImDrawList* dl, float x, float y, float width) {
    drawText(dl, fonts.inter600, ds::caption, ImVec2(x, y), colour::secondary, "Tester key");
    y += S(22);
    const float btnW = S(128), gap = S(12), h = S(ds::medium);
    const bool windowActive = GetActiveWindow() != nullptr;
    if (w.keyEditing && !w.keySaved) {
        if (!w.keyBoxSeen || (windowActive && !w.windowActive) || (w.wasBusy && !w.busy)) clipboardKey();
        w.keyBoxSeen = true;
    } else {
        w.keyBoxSeen = false;
    }
    w.windowActive = windowActive;
    w.wasBusy = w.busy;
    if (w.keyEditing) {
        bool committed = false;
        textField("##key", ImVec2(x, y), width - btnW - gap, w.keyBox, sizeof w.keyBox, !w.busy, false, "Paste your tester key", ImGuiInputTextFlags_Password,
                  &committed);
        if (button("##keypaste", ImVec2(x + width - btnW, y), ImVec2(btnW, h), "Paste", ButtonKind::Outline, !w.busy).pressed) {
            const char* clip = ImGui::GetClipboardText();
            std::string text = clip ? clip : "";
            takeKeyText(text);
            d1_hosted::wipe(text);
        } else if (committed && w.keyBox[0] != '\0') {
            std::string text = w.keyBox;
            takeKeyText(text);  // wipes the box when the key was kept; a refused text stays to be corrected
            d1_hosted::wipe(text);
        }
        const float ry = y + h + S(8), rowH = S(ds::compact), cy = ry + rowH * 0.5f;
        const char* line = "Get your key: type /tester-key in our Discord.";
        drawTextMid(dl, fonts.inter400, ds::caption, x, cy, colour::muted, line);
        const float bx = x + textWidth(fonts.inter400, ds::caption, line) + S(12);
        const float bw = buttonWidth("Open Discord", rowH);
        if (button("##discord", ImVec2(bx, ry), ImVec2(bw, rowH), "Open Discord", ButtonKind::Outline, true).pressed) w.pendingAct = 5;
        if (w.keySaved && link("##keepkey", bx + bw + S(16), cy, "Keep my current key")) {
            w.keyEditing = false;
            wipeKeyBox();
        }
        const float ry2 = ry + rowH + S(2), cy2 = ry2 + S(12);
        if (d1_hosted::underWine()) drawTextMid(dl, fonts.inter400, ds::caption, x, cy2, colour::muted, d1l::kThisPcNeedsWindows);
        else if (link("##uselocal", x, cy2, "Play on this PC instead (no key needed)", !w.busy)) w.pendingAct = 6;
        return ry2 + S(24);
    }
    char shown[128];
    std::snprintf(shown, sizeof shown, "%s", w.keyMasked.c_str());
    textField("##keysaved", ImVec2(x, y), width - btnW - gap, shown, sizeof shown, true, true);
    if (button("##keychange", ImVec2(x + width - btnW, y), ImVec2(btnW, h), "Change key", ButtonKind::Outline, !w.busy).pressed) {
        w.keyEditing = true;
        w.keyFromClipboard = false;
        wipeKeyBox();
    }
    float ry2 = y + h + S(6);
    if (w.keyFromClipboard) {
        drawTextMid(dl, fonts.inter400, ds::caption, x, ry2 + S(10), colour::muted, "Key pasted from your clipboard");
        ry2 += S(22);
    }
    const float cy2 = ry2 + S(12);
    if (d1_hosted::underWine()) drawTextMid(dl, fonts.inter400, ds::caption, x, cy2, colour::muted, d1l::kThisPcNeedsWindows);
    else if (link("##uselocal_saved", x, cy2, "Play on this PC instead (no key needed)", !w.busy)) w.pendingAct = 6;
    return ry2 + S(24);
}

// The four steps of "Set up everything", as one row of marks with their names under them.
void stepper(ImDrawList* dl, float x, float y, float width) {
    static const char* const kNames[4] = {"Find your game", "Prepare game data", "Set up the network", "Check everything"};
    static const d1l::GuidedStep kSteps[4] = {d1l::GuidedStep::FindGame, d1l::GuidedStep::PrepareData, d1l::GuidedStep::Network, d1l::GuidedStep::Verify};
    // Local servers: the four steps. Hosted servers: the three of d1l::hostedSteps (the data and network jobs, when the script lists a check
    // for them, count under "Check everything").
    const int n = w.hosted ? 3 : 4;
    const std::vector<d1l::StepMark> hostedMarks = w.hosted ? d1l::hostedSteps(w.checks, w.keySaved) : std::vector<d1l::StepMark>();
    const float col = width / static_cast<float>(n), r = S(14), cy = y + r;
    int running = w.busy ? stepOfJob(currentJob()) : -1;
    int need = w.needStep;
    if (w.hosted) {
        running = running < 0 ? -1 : running == 0 ? 0 : 2;
        need = need < 0 ? -1 : need == 0 ? 0 : need == 4 ? 1 : 2;
    }
    Badge badge[4];
    for (int i = 0; i < n; ++i) {
        const bool done = i != running && (w.hosted ? hostedMarks[static_cast<size_t>(i)].done : d1l::guidedStepDone(w.checks, kSteps[i]));
        badge[i] = i == running ? Badge::Running : done ? Badge::Ok : need == i ? Badge::Warn : Badge::Pending;
    }
    for (int i = 0; i < n; ++i) {
        const char* name = w.hosted ? hostedMarks[static_cast<size_t>(i)].name.c_str() : kNames[i];
        const float cx = x + col * (static_cast<float>(i) + 0.5f);
        if (i + 1 < n) {  // the connector to the next mark: lit once this step is done
            const float nx = x + col * (static_cast<float>(i) + 1.5f);
            dl->AddLine(ImVec2(cx + r + S(8), cy), ImVec2(nx - r - S(8), cy), badge[i] == Badge::Ok ? rgba(110, 231, 183, 0.5f) : colour::divider, S(2));
        }
        drawBadge(dl, ImVec2(cx, cy), r, badge[i]);
        const ImU32 text = badge[i] == Badge::Pending ? colour::muted : badge[i] == Badge::Warn ? colour::warnText : colour::text;
        drawTextCentre(dl, fonts.inter500, ds::caption, ImVec2(cx, cy + r + S(18)), text, name);
    }
}

// What each failed row offers, and what it does.
void runFix(d1l::FixAction a) {
    switch (a) {
    case d1l::FixAction::InstallPowerShell: run(Job::InstallPwsh, L"Installing PowerShell 7 in the window that opened\x2026"); break;
    case d1l::FixAction::FindGame: w.view = View::Checks; startFind(); break;
    case d1l::FixAction::ChooseFolder: w.pendingBrowse = 2; break;
    case d1l::FixAction::PrepareData: startPrepare(L"Preparing the game data: this can take a while. Keep this window open\x2026"); break;
    case d1l::FixAction::SetupNetwork: run(Job::Network, L"Waiting for the administrator network setup to finish\x2026"); break;
    case d1l::FixAction::RenameUpdate: run(Job::RenameUpdate, L"Renaming the update folder\x2026"); break;
    case d1l::FixAction::None: break;
    }
}

// The games the search found: supported ones with a "Use this" button, the others with why they cannot be used.
void foundPanel(ImDrawList* dl, ImVec2 min, ImVec2 max, float top, float bottom) {
    const float pad = S(ds::sp5 + 2), btnW = S(112), textW = max.x - min.x - 2 * pad - btnW - S(16);
    float y = top;
    int shown = 0;
    for (size_t i = 0; i < w.found.candidates.size(); ++i) {
        const d1l::GameCandidate& c = w.found.candidates[i];
        const std::string ident = (c.titleId.empty() ? std::string("unknown title") : c.titleId) + "  \xC2\xB7  update " +
                                  (c.version.empty() ? std::string("?") : c.version) + "  \xC2\xB7  " + c.region;
        const float pathH = paragraphHeight(fonts.inter600, ds::bodySm, c.path.c_str(), textW, 1.35f);
        float h = S(14) + pathH + S(4) + S(ds::caption) * 1.4f;
        const bool showReason = !c.supported && !c.reason.empty();
        const float reasonH = showReason ? paragraphHeight(fonts.inter400, ds::caption, c.reason.c_str(), textW, 1.4f) : 0.0f;
        if (showReason) h += S(4) + reasonH;
        h = std::max(h + S(14), S(64));
        if (y + h > bottom) break;
        float ty = y + S(14);
        ty += drawParagraph(dl, fonts.inter600, ds::bodySm, ImVec2(min.x + pad, ty), colour::text, c.path.c_str(), textW, Align::Left, 1.35f) + S(4);
        ty += drawParagraph(dl, fonts.inter400, ds::caption, ImVec2(min.x + pad, ty), c.usable() ? colour::successText : colour::muted, ident.c_str(), textW, Align::Left, 1.4f);
        if (showReason) drawParagraph(dl, fonts.inter400, ds::caption, ImVec2(min.x + pad, ty + S(4)), c.unverified ? colour::muted : colour::warnText, c.reason.c_str(), textW, Align::Left, 1.4f);
        if (c.usable() && button(("Use##found" + std::to_string(i)).c_str(), ImVec2(max.x - pad - btnW, y + (h - S(ds::compact)) * 0.5f),
                                 ImVec2(btnW, S(ds::compact)), "Use this", ButtonKind::Primary, !w.busy).pressed) {
            useGame(widen(c.path));
        }
        y += h;
        drawDivider(dl, min.x + pad, max.x - pad, y);
        ++shown;
    }
    const size_t more = w.found.candidates.size() - static_cast<size_t>(shown);
    if (more > 0) {
        const std::string t = "and " + std::to_string(more) + " more. Press Browse to choose one yourself.";
        y += S(10) + drawParagraph(dl, fonts.inter400, ds::caption, ImVec2(min.x + pad, y + S(10)), colour::muted, t.c_str(), max.x - min.x - 2 * pad);
    }
    if (w.found.timedOut) {
        drawParagraph(dl, fonts.inter400, ds::caption, ImVec2(min.x + pad, std::min(bottom - S(20), y + S(10))), colour::warnText,
                      "The search stopped at its time limit; there may be more.", max.x - min.x - 2 * pad);
    }
}

// One failed row's layout, shared by the height pass and the drawing pass.
struct RowLayout {
    const d1l::CheckResult* c = nullptr;
    std::string sentence, detailText;
    d1l::FixAction action = d1l::FixAction::None;
    float h = 0, sentenceH = 0, detailH = 0;
    bool open = false;
};

void checksPanel(ImDrawList* dl, ImVec2 min, ImVec2 max) {
    drawPanel(dl, min, max, S(ds::rPanel));
    const float pad = S(ds::sp5 + 2), innerW = max.x - min.x - 2 * pad;
    const bool foundView = w.view == View::Found && !w.found.candidates.empty();
    const float headCy = min.y + S(40);
    drawTextMid(dl, fonts.sg600, ds::heading, min.x + pad, headCy, colour::text, foundView ? "Games found" : "Checks");
    // The rows: the script's checks, and on the hosted servers the tester key as one more, after the game's own checks.
    std::vector<d1l::CheckResult> shown = w.checks;
    if (w.hosted && !shown.empty()) {
        d1l::CheckResult key{d1l::kKeyCheckId, w.keySaved, w.keySaved ? w.keyMasked : std::string("No key saved yet"), "Paste your tester key in the box on the left."};
        size_t at = shown.size();
        for (size_t i = 0; i < shown.size(); ++i) {
            if (shown[i].id == "packages") at = i + 1;
        }
        shown.insert(shown.begin() + static_cast<std::ptrdiff_t>(at), key);
    }
    // The right of the header: the toggle between the two lists (when there is a list of games to go back to) and the count.
    float hx = max.x - pad;
    const int total = static_cast<int>(shown.size());
    const size_t passed = d1l::passedCount(shown);
    if (total > 0 && !foundView) {
        const std::string count = std::to_string(passed) + " of " + std::to_string(total) + " passed";
        const float pw = pillWidth(count.c_str(), Icon::None, 12.5f), ph = S(28);
        drawPill(dl, ImVec2(hx - pw, headCy - ph * 0.5f), ph, count.c_str(), Icon::None, static_cast<int>(passed) == total ? pill::success() : pill::warn(), 12.5f);
        hx -= pw + S(10);
    }
    if (w.haveFound && !w.found.candidates.empty()) {
        const char* label = foundView ? "Show checks" : "Games found";
        const float bw = buttonWidth(label, S(ds::compact));
        if (button("##toggleview", ImVec2(hx - bw, headCy - S(ds::compact) * 0.5f), ImVec2(bw, S(ds::compact)), label, ButtonKind::Outline, true).pressed) {
            w.view = foundView ? View::Checks : View::Found;
        }
    }
    drawDivider(dl, min.x + pad, max.x - pad, min.y + S(70));

    // The utility row at the bottom of the panel: the logs, the data folder and the bug report.
    {
        const float rowH = S(ds::compact), y = max.y - S(16) - rowH;
        drawDivider(dl, min.x + pad, max.x - pad, y - S(10));
        const char* labels[3] = {"Logs folder", "Data folder", "Save bug report"};
        const int acts[3] = {3, 4, 2};
        float x = min.x + pad;
        for (int i = 0; i < 3; ++i) {
            const float bw = buttonWidth(labels[i], rowH);
            if (button((std::string("##util") + std::to_string(i)).c_str(), ImVec2(x, y), ImVec2(bw, rowH), labels[i], ButtonKind::Ghost, !w.busy).pressed) {
                w.pendingAct = acts[i];
            }
            x += bw + S(4);
        }
    }
    const float top = min.y + S(78), bottom = max.y - S(16) - S(ds::compact) - S(18);
    if (foundView) {
        foundPanel(dl, min, max, top, bottom);
        return;
    }

    // Failing rows first, then the ones that pass. The rows differ in height: lay them out once, then draw them scrolled.
    const float textX = min.x + pad + S(38);
    std::vector<RowLayout> failed;
    std::vector<const d1l::CheckResult*> okRows;
    const bool gameMissing = d1l::checkFailed(shown, "game");
    for (const d1l::CheckResult& c : shown) {
        if (c.ok) {
            okRows.push_back(&c);
            continue;
        }
        RowLayout r;
        r.c = &c;
        r.sentence = d1l::plainProblem(c);
        if (r.sentence.empty()) r.sentence = !c.fix.empty() ? c.fix : c.detail;
        r.action = d1l::fixActionFor(c);
        if (gameMissing && (c.id == "eboot_pin" || c.id == "param_sfo" || c.id == "packages")) {
            r.sentence = "Waiting for your game dump.";
            r.action = d1l::FixAction::None;
        }
        if (r.action == d1l::FixAction::InstallPowerShell && !w.pwsh.empty()) r.action = d1l::FixAction::None;
        r.detailText = c.detail + (c.fix.empty() ? std::string() : "\nFix: " + c.fix);
        r.open = detailsOpen(c.id);
        const float btnW = r.action == d1l::FixAction::None ? 0.0f : buttonWidth(d1l::fixActionLabel(r.action).c_str(), S(ds::compact));
        const float sentW = innerW - S(38) - (btnW > 0 ? btnW + S(14) : 0.0f);
        r.sentenceH = paragraphHeight(fonts.inter400, ds::bodySm, r.sentence.c_str(), sentW, 1.4f);
        r.h = S(14) + S(22) + S(2) + r.sentenceH + S(6) + S(24);
        if (r.open) {
            r.detailH = paragraphHeight(fonts.inter400, ds::caption, r.detailText.c_str(), innerW - S(38) - S(24), 1.4f);
            r.h += S(6) + r.detailH + S(20);
        }
        r.h += S(10);
        failed.push_back(r);
    }
    const float okH = S(42);
    const float msgW = innerW;
    const float msgH = w.message.empty() ? 0.0f : paragraphHeight(fonts.inter400, ds::bodySm, w.message.c_str(), msgW - S(40), 1.4f) + S(28) + S(12);
    float content = msgH;
    for (const RowLayout& r : failed) content += r.h;
    content += okH * static_cast<float>(okRows.size());
    const float view = bottom - top;
    const float maxScroll = std::max(0.0f, content - view);
    ImGuiIO& io = ImGui::GetIO();
    if (io.MousePos.x >= min.x && io.MousePos.x <= max.x && io.MousePos.y >= top && io.MousePos.y <= bottom) w.scroll -= io.MouseWheel * S(48);
    w.scroll = std::clamp(w.scroll, 0.0f, maxScroll);

    if (shown.empty()) {  // the empty state, centred in the list
        const float cx = (min.x + max.x) * 0.5f, cy = (top + bottom) * 0.5f - S(10);
        if (!w.message.empty()) {
            drawParagraph(dl, fonts.inter400, ds::bodySm, ImVec2(cx, top + S(4)), colour::warnText, w.message.c_str(), msgW - S(40), Align::Centre, 1.4f);
        }
        drawIcon(dl, Icon::Checklist, ImVec2(cx, cy - S(36)), S(40), colour::muted2, S(1.8f));
        drawTextCentre(dl, fonts.sg600, ds::subhead + 3, ImVec2(cx, cy + S(10)), colour::text, "Nothing checked yet");
        drawParagraph(dl, fonts.inter400, ds::bodySm, ImVec2(cx, cy + S(30)), colour::muted, "Press Set up everything, or Check again.", innerW - S(40), Align::Centre);
        return;
    }

    ImGui::PushClipRect(ImVec2(min.x, top), ImVec2(max.x, bottom), true);
    float y = top - w.scroll;
    if (!w.message.empty()) {
        const float bh = msgH - S(12);
        dl->AddRectFilled(ImVec2(min.x + pad, y + S(2)), ImVec2(max.x - pad, y + S(2) + bh), rgba(251, 146, 60, 0.10f), S(14));
        dl->AddRect(ImVec2(min.x + pad, y + S(2)), ImVec2(max.x - pad, y + S(2) + bh), rgba(251, 146, 60, 0.35f), S(14), 0, S(1));
        drawParagraph(dl, fonts.inter400, ds::bodySm, ImVec2(min.x + pad + S(20), y + S(2) + S(14)), colour::warnText, w.message.c_str(), msgW - S(40), Align::Left, 1.4f);
        y += msgH;
    }
    for (size_t i = 0; i < failed.size(); ++i) {
        const RowLayout& r = failed[i];
        if (y + r.h >= top && y <= bottom) {
            const std::string label = d1l::plainCheckLabel(r.c->id);
            const float line1 = y + S(14) + S(11);
            drawBadge(dl, ImVec2(min.x + pad + S(12), line1), S(12), Badge::Warn);
            drawTextMid(dl, fonts.inter600, ds::body - 1, textX, line1, colour::text, label.c_str());
            float btnW = 0;
            if (r.action != d1l::FixAction::None) {
                const std::string fixLabel = d1l::fixActionLabel(r.action);
                btnW = buttonWidth(fixLabel.c_str(), S(ds::compact));
                const bool allowed = !w.busy && !(r.action == d1l::FixAction::SetupNetwork && w.networkLeftRunning);
                if (button(("##fix" + r.c->id).c_str(), ImVec2(max.x - pad - btnW, line1 - S(ds::compact) * 0.5f), ImVec2(btnW, S(ds::compact)), fixLabel.c_str(),
                           ButtonKind::GoldOutline, allowed).pressed) {
                    runFix(r.action);
                }
            }
            float ty = y + S(14) + S(22) + S(2);
            drawParagraph(dl, fonts.inter400, ds::bodySm, ImVec2(textX, ty), colour::warnText, r.sentence.c_str(), innerW - S(38) - (btnW > 0 ? btnW + S(14) : 0.0f), Align::Left, 1.4f);
            ty += r.sentenceH + S(6);
            const float linkCy = ty + S(12);
            if (link((std::string("##details") + r.c->id).c_str(), textX, linkCy, r.open ? "Hide details" : "Details")) toggleDetails(r.c->id);
            if (r.open) {
                const float lx = textX + textWidth(fonts.inter600, 12.5f, "Hide details") + S(20);
                if (link((std::string("##copy") + r.c->id).c_str(), lx, linkCy, "Copy")) {
                    ImGui::SetClipboardText((label + ": " + r.detailText).c_str());
                }
                const float by = ty + S(24) + S(6);
                dl->AddRectFilled(ImVec2(textX, by), ImVec2(max.x - pad, by + r.detailH + S(20)), rgba(0, 0, 0, 0.28f), S(10));
                drawParagraph(dl, fonts.inter400, ds::caption, ImVec2(textX + S(12), by + S(10)), colour::muted, r.detailText.c_str(), innerW - S(38) - S(24), Align::Left, 1.4f);
            }
        }
        y += r.h;
        drawDivider(dl, min.x + pad, max.x - pad, y);
    }
    for (size_t i = 0; i < okRows.size(); ++i) {
        const d1l::CheckResult& c = *okRows[i];
        if (y + okH >= top && y <= bottom) {
            const float cy = y + okH * 0.5f;
            drawBadge(dl, ImVec2(min.x + pad + S(12), cy), S(12), Badge::Ok);
            const std::string label = d1l::plainCheckLabel(c.id);
            drawTextMid(dl, fonts.inter600, ds::body - 1, textX, cy, colour::text, label.c_str());
            const float lw = textWidth(fonts.inter600, ds::body - 1, label.c_str());
            const float room = max.x - pad - (textX + lw + S(16));
            if (room > S(60) && !c.detail.empty()) {
                const std::string detail = clipText(fonts.inter400, ds::caption, c.detail.c_str(), room);
                drawTextMidRight(dl, fonts.inter400, ds::caption, max.x - pad, cy, colour::muted, detail.c_str());
            }
        }
        y += okH;
        if (i + 1 < okRows.size()) drawDivider(dl, min.x + pad, max.x - pad, y);
    }
    ImGui::PopClipRect();
    if (maxScroll > 0) {  // a thin scroll thumb
        const float th = std::max(S(24), view * view / content);
        const float ty = top + (view - th) * (w.scroll / maxScroll);
        dl->AddRectFilled(ImVec2(max.x - S(10), ty), ImVec2(max.x - S(6), ty + th), rgba(255, 255, 255, 0.22f), S(2));
    }
}

}  // namespace

bool draw(ImVec2 size) {
    ImDrawList* dl = ImGui::GetWindowDrawList();
    const float x0 = S(ds::margin), gutter = S(44);
    const float leftW = std::min(S(560), size.x * 0.5f - x0 - gutter * 0.5f);
    const float top = S(34);
    float y = top;

    // Header: the mark and the kicker on one centre line, Close at the right of the column.
    const float headCy = top + S(15);
    drawMark(dl, ImVec2(x0, top), S(30));
    drawSpaced(dl, fonts.inter600, 12, ImVec2(x0 + S(30 + 14), headCy - capMid(fonts.inter600, 12)), colour::gold, "FIRST-TIME SETUP", 2.4f);
    if (button("Close", ImVec2(x0 + leftW - S(96), headCy - S(ds::compact) * 0.5f), ImVec2(S(96), S(ds::compact)), "Close", ButtonKind::Outline, true).pressed) {
        w.pendingClose = true;
    }
    y += S(30 + 22);
    y += drawText(dl, fonts.sg700, ds::title, ImVec2(x0, y), colour::text, "Let's get your game ready", leftW) + S(6);
    y += drawParagraph(dl, fonts.inter400, 15, ImVec2(x0, y), colour::secondary,
                       w.hosted ? "Point Destiny at your own dump of the game (update 01.33) and paste your tester key. Nothing from your dump leaves this PC."
                                : "Point the launcher at your own dump of Destiny (update 01.33; US or a region whose executable matches). Nothing from your dump ever leaves this PC.",
                       leftW, Align::Left, 1.5f) + S(w.hosted ? 14.0f : 20.0f);

    // The one primary path: Set up everything (or what is left to do once it has been done).
    const bool allPassed = d1l::allChecksPassed(w.checks, 0) && (!w.hosted || w.keySaved);
    const bool needPwsh = w.pwsh.empty();
    const char* label = w.busy ? (w.guided ? "Setting up\xE2\x80\xA6" : "Working\xE2\x80\xA6") : allPassed ? "Go to Play" : needPwsh ? "Install PowerShell 7" : "Set up everything";
    const Icon icon = w.busy ? Icon::None : allPassed ? Icon::Play : needPwsh ? Icon::Download : Icon::Shield;
    if (button("Primary", ImVec2(x0, y), ImVec2(leftW, S(56)), label, ButtonKind::Primary, !w.busy, icon).pressed) {
        if (allPassed) w.playRequest = true;
        else if (needPwsh) runFix(d1l::FixAction::InstallPowerShell);
        else startGuided();
    }
    y += S(56) + S(12);
    y += drawParagraph(dl, fonts.inter400, ds::caption, ImVec2(x0, y), colour::muted,
                       w.hosted ? "Finds your game and checks that everything is in place. You paste your key once."
                                : "Finds your game, prepares its data and sets up the network. Windows asks for your permission once, for the network.",
                       leftW, Align::Left, 1.45f) + S(16);
    stepper(dl, x0, y, leftW);
    y += S(14) * 2 + S(18) + S(14) + S(24);

    const bool usable = dumpUsable();
    y = labelledInput("Game dump", "##game", w.game, x0, y, leftW, 2, !w.busy, "Choose the CUSA00219 folder of your dump") + S(12);
    if (w.hosted) y = keyBlock(dl, x0, y, leftW) + S(8);
    else {
        y = labelledInput("Data folder", "##data", w.data, x0, y, leftW, 1, !w.busy, nullptr) + S(6);
        if (testerMode()) {
            if (link("##usehosted", x0, y + S(12), "Use our servers instead (needs a tester key)", !w.busy)) w.pendingAct = 7;
            y += S(28);
        } else {
            y += S(8);
        }
    }

    // What is happening, or what happened.
    const float rowsTop = size.y - S(34) - S(ds::compact);
    if (!w.status.empty()) {
        float tx = x0;
        if (w.busy) {
            drawSpinner(dl, ImVec2(x0 + S(9), y + S(10)), S(8), colour::gold, S(2.2f));
            tx += S(28);
        } else if ((w.celebrate || allPassed) && !d1l::hasWarning(w.checks)) {
            drawBadge(dl, ImVec2(x0 + S(9), y + S(10)), S(9), Badge::Ok);
            tx += S(28);
        }
        std::vector<std::string> lines = wrapText(fonts.inter400, ds::bodySm, w.status.c_str(), leftW - (tx - x0));
        if (lines.size() > 2) {
            lines.resize(2);
            lines[1] = clipText(fonts.inter400, ds::bodySm, (lines[1] + "...").c_str(), leftW - (tx - x0));
        }
        for (size_t i = 0; i < lines.size(); ++i) {
            drawTextMid(dl, fonts.inter400, ds::bodySm, tx, y + S(10) + S(21) * static_cast<float>(i), w.busy ? colour::text : colour::secondary, lines[i].c_str());
        }
    }

    // The same steps one at a time, along the bottom of the column.
    {
        const float h = S(ds::compact);
        float x = x0;
        const float ry = std::max(y + S(52), rowsTop);
        const char* labels[4] = {"Find my game", "Prepare data", "Set up network", "Check again"};
        // Hosted servers: only the buttons for steps the script's list asks for (rule E); local: all four, as ever.
        const d1l::ExtraButtons extra = d1l::extraButtonsFor(w.checks);
        int shownIdx[4], count = 0;
        for (int i = 0; i < 4; ++i) {
            if (w.hosted && ((i == 1 && !extra.prepareData) || (i == 2 && !extra.network && !w.networkFailed))) continue;
            shownIdx[count++] = i;
        }
        const float gap = S(8), bw = (leftW - static_cast<float>(count - 1) * gap) / static_cast<float>(count);  // equal buttons across the column
        for (int k = 0; k < count; ++k) {
            const int i = shownIdx[k];
            bool enabled = !w.busy;
            if (i == 2 && w.networkLeftRunning) enabled = false;
            if ((i == 1 || i == 2) && !usable) enabled = false;
            if (button((std::string("##one") + std::to_string(i)).c_str(), ImVec2(x, ry), ImVec2(bw, h), labels[i], ButtonKind::Outline, enabled).pressed) {
                if (i == 0) {
                    w.view = View::Checks;
                    startFind();
                } else if (i == 1) {
                    startPrepare(L"Preparing the game data: this can take a while. Keep this window open\x2026");
                } else if (i == 2) {
                    run(Job::Network, L"Waiting for the administrator network setup to finish\x2026");
                } else {
                    checkNow();
                }
            }
            x += bw + gap;
        }
    }

    const float panelX = x0 + leftW + gutter;
    checksPanel(dl, ImVec2(panelX, top), ImVec2(size.x - S(ds::margin), size.y - top));

    // A finished guided run hands over to Home with Play focused after a moment (the marks above show everything done).
    if (w.celebrate && !w.preview && ImGui::GetTime() - w.celebrateAt > 1.6) w.playRequest = true;
    return w.busy || w.celebrate;
}

}  // namespace d1l_wizard

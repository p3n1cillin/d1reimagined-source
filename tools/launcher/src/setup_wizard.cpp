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
#include <memory>
#include <mutex>
#include <string>
#include <thread>
#include <vector>

#include "d1l/json.h"
#include "d1l/setup.h"
#include "ui_draw.h"
#include "win_util.h"

namespace d1l_wizard {
namespace {

using d1lw::exists;
using d1lw::narrow;
using d1lw::widen;

enum class Job { Check, Prepare, Network };

// What one worker produces. Owned by shared_ptr so a worker never touches memory the screen has dropped.
struct JobState {
    std::wstring root, pwsh;
    std::vector<d1l::CheckResult> checks;
    unsigned long exitCode = 1;
    std::wstring note;  // a problem that stopped the job (script missing, UAC declined...)
    bool networkLeftRunning = false;  // the elevated network setup outlived the wait
    Summary::Problem problem = Summary::Problem::None;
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
    std::shared_ptr<JobState> state;
    std::vector<d1l::CheckResult> checks;  // what the right-hand panel lists
    std::string message;                   // a problem or note shown above the rows
    std::string status;                    // the line under the buttons
    float scroll = 0.0f;
    int pendingBrowse = 0;  // 1 data folder, 2 game dump: opened after the frame
    bool pendingClose = false;  // the Close button: handled after the frame (it may show a message box)
} w;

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

void recordLast(const JobState& j) {
    std::lock_guard<std::mutex> g(last.lock);
    last.problem = j.problem;
    last.have = j.problem == Summary::Problem::None || j.problem == Summary::Problem::ScriptMissing;
    last.checks = j.checks;
    last.exitCode = j.exitCode;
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

// Validates the boxes and writes paths.json. Returns "" on success, else what is wrong.
std::wstring savePaths() {
    const std::wstring dataRoot = widen(d1l::cleanPathInput(narrow(boxText(w.data))));
    if (dataRoot.empty()) return L"Choose a data folder.";
    if (!std::filesystem::path(dataRoot).is_absolute()) return L"Give the full path of the data folder (for example D:/D1Reimagined), not a relative one.";
    const d1l::DumpPick pick = d1l::pickDumpFolderText(narrow(boxText(w.game)));
    if (!pick.ok) return widen(pick.error);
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

void workCheck(JobState& j) {
    CheckingScope counting;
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
    if (j.checks.empty()) {
        j.note = L"The setup script printed no check results.\n" + widen(d1l::lastLines(out, 8));
        j.problem = Summary::Problem::NoResults;
    }
    recordLast(j);
}

void workPrepare(JobState& j) {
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
    if (!ShellExecuteExW(&sei) || !sei.hProcess) {
        const DWORD e = GetLastError();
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
            if (code != 0 && j.note.empty()) j.note = L"The network setup ended with exit code " + std::to_wstring(code) + L".";
        }
    }
    if (com) CoUninitialize();
}

void run(Job job, const std::wstring& status) {
    if (w.busy) return;
    auto st = std::make_shared<JobState>();
    st->root = w.root;
    st->pwsh = w.pwsh;
    w.state = st;
    w.busy = true;
    setStatus(status);
    HWND hwnd = w.notify;
    std::thread([job, hwnd, st] {
        if (job == Job::Check) workCheck(*st);
        if (job == Job::Prepare) workPrepare(*st);
        if (job == Job::Network) workNetwork(*st);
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
    w.message.clear();
    run(Job::Check, L"Checking\x2026");
}

}  // namespace

bool testerMode() {
    static const bool tester = d1l::testerModeAt(std::filesystem::path(exeDir()));
    return tester;
}

Summary summary() {
    Summary s;
    std::lock_guard<std::mutex> g(last.lock);
    s.problem = last.problem;
    if (last.have && last.problem == Summary::Problem::None) {
        s.total = static_cast<int>(last.checks.size());
        s.passed = static_cast<int>(d1l::passedCount(last.checks));
        for (const d1l::CheckResult& c : last.checks) {
            if (!c.ok) s.failed.push_back(d1l::plainCheckLabel(c.id));
        }
        s.state = d1l::allChecksPassed(last.checks, last.exitCode) ? Summary::State::Complete : Summary::State::Needed;
    } else if (last.problem == Summary::Problem::ScriptMissing) {
        s.state = Summary::State::Needed;
    } else if (last.problem != Summary::Problem::None) {
        s.state = Summary::State::Unknown;  // timed out or no results: not checked
    } else if (checking.load() > 0) {
        s.state = Summary::State::Checking;
    }
    return s;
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

void onWorkerDone() {
    w.busy = false;
    if (!w.state) return;
    const JobState& j = *w.state;
    w.checks = j.checks;
    w.message = narrow(j.note);
    w.scroll = 0.0f;
    if (j.networkLeftRunning) w.networkLeftRunning = true;
    if (d1l::allChecksPassed(j.checks, j.exitCode) && j.note.empty()) {
        setStatus(L"Everything is ready. Close this screen and press Play.");
    } else if (j.note.empty()) {
        setStatus(L"Some checks failed. Follow the fix under each, then press Check again.");
    } else {
        setStatus(L"Something stopped. Read the message above, then try again.");
    }
}

bool requestClose(HWND parent) {
    if (!w.open) return true;
    if (w.busy) {
        MessageBoxW(parent, L"A step is still running. Wait for it to finish.", L"Destiny setup", MB_OK | MB_ICONINFORMATION);
        return false;
    }
    w.open = false;
    w.state.reset();
    return true;
}

void open(HWND notify, const std::wstring& root, const std::wstring& pwsh, bool runChecks) {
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
    {
        std::lock_guard<std::mutex> g(last.lock);
        w.checks = last.checks;  // what the last check found, until this screen checks again
    }
    loadBoxes();
    if (runChecks) {
        // The paths may be unset or wrong (that is why we are here): only run when the boxes hold usable folders.
        if (d1l::pickDumpFolderText(narrow(boxText(w.game))).ok && !boxText(w.data).empty()) checkNow();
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
    const int what = w.pendingBrowse;
    w.pendingBrowse = 0;
    if (what == 0 || !w.open) return did;
    if (what == 1) {
        if (const std::wstring p = browse(parent, L"Choose the data folder (game data and run files are kept here)"); !p.empty()) setBox(w.data, p);
    } else {
        if (const std::wstring p = browse(parent, L"Choose your game dump: the CUSA00219 folder, or the folder that contains it"); !p.empty()) setBox(w.game, p);
    }
    ImGui::GetIO().ClearInputKeys();
    ImGui::GetIO().ClearInputMouse();
    return true;
}

// --- the screen --------------------------------------------------------------------------------------------

namespace {

using namespace d1ui;

// One labelled input: a caption above, a 48 px rounded box and a Browse button to its right.
void labelledInput(const char* caption, const char* id, char* buffer, float x, float& y, float width, int browseId, bool enabled) {
    ImDrawList* dl = ImGui::GetWindowDrawList();
    drawText(dl, fonts.inter600, 13, ImVec2(x, y), colour::secondary, caption);
    y += S(22);
    const float browseW = S(104), gap = S(12), h = S(48);
    ImGui::SetCursorScreenPos(ImVec2(x, y));
    ImGui::PushFont(fonts.inter400, S(16));
    ImGuiStyle& st = ImGui::GetStyle();
    st.FramePadding = ImVec2(S(18), (h - S(16) * 1.2f) * 0.5f);
    st.FrameRounding = S(14);
    st.FrameBorderSize = S(1);
    ImGui::PushStyleColor(ImGuiCol_FrameBg, rgba(255, 255, 255, 0.07f));
    ImGui::PushStyleColor(ImGuiCol_Border, rgba(255, 255, 255, 0.18f));
    ImGui::PushStyleColor(ImGuiCol_Text, colour::text);
    ImGui::PushStyleColor(ImGuiCol_TextSelectedBg, rgba(219, 183, 104, 0.35f));
    ImGui::SetNextItemWidth(width - browseW - gap);
    ImGui::BeginDisabled(!enabled);
    ImGui::InputText(id, buffer, kBox);
    ImGui::EndDisabled();
    ImGui::PopStyleColor(4);
    ImGui::PopFont();
    if (button((std::string("Browse##") + id).c_str(), ImVec2(x + width - browseW, y), ImVec2(browseW, h), "Browse...", ButtonKind::Outline, enabled).pressed) {
        w.pendingBrowse = browseId;
    }
    y += h + S(18);
}

void spinner(ImDrawList* dl, ImVec2 c, float r, ImU32 col) {
    const float t = static_cast<float>(ImGui::GetTime()) * 5.0f;
    for (int i = 0; i < 10; ++i) {
        const float a = t - static_cast<float>(i) * 0.22f;
        dl->PathLineTo(ImVec2(c.x + std::cos(a) * r, c.y + std::sin(a) * r));
    }
    dl->PathStroke(col, ImDrawFlags_None, S(2.2f));
}

void checksPanel(ImDrawList* dl, ImVec2 min, ImVec2 max) {
    const float rounding = S(26);
    dl->AddRectFilled(min, max, rgba(255, 255, 255, 0.05f), rounding);
    dl->AddRect(min, max, rgba(255, 255, 255, 0.12f), rounding, 0, S(1));
    const float pad = S(26);
    drawText(dl, fonts.sg600, 22, ImVec2(min.x + pad, min.y + S(22)), colour::text, "Checks");
    const int total = static_cast<int>(w.checks.size());
    const std::string count = std::to_string(d1l::passedCount(w.checks)) + " of " + std::to_string(total) + " passed";
    if (total > 0) {
        drawText(dl, fonts.inter500, 13, ImVec2(max.x - pad - textWidth(fonts.inter500, 13, count.c_str()), min.y + S(29)), colour::muted, count.c_str());
    }
    const float top = min.y + S(66), bottom = max.y - S(14);
    dl->AddLine(ImVec2(min.x + pad, top - S(4)), ImVec2(max.x - pad, top - S(4)), rgba(255, 255, 255, 0.08f), S(1));
    const float textX = min.x + pad + S(40), textW = max.x - pad - textX;

    // Lay the content out once to know its height (the rows are of different heights), then draw it scrolled.
    struct Row {
        const d1l::CheckResult* c;
        float h;
    };
    std::vector<Row> rows;
    float content = 0;
    const float msgH = w.message.empty() ? 0.0f : textHeight(fonts.inter400, 13.5f, w.message.c_str(), max.x - min.x - 2 * pad) + S(22);
    content += msgH;
    for (const d1l::CheckResult& c : w.checks) {
        float h = S(14) + textHeight(fonts.inter600, 15, d1l::plainCheckLabel(c.id).c_str());
        if (!c.detail.empty()) h += S(3) + textHeight(fonts.inter400, 12.5f, c.detail.c_str(), textW);
        if (!c.ok && !c.fix.empty()) h += S(4) + textHeight(fonts.inter400, 12.5f, ("Fix: " + c.fix).c_str(), textW);
        h += S(14);
        rows.push_back({&c, h});
        content += h;
    }
    const float view = bottom - top;
    const float maxScroll = std::max(0.0f, content - view);
    ImGuiIO& io = ImGui::GetIO();
    if (io.MousePos.x >= min.x && io.MousePos.x <= max.x && io.MousePos.y >= top && io.MousePos.y <= bottom) w.scroll -= io.MouseWheel * S(48);
    w.scroll = std::clamp(w.scroll, 0.0f, maxScroll);

    dl->PushClipRect(ImVec2(min.x, top), ImVec2(max.x, bottom), true);
    float y = top - w.scroll;
    if (!w.message.empty()) {
        drawText(dl, fonts.inter400, 13.5f, ImVec2(min.x + pad, y + S(6)), colour::warnText, w.message.c_str(), max.x - min.x - 2 * pad);
        y += msgH;
    }
    if (w.checks.empty() && w.message.empty()) {
        drawText(dl, fonts.inter400, 14, ImVec2(min.x + pad, y + S(8)), colour::muted, "Nothing checked yet. Press Check again.", textW + S(40));
    }
    for (size_t i = 0; i < rows.size(); ++i) {
        const d1l::CheckResult& c = *rows[i].c;
        const float h = rows[i].h;
        if (y + h >= top && y <= bottom) {
            const ImVec2 bc(min.x + pad + S(11), y + S(14) + S(10));
            if (c.ok) {
                dl->AddCircleFilled(bc, S(11), rgba(16, 185, 129, 0.14f));
                dl->AddCircle(bc, S(11), rgba(110, 231, 183, 0.4f), 0, S(1));
                drawIcon(dl, Icon::Check, bc, S(13), colour::successText, S(1.8f));
            } else {
                dl->AddCircleFilled(bc, S(11), rgba(251, 146, 60, 0.2f));
                dl->AddCircle(bc, S(11), rgba(251, 146, 60, 0.5f), 0, S(1));
                drawIcon(dl, Icon::Bang, bc, S(13), colour::warnText, S(1.8f));
            }
            float ty = y + S(14);
            const std::string label = d1l::plainCheckLabel(c.id);
            ty += drawText(dl, fonts.inter600, 15, ImVec2(textX, ty), colour::text, label.c_str());
            if (!c.detail.empty()) {
                ty += S(3);
                ty += drawText(dl, fonts.inter400, 12.5f, ImVec2(textX, ty), colour::muted, c.detail.c_str(), textW);
            }
            if (!c.ok && !c.fix.empty()) {
                ty += S(4);
                drawText(dl, fonts.inter400, 12.5f, ImVec2(textX, ty), colour::warnText, ("Fix: " + c.fix).c_str(), textW);
            }
        }
        y += h;
        if (i + 1 < rows.size()) dl->AddLine(ImVec2(min.x + pad, y), ImVec2(max.x - pad, y), rgba(255, 255, 255, 0.06f), S(1));
    }
    dl->PopClipRect();
    if (maxScroll > 0) {  // a thin scroll thumb
        const float th = std::max(S(24), view * view / content);
        const float ty = top + (view - th) * (w.scroll / maxScroll);
        dl->AddRectFilled(ImVec2(max.x - S(9), ty), ImVec2(max.x - S(5), ty + th), rgba(255, 255, 255, 0.22f), S(2));
    }
}

}  // namespace

bool draw(ImVec2 size) {
    ImDrawList* dl = ImGui::GetWindowDrawList();
    const float x0 = S(56), leftW = std::min(S(600), size.x * 0.5f - S(30));
    float y = S(34);

    drawMark(dl, ImVec2(x0, y), S(30));
    drawSpaced(dl, fonts.inter600, 12, ImVec2(x0 + S(30 + 14), y + S(7)), colour::gold, "FIRST-TIME SETUP", 2.4f);
    y += S(30 + 30);
    y += drawText(dl, fonts.sg700, 44, ImVec2(x0, y), colour::text, "Let's get your game ready", leftW) + S(10);
    y += drawText(dl, fonts.inter400, 15.5f, ImVec2(x0, y), colour::secondary,
                  "Point the launcher at your own dump of Destiny (US CUSA00219, update 01.33). Nothing from your dump ever leaves this PC.",
                  leftW) + S(26);

    labelledInput("Game dump", "##game", w.game, x0, y, leftW, 2, !w.busy);
    labelledInput("Data folder", "##data", w.data, x0, y, leftW, 1, !w.busy);

    // The actions, wrapping onto a second row when they do not fit.
    const d1l::Offers offers = d1l::offersFor(w.checks, !w.pwsh.empty());
    float x = x0;
    const float h = S(48), gap = S(12);
    const auto place = [&](float width) {
        if (x > x0 && x + width > x0 + leftW) {
            x = x0;
            y += h + gap;
        }
        const ImVec2 at(x, y);
        x += width + gap;
        return at;
    };
    if (button("Check again", place(S(168)), ImVec2(S(168), h), "Check again", ButtonKind::Primary, !w.busy).pressed) checkNow();
    if (offers.prepareData &&
        button("Prepare game data", place(S(214)), ImVec2(S(214), h), "Prepare game data", ButtonKind::GoldOutline, !w.busy).pressed) {
        run(Job::Prepare, L"Preparing the game data: this can take a while. Keep this window open\x2026");
    }
    if (offers.network &&
        button("Set up network", place(S(322)), ImVec2(S(322), h), "Set up network (administrator)", ButtonKind::GoldOutline,
               !w.busy && !w.networkLeftRunning).pressed) {
        run(Job::Network, L"Waiting for the administrator network setup to finish\x2026");
    }
    y += h + S(20);

    if (offers.installPwsh) {
        drawText(dl, fonts.inter600, 13, ImVec2(x0, y), colour::warnText, "Install PowerShell 7 (copy this command into a terminal):");
        y += S(22);
        ImGui::SetCursorScreenPos(ImVec2(x0, y));
        ImGui::PushFont(fonts.inter400, S(14));
        ImGui::GetStyle().FramePadding = ImVec2(S(16), S(10));
        ImGui::GetStyle().FrameRounding = S(12);
        ImGui::PushStyleColor(ImGuiCol_FrameBg, rgba(255, 255, 255, 0.05f));
        ImGui::PushStyleColor(ImGuiCol_Text, colour::secondary);
        ImGui::SetNextItemWidth(leftW);
        char cmd[128];
        std::snprintf(cmd, sizeof cmd, "%s", d1l::kInstallPwshCommand);
        ImGui::InputText("##pwsh", cmd, sizeof cmd, ImGuiInputTextFlags_ReadOnly);
        ImGui::PopStyleColor(2);
        ImGui::PopFont();
        y += S(46);
    }

    const bool animating = w.busy;
    if (!w.status.empty()) {
        float tx = x0;
        if (w.busy) {
            spinner(dl, ImVec2(x0 + S(9), y + S(10)), S(8), colour::gold);
            tx += S(28);
        }
        drawText(dl, fonts.inter400, 14, ImVec2(tx, y), w.busy ? colour::text : colour::secondary, w.status.c_str(), leftW - (tx - x0));
    }

    const float panelX = x0 + leftW + S(44);
    checksPanel(dl, ImVec2(panelX, S(34)), ImVec2(size.x - S(56), size.y - S(34)));

    // Close: refused while a step is running, as the window's own close was (Esc does the same).
    if (button("Close", ImVec2(x0 + leftW - S(104), S(34) - S(3)), ImVec2(S(104), S(40)), "Close", ButtonKind::Outline, true).pressed) {
        w.pendingClose = true;
    }
    return animating;
}

}  // namespace d1l_wizard

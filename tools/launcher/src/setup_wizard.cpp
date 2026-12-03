// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - the first-run setup window (see setup_wizard.h and d1l/setup.h for the logic).
//
// Saving writes %APPDATA%\d1reimagined\paths.json (the other keys already there are kept), then runs
//   pwsh -NoProfile -File <release>\tools\ps4_setup\d1-tester-setup.ps1 -Json
// on a worker thread and shows one row per check. The one-time steps run on worker threads too: the
// game-data manifest (the same script with -MakeManifest) and the lab network (d1-lab-net.cmd, started with
// the "runas" verb so Windows asks the tester to approve it). This program never gains administrator
// rights itself.
#include "setup_wizard.h"

#include <shellapi.h>
#include <shlobj.h>

#include <filesystem>
#include <memory>
#include <string>
#include <thread>
#include <vector>

#include "d1l/json.h"
#include "d1l/setup.h"
#include "win_util.h"

namespace d1l_wizard {
namespace {

using d1lw::exists;
using d1lw::narrow;
using d1lw::widen;

constexpr wchar_t kClass[] = L"D1ReimaginedSetupWizard";
constexpr int kIdData = 201, kIdDataBrowse = 202, kIdGame = 203, kIdGameBrowse = 204, kIdCheck = 205, kIdPrepare = 206,
              kIdNetwork = 207, kIdPwshText = 208, kIdClose = 209, kIdResults = 210, kIdStatus = 211, kIdPwshLabel = 212;
constexpr UINT kMsgDone = WM_APP + 20;  // a worker finished

enum class Job { Check, Prepare, Network };

// What one worker produces. Owned by shared_ptr so a worker never touches memory the window has dropped.
struct JobState {
    std::wstring root, pwsh;
    std::vector<d1l::CheckResult> checks;
    unsigned long exitCode = 1;
    std::wstring note;  // a problem that stopped the job (script missing, UAC declined...)
    bool networkLeftRunning = false;  // the elevated network setup outlived the wait
};

struct Wizard {
    HWND window = nullptr, owner = nullptr, data = nullptr, game = nullptr, results = nullptr, status = nullptr, prepare = nullptr,
         network = nullptr, check = nullptr, pwshText = nullptr, pwshLabel = nullptr, close = nullptr;
    HFONT font = nullptr;
    std::wstring root, pwsh;
    bool busy = false;  // UI thread only: set by run(), cleared by done()
    bool networkLeftRunning = false;  // UI thread only: never start a second elevated setup while one may run
    std::shared_ptr<JobState> state;
} w;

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


std::wstring text(HWND h) {
    const int n = GetWindowTextLengthW(h);
    std::wstring s(static_cast<size_t>(n) + 1, L'\0');
    GetWindowTextW(h, s.data(), n + 1);
    s.resize(static_cast<size_t>(n));
    return s;
}

std::wstring toBackslashes(std::wstring s) {
    for (wchar_t& c : s) {
        if (c == L'/') c = L'\\';
    }
    return s;
}

void setStatus(const std::wstring& s) { SetWindowTextW(w.status, s.c_str()); }

void setBusy(bool busy, const std::wstring& status) {
    w.busy = busy;
    setStatus(status);
    for (HWND h : {w.check, w.prepare, w.network, w.close}) EnableWindow(h, !busy);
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
    SetWindowTextW(w.data, toBackslashes(dataRoot).c_str());
    SetWindowTextW(w.game, toBackslashes(game).c_str());
}

// Validates the boxes and writes paths.json. Returns "" on success, else what is wrong.
std::wstring savePaths() {
    const std::wstring dataRoot = widen(d1l::cleanPathInput(narrow(text(w.data))));
    if (dataRoot.empty()) return L"Choose a data folder.";
    if (!std::filesystem::path(dataRoot).is_absolute()) return L"Give the full path of the data folder (for example D:/D1Reimagined), not a relative one.";
    const d1l::DumpPick pick = d1l::pickDumpFolderText(narrow(text(w.game)));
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
    SetWindowTextW(w.data, toBackslashes(dataRoot).c_str());
    SetWindowTextW(w.game, toBackslashes(widen(pick.folder)).c_str());  // the CUSA00219 folder itself
    return {};
}

// The one place text goes into the results box: an EDIT control shows a line break only as CRLF.
void setResultsText(const std::wstring& text) { SetWindowTextW(w.results, widen(d1l::toCrlf(narrow(text))).c_str()); }

void showResults(const std::vector<d1l::CheckResult>& checks, const std::wstring& note) {
    std::string t;
    for (const d1l::CheckResult& c : checks) t += d1l::describeCheck(c) + "\n";
    if (!note.empty()) t += (t.empty() ? "" : "\n") + narrow(note) + "\n";
    setResultsText(widen(t));
}

void showOffers(const std::vector<d1l::CheckResult>& checks) {
    const d1l::Offers o = d1l::offersFor(checks, !w.pwsh.empty());
    ShowWindow(w.prepare, o.prepareData ? SW_SHOW : SW_HIDE);
    ShowWindow(w.network, o.network ? SW_SHOW : SW_HIDE);
    ShowWindow(w.pwshLabel, o.installPwsh ? SW_SHOW : SW_HIDE);
    ShowWindow(w.pwshText, o.installPwsh ? SW_SHOW : SW_HIDE);
}

// --- workers (they touch only their JobState) ------------------------------------------------------------

void workCheck(JobState& j) {
    j.checks.clear();
    j.exitCode = 1;
    const std::wstring script = j.root + L"\\tools\\ps4_setup\\d1-tester-setup.ps1";
    if (j.pwsh.empty()) {
        j.checks.push_back({"pwsh", false, "PowerShell 7 (pwsh.exe) was not found.",
                            "Install PowerShell 7 with the command below, then press Save and check."});
        return;
    }
    if (!exists(script)) {
        j.note = L"The setup script is missing: " + script + L"\nThis copy of Destiny is incomplete. Download the release again.";
        return;
    }
    std::string out;
    DWORD code = 1;
    const d1l::Command cmd = d1l::setupCheckCommand(narrow(j.pwsh), narrow(script));
    const bool finished = d1lw::runCapture(widen(cmd.line()), j.root, 240000, out, code);
    out = utf8Output(out);
    if (!finished) {
        j.note = L"The checks did not finish in four minutes.\n" + widen(d1l::lastLines(out, 8));
        return;
    }
    j.exitCode = code;
    j.checks = d1l::parseCheckOutput(out);
    if (j.checks.empty()) j.note = L"The setup script printed no check results.\n" + widen(d1l::lastLines(out, 8));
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
    const bool finished = d1lw::runCapture(widen(cmd.line()), j.root, 3600000, out, code);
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
                     L"When it has finished, press Save and check. To run it again, restart Destiny.";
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
    setBusy(true, status);
    HWND hwnd = w.window;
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
        setResultsText(problem);
        setStatus(L"Fix the folder, then press Save and check.");
        return;
    }
    setResultsText(L"");
    run(Job::Check, L"Checking\x2026");
}

void done() {
    setBusy(false, L"");
    if (!w.state) return;
    const JobState& j = *w.state;
    showResults(j.checks, j.note);
    showOffers(j.checks);
    if (j.networkLeftRunning) w.networkLeftRunning = true;
    if (w.networkLeftRunning) EnableWindow(w.network, FALSE);
    if (d1l::allChecksPassed(j.checks, j.exitCode) && j.note.empty()) {
        setStatus(L"Everything is ready. Close this window and press Play (orbit) or Mission 1.");
    } else if (j.note.empty()) {
        setStatus(L"Some checks failed. Follow the fix under each, then press Save and check.");
    } else {
        setStatus(L"Something stopped. Read the message above, then try again.");
    }
}

LRESULT CALLBACK proc(HWND h, UINT msg, WPARAM wp, LPARAM lp) {
    switch (msg) {
    case WM_COMMAND:
        switch (LOWORD(wp)) {
        case kIdDataBrowse:
            if (const std::wstring p = browse(h, L"Choose the data folder (game data and run files are kept here)"); !p.empty()) SetWindowTextW(w.data, p.c_str());
            return 0;
        case kIdGameBrowse:
            if (const std::wstring p = browse(h, L"Choose your game dump: the CUSA00219 folder, or the folder that contains it"); !p.empty()) SetWindowTextW(w.game, p.c_str());
            return 0;
        case kIdCheck: checkNow(); return 0;
        case kIdPrepare: run(Job::Prepare, L"Preparing the game data: this can take a while. Keep this window open\x2026"); return 0;
        case kIdNetwork: run(Job::Network, L"Waiting for the administrator network setup to finish\x2026"); return 0;
        case kIdClose: SendMessageW(h, WM_CLOSE, 0, 0); return 0;  // the same rule as the title bar's close
        }
        return 0;
    case kMsgDone:
        done();
        return 0;
    case WM_CLOSE:
        if (w.busy) {
            MessageBoxW(h, L"A step is still running. Wait for it to finish.", L"Destiny setup", MB_OK | MB_ICONINFORMATION);
            return 0;
        }
        DestroyWindow(h);
        return 0;
    case WM_DESTROY:
        w.window = nullptr;
        w.state.reset();
        if (w.owner) {
            EnableWindow(w.owner, TRUE);
            SetForegroundWindow(w.owner);
        }
        return 0;
    case WM_CTLCOLORSTATIC: {
        HDC dc = reinterpret_cast<HDC>(wp);
        SetBkMode(dc, TRANSPARENT);
        SetTextColor(dc, RGB(235, 238, 243));
        return static_cast<LRESULT>(GetClassLongPtrW(h, GCLP_HBRBACKGROUND));
    }
    default:
        return DefWindowProcW(h, msg, wp, lp);
    }
}

HWND ctl(const wchar_t* cls, const wchar_t* t, DWORD style, int x, int y, int cx, int cy, int id, DWORD ex = 0) {
    HWND c = CreateWindowExW(ex, cls, t, WS_CHILD | WS_VISIBLE | style, x, y, cx, cy, w.window,
                             reinterpret_cast<HMENU>(static_cast<INT_PTR>(id)), GetModuleHandleW(nullptr), nullptr);
    SendMessageW(c, WM_SETFONT, reinterpret_cast<WPARAM>(w.font), TRUE);
    return c;
}

}  // namespace

bool testerMode() {
    static const bool tester = d1l::testerModeAt(std::filesystem::path(exeDir()));
    return tester;
}

HWND window() { return w.window; }

std::wstring blockingProblems(const std::wstring& root, const std::wstring& pwsh) {
    JobState j;
    j.root = root;
    j.pwsh = pwsh;
    workCheck(j);  // the wizard's own check run: d1-tester-setup.ps1 -Json, parsed by d1l::parseCheckOutput
    if (!j.note.empty()) return j.note;
    if (j.checks.empty()) return L"The setup script printed no check results.";
    return widen(d1l::blockingChecksText(j.checks));
}

bool preTranslate(const MSG& msg) {
    if (!w.window || msg.message != WM_KEYDOWN || msg.wParam != 'A') return false;
    if ((GetKeyState(VK_CONTROL) & 0x8000) == 0 || (GetKeyState(VK_SHIFT) & 0x8000) != 0 || (GetKeyState(VK_MENU) & 0x8000) != 0) return false;
    HWND focus = GetFocus();
    if (!focus || GetParent(focus) != w.window) return false;
    wchar_t cls[16] = L"";
    GetClassNameW(focus, cls, static_cast<int>(std::size(cls)));
    if (_wcsicmp(cls, L"EDIT") != 0) return false;
    SendMessageW(focus, EM_SETSEL, 0, -1);  // a standard EDIT control does not handle Ctrl+A itself
    return true;
}

void open(HWND owner, const std::wstring& root, const std::wstring& pwsh, HFONT font, bool runChecks) {
    if (w.window) {
        SetForegroundWindow(w.window);
        return;
    }
    w.owner = owner;
    w.root = root;
    w.pwsh = pwsh;
    w.font = font;
    w.state.reset();
    w.busy = false;
    static bool registered = false;
    if (!registered) {
        CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED);
        WNDCLASSW wc{};
        wc.lpfnWndProc = proc;
        wc.hInstance = GetModuleHandleW(nullptr);
        wc.lpszClassName = kClass;
        wc.hCursor = LoadCursorW(nullptr, IDC_ARROW);
        wc.hbrBackground = CreateSolidBrush(RGB(18, 22, 30));
        RegisterClassW(&wc);
        registered = true;
    }
    const int width = 680, height = 600;
    RECT r{0, 0, width, height};
    AdjustWindowRect(&r, WS_OVERLAPPED | WS_CAPTION | WS_SYSMENU, FALSE);
    RECT orect{};
    GetWindowRect(owner, &orect);
    w.window = CreateWindowExW(0, kClass, L"Destiny setup", WS_OVERLAPPED | WS_CAPTION | WS_SYSMENU, orect.left, orect.top,
                               r.right - r.left, r.bottom - r.top, owner, nullptr, GetModuleHandleW(nullptr), nullptr);
    const int m = 16, cw = width - 2 * m;
    ctl(L"STATIC", L"First-time setup: choose your folders, then press Save and check.", SS_LEFT, m, 12, cw, 22, 0);
    ctl(L"STATIC", L"Data folder (where game data and run files are kept):", SS_LEFT, m, 44, cw, 20, 0);
    w.data = ctl(L"EDIT", L"", ES_AUTOHSCROLL | WS_TABSTOP, m, 66, cw - 100, 26, kIdData, WS_EX_CLIENTEDGE);
    ctl(L"BUTTON", L"Browse\x2026", BS_PUSHBUTTON | WS_TABSTOP, m + cw - 90, 65, 90, 28, kIdDataBrowse);
    ctl(L"STATIC", L"Your game dump (the CUSA00219 folder, or the folder that contains it):", SS_LEFT, m, 102, cw, 20, 0);
    w.game = ctl(L"EDIT", L"", ES_AUTOHSCROLL | WS_TABSTOP, m, 124, cw - 100, 26, kIdGame, WS_EX_CLIENTEDGE);
    ctl(L"BUTTON", L"Browse\x2026", BS_PUSHBUTTON | WS_TABSTOP, m + cw - 90, 123, 90, 28, kIdGameBrowse);
    w.check = ctl(L"BUTTON", L"Save and check", BS_DEFPUSHBUTTON | WS_TABSTOP, m, 164, 150, 32, kIdCheck);
    w.results = ctl(L"EDIT", L"", ES_MULTILINE | ES_READONLY | ES_AUTOVSCROLL | WS_VSCROLL | WS_TABSTOP, m, 206, cw, 230, kIdResults, WS_EX_CLIENTEDGE);
    w.prepare = ctl(L"BUTTON", L"Prepare game data", BS_PUSHBUTTON | WS_TABSTOP, m, 446, 170, 32, kIdPrepare);
    w.network = ctl(L"BUTTON", L"Set up network (administrator)", BS_PUSHBUTTON | WS_TABSTOP, m + 180, 446, 240, 32, kIdNetwork);
    w.pwshLabel = ctl(L"STATIC", L"Install PowerShell 7 (copy this command into a terminal):", SS_LEFT, m, 486, cw, 20, kIdPwshLabel);
    w.pwshText = ctl(L"EDIT", widen(d1l::kInstallPwshCommand).c_str(), ES_READONLY | ES_AUTOHSCROLL | WS_TABSTOP, m, 508, cw, 26, kIdPwshText, WS_EX_CLIENTEDGE);
    w.status = ctl(L"STATIC", L"", SS_LEFT, m, 548, cw - 110, 40, kIdStatus);
    w.close = ctl(L"BUTTON", L"Close", BS_PUSHBUTTON | WS_TABSTOP, m + cw - 100, 552, 100, 32, kIdClose);
    for (HWND h : {w.prepare, w.network, w.pwshLabel, w.pwshText}) ShowWindow(h, SW_HIDE);
    loadBoxes();
    EnableWindow(owner, FALSE);
    ShowWindow(w.window, SW_SHOW);
    if (runChecks) {
        // The paths may be unset or wrong (that is why we are here): only run when the boxes hold usable folders.
        if (d1l::pickDumpFolderText(narrow(text(w.game))).ok && !text(w.data).empty()) checkNow();
        else setStatus(L"Choose your game dump folder, then press Save and check.");
    } else {
        setStatus(L"Choose your folders, then press Save and check.");
    }
}

}  // namespace d1l_wizard

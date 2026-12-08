// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - the first-run Setup screen of the tester release: pick the game dump, see each prerequisite check, run
// the one-time steps (prepare game data, administrator network setup). It is drawn inside the main window (Dear ImGui);
// the logic (workers, paths.json, check parsing) is unchanged and lives in setup_wizard.cpp and d1l/setup.h.
#pragma once

#include <windows.h>

#include <string>
#include <vector>

#include "d1l/setup.h"
#include "imgui.h"

namespace d1l_wizard {

constexpr UINT kMsgDone = WM_APP + 20;     // posted to the main window: a Setup worker finished
constexpr UINT kMsgSummary = WM_APP + 21;  // posted to the main window: a setup check finished (the home status may have changed)
constexpr UINT kMsgReportSaved = WM_APP + 23;  // posted to the main window: "Save bug report" finished on its worker thread (onReportSaved())

// True when the release's own emulator sits next to Destiny.exe (bin\shadPS4\shadPS4.exe).
bool testerMode();

// The outcome of the last setup check (any caller: the Setup screen, the start preflight, the background check).
struct Summary {
    enum class State { Unknown, Checking, Complete, Needed };
    State state = State::Unknown;
    // Why there is no usable result: the script could not run in time, printed nothing, or is missing from this copy.
    enum class Problem { None, TimedOut, NoResults, ScriptMissing };
    Problem problem = Problem::None;
    int passed = 0, total = 0;
    std::vector<std::string> failed;  // plain labels of the failed checks
    bool hosted = false;              // the hosted servers: `total` counts the tester key as one more check
    std::string dumpTitleId;          // the dump's known title id (CUSA00219, CUSA00568) when the param_sfo check passed, else ""
    d1l::NextStep next = d1l::NextStep::Unknown;  // the one next step (Play when everything passed); Unknown without results
};
Summary summary();

// Runs the setup checks once on a worker thread, without opening the screen (the home screen's status pill).
void startBackgroundCheck(HWND notify, const std::wstring& root, const std::wstring& pwsh);

// Shows the Setup screen. `root` is the release folder (the repository snapshot), `pwsh` the PowerShell 7 path ("" when
// missing). `runChecks` starts the checks at once, as when the start found the setup incomplete; with no usable dump folder
// that searches for the dump instead. `action` runs one step at once (the home screen's primary button): FindGame searches,
// PrepareData prepares the game data, SetupNetwork starts the administrator network setup (Windows asks first),
// InstallPowerShell shows how to install it; other values do nothing extra.
void open(HWND notify, const std::wstring& root, const std::wstring& pwsh, bool runChecks, d1l::NextStep action = d1l::NextStep::None);
bool isOpen();
// True while a worker runs: closing is refused then (a message says so), exactly as before.
bool busy();
// Esc, the Close button or the window's close: false when refused because a step is still running.
bool requestClose(HWND parent);

// Draws the screen (between gfxBegin and gfxEnd, inside the full-window ImGui window). True when it needs animation frames.
bool draw(ImVec2 size);
// The main window got kMsgDone.
void onWorkerDone();
// Runs what the screen asked for that must not happen inside a frame (the folder pickers, the refusal box of Close). Call
// after the frame; true when something was done (draw again).
bool afterFrame(HWND parent);

// True once after Setup finished a guided run (or the tester pressed Go to Play): main closes Setup and puts the focus on Play.
bool takePlayRequest();
// PowerShell 7 as the Setup screen knows it (it may have been installed while the screen was open); "" when missing.
std::wstring pwshPath();

// Once, when the last check shows the first start needs Setup: FindGame (no usable game dump: search for it) or EnterKey (the game is
// fine but the hosted servers have no tester key yet). None when Setup is not needed (game and key fine) or this was already returned.
d1l::NextStep takeFirstRunStep();
// Reads launcher.env D1_SERVERS and the key file again (at start, after Settings closed, after a key was saved).
void reloadServers();
// What the last reloadServers found: this release plays on the hosted servers, and a tester key is saved.
bool hostedServers();
bool keySaved();
// The last check's results (empty before any).
std::vector<d1l::CheckResult> lastChecks();
// The launcher label that goes into the bug report ("Tester release 0.1.0").
void setReleaseLabel(const std::string& label);
// "Save bug report": writes the zip to the Desktop, opens the folder and says so (see bug_report.h). Shows its own messages.
// It gathers on a worker thread (the window keeps drawing); the answer is shown when the main window gets kMsgReportSaved.
void bugReport(HWND parent, const std::wstring& root);
// The main window got kMsgReportSaved: shows where the report is, or what went wrong, and opens Explorer.
void onReportSaved();
// "Send report": opens the dialog that sends the same report (see report_upload.h). `kind` is "bug" or "crash". Nothing is sent before Send.
void sendReport(HWND parent, const std::wstring& root, const char* kind);
// Sends a redacted crash/log report automatically in tester mode (see d1_upload::submitAuto).
void autoSubmitReport(const std::wstring& root, const char* kind, const std::string& description, bool blocking = false);
// The same report as "Save bug report", written to `file` (no window, no Explorer, nothing started or sent): `Destiny.exe --report <file>`.
// Returns "" on success, else what went wrong.
std::wstring bugReportTo(const std::wstring& root, const std::wstring& file);

// Snapshot mode only (snapshot.cpp): fills the Setup screen with sample data. Nothing is read from disk, no worker starts and
// no paths are written; it is how every state of the screen is drawn for review.
struct Preview {
    std::vector<d1l::CheckResult> checks;
    std::string game, data, status, message;
    bool busy = false;
    bool pwshMissing = false;
    bool dumpUsable = true;
    bool showFound = false;
    d1l::FindResult found;
    int job = -1;       // the step running: 0 find, 1 prepare, 2 network, 3 check, 4 install PowerShell (with busy)
    int needStep = -1;  // the step the tester has to act on
    bool guided = false;
    bool celebrate = false;
    std::vector<std::string> openDetails;
    bool hosted = false;         // the hosted servers' Setup: three steps and the tester key box
    int keyState = 0;            // 0 no key (entry box), 1 saved (masked), 2 entry box after a refused key
    std::string keyMasked;       // the masked key shown when saved (made-up data in snapshots)
};
void preview(const Preview& p);

// Runs the setup checks (d1-tester-setup.ps1 -Json) and returns the failed ones, each with its fix, except
// emulator_config (a session start writes that file). "" when nothing blocks a start. Blocks: use a worker thread.
std::wstring blockingProblems(const std::wstring& root, const std::wstring& pwsh);

}  // namespace d1l_wizard

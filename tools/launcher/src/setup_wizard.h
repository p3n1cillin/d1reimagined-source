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

#include "imgui.h"

namespace d1l_wizard {

constexpr UINT kMsgDone = WM_APP + 20;     // posted to the main window: a Setup worker finished
constexpr UINT kMsgSummary = WM_APP + 21;  // posted to the main window: a setup check finished (the home status may have changed)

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
};
Summary summary();

// Runs the setup checks once on a worker thread, without opening the screen (the home screen's status pill).
void startBackgroundCheck(HWND notify, const std::wstring& root, const std::wstring& pwsh);

// Shows the Setup screen. `root` is the release folder (the repository snapshot), `pwsh` the PowerShell 7 path ("" when
// missing). `runChecks` starts the checks at once, as when the start found the setup incomplete.
void open(HWND notify, const std::wstring& root, const std::wstring& pwsh, bool runChecks);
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

// Runs the setup checks (d1-tester-setup.ps1 -Json) and returns the failed ones, each with its fix, except
// emulator_config (a session start writes that file). "" when nothing blocks a start. Blocks: use a worker thread.
std::wstring blockingProblems(const std::wstring& root, const std::wstring& pwsh);

}  // namespace d1l_wizard

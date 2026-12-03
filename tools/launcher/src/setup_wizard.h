// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - the first-run setup window of the tester release: pick the game dump, see each
// prerequisite check, run the one-time steps (prepare game data, administrator network setup).
#pragma once

#include <windows.h>

#include <string>

namespace d1l_wizard {

// True when the release's own emulator sits next to Destiny.exe (bin\shadPS4\shadPS4.exe).
bool testerMode();

// Opens the window (one at a time) over `owner`. `root` is the release folder (the repository snapshot),
// `pwsh` the PowerShell 7 path ("" when missing). `runChecks` starts the checks at once, as when the
// start window found the setup incomplete.
void open(HWND owner, const std::wstring& root, const std::wstring& pwsh, HFONT font, bool runChecks);

// For IsDialogMessage in the message loop: the window, or null.
HWND window();

}  // namespace d1l_wizard

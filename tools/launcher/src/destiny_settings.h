// SPDX-FileCopyrightText: Copyright 2026 xpbeats00-sudo (Platinum Banner)
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - the Settings window: display, frame rate, mouse and key bindings.
#pragma once

#include <windows.h>

#include <string>

namespace d1l_settings {

// Opens the window (one at a time) over `owner`. Saving writes:
//   %APPDATA%\d1reimagined\launcher.env     the D1_* knobs (read by tools/launcher/Start-D1Session.ps1);
//   <emulator>\user\config.json             D1Video.width / height, when the size is changed;
//   <emulator>\user\input_config\d1-pc.ini  and d1-kbm-prompts.ini, when a key is changed.
// <emulator> is where tools/ps4_setup/D1Paths.ps1 puts ShadPS4. Everything applies at the next start.
void open(HWND owner, const std::wstring& root, const std::wstring& pwsh, HFONT font);

// Call for every message before dispatching: returns true when the message was a key press
// taken for a binding that is being set.
bool preTranslate(const MSG& msg);

// The settings window, or null: for IsDialogMessage.
HWND window();

}  // namespace d1l_settings

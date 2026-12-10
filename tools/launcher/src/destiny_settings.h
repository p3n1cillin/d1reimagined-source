// SPDX-FileCopyrightText: Copyright 2026 xpbeats00-sudo (Platinum Banner)
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - the Settings screen (drawn in the main window with Dear ImGui): display, frame rate, mouse and key bindings.
#pragma once

#include <windows.h>

#include <string>

#include "imgui.h"

namespace d1l_settings {

// Opens the screen over the home screen. Saving writes:
//   %APPDATA%\d1reimagined\launcher.env     the D1_* knobs (read by tools/launcher/Start-D1Session.ps1);
//   %APPDATA%\d1reimagined\input\*.ini      the key bindings, when a key is changed.
// A session applies the render size to <emulator>\user\config.json and copies the key bindings into <emulator>\user\input_config for
// its own length only (destiny_main.cpp), and puts the originals back. Everything applies at the next start.
void open();
bool isOpen();
// True once after "Change key" (Servers tab) was pressed: the caller opens Setup at the key box.
bool takeKeyRequest();
// The tester terms (Servers tab, tester release): the caller tells the screen whether they are accepted (and which version) before it opens and
// after every change; the screen shows Read and Withdraw (Withdraw only while accepted). Each take...() is true once after its button was pressed:
// Read: the caller shows the terms; Withdraw: the caller asks to confirm ("Recording and reports stop, and Play is locked until you accept again").
void setTermsStatus(bool accepted, const std::string& version);
bool takeTermsReadRequest();
bool takeTermsWithdrawRequest();
// True once after "Change name..." (Servers tab) was pressed: the caller opens the Guardian name dialog.
bool takeRenameRequest();
// The name now shown (account.json), for the dialog's box; "" when there is none.
std::string guardianName();
// The first-playthrough marker (d1l/first_playthrough.h, %APPDATA%reimaginedirst-playthrough.txt): present once the first story has reached the Tower.
bool firstPlaythroughDone();
void markFirstPlaythrough();   // writes today's date
void clearFirstPlaythrough();  // "Start over as a new Guardian" (after the caller's confirm)
// True once after "Start over as a new Guardian": the caller asks to confirm, then calls clearFirstPlaythrough.
bool takeStartOverRequest();
// The Guardian name the servers gave this key (account.json cache); "" when none is saved. Settings need not be open.
std::string savedGuardianName();
// Reads the saved account again (after a rename went through).
void refreshAccount();

// Draws the screen (between gfxBegin and gfxEnd, inside the full-window ImGui window). True when it needs animation frames.
bool draw(ImVec2 size);

// Call for every message before dispatching: returns true when the message was a key press taken for a binding that is being set.
bool preTranslate(const MSG& msg);

// Snapshot mode only (snapshot.cpp): the screen with the default settings and sample PC details, on a tab (0 Display, 1 Controls,
// 2 Keys), optionally with one key waiting for a press (-1 none). Reads and writes nothing.
void preview(int tab, int capturing, bool scrolledToEnd = false);  // scrolledToEnd: the page card scrolled to its last row (the real wheel does the same)

}  // namespace d1l_settings

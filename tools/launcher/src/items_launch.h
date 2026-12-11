// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - the home screen's "Items (This PC)" button: starts tools/item_manager with the release's own Python
// (no console window), opens it in the browser, and stops it when the launcher exits. Self-contained: home_ui.cpp
// only asks `button()` for the look of the button and calls `open()` when it is pressed.
#pragma once

#include "d1l/items_path.h"

namespace d1items {

// Whether the button is on and what its tooltip says (ourServers: the launcher's servers are "ours").
d1l::ItemsButton button(bool ourServers);

// Starts the item manager if it is not already running (it opens the browser itself once it is ready, which on
// the first start is after the one-time download of the item names), or just opens the page when it is. A problem
// is shown in a message box. Safe to call again.
void open();

// "Start the item manager with the launcher": the same start as open(), but quiet (no message box, and the page is not opened
// again when it is already up). Called once, after the launcher's window is ready, when d1l::startItemsWithLauncher says so.
bool autoStart();  // false: the bundled Python did not run

// Ends the item manager started by open(), by its process id. Called at exit automatically; safe to call twice.
void stop();

}  // namespace d1items

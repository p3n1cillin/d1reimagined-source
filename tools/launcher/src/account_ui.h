// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - the Guardian name dialog of the hosted servers: "Create your Guardian" (a name and the start choice, shown when the servers
// have no account for this tester key yet) and "Change your Guardian name" (Settings, Servers). It is drawn over the screen behind it (like a
// message, see d1ui::setOverlayOpen). The dialog asks nothing of the network: it hands the tester's choice to the main window (takeSubmit),
// which makes the request and calls setError / close with the answer. See d1l/account.h for the rules.
#pragma once

#include <string>

#include "imgui.h"

namespace d1l_account {

enum class Mode { Create, Rename };

struct Submit {
    Mode mode = Mode::Create;
    std::string name;
    std::string start;  // "fresh" or "geared" for Create, "" for Rename
};

// Opens the dialog. `currentName` fills the box for a rename (Create starts empty).
void open(Mode mode, const std::string& currentName = {});
bool isOpen();
// Draws it (after the screens, before the message dialog). True when it needs animation frames.
bool draw(ImVec2 size);
// True once after Create / Save was pressed with a valid name: the dialog is then busy until close() or setError().
bool takeSubmit(Submit& out);
// True once after Cancel (or Esc): the dialog is closed.
bool takeCancel();
// The server refused: shown under the box (its own cleaned words); the dialog stays and is no longer busy.
void setError(const std::string& message);
void close();

// Snapshot mode: the dialog with sample data.
void preview(Mode mode, const std::string& name, const std::string& error, bool busy, int start);

}  // namespace d1l_account

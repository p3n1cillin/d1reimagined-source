// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - the form controls of the console-style screens (switch, choice chip, text field) and the message dialog that
// replaces the Windows message boxes. All of them take their sizes from the design system in ui_draw.h.
#pragma once

#include <string>
#include <vector>

#include "ui_draw.h"

namespace d1ui {

// A switch with a label (and an optional hint under it) in a row `width` wide at `pos`; the whole row is the hit area. True when changed.
bool toggle(const char* id, ImVec2 pos, float width, const char* label, const char* hint, bool& value, bool enabled = true);
// The height of that row (screen px): a long hint wraps, so the row grows by a line each time; without a hint it is one fixed height.
float toggleHeight(const char* hint, float width);
// One choice of a group: a pill, filled when selected. True when pressed.
bool chip(const char* id, ImVec2 pos, ImVec2 size, const char* label, bool selected, bool enabled = true);
// A single-line text field `width` wide and ds::medium high at `pos`, with `hint` shown while it is empty. True when edited.
// `flags` are extra ImGuiInputTextFlags (ImGuiInputTextFlags_Password hides every typed character); `committed` (when given) is set when Enter
// was pressed in the box or the box was left after an edit.
bool textField(const char* id, ImVec2 pos, float width, char* buffer, size_t capacity, bool enabled = true, bool readOnly = false, const char* hint = nullptr,
               ImGuiInputTextFlags flags = 0, bool* committed = nullptr);

// A multi-line text box (word-wrapped) `width` by `height` screen px at `pos`, with `hint` shown while it is empty. True when edited.
bool textArea(const char* id, ImVec2 pos, float width, float height, char* buffer, size_t capacity, bool enabled = true, const char* hint = nullptr);

// --- the message dialog -------------------------------------------------------------------------------------------
struct ModalButton {
    std::string label;
    int id = 1;            // what modalDraw returns when it is pressed
    bool primary = false;  // the filled one; Enter and Esc press the primary one (the last one when none is)
};
enum class ModalKind { Info, Problem };
// Queues a dialog (one at a time; a second replaces the first). `copyable` adds a "Copy details" button.
void modalShow(const std::string& title, const std::string& body, std::vector<ModalButton> buttons, ModalKind kind = ModalKind::Info, bool copyable = false);
bool modalOpen();  // true while a message is up or an overlay dialog (setOverlayOpen) is: the screen behind takes no input
// An overlay dialog that draws itself after the screens (the Guardian name dialog) says so here, so the screens behind are disabled.
void setOverlayOpen(bool open);
// True only while a message dialog (modalShow) is up.
bool messageOpen();
// Draws it over everything; returns the id of the button pressed this frame (and closes it), else 0. Call last in the frame.
int modalDraw(ImVec2 size);

}  // namespace d1ui

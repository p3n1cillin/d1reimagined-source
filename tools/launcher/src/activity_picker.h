// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - the "Missions & strikes" list: story missions, strikes and raids from activities.tsv, grouped by kind, one picked, then Play.
// Drawing and input only: what Play does is decided by destiny_main.cpp from the PickerAct returned here.
#pragma once

#include <vector>

#include "d1l/activities.h"
#include "imgui.h"

namespace d1ui {

struct PickerState {
    int selected = 0;      // the picked activity's index (0: none yet; the first row is taken at once)
    float scroll = 0.0f;   // design px scrolled
    bool reveal = true;    // scroll the selected row into view on the next frame
};

enum class PickerKind { None, Play, Back };
struct PickerAct {
    PickerKind kind = PickerKind::None;
    int index = 0;  // for Play
};

// Draws the list screen inside the full-window ImGui window and reads the keys (up/down, Enter plays, Esc goes back).
PickerAct drawActivityPicker(PickerState& state, const std::vector<d1l::Activity>& list, ImVec2 size);

}  // namespace d1ui

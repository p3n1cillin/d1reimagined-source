// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - the tester terms screen (tools/launcher/terms.txt, parsed by d1l::parseTerms). Drawing and input only: what Accept and
// Don't accept do is decided by destiny_main.cpp.
#pragma once

#include "d1l/terms.h"
#include "imgui.h"

namespace d1ui {

struct TermsView {
    float scroll = 0.0f;  // design-independent: screen pixels, clamped by the screen
};

enum class TermsAct { None, Accept, Decline, Close };

// The terms, in a scrollable panel (mouse wheel, Up/Down, PageUp/PageDown, Home/End) under a header, in the launcher's fonts and colours.
// `gate`: "Accept" and "Don't accept" (Play is never locked by the terms; Accept is greyed out when the terms are not valid(), with a line saying the file is missing);
// else only "Close" (the terms read again from Settings). Draws inside the full-window ImGui window; call between gfxBegin and gfxEnd.
TermsAct drawTerms(const d1l::Terms& terms, TermsView& view, bool gate, ImVec2 size);

}  // namespace d1ui

// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - the Guardian name dialog (see account_ui.h).
#include "account_ui.h"

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstring>

#include "d1l/account.h"
#include "ui_controls.h"
#include "ui_draw.h"

namespace d1l_account {
namespace {

using namespace d1ui;

constexpr size_t kBox = 48;  // longer than the rule allows, so a too long paste is shown (and refused) instead of cut

struct State {
    bool open = false;
    Mode mode = Mode::Create;
    char name[kBox] = "";
    std::string current;  // Rename: the name now (saving the same one changes nothing)
    int start = 0;        // 0 fresh, 1 geared
    std::string error;    // the server's words about the name in the box
    bool busy = false;
    bool focusBox = false;
    bool preview = false;
    int openedFrame = -1;
    bool submit = false;
    bool cancel = false;
    bool boxIdle = false;  // last frame: the name box held the navigation focus without being active (typing would go nowhere)
} s;

bool nameValid() { return d1l::accountNameOk(s.name); }

struct Choice {
    const char* title;
    const char* text;
};
constexpr Choice kChoices[2] = {{"Start fresh", "Level 1: the prologue and real progression."}, {"Jump in", "Level 40 gear, everything open."}};

// One of the two start cards. True when pressed.
bool choiceCard(const char* id, ImDrawList* dl, ImVec2 min, ImVec2 size, const Choice& c, bool selected, bool enabled) {
    ImGui::SetCursorScreenPos(min);
    const bool clicked = ImGui::InvisibleButton(id, size);
    const bool hovered = ImGui::IsItemHovered() && enabled;
    if (hovered) ImGui::SetMouseCursor(ImGuiMouseCursor_Hand);
    const ImVec2 max(min.x + size.x, min.y + size.y);
    const float r = S(ds::rInput);
    dl->AddRectFilled(min, max, selected ? rgba(219, 183, 104, 0.12f) : rgba(255, 255, 255, hovered ? 0.09f : 0.05f), r);
    dl->AddRect(min, max, selected ? fade(colour::gold, 0.9f) : (hovered ? colour::borderStrong : colour::border), r, 0, S(selected ? 1.6f : 1.0f));
    // The round mark of a choice: filled when selected.
    const ImVec2 dot(min.x + S(20), min.y + S(24));
    dl->AddCircle(dot, S(8), selected ? colour::gold : colour::muted, 0, S(1.6f));
    if (selected) dl->AddCircleFilled(dot, S(4), colour::gold);
    drawTextMid(dl, fonts.inter600, ds::subhead, min.x + S(40), min.y + S(24), colour::text, c.title);
    drawParagraph(dl, fonts.inter400, ds::caption, ImVec2(min.x + S(40), min.y + S(46)), colour::secondary, c.text, size.x - S(56), Align::Left, 1.4f);
    if (enabled && keyboardFocused()) drawFocusRing(dl, min, max, r);
    return clicked && enabled;
}

}  // namespace

void open(Mode mode, const std::string& currentName) {
    s = State{};
    s.open = true;
    s.mode = mode;
    s.current = mode == Mode::Rename ? currentName : std::string();
    std::snprintf(s.name, sizeof s.name, "%s", s.current.c_str());
    s.focusBox = true;
    s.openedFrame = ImGui::GetFrameCount();
    setOverlayOpen(true);
}

bool isOpen() { return s.open; }

void close() {
    s.open = false;
    s.busy = false;
    std::memset(s.name, 0, sizeof s.name);
    setOverlayOpen(false);
}

bool takeSubmit(Submit& out) {
    if (!s.submit) return false;
    s.submit = false;
    out.mode = s.mode;
    out.name = s.name;
    out.start = s.mode == Mode::Create ? (s.start == 0 ? d1l::kStartFresh : d1l::kStartGeared) : "";
    return true;
}

bool takeCancel() {
    const bool asked = s.cancel;
    s.cancel = false;
    return asked;
}

void setError(const std::string& message) {
    s.error = message;
    s.busy = false;
    s.focusBox = true;
}

void preview(Mode mode, const std::string& name, const std::string& error, bool busy, int start) {
    s = State{};
    s.open = true;
    s.preview = true;
    s.mode = mode;
    s.current = mode == Mode::Rename ? name : std::string();
    std::snprintf(s.name, sizeof s.name, "%s", name.c_str());
    s.error = error;
    s.busy = busy;
    s.start = start;
    setOverlayOpen(true);
}

bool draw(ImVec2 size) {
    if (!s.open) return false;
    ImDrawList* dl = ImGui::GetWindowDrawList();
    dl->AddRectFilled(ImVec2(0, 0), size, colour::scrim);
    const bool create = s.mode == Mode::Create;
    const bool live = !messageOpen();  // a message over this dialog takes the input first

    const float pad = S(32);
    const float cardW = std::min(S(640), size.x - S(48));
    const float innerW = cardW - 2 * pad;
    const float headH = S(40), fieldH = S(ds::medium), btnH = S(ds::medium);
    const float cardsH = S(96), gap = S(12);
    float cardH = pad + headH + S(8) + S(24) + S(14) + S(20) + fieldH + S(10) + S(36) + S(20) + btnH + pad;
    if (create) cardH += S(14) + cardsH + gap + S(22);
    const ImVec2 min(std::floor((size.x - cardW) * 0.5f), std::floor((size.y - cardH) * 0.5f)), max(min.x + cardW, min.y + cardH);

    drawShadow(dl, min, max, S(ds::rPanel), 0.5f);
    dl->AddRectFilled(min, max, IM_COL32(0x12, 0x1a, 0x30, 255), S(ds::rPanel));
    dl->AddRect(min, max, colour::borderStrong, S(ds::rPanel), 0, S(1));

    float y = min.y + pad;
    const float x = min.x + pad;
    drawTextMid(dl, fonts.sg700, ds::heading, x, y + headH * 0.5f, colour::text, create ? "Create your Guardian" : "Change your Guardian name");
    y += headH + S(8);
    drawTextMid(dl, fonts.inter400, ds::bodySm, x, y + S(12), colour::secondary,
                create ? "This is the name other players see, like your PSN name." : "Choose a new name for your Guardian.");
    y += S(24) + S(14);

    // The name box, the rule under it.
    drawTextMid(dl, fonts.inter600, ds::caption, x, y + S(10), colour::muted, "GUARDIAN NAME");
    y += S(20);
    // The box takes the keyboard when the dialog opens and after an error, and whenever nothing else holds it (a click on the card or on the
    // dimmed screen leaves no item active): typing, paste and backspace always reach the name. Tab to a button keeps the nav focus there, so
    // that is left alone. (The preview, a snapshot, never takes it.)
    if (live && !s.busy && !s.preview && (s.focusBox || (!ImGui::IsAnyItemActive() && (s.boxIdle || !ImGui::IsAnyItemFocused()) && !ImGui::IsMouseDown(0)))) {
        ImGui::SetKeyboardFocusHere();
        s.focusBox = false;
    }
    bool committed = false;
    if (textField("##guardianname", ImVec2(x, y), innerW, s.name, sizeof s.name, live && !s.busy, false, "Guardian name", 0, &committed)) s.error.clear();
    // Only Enter in the box saves. textField's `committed` also fires when the box is left after an edit, which a click outside the card
    // or on Cancel did: it saved what was typed. Leaving the dialog any other way discards the name.
    const bool enterInBox = ImGui::IsItemActive() && (ImGui::IsKeyPressed(ImGuiKey_Enter, false) || ImGui::IsKeyPressed(ImGuiKey_KeypadEnter, false));
    s.boxIdle = ImGui::IsItemFocused() && !ImGui::IsItemActive();
    (void)committed;
    y += fieldH + S(10);
    const bool valid = nameValid();
    const bool typed = s.name[0] != '\0';
    const std::string note = !s.error.empty() ? s.error : d1l::kNameHint;
    const ImU32 noteColour = !s.error.empty() || (typed && !valid) ? colour::warnText : colour::muted;
    drawParagraph(dl, fonts.inter400, ds::caption, ImVec2(x, y), noteColour, note.c_str(), innerW, Align::Left, 1.35f);
    y += S(36);

    if (create) {
        y += S(14);
        const float cw = (innerW - gap) * 0.5f;
        for (int i = 0; i < 2; ++i) {
            if (choiceCard(i == 0 ? "##startfresh" : "##startgeared", dl, ImVec2(x + static_cast<float>(i) * (cw + gap), y), ImVec2(cw, cardsH), kChoices[i],
                           s.start == i, live && !s.busy)) {
                s.start = i;
            }
        }
        y += cardsH + gap;
        drawTextMid(dl, fonts.inter400, ds::caption, x, y + S(10), colour::muted, "You'll create your Guardian (class, race, look) in the game.");
    }

    // Buttons, right-aligned on the bottom line; a spinner on the left while the servers are asked.
    const float by = max.y - pad - btnH;
    const char* okLabel = create ? "Create" : "Save name";
    const bool changed = create || std::strcmp(s.name, s.current.c_str()) != 0;
    const bool canSend = valid && changed && !s.busy;
    const float okW = std::max(S(120), buttonWidth(okLabel, btnH)), cancelW = std::max(S(110), buttonWidth("Cancel", btnH));
    bool send = false, cancel = false;
    if (button("##guardianok", ImVec2(max.x - pad - okW, by), ImVec2(okW, btnH), okLabel, ButtonKind::Primary, canSend && live).pressed) send = true;
    if (button("##guardiancancel", ImVec2(max.x - pad - okW - S(12) - cancelW, by), ImVec2(cancelW, btnH), "Cancel", ButtonKind::Outline, !s.busy && live).pressed) cancel = true;
    if (s.busy) {
        drawSpinner(dl, ImVec2(x + S(12), by + btnH * 0.5f), S(10), colour::gold, S(2));
        drawTextMid(dl, fonts.inter400, ds::bodySm, x + S(34), by + btnH * 0.5f, colour::secondary, "Asking the servers\xE2\x80\xA6");
    }

    if (live && ImGui::GetFrameCount() > s.openedFrame && !s.busy) {
        if (enterInBox && canSend) send = true;  // Enter in the box
        if (ImGui::IsKeyPressed(ImGuiKey_Escape, false)) cancel = true;
    }
    if (send && canSend && !s.preview) {
        s.busy = true;
        s.submit = true;
        s.error.clear();
    } else if (cancel && !s.preview) {
        s.cancel = true;
        close();
    }
    return s.busy;
}

}  // namespace d1l_account

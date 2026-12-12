// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - the "Missions & strikes" list (see activity_picker.h).
#include "activity_picker.h"

#include <algorithm>
#include <string>

#include "ui_controls.h"
#include "ui_draw.h"

namespace d1ui {
namespace {

constexpr float kRowH = 44, kHeadH = 40, kGap = 4;

struct Row {
    const d1l::Activity* activity;  // null for a heading
    const char* heading;
    float top, height;              // design px from the top of the list
};

std::vector<Row> layout(const std::vector<d1l::Activity>& list, float& total) {
    std::vector<Row> rows;
    float y = 0;
    for (const char* kind : {"story", "strike", "raid"}) {
        const std::vector<const d1l::Activity*> of = d1l::activitiesOfKind(list, kind);
        if (of.empty()) continue;
        rows.push_back({nullptr, d1l::kindHeading(kind), y, kHeadH});
        y += kHeadH;
        for (const d1l::Activity* a : of) {
            rows.push_back({a, nullptr, y, kRowH});
            y += kRowH + kGap;
        }
    }
    total = y;
    return rows;
}

}  // namespace

PickerAct drawActivityPicker(PickerState& st, const std::vector<d1l::Activity>& list, ImVec2 size) {
    PickerAct act;
    ImDrawList* dl = ImGui::GetWindowDrawList();
    ImGuiIO& io = ImGui::GetIO();
    float total = 0;
    const std::vector<Row> rows = layout(list, total);
    if (!d1l::findActivity(list, st.selected) && !list.empty()) st.selected = rows.size() > 1 ? rows[1].activity->index : list[0].index;

    const float side = S(ds::margin);
    const float listTop = S(120), listBottom = size.y - S(150), listW = std::min(S(760), size.x - 2 * side);
    const float viewH = listBottom - listTop;

    // --- keys: up/down choose, Enter plays, Esc goes back
    bool enter = false, back = false;
    if (!io.WantTextInput && !modalOpen()) {
        std::vector<const d1l::Activity*> order;
        for (const Row& r : rows) if (r.activity) order.push_back(r.activity);
        auto at = std::find_if(order.begin(), order.end(), [&](const d1l::Activity* a) { return a->index == st.selected; });
        if (at != order.end()) {
            if (ImGui::IsKeyPressed(ImGuiKey_DownArrow) && at + 1 != order.end()) { st.selected = (*(at + 1))->index; st.reveal = true; }
            if (ImGui::IsKeyPressed(ImGuiKey_UpArrow) && at != order.begin()) { st.selected = (*(at - 1))->index; st.reveal = true; }
        }
        enter = ImGui::IsKeyPressed(ImGuiKey_Enter, false) || ImGui::IsKeyPressed(ImGuiKey_KeypadEnter, false);
        back = ImGui::IsKeyPressed(ImGuiKey_Escape, false);
    }

    // --- scroll: the wheel, and the selected row kept in view after a key
    const float maxScroll = std::max(0.0f, total - viewH / S(1));
    const ImVec2 mouse = io.MousePos;
    if (mouse.x >= side && mouse.x <= side + listW && mouse.y >= listTop && mouse.y <= listBottom && io.MouseWheel != 0.0f) st.scroll -= io.MouseWheel * 60.0f;
    if (st.reveal) {
        for (const Row& r : rows) {
            if (!r.activity || r.activity->index != st.selected) continue;
            if (r.top < st.scroll + kHeadH) st.scroll = std::max(0.0f, r.top - kHeadH);
            if (r.top + r.height > st.scroll + viewH / S(1)) st.scroll = r.top + r.height - viewH / S(1);
        }
        st.reveal = false;
    }
    st.scroll = std::clamp(st.scroll, 0.0f, maxScroll);

    // --- title
    drawSpaced(dl, fonts.inter600, 12, ImVec2(side, S(36)), colour::gold, "ON OUR SERVERS", 2.4f);
    drawText(dl, fonts.sg700, ds::title, ImVec2(side, S(58)), colour::text, "Missions & strikes");

    // --- the list, clipped to its box
    dl->PushClipRect(ImVec2(side - S(4), listTop), ImVec2(side + listW + S(4), listBottom), true);
    for (std::size_t i = 0; i < rows.size(); ++i) {
        const Row& r = rows[i];
        const float y = listTop + (r.top - st.scroll) * S(1);
        const float h = r.height * S(1);
        if (y + h < listTop || y > listBottom) continue;
        if (!r.activity) {
            drawSpaced(dl, fonts.inter600, 12, ImVec2(side + S(4), y + S(14)), colour::gold, r.heading, 2.4f);
            continue;
        }
        const bool selected = r.activity->index == st.selected;
        const ImVec2 mn(side, y), mx(side + listW, y + h);
        ImGui::SetCursorScreenPos(mn);
        const std::string id = "##act" + std::to_string(r.activity->index);
        const bool visible = y >= listTop - h && y <= listBottom;
        const bool clicked = visible && ImGui::InvisibleButton(id.c_str(), ImVec2(listW, h));
        const bool hover = visible && ImGui::IsItemHovered() && mouse.y >= listTop && mouse.y <= listBottom;
        if (hover) ImGui::SetMouseCursor(ImGuiMouseCursor_Hand);
        if (clicked && mouse.y >= listTop && mouse.y <= listBottom) {
            st.selected = r.activity->index;
            if (ImGui::IsMouseDoubleClicked(0)) enter = true;
        }
        dl->AddRectFilled(mn, mx, selected ? colour::surfaceHover : hover ? rgba(255, 255, 255, 0.07f) : colour::surface, S(ds::rInput));
        dl->AddRect(mn, mx, selected ? colour::cream : colour::border, S(ds::rInput), 0, S(selected ? 2.0f : 1.0f));
        drawTextMid(dl, fonts.inter500, ds::body, mn.x + S(18), mn.y + h * 0.5f, selected ? colour::text : colour::secondary, r.activity->name.c_str());
        if (const char* marker = d1l::labMarker(*r.activity); *marker) {   // an untested row says so, in the warning colour, right after its name
            const float nameW = textWidth(fonts.inter500, ds::body, r.activity->name.c_str());
            drawTextMid(dl, fonts.inter400, ds::caption, mn.x + S(18) + nameW + S(10), mn.y + h * 0.5f, colour::warnText, marker);
        }
        drawTextMidRight(dl, fonts.inter400, ds::caption, mx.x - S(18), mn.y + h * 0.5f, colour::muted2, r.activity->identifier.c_str());
    }
    dl->PopClipRect();

    // --- the note, then Back and Play
    const float noteW = std::min(S(760), size.x - 2 * side);
    drawParagraph(dl, fonts.inter400, ds::bodySm, ImVec2(side, listBottom + S(14)), colour::warnText, d1l::kActivityNote, noteW, Align::Left, 1.45f);
    const float bh = S(ds::large), by = size.y - S(24) - bh;
    const float pw = std::max(S(156), buttonWidth("Play", bh, Icon::Play));
    const bool canPlay = d1l::canPlayActivity(list, st.selected);  // the button, Enter and a double-click are gated alike
    const bool play = button("Play", ImVec2(side, by), ImVec2(pw, bh), "Play", ButtonKind::Primary, canPlay, Icon::Play).pressed;
    const float bw = S(140);
    if (button("Back", ImVec2(side + pw + S(12), by), ImVec2(bw, bh), "Back", ButtonKind::Outline, true).pressed) back = true;

    if ((play || enter) && canPlay) {
        act.kind = PickerKind::Play;
        act.index = st.selected;
    } else if (back) {
        act.kind = PickerKind::Back;
    }
    return act;
}

}  // namespace d1ui

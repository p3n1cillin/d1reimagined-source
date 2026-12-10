// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - the form controls and the message dialog (see ui_controls.h).
#include "ui_controls.h"

#include <algorithm>
#include <cmath>

namespace d1ui {

namespace {
constexpr float kToggleW = 46.0f;  // the switch
// The hint's lines: wrapped to the room between the row's left edge and the switch.
std::vector<std::string> hintLines(const char* hint, float width) {
    if (!hint) return {};
    return wrapText(fonts.inter400, ds::caption, hint, std::max(S(120), width - S(kToggleW) - S(24)));
}
}  // namespace

float toggleHeight(const char* hint, float width) {
    if (!hint) return S(44.0f);
    const size_t lines = std::max<size_t>(1, hintLines(hint, width).size());
    return S(56.0f) + S(18.0f) * static_cast<float>(lines - 1);
}

bool toggle(const char* id, ImVec2 pos, float width, const char* label, const char* hint, bool& value, bool enabled) {
    const float h = toggleHeight(hint, width);
    ImGui::SetCursorScreenPos(pos);
    const bool clicked = ImGui::InvisibleButton(id, ImVec2(width, h));
    const bool hovered = ImGui::IsItemHovered() && enabled;
    bool changed = false;
    if (clicked && enabled) {
        value = !value;
        changed = true;
    }
    if (hovered) ImGui::SetMouseCursor(ImGuiMouseCursor_Hand);
    ImDrawList* dl = ImGui::GetWindowDrawList();
    const float dim = enabled ? 1.0f : 0.45f;
    const float cy = hint ? pos.y + S(28) : pos.y + h * 0.5f;  // the switch and the label line; a long hint wraps below them
    if (hint) {
        drawTextMid(dl, fonts.inter500, ds::body, pos.x, cy - S(10), fade(colour::text, dim), label);
        const std::vector<std::string> lines = hintLines(hint, width);
        for (size_t i = 0; i < lines.size(); ++i) {
            drawTextMid(dl, fonts.inter400, ds::caption, pos.x, cy + S(12) + S(18.0f) * static_cast<float>(i), fade(colour::muted, dim), lines[i].c_str());
        }
    } else {
        drawTextMid(dl, fonts.inter500, ds::body, pos.x, cy, fade(colour::text, dim), label);
    }
    const float tw = S(kToggleW), th = S(26);
    const ImVec2 tmin(pos.x + width - tw, cy - th * 0.5f), tmax(pos.x + width, cy + th * 0.5f);
    dl->AddRectFilled(tmin, tmax, value ? fade(colour::gold, 0.92f * dim) : rgba(255, 255, 255, (hovered ? 0.20f : 0.13f) * dim), th * 0.5f);
    if (!value) dl->AddRect(tmin, tmax, rgba(255, 255, 255, 0.22f * dim), th * 0.5f, 0, S(1));
    const float kr = th * 0.5f - S(4);
    const float kx = value ? tmax.x - th * 0.5f : tmin.x + th * 0.5f;
    dl->AddCircleFilled(ImVec2(kx, cy), kr, value ? fade(colour::ink, dim) : fade(colour::secondary, dim));
    if (enabled && keyboardFocused()) drawFocusRing(dl, ImVec2(pos.x, pos.y + S(2)), ImVec2(pos.x + width, pos.y + h - S(2)), S(14));
    return changed;
}

bool chip(const char* id, ImVec2 pos, ImVec2 size, const char* label, bool selected, bool enabled) {
    ImGui::SetCursorScreenPos(pos);
    const bool clicked = ImGui::InvisibleButton(id, size);
    const bool hovered = ImGui::IsItemHovered() && enabled;
    if (hovered) ImGui::SetMouseCursor(ImGuiMouseCursor_Hand);
    ImDrawList* dl = ImGui::GetWindowDrawList();
    const ImVec2 max(pos.x + size.x, pos.y + size.y);
    const float r = size.y * 0.5f, dim = enabled ? 1.0f : 0.45f;
    if (selected) {
        dl->AddRectFilled(pos, max, fade(colour::cream, dim), r);
    } else {
        dl->AddRectFilled(pos, max, rgba(255, 255, 255, (hovered ? 0.12f : 0.05f) * dim), r);
        dl->AddRect(pos, max, rgba(255, 255, 255, (hovered ? 0.34f : 0.18f) * dim), r, 0, S(1.2f));
    }
    const std::string text = clipText(fonts.inter600, ds::bodySm, label, size.x - S(16));
    drawTextIn(dl, fonts.inter600, ds::bodySm, pos, max, fade(selected ? colour::ink : colour::text, dim), text.c_str());
    if (enabled && keyboardFocused()) drawFocusRing(dl, pos, max, r);
    return clicked && enabled;
}

bool textField(const char* id, ImVec2 pos, float width, char* buffer, size_t capacity, bool enabled, bool readOnly, const char* hint,
               ImGuiInputTextFlags flags, bool* committed) {
    const float h = S(ds::medium);
    ImGui::SetCursorScreenPos(pos);
    ImGui::PushFont(fonts.inter400, S(ds::body));
    ImGuiStyle& st = ImGui::GetStyle();
    st.FramePadding = ImVec2(S(16), (h - S(ds::body) * 1.21f) * 0.5f);
    st.FrameRounding = S(ds::rInput);
    st.FrameBorderSize = S(1);
    ImGui::PushStyleColor(ImGuiCol_FrameBg, rgba(255, 255, 255, 0.07f));
    ImGui::PushStyleColor(ImGuiCol_Border, rgba(255, 255, 255, 0.18f));
    ImGui::PushStyleColor(ImGuiCol_Text, readOnly ? colour::secondary : colour::text);
    ImGui::PushStyleColor(ImGuiCol_TextSelectedBg, rgba(219, 183, 104, 0.35f));
    ImGui::SetNextItemWidth(width);
    ImGui::BeginDisabled(!enabled);
    const bool edited = ImGui::InputText(id, buffer, capacity, flags | (readOnly ? ImGuiInputTextFlags_ReadOnly : ImGuiInputTextFlags_None));
    const bool active = ImGui::IsItemActive();
    // Enter pressed in the box, or the box left after it was edited (a pasted text is taken when the tester moves on).
    if (committed) *committed = !readOnly && (ImGui::IsItemDeactivatedAfterEdit() || (active && ImGui::IsKeyPressed(ImGuiKey_Enter, false)));
    ImGui::EndDisabled();
    const ImVec2 min = ImGui::GetItemRectMin(), max = ImGui::GetItemRectMax();
    ImGui::PopStyleColor(4);
    ImGui::PopFont();
    ImDrawList* dl = ImGui::GetWindowDrawList();
    if (hint && buffer[0] == '\0' && !active) drawTextMid(dl, fonts.inter400, ds::body, min.x + S(16), (min.y + max.y) * 0.5f, colour::muted2, hint);
    if (active) dl->AddRect(min, max, fade(colour::gold, 0.85f), S(ds::rInput), 0, S(1.5f));
    return edited;
}

bool textArea(const char* id, ImVec2 pos, float width, float height, char* buffer, size_t capacity, bool enabled, const char* hint) {
    ImGui::SetCursorScreenPos(pos);
    ImGui::PushFont(fonts.inter400, S(ds::body));
    ImGuiStyle& st = ImGui::GetStyle();
    st.FramePadding = ImVec2(S(16), S(12));
    st.FrameRounding = S(ds::rInput);
    st.FrameBorderSize = S(1);
    ImGui::PushStyleColor(ImGuiCol_FrameBg, rgba(255, 255, 255, 0.07f));
    ImGui::PushStyleColor(ImGuiCol_Border, rgba(255, 255, 255, 0.18f));
    ImGui::PushStyleColor(ImGuiCol_Text, colour::text);
    ImGui::PushStyleColor(ImGuiCol_TextSelectedBg, rgba(219, 183, 104, 0.35f));
    ImGui::BeginDisabled(!enabled);
    const bool edited = ImGui::InputTextMultiline(id, buffer, capacity, ImVec2(width, height), ImGuiInputTextFlags_WordWrap);
    const bool active = ImGui::IsItemActive();
    ImGui::EndDisabled();
    const ImVec2 min = ImGui::GetItemRectMin(), max = ImGui::GetItemRectMax();
    ImGui::PopStyleColor(4);
    ImGui::PopFont();
    ImDrawList* dl = ImGui::GetWindowDrawList();
    if (hint && buffer[0] == '\0' && !active) drawText(dl, fonts.inter400, ds::body, ImVec2(min.x + S(16), min.y + S(12)), colour::muted2, hint, width - S(32));
    if (active) dl->AddRect(min, max, fade(colour::gold, 0.85f), S(ds::rInput), 0, S(1.5f));
    return edited;
}

// --- the message dialog -------------------------------------------------------------------------------------------

namespace {
struct Modal {
    bool open = false;
    std::string title, body;
    std::vector<ModalButton> buttons;
    ModalKind kind = ModalKind::Info;
    bool copyable = false;
    float scroll = 0.0f;
    bool copied = false;
    int openedFrame = -1;  // Enter/Esc that opened or confirmed something on this frame must not also dismiss the dialog
} m;
}  // namespace

void modalShow(const std::string& title, const std::string& body, std::vector<ModalButton> buttons, ModalKind kind, bool copyable) {
    m = Modal{};
    m.open = true;
    m.title = title;
    m.body = body;
    m.buttons = std::move(buttons);
    if (m.buttons.empty()) m.buttons.push_back({"OK", 1, true});
    m.kind = kind;
    m.copyable = copyable;
    m.openedFrame = ImGui::GetFrameCount();
}

namespace {
bool g_overlayOpen = false;
}
void setOverlayOpen(bool open) { g_overlayOpen = open; }
bool messageOpen() { return m.open; }
bool modalOpen() { return m.open || g_overlayOpen; }

int modalDraw(ImVec2 size) {
    if (!m.open) return 0;
    ImDrawList* dl = ImGui::GetWindowDrawList();
    dl->AddRectFilled(ImVec2(0, 0), size, colour::scrim);

    const float pad = S(32);
    const float cardW = std::min(S(580), size.x - S(48));
    const float innerW = cardW - 2 * pad;
    const float bodyPx = ds::bodySm + 1.0f;
    const float step = S(bodyPx) * 1.5f;
    const std::vector<std::string> lines = wrapText(fonts.inter400, bodyPx, m.body.c_str(), innerW);
    const float headH = S(40), btnH = S(ds::medium);
    const float chrome = pad + headH + S(16) + S(28) + btnH + pad;
    const float maxBody = std::max(step * 3, size.y * 0.86f - chrome);
    const float fullBody = static_cast<float>(lines.size()) * step;
    const float bodyH = std::min(fullBody, maxBody);
    const float cardH = chrome + bodyH;
    const ImVec2 min(std::floor((size.x - cardW) * 0.5f), std::floor((size.y - cardH) * 0.5f)), max(min.x + cardW, min.y + cardH);

    drawShadow(dl, min, max, S(ds::rPanel), 0.5f);
    dl->AddRectFilled(min, max, IM_COL32(0x12, 0x1a, 0x30, 255), S(ds::rPanel));
    dl->AddRect(min, max, colour::borderStrong, S(ds::rPanel), 0, S(1));

    // Header: the mark and the title on one centre line.
    const float hy = min.y + pad + headH * 0.5f;
    if (m.kind == ModalKind::Problem) {
        drawBadge(dl, ImVec2(min.x + pad + S(18), hy), S(18), Badge::Warn);
    } else {  // an information dialog: a plain mark, not a tick
        dl->AddCircleFilled(ImVec2(min.x + pad + S(18), hy), S(18), rgba(219, 183, 104, 0.16f));
        dl->AddCircle(ImVec2(min.x + pad + S(18), hy), S(18), rgba(219, 183, 104, 0.5f), 0, S(1));
        drawTextCentre(dl, fonts.sg700, 18, ImVec2(min.x + pad + S(18), hy), colour::gold, "i");
    }
    const std::string title = clipText(fonts.sg700, ds::heading, m.title.c_str(), innerW - S(56));
    drawTextMid(dl, fonts.sg700, ds::heading, min.x + pad + S(56), hy, colour::text, title.c_str());

    // Body, scrolled with the wheel when it is longer than the card allows.
    const float by = min.y + pad + headH + S(16);
    const float maxScroll = std::max(0.0f, fullBody - bodyH);
    ImGuiIO& io = ImGui::GetIO();
    if (io.MousePos.x >= min.x && io.MousePos.x <= max.x && io.MousePos.y >= by && io.MousePos.y <= by + bodyH) m.scroll -= io.MouseWheel * S(48);
    m.scroll = std::clamp(m.scroll, 0.0f, maxScroll);
    dl->PushClipRect(ImVec2(min.x + pad, by), ImVec2(max.x - pad, by + bodyH), true);
    float y = by - m.scroll;
    const float natural = fonts.inter400->CalcTextSizeA(S(bodyPx), 100000.0f, 0.0f, "Ag").y;
    for (const std::string& line : lines) {
        if (!line.empty() && y + step >= by && y <= by + bodyH) {
            dl->AddText(fonts.inter400, S(bodyPx), ImVec2(min.x + pad, std::floor(y + (step - natural) * 0.5f + 0.5f)), colour::secondary, line.c_str());
        }
        y += step;
    }
    dl->PopClipRect();
    if (maxScroll > 0) {
        const float th = std::max(S(24), bodyH * bodyH / fullBody);
        const float ty = by + (bodyH - th) * (m.scroll / maxScroll);
        dl->AddRectFilled(ImVec2(max.x - pad + S(10), ty), ImVec2(max.x - pad + S(14), ty + th), rgba(255, 255, 255, 0.28f), S(2));
    }

    // Buttons, right-aligned on one line; "Copy details" on the left.
    const float by2 = max.y - pad - btnH;
    int pressed = 0;
    float x = max.x - pad;
    int primaryId = m.buttons.back().id;
    for (const ModalButton& b : m.buttons) {
        if (b.primary) primaryId = b.id;
    }
    for (size_t i = m.buttons.size(); i-- > 0;) {
        const ModalButton& b = m.buttons[i];
        const float bw = std::max(S(110), buttonWidth(b.label.c_str(), btnH));
        x -= bw;
        if (button(("##modal" + std::to_string(b.id) + b.label).c_str(), ImVec2(x, by2), ImVec2(bw, btnH), b.label.c_str(),
                   b.primary ? ButtonKind::Primary : ButtonKind::Outline).pressed) {
            pressed = b.id;
        }
        x -= S(12);
    }
    if (m.copyable) {
        const char* label = m.copied ? "Copied" : "Copy details";
        const float bw = std::max(S(130), buttonWidth("Copy details", btnH));
        if (button("##modalcopy", ImVec2(min.x + pad, by2), ImVec2(bw, btnH), label, ButtonKind::Outline, true, m.copied ? Icon::Check : Icon::None).pressed) {
            const std::string text = m.title + "\n\n" + m.body;
            ImGui::SetClipboardText(text.c_str());
            m.copied = true;
        }
    }
    if (ImGui::GetFrameCount() > m.openedFrame &&
        (ImGui::IsKeyPressed(ImGuiKey_Enter, false) || ImGui::IsKeyPressed(ImGuiKey_KeypadEnter, false) || ImGui::IsKeyPressed(ImGuiKey_Escape, false))) {
        pressed = primaryId;
    }
    if (pressed) m.open = false;
    return pressed;
}

}  // namespace d1ui

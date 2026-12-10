// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - the tester terms screen (see terms_ui.h).
#include "terms_ui.h"

#include <algorithm>
#include <string>

#include "ui_controls.h"
#include "ui_draw.h"

namespace d1ui {

namespace {

constexpr float kBulletIndent = 22.0f, kHeadingH = 34.0f, kLineGap = 8.0f, kSectionGap = 14.0f, kMaxTextW = 900.0f;

// One walk over the terms, drawing when `dl` is given: the same code measures and draws, so the scroll limit is always the drawn height.
// Returns the height of the content (screen px).
float walk(ImDrawList* dl, const d1l::Terms& t, float x, float y0, float width) {
    float y = y0;
    for (const d1l::TermsSection& s : t.sections) {
        if (!s.heading.empty()) {
            if (dl) drawText(dl, fonts.sg600, ds::heading - 3, ImVec2(x, y + S(2)), colour::text, s.heading.c_str());
            y += S(kHeadingH);
        }
        for (const d1l::TermsLine& l : s.lines) {
            const float indent = l.bullet ? S(kBulletIndent) : 0.0f;
            const float h = paragraphHeight(fonts.inter400, ds::body - 1, l.text.c_str(), width - indent, 1.5f);
            if (dl) {
                if (l.bullet) dl->AddCircleFilled(ImVec2(x + S(8), y + S(10)), S(2.4f), colour::gold);
                drawParagraph(dl, fonts.inter400, ds::body - 1, ImVec2(x + indent, y), colour::secondary, l.text.c_str(), width - indent, Align::Left, 1.5f);
            }
            y += h + S(kLineGap);
        }
        y += S(kSectionGap);
    }
    return y - y0;
}

}  // namespace

TermsAct drawTerms(const d1l::Terms& terms, TermsView& view, bool gate, ImVec2 size) {
    TermsAct act = TermsAct::None;
    ImDrawList* dl = ImGui::GetWindowDrawList();
    ImGuiIO& io = ImGui::GetIO();
    const float x0 = S(ds::margin), top = S(34), right = size.x - x0;
    float y = top;

    // Header: the mark and the kicker, the title, one line of what this is.
    drawMark(dl, ImVec2(x0, top), S(30));
    drawSpaced(dl, fonts.inter600, 12, ImVec2(x0 + S(30 + 14), top + S(15) - capMid(fonts.inter600, 12)), colour::gold, "TESTER TERMS", 2.4f);
    y += S(30 + 22);
    y += drawText(dl, fonts.sg700, ds::title, ImVec2(x0, y), colour::text, gate ? "Before you play" : "Tester terms") + S(2);
    std::string sub = gate ? "Read these terms. Accepting turns on play traces and automatic reports; you can play either way." : "The terms you accepted.";
    if (!terms.version.empty()) sub += "  Version " + terms.version + ".";
    drawTextMid(dl, fonts.inter400, ds::body - 1, x0, y + S(12), colour::muted, sub.c_str());
    y += S(36);

    // The panel with the text, scrolled.
    const float barH = S(ds::large), barY = size.y - top - barH;
    const ImVec2 pmin(x0, y), pmax(right, barY - S(18));
    drawPanel(dl, pmin, pmax, S(ds::rPanel));
    const float pad = S(28);
    const ImVec2 vmin(pmin.x, pmin.y + S(6)), vmax(pmax.x, pmax.y - S(6));
    const float view_h = vmax.y - vmin.y;
    const float textW = std::min(S(kMaxTextW), pmax.x - pmin.x - 2 * pad - S(16));
    float content = 0.0f;
    if (terms.valid()) {
        content = walk(nullptr, terms, 0, 0, textW) + S(16);
    } else {
        content = paragraphHeight(fonts.inter400, ds::body, "x", textW, 1.5f) * 3;
    }
    const float maxScroll = std::max(0.0f, content - view_h);
    if (!modalOpen()) {
        if (io.MousePos.x >= pmin.x && io.MousePos.x <= pmax.x && io.MousePos.y >= pmin.y && io.MousePos.y <= pmax.y) view.scroll -= io.MouseWheel * S(60);
        if (ImGui::IsKeyPressed(ImGuiKey_DownArrow)) view.scroll += S(48);
        if (ImGui::IsKeyPressed(ImGuiKey_UpArrow)) view.scroll -= S(48);
        if (ImGui::IsKeyPressed(ImGuiKey_PageDown)) view.scroll += view_h * 0.9f;
        if (ImGui::IsKeyPressed(ImGuiKey_PageUp)) view.scroll -= view_h * 0.9f;
        if (ImGui::IsKeyPressed(ImGuiKey_Home)) view.scroll = 0.0f;
        if (ImGui::IsKeyPressed(ImGuiKey_End)) view.scroll = maxScroll;
    }
    view.scroll = std::clamp(view.scroll, 0.0f, maxScroll);
    dl->PushClipRect(vmin, vmax, true);
    if (terms.valid()) {
        walk(dl, terms, pmin.x + pad, vmin.y + S(12) - view.scroll, textW);
    } else {
        drawParagraph(dl, fonts.inter400, ds::body, ImVec2(pmin.x + pad, vmin.y + S(20)), colour::warnText,
                      "The tester terms file (tools\\launcher\\terms.txt) is missing or unreadable in this release, so the terms cannot be shown or accepted. "
                      "Download the tester release again.",
                      textW, Align::Left, 1.5f);
    }
    dl->PopClipRect();
    if (maxScroll > 0) {  // a thin scroll thumb
        const float th = std::max(S(24), view_h * view_h / content);
        const float ty = vmin.y + (view_h - th) * (view.scroll / maxScroll);
        dl->AddRectFilled(ImVec2(pmax.x - S(14), ty), ImVec2(pmax.x - S(10), ty + th), rgba(255, 255, 255, 0.22f), S(2));
    }

    // The buttons.
    const float bh = S(ds::large), gap = S(12);
    if (gate) {
        const char* acceptLabel = "Accept";
        const char* declineLabel = "Don't accept";
        const float aw = std::max(S(200), buttonWidth(acceptLabel, bh)), dw = std::max(S(180), buttonWidth(declineLabel, bh));
        if (button("##terms-accept", ImVec2(x0, barY), ImVec2(aw, bh), acceptLabel, ButtonKind::Primary, terms.valid(), Icon::None).pressed) act = TermsAct::Accept;
        if (button("##terms-decline", ImVec2(x0 + aw + gap, barY), ImVec2(dw, bh), declineLabel, ButtonKind::Outline, true).pressed) act = TermsAct::Decline;
        const char* hint = maxScroll > 0 && view.scroll < maxScroll ? "Scroll to read it all." : "";
        if (*hint) drawTextMidRight(dl, fonts.inter400, ds::caption, right, barY + bh * 0.5f, colour::muted, hint);
    } else {
        if (button("##terms-close", ImVec2(x0, barY), ImVec2(S(160), bh), "Close", ButtonKind::Outline, true).pressed) act = TermsAct::Close;
    }
    return act;
}

}  // namespace d1ui

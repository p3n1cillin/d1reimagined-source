// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - the console-style home screen and the start-progress screen (see home_ui.h).
#include "home_ui.h"

#include <windows.h>

#include <algorithm>
#include <cctype>
#include <cmath>
#include <cstdio>
#include <string>
#include <vector>

#include "d1l/first_playthrough.h"
#include "d1l/terms.h"
#include "d1l/what_works.h"
#include "items_launch.h"  // ITEMS-BUTTON
#include "ui_controls.h"
#include "ui_draw.h"

namespace d1ui {

namespace {

enum Group { kPlay = 0, kOptions = 1, kPill = 2, kGear = 3, kGroups = 4 };

void clock(char* out, size_t n) {
    SYSTEMTIME t;
    GetLocalTime(&t);
    snprintf(out, n, "%02d:%02d", t.wHour, t.wMinute);
}

// --- the "What works now" panel ------------------------------------------------------------------------------------

struct WorkStyle {
    ImU32 colour;
    Icon icon;
};
WorkStyle workStyle(d1l::WorkKind k) {
    switch (k) {
    case d1l::WorkKind::Works: return {colour::successText, Icon::Check};
    case d1l::WorkKind::Experimental: return {colour::warnText, Icon::Bang};
    case d1l::WorkKind::NotYet: return {colour::muted, Icon::Close};
    default: return {colour::secondary, Icon::Chevron};
    }
}

constexpr float kBulletIndent = 18.0f, kHeadingH = 26.0f, kBulletGap = 6.0f, kSectionGap = 14.0f;

float worksHeight(const std::vector<d1l::WorkSection>& sections, float textW) {
    float h = 0;
    for (const d1l::WorkSection& s : sections) {
        h += S(kHeadingH);
        for (const std::string& b : s.bullets) h += paragraphHeight(fonts.inter400, ds::caption, b.c_str(), textW - S(kBulletIndent), 1.4f) + S(kBulletGap);
        h += S(kSectionGap);
    }
    return h;
}

void drawWorks(ImDrawList* dl, ImVec2 mn, ImVec2 mx, const std::vector<d1l::WorkSection>& sections, float& scroll) {
    const float pad = S(24);
    drawPanel(dl, mn, mx, S(ds::rPanel));
    drawSpaced(dl, fonts.inter600, 12, ImVec2(mn.x + pad, mn.y + S(22)), colour::gold, "WHAT WORKS NOW", 2.4f);
    const float viewTop = mn.y + S(52), viewBottom = mx.y - S(14), textW = mx.x - mn.x - 2 * pad - S(8);
    const float content = worksHeight(sections, textW), view = viewBottom - viewTop;
    const float maxScroll = std::max(0.0f, content - view);
    const ImGuiIO& io = ImGui::GetIO();
    if (io.MousePos.x >= mn.x && io.MousePos.x <= mx.x && io.MousePos.y >= viewTop && io.MousePos.y <= viewBottom) scroll -= io.MouseWheel * S(40);
    scroll = std::clamp(scroll, 0.0f, maxScroll);
    ImGui::PushClipRect(ImVec2(mn.x, viewTop), ImVec2(mx.x, viewBottom), true);
    float y = viewTop - scroll;
    for (const d1l::WorkSection& s : sections) {
        const WorkStyle st = workStyle(s.kind);
        std::string heading = s.heading;
        for (char& c : heading) c = static_cast<char>(std::toupper(static_cast<unsigned char>(c)));
        const float cy = y + S(kHeadingH) * 0.5f;
        drawIcon(dl, st.icon, ImVec2(mn.x + pad + S(8), cy), S(15), st.colour, S(1.9f));
        drawSpaced(dl, fonts.inter600, 12.5f, ImVec2(mn.x + pad + S(26), cy - capMid(fonts.inter600, 12.5f)), st.colour, heading.c_str(), 1.6f);
        y += S(kHeadingH);
        for (const std::string& b : s.bullets) {
            dl->AddCircleFilled(ImVec2(mn.x + pad + S(8), y + S(9)), S(2.2f), fade(st.colour, 0.75f));
            y += drawParagraph(dl, fonts.inter400, ds::caption, ImVec2(mn.x + pad + S(kBulletIndent), y), colour::secondary, b.c_str(), textW - S(kBulletIndent), Align::Left, 1.4f) +
                 S(kBulletGap);
        }
        y += S(kSectionGap);
    }
    ImGui::PopClipRect();
    if (maxScroll > 0) {  // a thin scroll thumb
        const float th = std::max(S(24), view * view / content);
        const float ty = viewTop + (view - th) * (scroll / maxScroll);
        dl->AddRectFilled(ImVec2(mx.x - S(12), ty), ImVec2(mx.x - S(8), ty + th), rgba(255, 255, 255, 0.22f), S(2));
    }
}

}  // namespace

HomeAct drawHome(HomeState& st, const HomeModel& m, ImVec2 size, float dt, bool& animating) {
    HomeAct act;
    ImDrawList* dl = ImGui::GetWindowDrawList();
    ImGuiIO& io = ImGui::GetIO();
    animating = false;
    (void)dt;
    if (st.focus >= kGroups) st.focus = kPlay;

    // --- keys: Tab walks the groups (Play, Options, the status pill, the gear), Enter does the focused thing.
    bool enter = false;
    if (!io.WantTextInput && !modalOpen()) {
        if (ImGui::IsKeyPressed(ImGuiKey_Tab)) {
            const int dir = io.KeyShift ? kGroups - 1 : 1;
            for (int i = 0; i < kGroups; ++i) {
                st.focus = (st.focus + dir) % kGroups;
                const bool exists = !(st.focus == kPill && !m.tester);
                if (exists) break;
            }
            st.focusVisible = true;
        }
        enter = ImGui::IsKeyPressed(ImGuiKey_Enter, false) || ImGui::IsKeyPressed(ImGuiKey_KeypadEnter, false) || ImGui::IsKeyPressed(ImGuiKey_Space, false);
    }
    if (ImGui::IsMouseClicked(0)) st.focusVisible = false;
    const auto ring = [&](Group g) { return st.focusVisible && st.focus == g; };

    // The window is at least the design area; a taller window (another aspect) gives the blocks a little more air.
    const float side = S(ds::margin);
    const float extra = std::max(0.0f, size.y / S(1) - kDesignH) * 0.3f;

    // --- top bar: everything on one centre line
    const float barCy = S(46);
    {
        const float mark = S(36);
        drawMark(dl, ImVec2(side, barCy - mark * 0.5f), mark);
        float x = side + mark + S(12);
        drawTextMid(dl, fonts.sg600, 19, x, barCy, colour::text, "Project Tiger");
        x += textWidth(fonts.sg600, 19, "Project Tiger") + S(16);
        const float h = S(28);
        drawPill(dl, ImVec2(x, barCy - h * 0.5f), h, m.releaseLabel.c_str(), Icon::None, pill::neutral(), 12.5f);
    }
    char clockBuf[8];
    clock(clockBuf, sizeof clockBuf);
    const char* clockText = m.clockText.empty() ? clockBuf : m.clockText.c_str();
    float rx = size.x - side;
    drawTextMidRight(dl, fonts.inter500, 15, rx, barCy, colour::secondary, clockText);
    rx -= textWidth(fonts.inter500, 15, clockText) + S(20);
    rx -= S(40);
    if (button("Settings", ImVec2(rx, barCy - S(20)), ImVec2(S(40), S(40)), "", ButtonKind::Round, true, Icon::Gear, ring(kGear)).pressed) {
        act.kind = HomeKind::OpenSettings;
    }
    if (m.tester) {
        const d1l_wizard::Summary& s = m.setup;
        const char* label = s.problem == d1l_wizard::Summary::Problem::TimedOut ? "Setup not checked (timed out)"
                            : s.problem == d1l_wizard::Summary::Problem::ScriptMissing ? "Setup script missing"
                                                                                        : "Setup not checked";
        Icon icon = Icon::Bang;
        PillLook look = pill::neutral();
        if (s.state == d1l_wizard::Summary::State::Complete) {
            label = s.hosted ? "Ready: our servers" : "Setup complete";
            icon = Icon::Check;
            look = pill::success();
        } else if (s.state == d1l_wizard::Summary::State::Needed) {
            label = "Setup needed";
            look = pill::warn();
        } else if (s.state == d1l_wizard::Summary::State::Checking) {
            label = "Checking setup...";
            icon = Icon::None;
        }
        const float h = S(36), w = pillWidth(label, icon, 13);
        rx -= S(12) + w;
        const ImVec2 pmin(rx, barCy - h * 0.5f);
        ImGui::SetCursorScreenPos(pmin);
        const bool clicked = ImGui::InvisibleButton("##setup-pill", ImVec2(w, h));
        if (ImGui::IsItemHovered()) {
            ImGui::SetMouseCursor(ImGuiMouseCursor_Hand);
            look.border = fade(look.border, 1.6f);
        }
        drawPill(dl, pmin, h, label, icon, look, 13);
        if (ring(kPill)) drawFocusRing(dl, pmin, ImVec2(rx + w, pmin.y + h), h * 0.5f);
        if (clicked) act.kind = HomeKind::OpenSetup;
    }

    // The one next step (tester release, once the checks ran): it replaces Play until it is done.
    const d1l::NextStep step = m.tester ? m.setup.next : d1l::NextStep::None;
    const bool stepPending = m.tester && m.setup.state == d1l_wizard::Summary::State::Needed && step != d1l::NextStep::Play &&
                             step != d1l::NextStep::Unknown && step != d1l::NextStep::None && step != d1l::NextStep::FixRelease;
    // What Play starts: the first story until it has been through, Orbit after (d1l::sessionForPlay); a pending next step runs first.
    const auto play = [&] {
        if (stepPending) {
            act.kind = HomeKind::OpenSetup;
            act.step = step;
        } else {
            act.kind = HomeKind::Play;
            act.session = d1l::sessionForPlay(!m.firstTime);
        }
    };

    // --- the Play card (left, large) and the What works now panel (right), the same height
    const float leftW = S(612), gapX = S(24);
    const float cardTop = S(96), pad = S(32);
    const float textW = leftW - 2 * pad;
    const float bh = S(ds::large);
    const float titleH = S(ds::display) * 1.2f;
    const char* playText = d1l::playCardText(!m.firstTime);
    const float bodyH = paragraphHeight(fonts.inter400, ds::body, playText, textW, 1.5f);
    std::string hint;
    float hintH = 0;
    const bool needName = !stepPending && m.firstRun == FirstRun::Name;  // Setup is done: the account name comes before Play
    if (needName) {
        hint = "Next: choose your account name. This is the name other players see, like your PSN name.";
        hintH = S(10) + paragraphHeight(fonts.inter500, ds::bodySm, hint.c_str(), textW, 1.45f);
    } else if (stepPending) {
        hint = "Next: " + d1l::nextStepLabel(step) + ". " + d1l::nextStepHint(step);
        hintH = S(10) + paragraphHeight(fonts.inter500, ds::bodySm, hint.c_str(), textW, 1.45f);
    }
    // After the first story (Orbit is what Play does): how to play it again, as in the original game (A Guardian Rises has no Director node afterwards).
    const char* helpText = (!m.firstTime && !needName && !stepPending)
                               ? "To play A Guardian Rises again, create a new Guardian in an empty character slot at character select, as in the original game."
                               : "";
    const float helpH = *helpText ? S(10) + paragraphHeight(fonts.inter400, ds::bodySm, helpText, textW, 1.45f) : 0.0f;
    const float contentH = pad + S(14) + S(10) + titleH + S(6) + bodyH + hintH + helpH + S(22) + bh + pad;
    // The footer is 48 high; the buttons under the cards are 44 and need a gap above and below.
    const float footLimit = size.y - S(48) - S(24);
    const float cardH = std::clamp(std::max(contentH, S(300) + extra), contentH, std::max(contentH, footLimit - S(ds::medium) - S(24) - cardTop));
    const ImVec2 cmin(side, cardTop), cmax(side + leftW, cardTop + cardH);
    {
        const float rounding = S(ds::rCard);
        drawShadow(dl, cmin, cmax, rounding, 0.35f);
        dl->AddRectFilled(cmin, cmax, rgba(255, 255, 255, 0.09f), rounding);
        dl->AddRect(ImVec2(cmin.x - S(3), cmin.y - S(3)), ImVec2(cmax.x + S(3), cmax.y + S(3)), rgba(243, 240, 233, 0.10f), rounding + S(3), 0, S(6));
        dl->AddRect(cmin, cmax, colour::cream, rounding, 0, S(2));
        float y = cmin.y + pad;
        const float x = cmin.x + pad;
        drawSpaced(dl, fonts.inter600, 12, ImVec2(x, y), colour::gold, "START HERE", 2.4f);
        y += S(14) + S(10);
        drawText(dl, fonts.sg700, ds::display, ImVec2(x, y), colour::text, "Play");
        y += titleH + S(6);
        drawParagraph(dl, fonts.inter400, ds::body, ImVec2(x, y), colour::secondary, playText, textW, Align::Left, 1.5f);
        y += bodyH;
        if (!hint.empty()) drawParagraph(dl, fonts.inter500, ds::bodySm, ImVec2(x, y + S(10)), colour::gold, hint.c_str(), textW, Align::Left, 1.45f);
        if (*helpText) drawParagraph(dl, fonts.inter400, ds::bodySm, ImVec2(x, y + S(10)), colour::muted, helpText, textW, Align::Left, 1.45f);
        const std::string label = stepPending ? d1l::nextStepLabel(step) : needName ? std::string("Choose your name") : std::string("Play");
        const Icon icon = stepPending ? Icon::Checklist : Icon::Play;
        const float pw = std::max(S(200), buttonWidth(label.c_str(), bh, icon));
        // The button sits at the card's bottom edge.
        if (button("Play", ImVec2(x, cmax.y - pad - bh), ImVec2(pw, bh), label.c_str(), ButtonKind::Primary, true, icon, ring(kPlay)).pressed) play();
    }
    if (!m.whatWorks.empty()) {
        const float px = side + leftW + gapX;
        if (size.x - side - px > S(260)) drawWorks(dl, ImVec2(px, cardTop), ImVec2(size.x - side, cmax.y), m.whatWorks, st.whatScroll);
    }

    // --- the buttons under both: Options, Setup (tester release), the reports (tester release) and Known issues
    {
        const float by = cmax.y + S(24), mh = S(ds::medium);
        float bx = side;
        const float bgap = S(12);
        const auto next = [&](const char* id, const std::string& label, ButtonKind kind, bool focusRing) {
            const float w = std::max(S(120), buttonWidth(label.c_str(), mh));
            const bool pressed = button(id, ImVec2(bx, by), ImVec2(w, mh), label.c_str(), kind, true, Icon::None, focusRing).pressed;
            bx += w + bgap;
            return pressed;
        };
        if (next("Options", "Options", ButtonKind::Outline, ring(kOptions))) act.kind = HomeKind::OpenSettings;
        if (m.tester) {
            // Setup, with how many of its checks pass once they ran ("Setup  11 of 11").
            std::string setup = "Setup";
            const d1l_wizard::Summary& s = m.setup;
            if (s.problem == d1l_wizard::Summary::Problem::None && s.state != d1l_wizard::Summary::State::Unknown &&
                s.state != d1l_wizard::Summary::State::Checking) {
                setup += "  " + std::to_string(s.passed) + " of " + std::to_string(s.total);
            }
            if (next("Setup", setup, ButtonKind::Outline, false)) act.kind = HomeKind::OpenSetup;
            if (next("Save bug report", "Save bug report", ButtonKind::Outline, false)) act.kind = HomeKind::BugReport;
            if (next("Send report", "Send report\xE2\x80\xA6", ButtonKind::Outline, false)) act.kind = HomeKind::SendReport;
            // ITEMS-BUTTON (items_launch.h): the item manager for This PC. Greyed out on our servers, where the store is on the VPS.
            const d1l::ItemsButton items = d1items::button(m.hosted);
            const char* itemsLabel = "Items (This PC)";
            const float iw = std::max(S(120), buttonWidth(itemsLabel, mh));
            if (button("Items", ImVec2(bx, by), ImVec2(iw, mh), itemsLabel, ButtonKind::Outline, items.enabled).pressed) d1items::open();
            if (ImGui::IsItemHovered()) ImGui::SetTooltip("%s", items.tip);
            bx += iw + bgap;
            // Missions & strikes (the old tile, back after #703): the picker, on our servers only (a tester release lacks the content export and
            // scripts table for This PC). It does not depend on the first-playthrough marker.
            const char* pickLabel = "Missions & strikes";
            const float pw2 = std::max(S(120), buttonWidth(pickLabel, mh));
            if (button("Missions & strikes", ImVec2(bx, by), ImVec2(pw2, mh), pickLabel, ButtonKind::Outline, m.hosted).pressed) act.kind = HomeKind::PickActivity;
            if (ImGui::IsItemHovered()) {
                ImGui::SetTooltip("%s", m.hosted ? "Pick a story mission, a strike or a raid and play it on our servers. Experimental."
                                                 : "Our servers only. Switch to our servers in Settings to pick a story mission, a strike or a raid.");
            }
            bx += pw2 + bgap;
        }
        if (next("Known issues", "Known issues", ButtonKind::Ghost, false)) act.kind = HomeKind::KnownIssues;
    }

    // --- what Enter does
    if (enter) {
        switch (st.focus) {
        case kPlay: play(); break;
        case kOptions: act.kind = HomeKind::OpenSettings; break;
        case kPill: act.kind = HomeKind::OpenSetup; break;
        case kGear: act.kind = HomeKind::OpenSettings; break;
        }
    }

    // --- footer: a hairline, then one centre line
    const float footTop = size.y - S(48), footCy = size.y - S(24);
    drawDivider(dl, side, size.x - side, footTop);
    float fx = side;
    // The detected dump's title and region once a setup check has read it ("EU CUSA00568"); before that the supported US title.
    const char* detectedRegion = m.setup.dumpTitleId.empty() ? nullptr : d1l::knownTitleRegion(m.setup.dumpTitleId);
    const std::string build = std::string("Build 56578 \xC2\xB7 ") + (detectedRegion ? detectedRegion : "US") + " " +
                              (detectedRegion ? m.setup.dumpTitleId : std::string("CUSA00219")) + " \xC2\xB7 update 01.33";
    drawTextMid(dl, fonts.inter400, ds::caption, fx, footCy, colour::muted2, build.c_str());
    fx += textWidth(fonts.inter400, ds::caption, build.c_str()) + S(24);
    if (m.tester) {  // where the servers are, in plain words
        const char* where = m.setup.hosted ? "Playing on our servers" : "Servers on this PC";
        drawTextMid(dl, fonts.inter400, ds::caption, fx, footCy, colour::muted2, where);
        fx += textWidth(fonts.inter400, ds::caption, where) + S(24);
    }
    dl->AddCircleFilled(ImVec2(fx + S(3), footCy), S(3), m.discordOn ? colour::successText : colour::muted2);
    drawTextMid(dl, fonts.inter400, ds::caption, fx + S(14), footCy, colour::muted2, m.discordOn ? "Discord status on" : "Discord status off");
    // Right side: the keys, laid out from the right edge so nothing depends on guessing their widths.
    const char* keys[2][2] = {{"Enter", "Play"}, {"\xE2\x86\x90 \xE2\x86\x92", "Choose"}};
    float kw = 0;
    for (int i = 0; i < 2; ++i) {
        kw += textWidth(fonts.inter600, 11.5f, keys[i][0]) + S(16) + S(8) + textWidth(fonts.inter500, ds::caption, keys[i][1]) + (i ? 0.0f : S(24));
    }
    const float keysLeft = size.x - side - kw;
    float kx = keysLeft;
    kx = drawKeycap(dl, kx, footCy, keys[0][0], keys[0][1]) + S(24);
    drawKeycap(dl, kx, footCy, keys[1][0], keys[1][1]);
    if (!m.note.empty()) {  // a note (a setup problem, a stale-file recovery): a pill in the footer, in the room between the two groups
        const float nx = fx + textWidth(fonts.inter400, ds::caption, m.discordOn ? "Discord status on" : "Discord status off") + S(14 + 28);
        const float room = keysLeft - S(24) - nx - S(52);
        if (room > S(120)) {
            const std::string note = clipText(fonts.inter500, ds::caption, m.note.c_str(), room);
            const float h = S(28), w = textWidth(fonts.inter500, ds::caption, note.c_str()) + S(48);
            const ImVec2 nmin(nx, footCy - h * 0.5f);
            dl->AddRectFilled(nmin, ImVec2(nmin.x + w, nmin.y + h), rgba(251, 146, 60, 0.12f), h * 0.5f);
            dl->AddRect(nmin, ImVec2(nmin.x + w, nmin.y + h), rgba(251, 146, 60, 0.4f), h * 0.5f, 0, S(1));
            drawIcon(dl, Icon::Bang, ImVec2(nmin.x + S(17), footCy), S(13), colour::warnText, S(1.7f));
            drawTextMid(dl, fonts.inter500, ds::caption, nmin.x + S(32), footCy, colour::warnText, note.c_str());
        }
    }
    return act;
}

bool drawProgress(const std::string& title, const std::string& detail, ImVec2 size, bool* saveReport, const char* cancelLabel) {
    ImDrawList* dl = ImGui::GetWindowDrawList();
    const float cx = size.x * 0.5f;
    const float wrap = std::min(S(640), size.x - S(96));
    const float detailH = detail.empty() ? 0.0f : paragraphHeight(fonts.inter400, ds::body, detail.c_str(), wrap, 1.5f);
    // One centred stack: mark, title, detail, spinner, Cancel; the whole stack is centred a little above the middle.
    const float markPx = S(72), spinner = S(34), btnH = S(ds::large);
    const float titleH = S(34) * 1.2f;
    const float stack = markPx + S(32) + titleH + S(12) + detailH + S(32) + spinner + S(36) + btnH;
    float y = std::max(S(24), (size.y - stack) * 0.46f);
    drawMark(dl, ImVec2(cx - markPx * 0.5f, y), markPx);
    y += markPx + S(32);
    drawTextCentre(dl, fonts.sg700, 34, ImVec2(cx, y + titleH * 0.5f), colour::text, title.c_str());
    y += titleH + S(12);
    if (!detail.empty()) y += drawParagraph(dl, fonts.inter400, ds::body, ImVec2(cx, y), colour::muted, detail.c_str(), wrap, Align::Centre, 1.5f);
    y += S(32);
    drawSpinner(dl, ImVec2(cx, y + spinner * 0.5f), S(13), colour::gold, S(2.4f));
    y += spinner + S(36);
    const float bw = S(160);
    if (!saveReport) return button("Cancel", ImVec2(cx - bw * 0.5f, y), ImVec2(bw, btnH), cancelLabel, ButtonKind::Outline, true).pressed;
    const float rw = S(200), gap = S(12), x0 = cx - (bw + gap + rw) * 0.5f;
    const bool cancel = button("Cancel", ImVec2(x0, y), ImVec2(bw, btnH), cancelLabel, ButtonKind::Outline, true).pressed;
    if (button("Save bug report", ImVec2(x0 + bw + gap, y), ImVec2(rw, btnH), "Save bug report", ButtonKind::Outline, true).pressed) *saveReport = true;
    return cancel;
}

UpdateAct drawUpdate(const std::string& title, const std::string& detail, float progress, bool failed, bool canClose, ImVec2 size) {
    ImDrawList* dl = ImGui::GetWindowDrawList();
    const float cx = size.x * 0.5f;
    const float wrap = std::min(S(640), size.x - S(96));
    const float detailH = detail.empty() ? 0.0f : paragraphHeight(fonts.inter400, ds::body, detail.c_str(), wrap, 1.5f);
    const float markPx = S(72), titleH = S(34) * 1.2f, btnH = S(ds::large);
    const float bodyH = failed ? btnH : (progress >= 0.0f ? S(10) : S(34));
    const float stack = markPx + S(32) + titleH + S(12) + detailH + S(32) + bodyH;
    float y = std::max(S(24), (size.y - stack) * 0.46f);
    drawMark(dl, ImVec2(cx - markPx * 0.5f, y), markPx);
    y += markPx + S(32);
    drawTextCentre(dl, fonts.sg700, 34, ImVec2(cx, y + titleH * 0.5f), colour::text, title.c_str());
    y += titleH + S(12);
    if (!detail.empty()) y += drawParagraph(dl, fonts.inter400, ds::body, ImVec2(cx, y), colour::muted, detail.c_str(), wrap, Align::Centre, 1.5f);
    y += S(32);
    if (!failed) {
        if (progress >= 0.0f) {
            const float barW = std::min(S(420), size.x - S(96)), barH = S(10), x0 = cx - barW * 0.5f;
            const ImVec2 bmin(x0, y), bmax(x0 + barW, y + barH);
            dl->AddRectFilled(bmin, bmax, colour::surface, barH * 0.5f);
            dl->AddRect(bmin, bmax, colour::border, barH * 0.5f, 0, S(1));
            const float frac = std::clamp(progress, 0.0f, 1.0f);
            if (frac > 0.0f) {
                const float fillW = std::max(barH, barW * frac);
                dl->AddRectFilled(bmin, ImVec2(std::min(bmax.x, x0 + fillW), bmax.y), colour::gold, barH * 0.5f);
            }
        } else {
            drawSpinner(dl, ImVec2(cx, y + S(17)), S(13), colour::gold, S(2.4f));
        }
        return UpdateAct::None;
    }
    const float rw = S(180), cw = S(140), gap = S(12), x0 = cx - (rw + gap + cw) * 0.5f;
    if (button("Try again", ImVec2(x0, y), ImVec2(rw, btnH), "Try again", ButtonKind::Primary, true).pressed) return UpdateAct::Retry;
    if (button("Close", ImVec2(x0 + rw + gap, y), ImVec2(cw, btnH), "Close", ButtonKind::Outline, canClose).pressed) return UpdateAct::Close;
    return UpdateAct::None;
}

}  // namespace d1ui

// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - the console-style home screen and the start-progress screen (see home_ui.h).
#include "home_ui.h"

#include <windows.h>

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <string>
#include <vector>

#include "items_launch.h"  // ITEMS-BUTTON
#include "ui_controls.h"
#include "ui_draw.h"

namespace d1ui {
namespace {

struct Tile {
    const char* name;
    std::string tag;
    Icon icon;
    d1l::Session session;
    bool isSetup;
    bool disabled;  // The Tower and Missions & strikes in the tester release, with This PC servers
    const char* kicker;
    const char* title;
    std::string body;
    bool picker = false;  // Missions & strikes: Play opens the list instead of starting a session
};

enum Group { kTiles = 0, kPlay = 1, kOptions = 2, kPill = 3, kGear = 4, kGroups = 5 };

std::vector<Tile> tilesFor(const HomeModel& m) {
    std::vector<Tile> t;
    t.push_back({"Orbit", "Ready", Icon::Orbit, d1l::Session::Orbit, false, false, "START HERE", "Orbit",
                 "Your Guardian above Earth, with the Director open. Choose a destination, look at your gear and the Tower vendors' stock."});
    t.push_back({"Mission 1", "Ready", Icon::Flag, d1l::Session::Mission1, false, false, "STORY", "A Guardian Rises",
                 "The first mission, played by hand: the Cosmodrome, the Wall and the hangar. Parts still stop; that is what your reports are for."});
    // #660 A tester release plays the Tower as our servers' tower session does, on either servers: Mission 1 skipped to its end, then CONTINUE.
    t.push_back({"The Tower", m.tester ? "Ready" : "Developer", Icon::Tower, d1l::Session::Tower, false, false, "SOCIAL SPACE", "The Tower",
                 m.tester ? "A short run of Mission 1 that finishes by itself after a few minutes, then hold CONTINUE on the rewards screen to go to the Tower."
                          : "Needs Blam Network's mission scripts and a content export (the lab's start-phase route)."});
    // Missions & strikes: the Mission 1 session with the activity the tester picks; our servers only (a tester release lacks the content export and scripts table).
    if (m.tester) {
        const bool off = !m.hosted;
        t.push_back({"Missions & strikes", off ? "Our servers only" : "Experimental", Icon::Flag, d1l::Session::Mission1, false, off, "STORY, STRIKES, RAIDS", "Missions & strikes",
                     m.hosted ? "Pick a story mission, a strike or a raid and play it on our servers. Experimental: in our lab these were played to the end with a helper that does the fights."
                              : "Our servers only. Switch to our servers in Settings to pick a story mission, a strike or a raid.",
                     true});
    }
    if (m.tester) {
        std::string tag = "Not checked";
        std::string body = "Not checked yet. Open Setup to point the launcher at your game dump.";
        const d1l_wizard::Summary& s = m.setup;
        using Problem = d1l_wizard::Summary::Problem;
        if (s.problem == Problem::ScriptMissing) {
            tag = "Script missing";
            body = "The setup script is missing, so this copy of Destiny is incomplete. Download the release again.";
        } else if (s.problem == Problem::TimedOut) {
            body = "The setup check did not finish in time. Open Setup to run it again.";
        } else if (s.problem == Problem::NoResults) {
            body = "The setup check printed no results. Open Setup to run it again.";
        } else if (s.state == d1l_wizard::Summary::State::Checking) {
            tag = "Checking...";
            body = "Checking your setup...";
        } else if (s.state != d1l_wizard::Summary::State::Unknown) {
            tag = std::to_string(s.passed) + " of " + std::to_string(s.total) + " checks";
            if (s.state == d1l_wizard::Summary::State::Complete && !s.failed.empty()) {
                // Ready, with a warning that never blocks (a text-mode copy of sku_config.txt): say so instead of "all passed".
                body = "You can play, but " + s.failed[0] + " needs a look. Open Setup to read the note.";
            } else if (s.state == d1l_wizard::Summary::State::Complete) {
                body = "All " + std::to_string(s.total) + " checks passed. You are ready to play.";
            } else {
                body = std::to_string(s.passed) + " of " + std::to_string(s.total) + " checks passed.";
                if (!s.failed.empty()) {
                    body += " Still to fix: ";
                    for (size_t i = 0; i < s.failed.size(); ++i) body += (i ? ", " : "") + s.failed[i];
                    body += ".";
                }
                body += " Open Setup to see what to do.";
                if (s.next != d1l::NextStep::Unknown && s.next != d1l::NextStep::None && s.next != d1l::NextStep::Play) {
                    body += " Next: " + d1l::nextStepLabel(s.next) + ".";
                }
            }
        }
        t.push_back({"Setup", tag, Icon::Checklist, d1l::Session::Orbit, true, false, "CHECK YOUR SETUP", "Setup", body});
    }
    return t;
}

void clock(char* out, size_t n) {
    SYSTEMTIME t;
    GetLocalTime(&t);
    snprintf(out, n, "%02d:%02d", t.wHour, t.wMinute);
}

}  // namespace

HomeAct drawHome(HomeState& st, const HomeModel& m, ImVec2 size, float dt, bool& animating) {
    HomeAct act;
    ImDrawList* dl = ImGui::GetWindowDrawList();
    ImGuiIO& io = ImGui::GetIO();
    const std::vector<Tile> tiles = tilesFor(m);
    const int count = static_cast<int>(tiles.size());
    st.selected = std::clamp(st.selected, 0, count - 1);

    // --- keys: left/right choose, Tab walks the groups, Enter does the focused thing (a tile means Play).
    bool enter = false;
    if (!io.WantTextInput && !modalOpen()) {
        if (ImGui::IsKeyPressed(ImGuiKey_LeftArrow) && st.selected > 0) --st.selected;
        if (ImGui::IsKeyPressed(ImGuiKey_RightArrow) && st.selected + 1 < count) ++st.selected;
        if (ImGui::IsKeyPressed(ImGuiKey_LeftArrow) || ImGui::IsKeyPressed(ImGuiKey_RightArrow)) {
            st.focus = kTiles;
            st.focusVisible = true;
        }
        if (ImGui::IsKeyPressed(ImGuiKey_Tab)) {
            const int dir = io.KeyShift ? kGroups - 1 : 1;
            for (int i = 0; i < kGroups; ++i) {
                st.focus = (st.focus + dir) % kGroups;
                const bool exists = !(st.focus == kPill && !m.tester) && !(st.focus == kOptions && tiles[st.selected].isSetup);
                if (exists) break;
            }
            st.focusVisible = true;
        }
        enter = ImGui::IsKeyPressed(ImGuiKey_Enter, false) || ImGui::IsKeyPressed(ImGuiKey_KeypadEnter, false) || ImGui::IsKeyPressed(ImGuiKey_Space, false);
    }
    if (ImGui::IsMouseClicked(0)) st.focusVisible = false;
    if (st.focus == kOptions && tiles[st.selected].isSetup) st.focus = kPlay;
    const auto ring = [&](Group g) { return st.focusVisible && st.focus == g; };

    // --- tile growth animation
    animating = false;
    for (int i = 0; i < count; ++i) {
        const float target = i == st.selected ? 1.0f : 0.0f;
        const float step = 1.0f - std::exp(-dt * 16.0f);
        st.grow[i] += (target - st.grow[i]) * step;
        if (std::fabs(target - st.grow[i]) < 0.004f) st.grow[i] = target;
        else animating = true;
    }

    // The window is at least the design area; a taller window (another aspect) gives the main block a little more air.
    const float side = S(ds::margin);
    const float extra = std::max(0.0f, size.y / S(1) - kDesignH) * 0.3f;

    // --- top bar: everything on one centre line
    const float barCy = S(46);
    {
        const float mark = S(36);
        drawMark(dl, ImVec2(side, barCy - mark * 0.5f), mark);
        float x = side + mark + S(12);
        drawTextMid(dl, fonts.sg600, 19, x, barCy, colour::text, "D1 Reimagined");
        x += textWidth(fonts.sg600, 19, "D1 Reimagined") + S(16);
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

    // --- tiles, bottom aligned; each is a centred card: icon, name, tag
    const float bottom = S(336) + S(extra), gap = S(20);
    float tx = side;
    for (int i = 0; i < count; ++i) {
        const Tile& t = tiles[i];
        const float g = st.grow[i];
        const float sz = S(188.0f + 48.0f * g);
        const ImVec2 mn(tx, bottom - sz), mx(tx + sz, bottom);
        const float a = t.disabled ? 0.6f : 1.0f;
        const float rounding = S(ds::rCard);
        ImGui::SetCursorScreenPos(mn);
        const std::string id = std::string("##tile") + std::to_string(i);
        const bool clicked = ImGui::InvisibleButton(id.c_str(), ImVec2(sz, sz));
        const bool hover = ImGui::IsItemHovered();
        if (hover) ImGui::SetMouseCursor(ImGuiMouseCursor_Hand);
        if (clicked) {
            st.selected = i;
            st.focus = kTiles;
        }
        if (g > 0.02f) drawShadow(dl, mn, mx, rounding, 0.35f * g * a);
        dl->AddRectFilled(mn, mx, rgba(255, 255, 255, (0.05f + 0.07f * g + (hover && g < 0.5f ? 0.04f : 0.0f)) * a), rounding);
        if (g > 0.02f) {  // the glow ring and the 2 px cream border of the selected tile
            dl->AddRect(ImVec2(mn.x - S(3), mn.y - S(3)), ImVec2(mx.x + S(3), mx.y + S(3)), rgba(243, 240, 233, 0.10f * g * a), rounding + S(3), 0, S(6));
        }
        dl->AddRect(mn, mx, g > 0.5f ? fade(colour::cream, a) : rgba(255, 255, 255, 0.12f * a), rounding, 0, S(1.0f + g));
        // The stack (icon well, name, tag) is centred in the tile, both ways.
        const float well = S(56), stack = well + S(18) + S(22) + S(4) + S(16);
        const float cx = (mn.x + mx.x) * 0.5f;
        float y = mn.y + (sz - stack) * 0.5f;
        const ImVec2 wmin(cx - well * 0.5f, y), wmax(cx + well * 0.5f, y + well);
        dl->AddRectFilled(wmin, wmax, rgba(255, 255, 255, (0.08f + 0.06f * g) * a), S(16));
        drawIcon(dl, t.icon, ImVec2(cx, y + well * 0.5f), S(28), fade(g > 0.5f ? colour::cream : colour::secondary, a), S(1.8f));
        y += well + S(18);
        drawTextCentre(dl, fonts.sg600, ds::subhead + 1, ImVec2(cx, y + S(11)), fade(colour::text, a), t.name);
        y += S(22) + S(4);
        drawTextCentre(dl, fonts.inter400, ds::caption, ImVec2(cx, y + S(8)), fade(colour::muted, a), t.tag.c_str());
        if (ring(kTiles) && i == st.selected) drawFocusRing(dl, mn, mx, rounding);
        tx += sz + gap;
    }

    // --- hero for the selected tile
    const Tile& sel = tiles[st.selected];
    // The one next step (tester release, once the checks ran): it replaces Play until it is done.
    const d1l::NextStep step = m.tester ? m.setup.next : d1l::NextStep::None;
    const bool stepPending = m.tester && m.setup.state == d1l_wizard::Summary::State::Needed && step != d1l::NextStep::Play &&
                             step != d1l::NextStep::Unknown && step != d1l::NextStep::None && step != d1l::NextStep::FixRelease;
    const float heroW = S(640);
    float y = bottom + S(34);
    drawSpaced(dl, fonts.inter600, 12, ImVec2(side, y), colour::gold, sel.kicker, 2.4f);
    y += S(26);
    drawText(dl, fonts.sg700, ds::display, ImVec2(side, y), colour::text, sel.title);
    y += S(ds::display) * 1.2f + S(6);
    y += drawParagraph(dl, fonts.inter400, ds::body, ImVec2(side, y), colour::secondary, sel.body.c_str(), heroW, Align::Left, 1.5f);
    if (stepPending && !sel.isSetup && !sel.disabled) {
        const std::string hint = "Next: " + d1l::nextStepLabel(step) + ". " + d1l::nextStepHint(step);
        y += S(4) + drawParagraph(dl, fonts.inter500, ds::bodySm, ImVec2(side, y + S(4)), colour::gold, hint.c_str(), heroW, Align::Left, 1.45f);
    }
    y += S(18);
    const float bh = S(ds::large);
    bool playPressed = false;
    float bx = side;
    const float bgap = S(12);
    if (sel.isSetup) {
        const float w = std::max(S(190), buttonWidth("Open Setup", bh, Icon::Checklist));
        playPressed = button("Open Setup", ImVec2(bx, y), ImVec2(w, bh), "Open Setup", ButtonKind::Primary, true, Icon::Checklist, ring(kPlay)).pressed;
        bx += w + bgap;
    } else if (sel.disabled) {
        const char* offLabel = sel.picker ? "Our servers only" : "Coming later";
        const float w = std::max(S(190), buttonWidth(offLabel, bh));
        button("Coming later", ImVec2(bx, y), ImVec2(w, bh), offLabel, ButtonKind::Outline, false, Icon::None, ring(kPlay));
        bx += w + bgap;
    } else {
        const std::string label = stepPending ? d1l::nextStepLabel(step) : std::string("Play");
        const Icon icon = stepPending ? Icon::Checklist : Icon::Play;
        const float pw = std::max(S(156), buttonWidth(label.c_str(), bh, icon));
        playPressed = button("Play", ImVec2(bx, y), ImVec2(pw, bh), label.c_str(), ButtonKind::Primary, true, icon, ring(kPlay)).pressed;
        bx += pw + bgap;
        const float ow = S(148);
        if (button("Options", ImVec2(bx, y), ImVec2(ow, bh), "Options", ButtonKind::Outline, true, Icon::None, ring(kOptions)).pressed) {
            act.kind = HomeKind::OpenSettings;
        }
        bx += ow + bgap;
    }
    if (m.tester) {
        const float w = std::max(S(190), buttonWidth("Save bug report", bh));
        if (button("Save bug report", ImVec2(bx, y), ImVec2(w, bh), "Save bug report", ButtonKind::Outline, true).pressed) act.kind = HomeKind::BugReport;
        bx += w + bgap;
        const float sw = std::max(S(190), buttonWidth("Send report…", bh));
        if (button("Send report", ImVec2(bx, y), ImVec2(sw, bh), "Send report…", ButtonKind::Outline, true).pressed) act.kind = HomeKind::SendReport;
        // ITEMS-BUTTON (items_launch.h): the item manager for This PC. Greyed out on our servers, where the store is on the VPS.
        bx += sw + bgap;
        const d1l::ItemsButton items = d1items::button(m.hosted);
        const float iw = std::max(S(190), buttonWidth("Items (This PC)", bh));
        if (bx + iw > size.x - side) {  // a narrow window: the button goes on a second row
            bx = side;
            y += bh + bgap;
        }
        if (button("Items", ImVec2(bx, y), ImVec2(iw, bh), "Items (This PC)", ButtonKind::Outline, items.enabled).pressed) d1items::open();
        if (ImGui::IsItemHovered()) ImGui::SetTooltip("%s", items.tip);
    }

    // --- what Enter does
    const auto play = [&] {
        if (sel.isSetup) act.kind = HomeKind::OpenSetup;
        else if (!sel.disabled) {
            if (stepPending) {
                act.kind = HomeKind::OpenSetup;
                act.step = step;
            } else if (sel.picker) {
                act.kind = HomeKind::PickActivity;
            } else {
                act.kind = HomeKind::Play;
                act.session = sel.session;
            }
        }
    };
    if (playPressed) play();
    if (enter) {
        switch (st.focus) {
        case kTiles:
        case kPlay: play(); break;
        case kOptions: if (!sel.isSetup && !sel.disabled) act.kind = HomeKind::OpenSettings; break;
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

bool drawProgress(const std::string& title, const std::string& detail, ImVec2 size, bool* saveReport) {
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
    if (!saveReport) return button("Cancel", ImVec2(cx - bw * 0.5f, y), ImVec2(bw, btnH), "Cancel", ButtonKind::Outline, true).pressed;
    const float rw = S(200), gap = S(12), x0 = cx - (bw + gap + rw) * 0.5f;
    const bool cancel = button("Cancel", ImVec2(x0, y), ImVec2(bw, btnH), "Cancel", ButtonKind::Outline, true).pressed;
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

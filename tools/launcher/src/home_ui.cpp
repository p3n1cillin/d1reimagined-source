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

#include "ui_draw.h"

namespace d1ui {
namespace {

struct Tile {
    const char* name;
    std::string tag;
    Icon icon;
    d1l::Session session;
    bool isSetup;
    bool disabled;  // The Tower in the tester release
    const char* kicker;
    const char* title;
    std::string body;
};

enum Group { kTiles = 0, kPlay = 1, kOptions = 2, kPill = 3, kGear = 4, kGroups = 5 };

std::vector<Tile> tilesFor(const HomeModel& m) {
    std::vector<Tile> t;
    t.push_back({"Orbit", "Ready", Icon::Orbit, d1l::Session::Orbit, false, false, "START HERE", "Orbit",
                 "Your Guardian above Earth, with the Director open. Choose a destination, look at your gear and the Tower vendors' stock."});
    t.push_back({"Mission 1", "Ready", Icon::Flag, d1l::Session::Mission1, false, false, "STORY", "A Guardian Rises",
                 "The first mission, played by hand: the Cosmodrome, the Wall and the hangar. Parts still stop; that is what your reports are for."});
    t.push_back({"The Tower", m.tester ? "Coming later" : "Developer", Icon::Tower, d1l::Session::Tower, false, m.tester, "SOCIAL SPACE", "The Tower",
                 "Needs Blam Network's mission scripts and a content export, which a tester release cannot ship yet."});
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
            if (s.state == d1l_wizard::Summary::State::Complete) {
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

// A small bordered pill with optional icon, used for the release label and the status.
struct PillLook {
    ImU32 text, fill, border;
};
float pillWidth(const char* label, Icon icon, float px) { return textWidth(fonts.inter600, px, label) + S(28) + (icon == Icon::None ? 0.0f : S(24)); }
void drawPill(ImDrawList* dl, ImVec2 pos, float h, const char* label, Icon icon, const PillLook& look, float px) {
    const float w = pillWidth(label, icon, px);
    dl->AddRectFilled(pos, ImVec2(pos.x + w, pos.y + h), look.fill, h * 0.5f);
    dl->AddRect(pos, ImVec2(pos.x + w, pos.y + h), look.border, h * 0.5f, 0, S(1));
    float x = pos.x + S(14);
    if (icon != Icon::None) {
        drawIcon(dl, icon, ImVec2(x + S(8), pos.y + h * 0.5f), S(15), look.text, S(1.8f));
        x += S(24);
    }
    drawText(dl, fonts.inter600, px, ImVec2(x, pos.y + h * 0.5f - S(px) * 0.6f), look.text, label);
}

void keycap(ImDrawList* dl, float& x, float y, const char* key, const char* label) {
    const float kw = textWidth(fonts.inter600, 11.5f, key) + S(18), kh = S(22);
    dl->AddRect(ImVec2(x, y), ImVec2(x + kw, y + kh), rgba(255, 255, 255, 0.24f), S(6), 0, S(1));
    drawText(dl, fonts.inter600, 11.5f, ImVec2(x + S(9), y + S(4)), colour::secondary, key);
    x += kw + S(8);
    drawText(dl, fonts.inter500, 12.5f, ImVec2(x, y + S(3)), colour::muted2, label);
    x += textWidth(fonts.inter500, 12.5f, label);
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
    if (!io.WantTextInput) {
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

    // --- top bar
    const float side = S(56), barY = S(30);
    drawMark(dl, ImVec2(side, barY), S(34));
    float x = side + S(34) + S(12);
    drawText(dl, fonts.sg600, 18, ImVec2(x, barY + S(17) - S(18) * 0.6f), colour::text, "D1 Reimagined");
    x += textWidth(fonts.sg600, 18, "D1 Reimagined") + S(14);
    {
        const float h = S(28);
        drawPill(dl, ImVec2(x, barY + S(17) - h * 0.5f), h, m.releaseLabel.c_str(), Icon::None,
                 {colour::secondary, rgba(255, 255, 255, 0.05f), rgba(255, 255, 255, 0.14f)}, 12.5f);
    }
    char clockBuf[8];
    clock(clockBuf, sizeof clockBuf);
    const char* clockText = m.clockText.empty() ? clockBuf : m.clockText.c_str();
    const float clockW = textWidth(fonts.inter500, 15, clockText);
    float rx = size.x - side - clockW;
    drawText(dl, fonts.inter500, 15, ImVec2(rx, barY + S(17) - S(15) * 0.6f), colour::secondary, clockText);
    rx -= S(18) + S(40);
    if (button("Settings", ImVec2(rx, barY + S(17) - S(20)), ImVec2(S(40), S(40)), "", ButtonKind::Round, true, Icon::Gear, ring(kGear)).pressed) {
        act.kind = HomeKind::OpenSettings;
    }
    if (m.tester) {
        const d1l_wizard::Summary& s = m.setup;
        const char* label = s.problem == d1l_wizard::Summary::Problem::TimedOut ? "Setup not checked (timed out)"
                            : s.problem == d1l_wizard::Summary::Problem::ScriptMissing ? "Setup script missing"
                                                                                        : "Setup not checked";
        Icon icon = Icon::Bang;
        PillLook look{colour::secondary, rgba(255, 255, 255, 0.06f), rgba(255, 255, 255, 0.2f)};
        if (s.state == d1l_wizard::Summary::State::Complete) {
            label = "Setup complete";
            icon = Icon::Check;
            look = {colour::successText, rgba(16, 185, 129, 0.12f), rgba(110, 231, 183, 0.35f)};
        } else if (s.state == d1l_wizard::Summary::State::Needed) {
            label = "Setup needed";
            look = {colour::warnText, rgba(251, 146, 60, 0.18f), rgba(251, 146, 60, 0.45f)};
        } else if (s.state == d1l_wizard::Summary::State::Checking) {
            label = "Checking setup...";
            icon = Icon::None;
        }
        const float h = S(36), w = pillWidth(label, icon, 13);
        rx -= S(12) + w;
        ImGui::SetCursorScreenPos(ImVec2(rx, barY + S(17) - h * 0.5f));
        const bool clicked = ImGui::InvisibleButton("##setup-pill", ImVec2(w, h));
        if (ImGui::IsItemHovered()) {
            ImGui::SetMouseCursor(ImGuiMouseCursor_Hand);
            look.border = fade(look.border, 1.6f);
        }
        drawPill(dl, ImVec2(rx, barY + S(17) - h * 0.5f), h, label, icon, look, 13);
        if (ring(kPill)) drawFocusRing(dl, ImVec2(rx, barY + S(17) - h * 0.5f), ImVec2(rx + w, barY + S(17) + h * 0.5f), h * 0.5f);
        if (clicked) act.kind = HomeKind::OpenSetup;
    }

    // --- tiles, bottom aligned
    const float bottom = S(360), gap = S(18);
    float tx = side;
    for (int i = 0; i < count; ++i) {
        const Tile& t = tiles[i];
        const float g = st.grow[i];
        const float sz = S(188.0f + 48.0f * g);
        const ImVec2 mn(tx, bottom - sz), mx(tx + sz, bottom);
        const float a = t.disabled ? 0.6f : 1.0f;
        const float rounding = S(22);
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
        const float bw = 1.0f + g;
        dl->AddRect(mn, mx, g > 0.5f ? fade(colour::cream, a) : rgba(255, 255, 255, 0.12f * a), rounding, 0, S(bw));
        const float pad = S(20);
        const ImVec2 wmn(mn.x + pad, mn.y + pad), wmx(mn.x + pad + S(56), mn.y + pad + S(56));
        dl->AddRectFilled(wmn, wmx, rgba(255, 255, 255, (0.08f + 0.06f * g) * a), S(16));
        drawIcon(dl, t.icon, ImVec2((wmn.x + wmx.x) * 0.5f, (wmn.y + wmx.y) * 0.5f), S(28), fade(g > 0.5f ? colour::cream : colour::secondary, a), S(1.8f));
        const float tagY = mx.y - pad - S(12) * 1.25f;
        drawText(dl, fonts.inter400, 12, ImVec2(mn.x + pad, tagY), fade(colour::muted, a), t.tag.c_str());
        drawText(dl, fonts.sg600, 17, ImVec2(mn.x + pad, tagY - S(5) - S(17) * 1.2f), fade(colour::text, a), t.name);
        if (ring(kTiles) && i == st.selected) drawFocusRing(dl, mn, mx, rounding);
        tx += sz + gap;
    }

    // --- hero for the selected tile
    const Tile& sel = tiles[st.selected];
    // The one next step (tester release, once the checks ran): it replaces Play until it is done.
    const d1l::NextStep step = m.tester ? m.setup.next : d1l::NextStep::None;
    const bool stepPending = m.tester && m.setup.state == d1l_wizard::Summary::State::Needed && step != d1l::NextStep::Play &&
                             step != d1l::NextStep::Unknown && step != d1l::NextStep::None && step != d1l::NextStep::FixRelease;
    float y = bottom + S(34);
    drawSpaced(dl, fonts.inter600, 12, ImVec2(side, y), colour::gold, sel.kicker, 2.4f);
    y += S(24);
    drawText(dl, fonts.sg700, 64, ImVec2(side, y), colour::text, sel.title);
    y += S(64) * 1.2f + S(4);
    y += drawText(dl, fonts.inter400, 17, ImVec2(side, y), colour::secondary, sel.body.c_str(), S(560)) + S(10);
    if (stepPending && !sel.isSetup && !sel.disabled) {
        const std::string hint = "Next: " + d1l::nextStepLabel(step) + ". " + d1l::nextStepHint(step);
        y += drawText(dl, fonts.inter500, 14, ImVec2(side, y), colour::gold, hint.c_str(), S(560));
    }
    y += S(12);
    const float bh = S(52);
    const ImVec2 playAt(side, y);
    bool playPressed = false;
    float endX = side;
    if (sel.isSetup) {
        playPressed = button("Open Setup", playAt, ImVec2(S(190), bh), "Open Setup", ButtonKind::Primary, true, Icon::Checklist, ring(kPlay)).pressed;
        endX = side + S(190);
    } else if (sel.disabled) {
        button("Coming later", playAt, ImVec2(S(190), bh), "Coming later", ButtonKind::Outline, false, Icon::None, ring(kPlay));
        endX = side + S(190);
    } else {
        const std::string label = stepPending ? d1l::nextStepLabel(step) : std::string("Play");
        const float pw = stepPending ? std::max(S(148), textWidth(fonts.inter600, 16, label.c_str()) + S(64)) : S(148);
        playPressed = button("Play", playAt, ImVec2(pw, bh), label.c_str(), ButtonKind::Primary, true, stepPending ? Icon::Checklist : Icon::Play, ring(kPlay)).pressed;
        if (button("Options", ImVec2(side + pw + S(14), y), ImVec2(S(148), bh), "Options", ButtonKind::Outline, true, Icon::None, ring(kOptions)).pressed) {
            act.kind = HomeKind::OpenSettings;
        }
        endX = side + pw + S(14 + 148);
    }
    if (m.tester && button("Save bug report", ImVec2(endX + S(14), y), ImVec2(S(190), bh), "Save bug report", ButtonKind::Outline, true).pressed) {
        act.kind = HomeKind::BugReport;
    }

    // --- what Enter does
    const auto play = [&] {
        if (sel.isSetup) act.kind = HomeKind::OpenSetup;
        else if (!sel.disabled) {
            if (stepPending) {
                act.kind = HomeKind::OpenSetup;
                act.step = step;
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

    // --- footer
    const float footY = size.y - S(28) - S(13) * 1.2f;
    if (!m.note.empty()) drawTextClipped(dl, fonts.inter400, 13, ImVec2(side, footY - S(30)), colour::warnText, m.note.c_str(), size.x - 2 * side);
    float fx = side;
    // The detected dump's title and region once a setup check has read it ("EU CUSA00568"); before that the supported US title.
    const char* detectedRegion = m.setup.dumpTitleId.empty() ? nullptr : d1l::knownTitleRegion(m.setup.dumpTitleId);
    const std::string build = std::string("Build 56578 \xC2\xB7 ") + (detectedRegion ? detectedRegion : "US") + " " +
                              (detectedRegion ? m.setup.dumpTitleId : std::string("CUSA00219")) + " \xC2\xB7 update 01.33";
    drawText(dl, fonts.inter400, 12.5f, ImVec2(fx, footY), colour::muted2, build.c_str());
    fx += textWidth(fonts.inter400, 12.5f, build.c_str()) + S(26);
    const ImU32 dot = m.discordOn ? colour::successText : colour::muted2;
    dl->AddCircleFilled(ImVec2(fx + S(3), footY + S(8)), S(3), dot);
    drawText(dl, fonts.inter400, 12.5f, ImVec2(fx + S(14), footY), colour::muted2, m.discordOn ? "Discord status on" : "Discord status off");
    float kw = 0;
    kw += textWidth(fonts.inter600, 11.5f, "Enter") + S(18) + S(8) + textWidth(fonts.inter500, 12.5f, "Play") + S(24);
    kw += textWidth(fonts.inter600, 11.5f, "\xE2\x86\x90 \xE2\x86\x92") + S(18) + S(8) + textWidth(fonts.inter500, 12.5f, "Choose");
    float kx = size.x - side - kw;
    keycap(dl, kx, footY - S(3), "Enter", "Play");
    kx += S(24);
    keycap(dl, kx, footY - S(3), "\xE2\x86\x90 \xE2\x86\x92", "Choose");
    return act;
}

bool drawProgress(const std::string& title, const std::string& detail, ImVec2 size) {
    ImDrawList* dl = ImGui::GetWindowDrawList();
    const float cx = size.x * 0.5f;
    float y = size.y * 0.5f - S(150);
    drawMark(dl, ImVec2(cx - S(32), y), S(64));
    y += S(64 + 28);
    const float tw = textWidth(fonts.sg700, 38, title.c_str());
    drawText(dl, fonts.sg700, 38, ImVec2(cx - tw * 0.5f, y), colour::text, title.c_str());
    y += S(38) * 1.2f + S(10);
    if (!detail.empty()) {
        const float wrap = S(720);
        const ImVec2 sz = fonts.inter400->CalcTextSizeA(S(15), 100000.0f, wrap, detail.c_str());
        y += drawText(dl, fonts.inter400, 15, ImVec2(cx - sz.x * 0.5f, y), colour::muted, detail.c_str(), wrap) + S(8);
    }
    y += S(18);
    {  // a spinner
        const float t = static_cast<float>(ImGui::GetTime()) * 5.0f;
        const ImVec2 c(cx, y + S(14));
        for (int i = 0; i < 12; ++i) dl->PathLineTo(ImVec2(c.x + std::cos(t - i * 0.22f) * S(13), c.y + std::sin(t - i * 0.22f) * S(13)));
        dl->PathStroke(colour::gold, ImDrawFlags_None, S(2.4f));
    }
    y += S(28 + 34);
    return button("Cancel", ImVec2(cx - S(70), y), ImVec2(S(140), S(48)), "Cancel", ButtonKind::Outline, true).pressed;
}

}  // namespace d1ui

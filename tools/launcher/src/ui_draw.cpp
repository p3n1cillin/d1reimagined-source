// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - drawing helpers for the console-style screens (see ui_draw.h).
#include "ui_draw.h"

#include <algorithm>
#include <cmath>
#include <cstring>
#include <string>

namespace d1ui {

Fonts fonts;
float g_scale = 1.0f;

void beginLayout(ImVec2 size) {
    g_scale = std::max(0.4f, std::min(size.x / kDesignW, size.y / kDesignH));
}

ImU32 fade(ImU32 c, float alpha) {
    const float a = static_cast<float>((c >> IM_COL32_A_SHIFT) & 0xff) * alpha;
    return (c & ~IM_COL32_A_MASK) | (static_cast<ImU32>(std::clamp(a, 0.0f, 255.0f) + 0.5f) << IM_COL32_A_SHIFT);
}

namespace {

constexpr float kPi = 3.14159265358979f;

// A filled mesh of rings round an ellipse centre: vertex colour interpolates between the rings, which is how a CSS
// radial-gradient with colour stops looks. `stops` are ring positions (0..1 of the radius) and their colours.
struct Stop {
    float at;
    ImU32 col;
};
void radial(ImDrawList* dl, ImVec2 centre, ImVec2 radius, const Stop* stops, int count) {
    constexpr int kSeg = 96;
    const ImVec2 uv = ImGui::GetFontTexUvWhitePixel();
    const int vtx = 1 + (count - 1) * kSeg;
    const int idx = kSeg * 3 + (count - 2) * kSeg * 6;
    dl->PrimReserve(idx, vtx);
    const ImDrawIdx base = static_cast<ImDrawIdx>(dl->_VtxCurrentIdx);
    dl->PrimWriteVtx(centre, uv, stops[0].col);
    for (int r = 1; r < count; ++r) {
        for (int i = 0; i < kSeg; ++i) {
            const float a = 2.0f * kPi * static_cast<float>(i) / kSeg;
            dl->PrimWriteVtx(ImVec2(centre.x + std::cos(a) * radius.x * stops[r].at, centre.y + std::sin(a) * radius.y * stops[r].at), uv,
                             stops[r].col);
        }
    }
    for (int i = 0; i < kSeg; ++i) {  // the fan from the centre to the first ring
        dl->PrimWriteIdx(base);
        dl->PrimWriteIdx(static_cast<ImDrawIdx>(base + 1 + i));
        dl->PrimWriteIdx(static_cast<ImDrawIdx>(base + 1 + (i + 1) % kSeg));
    }
    for (int r = 1; r + 1 < count; ++r) {  // the strips between rings
        const int a0 = 1 + (r - 1) * kSeg, b0 = 1 + r * kSeg;
        for (int i = 0; i < kSeg; ++i) {
            const int j = (i + 1) % kSeg;
            dl->PrimWriteIdx(static_cast<ImDrawIdx>(base + a0 + i));
            dl->PrimWriteIdx(static_cast<ImDrawIdx>(base + b0 + i));
            dl->PrimWriteIdx(static_cast<ImDrawIdx>(base + b0 + j));
            dl->PrimWriteIdx(static_cast<ImDrawIdx>(base + a0 + i));
            dl->PrimWriteIdx(static_cast<ImDrawIdx>(base + b0 + j));
            dl->PrimWriteIdx(static_cast<ImDrawIdx>(base + a0 + j));
        }
    }
}

}  // namespace

void drawBackground(ImDrawList* dl, ImVec2 size) {
    dl->PushClipRect(ImVec2(0, 0), size, false);
    dl->AddRectFilled(ImVec2(0, 0), size, IM_COL32(0x05, 0x07, 0x0d, 255));
    // radial-gradient(120% 90% at 78% 8%, #1b2a52, #0b1226 42%, #05070d)
    const Stop main[] = {{0.0f, IM_COL32(0x1b, 0x2a, 0x52, 255)}, {0.42f, IM_COL32(0x0b, 0x12, 0x26, 255)}, {1.0f, IM_COL32(0x05, 0x07, 0x0d, 255)}};
    radial(dl, ImVec2(size.x * 0.78f, size.y * 0.08f), ImVec2(size.x * 1.2f, size.y * 0.9f), main, 3);
    // The faint warm glow, bottom-left: rgba(219,183,104,0.10) fading to nothing.
    const Stop glow[] = {{0.0f, IM_COL32(219, 183, 104, 26)}, {1.0f, IM_COL32(219, 183, 104, 0)}};
    radial(dl, ImVec2(size.x * 0.06f, size.y * 1.02f), ImVec2(size.x * 0.55f, size.y * 0.75f), glow, 2);
    dl->PopClipRect();
}

void drawMark(ImDrawList* dl, ImVec2 pos, float px) {
    const float k = px / 64.0f;
    const auto P = [&](float x, float y) { return ImVec2(pos.x + x * k, pos.y + y * k); };
    // The cream "D" (an even-odd path with a hole): six quads between the outer and the inner outline.
    const float outer[6][2] = {{10, 8}, {35, 8}, {54, 26}, {54, 38}, {35, 56}, {10, 56}};
    const float inner[6][2] = {{18, 16}, {32, 16}, {46, 29}, {46, 35}, {32, 48}, {18, 48}};
    for (int i = 0; i < 6; ++i) {
        const int j = (i + 1) % 6;
        dl->AddQuadFilled(P(outer[i][0], outer[i][1]), P(outer[j][0], outer[j][1]), P(inner[j][0], inner[j][1]), P(inner[i][0], inner[i][1]),
                          colour::cream);
    }
    // The gold "1".
    const float one[][2] = {{25, 27}, {35, 20}, {40, 20}, {40, 44}, {32, 44}, {32, 30}, {25, 35}};
    for (const auto& p : one) dl->PathLineTo(P(p[0], p[1]));
    dl->PathFillConcave(colour::gold);
}

float textWidth(ImFont* font, float designPx, const char* text) { return font->CalcTextSizeA(S(designPx), 100000.0f, 0.0f, text).x; }

float textHeight(ImFont* font, float designPx, const char* text, float wrap) {
    return font->CalcTextSizeA(S(designPx), 100000.0f, wrap, text).y;
}

float drawText(ImDrawList* dl, ImFont* font, float designPx, ImVec2 pos, ImU32 colour, const char* text, float wrap) {
    dl->AddText(font, S(designPx), pos, colour, text, nullptr, wrap);
    return textHeight(font, designPx, text, wrap);
}

void drawSpaced(ImDrawList* dl, ImFont* font, float designPx, ImVec2 pos, ImU32 colour, const char* text, float spacingDesign) {
    float x = pos.x;
    for (const char* p = text; *p; ++p) {
        const char one[2] = {*p, 0};
        dl->AddText(font, S(designPx), ImVec2(x, pos.y), colour, one);
        x += font->CalcTextSizeA(S(designPx), 100000.0f, 0.0f, one).x + S(spacingDesign);
    }
}

void drawTextClipped(ImDrawList* dl, ImFont* font, float designPx, ImVec2 pos, ImU32 colour, const char* text, float maxWidth) {
    std::string s = text;
    if (font->CalcTextSizeA(S(designPx), 100000.0f, 0.0f, s.c_str()).x > maxWidth) {
        while (!s.empty() && font->CalcTextSizeA(S(designPx), 100000.0f, 0.0f, (s + "...").c_str()).x > maxWidth) {
            size_t cut = s.size() - 1;
            while (cut > 0 && (static_cast<unsigned char>(s[cut]) & 0xC0) == 0x80) --cut;  // never inside a UTF-8 sequence
            s.resize(cut);
        }
        s += "...";
    }
    dl->AddText(font, S(designPx), pos, colour, s.c_str());
}

void drawIcon(ImDrawList* dl, Icon icon, ImVec2 c, float size, ImU32 col, float th) {
    const float r = size * 0.5f;
    const auto P = [&](float x, float y) { return ImVec2(c.x + x * r, c.y + y * r); };
    const auto poly = [&](std::initializer_list<ImVec2> pts, bool closed) {
        for (const ImVec2& p : pts) dl->PathLineTo(p);
        dl->PathStroke(col, closed ? ImDrawFlags_Closed : ImDrawFlags_None, th);
    };
    switch (icon) {
    case Icon::Orbit: {
        dl->AddCircle(c, r * 0.46f, col, 32, th);
        const float rot = -0.45f, cs = std::cos(rot), sn = std::sin(rot);
        for (int i = 0; i < 48; ++i) {
            const float a = 2.0f * kPi * static_cast<float>(i) / 48.0f;
            const float x = std::cos(a) * 1.0f, y = std::sin(a) * 0.36f;
            dl->PathLineTo(P(x * cs - y * sn, x * sn + y * cs));
        }
        dl->PathStroke(col, ImDrawFlags_Closed, th);
        break;
    }
    case Icon::Flag:
        poly({P(-0.5f, 0.95f), P(-0.5f, -0.9f)}, false);
        poly({P(-0.5f, -0.85f), P(0.7f, -0.85f), P(0.3f, -0.4f), P(0.7f, 0.05f), P(-0.5f, 0.05f)}, false);
        break;
    case Icon::Tower:
        poly({P(-0.6f, 0.9f), P(-0.6f, 0.2f), P(-0.32f, 0.2f), P(-0.32f, -0.4f), P(-0.13f, -0.4f), P(-0.13f, -0.92f), P(0.13f, -0.92f),
              P(0.13f, -0.4f), P(0.32f, -0.4f), P(0.32f, 0.2f), P(0.6f, 0.2f), P(0.6f, 0.9f)},
             true);
        poly({P(-0.12f, 0.9f), P(-0.12f, 0.5f), P(0.12f, 0.5f), P(0.12f, 0.9f)}, false);
        break;
    case Icon::Checklist:
        dl->AddRect(P(-0.78f, -0.88f), P(0.78f, 0.88f), col, r * 0.22f, 0, th);
        for (const float y : {-0.46f, 0.0f, 0.46f}) {
            poly({P(-0.52f, y), P(-0.4f, y + 0.12f), P(-0.2f, y - 0.12f)}, false);
            poly({P(0.0f, y), P(0.52f, y)}, false);
        }
        break;
    case Icon::Play:
        dl->AddTriangleFilled(P(-0.45f, -0.7f), P(0.75f, 0.0f), P(-0.45f, 0.7f), col);
        break;
    case Icon::Gear: {
        for (int k = 0; k < 8; ++k) {
            const float a = 2.0f * kPi * static_cast<float>(k) / 8.0f;
            const float offs[4][2] = {{-0.30f, 0.66f}, {-0.17f, 0.96f}, {0.17f, 0.96f}, {0.30f, 0.66f}};
            for (const auto& o : offs) dl->PathLineTo(P(std::cos(a + o[0]) * o[1], std::sin(a + o[0]) * o[1]));
        }
        dl->PathStroke(col, ImDrawFlags_Closed, th);
        dl->AddCircle(c, r * 0.3f, col, 24, th);
        break;
    }
    case Icon::Check:
        poly({P(-0.6f, 0.05f), P(-0.2f, 0.45f), P(0.62f, -0.42f)}, false);
        break;
    case Icon::Bang:
        poly({P(0.0f, -0.62f), P(0.0f, 0.12f)}, false);
        dl->AddCircleFilled(P(0.0f, 0.55f), th * 0.75f, col);
        break;
    case Icon::None: break;
    }
}

void drawShadow(ImDrawList* dl, ImVec2 min, ImVec2 max, float rounding, float alpha) {
    constexpr int kLayers = 12;
    for (int i = kLayers; i >= 1; --i) {
        const float e = S(2.4f) * static_cast<float>(i);
        const float a = alpha / kLayers * (1.0f - static_cast<float>(i - 1) / kLayers);
        dl->AddRectFilled(ImVec2(min.x - e, min.y - e + S(10)), ImVec2(max.x + e, max.y + e + S(10)), rgba(0, 0, 0, a), rounding + e);
    }
}

void drawFocusRing(ImDrawList* dl, ImVec2 min, ImVec2 max, float rounding) {
    const float e = S(4);
    dl->AddRect(ImVec2(min.x - e, min.y - e), ImVec2(max.x + e, max.y + e), colour::gold, rounding + e, 0, S(2));
}

ButtonOut button(const char* id, ImVec2 pos, ImVec2 size, const char* label, ButtonKind kind, bool enabled, Icon icon, bool focusRing) {
    ButtonOut out;
    ImGui::SetCursorScreenPos(pos);
    ImGui::InvisibleButton(id, size);
    out.hovered = ImGui::IsItemHovered() && enabled;
    out.pressed = ImGui::IsItemClicked() && enabled;
    if (out.hovered) ImGui::SetMouseCursor(ImGuiMouseCursor_Hand);
    ImDrawList* dl = ImGui::GetWindowDrawList();
    const ImVec2 max(pos.x + size.x, pos.y + size.y);
    const float rounding = size.y * 0.5f;
    const float dim = enabled ? 1.0f : 0.45f;
    ImU32 ink = colour::text;
    switch (kind) {
    case ButtonKind::Primary:
        dl->AddRectFilled(pos, max, fade(out.hovered ? IM_COL32(255, 255, 255, 255) : colour::cream, dim), rounding);
        ink = fade(colour::ink, dim);
        break;
    case ButtonKind::Outline:
    case ButtonKind::Round:
        dl->AddRectFilled(pos, max, rgba(255, 255, 255, (out.hovered ? 0.14f : 0.05f) * dim), rounding);
        dl->AddRect(pos, max, rgba(255, 255, 255, (out.hovered ? 0.34f : 0.2f) * dim), rounding, 0, S(1.5f));
        ink = fade(colour::text, dim);
        break;
    case ButtonKind::GoldOutline:
        dl->AddRectFilled(pos, max, rgba(219, 183, 104, (out.hovered ? 0.18f : 0.06f) * dim), rounding);
        dl->AddRect(pos, max, fade(colour::gold, (out.hovered ? 1.0f : 0.8f) * dim), rounding, 0, S(1.5f));
        ink = fade(colour::gold, dim);
        break;
    }
    const ImVec2 centre((pos.x + max.x) * 0.5f, (pos.y + max.y) * 0.5f);
    if (kind == ButtonKind::Round) {
        drawIcon(dl, icon, centre, size.y * 0.46f, ink, S(1.7f));
    } else {
        const float px = 16.0f;
        const float tw = textWidth(fonts.inter600, px, label);
        const float iw = icon == Icon::None ? 0.0f : S(18) + S(10);
        float x = centre.x - (tw + iw) * 0.5f;
        if (icon != Icon::None) {
            drawIcon(dl, icon, ImVec2(x + S(9), centre.y), S(18), ink, S(1.7f));
            x += iw;
        }
        drawText(dl, fonts.inter600, px, ImVec2(x, centre.y - S(px) * 0.62f), ink, label);
    }
    if (focusRing) drawFocusRing(dl, pos, max, rounding);
    return out;
}

}  // namespace d1ui

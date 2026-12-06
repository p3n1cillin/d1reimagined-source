// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - drawing helpers for the console-style screens (see ui_draw.h).
#include "ui_draw.h"

#include <algorithm>
#include <cmath>
#include <cstring>
#include <string>
#include <vector>

#include "imgui_internal.h"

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

// The logo, a vector recreation (branding/logo.svg; the geometry is the one in tools/branding/render-mark.py), in a 100 x 100
// design square: a rounded navy square, a bold blue "D" with a dark counter and a glowing white orb inside it.
void drawMark(ImDrawList* dl, ImVec2 pos, float px) {
    const float k = px / 100.0f;
    const auto P = [&](float x, float y) { return ImVec2(pos.x + x * k, pos.y + y * k); };
    const auto lerp = [](ImU32 a, ImU32 b, float t) {
        const auto ch = [&](int shift) {
            const float u = static_cast<float>((a >> shift) & 0xff), v = static_cast<float>((b >> shift) & 0xff);
            return static_cast<ImU32>(u + (v - u) * std::clamp(t, 0.0f, 1.0f) + 0.5f) << shift;
        };
        return ch(IM_COL32_R_SHIFT) | ch(IM_COL32_G_SHIFT) | ch(IM_COL32_B_SHIFT) | (0xffu << IM_COL32_A_SHIFT);
    };
    const ImVec2 white = ImGui::GetFontTexUvWhitePixel();

    // The rounded square (radius 22), the navy gradient #141a33 -> #0d1124 top to bottom: a fan of vertex colours.
    const ImU32 bgTop = IM_COL32(0x14, 0x1a, 0x33, 255), bgBottom = IM_COL32(0x0d, 0x11, 0x24, 255);
    {
        std::vector<ImVec2> edge;
        const float r = 22.0f;
        const float cx[4] = {100 - r, 100 - r, r, r}, cy[4] = {r, 100 - r, 100 - r, r};
        for (int c = 0; c < 4; ++c) {
            for (int i = 0; i <= 8; ++i) {
                const float a = (-0.5f + 0.5f * static_cast<float>(c) + 0.5f * static_cast<float>(i) / 8.0f) * kPi;
                edge.push_back(ImVec2(cx[c] + r * std::cos(a), cy[c] + r * std::sin(a)));
            }
        }
        const int n = static_cast<int>(edge.size());
        dl->PrimReserve(n * 3, n + 1);
        const ImDrawIdx base = static_cast<ImDrawIdx>(dl->_VtxCurrentIdx);
        dl->PrimWriteVtx(P(50, 50), white, lerp(bgTop, bgBottom, 0.5f));
        for (const ImVec2& e : edge) dl->PrimWriteVtx(P(e.x, e.y), white, lerp(bgTop, bgBottom, e.y / 100.0f));
        for (int i = 0; i < n; ++i) {
            dl->PrimWriteIdx(base);
            dl->PrimWriteIdx(static_cast<ImDrawIdx>(base + 1 + i));
            dl->PrimWriteIdx(static_cast<ImDrawIdx>(base + 1 + (i + 1) % n));
        }
    }

    // The D: the outline (left bar, then a half circle) and the same outline inset by the 13 stroke; the ring between them is
    // drawn as quads whose vertices carry the #3a66ff -> #6f8dff gradient, top-left to bottom-right.
    const ImU32 blueA = IM_COL32(0x3a, 0x66, 0xff, 255), blueB = IM_COL32(0x6f, 0x8d, 0xff, 255);
    {
        const auto outline = [](float inset) {
            std::vector<ImVec2> pts;
            const float top = 18 + inset, bottom = 82 - inset, left = 22 + inset, r = (bottom - top) / 2, cy = (top + bottom) / 2;
            pts.push_back(ImVec2(left, top));
            pts.push_back(ImVec2(48, top));
            for (int i = 1; i < 24; ++i) {
                const float a = kPi * static_cast<float>(i) / 24.0f;
                pts.push_back(ImVec2(48 + r * std::sin(a), cy - r * std::cos(a)));
            }
            pts.push_back(ImVec2(48, bottom));
            pts.push_back(ImVec2(left, bottom));
            return pts;
        };
        const std::vector<ImVec2> outer = outline(0), inner = outline(13);
        const auto colourAt = [&](ImVec2 p) {  // along (22,18) -> (80,82)
            const float dx = 58.0f, dy = 64.0f;
            return lerp(blueA, blueB, ((p.x - 22) * dx + (p.y - 18) * dy) / (dx * dx + dy * dy));
        };
        const int n = static_cast<int>(outer.size());
        dl->PrimReserve(n * 6, n * 2);
        const ImDrawIdx base = static_cast<ImDrawIdx>(dl->_VtxCurrentIdx);
        for (int i = 0; i < n; ++i) dl->PrimWriteVtx(P(outer[i].x, outer[i].y), white, colourAt(outer[i]));
        for (int i = 0; i < n; ++i) dl->PrimWriteVtx(P(inner[i].x, inner[i].y), white, colourAt(inner[i]));
        for (int i = 0; i < n; ++i) {
            const int j = (i + 1) % n;
            const ImDrawIdx o0 = static_cast<ImDrawIdx>(base + i), o1 = static_cast<ImDrawIdx>(base + j);
            const ImDrawIdx i0 = static_cast<ImDrawIdx>(base + n + i), i1 = static_cast<ImDrawIdx>(base + n + j);
            dl->PrimWriteIdx(o0); dl->PrimWriteIdx(o1); dl->PrimWriteIdx(i1);
            dl->PrimWriteIdx(o0); dl->PrimWriteIdx(i1); dl->PrimWriteIdx(i0);
        }
        // A thin anti-aliased edge on the silhouette and the counter (the mesh itself has none).
        std::vector<ImVec2> o2, i2;
        for (const ImVec2& p : outer) o2.push_back(P(p.x, p.y));
        for (const ImVec2& p : inner) i2.push_back(P(p.x, p.y));
        dl->AddPolyline(o2.data(), n, lerp(blueA, blueB, 0.5f), ImDrawFlags_Closed, std::max(1.0f, px / 100.0f));
        dl->AddPolyline(i2.data(), n, bgTop, ImDrawFlags_Closed, std::max(1.0f, px / 100.0f));
    }

    // The orb: centre (50, 50), a halo of radius 17 fading white -> #dfe8ff -> transparent, a white core of radius 10, a highlight.
    const ImVec2 orb = P(50, 50);
    const Stop halo[] = {{0.0f, IM_COL32(255, 255, 255, 242)}, {0.55f, IM_COL32(0xdf, 0xe8, 0xff, 140)}, {1.0f, IM_COL32(0xdf, 0xe8, 0xff, 0)}};
    radial(dl, orb, ImVec2(17 * k, 17 * k), halo, 3);
    dl->AddCircleFilled(orb, 10 * k, IM_COL32(0xf4, 0xf7, 0xff, 255), 32);
    dl->AddCircleFilled(P(46.6f, 46.2f), 2.6f * k, IM_COL32(255, 255, 255, 230), 16);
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

std::string clipText(ImFont* font, float designPx, const char* text, float maxWidth) {
    std::string s = text;
    if (font->CalcTextSizeA(S(designPx), 100000.0f, 0.0f, s.c_str()).x > maxWidth) {
        while (!s.empty() && font->CalcTextSizeA(S(designPx), 100000.0f, 0.0f, (s + "...").c_str()).x > maxWidth) {
            size_t cut = s.size() - 1;
            while (cut > 0 && (static_cast<unsigned char>(s[cut]) & 0xC0) == 0x80) --cut;  // never inside a UTF-8 sequence
            s.resize(cut);
        }
        s += "...";
    }
    return s;
}

void drawTextClipped(ImDrawList* dl, ImFont* font, float designPx, ImVec2 pos, ImU32 colour, const char* text, float maxWidth) {
    dl->AddText(font, S(designPx), pos, colour, clipText(font, designPx, text, maxWidth).c_str());
}

float spacedWidth(ImFont* font, float designPx, const char* text, float spacingDesign) {
    float w = 0;
    for (const char* p = text; *p; ++p) {
        const char one[2] = {*p, 0};
        w += font->CalcTextSizeA(S(designPx), 100000.0f, 0.0f, one).x + S(spacingDesign);
    }
    return w - (*text ? S(spacingDesign) : 0.0f);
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
    case Icon::Chevron:  // pointing right
        poly({P(-0.3f, -0.65f), P(0.35f, 0.0f), P(-0.3f, 0.65f)}, false);
        break;
    case Icon::Close:
        poly({P(-0.55f, -0.55f), P(0.55f, 0.55f)}, false);
        poly({P(0.55f, -0.55f), P(-0.55f, 0.55f)}, false);
        break;
    case Icon::Download:
        poly({P(0.0f, -0.8f), P(0.0f, 0.35f)}, false);
        poly({P(-0.45f, -0.1f), P(0.0f, 0.4f), P(0.45f, -0.1f)}, false);
        poly({P(-0.7f, 0.8f), P(0.7f, 0.8f)}, false);
        break;
    case Icon::Shield:
        poly({P(0.0f, -0.9f), P(0.75f, -0.6f), P(0.7f, 0.15f), P(0.0f, 0.92f), P(-0.7f, 0.15f), P(-0.75f, -0.6f)}, true);
        poly({P(-0.3f, 0.0f), P(-0.05f, 0.28f), P(0.35f, -0.2f)}, false);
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
// --- text placement -----------------------------------------------------------------------------------------------

float capMid(ImFont* font, float designPx) {
    ImFontBaked* baked = font->GetFontBaked(S(designPx));
    if (baked) {
        if (const ImFontGlyph* g = baked->FindGlyph(static_cast<ImWchar>('H'))) return (g->Y0 + g->Y1) * 0.5f;
    }
    return S(designPx) * 0.62f;
}

void drawTextMid(ImDrawList* dl, ImFont* font, float designPx, float x, float cy, ImU32 colour, const char* text) {
    dl->AddText(font, S(designPx), ImVec2(x, std::floor(cy - capMid(font, designPx) + 0.5f)), colour, text);
}

void drawTextMidRight(ImDrawList* dl, ImFont* font, float designPx, float xr, float cy, ImU32 colour, const char* text) {
    drawTextMid(dl, font, designPx, xr - textWidth(font, designPx, text), cy, colour, text);
}

void drawTextCentre(ImDrawList* dl, ImFont* font, float designPx, ImVec2 centre, ImU32 colour, const char* text) {
    drawTextMid(dl, font, designPx, std::floor(centre.x - textWidth(font, designPx, text) * 0.5f + 0.5f), centre.y, colour, text);
}

void drawTextIn(ImDrawList* dl, ImFont* font, float designPx, ImVec2 min, ImVec2 max, ImU32 colour, const char* text) {
    drawTextCentre(dl, font, designPx, ImVec2((min.x + max.x) * 0.5f, (min.y + max.y) * 0.5f), colour, text);
}

std::vector<std::string> wrapText(ImFont* font, float designPx, const char* text, float maxWidth) {
    std::vector<std::string> lines;
    const auto width = [&](const std::string& s) { return font->CalcTextSizeA(S(designPx), 100000.0f, 0.0f, s.c_str()).x; };
    std::string paragraph;
    const auto flush = [&] {
        std::string line;
        size_t pos = 0;
        while (pos <= paragraph.size()) {
            size_t end = paragraph.find(' ', pos);
            if (end == std::string::npos) end = paragraph.size();
            std::string word = paragraph.substr(pos, end - pos);
            pos = end + 1;
            if (word.empty()) continue;
            const std::string joined = line.empty() ? word : line + " " + word;
            if (width(joined) <= maxWidth) {
                line = joined;
                continue;
            }
            if (!line.empty()) lines.push_back(line);
            line.clear();
            while (width(word) > maxWidth && word.size() > 1) {  // a word wider than the line (a path): cut it, never inside a UTF-8 sequence
                size_t cut = word.size() - 1;
                while (cut > 1 && width(word.substr(0, cut)) > maxWidth) --cut;
                while (cut > 1 && (static_cast<unsigned char>(word[cut]) & 0xC0) == 0x80) --cut;
                lines.push_back(word.substr(0, cut));
                word.erase(0, cut);
            }
            line = word;
        }
        lines.push_back(line);
        paragraph.clear();
    };
    for (const char* p = text; *p; ++p) {
        if (*p == '\n') flush();
        else if (*p != '\r') paragraph.push_back(*p);
    }
    flush();
    return lines;
}

float paragraphHeight(ImFont* font, float designPx, const char* text, float maxWidth, float lineHeight) {
    return static_cast<float>(wrapText(font, designPx, text, maxWidth).size()) * S(designPx) * lineHeight;
}

float drawParagraph(ImDrawList* dl, ImFont* font, float designPx, ImVec2 pos, ImU32 colour, const char* text, float maxWidth, Align align, float lineHeight) {
    const std::vector<std::string> lines = wrapText(font, designPx, text, maxWidth);
    const float step = S(designPx) * lineHeight;
    const float natural = font->CalcTextSizeA(S(designPx), 100000.0f, 0.0f, "Ag").y;
    float y = pos.y;
    for (const std::string& line : lines) {
        float x = pos.x;
        if (align == Align::Centre) x = std::floor(pos.x - textWidth(font, designPx, line.c_str()) * 0.5f + 0.5f);
        if (!line.empty()) dl->AddText(font, S(designPx), ImVec2(x, std::floor(y + (step - natural) * 0.5f + 0.5f)), colour, line.c_str());
        y += step;
    }
    return y - pos.y;
}

// --- surfaces, pills, badges --------------------------------------------------------------------------------------

void drawPanel(ImDrawList* dl, ImVec2 min, ImVec2 max, float rounding, float fillAlpha) {
    dl->AddRectFilled(min, max, rgba(255, 255, 255, fillAlpha), rounding);
    dl->AddRect(min, max, colour::border, rounding, 0, S(1));
}

void drawDivider(ImDrawList* dl, float x0, float x1, float y) { dl->AddLine(ImVec2(x0, y), ImVec2(x1, y), colour::divider, S(1)); }

bool keyboardFocused() { return ImGui::IsItemFocused() && ImGui::GetCurrentContext()->NavCursorVisible; }

namespace pill {
PillLook neutral() { return {colour::secondary, rgba(255, 255, 255, 0.05f), rgba(255, 255, 255, 0.16f)}; }
PillLook success() { return {colour::successText, rgba(16, 185, 129, 0.12f), rgba(110, 231, 183, 0.35f)}; }
PillLook warn() { return {colour::warnText, rgba(251, 146, 60, 0.18f), rgba(251, 146, 60, 0.45f)}; }
PillLook gold() { return {colour::gold, rgba(219, 183, 104, 0.10f), rgba(219, 183, 104, 0.45f)}; }
}  // namespace pill

namespace {
constexpr float kPillIcon = 15.0f, kPillGap = 8.0f, kPillPad = 14.0f;
}

float pillWidth(const char* label, Icon icon, float designPx) {
    return textWidth(fonts.inter600, designPx, label) + S(2 * kPillPad) + (icon == Icon::None ? 0.0f : S(kPillIcon + kPillGap));
}

void drawPill(ImDrawList* dl, ImVec2 pos, float h, const char* label, Icon icon, const PillLook& look, float designPx) {
    const float w = pillWidth(label, icon, designPx);
    dl->AddRectFilled(pos, ImVec2(pos.x + w, pos.y + h), look.fill, h * 0.5f);
    dl->AddRect(pos, ImVec2(pos.x + w, pos.y + h), look.border, h * 0.5f, 0, S(1));
    const float cy = pos.y + h * 0.5f;
    float x = pos.x + S(kPillPad);
    if (icon != Icon::None) {
        drawIcon(dl, icon, ImVec2(x + S(kPillIcon) * 0.5f, cy), S(kPillIcon), look.text, S(1.8f));
        x += S(kPillIcon + kPillGap);
    }
    drawTextMid(dl, fonts.inter600, designPx, x, cy, look.text, label);
}

void drawSpinner(ImDrawList* dl, ImVec2 c, float r, ImU32 colour, float thickness) {
    const float t = static_cast<float>(ImGui::GetTime()) * 5.0f;
    for (int i = 0; i < 12; ++i) {
        const float a = t - static_cast<float>(i) * 0.22f;
        dl->PathLineTo(ImVec2(c.x + std::cos(a) * r, c.y + std::sin(a) * r));
    }
    dl->PathStroke(colour, ImDrawFlags_None, thickness);
}

void drawBadge(ImDrawList* dl, ImVec2 c, float r, Badge kind) {
    switch (kind) {
    case Badge::Ok:
        dl->AddCircleFilled(c, r, rgba(16, 185, 129, 0.16f));
        dl->AddCircle(c, r, rgba(110, 231, 183, 0.45f), 0, S(1));
        drawIcon(dl, Icon::Check, c, r * 1.2f, colour::successText, S(1.8f));
        break;
    case Badge::Warn:
        dl->AddCircleFilled(c, r, rgba(251, 146, 60, 0.20f));
        dl->AddCircle(c, r, rgba(251, 146, 60, 0.55f), 0, S(1));
        drawIcon(dl, Icon::Bang, c, r * 1.2f, colour::warnText, S(1.8f));
        break;
    case Badge::Pending:
        dl->AddCircle(c, r, rgba(255, 255, 255, 0.26f), 0, S(1.5f));
        break;
    case Badge::Running:
        dl->AddCircle(c, r, rgba(219, 183, 104, 0.22f), 0, S(1.5f));
        drawSpinner(dl, c, r, colour::gold, S(2.2f));
        break;
    }
}

float drawKeycap(ImDrawList* dl, float x, float cy, const char* key, const char* label) {
    const float kw = textWidth(fonts.inter600, 11.5f, key) + S(16), kh = S(22);
    dl->AddRect(ImVec2(x, cy - kh * 0.5f), ImVec2(x + kw, cy + kh * 0.5f), rgba(255, 255, 255, 0.26f), S(6), 0, S(1));
    drawTextCentre(dl, fonts.inter600, 11.5f, ImVec2(x + kw * 0.5f, cy), colour::secondary, key);
    x += kw + S(8);
    drawTextMid(dl, fonts.inter500, ds::caption, x, cy, colour::muted2, label);
    return x + textWidth(fonts.inter500, ds::caption, label);
}

// --- buttons ----------------------------------------------------------------------------------------------------

namespace {
float buttonFont(float h) { return h >= S(48) ? 16.0f : h >= S(40) ? 15.0f : 14.0f; }
}

float buttonWidth(const char* label, float height, Icon icon) {
    return textWidth(fonts.inter600, buttonFont(height), label) + S(2 * 26) + (icon == Icon::None ? 0.0f : S(18 + 10));
}

ButtonOut button(const char* id, ImVec2 pos, ImVec2 size, const char* label, ButtonKind kind, bool enabled, Icon icon, bool focusRing) {
    ButtonOut out;
    ImGui::SetCursorScreenPos(pos);
    const bool clicked = ImGui::InvisibleButton(id, size);
    out.hovered = ImGui::IsItemHovered() && enabled;
    out.pressed = clicked && enabled;
    if (out.hovered) ImGui::SetMouseCursor(ImGuiMouseCursor_Hand);
    const bool ring = focusRing || (enabled && keyboardFocused());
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
    case ButtonKind::Ghost:
        if (out.hovered) dl->AddRectFilled(pos, max, rgba(255, 255, 255, 0.08f), rounding);
        ink = fade(out.hovered ? colour::text : colour::secondary, dim);
        break;
    }
    const ImVec2 centre((pos.x + max.x) * 0.5f, (pos.y + max.y) * 0.5f);
    if (kind == ButtonKind::Round) {
        drawIcon(dl, icon, centre, size.y * 0.46f, ink, S(1.7f));
    } else {
        // The icon and the label are one group, centred as a whole.
        const float px = buttonFont(size.y);
        const std::string text = clipText(fonts.inter600, px, label, size.x - S(24) - (icon == Icon::None ? 0.0f : S(28)));
        const float tw = textWidth(fonts.inter600, px, text.c_str());
        const float iw = icon == Icon::None ? 0.0f : S(18) + S(10);
        float x = std::floor(centre.x - (tw + iw) * 0.5f + 0.5f);
        if (icon != Icon::None) {
            drawIcon(dl, icon, ImVec2(x + S(9), centre.y), S(18), ink, S(1.7f));
            x += iw;
        }
        drawTextMid(dl, fonts.inter600, px, x, centre.y, ink, text.c_str());
    }
    if (ring) drawFocusRing(dl, pos, max, rounding);
    return out;
}

}  // namespace d1ui


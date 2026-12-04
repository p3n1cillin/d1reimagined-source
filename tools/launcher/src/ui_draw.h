// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - drawing helpers for the console-style screens (Dear ImGui, MIT, tools/launcher/third_party/imgui):
// the fonts, the colours, the background, the project mark, line icons and the pill buttons. Layout is written in
// "design pixels" for a 1280x720 window and scaled to the real client size by S().
#pragma once

#include "imgui.h"

namespace d1ui {

struct Fonts {
    ImFont* inter400 = nullptr;  // Inter Regular
    ImFont* inter500 = nullptr;  // Inter Medium
    ImFont* inter600 = nullptr;  // Inter SemiBold
    ImFont* sg600 = nullptr;     // Space Grotesk titles and tile names (the bold static cut; there is no SemiBold file)
    ImFont* sg700 = nullptr;     // Space Grotesk Bold
};
extern Fonts fonts;

constexpr float kDesignW = 1280.0f, kDesignH = 720.0f;
extern float g_scale;  // client size / design size, set by beginLayout()
inline float S(float design) { return design * g_scale; }
// Sets the layout scale for a client area of this size (the smaller of the two ratios, never below 0.4).
void beginLayout(ImVec2 clientSize);

constexpr ImU32 rgba(int r, int g, int b, float a = 1.0f) { return IM_COL32(r, g, b, static_cast<int>(a * 255.0f + 0.5f)); }
// The same colour with its alpha multiplied (fading a disabled tile, a hover).
ImU32 fade(ImU32 colour, float alpha);

namespace colour {
constexpr ImU32 text = IM_COL32(0xee, 0xf1, 0xf7, 255);
constexpr ImU32 secondary = IM_COL32(0xc7, 0xce, 0xde, 255);
constexpr ImU32 muted = IM_COL32(0x9a, 0xa6, 0xc0, 255);
constexpr ImU32 muted2 = IM_COL32(0x8a, 0x96, 0xb0, 255);
constexpr ImU32 gold = IM_COL32(0xdb, 0xb7, 0x68, 255);
constexpr ImU32 cream = IM_COL32(0xf3, 0xf0, 0xe9, 255);
constexpr ImU32 ink = IM_COL32(0x0b, 0x12, 0x26, 255);
constexpr ImU32 successText = IM_COL32(0xa7, 0xf3, 0xd0, 255);
constexpr ImU32 warnText = IM_COL32(0xfd, 0xba, 0x74, 255);
}  // namespace colour

// The window's background: the radial gradient and the faint warm glow bottom-left.
void drawBackground(ImDrawList* dl, ImVec2 size);
// The project logo (branding/logo.svg: a vector recreation, the original file is pending) with its top-left corner at `pos`,
// `px` screen pixels square.
void drawMark(ImDrawList* dl, ImVec2 pos, float px);

// Text. `designPx` is the font size in design pixels; `pos` is a screen position (top-left of the line box).
float textWidth(ImFont* font, float designPx, const char* text);
// Returns the height used (screen pixels). `wrap` is a screen width, 0 for none.
float drawText(ImDrawList* dl, ImFont* font, float designPx, ImVec2 pos, ImU32 colour, const char* text, float wrap = 0.0f);
float textHeight(ImFont* font, float designPx, const char* text, float wrap = 0.0f);
// Capital letters with extra space between them (the gold kickers).
void drawSpaced(ImDrawList* dl, ImFont* font, float designPx, ImVec2 pos, ImU32 colour, const char* text, float spacingDesign);
// The text cut with "..." so it fits `maxWidth` screen pixels.
void drawTextClipped(ImDrawList* dl, ImFont* font, float designPx, ImVec2 pos, ImU32 colour, const char* text, float maxWidth);

enum class Icon { None, Orbit, Flag, Tower, Checklist, Play, Gear, Check, Bang };
// A line icon centred on `centre`, `size` screen pixels square.
void drawIcon(ImDrawList* dl, Icon icon, ImVec2 centre, float size, ImU32 colour, float thickness);

// A soft drop shadow under a rounded rectangle.
void drawShadow(ImDrawList* dl, ImVec2 min, ImVec2 max, float rounding, float alpha);
// The focus ring drawn round the item the keyboard is on.
void drawFocusRing(ImDrawList* dl, ImVec2 min, ImVec2 max, float rounding);

enum class ButtonKind { Primary, Outline, GoldOutline, Round };
struct ButtonOut {
    bool pressed = false;
    bool hovered = false;
};
// A pill (or, for Round, a circle) button at a screen position and size. A disabled button is drawn dim and never presses.
ButtonOut button(const char* id, ImVec2 pos, ImVec2 size, const char* label, ButtonKind kind, bool enabled = true,
                 Icon icon = Icon::None, bool focusRing = false);

}  // namespace d1ui

// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - drawing helpers for the console-style screens (Dear ImGui, MIT, tools/launcher/third_party/imgui):
// the design system (spacing, type, colours, radii, control heights), the fonts, the background, the project mark, line
// icons, text placement and the buttons and pills. Layout is written in "design pixels" for a 1280x720 window and scaled to
// the real client size by S().
#pragma once

#include <string>
#include <vector>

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
// Surfaces and lines: white at a low alpha over the dark gradient.
constexpr ImU32 surface = rgba(255, 255, 255, 0.05f);
constexpr ImU32 surfaceHover = rgba(255, 255, 255, 0.10f);
constexpr ImU32 border = rgba(255, 255, 255, 0.12f);
constexpr ImU32 borderStrong = rgba(255, 255, 255, 0.24f);
constexpr ImU32 divider = rgba(255, 255, 255, 0.07f);
constexpr ImU32 scrim = rgba(3, 5, 12, 0.72f);
}  // namespace colour

// The design system. Everything on screen takes its numbers from here (design pixels, scaled by S()), so the screens share one
// rhythm: an 8 px spacing scale, a type scale, three control heights and three corner radii.
namespace ds {
constexpr float margin = 56;  // the window's side margin
// Spacing scale.
constexpr float sp1 = 4, sp2 = 8, sp3 = 12, sp4 = 16, sp5 = 24, sp6 = 32, sp7 = 48, sp8 = 64;
// Type scale (font size).
constexpr float display = 56;   // the hero title
constexpr float title = 40;     // a screen's title
constexpr float heading = 22;   // a panel's title
constexpr float subhead = 17;   // a tile name, a row title
constexpr float body = 16;      // paragraphs
constexpr float bodySm = 14;    // secondary text
constexpr float caption = 13;   // tags, details, footer
// Control heights.
constexpr float large = 52, medium = 44, compact = 36;
// Corner radii (a pill is height / 2).
constexpr float rCard = 22, rPanel = 26, rInput = 14;
}  // namespace ds

// The window's background: the radial gradient and the faint warm glow bottom-left.
void drawBackground(ImDrawList* dl, ImVec2 size);
// The project logo (branding/mark-512.png: the interim typographic mark) with its top-left corner at `pos`, `px` screen pixels
// square (16..160 and beyond).
void drawMark(ImDrawList* dl, ImVec2 pos, float px);

// --- text -------------------------------------------------------------------------------------------------------
// `designPx` is the font size in design pixels; a `pos` is a screen position (top-left of the line box) unless the name says Mid.
float textWidth(ImFont* font, float designPx, const char* text);
// Returns the height used (screen pixels). `wrap` is a screen width, 0 for none.
float drawText(ImDrawList* dl, ImFont* font, float designPx, ImVec2 pos, ImU32 colour, const char* text, float wrap = 0.0f);
float textHeight(ImFont* font, float designPx, const char* text, float wrap = 0.0f);
// Capital letters with extra space between them (the gold kickers).
void drawSpaced(ImDrawList* dl, ImFont* font, float designPx, ImVec2 pos, ImU32 colour, const char* text, float spacingDesign);
float spacedWidth(ImFont* font, float designPx, const char* text, float spacingDesign);
// The text cut with "..." so it fits `maxWidth` screen pixels.
void drawTextClipped(ImDrawList* dl, ImFont* font, float designPx, ImVec2 pos, ImU32 colour, const char* text, float maxWidth);
std::string clipText(ImFont* font, float designPx, const char* text, float maxWidth);

// Text placed by the middle of its capital letters, so a label sits optically centred on a line (a button, a pill, a row).
// Offset (screen px) from the top of a line box down to the middle of the capitals.
float capMid(ImFont* font, float designPx);
// Left edge at x, the line centred on cy.
void drawTextMid(ImDrawList* dl, ImFont* font, float designPx, float x, float cy, ImU32 colour, const char* text);
// Right edge at xr.
void drawTextMidRight(ImDrawList* dl, ImFont* font, float designPx, float xr, float cy, ImU32 colour, const char* text);
// Centred on `centre` both ways.
void drawTextCentre(ImDrawList* dl, ImFont* font, float designPx, ImVec2 centre, ImU32 colour, const char* text);
// Centred in the rectangle.
void drawTextIn(ImDrawList* dl, ImFont* font, float designPx, ImVec2 min, ImVec2 max, ImU32 colour, const char* text);
// Greedy word wrap into lines no wider than maxWidth (screen px); explicit newlines are kept.
std::vector<std::string> wrapText(ImFont* font, float designPx, const char* text, float maxWidth);
enum class Align { Left, Centre };
// A paragraph: `pos.x` is its left edge (Left) or its centre line (Centre). Returns the height used.
float drawParagraph(ImDrawList* dl, ImFont* font, float designPx, ImVec2 pos, ImU32 colour, const char* text, float maxWidth, Align align = Align::Left,
                    float lineHeight = 1.45f);
float paragraphHeight(ImFont* font, float designPx, const char* text, float maxWidth, float lineHeight = 1.45f);

enum class Icon { None, Orbit, Flag, Tower, Checklist, Play, Gear, Check, Bang, Chevron, Close, Download, Shield };
// A line icon centred on `centre`, `size` screen pixels square.
void drawIcon(ImDrawList* dl, Icon icon, ImVec2 centre, float size, ImU32 colour, float thickness);

// --- surfaces ---------------------------------------------------------------------------------------------------
// A soft drop shadow under a rounded rectangle.
void drawShadow(ImDrawList* dl, ImVec2 min, ImVec2 max, float rounding, float alpha);
// The focus ring drawn round the item the keyboard is on.
void drawFocusRing(ImDrawList* dl, ImVec2 min, ImVec2 max, float rounding);
// A panel: the translucent fill and the hairline border.
void drawPanel(ImDrawList* dl, ImVec2 min, ImVec2 max, float rounding, float fillAlpha = 0.05f);
void drawDivider(ImDrawList* dl, float x0, float x1, float y);
// True when the keyboard (not the mouse) has put the focus on the last item.
bool keyboardFocused();

// --- pills, badges, spinner ---------------------------------------------------------------------------------------
struct PillLook {
    ImU32 text, fill, border;
};
namespace pill {
PillLook neutral();
PillLook success();
PillLook warn();
PillLook gold();
}  // namespace pill
float pillWidth(const char* label, Icon icon, float designPx);
// A bordered pill with the label (and an optional icon) centred as a group; `h` screen px high.
void drawPill(ImDrawList* dl, ImVec2 pos, float h, const char* label, Icon icon, const PillLook& look, float designPx);

enum class Badge { Ok, Warn, Pending, Running };
// The round status mark of a checklist row or step, centred on `c`, radius r (screen px).
void drawBadge(ImDrawList* dl, ImVec2 c, float r, Badge kind);
void drawSpinner(ImDrawList* dl, ImVec2 c, float r, ImU32 colour, float thickness);
// A key cap with its label after it, the line centred on cy; returns the x after it.
float drawKeycap(ImDrawList* dl, float x, float cy, const char* key, const char* label);

// --- buttons ----------------------------------------------------------------------------------------------------
enum class ButtonKind { Primary, Outline, GoldOutline, Ghost, Round };
struct ButtonOut {
    bool pressed = false;
    bool hovered = false;
};
// A pill (or, for Round, a circle) button at a screen position and size, its label centred. A disabled button is drawn dim and
// never presses. Works with the mouse and (Enter or Space on the focused one) the keyboard.
ButtonOut button(const char* id, ImVec2 pos, ImVec2 size, const char* label, ButtonKind kind, bool enabled = true, Icon icon = Icon::None,
                 bool focusRing = false);
// The width a button of this height needs for its label (screen px).
float buttonWidth(const char* label, float height, Icon icon = Icon::None);

}  // namespace d1ui

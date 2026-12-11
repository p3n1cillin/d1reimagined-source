// SPDX-FileCopyrightText: Copyright 2026 xpbeats00-sudo (Platinum Banner)
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - the Settings screen. The settings, their knobs and the files they are written to are those of the former classic
// window (README, "Settings"); only the presentation moved into the main window.
#include "destiny_settings.h"

#include <algorithm>
#include <cstdlib>
#include <cstring>
#include <filesystem>
#include <map>
#include <string>
#include <vector>

#include "d1l/account.h"
#include "d1l/bindings.h"
#include "d1l/file_guard.h"
#include "d1l/first_playthrough.h"
#include "d1l/hosted.h"
#include "d1l/json.h"
#include "d1l/session.h"
#include "d1l/terms.h"
#include "d1l/upload.h"
#include "hosted_win.h"
#include "setup_wizard.h"
#include "ui_controls.h"
#include "ui_draw.h"
#include "win_util.h"

namespace d1l_settings {
namespace {

using d1lw::narrow;
using d1lw::widen;
using namespace d1ui;

// The sizes the fork's D1 Video controls take (src/core/d1_video.cpp: 1080p, 1440p, 4K).
struct Resolution {
    int w, h;
    const char* label;
};
const Resolution kResolutions[] = {{1920, 1080, "1920 \xC3\x97 1080 (console)"}, {2560, 1440, "2560 \xC3\x97 1440"}, {3840, 2160, "3840 \xC3\x97 2160 (4K)"}};
// D1_FULLSCREEN: unset keeps the emulator's own setting; the others are its values.
struct Mode {
    const char* knob;
    const char* label;
};
const Mode kModes[] = {{"", "Emulator default"}, {"off", "Windowed"}, {"borderless", "Borderless"}, {"exclusive", "Exclusive"}};
// D1_FPS: -1 = unset (the session's default, 60), 0 = uncapped.
const int kRates[] = {-1, 30, 60, 90, 100, 120, 144, 165, 240, 0};
const char* const kGuards[] = {"Off", "Quick guard", "Keep game speed"};

constexpr size_t kField = 32;

// The tester terms as the caller last told (setTermsStatus); kept when the screen is opened again.
bool termsAcceptedNow = false;
std::string termsVersionNow;

struct State {
    bool open = false;
    bool preview = false;
    int tab = 0;  // 0 Display, 1 Controls, 2 Keys, 3 Servers (tester release only)
    bool tester = false;       // a tester release: the Servers tab shows
    int servers = 0;           // 0 our servers (D1_SERVERS=hosted), 1 this PC (local)
    bool termsReadRequest = false;      // "Read" on the Tester terms row was pressed
    bool termsWithdrawRequest = false;  // "Withdraw" was pressed (the caller confirms first)
    bool firstDone = false;    // the first-playthrough marker is there (Play then signs in to Orbit)
    bool keyRequest = false;   // "Change key" was pressed: Setup opens at the key box when this screen closes
    std::string keyMasked;     // the saved key as shown ("" when none)
    std::string guardian, started;  // the saved account as shown (account.json): the name and "Started: fresh" ("" when none)
    bool renameRequest = false;     // "Change name..." was pressed
    bool startOverRequest = false;  // "Start over as a new Guardian" was pressed (the caller confirms first)
    int resolution = 0, mode = 0, rate = 0, guard = 0;
    // The mouse values as loaded: a change here beats what the F10 panel kept (d1video.json) for that value.
    std::string loadedLook, loadedAim;
    bool loadedInvert = false;
    char floorFps[kField] = "", lookSens[kField] = "", aimSens[kField] = "";
    bool showFps = false, towerNpcs = false, pcLayout = false, prompts = false, invertY = false, teleport = false, fps60 = false, startItems = false, autoReports = true, discord = true;
    std::map<std::string, std::string> keys;   // action id -> key name
    std::map<std::string, std::string> knobs;  // the file as read: keys the window does not own are kept
    int capturing = -1;                        // index into bindActions(), or -1
    std::string hint, pcInfo;
    float scroll = 0.0f;       // the page card's scroll (screen px)
    float contentH = 0.0f;     // the height the current page drew last frame (screen px)
} s;

std::wstring settingsPath() {
    const std::wstring appdata = d1lw::envVar(L"APPDATA");
    return appdata.empty() ? std::wstring() : appdata + L"\\d1reimagined\\launcher.env";
}
// The bindings are kept here, by the launcher; a session copies them into the emulator's input_config for its
// own length only (destiny_main.cpp), so the deployed emulator's files end every session unchanged.
std::wstring inputDir() {
    const std::wstring appdata = d1lw::envVar(L"APPDATA");
    return appdata.empty() ? std::wstring() : appdata + L"\\d1reimagined\\input";
}
std::wstring bindingsPath() { return inputDir() + L"\\d1-pc.ini"; }
std::wstring promptsPath() { return inputDir() + L"\\d1-kbm-prompts.ini"; }

void copyTo(char* box, const std::string& text) {
    std::snprintf(box, kField, "%s", text.c_str());
}

// Three short lines describing this PC, so the choices can be made against it.
std::string describePc() {
    std::wstring cpu;
    wchar_t name[128] = L"";
    DWORD size = sizeof name;
    if (RegGetValueW(HKEY_LOCAL_MACHINE, L"HARDWARE\\DESCRIPTION\\System\\CentralProcessor\\0", L"ProcessorNameString", RRF_RT_REG_SZ, nullptr, name,
                     &size) == ERROR_SUCCESS) {
        cpu = name;
        while (!cpu.empty() && cpu.back() == L' ') cpu.pop_back();
    }
    std::wstring gpus;
    DISPLAY_DEVICEW dev{};
    dev.cb = sizeof dev;
    std::vector<std::wstring> seen;
    for (DWORD i = 0; EnumDisplayDevicesW(nullptr, i, &dev, 0); ++i) {
        const std::wstring g = dev.DeviceString;
        if (g.empty() || std::find(seen.begin(), seen.end(), g) != seen.end()) continue;
        seen.push_back(g);
        gpus += (gpus.empty() ? L"" : L" + ") + g;
    }
    DEVMODEW mode{};
    mode.dmSize = sizeof mode;
    std::wstring display;
    if (EnumDisplaySettingsW(nullptr, ENUM_CURRENT_SETTINGS, &mode)) {
        display = std::to_wstring(mode.dmPelsWidth) + L" \x00D7 " + std::to_wstring(mode.dmPelsHeight) + L" at " + std::to_wstring(mode.dmDisplayFrequency) + L" Hz";
    }
    return narrow(cpu + L"\n" + gpus + L"\nDisplay: " + display);
}

void applyValues(const d1l::LauncherSettings& v) {
    s.resolution = 0;
    for (int i = 0; i < static_cast<int>(std::size(kResolutions)); ++i) {
        if (kResolutions[i].w == v.width && kResolutions[i].h == v.height) s.resolution = i;
    }
    s.mode = 0;
    for (int i = 0; i < static_cast<int>(std::size(kModes)); ++i) {
        if (v.fullscreen == kModes[i].knob) s.mode = i;
    }
    s.rate = 0;
    for (int i = 0; i < static_cast<int>(std::size(kRates)); ++i) {
        if (kRates[i] == v.fps) s.rate = i;
    }
    s.guard = std::clamp(v.guard, 0, 2);
    copyTo(s.floorFps, v.floorFps > 0 ? std::to_string(v.floorFps) : std::string());
    s.showFps = v.showFps;
    s.pcLayout = v.pcLayout;
    s.invertY = v.invertY;
    s.towerNpcs = v.towerNpcs;
    s.teleport = v.teleport;
    s.fps60 = v.fps60;
    s.startItems = v.startItems;
    s.autoReports = v.autoReports;
    s.discord = v.discord;
    s.prompts = v.kbmPrompts;
    copyTo(s.lookSens, v.lookSens);
    copyTo(s.aimSens, v.adsSens);
    s.loadedLook = v.lookSens;
    s.loadedAim = v.adsSens;
    s.loadedInvert = v.invertY;
}

void refreshAccountFields() {
    d1l::Account a;
    if (d1_hosted::loadAccountCache(a)) {
        s.guardian = a.name;
        s.started = d1l::accountStartText(a);
    } else {
        s.guardian.clear();
        s.started.clear();
    }
}

void load() {
    s.knobs = d1l::parseKnobs(d1lw::readFile(settingsPath()));
    applyValues(d1l::settingsFromKnobs(s.knobs));
    s.keys = d1l::parseBindings(inputDir().empty() ? std::string() : d1lw::readFile(bindingsPath()));
    s.pcInfo = describePc();
    s.tester = d1l_wizard::testerMode();
    if (s.tester) {
        const auto it = s.knobs.find(d1l::kKnobServers);
        s.servers = d1l::serversFor(it == s.knobs.end() ? std::string_view() : std::string_view(it->second), true) == d1l::Servers::Hosted ? 0 : 1;
        s.keyMasked = d1_hosted::keyState().masked;
        refreshAccountFields();
        s.firstDone = firstPlaythroughDone();
    }
}

// Writes the settings and the bindings. "" on success, else what to tell the player.
std::string save() {
    const std::string look = s.lookSens, aim = s.aimSens, floorText = s.floorFps;
    if (!d1l::validSensitivity(look) || !d1l::validSensitivity(aim)) {
        return "Mouse sensitivity must be a number above 0 (for example 1 or 0.6), or empty for the default.";
    }
    int floorFps = 0;
    if (!floorText.empty()) {
        char* end = nullptr;
        floorFps = static_cast<int>(std::strtol(floorText.c_str(), &end, 10));
        if (!end || *end != '\0' || floorFps < 10 || floorFps > 60) {
            return "The lowest frame rate must be a whole number from 10 to 60, or empty for the default (30).";
        }
    }
    const Resolution r = kResolutions[std::clamp(s.resolution, 0, static_cast<int>(std::size(kResolutions)) - 1)];
    d1l::LauncherSettings v;
    v.width = r.w;
    v.height = r.h;
    v.fullscreen = kModes[std::clamp(s.mode, 0, static_cast<int>(std::size(kModes)) - 1)].knob;
    v.fps = kRates[std::clamp(s.rate, 0, static_cast<int>(std::size(kRates)) - 1)];
    v.guard = std::clamp(s.guard, 0, 2);
    v.floorFps = floorFps;
    v.showFps = s.showFps;
    v.pcLayout = s.pcLayout;
    v.kbmPrompts = s.prompts;
    v.invertY = s.invertY;
    v.towerNpcs = s.towerNpcs;
    v.teleport = s.teleport;
    v.fps60 = s.fps60;
    v.startItems = s.startItems;
    v.autoReports = s.autoReports;
    v.discord = s.discord;
    v.lookSens = look;
    v.adsSens = aim;

    std::string problems;
    // The emulator uses the F10 panel's saved sensitivities and invert Y only when the knobs are unset, so a value changed
    // here must not be put back by d1video.json at the next start: the kept value is dropped.
    const bool dropLook = look != s.loadedLook, dropAim = aim != s.loadedAim, dropInvert = s.invertY != s.loadedInvert;
    if ((dropLook || dropAim || dropInvert) && !settingsPath().empty()) {
        const std::wstring base = settingsPath();
        const std::wstring keep = base.substr(0, base.find_last_of(L'\\')) + L"\\d1video.json";
        const std::string kept = d1lw::readFile(keep);
        if (!kept.empty()) {
            const std::string left = d1l::withoutMouseKeys(kept, dropLook, dropAim, dropInvert);
            if (left != kept && !d1l::writeDurable(std::filesystem::path(keep), left)) problems += "The F10 panel's kept values could not be updated.\n";
        }
    }
    s.loadedLook = look;
    s.loadedAim = aim;
    s.loadedInvert = s.invertY;
    // The knobs: what was in the file, with the ones this window owns replaced.
    std::map<std::string, std::string> knobs = s.knobs;
    for (const auto& [k, val] : d1l::settingsToKnobs(v)) knobs[k] = val;
    if (knobs.count("D1_DISCORD") && knobs["D1_DISCORD"].empty()) knobs.erase("D1_DISCORD");  // an empty line would read as "set" in the session script
    // "Default" frame rate writes no D1_FPS line: an empty one would unset the session profile's own default (60).
    if (v.fps < 0) knobs.erase("D1_FPS");
    // Which servers (a tester release only): written whichever is chosen, so the choice stays when a later release changes the default.
    if (s.tester) {
        knobs[d1l::kKnobServers] = d1l::serversKnobValue(s.servers == 0 ? d1l::Servers::Hosted : d1l::Servers::Local);
    }
    const std::wstring file = settingsPath();
    bool ok = !file.empty();
    if (ok) {
        d1lw::makeDirs(file.substr(0, file.find_last_of(L'\\')));
        ok = d1lw::writeFile(file, d1l::writeKnobs(knobs));
    }
    if (!ok) problems += "The settings file could not be written.\n";

    // The keys: kept here. A session copies them into the emulator's input_config and puts the originals back
    // at its end. Back at the defaults, the files here are removed so the session changes nothing.
    if (!inputDir().empty()) {
        if (s.keys == d1l::parseBindings("")) {
            DeleteFileW(bindingsPath().c_str());
            DeleteFileW(promptsPath().c_str());
        } else {
            d1lw::makeDirs(inputDir());
            if (!d1lw::writeFile(bindingsPath(), d1l::writeBindingsIni(s.keys)) || !d1lw::writeFile(promptsPath(), d1l::writePromptLabelsIni(s.keys))) {
                problems += "The key bindings could not be written.\n";
            }
        }
    }
    return problems;
}

void assignKey(const std::string& key) {
    const auto& actions = d1l::bindActions();
    const std::string id = actions[static_cast<size_t>(s.capturing)].id;
    // A key does one thing: the action that had this key takes the one being replaced.
    for (const auto& a : actions) {
        if (s.keys[a.id] == key && id != a.id) s.keys[a.id] = s.keys[id];
    }
    s.keys[id] = key;
}

constexpr const char* kKeysHint = "Click a key to change it, then press the new one.";

// --- drawing --------------------------------------------------------------------------------------------------
// Every page draws from its top-left corner `min` downwards and returns the y of the bottom of what it drew; the card scrolls when that is
// lower than the card (a short window, a long page), so no row ever spills out of it.

constexpr float kRowH = 52.0f, kLabelW = 178.0f;

// A labelled group of choice chips on one line. True when the choice changed. `rightEdge` (when given) gets the x after the last chip.
bool chipRow(const char* id, ImDrawList* dl, float x, float y, const char* label, const std::vector<std::string>& options, int& selected,
             int disabledOption = -1, float* rightEdge = nullptr) {
    const float h = S(kRowH), cy = y + h * 0.5f;
    drawTextMid(dl, fonts.inter600, ds::body - 1, x, cy, colour::text, label);
    float cx = x + S(kLabelW);
    bool changed = false;
    for (size_t i = 0; i < options.size(); ++i) {
        const float cw = std::max(S(64), textWidth(fonts.inter600, ds::bodySm, options[i].c_str()) + S(36));
        if (chip((std::string(id) + std::to_string(i)).c_str(), ImVec2(cx, cy - S(18)), ImVec2(cw, S(36)), options[i].c_str(), selected == static_cast<int>(i),
                 static_cast<int>(i) != disabledOption)) {
            selected = static_cast<int>(i);
            changed = true;
        }
        cx += cw + S(8);
    }
    if (rightEdge) *rightEdge = std::max(*rightEdge, cx - S(8));
    return changed;
}

// A labelled text field with a note beside it. `rightEdge` gets the x after the note.
void fieldRow(const char* id, ImDrawList* dl, float x, float y, const char* label, char* buffer, const char* note, const char* hint, float* rightEdge = nullptr) {
    const float h = S(kRowH), cy = y + h * 0.5f;
    drawTextMid(dl, fonts.inter600, ds::body - 1, x, cy, colour::text, label);
    const float fw = S(112);
    textField(id, ImVec2(x + S(kLabelW), cy - S(ds::medium) * 0.5f), fw, buffer, kField, true, false, hint);
    drawTextMid(dl, fonts.inter400, ds::caption, x + S(kLabelW) + fw + S(14), cy, colour::muted, note);
    if (rightEdge) *rightEdge = std::max(*rightEdge, x + S(kLabelW) + fw + S(14) + textWidth(fonts.inter400, ds::caption, note));
}

// A value shown in a box shaped like a field but not one to type in (the saved key, the Guardian's name). It says so: the hand cursor and the
// border on hover show it is pressed, and pressing it does what the button beside it does (opens the box that changes the value).
bool valueBox(const char* id, ImVec2 pos, float width, const char* text, bool enabled) {
    const float h = S(ds::medium);
    ImGui::SetCursorScreenPos(pos);
    const bool clicked = ImGui::InvisibleButton(id, ImVec2(width, h));
    const bool hovered = ImGui::IsItemHovered() && enabled;
    if (hovered) ImGui::SetMouseCursor(ImGuiMouseCursor_Hand);
    ImDrawList* dl = ImGui::GetWindowDrawList();
    const ImVec2 max(pos.x + width, pos.y + h);
    dl->AddRectFilled(pos, max, rgba(255, 255, 255, hovered ? 0.10f : 0.07f), S(ds::rInput));
    dl->AddRect(pos, max, hovered ? colour::borderStrong : rgba(255, 255, 255, 0.18f), S(ds::rInput), 0, S(1));
    const std::string shown = clipText(fonts.inter400, ds::body, text, width - S(32));
    drawTextMid(dl, fonts.inter400, ds::body, pos.x + S(16), pos.y + h * 0.5f, colour::secondary, shown.c_str());
    return clicked && enabled;
}

// The text under the choices of the Display tab (what the PC is, what the choices mean), as one block of `w` screen px at (x, y).
// Returns the y after it.
float displayNotes(ImDrawList* dl, float x, float y, float w) {
    const float cardH = S(120);
    drawPanel(dl, ImVec2(x, y), ImVec2(x + w, y + cardH), S(ds::rInput), 0.04f);
    drawText(dl, fonts.inter600, 11.5f, ImVec2(x + S(16), y + S(14)), colour::gold, "THIS PC");
    std::vector<std::string> lines = wrapText(fonts.inter400, ds::caption, s.pcInfo.c_str(), w - S(32));
    float ly = y + S(38);
    for (size_t i = 0; i < lines.size() && i < 4; ++i) {
        drawTextClipped(dl, fonts.inter400, ds::caption, ImVec2(x + S(16), ly), colour::secondary, lines[i].c_str(), w - S(32));
        ly += S(19);
    }
    y += cardH + S(16);
    return y + drawParagraph(dl, fonts.inter400, ds::caption, ImVec2(x, y), colour::muted,
                             "The game was made for 30 fps. A higher target uses the emulator's engine clock: \"Quick guard\" is recommended if the "
                             "game runs in slow motion below your target, and \"Keep game speed\" keeps game time at real time. 1920 \xC3\x97 1080 is "
                             "recommended; higher render sizes can misalign the Director UI and switch on the emulator's D1 Video controls. Everything "
                             "applies at the next start.",
                             w, Align::Left, 1.45f);
}

float displayPage(ImDrawList* dl, ImVec2 min, ImVec2 max) {
    const float pad = S(28), x = min.x + pad;
    float y = min.y + S(12);
    std::vector<std::string> sizes, modes, rates, guards;
    for (const Resolution& r : kResolutions) sizes.push_back(r.label);
    for (const Mode& m : kModes) modes.push_back(m.label);
    for (const int r : kRates) rates.push_back(r < 0 ? "Default" : r == 0 ? "Uncapped" : std::to_string(r));
    for (const char* g : kGuards) guards.push_back(g);
    float right = x + S(480);  // how far right the rows reach: the toggles' width, or a longer row of chips
    chipRow("##res", dl, x, y, "Render size", sizes, s.resolution, -1, &right);
    y += S(kRowH);
    chipRow("##mode", dl, x, y, "Window mode", modes, s.mode, -1, &right);
    y += S(kRowH);
    chipRow("##rate", dl, x, y, "Frame rate target", rates, s.rate, -1, &right);
    y += S(kRowH);
    chipRow("##guard", dl, x, y, "Keep game speed", guards, s.guard, -1, &right);
    y += S(kRowH);
    fieldRow("##floor", dl, x, y, "Lowest frame rate", s.floorFps, "10 to 60. Empty uses 30.", "30", &right);
    y += S(kRowH);
    const float rowW = S(480);
    struct Toggle {
        const char* id;
        const char* label;
        const char* hint;
        bool* value;
    };
    const Toggle toggles[] = {{"##showfps", "Show the frame rate", "A counter in the corner of the game", &s.showFps},
                              {"##discord", "Show what I'm playing in Discord",
                               "Discord rich presence: \"Playing Project Tiger\" with where you are (In orbit, The Tower, a mission). Discord's own activity sharing must be on too.",
                               &s.discord},
                              {"##towernpcs", "Tower characters (experimental)", "Places the characters of all three Tower areas", &s.towerNpcs},
                              {"##fps60", "Frame rate above 30 (experimental)",
                               "Uses the 60 Hz game clock so the in-game frame-rate setting can go above 30. Known issue: a crash in the first mission between the Breach and the Divide (#662).",
                               &s.fps60},
                              {"##startitems", "Start the item manager with the launcher",
                               "On This PC, when the Items button is available, the item manager starts and opens in your browser each time the launcher starts.",
                               &s.startItems},
                              {"##teleport", "F10 test teleport (testing only)",
                               "Adds a Teleport forward button to the in-game F10 panel, for getting past stuck doors and checking load zones. Testing only.", &s.teleport}};
    for (const Toggle& t : toggles) {
        toggle(t.id, ImVec2(x, y), rowW, t.label, t.hint, *t.value);
        y += toggleHeight(t.hint, rowW) + S(4);
    }

    // This PC and what the choices mean: beside the rows when there is room to the right of the longest of them, else below them.
    const float cx = right + S(32), cw = max.x - pad - cx;
    if (cw >= S(260)) {
        const float bottom = displayNotes(dl, cx, min.y + S(20), cw);
        return std::max(y, bottom);
    }
    return displayNotes(dl, x, y + S(8), std::min(max.x - pad - x, S(760)));
}

float controlsPage(ImDrawList* dl, ImVec2 min, ImVec2 max) {
    const float pad = S(28), x = min.x + pad;
    float y = min.y + S(12);
    const float rowW = S(480);
    toggle("##pc", ImVec2(x, y), rowW, "The PC layout", "Keys, mouse look and the mouse in menus", s.pcLayout);
    y += toggleHeight("x", rowW) + S(4);
    toggle("##prompts", ImVec2(x, y), rowW, "Keyboard keys in the game's prompts", "Experimental: shows your keys instead of pad buttons", s.prompts);
    y += toggleHeight("x", rowW) + S(4);
    toggle("##invert", ImVec2(x, y), rowW, "Invert vertical look", nullptr, s.invertY);
    y += toggleHeight(nullptr, rowW) + S(8);
    fieldRow("##look", dl, x, y, "Look sensitivity", s.lookSens, "Empty uses the default.", "1");
    y += S(kRowH);
    fieldRow("##aim", dl, x, y, "Aim sensitivity", s.aimSens, "Empty uses the default.", "1");
    y += S(kRowH);
    const char* note =
        "With the PC layout on, the mouse looks, fires and aims, and Esc opens the game's menu. Change the keys on the Keys tab. "
        "Sensitivity is a number above 0 (for example 1 or 0.6).";
    const float cx = x + S(660), cw = max.x - pad - cx;
    if (cw >= S(260)) {
        return std::max(y, min.y + S(20) + drawParagraph(dl, fonts.inter400, ds::caption, ImVec2(cx, min.y + S(20)), colour::muted, note, cw, Align::Left, 1.45f));
    }
    return y + S(8) + drawParagraph(dl, fonts.inter400, ds::caption, ImVec2(x, y + S(8)), colour::muted, note, std::min(max.x - pad - x, S(760)), Align::Left, 1.45f);
}

float keysPage(ImDrawList* dl, ImVec2 min, ImVec2 max) {
    const float pad = S(28);
    const auto& actions = d1l::bindActions();
    const int perCol = static_cast<int>((actions.size() + 1) / 2);
    const float colW = (max.x - min.x - 2 * pad - S(40)) * 0.5f, rowH = S(48);
    for (size_t i = 0; i < actions.size(); ++i) {
        const int col = static_cast<int>(i) / perCol, row = static_cast<int>(i) % perCol;
        const float x = min.x + pad + static_cast<float>(col) * (colW + S(40)), y = min.y + S(10) + static_cast<float>(row) * rowH, cy = y + rowH * 0.5f;
        drawTextMid(dl, fonts.inter600, ds::body - 1, x, cy, colour::text, actions[i].label);
        const bool waiting = static_cast<int>(i) == s.capturing;
        const std::string key = waiting ? "Press a key\xE2\x80\xA6" : d1l::keyLabel(s.keys[actions[i].id]);
        const float kw = S(170);
        if (chip((std::string("##key") + std::to_string(i)).c_str(), ImVec2(x + colW - kw, cy - S(18)), ImVec2(kw, S(36)), key.c_str(), waiting)) {
            s.capturing = static_cast<int>(i);
            s.hint = "Press the key for this action. Esc cancels.";
        }
    }
    return min.y + S(10) + static_cast<float>(perCol) * rowH;
}

// Servers (a tester release only): where the game's servers are, and the tester key.
float serversPage(ImDrawList* dl, ImVec2 min, ImVec2) {
    const float pad = S(28), x = min.x + pad;
    float y = min.y + S(12);
    const bool wine = d1_hosted::underWine();  // Linux: This PC cannot run, so its chip is off and the line says why
    chipRow("##servers", dl, x, y, "Servers", {"Our servers (recommended)", "This PC"}, s.servers, wine ? 1 : -1);
    y += S(kRowH) + S(8);
    drawTextMid(dl, fonts.inter400, ds::caption, x + S(kLabelW), y, colour::muted,
                wine ? d1l::kThisPcNeedsWindows : "\"This PC\" needs the one-time network setup and prepared game data.");
    y += S(44);
    // The key: its masked text, and the button that opens the key box. The box is a value, not a field (valueBox): pressing it opens the key box too.
    const float h = S(kRowH), cy = y + h * 0.5f;
    drawTextMid(dl, fonts.inter600, ds::body - 1, x, cy, colour::text, "Tester key");
    const std::string shown = s.keyMasked.empty() ? std::string("No key saved yet") : s.keyMasked;
    const float fx = x + S(kLabelW), fw = S(420);
    const bool keyBoxPressed = valueBox("##keyshown", ImVec2(fx, cy - S(ds::medium) * 0.5f), fw, shown.c_str(), true);
    if ((button("##changekey", ImVec2(fx + fw + S(12), cy - S(ds::medium) * 0.5f), ImVec2(S(140), S(ds::medium)), s.keyMasked.empty() ? "Add key" : "Change key",
                ButtonKind::Outline).pressed || keyBoxPressed) && !s.preview) {
        s.keyRequest = true;
    }
    y += S(kRowH);
    if (s.servers == 0) {  // the Guardian of our servers: the name (read only here) and the button that opens the dialog
        const float gcy = y + h * 0.5f;
        drawTextMid(dl, fonts.inter600, ds::body - 1, x, gcy, colour::text, "Guardian");
        const bool nameBoxPressed =
            valueBox("##guardianshown", ImVec2(fx, gcy - S(ds::medium) * 0.5f), fw, s.guardian.empty() ? "Not chosen yet" : s.guardian.c_str(), !s.guardian.empty());
        if ((button("##renameguardian", ImVec2(fx + fw + S(12), gcy - S(ds::medium) * 0.5f), ImVec2(S(140), S(ds::medium)), "Change name\xE2\x80\xA6",
                    ButtonKind::Outline, !s.guardian.empty()).pressed || nameBoxPressed) && !s.preview) {
            s.renameRequest = true;
        }
        const std::string note = !s.started.empty() ? s.started : std::string("You choose a name the first time you play on our servers.");
        drawTextMid(dl, fonts.inter400, ds::caption, fx, gcy + S(36), colour::muted, note.c_str());
        y += S(kRowH) + S(16);
    }
    // The first story: until it has been through, Play starts A Guardian Rises (then the Tower); after that Play goes to character select and Orbit.
    {
        const float scy = y + h * 0.5f;
        drawTextMid(dl, fonts.inter600, ds::body - 1, x, scy, colour::text, "First story");
        if (button("##startover", ImVec2(fx, scy - S(ds::medium) * 0.5f), ImVec2(S(250), S(ds::medium)), "Start over as a new Guardian", ButtonKind::Outline, s.firstDone).pressed &&
            !s.preview) {
            s.startOverRequest = true;
        }
        drawTextMid(dl, fonts.inter400, ds::caption, fx, scy + S(36), colour::muted,
                    s.firstDone ? "The next Play is a first playthrough again: A Guardian Rises, then the Tower."
                                : "Your first Play is A Guardian Rises, then the Tower. After that, Play goes to Orbit.");
        y += S(kRowH) + S(16);
    }
    // The tester terms: accepting them turns on the play trace and the automatic reports; withdrawing turns both off (Play is never locked).
    // "Automatic reports" is a separate switch: off, nothing is sent by itself (the play trace is still recorded while the terms are accepted). Read opens them, with Accept when they are not accepted. The caller confirms a withdraw (takeTermsWithdrawRequest).
    {
        const float tcy = y + h * 0.5f;
        drawTextMid(dl, fonts.inter600, ds::body - 1, x, tcy, colour::text, "Tester terms");
        const float bw = S(140), bh = S(ds::medium), by = tcy - bh * 0.5f;
        if (button("##readterms", ImVec2(fx, by), ImVec2(bw, bh), "Read", ButtonKind::Outline).pressed && !s.preview) s.termsReadRequest = true;
        if (button("##withdrawterms", ImVec2(fx + bw + S(12), by), ImVec2(bw, bh), "Withdraw", ButtonKind::Outline, termsAcceptedNow).pressed && !s.preview) {
            s.termsWithdrawRequest = true;
        }
        const std::string note = termsAcceptedNow ? "Accepted (version " + termsVersionNow + "). Play traces are on, and automatic reports unless switched off below."
                                                  : std::string(d1l::kTermsNotAcceptedLine);
        drawTextMid(dl, fonts.inter400, ds::caption, fx, tcy + S(36), colour::muted, note.c_str());
        y += S(kRowH) + S(16);
    }
    // Automatic reports: on while the terms are accepted unless switched off here. Manual Send works either way.
    const char* const autoHint = "Sends a redacted report (with the play trace) when a start fails, the game crashes, or a session ends. Only while the tester terms are accepted. Send report\xE2\x80\xA6 on the home screen always works.";
    toggle("##autoreports", ImVec2(x, y), S(620), "Automatic reports", autoHint, s.autoReports, termsAcceptedNow);
    y += toggleHeight(autoHint, S(620)) + S(8);
    return y + S(4);
}

}  // namespace

namespace {
std::wstring firstPlaythroughFile() {
    const std::wstring appdata = d1lw::envVar(L"APPDATA");
    return appdata.empty() ? std::wstring() : appdata + L"\\d1reimagined\\first-playthrough.txt";
}
}  // namespace

bool firstPlaythroughDone() {
    const std::wstring file = firstPlaythroughFile();
    return !file.empty() && d1l::firstPlaythroughDone(d1lw::readFile(file));
}

void markFirstPlaythrough() {
    const std::wstring file = firstPlaythroughFile();
    if (file.empty()) return;
    SYSTEMTIME t;
    GetLocalTime(&t);
    d1lw::makeDirs(file.substr(0, file.find_last_of(L'\\')));
    d1lw::writeFile(file, d1l::firstPlaythroughText(t.wYear, t.wMonth, t.wDay));  // best effort: a failure only means the first story is offered once more
}

void clearFirstPlaythrough() {
    const std::wstring file = firstPlaythroughFile();
    if (!file.empty()) DeleteFileW(file.c_str());
    s.firstDone = false;
}

bool takeStartOverRequest() {
    const bool asked = s.startOverRequest;
    s.startOverRequest = false;
    return asked;
}

std::string savedGuardianName() {
    d1l::Account a;
    return d1_hosted::loadAccountCache(a) ? a.name : std::string();
}

bool takeRenameRequest() {
    const bool asked = s.renameRequest;
    s.renameRequest = false;
    return asked;
}

std::string guardianName() { return s.guardian; }

void refreshAccount() { refreshAccountFields(); }

void setTermsStatus(bool accepted, const std::string& version) {
    termsAcceptedNow = accepted;
    termsVersionNow = version;
}

bool takeTermsReadRequest() {
    const bool asked = s.termsReadRequest;
    s.termsReadRequest = false;
    return asked;
}

bool takeTermsWithdrawRequest() {
    const bool asked = s.termsWithdrawRequest;
    s.termsWithdrawRequest = false;
    return asked;
}

bool takeKeyRequest() {
    const bool asked = s.keyRequest;
    s.keyRequest = false;
    return asked;
}

bool isOpen() { return s.open; }

void open() {
    if (s.open) return;
    s = State{};
    s.open = true;
    s.hint = kKeysHint;
    load();
}

void preview(int tab, int capturing, bool scrolledToEnd) {
    s = State{};
    s.open = true;
    s.preview = true;
    s.tab = tab;
    s.hint = kKeysHint;
    applyValues(d1l::LauncherSettings{});
    s.keys = d1l::parseBindings("");
    if (tab == 3) {  // the Servers tab, with a made-up key
        s.tester = true;
        s.keyMasked = d1l::maskKey("d1t_ABCDEFGHJKMNPQRSTVWXYZ0123456789");
        s.guardian = "SampleGuardian";
        s.started = "Started: fresh";
        s.firstDone = true;
        setTermsStatus(true, "2026-12-11");  // a made-up accepted state
    }
    s.pcInfo = "Sample CPU, 8 cores\nSample graphics card\nDisplay: 1920 \xC3\x97 1080 at 60 Hz";
    s.capturing = capturing;
    if (scrolledToEnd) s.scroll = 100000.0f;  // clamped to the end by draw()
    if (capturing >= 0) s.hint = "Press the key for this action. Esc cancels.";
}

bool preTranslate(const MSG& msg) {
    if (!s.open || s.capturing < 0) return false;
    if (msg.message != WM_KEYDOWN && msg.message != WM_SYSKEYDOWN) return false;
    const bool extended = (msg.lParam & (1 << 24)) != 0;
    unsigned vk = static_cast<unsigned>(msg.wParam);
    if (vk == VK_SHIFT) vk = MapVirtualKeyW((msg.lParam >> 16) & 0xFF, MAPVK_VSC_TO_VK_EX);  // left or right
    if (vk == VK_ESCAPE) {
        s.capturing = -1;
        s.hint = kKeysHint;
    } else {
        const std::string key = d1l::keyNameFromVirtualKey(vk, extended);
        if (key.empty()) {
            s.hint = "That key cannot be used (Esc, the function keys, Delete, keypad + and - and the mouse are reserved). Press another.";
            return true;
        }
        assignKey(key);
        s.capturing = -1;
        s.hint = kKeysHint;
    }
    return true;
}

bool draw(ImVec2 size) {
    ImDrawList* dl = ImGui::GetWindowDrawList();
    const float x0 = S(ds::margin), top = S(34), right = size.x - x0;
    float y = top;

    // Header: the mark and the kicker, the title, one line of what this is.
    const float headCy = top + S(15);
    drawMark(dl, ImVec2(x0, top), S(30));
    drawSpaced(dl, fonts.inter600, 12, ImVec2(x0 + S(30 + 14), headCy - capMid(fonts.inter600, 12)), colour::gold, "SETTINGS", 2.4f);
    y += S(30 + 22);
    y += drawText(dl, fonts.sg700, ds::title, ImVec2(x0, y), colour::text, "Settings") + S(2);
    drawTextMid(dl, fonts.inter400, ds::body - 1, x0, y + S(12), colour::muted, "They apply the next time you start the game.");
    y += S(36);

    // Tabs.
    static const char* const kTabs[4] = {"Display", "Controls", "Keys", "Servers"};
    float tx = x0;
    for (int i = 0; i < (s.tester ? 4 : 3); ++i) {
        const float tw = std::max(S(104), textWidth(fonts.inter600, ds::bodySm, kTabs[i]) + S(44));
        if (chip((std::string("##tab") + std::to_string(i)).c_str(), ImVec2(tx, y), ImVec2(tw, S(ds::compact)), kTabs[i], s.tab == i)) {
            s.tab = i;
            s.scroll = 0.0f;
            s.contentH = 0.0f;
            s.capturing = -1;
            s.hint = kKeysHint;
        }
        tx += tw + S(8);
    }
    y += S(ds::compact) + S(16);

    // The page.
    const float barH = S(ds::large), barY = size.y - top - barH;
    const ImVec2 pmin(x0, y), pmax(right, barY - S(18));
    drawPanel(dl, pmin, pmax, S(ds::rPanel));
    {
        // The page is drawn from the card's top, moved up by the scroll, and clipped to the card: a page longer than the card (a short window)
        // scrolls with the wheel instead of spilling past the border into the Save row. Its height is known after it is drawn, so the scroll
        // limit is the one of the last frame.
        const ImVec2 vmin(pmin.x, pmin.y + S(4)), vmax(pmax.x, pmax.y - S(4));
        const float view = vmax.y - vmin.y;
        const auto page = [&](ImVec2 origin) {
            if (s.tab == 0) return displayPage(dl, origin, pmax);
            if (s.tab == 1) return controlsPage(dl, origin, pmax);
            if (s.tab == 3 && s.tester) return serversPage(dl, origin, pmax);
            return keysPage(dl, origin, pmax);
        };
        if (s.contentH <= 0.0f) {  // the first frame of a page: measured once with nothing visible (under its own ids), so the limit is right from the start
            ImGui::PushID("measure");
            ImGui::PushClipRect(vmin, vmin, false);
            s.contentH = page(ImVec2(pmin.x, pmin.y)) - pmin.y + S(8);
            ImGui::PopClipRect();
            ImGui::PopID();
        }
        const float maxScroll = std::max(0.0f, s.contentH - view);
        const ImGuiIO& wio = ImGui::GetIO();
        if (!modalOpen() && wio.MousePos.x >= pmin.x && wio.MousePos.x <= pmax.x && wio.MousePos.y >= pmin.y && wio.MousePos.y <= pmax.y) {
            s.scroll -= wio.MouseWheel * S(48);
        }
        if (s.contentH > 0.0f) s.scroll = std::clamp(s.scroll, 0.0f, maxScroll);  // (the first frame of a page does not know its height yet)
        ImGui::PushClipRect(vmin, vmax, true);
        const ImVec2 origin(pmin.x, pmin.y - s.scroll);
        const float bottom = page(origin);
        ImGui::PopClipRect();
        s.contentH = bottom - origin.y + S(8);
        if (maxScroll > 0.0f) {  // the scroll thumb, at the card's right edge
            const float th = std::max(S(28), view * view / s.contentH);
            const float ty = vmin.y + (view - th) * (s.scroll / maxScroll);
            dl->AddRectFilled(ImVec2(pmax.x - S(12), ty), ImVec2(pmax.x - S(6), ty + th), rgba(255, 255, 255, 0.4f), S(3));
        }
    }

    // The bar: Reset keys at the left of the Keys tab, Cancel and Save at the right.
    bool closeIt = false, saveIt = false;
    const float bw = S(124);
    if (s.tab == 2 && button("##resetkeys", ImVec2(x0, barY), ImVec2(S(150), barH), "Reset keys", ButtonKind::Outline).pressed) {
        s.keys = d1l::parseBindings("");
        s.capturing = -1;
        s.hint = kKeysHint;
    }
    if (s.tab == 2) {  // what to do, or what is being waited for, between Reset keys and the buttons
        const float hx = x0 + S(150) + S(20), hw = right - 2 * bw - S(12) - S(20) - hx;
        drawParagraph(dl, fonts.inter400, ds::caption, ImVec2(hx, barY + (barH - paragraphHeight(fonts.inter400, ds::caption, s.hint.c_str(), hw, 1.4f)) * 0.5f),
                      s.capturing >= 0 ? colour::gold : colour::muted, s.hint.c_str(), hw, Align::Left, 1.4f);
    }
    if (button("##save", ImVec2(right - bw, barY), ImVec2(bw, barH), "Save", ButtonKind::Primary).pressed) saveIt = true;
    if (button("##cancel", ImVec2(right - 2 * bw - S(12), barY), ImVec2(bw, barH), "Cancel", ButtonKind::Outline).pressed) closeIt = true;

    ImGuiIO& io = ImGui::GetIO();
    if (ImGui::IsKeyPressed(ImGuiKey_Escape, false) && !io.WantTextInput && s.capturing < 0 && !modalOpen()) closeIt = true;
    if (saveIt && !s.preview) {
        const std::string problem = save();
        if (!problem.empty()) {
            modalShow("Settings not saved", problem, {{"OK", 1, true}}, ModalKind::Problem);
            saveIt = false;
        }
    }
    if (saveIt || closeIt) s.open = false;
    return s.capturing >= 0 || io.WantTextInput;
}

}  // namespace d1l_settings

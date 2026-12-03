// SPDX-FileCopyrightText: Copyright 2026 xpbeats00-sudo (Platinum Banner)
// SPDX-License-Identifier: GPL-2.0-or-later
#include "d1l/bindings.h"

#include <algorithm>
#include <cctype>

namespace d1l {
namespace {

std::string_view trimView(std::string_view s) {
    while (!s.empty() && (s.front() == ' ' || s.front() == '\t' || s.front() == '\r')) s.remove_prefix(1);
    while (!s.empty() && (s.back() == ' ' || s.back() == '\t' || s.back() == '\r')) s.remove_suffix(1);
    return s;
}

struct Named {
    const char* name;
    const char* label;
};
const Named kLabels[] = {
    {"lshift", "Left Shift"}, {"rshift", "Right Shift"}, {"lctrl", "Left Ctrl"},   {"rctrl", "Right Ctrl"},
    {"lalt", "Left Alt"},     {"ralt", "Right Alt"},     {"space", "Space"},       {"tab", "Tab"},
    {"enter", "Enter"},       {"capslock", "Caps Lock"}, {"backspace", "Backspace"}, {"delete", "Delete"},
    {"insert", "Insert"},     {"home", "Home"},          {"end", "End"},           {"pgup", "Page Up"},
    {"pgdown", "Page Down"},  {"up", "Up"},              {"down", "Down"},         {"left", "Left"},
    {"right", "Right"},       {"grave", "`"},            {"minus", "-"},           {"equals", "="},
    {"lbracket", "["},        {"rbracket", "]"},         {"backslash", "\\"},      {"semicolon", ";"},
    {"apostrophe", "'"},      {"comma", ","},            {"period", "."},          {"slash", "/"},
    {"kpenter", "Numpad Enter"}, {"kpplus", "Numpad +"}, {"kpminus", "Numpad -"},  {"kpasterisk", "Numpad *"},
    {"kpslash", "Numpad /"},  {"kpperiod", "Numpad ."},
};

// Fixed extras of the layout: {control, key, comment}.
struct Extra {
    const char* control;
    const char* key;
};
const Extra kExtras[] = {
    {"triangle", "2"},        {"triangle", "grave"}, {"triangle", "mousewheelup"}, {"triangle", "mousewheeldown"},
    {"touchpad_center", "m"}, {"cross", "enter"},    {"pad_up", "up"},             {"pad_down", "down"},
    {"pad_left", "left"},     {"pad_right", "right"}, {"triangle", "kp8"},         {"circle", "kp6"},
    {"cross", "kp2"},         {"square", "kp4"},
};

}  // namespace

const std::vector<BindAction>& bindActions() {
    static const std::vector<BindAction> actions = {
        {"forward", "Move forward", "w", "axis_left_y_minus", nullptr},
        {"back", "Move back", "s", "axis_left_y_plus", nullptr},
        {"left", "Move left", "a", "axis_left_x_minus", nullptr},
        {"right", "Move right", "d", "axis_left_x_plus", nullptr},
        {"jump", "Jump", "space", "cross", nullptr},
        {"sprint", "Sprint", "lshift", "l3", nullptr},
        {"crouch", "Crouch", "lctrl", "circle", nullptr},
        {"reload", "Reload", "r", "square", nullptr},
        {"interact", "Interact (hold)", "e", "square", nullptr},
        {"melee", "Melee", "c", "r1", nullptr},
        {"grenade", "Grenade", "q", "l1", nullptr},
        {"super", "Super", "f", "l1", "r1"},
        {"switch", "Switch weapon", "1", "triangle", nullptr},
        {"heavy", "Heavy weapon (hold)", "3", "triangle", nullptr},
        {"character", "Character screen", "i", "options", nullptr},
        {"ghost", "Ghost / Director", "tab", "touchpad_center", nullptr},
    };
    return actions;
}

std::map<std::string, std::string> parseBindings(std::string_view ini) {
    std::map<std::string, std::string> keys;
    for (const BindAction& a : bindActions()) keys[a.id] = a.defaultKey;
    std::size_t pos = 0;
    while (pos < ini.size()) {
        std::size_t end = ini.find('\n', pos);
        if (end == std::string_view::npos) end = ini.size();
        const std::string_view line = ini.substr(pos, end - pos);
        pos = end + 1;
        const std::size_t tag = line.find("# d1l:");
        const std::size_t eq = line.find('=');
        if (tag == std::string_view::npos || eq == std::string_view::npos || eq > tag) continue;
        const std::string id(trimView(line.substr(tag + 6)));
        const std::string key(trimView(line.substr(eq + 1, tag - eq - 1)));
        if (keys.count(id) && !key.empty()) keys[id] = key;
    }
    return keys;
}

std::string writeBindingsIni(const std::map<std::string, std::string>& keys) {
    std::string out =
        "# Destiny PC key bindings. Written by Destiny.exe (Settings); change them there.\n"
        "# Format: <controller control> = <key>. The mouse (look, fire, aim, menu clicks) and Esc are\n"
        "# handled by the game layer, not here. F8 reloads this file in game.\n\n";
    std::vector<std::string> used;
    for (const BindAction& a : bindActions()) {
        const auto it = keys.find(a.id);
        const std::string key = it != keys.end() && !it->second.empty() ? it->second : a.defaultKey;
        used.push_back(key);
        out += std::string(a.control) + " = " + key + "    # d1l:" + a.id + "\n";
        if (a.control2) out += std::string(a.control2) + " = " + key + "    # d1l:" + a.id + "\n";
    }
    out += "\n# Fixed extras of the layout (left out when a binding above uses the key)\n";
    for (const Extra& e : kExtras) {
        if (std::find(used.begin(), used.end(), e.key) != used.end()) continue;
        out += std::string(e.control) + " = " + e.key + "\n";
    }
    out +=
        "\n# Controller: any gamepad keeps working beside the keyboard\n"
        "triangle = triangle\ncross = cross\nsquare = square\ncircle = circle\n"
        "l1 = l1\nl2 = l2\nl3 = l3\nr1 = r1\nr2 = r2\nr3 = r3\noptions = options\ntouchpad_center = back\n"
        "pad_up = pad_up\npad_down = pad_down\npad_left = pad_left\npad_right = pad_right\n"
        "axis_left_x = axis_left_x\naxis_left_y = axis_left_y\naxis_right_x = axis_right_x\naxis_right_y = axis_right_y\n\n"
        "analog_deadzone = leftjoystick, 5, 127\nanalog_deadzone = rightjoystick, 5, 127\n"
        "analog_deadzone = l2, 5, 127\nanalog_deadzone = r2, 5, 127\n\n"
        "override_controller_color = false, 0, 0, 255\n";
    return out;
}

std::string writePromptLabelsIni(const std::map<std::string, std::string>& keys) {
    const auto key = [&](const char* id) {
        const auto it = keys.find(id);
        std::string label = keyLabel(it != keys.end() && !it->second.empty() ? it->second : "");
        // The game layer shows printable ASCII only; anything else leaves the icon alone.
        for (char c : label) {
            if (c < 0x20 || c > 0x7E || c == '[' || c == ']') return std::string{};
        }
        return label;
    };
    // Icon codes measured on build 56578 (Settings > Button Layout names each control). Cross and
    // circle stay Enter and Esc: that is what they are in every menu, where most prompts appear.
    std::string out =
        "# Keyboard labels for the game's button icons. Written by Destiny.exe (Settings) from the\n"
        "# key bindings; an empty value leaves that icon as the game draws it.\n"
        "E000=Enter\nE001=Esc\n";
    out += "E002=" + key("reload") + "\n";     // square
    out += "E003=" + key("switch") + "\n";     // triangle
    out += "E006=LMB\nE007=RMB\n";             // R2 fire, L2 aim: the mouse buttons in play
    out += "E008=" + key("grenade") + "\n";    // L1
    out += "E009=" + key("melee") + "\n";      // R1
    out += "E018=" + key("character") + "\n";  // Options
    return out;
}

std::string keyNameFromVirtualKey(unsigned vk, bool extended) {
    if (vk >= 'A' && vk <= 'Z') return std::string(1, static_cast<char>(vk - 'A' + 'a'));
    if (vk >= '0' && vk <= '9') return std::string(1, static_cast<char>(vk));
    if (vk >= 0x60 && vk <= 0x69) return "kp" + std::to_string(vk - 0x60);  // VK_NUMPAD0..9
    // The emulator's own hotkeys are F2-F12, Delete and keypad +/- (d1/PC-CONTROLS.md); F4 even signs
    // the player out. The layout leaves them free, so they cannot be bound here.
    switch (vk) {
    case 0x20: return "space";
    case 0x09: return "tab";
    case 0x0D: return extended ? "kpenter" : "enter";
    case 0x08: return "backspace";
    case 0x14: return "capslock";
    case 0x10: case 0xA0: return "lshift";
    case 0xA1: return "rshift";
    case 0x11: return extended ? "rctrl" : "lctrl";
    case 0xA2: return "lctrl";
    case 0xA3: return "rctrl";
    case 0x12: return extended ? "ralt" : "lalt";
    case 0xA4: return "lalt";
    case 0xA5: return "ralt";
    case 0x2D: return "insert";
    case 0x24: return "home";
    case 0x23: return "end";
    case 0x21: return "pgup";
    case 0x22: return "pgdown";
    case 0x26: return "up";
    case 0x28: return "down";
    case 0x25: return "left";
    case 0x27: return "right";
    case 0xC0: return "grave";
    case 0xBD: return "minus";
    case 0xBB: return "equals";
    case 0xDB: return "lbracket";
    case 0xDD: return "rbracket";
    case 0xDC: return "backslash";
    case 0xBA: return "semicolon";
    case 0xDE: return "apostrophe";
    case 0xBC: return "comma";
    case 0xBE: return "period";
    case 0xBF: return "slash";
    case 0x6A: return "kpasterisk";
    case 0x6F: return "kpslash";
    case 0x6E: return "kpperiod";
    default: return {};
    }
}

std::string keyLabel(std::string_view keyName) {
    for (const Named& n : kLabels) {
        if (keyName == n.name) return n.label;
    }
    if (keyName.size() > 2 && keyName.substr(0, 2) == "kp") return "Numpad " + std::string(keyName.substr(2));
    std::string s(keyName);
    for (char& c : s) c = static_cast<char>(std::toupper(static_cast<unsigned char>(c)));
    return s;
}

}  // namespace d1l

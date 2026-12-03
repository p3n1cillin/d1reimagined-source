// SPDX-FileCopyrightText: Copyright 2026 xpbeats00-sudo (Platinum Banner)
// SPDX-License-Identifier: GPL-2.0-or-later
// D1 Reimagined launcher - keyboard bindings for the PC layout (portable, unit tested).
// The fork reads user\input_config\d1-pc.ini: lines "<pad control> = <key name>". This module
// owns the list of game actions, writes that file from a key per action, and reads it back.
#pragma once

#include <map>
#include <string>
#include <string_view>
#include <vector>

namespace d1l {

struct BindAction {
    const char* id;          // stable name, stored in the file as a "# d1l:<id>" tag
    const char* label;       // shown to the player
    const char* defaultKey;  // the fork's key name, e.g. "lshift"
    // The pad controls this action presses (one or two, e.g. the super is L1 + R1).
    const char* control;
    const char* control2;
};

const std::vector<BindAction>& bindActions();

// action id -> key name. Actions the text does not tag get their default key.
std::map<std::string, std::string> parseBindings(std::string_view ini);

// The whole d1-pc.ini for these bindings (missing actions use their default). The layout's fixed
// extra keys (2, `, mouse wheel, M, Enter, numpad) are left out when a binding uses the same key.
std::string writeBindingsIni(const std::map<std::string, std::string>& keys);

// user\input_config\d1-kbm-prompts.ini: the labels shown in place of the game's button icons,
// following the bindings (reload, switch weapon, grenade, melee, character screen).
std::string writePromptLabelsIni(const std::map<std::string, std::string>& keys);

// The fork's key name for a Windows virtual-key code ("" = cannot be bound: the mouse, Esc, and the
// emulator's hotkeys F2-F12, Delete and keypad + and -). `extended` is the key message's extended-key flag.
std::string keyNameFromVirtualKey(unsigned vk, bool extended);

// A readable label for a key name: "lshift" -> "Left Shift", "q" -> "Q".
std::string keyLabel(std::string_view keyName);

}  // namespace d1l

// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The "Items (This PC)" button: where a release keeps the Python that runs the item manager, the address it serves,
// and when the button is on. Pure string logic (no Windows calls) so it is unit tested; src/items_launch.cpp applies it.
#pragma once

#include <string>

namespace d1l {

namespace items_detail {
inline std::wstring withoutTrailingSlash(std::wstring dir) {
    while (!dir.empty() && (dir.back() == L'\\' || dir.back() == L'/')) dir.pop_back();
    return dir;
}
}  // namespace items_detail

// The release's own Python (the official python.org embeddable package, <exeDir>\bin\python): pythonw.exe, the
// no-console build. "" when exeDir is empty.
inline std::wstring bundledPythonExe(const std::wstring& exeDir) {
    const std::wstring dir = items_detail::withoutTrailingSlash(exeDir);
    return dir.empty() ? std::wstring() : dir + L"\\bin\\python\\pythonw.exe";
}

inline std::wstring itemManagerScript(const std::wstring& rootDir) {
    const std::wstring dir = items_detail::withoutTrailingSlash(rootDir);
    return dir.empty() ? std::wstring() : dir + L"\\tools\\item_manager\\item_manager.py";
}

// The port the item manager serves: D1_ITEM_MANAGER_PORT when it is 1-5 digits and 1..65535, else 8777.
inline std::wstring itemManagerPort(const std::wstring& fromEnvironment) {
    if (fromEnvironment.empty() || fromEnvironment.size() > 5) return L"8777";
    long value = 0;
    for (const wchar_t c : fromEnvironment) {
        if (c < L'0' || c > L'9') return L"8777";
        value = value * 10 + (c - L'0');
    }
    return value >= 1 && value <= 65535 ? std::to_wstring(value) : std::wstring(L"8777");
}

inline std::wstring itemManagerUrl(const std::wstring& port) { return L"http://127.0.0.1:" + port; }

// `"<python>" "<script>"`: both quoted (a path may hold spaces; Windows paths cannot hold a double quote).
inline std::wstring itemManagerCommandLine(const std::wstring& python, const std::wstring& script) {
    return L"\"" + python + L"\" \"" + script + L"\"";
}

// Whether the button works, and what its tooltip says either way.
struct ItemsButton {
    bool enabled = false;
    const char* tip = "";
};
inline ItemsButton itemsButton(bool ourServers, bool havePython, bool haveScript) {
    if (ourServers) {
        return {false, "Items edits the Guardian stored on this PC. On our servers your Guardian is stored on the "
                       "VPS, and editing it from here is not supported. Choose This PC under Options to use it."};
    }
    if (!haveScript) return {false, "The item manager is missing from this folder. Reinstall the release."};
    if (!havePython) return {false, "This release has no bundled Python (bin\\python), so the item manager cannot start."};
    return {true, "Opens the item manager for your Guardian on This PC, in your browser. Start the game on This PC "
                  "and sign in once first."};
}


// "Start the item manager with the launcher" (D1_LAUNCHER_START_ITEMS): only when the setting is on and the Items button is on today
// (This PC, Python and script present). Our servers never start it.
inline bool startItemsWithLauncher(bool setting, const ItemsButton& button) { return setting && button.enabled; }

}  // namespace d1l

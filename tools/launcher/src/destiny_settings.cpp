// SPDX-FileCopyrightText: Copyright 2026 xpbeats00-sudo (Platinum Banner)
// SPDX-License-Identifier: GPL-2.0-or-later
#include "destiny_settings.h"

#include <algorithm>
#include <cstdlib>
#include <map>
#include <string>
#include <vector>

#include "d1l/bindings.h"
#include "d1l/json.h"
#include "d1l/session.h"
#include "win_util.h"

namespace d1l_settings {
namespace {

using d1lw::narrow;
using d1lw::widen;

constexpr wchar_t kClass[] = L"D1ReimaginedDestinySettings";
constexpr int kIdSave = 201, kIdCancel = 202, kIdResetKeys = 203, kIdFirstKey = 300;

// The sizes the fork's D1 Video controls take (src/core/d1_video.cpp: 1080p, 1440p, 4K).
struct Resolution {
    int w, h;
    const wchar_t* label;
};
const Resolution kResolutions[] = {
    {1920, 1080, L"1920 \x00D7 1080 (the console's)"}, {2560, 1440, L"2560 \x00D7 1440"}, {3840, 2160, L"3840 \x00D7 2160 (4K)"}};
// D1_FULLSCREEN: unset keeps the emulator's own setting; the others are its values.
struct Mode {
    const char* knob;
    const wchar_t* label;
};
const Mode kModes[] = {{"", L"The emulator's own setting"}, {"off", L"Windowed"}, {"borderless", L"Fullscreen (borderless)"}, {"exclusive", L"Fullscreen (exclusive)"}};
// D1_FPS: -1 = unset (the session's default, 60), 0 = uncapped.
const int kRates[] = {-1, 60, 90, 120, 144, 165, 240, 0};
const wchar_t* const kGuards[] = {L"Off", L"Quick guard", L"Keep game speed (recommended above 30)"};

struct State {
    HWND window = nullptr, owner = nullptr;
    HFONT font = nullptr;
    std::wstring root, pwsh;
    HWND resolution = nullptr, mode = nullptr, rate = nullptr, guard = nullptr, floorFps = nullptr, showFps = nullptr;
    HWND towerNpcs = nullptr, pcLayout = nullptr, lookSens = nullptr, aimSens = nullptr, invertY = nullptr, labels = nullptr, hint = nullptr;
    std::vector<HWND> keyButtons;
    std::map<std::string, std::string> keys;   // action id -> key name
    std::map<std::string, std::string> knobs;  // the file as read: keys the window does not own are kept
    int capturing = -1;                        // index into bindActions(), or -1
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

HWND add(const wchar_t* cls, const wchar_t* text, DWORD style, int x, int y, int cx, int cy, int id = 0) {
    HWND h = CreateWindowExW(wcscmp(cls, L"EDIT") == 0 ? WS_EX_CLIENTEDGE : 0, cls, text, WS_CHILD | WS_VISIBLE | style, x, y, cx, cy,
                             s.window, reinterpret_cast<HMENU>(static_cast<INT_PTR>(id)), GetModuleHandleW(nullptr), nullptr);
    SendMessageW(h, WM_SETFONT, reinterpret_cast<WPARAM>(s.font), TRUE);
    return h;
}
HWND label(const wchar_t* text, int x, int y, int cx) { return add(L"STATIC", text, 0, x, y + 3, cx, 22); }
HWND combo(int x, int y, int cx) { return add(L"COMBOBOX", L"", CBS_DROPDOWNLIST | WS_VSCROLL | WS_TABSTOP, x, y, cx, 300); }
HWND check(const wchar_t* text, int x, int y, int cx) { return add(L"BUTTON", text, BS_AUTOCHECKBOX | WS_TABSTOP, x, y, cx, 24); }
void setCheck(HWND h, bool on) { SendMessageW(h, BM_SETCHECK, on ? BST_CHECKED : BST_UNCHECKED, 0); }
bool getCheck(HWND h) { return SendMessageW(h, BM_GETCHECK, 0, 0) == BST_CHECKED; }
std::string text(HWND h) {
    wchar_t buf[64] = L"";
    GetWindowTextW(h, buf, 64);
    return narrow(buf);
}
int selection(HWND h) { return static_cast<int>(SendMessageW(h, CB_GETCURSEL, 0, 0)); }

void refreshKeyButtons() {
    const auto& actions = d1l::bindActions();
    for (size_t i = 0; i < actions.size(); ++i) {
        const std::wstring t = static_cast<int>(i) == s.capturing ? L"Press a key\x2026" : widen(d1l::keyLabel(s.keys[actions[i].id]));
        SetWindowTextW(s.keyButtons[i], t.c_str());
    }
}

// One line describing this PC, so the choices above can be made against it.
std::wstring describePc() {
    std::wstring cpu;
    wchar_t name[128] = L"";
    DWORD size = sizeof name;
    if (RegGetValueW(HKEY_LOCAL_MACHINE, L"HARDWARE\\DESCRIPTION\\System\\CentralProcessor\\0", L"ProcessorNameString",
                     RRF_RT_REG_SZ, nullptr, name, &size) == ERROR_SUCCESS) {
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
        display = std::to_wstring(mode.dmPelsWidth) + L" \x00D7 " + std::to_wstring(mode.dmPelsHeight) + L" at " +
                  std::to_wstring(mode.dmDisplayFrequency) + L" Hz";
    }
    return L"This PC: " + cpu + L"\n" + gpus + L"\nDisplay: " + display;
}

void load() {
    s.knobs = d1l::parseKnobs(d1lw::readFile(settingsPath()));
    const d1l::LauncherSettings v = d1l::settingsFromKnobs(s.knobs);

    const int w = v.width, h = v.height;
    int pick = 0;
    for (int i = 0; i < static_cast<int>(std::size(kResolutions)); ++i) {
        SendMessageW(s.resolution, CB_ADDSTRING, 0, reinterpret_cast<LPARAM>(kResolutions[i].label));
        if (kResolutions[i].w == w && kResolutions[i].h == h) pick = i;
    }
    SendMessageW(s.resolution, CB_SETCURSEL, pick, 0);

    pick = 0;
    for (int i = 0; i < static_cast<int>(std::size(kModes)); ++i) {
        SendMessageW(s.mode, CB_ADDSTRING, 0, reinterpret_cast<LPARAM>(kModes[i].label));
        if (v.fullscreen == kModes[i].knob) pick = i;
    }
    SendMessageW(s.mode, CB_SETCURSEL, pick, 0);

    pick = 0;
    for (int i = 0; i < static_cast<int>(std::size(kRates)); ++i) {
        const std::wstring item = kRates[i] < 0 ? L"Default (the session's 60)" : kRates[i] == 0 ? L"Uncapped" : std::to_wstring(kRates[i]) + L" fps";
        SendMessageW(s.rate, CB_ADDSTRING, 0, reinterpret_cast<LPARAM>(item.c_str()));
        if (kRates[i] == v.fps) pick = i;
    }
    SendMessageW(s.rate, CB_SETCURSEL, pick, 0);

    for (const wchar_t* g : kGuards) SendMessageW(s.guard, CB_ADDSTRING, 0, reinterpret_cast<LPARAM>(g));
    SendMessageW(s.guard, CB_SETCURSEL, v.guard, 0);
    SetWindowTextW(s.floorFps, v.floorFps > 0 ? std::to_wstring(v.floorFps).c_str() : L"");

    setCheck(s.showFps, v.showFps);
    setCheck(s.pcLayout, v.pcLayout);
    setCheck(s.invertY, v.invertY);
    setCheck(s.towerNpcs, v.towerNpcs);
    setCheck(s.labels, v.kbmPrompts);
    SetWindowTextW(s.lookSens, widen(v.lookSens).c_str());
    SetWindowTextW(s.aimSens, widen(v.adsSens).c_str());

    s.keys = d1l::parseBindings(inputDir().empty() ? std::string() : d1lw::readFile(bindingsPath()));
    refreshKeyButtons();
}

bool save() {
    const std::string look = text(s.lookSens), aim = text(s.aimSens), floorText = text(s.floorFps);
    if (!d1l::validSensitivity(look) || !d1l::validSensitivity(aim)) {
        MessageBoxW(s.window, L"Mouse sensitivity must be a number above 0 (for example 1 or 0.6), or empty for the default.",
                    L"Settings", MB_OK | MB_ICONWARNING);
        return false;
    }
    int floorFps = 0;
    if (!floorText.empty()) {
        char* end = nullptr;
        floorFps = static_cast<int>(std::strtol(floorText.c_str(), &end, 10));
        if (!end || *end != '\0' || floorFps < 10 || floorFps > 60) {
            MessageBoxW(s.window, L"The lowest frame rate must be a whole number from 10 to 60, or empty for the default (30).", L"Settings",
                        MB_OK | MB_ICONWARNING);
            return false;
        }
    }
    const Resolution r = kResolutions[std::max(0, selection(s.resolution))];
    d1l::LauncherSettings v;
    v.width = r.w;
    v.height = r.h;
    v.fullscreen = kModes[std::max(0, selection(s.mode))].knob;
    v.fps = kRates[std::max(0, selection(s.rate))];
    v.guard = std::max(0, selection(s.guard));
    v.floorFps = floorFps;
    v.showFps = getCheck(s.showFps);
    v.pcLayout = getCheck(s.pcLayout);
    v.kbmPrompts = getCheck(s.labels);
    v.invertY = getCheck(s.invertY);
    v.towerNpcs = getCheck(s.towerNpcs);
    v.lookSens = look;
    v.adsSens = aim;

    std::wstring problems;
    // The knobs: what was in the file, with the ones this window owns replaced.
    std::map<std::string, std::string> knobs = s.knobs;
    for (const auto& [k, val] : d1l::settingsToKnobs(v)) knobs[k] = val;
    // "Default" frame rate writes no D1_FPS line: an empty one would unset the session profile's own default (60).
    if (v.fps < 0) knobs.erase("D1_FPS");
    const std::wstring file = settingsPath();
    bool ok = !file.empty();
    if (ok) {
        d1lw::makeDirs(file.substr(0, file.find_last_of(L'\\')));
        ok = d1lw::writeFile(file, d1l::writeKnobs(knobs));
    }
    if (!ok) problems += L"The settings file could not be written.\n";

    // The keys: kept here. A session copies them into the emulator's input_config and puts the originals back
    // at its end. Back at the defaults, the files here are removed so the session changes nothing.
    if (!inputDir().empty()) {
        if (s.keys == d1l::parseBindings("")) {
            DeleteFileW(bindingsPath().c_str());
            DeleteFileW(promptsPath().c_str());
        } else {
            d1lw::makeDirs(inputDir());
            if (!d1lw::writeFile(bindingsPath(), d1l::writeBindingsIni(s.keys)) ||
                !d1lw::writeFile(promptsPath(), d1l::writePromptLabelsIni(s.keys))) {
                problems += L"The key bindings could not be written.\n";
            }
        }
    }
    if (!problems.empty()) MessageBoxW(s.window, problems.c_str(), L"Settings", MB_OK | MB_ICONWARNING);
    return ok;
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

LRESULT CALLBACK proc(HWND w, UINT msg, WPARAM wp, LPARAM lp) {
    switch (msg) {
    case WM_COMMAND: {
        const int id = LOWORD(wp);
        const int count = static_cast<int>(d1l::bindActions().size());
        if (id >= kIdFirstKey && id < kIdFirstKey + count && HIWORD(wp) == BN_CLICKED) {
            s.capturing = id - kIdFirstKey;
            SetWindowTextW(s.hint, L"Press the key for this action. Esc cancels.");
            refreshKeyButtons();
            SetFocus(w);
        } else if (id == kIdResetKeys) {
            s.keys = d1l::parseBindings("");
            s.capturing = -1;
            refreshKeyButtons();
        } else if (id == kIdSave) {
            if (save()) DestroyWindow(w);
        } else if (id == kIdCancel) {
            DestroyWindow(w);
        }
        return 0;
    }
    case WM_CLOSE:
        DestroyWindow(w);
        return 0;
    case WM_DESTROY:
        EnableWindow(s.owner, TRUE);
        SetForegroundWindow(s.owner);
        s = State{};
        return 0;
    default:
        return DefWindowProcW(w, msg, wp, lp);
    }
}

}  // namespace

HWND window() { return s.window; }

bool preTranslate(const MSG& msg) {
    if (!s.window || s.capturing < 0) return false;
    if (msg.message != WM_KEYDOWN && msg.message != WM_SYSKEYDOWN) return false;
    const bool extended = (msg.lParam & (1 << 24)) != 0;
    unsigned vk = static_cast<unsigned>(msg.wParam);
    if (vk == VK_SHIFT) vk = MapVirtualKeyW((msg.lParam >> 16) & 0xFF, MAPVK_VSC_TO_VK_EX);  // left or right
    if (vk == VK_ESCAPE) {
        s.capturing = -1;
        SetWindowTextW(s.hint, L"Click a key to change it.");
    } else {
        const std::string key = d1l::keyNameFromVirtualKey(vk, extended);
        if (key.empty()) {
            SetWindowTextW(s.hint, L"That key cannot be used (Esc, the function keys, Delete, keypad + and - and the mouse are reserved). Press another.");
            return true;
        }
        assignKey(key);
        s.capturing = -1;
        SetWindowTextW(s.hint, L"Click a key to change it.");
    }
    refreshKeyButtons();
    return true;
}

void open(HWND owner, const std::wstring& root, const std::wstring& pwsh, HFONT font) {
    if (s.window) {
        SetForegroundWindow(s.window);
        return;
    }
    static bool registered = false;
    if (!registered) {
        WNDCLASSW wc{};
        wc.lpfnWndProc = proc;
        wc.hInstance = GetModuleHandleW(nullptr);
        wc.lpszClassName = kClass;
        wc.hCursor = LoadCursorW(nullptr, IDC_ARROW);
        wc.hbrBackground = reinterpret_cast<HBRUSH>(COLOR_BTNFACE + 1);
        RegisterClassW(&wc);
        registered = true;
    }
    s.owner = owner;
    s.root = root;
    s.pwsh = pwsh;
    s.font = font;
    const int width = 760, height = 760;
    RECT o;
    GetWindowRect(owner, &o);
    s.window = CreateWindowExW(WS_EX_DLGMODALFRAME, kClass, L"Destiny settings", WS_POPUP | WS_CAPTION | WS_SYSMENU,
                               o.left + (o.right - o.left - width) / 2, std::max(0L, o.top - 200), width, height, owner, nullptr,
                               GetModuleHandleW(nullptr), nullptr);
    if (!s.window) {
        const DWORD e = GetLastError();
        MessageBoxW(owner, (L"The settings window could not be opened (Windows error " + std::to_wstring(e) + L").").c_str(),
                    L"Settings", MB_OK | MB_ICONERROR);
        return;
    }

    const int lx = 24, fx = 190, fw = 160;
    int y = 20;
    label(L"DISPLAY", lx, y, 200);
    y += 30;
    label(L"Render size", lx, y, 160);
    s.resolution = combo(fx, y, fw);
    y += 34;
    label(L"Window mode", lx, y, 160);
    s.mode = combo(fx, y, fw);
    y += 34;
    label(L"Frame rate target", lx, y, 160);
    s.rate = combo(fx, y, fw);
    y += 34;
    label(L"Keep game speed", lx, y, 160);
    s.guard = combo(fx, y, fw);
    y += 34;
    label(L"Lowest frame rate", lx, y, 160);
    s.floorFps = add(L"EDIT", L"", ES_AUTOHSCROLL | WS_TABSTOP, fx, y, 60, 26);
    label(L"10-60, empty = 30", fx + 70, y, 120);
    y += 34;
    s.showFps = check(L"Show the frame rate", lx, y, 300);
    y += 28;
    s.towerNpcs = check(L"Tower characters (experimental)", lx, y, 330);
    y += 40;
    label(L"KEYBOARD AND MOUSE", lx, y, 250);
    y += 30;
    s.pcLayout = check(L"The PC layout (keys, mouse look, mouse in menus)", lx, y, 340);
    y += 28;
    s.labels = check(L"Show keyboard keys in the game's prompts", lx, y, 340);
    y += 34;
    label(L"Look sensitivity", lx, y, 160);
    s.lookSens = add(L"EDIT", L"", ES_AUTOHSCROLL | WS_TABSTOP, fx, y, 80, 26);
    label(L"empty = default", fx + 90, y, 120);
    y += 34;
    label(L"Aim sensitivity", lx, y, 160);
    s.aimSens = add(L"EDIT", L"", ES_AUTOHSCROLL | WS_TABSTOP, fx, y, 80, 26);
    y += 34;
    s.invertY = check(L"Invert vertical look", lx, y, 300);
    y += 40;
    const std::wstring pc = describePc();
    add(L"STATIC", pc.c_str(), 0, lx, y, 340, 70);
    y += 76;
    add(L"STATIC",
        L"The game was made for 30 fps. A higher target uses the emulator's engine clock: \"Keep game speed\" keeps "
        L"game time at real time when the PC can't reach the target. The render size needs the emulator's D1 Video "
        L"controls (switched on by choosing a size other than 1920 \x00D7 1080). Everything applies at the next start.",
        0, lx, y, 340, 100);

    const int kx = 400, bx = 590;
    int ky = 20;
    label(L"KEYS", kx, ky, 200);
    ky += 30;
    const auto& actions = d1l::bindActions();
    for (size_t i = 0; i < actions.size(); ++i) {
        label(widen(actions[i].label).c_str(), kx, ky, 185);
        s.keyButtons.push_back(add(L"BUTTON", L"", BS_PUSHBUTTON | WS_TABSTOP, bx, ky, 140, 26, kIdFirstKey + static_cast<int>(i)));
        ky += 29;
    }
    s.hint = add(L"STATIC", L"Click a key to change it.", 0, kx, ky + 4, 330, 54);
    add(L"STATIC", L"The mouse looks, fires and aims. Esc opens the menu.", 0, kx, ky + 62, 330, 22);

    add(L"BUTTON", L"Reset keys", BS_PUSHBUTTON | WS_TABSTOP, lx, height - 86, 110, 32, kIdResetKeys);
    add(L"BUTTON", L"Save", BS_DEFPUSHBUTTON | WS_TABSTOP, width - 270, height - 86, 110, 32, kIdSave);
    add(L"BUTTON", L"Cancel", BS_PUSHBUTTON | WS_TABSTOP, width - 150, height - 86, 110, 32, kIdCancel);
    load();
    EnableWindow(owner, FALSE);
    ShowWindow(s.window, SW_SHOW);
}

}  // namespace d1l_settings

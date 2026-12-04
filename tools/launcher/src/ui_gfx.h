// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - the Direct3D 11 window surface and the Dear ImGui backends (Win32 + DX11) behind the console-style screens.
#pragma once

#include <windows.h>

namespace d1ui {

enum class GfxInit { Ok, NoDevice, NoFonts };
// Creates the device (hardware, else the software rasteriser), the swap chain (vsync) and the ImGui context with the embedded fonts.
GfxInit gfxInit(HWND window);
void gfxShutdown();
// The window was resized (client size in pixels).
void gfxResize(UINT width, UINT height);
// One frame: gfxBegin() ... build the UI with ImGui calls ... gfxEnd() (draws and presents).
// False when the device was lost and could not be rebuilt (gfxFailed()): draw nothing.
bool gfxBegin();
// True once the device was lost and neither hardware nor software could be recreated.
bool gfxFailed();
// True when the device was lost during this frame: recovery is pending, so draw again at once.
bool gfxEnd();
// Message hook for the window procedure: true when ImGui took the message.
bool gfxWndProc(HWND window, UINT msg, WPARAM wparam, LPARAM lparam, LRESULT& result);

}  // namespace d1ui

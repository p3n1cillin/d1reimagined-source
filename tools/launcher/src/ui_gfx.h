// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - the Direct3D 11 window surface and the Dear ImGui backends (Win32 + DX11) behind the console-style screens.
#pragma once

#include <windows.h>

namespace d1ui {

// Creates the device, the swap chain (vsync) and the ImGui context with the embedded fonts. False when Direct3D 11 is not available.
bool gfxInit(HWND window);
void gfxShutdown();
// The window was resized (client size in pixels).
void gfxResize(UINT width, UINT height);
// One frame: gfxBegin() ... build the UI with ImGui calls ... gfxEnd() (draws and presents).
void gfxBegin();
void gfxEnd();
// Message hook for the window procedure: true when ImGui took the message.
bool gfxWndProc(HWND window, UINT msg, WPARAM wparam, LPARAM lparam, LRESULT& result);

}  // namespace d1ui

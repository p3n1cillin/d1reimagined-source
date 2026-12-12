// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - the Direct3D 11 window surface and the Dear ImGui backends (Win32 + DX11) behind the console-style screens.
#pragma once

#include <windows.h>

#include <vector>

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
// Snapshot mode (snapshot.cpp): like gfxEnd(), but the frame is copied out as RGBA bytes and not presented. False when it failed.
bool gfxEndCapture(std::vector<unsigned char>& rgba, UINT& width, UINT& height);
// The logo texture (branding/mark-512.png, embedded) for an on-screen size of `px` pixels: a pre-reduced copy at the smallest
// power-of-two size that is not smaller than `px` (the ImGui sampler has no mip levels). Created on first use, dropped with the
// device and rebuilt after a recovery. Null when it could not be made: the caller draws a plain fallback.
void* gfxMarkTexture(float px);
// Message hook for the window procedure: true when ImGui took the message.
bool gfxWndProc(HWND window, UINT msg, WPARAM wparam, LPARAM lparam, LRESULT& result);
// Brings the launcher's window back after the game ran (or crashed): shows it, asks Windows to make it the foreground window (it may
// refuse; the window then only flashes) and tells ImGui where the cursor is now. A window shown while the cursor already rests on it gets
// no WM_MOUSEMOVE, so ImGui would keep its "no cursor" position and the first press would hit nothing.
void gfxShowWindow(HWND window);

}  // namespace d1ui

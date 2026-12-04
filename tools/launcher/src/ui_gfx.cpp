// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - the Direct3D 11 window surface and the Dear ImGui backends (see ui_gfx.h). The device and swap chain set-up
// follows Dear ImGui's own example_win32_directx11 (MIT, Omar Cornut).
#include "ui_gfx.h"

#include <d3d11.h>
#include <dxgi.h>

#include "imgui.h"
#include "backends/imgui_impl_dx11.h"
#include "backends/imgui_impl_win32.h"
#include "resource.h"
#include "ui_draw.h"

extern IMGUI_IMPL_API LRESULT ImGui_ImplWin32_WndProcHandler(HWND hWnd, UINT msg, WPARAM wParam, LPARAM lParam);

namespace d1ui {
namespace {

ID3D11Device* g_device = nullptr;
ID3D11DeviceContext* g_context = nullptr;
IDXGISwapChain* g_swap = nullptr;
ID3D11RenderTargetView* g_target = nullptr;
bool g_occluded = false;
bool g_imguiUp = false;

void makeTarget() {
    ID3D11Texture2D* back = nullptr;
    if (SUCCEEDED(g_swap->GetBuffer(0, IID_PPV_ARGS(&back))) && back) {
        g_device->CreateRenderTargetView(back, nullptr, &g_target);
        back->Release();
    }
}
void dropTarget() {
    if (g_target) {
        g_target->Release();
        g_target = nullptr;
    }
}

bool makeDevice(HWND window) {
    DXGI_SWAP_CHAIN_DESC sd{};
    sd.BufferCount = 2;
    sd.BufferDesc.Format = DXGI_FORMAT_R8G8B8A8_UNORM;
    sd.BufferUsage = DXGI_USAGE_RENDER_TARGET_OUTPUT;
    sd.OutputWindow = window;
    sd.SampleDesc.Count = 1;
    sd.Windowed = TRUE;
    sd.SwapEffect = DXGI_SWAP_EFFECT_FLIP_DISCARD;
    const D3D_FEATURE_LEVEL levels[] = {D3D_FEATURE_LEVEL_11_0, D3D_FEATURE_LEVEL_10_0};
    D3D_FEATURE_LEVEL got{};
    HRESULT hr = D3D11CreateDeviceAndSwapChain(nullptr, D3D_DRIVER_TYPE_HARDWARE, nullptr, 0, levels, 2, D3D11_SDK_VERSION, &sd, &g_swap,
                                               &g_device, &got, &g_context);
    if (hr == DXGI_ERROR_UNSUPPORTED) {  // no hardware device (a virtual machine): the software rasteriser
        hr = D3D11CreateDeviceAndSwapChain(nullptr, D3D_DRIVER_TYPE_WARP, nullptr, 0, levels, 2, D3D11_SDK_VERSION, &sd, &g_swap, &g_device,
                                           &got, &g_context);
    }
    if (FAILED(hr)) return false;
    makeTarget();
    return g_target != nullptr;
}

// One embedded font (RCDATA). The memory stays valid for the life of the process, so ImGui does not own it.
ImFont* embedded(int id) {
    HRSRC r = FindResourceW(nullptr, MAKEINTRESOURCEW(id), RT_RCDATA);
    if (!r) return nullptr;
    HGLOBAL h = LoadResource(nullptr, r);
    void* p = h ? LockResource(h) : nullptr;
    if (!p) return nullptr;
    ImFontConfig cfg;
    cfg.FontDataOwnedByAtlas = false;
    return ImGui::GetIO().Fonts->AddFontFromMemoryTTF(p, static_cast<int>(SizeofResource(nullptr, r)), 16.0f, &cfg);
}

}  // namespace

bool gfxInit(HWND window) {
    if (!makeDevice(window)) return false;
    IMGUI_CHECKVERSION();
    ImGui::CreateContext();
    ImGuiIO& io = ImGui::GetIO();
    io.IniFilename = nullptr;  // nothing is written beside the program
    io.LogFilename = nullptr;
    fonts.inter400 = embedded(IDR_FONT_INTER_400);
    fonts.inter500 = embedded(IDR_FONT_INTER_500);
    fonts.inter600 = embedded(IDR_FONT_INTER_600);
    fonts.sg700 = embedded(IDR_FONT_SPACE_GROTESK_BOLD);
    fonts.sg600 = fonts.sg700;
    if (!fonts.inter400 || !fonts.inter500 || !fonts.inter600 || !fonts.sg700) return false;
    io.FontDefault = fonts.inter400;
    ImGui_ImplWin32_Init(window);
    ImGui_ImplDX11_Init(g_device, g_context);
    g_imguiUp = true;
    return true;
}

void gfxShutdown() {
    if (g_imguiUp) {
        ImGui_ImplDX11_Shutdown();
        ImGui_ImplWin32_Shutdown();
        ImGui::DestroyContext();
        g_imguiUp = false;
    }
    dropTarget();
    if (g_swap) { g_swap->Release(); g_swap = nullptr; }
    if (g_context) { g_context->Release(); g_context = nullptr; }
    if (g_device) { g_device->Release(); g_device = nullptr; }
}

void gfxResize(UINT width, UINT height) {
    if (!g_swap || width == 0 || height == 0) return;
    dropTarget();
    g_swap->ResizeBuffers(0, width, height, DXGI_FORMAT_UNKNOWN, 0);
    makeTarget();
}

void gfxBegin() {
    ImGui_ImplDX11_NewFrame();
    ImGui_ImplWin32_NewFrame();
    ImGui::NewFrame();
}

void gfxEnd() {
    ImGui::Render();
    if (g_target) {
        const float clear[4] = {0.02f, 0.027f, 0.05f, 1.0f};
        g_context->OMSetRenderTargets(1, &g_target, nullptr);
        g_context->ClearRenderTargetView(g_target, clear);
        ImGui_ImplDX11_RenderDrawData(ImGui::GetDrawData());
    }
    const HRESULT hr = g_swap->Present(1, g_occluded ? DXGI_PRESENT_TEST : 0);  // vsync
    g_occluded = hr == DXGI_STATUS_OCCLUDED;
}

bool gfxWndProc(HWND window, UINT msg, WPARAM wparam, LPARAM lparam, LRESULT& result) {
    if (!g_imguiUp) return false;
    result = ImGui_ImplWin32_WndProcHandler(window, msg, wparam, lparam);
    return result != 0;
}

}  // namespace d1ui

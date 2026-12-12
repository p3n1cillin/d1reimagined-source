// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - the Direct3D 11 window surface and the Dear ImGui backends (see ui_gfx.h). The device and swap chain set-up
// follows Dear ImGui's own example_win32_directx11 (MIT, Omar Cornut).
#include "ui_gfx.h"

#include <cstring>
#include <vector>

#include <objbase.h>
#include <wincodec.h>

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
bool g_dx11Up = false;  // the ImGui DX11 backend is initialised (it is shut down while a recovery is in progress)
HWND g_window = nullptr;
bool g_needRecover = false;  // the device was removed or reset: rebuild it before the next frame
bool g_failed = false;       // it could not be rebuilt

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

constexpr int kMarkSizes[] = {32, 64, 128, 256, 512};
constexpr int kMarkCount = 5;
ID3D11ShaderResourceView* g_mark[kMarkCount] = {};
bool g_markFailed[kMarkCount] = {};

void dropMarks() {
    for (int i = 0; i < kMarkCount; ++i) {
        if (g_mark[i]) { g_mark[i]->Release(); g_mark[i] = nullptr; }
        g_markFailed[i] = false;
    }
}

// Decodes the embedded PNG with WIC (straight alpha, which is how the ImGui DX11 backend blends), scales it to `size` with the
// Fant filter when that is not 512, and uploads it as an immutable texture with linear filtering.
ID3D11ShaderResourceView* makeMark(int size) {
    HRSRC r = FindResourceW(nullptr, MAKEINTRESOURCEW(IDR_MARK_PNG), RT_RCDATA);
    HGLOBAL h = r ? LoadResource(nullptr, r) : nullptr;
    const void* data = h ? LockResource(h) : nullptr;
    if (!data || !g_device) return nullptr;
    IWICImagingFactory* factory = nullptr;
    if (FAILED(CoCreateInstance(CLSID_WICImagingFactory, nullptr, CLSCTX_INPROC_SERVER, IID_PPV_ARGS(&factory)))) return nullptr;
    IWICStream* stream = nullptr;
    IWICBitmapDecoder* decoder = nullptr;
    IWICBitmapFrameDecode* frame = nullptr;
    IWICFormatConverter* conv = nullptr;
    IWICBitmapScaler* scaler = nullptr;
    std::vector<unsigned char> px;
    bool ok = false;
    do {
        if (FAILED(factory->CreateStream(&stream)) || FAILED(stream->InitializeFromMemory(const_cast<BYTE*>(static_cast<const BYTE*>(data)), SizeofResource(nullptr, r)))) break;
        if (FAILED(factory->CreateDecoderFromStream(stream, nullptr, WICDecodeMetadataCacheOnLoad, &decoder)) || FAILED(decoder->GetFrame(0, &frame))) break;
        if (FAILED(factory->CreateFormatConverter(&conv)) ||
            FAILED(conv->Initialize(frame, GUID_WICPixelFormat32bppRGBA, WICBitmapDitherTypeNone, nullptr, 0.0, WICBitmapPaletteTypeCustom))) break;
        IWICBitmapSource* src = conv;
        UINT w = 0, hgt = 0;
        conv->GetSize(&w, &hgt);
        if (static_cast<int>(w) != size) {
            if (FAILED(factory->CreateBitmapScaler(&scaler)) || FAILED(scaler->Initialize(conv, size, size, WICBitmapInterpolationModeFant))) break;
            src = scaler;
        }
        px.resize(static_cast<size_t>(size) * size * 4);
        if (FAILED(src->CopyPixels(nullptr, size * 4, static_cast<UINT>(px.size()), px.data()))) break;
        ok = true;
    } while (false);
    if (scaler) scaler->Release();
    if (conv) conv->Release();
    if (frame) frame->Release();
    if (decoder) decoder->Release();
    if (stream) stream->Release();
    factory->Release();
    if (!ok) return nullptr;
    D3D11_TEXTURE2D_DESC desc{};
    desc.Width = desc.Height = static_cast<UINT>(size);
    desc.MipLevels = desc.ArraySize = 1;
    desc.Format = DXGI_FORMAT_R8G8B8A8_UNORM;
    desc.SampleDesc.Count = 1;
    desc.Usage = D3D11_USAGE_IMMUTABLE;
    desc.BindFlags = D3D11_BIND_SHADER_RESOURCE;
    D3D11_SUBRESOURCE_DATA init{px.data(), static_cast<UINT>(size * 4), 0};
    ID3D11Texture2D* tex = nullptr;
    if (FAILED(g_device->CreateTexture2D(&desc, &init, &tex)) || !tex) return nullptr;
    ID3D11ShaderResourceView* view = nullptr;
    g_device->CreateShaderResourceView(tex, nullptr, &view);
    tex->Release();
    return view;
}

void releaseDevice() {
    dropMarks();
    dropTarget();
    if (g_swap) { g_swap->Release(); g_swap = nullptr; }
    if (g_context) { g_context->Release(); g_context = nullptr; }
    if (g_device) { g_device->Release(); g_device = nullptr; }
}

bool deviceLost(HRESULT hr) { return hr == DXGI_ERROR_DEVICE_REMOVED || hr == DXGI_ERROR_DEVICE_RESET; }

// Hardware first, the software rasteriser when that fails.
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
    if (FAILED(hr)) {  // whatever the reason (no hardware device, a driver that failed): the software rasteriser
        releaseDevice();
        hr = D3D11CreateDeviceAndSwapChain(nullptr, D3D_DRIVER_TYPE_WARP, nullptr, 0, levels, 2, D3D11_SDK_VERSION, &sd, &g_swap, &g_device,
                                           &got, &g_context);
    }
    if (FAILED(hr)) return false;
    makeTarget();
    if (!g_target) {
        releaseDevice();
        return false;
    }
    return true;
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

GfxInit gfxInit(HWND window) {
    g_window = window;
    if (!makeDevice(window)) return GfxInit::NoDevice;
    IMGUI_CHECKVERSION();
    ImGui::CreateContext();
    ImGuiIO& io = ImGui::GetIO();
    io.IniFilename = nullptr;  // nothing is written beside the program
    // The launcher's window is hidden while the game runs and shown again, not always activated, when the game ends (a crash dialog).
    // While ImGui believes the window has lost focus it clears every mouse and key state each frame, so a window shown without a
    // WM_SETFOCUS ignored every click. A launcher has nothing to cancel on focus loss, so the loss is not acted on.
    io.ConfigDebugIgnoreFocusLoss = true;
    io.LogFilename = nullptr;
    fonts.inter400 = embedded(IDR_FONT_INTER_400);
    fonts.inter500 = embedded(IDR_FONT_INTER_500);
    fonts.inter600 = embedded(IDR_FONT_INTER_600);
    fonts.sg700 = embedded(IDR_FONT_SPACE_GROTESK_BOLD);
    fonts.sg600 = fonts.sg700;
    if (!fonts.inter400 || !fonts.inter500 || !fonts.inter600 || !fonts.sg700) return GfxInit::NoFonts;
    io.FontDefault = fonts.inter400;
    ImGui_ImplWin32_Init(window);
    g_dx11Up = ImGui_ImplDX11_Init(g_device, g_context);
    g_imguiUp = true;  // so gfxShutdown tears down what was set up, with or without the DX11 backend
    return g_dx11Up ? GfxInit::Ok : GfxInit::NoDevice;
}

void gfxShutdown() {
    if (g_imguiUp) {
        if (g_dx11Up) ImGui_ImplDX11_Shutdown();
        g_dx11Up = false;
        ImGui_ImplWin32_Shutdown();
        ImGui::DestroyContext();
        g_imguiUp = false;
    }
    releaseDevice();
}

namespace {
// The device was removed or reset (a driver update, a GPU reset): rebuild the device, the swap chain and the ImGui
// DX11 objects (its textures are recreated by the backend). False when nothing could be created.
bool recover() {
    g_needRecover = false;
    if (g_dx11Up) ImGui_ImplDX11_Shutdown();
    g_dx11Up = false;
    releaseDevice();
    if (makeDevice(g_window)) g_dx11Up = ImGui_ImplDX11_Init(g_device, g_context);
    if (!g_dx11Up) {
        releaseDevice();
        g_failed = true;
        return false;
    }
    return true;
}
}  // namespace

void* gfxMarkTexture(float px) {
    int i = 0;
    while (i < kMarkCount - 1 && static_cast<float>(kMarkSizes[i]) < px) ++i;
    if (!g_mark[i] && !g_markFailed[i]) {
        g_mark[i] = makeMark(kMarkSizes[i]);
        g_markFailed[i] = g_mark[i] == nullptr;
    }
    return g_mark[i];
}

bool gfxFailed() { return g_failed; }

void gfxResize(UINT width, UINT height) {
    if (!g_swap || width == 0 || height == 0) return;
    dropTarget();
    if (deviceLost(g_swap->ResizeBuffers(0, width, height, DXGI_FORMAT_UNKNOWN, 0))) g_needRecover = true;
    else makeTarget();
    if (!g_target) g_needRecover = true;
}

bool gfxBegin() {
    if (g_failed) return false;
    if ((g_needRecover || !g_target) && !recover()) return false;
    ImGui_ImplDX11_NewFrame();
    ImGui_ImplWin32_NewFrame();
    ImGui::NewFrame();
    return true;
}

bool gfxEnd() {
    ImGui::Render();
    if (g_target) {
        const float clear[4] = {0.02f, 0.027f, 0.05f, 1.0f};
        g_context->OMSetRenderTargets(1, &g_target, nullptr);
        g_context->ClearRenderTargetView(g_target, clear);
        ImGui_ImplDX11_RenderDrawData(ImGui::GetDrawData());
    }
    const HRESULT hr = g_swap->Present(1, g_occluded ? DXGI_PRESENT_TEST : 0);  // vsync
    g_occluded = hr == DXGI_STATUS_OCCLUDED;
    if (deviceLost(hr)) g_needRecover = true;
    return g_needRecover;
}

bool gfxEndCapture(std::vector<unsigned char>& rgba, UINT& width, UINT& height) {
    ImGui::Render();
    if (!g_target || !g_device) return false;
    const float clear[4] = {0.02f, 0.027f, 0.05f, 1.0f};
    g_context->OMSetRenderTargets(1, &g_target, nullptr);
    g_context->ClearRenderTargetView(g_target, clear);
    ImGui_ImplDX11_RenderDrawData(ImGui::GetDrawData());
    ID3D11Resource* res = nullptr;
    g_target->GetResource(&res);
    ID3D11Texture2D* back = nullptr;
    if (!res || FAILED(res->QueryInterface(IID_PPV_ARGS(&back)))) {
        if (res) res->Release();
        return false;
    }
    res->Release();
    D3D11_TEXTURE2D_DESC desc{};
    back->GetDesc(&desc);
    desc.Usage = D3D11_USAGE_STAGING;
    desc.BindFlags = 0;
    desc.MiscFlags = 0;
    desc.CPUAccessFlags = D3D11_CPU_ACCESS_READ;
    ID3D11Texture2D* staging = nullptr;
    bool ok = false;
    if (SUCCEEDED(g_device->CreateTexture2D(&desc, nullptr, &staging))) {
        g_context->CopyResource(staging, back);
        D3D11_MAPPED_SUBRESOURCE mapped{};
        if (SUCCEEDED(g_context->Map(staging, 0, D3D11_MAP_READ, 0, &mapped))) {
            width = desc.Width;
            height = desc.Height;
            rgba.resize(static_cast<size_t>(width) * height * 4);
            for (UINT y = 0; y < height; ++y) {
                const unsigned char* src = static_cast<const unsigned char*>(mapped.pData) + static_cast<size_t>(y) * mapped.RowPitch;
                unsigned char* dst = rgba.data() + static_cast<size_t>(y) * width * 4;
                std::memcpy(dst, src, static_cast<size_t>(width) * 4);
                for (UINT x = 0; x < width; ++x) dst[x * 4 + 3] = 255;  // opaque
            }
            g_context->Unmap(staging, 0);
            ok = true;
        }
        staging->Release();
    }
    back->Release();
    return ok;
}

void gfxShowWindow(HWND window) {
    ShowWindow(window, IsIconic(window) ? SW_RESTORE : SW_SHOW);  // a window kept minimised during a mission session comes back restored
    SetForegroundWindow(window);  // refused while another program holds the foreground: the taskbar button flashes instead
    if (!g_imguiUp) return;
    POINT p{};
    RECT rc{};
    if (GetCursorPos(&p) && ScreenToClient(window, &p) && GetClientRect(window, &rc) && PtInRect(&rc, p)) {
        ImGui::GetIO().AddMousePosEvent(static_cast<float>(p.x), static_cast<float>(p.y));
    }
}

bool gfxWndProc(HWND window, UINT msg, WPARAM wparam, LPARAM lparam, LRESULT& result) {
    if (!g_imguiUp) return false;
    // A button message carries the cursor position, which ImGui's Win32 backend ignores: it takes the position from WM_MOUSEMOVE alone
    // (or from GetCursorPos while the window is the foreground window). After WM_MOUSELEAVE it holds "no position" until the mouse
    // moves, so a press without a move first (a window shown under a resting cursor) hit nothing; only repeated presses with a twitch got through.
    if ((msg >= WM_LBUTTONDOWN && msg <= WM_MBUTTONDBLCLK) || msg == WM_XBUTTONDOWN || msg == WM_XBUTTONUP || msg == WM_XBUTTONDBLCLK) {
        ImGui::GetIO().AddMousePosEvent(static_cast<float>(static_cast<short>(LOWORD(lparam))), static_cast<float>(static_cast<short>(HIWORD(lparam))));
    }
    result = ImGui_ImplWin32_WndProcHandler(window, msg, wparam, lparam);
    return result != 0;
}

}  // namespace d1ui

// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Opt-in native smoke test: the embedded production React bundle must execute in WebView2 and
// reach the typed bridge. No game, release server, or launcher session is started.
#include <windows.h>
#include <objbase.h>

#include <cstdio>
#include <string>

#include "d1l/ui_bridge.h"
#include "webview_host.h"

namespace {
constexpr UINT_PTR kPollTimer = 1;
constexpr UINT_PTR kTimeoutTimer = 2;
bool ready = false;
}

int main() {
    if (FAILED(CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED))) return 2;
    const HINSTANCE instance = GetModuleHandleW(nullptr);
    const wchar_t* className = L"D1WebViewHostTest";
    WNDCLASSW wc{};
    wc.hInstance = instance;
    wc.lpszClassName = className;
    wc.lpfnWndProc = DefWindowProcW;
    if (!RegisterClassW(&wc)) return 2;
    HWND window = CreateWindowExW(0, className, className, WS_OVERLAPPEDWINDOW, 0, 0, 960, 600,
                                  nullptr, nullptr, instance, nullptr);
    if (!window) return 2;

    d1ui::WebViewHost host;
    const bool created = host.create(window, instance, [&](const std::string& json) {
        const d1l::BridgeAction action = d1l::parseClientAction(json);
        if (action.type != d1l::ActionType::UiReady || ready) return;
        ready = true;
        host.markUiReady();
        host.postMessageJson(d1l::encodeInitMessage({"test", "Native host test", true, d1l::Servers::Hosted}));
        host.postMessageJson(d1l::encodeUpdateStateMessage(d1l::snapshotFromUpdate(
            d1l::BridgePhase::Updating, d1l::BridgeStep::Download, 50, 100, "test", "")));
        PostQuitMessage(0);
    });
    if (!created) {
        std::fprintf(stderr, "WebView2 environment could not be created\n");
        return 3;
    }
    host.setVisible(true);
    SetTimer(window, kPollTimer, 100, nullptr);
    SetTimer(window, kTimeoutTimer, 30000, nullptr);

    int result = 4;
    MSG message;
    while (GetMessageW(&message, nullptr, 0, 0) > 0) {
        if (message.message == WM_TIMER && message.wParam == kTimeoutTimer) break;
        if (message.message == WM_TIMER && message.wParam == kPollTimer && host.failed()) {
            std::fprintf(stderr, "WebView2 initialization failed\n");
            result = 3;
            break;
        }
        if (ready) {
            result = 0;
            break;
        }
        TranslateMessage(&message);
        DispatchMessageW(&message);
    }
    if (ready) result = 0;
    host.destroy();
    DestroyWindow(window);
    CoUninitialize();
    if (result == 4) std::fprintf(stderr, "Timed out waiting for ui/ready\n");
    if (result == 0) std::printf("webview_host_tests: embedded React UI reached ui/ready\n");
    return result;
}

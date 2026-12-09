// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Thin Win32 WebView2 host for Destiny.exe (DESIGN-WEBVIEW2-UI.md §2).
// Serves offline assets from embedded RCDATA (or a debug-only D1_LAUNCHER_UI_DIR override) on
// synthetic origin https://ui.d1reimagined.local/ with strict CSP and browser lockdown.
#pragma once

#include <windows.h>

#include <functional>
#include <memory>
#include <string>

namespace d1ui {

using WebMessageCallback = std::function<void(const std::string& jsonUtf8)>;

class WebViewHost {
public:
    WebViewHost() = default;
    ~WebViewHost();

    WebViewHost(const WebViewHost&) = delete;
    WebViewHost& operator=(const WebViewHost&) = delete;

    // Initializes the WebView2 environment and controller attached to `hwnd`.
    // Invokes `onMessage` on the Win32 UI thread when JS calls window.chrome.webview.postMessage.
    bool create(HWND hwnd, HINSTANCE instance, WebMessageCallback onMessage);
    void destroy();

    // Adjusts controller bounds when WM_SIZE occurs and toggles visibility (used in M1 hybrid phase).
    void resize(RECT bounds);
    void setVisible(bool visible);
    bool isVisible() const { return visible_; }
    bool isReady() const { return ready_; }
    bool failed() const;

    // Dispatches a UTF-8 JSON envelope to JS (queued until ui/ready fires if still initializing).
    void postMessageJson(const std::string& jsonUtf8);
    void markUiReady();

private:
    struct Impl;
    std::shared_ptr<Impl> impl_;
    bool visible_ = false;
    bool ready_ = false;
};

}  // namespace d1ui

// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Win32 WebView2 host implementation (compiled when D1L_WEBVIEW_UI=ON).
#include "webview_host.h"

#ifdef D1L_WEBVIEW_UI

#include <objbase.h>
#include <WebView2.h>
#include <shlobj.h>
#include <shlwapi.h>

#include <atomic>
#include <cwchar>
#include <filesystem>
#include <fstream>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

#include "resource.h"
#include "win_util.h"

namespace d1ui {
namespace {

constexpr wchar_t kOriginPrefix[] = L"https://ui.d1reimagined.local/";
constexpr wchar_t kStartUrl[] = L"https://ui.d1reimagined.local/index.html";
constexpr wchar_t kCspHeaders[] =
    L"Content-Security-Policy: default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; "
    L"connect-src 'none'; script-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'\r\n"
    L"Cache-Control: no-store";

template <typename Interface, typename... Args>
class ComHandler final : public Interface {
public:
    using Fn = std::function<HRESULT(Args...)>;
    explicit ComHandler(Fn fn) : fn_(std::move(fn)) {}

    ULONG STDMETHODCALLTYPE AddRef() override { return ++refs_; }
    ULONG STDMETHODCALLTYPE Release() override {
        const ULONG count = --refs_;
        if (count == 0) delete this;
        return count;
    }
    HRESULT STDMETHODCALLTYPE QueryInterface(REFIID iid, void** object) override {
        if (!object) return E_POINTER;
        *object = nullptr;
        if (iid == IID_IUnknown || iid == __uuidof(Interface)) {
            *object = static_cast<Interface*>(this);
            AddRef();
            return S_OK;
        }
        return E_NOINTERFACE;
    }
    HRESULT STDMETHODCALLTYPE Invoke(Args... args) override { return fn_(args...); }

private:
    std::atomic<ULONG> refs_{1};
    Fn fn_;
};

std::wstring userDataFolder() {
    wchar_t* localAppData = nullptr;
    std::wstring base;
    if (SUCCEEDED(SHGetKnownFolderPath(FOLDERID_LocalAppData, 0, nullptr, &localAppData)) && localAppData) {
        base = localAppData;
        CoTaskMemFree(localAppData);
    }
    if (base.empty()) return {};
    return base + L"\\d1reimagined\\webview2";
}

bool loadRcData(HINSTANCE instance, int id, std::vector<unsigned char>& out) {
    HRSRC resource = FindResourceW(instance, MAKEINTRESOURCEW(id), RT_RCDATA);
    if (!resource) return false;
    HGLOBAL memory = LoadResource(instance, resource);
    if (!memory) return false;
    const DWORD size = SizeofResource(instance, resource);
    const void* data = LockResource(memory);
    if (!data || size == 0) return false;
    const auto* bytes = static_cast<const unsigned char*>(data);
    out.assign(bytes, bytes + size);
    return true;
}

const wchar_t* contentTypeFor(const std::wstring& relative) {
    auto endsWith = [&](const wchar_t* suffix) {
        const size_t length = wcslen(suffix);
        return relative.size() >= length &&
               _wcsicmp(relative.c_str() + relative.size() - length, suffix) == 0;
    };
    if (endsWith(L".html")) return L"text/html; charset=utf-8";
    if (endsWith(L".js") || endsWith(L".mjs")) return L"application/javascript; charset=utf-8";
    if (endsWith(L".css")) return L"text/css; charset=utf-8";
    if (endsWith(L".png")) return L"image/png";
    return L"application/octet-stream";
}

bool loadAssetBytes(HINSTANCE instance, const std::wstring& relative, std::vector<unsigned char>& out) {
#ifndef NDEBUG
    wchar_t devDir[MAX_PATH]{};
    const DWORD length = GetEnvironmentVariableW(L"D1_LAUNCHER_UI_DIR", devDir, MAX_PATH);
    if (length > 0 && length < MAX_PATH) {
        std::ifstream file(std::filesystem::path(devDir) / relative, std::ios::binary);
        if (file) {
            out.assign(std::istreambuf_iterator<char>(file), std::istreambuf_iterator<char>());
            return true;
        }
    }
#endif
    if (relative == L"index.html") return loadRcData(instance, IDR_UI_INDEX_HTML, out);
    if (relative == L"assets/app.js") return loadRcData(instance, IDR_UI_APP_JS, out);
    if (relative == L"assets/app.css") return loadRcData(instance, IDR_UI_APP_CSS, out);
    if (relative == L"assets/mark.png") return loadRcData(instance, IDR_MARK_PNG, out);
    return false;
}

void showMissingRuntimeDialog(HWND hwnd) {
    MessageBoxW(hwnd,
                L"Microsoft Edge WebView2 Runtime is required for the new Destiny launcher UI. "
                L"The standard update screen will be used instead.",
                L"Destiny launcher", MB_OK | MB_ICONERROR);
}

}  // namespace

struct WebViewHost::Impl {
    HWND hwnd = nullptr;
    HINSTANCE instance = nullptr;
    WebMessageCallback onMessage;
    ICoreWebView2Environment* environment = nullptr;
    ICoreWebView2Controller* controller = nullptr;
    ICoreWebView2* webview = nullptr;
    std::vector<std::string> pendingMessages;
    bool alive = true;
    bool failed = false;
    bool visible = false;
};

WebViewHost::~WebViewHost() { destroy(); }

bool WebViewHost::create(HWND hwnd, HINSTANCE instance, WebMessageCallback onMessage) {
    destroy();
    auto impl = std::make_shared<Impl>();
    impl_ = impl;
    impl->hwnd = hwnd;
    impl->instance = instance;
    impl->onMessage = std::move(onMessage);
    ready_ = false;

    const std::wstring dataFolder = userDataFolder();
    using EnvHandler = ComHandler<ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler, HRESULT,
                                  ICoreWebView2Environment*>;
    auto* envHandler = new EnvHandler([impl](HRESULT result, ICoreWebView2Environment* environment) -> HRESULT {
        if (!impl->alive) return S_OK;
        if (FAILED(result) || !environment) {
            impl->failed = true;
            if (result == HRESULT_FROM_WIN32(ERROR_FILE_NOT_FOUND)) showMissingRuntimeDialog(impl->hwnd);
            return S_OK;
        }
        impl->environment = environment;
        impl->environment->AddRef();

        using CtrlHandler = ComHandler<ICoreWebView2CreateCoreWebView2ControllerCompletedHandler, HRESULT,
                                       ICoreWebView2Controller*>;
        auto* ctrlHandler = new CtrlHandler([impl](HRESULT result, ICoreWebView2Controller* controller) -> HRESULT {
            if (!impl->alive) return S_OK;
            if (FAILED(result) || !controller) {
                impl->failed = true;
                return S_OK;
            }
            impl->controller = controller;
            impl->controller->AddRef();
            if (FAILED(impl->controller->get_CoreWebView2(&impl->webview)) || !impl->webview) {
                impl->failed = true;
                return S_OK;
            }

            ICoreWebView2Settings* settings = nullptr;
            if (SUCCEEDED(impl->webview->get_Settings(&settings)) && settings) {
#ifndef NDEBUG
                const bool devtools = GetEnvironmentVariableW(L"D1_LAUNCHER_UI_DEVTOOLS", nullptr, 0) > 0;
#else
                const bool devtools = false;
#endif
                settings->put_AreDevToolsEnabled(devtools ? TRUE : FALSE);
                settings->put_AreDefaultContextMenusEnabled(devtools ? TRUE : FALSE);
                settings->put_IsStatusBarEnabled(FALSE);
                settings->put_IsZoomControlEnabled(FALSE);
                settings->put_IsBuiltInErrorPageEnabled(FALSE);
                settings->Release();
            }

            EventRegistrationToken token{};
            impl->webview->AddWebResourceRequestedFilter(L"https://ui.d1reimagined.local/*",
                                                          COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL);
            std::weak_ptr<Impl> weak = impl;
            using ResourceHandler = ComHandler<ICoreWebView2WebResourceRequestedEventHandler, ICoreWebView2*,
                                               ICoreWebView2WebResourceRequestedEventArgs*>;
            auto* resourceHandler = new ResourceHandler([weak](ICoreWebView2*, auto* args) -> HRESULT {
                auto impl = weak.lock();
                if (!impl || !impl->alive) return S_OK;
                ICoreWebView2WebResourceRequest* request = nullptr;
                if (FAILED(args->get_Request(&request)) || !request) return S_OK;
                LPWSTR rawUri = nullptr;
                const HRESULT uriResult = request->get_Uri(&rawUri);
                request->Release();
                if (FAILED(uriResult) || !rawUri) return S_OK;
                std::wstring uri(rawUri);
                CoTaskMemFree(rawUri);

                if (uri.rfind(kOriginPrefix, 0) != 0) return S_OK;
                std::wstring relative = uri.substr(wcslen(kOriginPrefix));
                const size_t query = relative.find_first_of(L"?#");
                if (query != std::wstring::npos) relative.resize(query);
                if (relative.empty()) relative = L"index.html";
                if (relative.find(L"..") != std::wstring::npos) return S_OK;

                std::vector<unsigned char> bytes;
                ICoreWebView2WebResourceResponse* response = nullptr;
                if (!loadAssetBytes(impl->instance, relative, bytes)) {
                    impl->environment->CreateWebResourceResponse(nullptr, 404, L"Not Found", kCspHeaders, &response);
                } else {
                    IStream* stream = SHCreateMemStream(bytes.data(), static_cast<UINT>(bytes.size()));
                    const std::wstring headers = std::wstring(L"Content-Type: ") + contentTypeFor(relative) + L"\r\n" + kCspHeaders;
                    impl->environment->CreateWebResourceResponse(stream, 200, L"OK", headers.c_str(), &response);
                    if (stream) stream->Release();
                }
                if (response) {
                    args->put_Response(response);
                    response->Release();
                }
                return S_OK;
            });
            impl->webview->add_WebResourceRequested(resourceHandler, &token);
            resourceHandler->Release();

            using NavHandler = ComHandler<ICoreWebView2NavigationStartingEventHandler, ICoreWebView2*,
                                          ICoreWebView2NavigationStartingEventArgs*>;
            auto* navHandler = new NavHandler([](ICoreWebView2*, auto* args) -> HRESULT {
                LPWSTR rawUri = nullptr;
                bool allowed = false;
                if (SUCCEEDED(args->get_Uri(&rawUri)) && rawUri) {
                    allowed = std::wstring_view(rawUri).rfind(kOriginPrefix, 0) == 0;
                    CoTaskMemFree(rawUri);
                }
                if (!allowed) args->put_Cancel(TRUE);
                return S_OK;
            });
            impl->webview->add_NavigationStarting(navHandler, &token);
            navHandler->Release();

            using NewWindowHandler = ComHandler<ICoreWebView2NewWindowRequestedEventHandler, ICoreWebView2*,
                                                ICoreWebView2NewWindowRequestedEventArgs*>;
            auto* newWindowHandler = new NewWindowHandler([](ICoreWebView2*, auto* args) -> HRESULT {
                args->put_Handled(TRUE);
                return S_OK;
            });
            impl->webview->add_NewWindowRequested(newWindowHandler, &token);
            newWindowHandler->Release();

            using MessageHandler = ComHandler<ICoreWebView2WebMessageReceivedEventHandler, ICoreWebView2*,
                                              ICoreWebView2WebMessageReceivedEventArgs*>;
            auto* messageHandler = new MessageHandler([weak](ICoreWebView2*, auto* args) -> HRESULT {
                auto impl = weak.lock();
                if (!impl || !impl->alive) return S_OK;
                LPWSTR json = nullptr;
                if (SUCCEEDED(args->get_WebMessageAsJson(&json)) && json) {
                    const std::string utf8 = d1lw::narrow(json);
                    CoTaskMemFree(json);
                    if (impl->onMessage) impl->onMessage(utf8);
                }
                return S_OK;
            });
            impl->webview->add_WebMessageReceived(messageHandler, &token);
            messageHandler->Release();

            RECT bounds{};
            GetClientRect(impl->hwnd, &bounds);
            impl->controller->put_Bounds(bounds);
            impl->controller->put_IsVisible(impl->visible ? TRUE : FALSE);
            impl->webview->Navigate(kStartUrl);
            return S_OK;
        });

        const HRESULT created = impl->environment->CreateCoreWebView2Controller(impl->hwnd, ctrlHandler);
        ctrlHandler->Release();
        if (FAILED(created)) impl->failed = true;
        return S_OK;
    });

    const HRESULT result = CreateCoreWebView2EnvironmentWithOptions(
        nullptr, dataFolder.empty() ? nullptr : dataFolder.c_str(), nullptr, envHandler);
    envHandler->Release();
    if (FAILED(result)) {
        impl->failed = true;
        if (result == HRESULT_FROM_WIN32(ERROR_FILE_NOT_FOUND)) showMissingRuntimeDialog(hwnd);
        return false;
    }
    return true;
}

void WebViewHost::destroy() {
    auto impl = std::move(impl_);
    impl_.reset();
    ready_ = false;
    visible_ = false;
    if (!impl) return;
    impl->alive = false;
    if (impl->controller) {
        impl->controller->Close();
        impl->controller->Release();
    }
    if (impl->webview) impl->webview->Release();
    if (impl->environment) impl->environment->Release();
}

void WebViewHost::resize(RECT bounds) {
    if (impl_ && impl_->controller) impl_->controller->put_Bounds(bounds);
}

void WebViewHost::setVisible(bool visible) {
    visible_ = visible;
    if (!impl_) return;
    impl_->visible = visible;
    if (impl_->controller) impl_->controller->put_IsVisible(visible ? TRUE : FALSE);
}

bool WebViewHost::failed() const { return impl_ && impl_->failed; }

void WebViewHost::postMessageJson(const std::string& jsonUtf8) {
    if (!impl_) return;
    if (!ready_ || !impl_->webview) {
        impl_->pendingMessages.push_back(jsonUtf8);
        return;
    }
    impl_->webview->PostWebMessageAsJson(d1lw::widen(jsonUtf8).c_str());
}

void WebViewHost::markUiReady() {
    ready_ = true;
    if (!impl_ || !impl_->webview) return;
    auto queued = std::move(impl_->pendingMessages);
    impl_->pendingMessages.clear();
    for (const std::string& message : queued) {
        impl_->webview->PostWebMessageAsJson(d1lw::widen(message).c_str());
    }
}

}  // namespace d1ui

#else

namespace d1ui {
struct WebViewHost::Impl {};
WebViewHost::~WebViewHost() = default;
bool WebViewHost::create(HWND, HINSTANCE, WebMessageCallback) { return false; }
void WebViewHost::destroy() {}
void WebViewHost::resize(RECT) {}
void WebViewHost::setVisible(bool) {}
bool WebViewHost::failed() const { return false; }
void WebViewHost::postMessageJson(const std::string&) {}
void WebViewHost::markUiReady() {}
}  // namespace d1ui

#endif

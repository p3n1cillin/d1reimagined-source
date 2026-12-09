// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - playing on the hosted servers, the Windows side (see hosted_win.h). TLS certificates are always validated (no security
// flag is ever turned off) and redirects are never followed, as for "Send report".
#include "hosted_win.h"

#include <shellapi.h>
#include <sddl.h>
#include <winhttp.h>

#include <algorithm>
#include <mutex>

#include "d1l/session.h"
#include "win_util.h"

#ifndef D1L_VERSION
#define D1L_VERSION ""
#endif

namespace d1_hosted {
namespace {

using d1lw::narrow;
using d1lw::widen;

// Leaked on purpose: a report worker that is still running when the launcher quits must not meet a destroyed mutex or string.
std::mutex& secretLockRef() {
    static std::mutex* m = new std::mutex;
    return *m;
}
std::string& rememberedNameRef() {
    static std::string* name = new std::string;
    return *name;
}
std::string& rememberedUrlRef() {
    static std::string* url = new std::string;
    return *url;
}

struct Handle {
    HINTERNET h = nullptr;
    explicit Handle(HINTERNET v = nullptr) : h(v) {}
    ~Handle() {
        if (h) WinHttpCloseHandle(h);
    }
    Handle(const Handle&) = delete;
    Handle& operator=(const Handle&) = delete;
};

std::wstring keyFolder() {
    const std::wstring base = d1lw::envVar(L"LOCALAPPDATA");
    return base.empty() ? std::wstring() : base + L"\\d1reimagined";
}

// An owner-only security descriptor ("D:P(A;;FA;;;<this user's SID>)"): nobody else, no inherited entries. Null when it cannot be made.
PSECURITY_DESCRIPTOR ownerOnlyDescriptor() {
    HANDLE token = nullptr;
    if (!OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &token)) return nullptr;
    DWORD need = 0;
    GetTokenInformation(token, TokenUser, nullptr, 0, &need);
    std::vector<unsigned char> buf(need ? need : 1);
    PSECURITY_DESCRIPTOR sd = nullptr;
    if (need && GetTokenInformation(token, TokenUser, buf.data(), need, &need)) {
        LPWSTR sidText = nullptr;
        if (ConvertSidToStringSidW(reinterpret_cast<TOKEN_USER*>(buf.data())->User.Sid, &sidText)) {
            const std::wstring sddl = std::wstring(L"D:P(A;;FA;;;") + sidText + L")";
            LocalFree(sidText);
            if (!ConvertStringSecurityDescriptorToSecurityDescriptorW(sddl.c_str(), SDDL_REVISION_1, &sd, nullptr)) sd = nullptr;
        }
    }
    CloseHandle(token);
    return sd;
}

}  // namespace

std::wstring keyFilePath() {
    const std::wstring dir = keyFolder();
    return dir.empty() ? std::wstring() : dir + L"\\tester-key.txt";
}

std::string loadKey() {
    const std::wstring file = keyFilePath();
    if (file.empty()) return {};
    std::string bytes = d1lw::readFile(file);
    const d1l::KeyParse p = d1l::parseKeyFile(bytes);
    wipe(bytes);
    return p.ok ? p.key : std::string();
}

KeyState keyState() {
    KeyState s;
    std::string key = loadKey();
    if (!key.empty()) {
        s.present = true;
        s.masked = d1l::maskKey(key);
    }
    wipe(key);
    return s;
}

void wipe(std::string& secret) {
    if (!secret.empty()) SecureZeroMemory(secret.data(), secret.size());
    secret.clear();
}

bool saveKey(const std::string& key, std::string& error) {
    if (!d1l::parseTesterKey(key).ok || d1l::parseTesterKey(key).key != key) {
        error = "That is not a tester key.";
        return false;
    }
    const std::wstring file = keyFilePath();
    if (file.empty()) {
        error = "Destiny cannot tell where to keep your key on this PC.";
        return false;
    }
    d1lw::makeDirs(keyFolder());
    SECURITY_ATTRIBUTES sa{sizeof(SECURITY_ATTRIBUTES), nullptr, FALSE};
    PSECURITY_DESCRIPTOR sd = ownerOnlyDescriptor();
    sa.lpSecurityDescriptor = sd;  // null: the folder's own rights (this user's profile), as for every file Destiny keeps
    // Written beside the file, then renamed over it: a failure never leaves half a key, and the old key stays until the new one is in place.
    const std::wstring tmp = file + L".tmp";
    HANDLE f = CreateFileW(tmp.c_str(), GENERIC_WRITE, 0, sd ? &sa : nullptr, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL | FILE_FLAG_WRITE_THROUGH, nullptr);
    if (sd) LocalFree(sd);
    if (f == INVALID_HANDLE_VALUE) {
        error = "Destiny could not keep your key on this PC (Windows error " + std::to_string(GetLastError()) + ").";
        return false;
    }
    std::string bytes = d1l::keyFileText(key);
    DWORD put = 0;
    const BOOL wrote = WriteFile(f, bytes.data(), static_cast<DWORD>(bytes.size()), &put, nullptr);
    const BOOL flushed = wrote && FlushFileBuffers(f);
    const bool sizeOk = put == bytes.size();
    CloseHandle(f);
    wipe(bytes);
    if (!wrote || !flushed || !sizeOk || !MoveFileExW(tmp.c_str(), file.c_str(), MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH)) {
        DeleteFileW(tmp.c_str());
        error = "Destiny could not keep your key on this PC.";
        return false;
    }
    return true;
}

d1l::Servers servers(bool testerMode) {
    const std::wstring appdata = d1lw::envVar(L"APPDATA");
    std::string value;
    if (!appdata.empty()) {
        const auto knobs = d1l::parseKnobs(d1lw::readFile(appdata + L"\\d1reimagined\\launcher.env"));
        if (const auto it = knobs.find(d1l::kKnobServers); it != knobs.end()) value = it->second;
    }
    return d1l::serversFor(value, testerMode);
}

bool saveServers(d1l::Servers mode, std::string& error) {
    const std::wstring appdata = d1lw::envVar(L"APPDATA");
    if (appdata.empty()) {
        error = "Destiny cannot tell where to keep your settings on this PC.";
        return false;
    }
    const std::wstring dir = appdata + L"\\d1reimagined";
    const std::wstring file = dir + L"\\launcher.env";
    d1lw::makeDirs(dir);
    if (!d1lw::writeFile(file, d1l::setServersKnob(d1lw::readFile(file), mode))) {
        error = "Destiny could not save your servers choice on this PC.";
        return false;
    }
    return true;
}

namespace {

// One HTTPS request to the site with the key as a Bearer token: TLS 1.2/1.3 only, certificates always checked, no redirects, the answer
// read up to kRelayBodyMax bytes (+1, which makes an oversized answer recognisable). `status` 0 = no answer. `sendBody` (PUT) goes out as JSON.
struct HttpAnswer {
    int status = 0;
    std::string body, retryAfter;
};
HttpAnswer siteRequest(const wchar_t* method, const char* endpoint, const std::string& key, const std::string& sendBody) {
    HttpAnswer fail;  // status 0
    URL_COMPONENTSW u{};
    u.dwStructSize = sizeof u;
    u.dwSchemeLength = u.dwHostNameLength = u.dwUrlPathLength = u.dwExtraInfoLength = static_cast<DWORD>(-1);
    const std::wstring url = widen(endpoint);
    if (!WinHttpCrackUrl(url.c_str(), 0, 0, &u) || u.nScheme != INTERNET_SCHEME_HTTPS) return fail;
    const std::wstring host(u.lpszHostName, u.dwHostNameLength);
    const std::wstring path = std::wstring(u.lpszUrlPath, u.dwUrlPathLength) + std::wstring(u.lpszExtraInfo, u.dwExtraInfoLength);
    const std::wstring agent = widen(std::string("D1ReimaginedLauncher/") + D1L_VERSION);
    Handle session(WinHttpOpen(agent.c_str(), WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY, WINHTTP_NO_PROXY_NAME, WINHTTP_NO_PROXY_BYPASS, 0));
    if (!session.h) return fail;
    WinHttpSetTimeouts(session.h, 10000, 10000, 15000, 15000);
    DWORD protocols = 0x00000800 /* TLS 1.2 */ | 0x00002000 /* TLS 1.3 */;
    // Older Windows lacks TLS 1.3: then TLS 1.2 alone. If that is refused too the request fails; the default protocols are never used.
    if (!WinHttpSetOption(session.h, WINHTTP_OPTION_SECURE_PROTOCOLS, &protocols, sizeof protocols)) {
        protocols = 0x00000800;
        if (!WinHttpSetOption(session.h, WINHTTP_OPTION_SECURE_PROTOCOLS, &protocols, sizeof protocols)) return fail;
    }
    Handle connect(WinHttpConnect(session.h, host.c_str(), u.nPort, 0));
    if (!connect.h) return fail;
    Handle request(WinHttpOpenRequest(connect.h, method, path.c_str(), nullptr, WINHTTP_NO_REFERER, WINHTTP_DEFAULT_ACCEPT_TYPES, WINHTTP_FLAG_SECURE));
    if (!request.h) return fail;
    DWORD noRedirects = WINHTTP_DISABLE_REDIRECTS;  // a 3xx is an answer we do not follow
    if (!WinHttpSetOption(request.h, WINHTTP_OPTION_DISABLE_FEATURE, &noRedirects, sizeof noRedirects)) return fail;
    std::wstring header = L"Accept: application/json\r\n";
    if (!sendBody.empty()) header += L"Content-Type: application/json\r\n";
    header += L"Authorization: Bearer " + widen(key);
    const BOOL sent = WinHttpSendRequest(request.h, header.c_str(), static_cast<DWORD>(-1),
                                         sendBody.empty() ? WINHTTP_NO_REQUEST_DATA : const_cast<char*>(sendBody.data()), static_cast<DWORD>(sendBody.size()),
                                         static_cast<DWORD>(sendBody.size()), 0);
    if (!header.empty()) SecureZeroMemory(header.data(), header.size() * sizeof(wchar_t));
    if (!sent || !WinHttpReceiveResponse(request.h, nullptr)) return fail;
    DWORD status = 0, size = sizeof status;
    if (!WinHttpQueryHeaders(request.h, WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER, WINHTTP_HEADER_NAME_BY_INDEX, &status, &size,
                             WINHTTP_NO_HEADER_INDEX)) {
        return fail;
    }
    wchar_t retry[64] = L"";
    DWORD retrySize = sizeof retry;
    if (!WinHttpQueryHeaders(request.h, WINHTTP_QUERY_CUSTOM, L"Retry-After", retry, &retrySize, WINHTTP_NO_HEADER_INDEX)) retry[0] = L'\0';
    HttpAnswer out;
    out.status = static_cast<int>(status);
    out.retryAfter = narrow(retry);
    while (out.body.size() <= d1l::kRelayBodyMax) {
        DWORD avail = 0;
        if (!WinHttpQueryDataAvailable(request.h, &avail) || avail == 0) break;
        char buf[4096];
        DWORD got = 0;
        if (!WinHttpReadData(request.h, buf, std::min<DWORD>(avail, sizeof buf), &got) || got == 0) break;
        out.body.append(buf, got);
    }
    return out;
}

}  // namespace

d1l::RelayAnswer fetchRelay(const std::string& key) {
    HttpAnswer a = siteRequest(L"GET", d1l::kRelayEndpoint, key, {});
    d1l::RelayAnswer answer = d1l::parseRelayAnswer(a.status, a.body, a.retryAfter);
    wipe(a.body);
    return answer;
}

d1l::AccountAnswer fetchAccount(const std::string& key) {
    HttpAnswer a = siteRequest(L"GET", d1l::kAccountEndpoint, key, {});
    d1l::AccountAnswer answer = d1l::parseAccountAnswer(a.status, a.body, a.retryAfter, false);
    wipe(a.body);
    return answer;
}

d1l::AccountAnswer putAccount(const std::string& key, const std::string& name, const std::string& start) {
    const std::string body = d1l::accountPutBody(name, start);
    if (body.empty()) {  // never sent: the dialog checks the rule first
        d1l::AccountAnswer a;
        a.result = d1l::AccountResult::Rejected;
        a.message = d1l::kNameHint;
        return a;
    }
    HttpAnswer a = siteRequest(L"PUT", d1l::kAccountEndpoint, key, body);
    d1l::AccountAnswer answer = d1l::parseAccountAnswer(a.status, a.body, a.retryAfter, true);
    wipe(a.body);
    return answer;
}

// --- the account's local copy (account.json) and the name for reports and the session --------------------------------------------

std::wstring accountFilePath() {
    const std::wstring dir = keyFolder();
    return dir.empty() ? std::wstring() : dir + L"\\account.json";
}

bool loadAccountCache(d1l::Account& out) {
    out = {};
    const std::wstring file = accountFilePath();
    if (file.empty()) return false;
    return d1l::parseAccountCache(d1lw::readFile(file), out);
}

void saveAccountCache(const d1l::Account& a) {
    const std::wstring file = accountFilePath();
    if (file.empty() || a.name.empty()) return;
    d1lw::makeDirs(keyFolder());
    const std::wstring tmp = file + L".tmp";  // beside it, then renamed over: never half a file
    if (!d1lw::writeFile(tmp, d1l::accountCacheText(a)) || !MoveFileExW(tmp.c_str(), file.c_str(), MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH)) {
        DeleteFileW(tmp.c_str());
    }
}

void rememberAccountName(const std::string& name) {
    std::lock_guard<std::mutex> g(secretLockRef());
    rememberedNameRef() = name;
}

void rememberRelayUrl(const std::string& url) {
    std::lock_guard<std::mutex> g(secretLockRef());
    rememberedUrlRef() = url;
}

std::vector<std::string> secretsForRedaction() {
    std::vector<std::string> out;
    {
        std::lock_guard<std::mutex> g(secretLockRef());
        if (!rememberedUrlRef().empty()) out.push_back(rememberedUrlRef());
        if (!rememberedNameRef().empty()) out.push_back(rememberedNameRef());
    }
    {   // the Guardian name of the saved account (also when this run never asked): a report must not carry it
        d1l::Account saved;
        if (loadAccountCache(saved)) out.push_back(saved.name);
    }
    std::string key = loadKey();
    if (!key.empty()) out.push_back(key);
    wipe(key);
    return out;
}

std::wstring childEnvironment(const std::string& relayUrl, const std::string& playerName) {
    std::vector<std::wstring> current;
    if (LPWCH block = GetEnvironmentStringsW()) {
        for (const wchar_t* p = block; *p;) {
            const size_t n = wcslen(p);
            current.emplace_back(p, n);
            p += n + 1;
        }
        FreeEnvironmentStringsW(block);
    }
    // The Guardian name goes only when there is one (a valid name): without it the variable is dropped, and the session signs in as D1Guardian.
    current = d1l::withEnvEntry(current, d1l::kPlayerNameEnv, d1l::accountNameOk(playerName) ? widen(playerName) : std::wstring());
    return d1l::childEnvironmentBlock(current, d1l::kRelayUrlEnv, widen(relayUrl));
}

bool underWine() {
    static const bool wine = GetProcAddress(GetModuleHandleW(L"ntdll.dll"), "wine_get_version") != nullptr;
    return wine;
}

void openDiscordInvite() { ShellExecuteW(nullptr, L"open", L"https://d1reimagined.com/discord", nullptr, nullptr, SW_SHOWNORMAL); }

}  // namespace d1_hosted

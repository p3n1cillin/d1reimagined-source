// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// D1 Reimagined launcher - the tester's account on our servers (see d1l/account.h).
#include "d1l/account.h"

#include <cwctype>

#include "d1l/hosted.h"
#include "d1l/json.h"

namespace d1l {

namespace {

bool nameChar(char c) {
    return (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c == '_' || c == '-';
}

bool startOk(std::string_view s) { return s == kStartFresh || s == kStartGeared; }

std::wstring upperEntryName(const std::wstring& entry) {
    const size_t eq = entry.find(L'=', entry.empty() || entry[0] != L'=' ? 0 : 1);
    std::wstring name = entry.substr(0, eq);
    for (wchar_t& c : name) c = static_cast<wchar_t>(std::towupper(c));
    return name;
}

// An Account from an object {"name", "account", "start"}; false when a member is missing or has a wrong shape.
bool accountFrom(const Json& json, Account& out) {
    const Json* n = json.find("name");
    const Json* id = json.find("account");
    const Json* st = json.find("start");
    if (!n || !n->isString() || !accountNameOk(n->asString())) return false;
    if (!id || !id->isString() || !accountIdOk(id->asString())) return false;
    Account a;
    a.name = n->asString();
    a.id = id->asString();
    if (st && st->isString()) {
        if (!startOk(st->asString())) return false;
        a.start = st->asString();
    } else if (st && st->type() != Json::Type::Null) {
        return false;
    }
    out = std::move(a);
    return true;
}

}  // namespace

bool accountNameOk(std::string_view name) {
    if (name.size() < kNameMin || name.size() > kNameMax) return false;
    for (const char c : name) {
        if (!nameChar(c)) return false;
    }
    return true;
}

bool accountIdOk(std::string_view id) {
    if (id.size() != 13 || id[0] != 'a') return false;
    for (size_t i = 1; i < id.size(); ++i) {
        const char c = id[i];
        if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f'))) return false;
    }
    return true;
}

AccountAnswer parseAccountAnswer(int status, std::string_view body, std::string_view retryAfter, bool isPut) {
    AccountAnswer a;
    a.status = status;
    if (status <= 0) {
        a.result = AccountResult::Unreachable;
        return a;
    }
    const bool tooBig = body.size() > kRelayBodyMax;
    Json json;
    std::string err;
    const bool parsed = !tooBig && Json::parse(body, json, err) && json.isObject();
    switch (status) {
    case 200: {
        a.result = AccountResult::Unknown;
        Account acct;
        if (parsed && accountFrom(json, acct)) {
            a.result = AccountResult::Ok;
            a.account = std::move(acct);
        }
        return a;
    }
    case 404:
        // Only the server's own "no_account" opens Guardian creation; a website without accounts answers {"error":"not_found"}.
        a.result = AccountResult::Unknown;
        if (!isPut && parsed) {
            if (const Json* e = json.find("error"); e && e->isString() && e->asString() == "no_account") a.result = AccountResult::NoAccount;
        }
        return a;
    case 401:
    case 403: a.result = AccountResult::KeyRefused; return a;
    case 400:
    case 409:
        if (!isPut) {
            a.result = AccountResult::Unknown;
            return a;
        }
        a.result = AccountResult::Rejected;
        if (parsed) {
            if (const Json* m = json.find("message"); m && m->isString()) a.message = cleanServerMessage(m->asString());
        }
        if (a.message.empty()) a.message = accountRejectedFallback(status);
        return a;
    case 429:
        a.result = AccountResult::TooMany;
        a.retryAfterMinutes = retryAfterMinutesOf(retryAfter);
        return a;
    case 503: a.result = AccountResult::Paused; return a;
    default: a.result = AccountResult::Unknown; return a;
    }
}

std::string accountPutBody(std::string_view name, std::string_view start) {
    if (!accountNameOk(name) || (!start.empty() && !startOk(start))) return {};
    Json body = Json::object();
    body["name"] = Json::string(std::string(name));
    if (!start.empty()) body["start"] = Json::string(std::string(start));
    return body.dump(0);
}

std::string accountCacheText(const Account& a) {
    Json j = Json::object();
    j["name"] = Json::string(a.name);
    j["account"] = Json::string(a.id);
    j["start"] = a.start.empty() ? Json() : Json::string(a.start);
    return j.dump(2) + "\n";
}

bool parseAccountCache(std::string_view bytes, Account& out) {
    out = {};
    if (bytes.size() > kRelayBodyMax) return false;
    if (bytes.substr(0, 3) == "\xEF\xBB\xBF") bytes.remove_prefix(3);
    Json json;
    std::string err;
    if (!Json::parse(bytes, json, err) || !json.isObject()) return false;
    return accountFrom(json, out);
}

std::string accountLogLine(const Account& a) { return "account set (" + a.id + ")"; }

std::string accountStartText(const Account& a) {
    if (a.start == kStartFresh) return "Started: fresh";
    if (a.start == kStartGeared) return "Started: geared";
    return {};
}

std::string accountRejectedFallback(int status) {
    return status == 409 ? "That name is taken." : "That name or start choice was not accepted. Try another.";
}

std::string accountFailedText(const AccountAnswer& a) {
    switch (a.result) {
    case AccountResult::TooMany:
        return a.retryAfterMinutes > 0 ? "You have asked too many times in a row. Try again in " + std::to_string(a.retryAfterMinutes) +
                                             (a.retryAfterMinutes == 1 ? " minute." : " minutes.")
                                       : "You have asked too many times in a row. Try again in a little while.";
    case AccountResult::Paused: return "The servers are not taking changes at the moment. Please try again later.";
    case AccountResult::Unreachable: return "Can't reach d1reimagined.com. Check your internet connection and try again.";
    default: return "The servers gave an answer Destiny does not understand (status " + std::to_string(a.status) + "). Try again in a little while.";
    }
}

std::vector<std::wstring> withEnvEntry(const std::vector<std::wstring>& current, std::wstring_view name, std::wstring_view value) {
    std::wstring want(name);
    for (wchar_t& c : want) c = static_cast<wchar_t>(std::towupper(c));
    std::vector<std::wstring> out;
    for (const std::wstring& e : current) {
        if (e.empty() || upperEntryName(e) == want) continue;
        out.push_back(e);
    }
    if (!value.empty()) out.push_back(std::wstring(name) + L"=" + std::wstring(value));
    return out;
}

}  // namespace d1l

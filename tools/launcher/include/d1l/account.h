// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Project Tiger launcher - the tester's account on our servers: the Guardian name and the start choice. The name rule, the answers of
// GET and PUT https://d1reimagined.com/api/tester/account, the body of the PUT, the local copy (account.json, display only) and the
// environment entry that carries the name to a hosted session. Portable (std only), unit tested. The WinHTTP call and the dialog are
// src/hosted_win.cpp and src/account_ui.cpp.
//
// Secrets: the tester key is never put here. The name is shown to the tester and sent to the session, but never logged or put in a
// report (it is in the redaction list); a log says "account set (a...)" with the account id only.
#pragma once

#include <string>
#include <string_view>
#include <vector>

namespace d1l {

// --- the name rule (the same one the server and tools/ps4_setup/D1Paths.ps1 use) -------------------------------------------------
// ^[A-Za-z0-9_-]{3,16}$
constexpr std::size_t kNameMin = 3;
constexpr std::size_t kNameMax = 16;
bool accountNameOk(std::string_view name);
constexpr const char* kNameHint = "3 to 16 letters, digits, _ or -";

// --- the answers -------------------------------------------------------------------------------------------------------------
constexpr const char* kAccountEndpoint = "https://d1reimagined.com/api/tester/account";
constexpr const char* kStartFresh = "fresh";
constexpr const char* kStartGeared = "geared";

struct Account {
    std::string name;     // a valid name (accountNameOk)
    std::string id;       // "a" and 12 lowercase hex characters
    std::string start;    // "fresh", "geared" or "" (null: the lab account)
};
// "a" and exactly 12 lowercase hexadecimal characters.
bool accountIdOk(std::string_view id);

// What an account request came to. Rejected is a 400 or 409 of a PUT: `message` says why and the tester stays in the dialog.
enum class AccountResult { Ok, NoAccount, KeyRefused, Rejected, TooMany, Paused, Unreachable, Unknown };
struct AccountAnswer {
    AccountResult result = AccountResult::Unreachable;
    int status = 0;             // the HTTP status, 0 when there was no answer
    Account account;            // Ok only
    std::string message;        // Rejected: the server's "message", cleaned (a fixed sentence when the answer had none)
    int retryAfterMinutes = 0;  // 429, as in RelayAnswer
};
// 200 needs {"name": <valid>, "account": <valid id>, "start": "fresh"|"geared"|null} (else Unknown); 404 on a GET is NoAccount only when the body is
// {"error":"no_account"} (any other 404, and a 404 on a PUT, is Unknown: a website without accounts answers not_found); 401 and 403 KeyRefused; 400 and 409 on a PUT Rejected (on a GET Unknown); 429 TooMany; 503 Paused; anything
// else Unknown. The body is read up to kRelayBodyMax bytes, `retryAfter` is the Retry-After header, as for parseRelayAnswer.
AccountAnswer parseAccountAnswer(int status, std::string_view body, std::string_view retryAfter, bool isPut);

// The body of the PUT: {"name":"<name>","start":"<start>"}; "start" is left out when `start` is empty (a rename). "" when the name is
// not valid or the start is neither "fresh" nor "geared" nor empty.
std::string accountPutBody(std::string_view name, std::string_view start);

// --- the local copy: account.json (display only; refreshed at every hosted Play) --------------------------------------------------
std::string accountCacheText(const Account& a);
// An Account from the file's bytes; false (and `out` empty) when it is not a valid one. Never fails on extra members.
bool parseAccountCache(std::string_view bytes, Account& out);

// --- text --------------------------------------------------------------------------------------------------------------------
// The line for the launcher's event log: "account set (a0123456789ab)". Never the name.
std::string accountLogLine(const Account& a);
// "Started: fresh" / "Started: geared"; "" when the account has no start.
std::string accountStartText(const Account& a);
// What a refused PUT shows when the server's answer had no message.
std::string accountRejectedFallback(int status);
// The dialog texts for a GET or PUT that is not Ok, NoAccount, Rejected or KeyRefused (those have their own screens): the play goes
// on without a name, so these are only for the Settings rename, where the tester is waiting. Fixed words.
std::string accountFailedText(const AccountAnswer& a);

// --- the session's environment -----------------------------------------------------------------------------------------------
constexpr const wchar_t* kPlayerNameEnv = L"D1_PLAYER_NAME";
// `current` (entries as GetEnvironmentStringsW lists them) without any entry called `name` (any case), plus NAME=value when `value` is
// not empty. A hosted run that has no account drops the variable, so a value set on the tester's own PC never names the player.
std::vector<std::wstring> withEnvEntry(const std::vector<std::wstring>& current, std::wstring_view name, std::wstring_view value);

}  // namespace d1l

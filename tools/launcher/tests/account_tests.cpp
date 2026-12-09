// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Unit tests for the tester's account (d1l/account.h): the name rule, the answers of GET and PUT /api/tester/account (canned bodies, hostile
// ones too), the body of the PUT, the local copy, the log line and the environment entry. Synthetic text only; nothing here touches the
// network. Run: build.ps1 -Test.
#include <cstdio>
#include <string>
#include <vector>

#include "d1l/account.h"
#include "d1l/hosted.h"
#include "d1l/report.h"

namespace {
int failures = 0;
void expect(bool ok, const char* what, int line) {
    if (!ok) {
        std::fprintf(stderr, "FAIL line %d: %s\n", line, what);
        ++failures;
    }
}
#define EXPECT(cond) expect((cond), #cond, __LINE__)
bool has(const std::string& s, const std::string& part) { return s.find(part) != std::string::npos; }
}  // namespace

int main() {
    using namespace d1l;

    // --- the name rule: ^[A-Za-z0-9_-]{3,16}$
    EXPECT(accountNameOk("Ana"));
    EXPECT(accountNameOk("D1Guardian"));
    EXPECT(accountNameOk("a-b_c-9"));
    EXPECT(accountNameOk("ABCDEFGHIJKLMNOP"));    // 16
    EXPECT(!accountNameOk("ABCDEFGHIJKLMNOPQ"));  // 17
    EXPECT(!accountNameOk("ab"));                 // 2
    EXPECT(!accountNameOk(""));
    EXPECT(!accountNameOk("has space"));
    EXPECT(!accountNameOk("dot.name"));
    EXPECT(!accountNameOk("caf\xC3\xA9x"));       // not ASCII
    EXPECT(!accountNameOk(std::string("ab\ncd")));
    EXPECT(!accountNameOk(std::string("abc\0def", 7)));
    EXPECT(!accountNameOk("abc "));
    EXPECT(std::string(kNameHint) == "3 to 16 letters, digits, _ or -");

    // --- the account id: a and 12 lowercase hex
    EXPECT(accountIdOk("a0123456789ab"));
    EXPECT(!accountIdOk("A0123456789ab"));
    EXPECT(!accountIdOk("a0123456789AB"));
    EXPECT(!accountIdOk("a0123456789a"));
    EXPECT(!accountIdOk("a0123456789abc"));
    EXPECT(!accountIdOk("b0123456789ab"));
    EXPECT(!accountIdOk("a0123456789ag"));

    const std::string good = "{\"name\":\"Ana\",\"account\":\"a0123456789ab\",\"start\":\"fresh\"}";

    // --- GET 200
    {
        AccountAnswer a = parseAccountAnswer(200, good, "", false);
        EXPECT(a.result == AccountResult::Ok && a.status == 200);
        EXPECT(a.account.name == "Ana" && a.account.id == "a0123456789ab" && a.account.start == "fresh");
        a = parseAccountAnswer(200, "{\"name\":\"D1Lab\",\"account\":\"a0123456789ab\",\"start\":null}", "", false);
        EXPECT(a.result == AccountResult::Ok && a.account.start.empty() && a.account.name == "D1Lab");
        a = parseAccountAnswer(200, "{\"name\":\"Ana\",\"account\":\"a0123456789ab\",\"start\":\"geared\",\"extra\":[1,{\"x\":null}]}", "", false);
        EXPECT(a.result == AccountResult::Ok && a.account.start == "geared");
        a = parseAccountAnswer(200, "{\"name\":\"Ana\",\"account\":\"a0123456789ab\"}", "", false);  // no "start": the same as null
        EXPECT(a.result == AccountResult::Ok && a.account.start.empty());
        // A 200 that does not carry a valid account is not one.
        for (const char* bad : {"", "[]", "null", "{}", "not json", "{\"name\":\"Ana\"}", "{\"account\":\"a0123456789ab\"}",
                                "{\"name\":\"A\",\"account\":\"a0123456789ab\",\"start\":null}",
                                "{\"name\":\"has space\",\"account\":\"a0123456789ab\",\"start\":null}",
                                "{\"name\":\"Ana\",\"account\":\"x0123456789ab\",\"start\":null}",
                                "{\"name\":\"Ana\",\"account\":\"a0123456789ab\",\"start\":\"other\"}",
                                "{\"name\":\"Ana\",\"account\":\"a0123456789ab\",\"start\":7}",
                                "{\"name\":7,\"account\":\"a0123456789ab\",\"start\":null}"}) {
            const AccountAnswer b = parseAccountAnswer(200, bad, "", false);
            EXPECT(b.result == AccountResult::Unknown && b.account.name.empty());
        }
        EXPECT(parseAccountAnswer(200, std::string(kRelayBodyMax + 1, ' ') + good, "", false).result == AccountResult::Unknown);  // over the cap
    }

    // --- GET 404 / 401 / others
    {
        AccountAnswer a = parseAccountAnswer(404, "{\"error\":\"no_account\"}", "", false);
        EXPECT(a.result == AccountResult::NoAccount && a.status == 404);
        EXPECT(parseAccountAnswer(404, "{\"error\":\"not_found\"}", "", false).result == AccountResult::Unknown);
        EXPECT(parseAccountAnswer(404, "", "", false).result == AccountResult::Unknown);
        EXPECT(parseAccountAnswer(404, "garbage <html>", "", false).result == AccountResult::Unknown);
        EXPECT(parseAccountAnswer(404, "{\"error\":7}", "", false).result == AccountResult::Unknown);
        a = parseAccountAnswer(401, "{\"error\":\"key_invalid\"}", "", false);
        EXPECT(a.result == AccountResult::KeyRefused);
        EXPECT(parseAccountAnswer(403, "", "", false).result == AccountResult::KeyRefused);
        EXPECT(parseAccountAnswer(0, "", "", false).result == AccountResult::Unreachable);
        EXPECT(parseAccountAnswer(503, "", "", false).result == AccountResult::Paused);
        a = parseAccountAnswer(429, "", "120", false);
        EXPECT(a.result == AccountResult::TooMany && a.retryAfterMinutes == 2);
        EXPECT(parseAccountAnswer(429, "", "Wed, 21 Oct 2026 07:28:00 GMT", false).retryAfterMinutes == 0);
        for (const int st : {500, 502, 302, 418}) EXPECT(parseAccountAnswer(st, "{\"name\":\"Ana\"}", "", false).result == AccountResult::Unknown);
        // A GET never has a "name taken" answer: 400 and 409 are not understood there.
        EXPECT(parseAccountAnswer(409, "{\"message\":\"That name is taken.\"}", "", false).result == AccountResult::Unknown);
        EXPECT(parseAccountAnswer(400, "{\"message\":\"x\"}", "", false).result == AccountResult::Unknown);
    }

    // --- PUT 200 / 400 / 409 / 404
    {
        AccountAnswer a = parseAccountAnswer(200, good, "", true);
        EXPECT(a.result == AccountResult::Ok && a.account.name == "Ana");
        a = parseAccountAnswer(400, "{\"error\":\"name_invalid\",\"message\":\"That name is not allowed.\"}", "", true);
        EXPECT(a.result == AccountResult::Rejected && a.message == "That name is not allowed." && a.status == 400);
        a = parseAccountAnswer(409, "{\"error\":\"name_taken\",\"message\":\"That name is taken.\"}", "", true);
        EXPECT(a.result == AccountResult::Rejected && a.message == "That name is taken." && a.status == 409);
        // The message is cleaned like the relay's: control characters, bidi overrides and runs of blanks go, and it is cut.
        a = parseAccountAnswer(400, "{\"error\":\"start_invalid\",\"message\":\"  Pick\\u202e a\\n\\n  start\\u0007 now.  \"}", "", true);
        EXPECT(a.result == AccountResult::Rejected && a.message == "Pick a start now.");
        a = parseAccountAnswer(400, "{\"message\":\"" + std::string(500, 'x') + "\"}", "", true);
        EXPECT(a.result == AccountResult::Rejected && a.message.size() <= kServerMessageMax + 3 && a.message.size() > 50);
        // No usable message: a fixed sentence, never nothing.
        for (const char* body : {"", "not json", "{}", "{\"error\":\"name_taken\"}", "{\"message\":7}", "{\"message\":\"\\u0007\"}"}) {
            const AccountAnswer b = parseAccountAnswer(409, body, "", true);
            EXPECT(b.result == AccountResult::Rejected && b.message == "That name is taken.");
            const AccountAnswer c = parseAccountAnswer(400, body, "", true);
            EXPECT(c.result == AccountResult::Rejected && !c.message.empty());
        }
        EXPECT(parseAccountAnswer(404, "{\"error\":\"no_account\"}", "", true).result == AccountResult::Unknown);  // a rename of nothing
        EXPECT(parseAccountAnswer(401, "", "", true).result == AccountResult::KeyRefused);
        EXPECT(parseAccountAnswer(429, "", "30", true).retryAfterMinutes == 1);
        EXPECT(parseAccountAnswer(503, "", "", true).result == AccountResult::Paused);
    }

    // --- the body of the PUT
    {
        EXPECT(accountPutBody("Ana", "fresh") == "{\"name\":\"Ana\",\"start\":\"fresh\"}");
        EXPECT(accountPutBody("Ana", "geared") == "{\"name\":\"Ana\",\"start\":\"geared\"}");
        EXPECT(accountPutBody("Ana", "") == "{\"name\":\"Ana\"}");  // a rename leaves "start" out
        EXPECT(accountPutBody("Ana", "veteran").empty());
        EXPECT(accountPutBody("A", "fresh").empty());
        EXPECT(accountPutBody("bad\"name", "fresh").empty());  // nothing that needs escaping gets this far
        EXPECT(accountPutBody("", "").empty());
    }

    // --- the local copy
    {
        Account a;
        a.name = "Ana";
        a.id = "a0123456789ab";
        a.start = "geared";
        const std::string text = accountCacheText(a);
        Account back;
        EXPECT(parseAccountCache(text, back) && back.name == "Ana" && back.id == a.id && back.start == "geared");
        a.start.clear();
        EXPECT(has(accountCacheText(a), "\"start\": null"));
        EXPECT(parseAccountCache(accountCacheText(a), back) && back.start.empty());
        EXPECT(!has(accountCacheText(a), "d1t_"));  // there is no key member
        EXPECT(parseAccountCache(std::string("\xEF\xBB\xBF") + good, back) && back.name == "Ana");
        for (const char* bad : {"", "{}", "[1]", "{\"name\":\"Ana\"}", "{\"name\":\"..\",\"account\":\"a0123456789ab\"}", "garbage"}) {
            EXPECT(!parseAccountCache(bad, back) && back.name.empty() && back.id.empty());
        }
    }

    // --- logs never carry the name
    {
        Account a;
        a.name = "Ana";
        a.id = "a0123456789ab";
        a.start = "fresh";
        EXPECT(accountLogLine(a) == "account set (a0123456789ab)");
        EXPECT(!has(accountLogLine(a), "Ana"));
        EXPECT(accountStartText(a) == "Started: fresh");
        a.start = "geared";
        EXPECT(accountStartText(a) == "Started: geared");
        a.start.clear();
        EXPECT(accountStartText(a).empty());
        // A report hides the name when it is in the redaction list (hideSecretsIn is the report's own scrubber).
        const std::vector<std::string> secrets = {"Ana"};
        EXPECT(hideSecretsIn("signed in as Ana on this PC", secrets) == "signed in as (hidden) on this PC");
        AccountAnswer limited;
        limited.result = AccountResult::TooMany;
        limited.retryAfterMinutes = 1;
        EXPECT(has(accountFailedText(limited), "1 minute."));
        limited.result = AccountResult::Unreachable;
        EXPECT(has(accountFailedText(limited), "internet"));
    }

    // --- the environment entry
    {
        const std::vector<std::wstring> cur = {L"PATH=C:\\x", L"d1_player_name=old", L"Z=1"};
        auto out = withEnvEntry(cur, kPlayerNameEnv, L"Ana");
        EXPECT(out.size() == 3);
        bool found = false;
        for (const std::wstring& e : out) {
            EXPECT(e != L"d1_player_name=old");
            if (e == L"D1_PLAYER_NAME=Ana") found = true;
        }
        EXPECT(found);
        out = withEnvEntry(cur, kPlayerNameEnv, L"");  // no account: the variable is dropped, not passed on
        EXPECT(out.size() == 2);
        for (const std::wstring& e : out) EXPECT(e.find(L"player") == std::wstring::npos);
        // And it goes through the relay's block builder as one more entry.
        const std::wstring block = childEnvironmentBlock(withEnvEntry(cur, kPlayerNameEnv, L"Ana"), kRelayUrlEnv, L"wss://relay.example.test/ws/x");
        EXPECT(block.find(L"D1_PLAYER_NAME=Ana") != std::wstring::npos && block.find(L"D1_LAUNCHER_RELAY_URL=") != std::wstring::npos);
        EXPECT(block.size() >= 2 && block[block.size() - 1] == L'\0' && block[block.size() - 2] == L'\0');
        EXPECT(std::wstring(kPlayerNameEnv) == L"D1_PLAYER_NAME");
    }

    if (failures) {
        std::fprintf(stderr, "%d failure(s)\n", failures);
        return 1;
    }
    std::puts("account_tests: ok");
    return 0;
}

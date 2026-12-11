// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Unit tests for playing on the hosted servers (d1l/hosted.h and the hosted parts of d1l/setup.h and d1l/report.h): the mode rule, the
// tester key (shape, trimming, masking, file), the relay answer parser with hostile bodies, the retry decisions of exit codes 75 and 76,
// the child environment block, the redaction of the key and the address, and the Setup logic that follows the script's own list of
// checks. Synthetic text only: the key and the address below are made up. Nothing here touches the network. Run: build.ps1 -Test.
#include <cctype>
#include <cstdio>
#include <string>
#include <vector>

#include "d1l/hosted.h"
#include "d1l/report.h"
#include "d1l/setup.h"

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

std::size_t codePoints(const std::string& s) {
    std::size_t n = 0;
    for (const char c : s) n += (static_cast<unsigned char>(c) & 0xC0) != 0x80;
    return n;
}

d1l::CheckResult chk(const char* id, bool ok) { return {id, ok, "detail", ok ? "" : "fix"}; }
// The hosted list of rule E.
std::vector<d1l::CheckResult> hostedList() {
    std::vector<d1l::CheckResult> c;
    for (const char* id : {"pwsh", "game", "eboot_pin", "param_sfo", "packages", "emulator", "emulator_config", "relay"}) c.push_back(chk(id, true));
    return c;
}
}  // namespace

int main() {
    using namespace d1l;
    const std::string kKey = "d1t_0123456789ABCDEFGHJKMNPQRSTVWXYZ";  // made up
    const std::string kUrl = "wss://relay.example.test/ws/abc123";    // made up

    // --- the mode rule (A).
    EXPECT(serversFor("", true) == Servers::Hosted);
    EXPECT(serversFor("", false) == Servers::Local);
    EXPECT(serversFor("local", true) == Servers::Local);
    EXPECT(serversFor("hosted", false) == Servers::Hosted);
    EXPECT(serversFor("  Hosted \t", false) == Servers::Hosted);
    EXPECT(serversFor("LOCAL", true) == Servers::Local);
    EXPECT(serversFor("bogus", true) == Servers::Hosted);  // an unknown word is no value
    EXPECT(serversFor("bogus", false) == Servers::Local);
    EXPECT(std::string(serversKnobValue(Servers::Hosted)) == "hosted" && std::string(serversKnobValue(Servers::Local)) == "local");
    EXPECT(std::string(kKnobServers) == "D1_SERVERS");
    {
        const std::string added = setServersKnob("", Servers::Local);
        EXPECT(has(added, "D1_SERVERS=local"));
        const std::string preserved = setServersKnob("D1_FPS=60\nD1_SERVERS=hosted\nD1_DISCORD=0\n", Servers::Local);
        EXPECT(has(preserved, "D1_SERVERS=local") && has(preserved, "D1_FPS=60") && has(preserved, "D1_DISCORD=0"));
        const std::string back = setServersKnob(preserved, Servers::Hosted);
        EXPECT(has(back, "D1_SERVERS=hosted") && !has(back, "D1_SERVERS=local") && has(back, "D1_FPS=60"));
    }

    // --- the key: shape, trimming, case.
    {
        KeyParse p = parseTesterKey(kKey);
        EXPECT(p.ok && p.key == kKey);
        p = parseTesterKey("  \"" + kKey + "\"\r\n");
        EXPECT(p.ok && p.key == kKey);
        p = parseTesterKey("'" + kKey + "'");
        EXPECT(p.ok && p.key == kKey);
        p = parseTesterKey("`" + kKey + "`");
        EXPECT(p.ok && p.key == kKey);
        p = parseTesterKey("\xE2\x80\x9C" + kKey + "\xE2\x80\x9D");
        EXPECT(p.ok && p.key == kKey);
        p = parseTesterKey("\xEF\xBB\xBF" + kKey + "\xC2\xA0");
        EXPECT(p.ok && p.key == kKey);
        std::string lower = kKey;
        for (char& c : lower) c = static_cast<char>(std::tolower(static_cast<unsigned char>(c)));
        p = parseTesterKey(lower);
        EXPECT(p.ok && p.key == kKey);  // raised; the prefix stays d1t_
        p = parseTesterKey("D1T_" + kKey.substr(4));
        EXPECT(p.ok && p.key == kKey);
        EXPECT(parseTesterKey("").problem == KeyProblem::Empty);
        EXPECT(parseTesterKey(" \"\" ").problem == KeyProblem::Empty);
        EXPECT(parseTesterKey("hello world").problem == KeyProblem::WrongStart);
        EXPECT(parseTesterKey("d1x_" + kKey.substr(4)).problem == KeyProblem::WrongStart);
        EXPECT(parseTesterKey("d1t_0123").problem == KeyProblem::TooShort);
        EXPECT(parseTesterKey("d1").problem == KeyProblem::TooShort);
        EXPECT(parseTesterKey(kKey + "0").problem == KeyProblem::TooLong);
        EXPECT(parseTesterKey(std::string(100000, 'd')).problem == KeyProblem::TooLong);  // not looked at any further
        EXPECT(parseTesterKey("d1t_" + std::string(100000, '0')).problem == KeyProblem::TooLong);
        EXPECT(parseTesterKey("d1t_0123456789ABCDEFGHJKMNPQRSTVWXYI").problem == KeyProblem::BadCharacter);  // I is not Crockford
        EXPECT(parseTesterKey("d1t_0123456789ABCDEFGHJKMNPQRSTVWXYO").problem == KeyProblem::BadCharacter);
        EXPECT(parseTesterKey("d1t_0123456789ABCDEF GHJKMNPQRSTVWXY").problem == KeyProblem::BadCharacter);  // a blank inside
        EXPECT(parseTesterKey("d1t_0123456789ABCDEFGHJKMNPQRSTVWX\nZ").problem == KeyProblem::BadCharacter);
        for (const KeyProblem kp : {KeyProblem::Empty, KeyProblem::WrongStart, KeyProblem::TooShort, KeyProblem::TooLong, KeyProblem::BadCharacter}) {
            const std::string text = keyProblemText(kp);
            EXPECT(!text.empty() && !has(text, "!") && !has(text, "relay") && !has(text, "VPS") && !has(text, "hosted"));
        }
        EXPECT(keyProblemText(KeyProblem::None).empty());
    }

    // --- masking and the file.
    {
        const std::string masked = maskKey(kKey);
        EXPECT(codePoints(masked) == kKeyLength);
        EXPECT(masked.size() >= 4 && masked.substr(masked.size() - 4) == "WXYZ");
        EXPECT(!has(masked, "d1t_") && !has(masked, "0123") && !has(masked, "ABCD"));
        EXPECT(maskKey("short").empty() && maskKey("").empty());
        EXPECT(keyFileText(kKey) == kKey + "\n");
        EXPECT(parseKeyFile(keyFileText(kKey)).ok && parseKeyFile(keyFileText(kKey)).key == kKey);
        EXPECT(parseKeyFile("\xEF\xBB\xBF" + kKey + "\r\nsecond line").ok);
        EXPECT(!parseKeyFile("").ok && !parseKeyFile("\n").ok && !parseKeyFile("nonsense\n").ok);
    }

    // --- the address: shape.
    EXPECT(relayUrlOk(kUrl));
    EXPECT(!relayUrlOk("ws://relay.example.test/x"));
    EXPECT(!relayUrlOk("https://relay.example.test/x"));
    EXPECT(!relayUrlOk("WSS://relay.example.test/x"));
    EXPECT(!relayUrlOk("wss://"));
    EXPECT(!relayUrlOk("wss:///x"));
    EXPECT(!relayUrlOk(""));
    EXPECT(!relayUrlOk("wss://relay.example.test/a b"));
    EXPECT(!relayUrlOk("wss://relay.example.test/a\"b"));
    EXPECT(!relayUrlOk("wss://relay.example.test/a'b"));
    EXPECT(!relayUrlOk("wss://relay.example.test/a`b"));
    EXPECT(!relayUrlOk(std::string("wss://relay.example.test/a\0b", 28)));
    EXPECT(!relayUrlOk("wss://relay.example.test/a\x07" "b"));
    EXPECT(!relayUrlOk("wss://relay.example.test/a\x7F" "b"));
    EXPECT(!relayUrlOk("wss://relay.example.test/a\xC3\xA9"));
    EXPECT(!relayUrlOk("wss://relay.example.test/a\tb") && !relayUrlOk("wss://relay.example.test/a\nb"));
    EXPECT(relayUrlOk("wss://" + std::string(kRelayUrlMax - 6, 'a')));      // exactly 512
    EXPECT(!relayUrlOk("wss://" + std::string(kRelayUrlMax - 5, 'a')));     // 513

    // --- the answer parser.
    {
        const std::string good = "{\"relay_url\":\"" + kUrl + "\"}";
        RelayAnswer a = parseRelayAnswer(200, good, "");
        EXPECT(a.result == RelayResult::Ok && a.url == kUrl && a.status == 200);
        a = parseRelayAnswer(200, "{\"relay_url\":\"" + kUrl + "\",\"extra\":[1,2,{\"a\":null}]}", "");
        EXPECT(a.result == RelayResult::Ok);
        EXPECT(relayDialog(a).text.empty());
        EXPECT(a.tester.empty());  // no "tester" in the answer: still Ok
        // the tester id: kept when valid, empty when not; a bad or missing one never changes the start
        a = parseRelayAnswer(200, "{\"relay_url\":\"" + kUrl + "\",\"tester\":\"t0abc1234\"}", "");
        EXPECT(a.result == RelayResult::Ok && a.url == kUrl && a.tester == "t0abc1234");
        for (const std::string& bad : {std::string("\"\""), std::string("\"T0ABC1234\""), std::string("\"t0abc123\""), std::string("\"t0abc12345\""), std::string("\"t0abc 234\""),
                                       std::string("\"d1t_secretkey\""), std::string("5"), std::string("null"), std::string("[\"t0abc1234\"]"), std::string("\"t0abc123\u00e9\"")}) {
            a = parseRelayAnswer(200, "{\"relay_url\":\"" + kUrl + "\",\"tester\":" + bad + "}", "");
            EXPECT(a.result == RelayResult::Ok && a.url == kUrl && a.tester.empty());
        }
        // no usable address: the id is not kept either, and the other statuses carry none
        a = parseRelayAnswer(200, "{\"tester\":\"t0abc1234\"}", "");
        EXPECT(a.result == RelayResult::Unknown && a.tester.empty());
        for (const int st : {401, 403, 429, 503, 500}) EXPECT(parseRelayAnswer(st, "{\"tester\":\"t0abc1234\"}", "").tester.empty());
        EXPECT(parseRelayAnswer(0, "", "").result == RelayResult::Unreachable);
        EXPECT(relayDialog(parseRelayAnswer(0, "", "")).text == "Can't reach d1reimagined.com. Check your internet connection and try again.");
        // 200 that is not usable.
        for (const std::string& body : {std::string(""), std::string("not json"), std::string("{}"), std::string("[]"), std::string("{\"relay_url\":5}"),
                                        std::string("{\"relay_url\":null}"), std::string("{\"relay_url\":\"ws://x/y\"}"), std::string("{\"relay_url\":\"wss://a b/y\"}"),
                                        std::string("{\"relay_url\":\"wss://a/\\u0007\"}"), std::string("{\"relay_url\":\"\"}"), std::string("\"wss://x/y\"")}) {
            a = parseRelayAnswer(200, body, "");
            EXPECT(a.result == RelayResult::Unknown && a.url.empty());
            EXPECT(has(relayDialog(a).text, "status 200"));
        }
        // Hostile bodies: too big, deeply nested, a huge string, binary.
        a = parseRelayAnswer(200, std::string(kRelayBodyMax + 1, ' ') + good, "");
        EXPECT(a.result == RelayResult::Unknown && a.url.empty());
        a = parseRelayAnswer(200, good + std::string(kRelayBodyMax, ' '), "");
        EXPECT(a.result == RelayResult::Unknown);
        a = parseRelayAnswer(200, std::string(5000, '[') + std::string(5000, ']'), "");
        EXPECT(a.result == RelayResult::Unknown);
        a = parseRelayAnswer(401, std::string(5000, '{'), "");
        EXPECT(a.result == RelayResult::KeyRefused && a.message.empty());
        a = parseRelayAnswer(401, std::string("\x00\xFF\xFE{", 4), "");
        EXPECT(a.result == RelayResult::KeyRefused && a.message.empty());
        // Refusals.
        a = parseRelayAnswer(401, "{\"error\":\"key_invalid\",\"message\":\"Your key has expired.\"}", "");
        EXPECT(a.result == RelayResult::KeyRefused && a.message == "Your key has expired.");
        RelayDialog d = relayDialog(a);
        EXPECT(d.openKeyBox && d.text == "Your key has expired." && !d.title.empty());
        a = parseRelayAnswer(403, "{\"error\":\"role_missing\"}", "");
        EXPECT(a.result == RelayResult::KeyRefused && a.message.empty());
        d = relayDialog(a);
        EXPECT(d.openKeyBox && has(d.text, "/tester-key"));
        a = parseRelayAnswer(429, "{\"message\":\"Slow down.\"}", "120");
        EXPECT(a.result == RelayResult::TooMany && a.retryAfterMinutes == 2);
        d = relayDialog(a);
        EXPECT(!d.openKeyBox && has(d.text, "Slow down.") && has(d.text, "2 minutes"));
        EXPECT(parseRelayAnswer(429, "", "61").retryAfterMinutes == 2);
        EXPECT(parseRelayAnswer(429, "", "60").retryAfterMinutes == 1);
        EXPECT(parseRelayAnswer(429, "", "1").retryAfterMinutes == 1);
        EXPECT(parseRelayAnswer(429, "", "0").retryAfterMinutes == 1);
        EXPECT(parseRelayAnswer(429, "", "Wed, 21 Oct 2026 07:28:00 GMT").retryAfterMinutes == 0);
        EXPECT(parseRelayAnswer(429, "", "-5").retryAfterMinutes == 0);
        EXPECT(parseRelayAnswer(429, "", "99999999999999").retryAfterMinutes == 0);
        EXPECT(parseRelayAnswer(429, "", "").retryAfterMinutes == 0);
        EXPECT(has(relayDialog(parseRelayAnswer(429, "", "60")).text, "1 minute.") && !has(relayDialog(parseRelayAnswer(429, "", "60")).text, "1 minutes"));
        EXPECT(has(relayDialog(parseRelayAnswer(429, "", "")).text, "a little while"));
        a = parseRelayAnswer(503, "{\"error\":\"paused\",\"message\":\"Back at six.\"}", "");
        EXPECT(a.result == RelayResult::Paused && relayDialog(a).text == "Back at six." && !relayDialog(a).openKeyBox);
        EXPECT(!relayDialog(parseRelayAnswer(503, "", "")).text.empty());
        a = parseRelayAnswer(500, "{\"message\":\"oops\"}", "");
        EXPECT(a.result == RelayResult::Unknown && has(relayDialog(a).text, "status 500") && relayDialog(a).text.find("oops") == std::string::npos);
        a = parseRelayAnswer(302, "", "");
        EXPECT(a.result == RelayResult::Unknown && has(relayDialog(a).text, "status 302"));
        // No dialog text names the plumbing.
        for (const int status : {0, 401, 403, 429, 503, 404, 500}) {
            const RelayDialog x = relayDialog(parseRelayAnswer(status, "", ""));
            const std::string all = x.title + " " + x.text;
            EXPECT(!has(all, "relay") && !has(all, "VPS") && !has(all, "hosted") && !has(all, "!"));
        }
    }

    // --- the server's message is untrusted text.
    {
        EXPECT(cleanServerMessage("plain text") == "plain text");
        EXPECT(cleanServerMessage("  a \t b\r\nc  ") == "a b c");
        EXPECT(cleanServerMessage(std::string("a\x00" "b\x07" "c\x1B[31m", 10)) == "abc[31m");
        EXPECT(cleanServerMessage("a\xC2\x85" "b") == "ab");                        // C1 control
        EXPECT(cleanServerMessage("a\xE2\x80\xAE" "b\xE2\x80\xA8" "c") == "abc");  // bidi override, line separator
        EXPECT(cleanServerMessage("a\xFF\xFE" "b\xC0\xAF" "c") == "abc");            // invalid UTF-8 and an overlong slash
        EXPECT(cleanServerMessage("caf\xC3\xA9") == "caf\xC3\xA9");
        EXPECT(cleanServerMessage("\xED\xA0\x80x") == "x");                          // a surrogate
        EXPECT(cleanServerMessage("").empty() && cleanServerMessage("\x01\x02").empty());
        const std::string longText = cleanServerMessage(std::string(5000, 'x'));
        EXPECT(longText.size() == kServerMessageMax && longText.substr(longText.size() - 3) == "...");
        EXPECT(cleanServerMessage(std::string(200, 'x')).size() == 200 && !has(cleanServerMessage(std::string(200, 'x')), "..."));
        std::string many;
        for (int i = 0; i < 400; ++i) many += "\xC3\xA9";  // two bytes each
        EXPECT(codePoints(cleanServerMessage(many)) == kServerMessageMax);
        // Through the parser: JSON escapes for control characters are removed as well.
        const RelayAnswer a = parseRelayAnswer(401, "{\"message\":\"a\\u0007b\\nc\\u202Ed\"}", "");
        EXPECT(a.message == "ab cd");
    }

    // --- exit codes 75 and 76.
    EXPECT(retryKindForExit(75) == RetryKind::Full && retryKindForExit(76) == RetryKind::KeyNew);
    EXPECT(retryKindForExit(0) == RetryKind::None && retryKindForExit(1) == RetryKind::None && retryKindForExit(74) == RetryKind::None &&
           retryKindForExit(77) == RetryKind::None && retryKindForExit(0xC0000005ul) == RetryKind::None);
    EXPECT(nextRetry(RetryKind::Full, 0).retry && nextRetry(RetryKind::Full, 0).waitSeconds == 30);
    EXPECT(nextRetry(RetryKind::Full, 100000).retry && nextRetry(RetryKind::Full, 100000).waitSeconds == 30);  // until Cancel
    for (int done = 0; done < 12; ++done) EXPECT(nextRetry(RetryKind::KeyNew, done).retry && nextRetry(RetryKind::KeyNew, done).waitSeconds == 15);
    EXPECT(!nextRetry(RetryKind::KeyNew, 12).retry && !nextRetry(RetryKind::KeyNew, 13).retry);  // 12 x 15 s = 3 minutes, then the key dialog
    EXPECT(!nextRetry(RetryKind::None, 0).retry);
    EXPECT(secondsLeft(30, 0) == 30 && secondsLeft(30, 1) == 30 && secondsLeft(30, 999) == 30 && secondsLeft(30, 1000) == 29);
    EXPECT(secondsLeft(30, 29001) == 1 && secondsLeft(30, 30000) == 0 && secondsLeft(30, 99999) == 0 && secondsLeft(15, -5) == 15);
    EXPECT(retryText(RetryKind::Full, 30) == "The servers are full right now. Trying again in 30 s\xE2\x80\xA6");
    EXPECT(retryText(RetryKind::KeyNew, 15) ==
           "Your key is new, and the servers need about a minute to learn it. Trying again in 15 s\xE2\x80\xA6");
    EXPECT(has(retryText(RetryKind::Full, -3), "in 0 s"));
    EXPECT(hostedWaitDetail(5, false).empty() && hostedWaitDetail(kHostedSlowSeconds - 1, false).empty());
    EXPECT(has(hostedWaitDetail(kHostedSlowSeconds, false), "up to 5 minutes") && has(hostedWaitDetail(200, false), "Waiting for our servers"));
    EXPECT(hostedWaitDetail(200, true).empty());
    EXPECT(!retryTitle(RetryKind::Full).empty() && !keyNewGaveUpText().empty());
    EXPECT(!has(retryText(RetryKind::Full, 5) + retryText(RetryKind::KeyNew, 5) + keyNewGaveUpText(), "!"));

    // --- the child environment block.
    {
        const std::vector<std::wstring> env = {L"B=2", L"d1_launcher_relay_url=old", L"=C:=C:\\x", L"a=1", L""};
        const std::wstring block = childEnvironmentBlock(env, kRelayUrlEnv, L"wss://h/x");
        const std::wstring expected(L"=C:=C:\\x\0a=1\0B=2\0D1_LAUNCHER_RELAY_URL=wss://h/x\0\0", 50);
        EXPECT(block == expected);
        EXPECT(block.find(L"old") == std::wstring::npos);
        const std::wstring empty = childEnvironmentBlock({}, kRelayUrlEnv, L"v");
        EXPECT(empty == std::wstring(L"D1_LAUNCHER_RELAY_URL=v\0\0", 25));
        EXPECT(std::wstring(kRelayUrlEnv) == L"D1_LAUNCHER_RELAY_URL");
    }

    // --- redaction: the key and the address, known or not.
    {
        Redaction r;
        r.secrets = {kKey, kUrl};
        const std::string text = "start " + kUrl + " ok\nkey=" + kKey + "; lower=" + std::string("d1t_0123456789abcdefghjkmnpqrstvwxyz") +
                                 "\njson {\"url\":\"wss:\\/\\/relay.example.test\\/ws\\/abc123\"}\nstray wss://other.example.test/p?x=1 and d1t_ZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZ.\n"
                                 "--url=\"" + kUrl + "\"";
        const std::string out = redactUserPaths(text, r);
        EXPECT(!has(out, "relay.example.test") && !has(out, "other.example.test") && !has(out, "0123456789ABCDEF") && !has(out, "0123456789abcdef"));
        EXPECT(!has(out, "ZZZZZZZZ") && !has(out, "abc123") && !has(out, "wss:"));
        EXPECT(has(out, "(hidden)") && has(out, "start (hidden) ok"));
        // Without any known secret the shapes are still hidden.
        const std::string shaped = redactUserPaths("x wss://a.example.test/q y d1t_0123456789ABCDEFGHJKMNPQRSTVWXYZ z", Redaction());
        EXPECT(shaped == "x (hidden) y (hidden) z");
        // Ordinary text and the existing user-folder redaction are untouched.
        Redaction p = Redaction::forProfile("D:\\Homes\\Someone");
        EXPECT(redactUserPaths("see D:\\Homes\\Someone\\file and wss-like text, d1t_short", p) == "see %USERPROFILE%\\file and wss-like text, d1t_short");
        EXPECT(redactUserPaths("", r).empty());
        // The report text itself passes through the same hiding.
        const std::string rep = buildReportText("Tester release 0", "RELEASE", {}, {}, r, {"note " + kKey});
        EXPECT(!has(rep, "0123456789ABCDEF") && has(rep, "(hidden)"));
    }

    // --- Setup on the hosted servers follows the script's list (rule E).
    {
        std::vector<CheckResult> list = hostedList();
        EXPECT(!hasCheck(list, "manifest") && hasCheck(list, "relay"));
        const ExtraButtons none = extraButtonsFor(list);
        EXPECT(!none.prepareData && !none.network);
        std::vector<CheckResult> old = list;
        old.push_back(chk("network", false));
        EXPECT(extraButtonsFor(old).network && !extraButtonsFor(old).prepareData);
        old.push_back(chk("manifest", false));
        EXPECT(extraButtonsFor(old).prepareData);
        EXPECT(extraButtonsFor({}).prepareData == false);
        // Counts: the number of checks returned, plus one for the key.
        CheckCount n = countChecks(list, true, true);
        EXPECT(n.total == 9 && n.passed == 9);
        n = countChecks(list, true, false);
        EXPECT(n.total == 9 && n.passed == 8);
        n = countChecks(list, false, false);
        EXPECT(n.total == 8 && n.passed == 8);
        list[1] = chk("game", false);
        n = countChecks(list, true, true);
        EXPECT(n.total == 9 && n.passed == 8);
        n = countChecks({}, true, true);
        EXPECT(n.total == 0 && n.passed == 0);
        list = hostedList();
        // The three steps.
        std::vector<StepMark> steps = hostedSteps(list, false);
        EXPECT(steps.size() == 3 && steps[0].name == "Find your game" && steps[1].name == "Your tester key" && steps[2].name == "Check everything");
        EXPECT(steps[0].done && !steps[1].done && !steps[2].done);
        steps = hostedSteps(list, true);
        EXPECT(steps[0].done && steps[1].done && steps[2].done);
        steps = hostedSteps({}, true);
        EXPECT(!steps[0].done && steps[1].done && !steps[2].done);
        // The next step, with the key as a step of its own.
        EXPECT(nextStepFor(list, true, false) == NextStep::Play);
        EXPECT(nextStepFor(list, true, true) == NextStep::EnterKey);
        EXPECT(nextStepFor({}, true, true) == NextStep::Unknown);
        std::vector<CheckResult> noGame = list;
        noGame[1] = chk("game", false);
        EXPECT(nextStepFor(noGame, true, true) == NextStep::FindGame);  // the game comes before the key
        std::vector<CheckResult> noRelay = list;
        noRelay[7] = chk("relay", false);
        EXPECT(nextStepFor(noRelay, true, false) == NextStep::FixRelease);
        EXPECT(nextStepFor(noRelay, true, true) == NextStep::EnterKey);
        EXPECT(nextStepFor(list, false, true) == NextStep::InstallPowerShell);
        EXPECT(nextStepFor(list, true) == NextStep::Play);  // the two-argument form is unchanged
        EXPECT(nextStepLabel(NextStep::EnterKey) == "Add your tester key" && !nextStepHint(NextStep::EnterKey).empty());
        // The guided run stops for the key where Play would be next.
        GuidedProgress tried;
        tried.findTried = tried.checked = true;
        EXPECT(guidedNext(list, true, true, tried, true) == GuidedDo::NeedsKey);
        EXPECT(guidedNext(list, true, true, tried, false) == GuidedDo::Done);
        EXPECT(guidedNext(list, true, true, tried) == GuidedDo::Done);
        EXPECT(guidedNext(noGame, true, true, tried, true) == GuidedDo::NeedsGame);
        // Labels: the relay check is a plain row, the key too; an unknown id is returned as it is.
        EXPECT(plainCheckLabel("relay") == "Server connection program");
        EXPECT(plainCheckLabel(kKeyCheckId) == "Your tester key");
        EXPECT(plainCheckLabel("something_new") == "something_new");
        EXPECT(!plainProblem("relay").empty() && !plainProblem(kKeyCheckId).empty());
        EXPECT(fixActionFor("relay") == FixAction::None && fixActionFor(kKeyCheckId) == FixAction::None);
        // The script's first line names the mode; the checks after it are as before.
        const std::string out = "{\"servers\":\"hosted\"}\n{\"check\":\"pwsh\",\"ok\":true,\"detail\":\"7\",\"fix\":\"\"}\n"
                                "{\"check\":\"relay\",\"ok\":false,\"detail\":\"missing\",\"fix\":\"download again\"}\n";
        EXPECT(serversFromCheckOutput(out) == "hosted");
        EXPECT(parseCheckOutput(out).size() == 2);
        EXPECT(serversFromCheckOutput("{\"servers\":\"local\"}\n") == "local");
        EXPECT(serversFromCheckOutput("\xEF\xBB\xBF{\"servers\":\"local\"}\r\n") == "local");
        EXPECT(serversFromCheckOutput("{\"check\":\"pwsh\",\"ok\":true}\n").empty());
        EXPECT(serversFromCheckOutput("{\"servers\":\"elsewhere\"}\n").empty());
        EXPECT(serversFromCheckOutput("{\"servers\":5}\n{\"check\":\"x\",\"ok\":true}").empty());
        EXPECT(serversFromCheckOutput("").empty() && serversFromCheckOutput("noise\n").empty());
    }

    // Window text from the script's output: no address and no key in any mode, no log text at all in hosted mode.
    {
        const std::string address = "wss://example.invalid/r/abcdef";
        const std::string key = "d1t_0123456789ABCDEFGHJKMNPQRSTVWXYZ";  // made up
        const std::string line = "connecting to " + address + " with " + key;
        const std::vector<std::string> secrets = {address, key};
        for (const bool hostedMode : {false, true}) {
            for (const auto& sec : {secrets, std::vector<std::string>{}}) {  // known to this process, or only recognised by shape
                const std::string a = windowLogLine(line, hostedMode, sec);
                const std::string b = windowFailureText("refused " + line, line, line, "log.txt", true, hostedMode, sec);
                const std::string c = windowProblemLines("  - MISSING " + line + "\n", hostedMode, sec);
                for (const std::string& shown : {a, b, c}) {
                    EXPECT(shown.find("wss://") == std::string::npos && shown.find("example.invalid") == std::string::npos);
                    EXPECT(shown.find("d1t_") == std::string::npos && shown.find("0123456789ABCDEF") == std::string::npos);
                }
            }
        }
        EXPECT(windowLogLine(line, true, secrets).empty());
        EXPECT(windowLogLine("building the servers", false, secrets) == "building the servers");
        const std::string failed = windowFailureText("", "", "relay hosted vps line", "log.txt", true, true, secrets);
        EXPECT(failed == "Destiny could not start on our servers. Please send us a crash report, so we can see why.");
        // This PC: the log lines stay, redacted.
        const std::string local = windowFailureText("", "", "disk full\n" + line, "log.txt", true, false, secrets);
        EXPECT(local.find("disk full") != std::string::npos && local.find("(hidden)") != std::string::npos);
        EXPECT(windowProblemLines("  - MISSING game\n  - relay not ready\n", true, secrets) == "  - MISSING game\n");
        EXPECT(windowProblemLines("  - relay not ready\n", false, secrets).find("relay") != std::string::npos);
        EXPECT(windowProblemLines("  - relay not ready\n", true, secrets).find("The connection to our servers") == 0);
        EXPECT(windowProblemLines("", true, secrets).empty());
    }

    // --- why a session on our servers ended: the last ended/refused line after a ready line; nothing else is shown.
    {
        const std::string ready = "d1-relay: ready session=s-1 slot=2\n";
        const std::string staff = "d1-relay: ended: staff ended this session\n";
        const std::string newer = "d1-relay: ended: a newer session from this PC replaced this one\n";
        EXPECT(sessionEndedText("", "").empty());
        EXPECT(sessionEndedText(ready, "").empty());  // a normal end
        EXPECT(sessionEndKind(ready + staff, "") == SessionEnd::StaffEnded);
        EXPECT(has(sessionEndedText(ready + staff, ""), "Project Tiger team") && has(sessionEndedText(ready + staff, ""), "press Play"));
        EXPECT(has(sessionEndedText(ready + staff, ""), "Discord"));
        EXPECT(sessionEndKind(ready + newer, "") == SessionEnd::Replaced);
        EXPECT(has(sessionEndedText(ready + newer, ""), "newer session from this PC"));
        EXPECT(sessionEndKind(ready + "d1-relay: refused: unknown key\n", "") == SessionEnd::UnknownKey);
        EXPECT(has(sessionEndedText(SessionEnd::UnknownKey), "no longer accept your tester key") && has(sessionEndedText(SessionEnd::UnknownKey), "Discord"));
        EXPECT(sessionEndKind(ready + "d1-relay: reconnecting\n" + "d1-relay: refused: server full\n", "") == SessionEnd::ServerFull);
        EXPECT(has(sessionEndedText(SessionEnd::ServerFull), "were full") && has(sessionEndedText(SessionEnd::ServerFull), "wait for a place"));
        EXPECT(sessionEndKind(ready + "d1-relay: refused: something else\n", "") == SessionEnd::Other);
        EXPECT(sessionEndKind(ready + "d1-relay: ended: some new reason\n", "") == SessionEnd::Other);
        EXPECT(has(sessionEndedText(SessionEnd::Other), "could not be made again"));
        // CRLF lines and padding.
        EXPECT(sessionEndKind("d1-relay: ready session=s-1 slot=2\r\nd1-relay: ended: staff ended this session\r\n", "") == SessionEnd::StaffEnded);
        EXPECT(sessionEndKind("  d1-relay: ready session=s-1 slot=2  \r\n  d1-relay: refused: server full \r\n", "") == SessionEnd::ServerFull);
        // A refusal before any ready line is a failed start, not a session that ended.
        EXPECT(sessionEndedText("d1-relay: refused: unknown key\n", "").empty());
        EXPECT(sessionEndedText("", "d1-relay: refused: unknown key\n").empty());
        EXPECT(sessionEndedText("d1-relay: refused: server full\n" + ready, "").empty());
        // Reconnecting, ready again, then a normal end.
        EXPECT(sessionEndedText(ready + "d1-relay: reconnecting\n" + ready, "").empty());
        EXPECT(sessionEndedText(ready + "d1-relay: reconnecting\n" + ready, "some other stderr text\n").empty());
        // The ended line in either file: ready is on stdout, the end may be on stderr, and the other way round.
        EXPECT(sessionEndKind(ready, staff) == SessionEnd::StaffEnded);
        EXPECT(sessionEndKind("", ready + newer) == SessionEnd::Replaced);
        EXPECT(sessionEndKind(staff, "") == SessionEnd::Normal);
        EXPECT(sessionEndKind(ready, "d1-relay: refused: server full\n") == SessionEnd::ServerFull);
        EXPECT(sessionEndKind(ready + "d1-relay: refused: server full\n", staff) == SessionEnd::StaffEnded);  // the error file wins
        EXPECT(sessionEndedText("d1-relay: cannot bind 127.0.0.1:1: in use\n", "").empty());
        // The words used for the event log are fixed; and no text names the servers' machinery or echoes the log.
        EXPECT(std::string(sessionEndWord(SessionEnd::Normal)).empty());
        for (const SessionEnd k : {SessionEnd::StaffEnded, SessionEnd::Replaced, SessionEnd::UnknownKey, SessionEnd::ServerFull, SessionEnd::Other}) {
            const std::string t = sessionEndedText(k);
            std::string low = t;
            for (char& c : low) c = static_cast<char>(std::tolower(static_cast<unsigned char>(c)));
            EXPECT(!t.empty() && !std::string(sessionEndWord(k)).empty());
            EXPECT(low.find("relay") == std::string::npos && low.find("vps") == std::string::npos && low.find("hosted") == std::string::npos);
        }
        const std::string hostile = sessionEndedText(ready + "d1-relay: refused: SECRET-REASON-TEXT vps hosted\n", "");
        EXPECT(hostile == sessionEndedText(SessionEnd::Other) && !has(hostile, "SECRET-REASON-TEXT"));
    }

    // --- This PC under Wine: off, with the one line.
    EXPECT(std::string(thisPcBlockedReason(false)).empty());
    EXPECT(std::string(thisPcBlockedReason(true)) == "This PC needs Windows. On Linux, play on Our servers.");

    // --- the clipboard key: taken once per clipboard content, only while the box is open and no key is saved.
    {
        EXPECT(shouldTakeClipboardKey(true, false, 7, 0, kKey));
        EXPECT(shouldTakeClipboardKey(true, false, 7, 6, "  `" + kKey + "`" "\n"));  // as a Paste would accept it
        EXPECT(!shouldTakeClipboardKey(true, false, 7, 7, kKey));                  // the same clipboard was already examined
        EXPECT(!shouldTakeClipboardKey(true, false, 0, 0, kKey));                  // the clipboard could not be asked
        EXPECT(!shouldTakeClipboardKey(true, false, 8, 7, "not a key"));
        EXPECT(!shouldTakeClipboardKey(true, false, 8, 7, ""));
        EXPECT(!shouldTakeClipboardKey(true, false, 8, 7, kKey.substr(0, 20)));
        EXPECT(!shouldTakeClipboardKey(true, true, 8, 7, kKey));                   // a key is already saved
        EXPECT(!shouldTakeClipboardKey(false, false, 8, 7, kKey));                 // the key box is not showing
    }

    if (failures) {
        std::fprintf(stderr, "%d failure(s)\n", failures);
        return 1;
    }
    std::puts("hosted_tests: all passed");
    return 0;
}

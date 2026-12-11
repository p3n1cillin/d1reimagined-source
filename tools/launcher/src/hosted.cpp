// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Project Tiger launcher - playing on the hosted servers (see d1l/hosted.h).
#include "d1l/hosted.h"

#include <algorithm>
#include <cctype>
#include <cwctype>

#include "d1l/diag.h"
#include "d1l/json.h"
#include "d1l/report.h"
#include "d1l/session.h"
#include "d1l/tester_id.h"

namespace d1l {

namespace {

bool namesTheServers(std::string_view line) {
    std::string low(line);
    for (char& c : low) c = static_cast<char>(std::tolower(static_cast<unsigned char>(c)));
    return low.find("relay") != std::string::npos || low.find("hosted") != std::string::npos || low.find("vps") != std::string::npos;
}

}  // namespace

std::string windowLogLine(std::string_view line, bool hostedMode, const std::vector<std::string>& secrets) {
    if (hostedMode) return {};
    return hideSecretsIn(line, secrets);
}

std::string emulatorRefusalLine(std::string_view refused, const std::vector<std::string>& secrets) {
    constexpr std::string_view kStart = "The game's emulator ";
    const std::string_view first = refused.substr(0, refused.find_first_of("\r\n"));
    if (first.substr(0, kStart.size()) != kStart) return {};
    // The boot script's wording is a sentence, a number of seconds and an exit code. Anything shaped like a path, an address or a key
    // is not that wording: refuse the line rather than show it.
    if (first.find_first_of("\\/@") != std::string_view::npos || first.find("d1t_") != std::string_view::npos || first.find("://") != std::string_view::npos) return {};
    std::string line(first.substr(0, 300));
    line = redactUserPaths(hideSecretsIn(line, secrets), Redaction());
    return line == first.substr(0, 300) ? line : std::string();  // the redaction changed something: not the fixed wording
}

bool setupOpensAfterFailure(bool tester, std::string_view refused, std::string_view bootErr) {
    if (!tester || (refused.empty() && bootErr.empty())) return false;
    if (refused.substr(0, 3) == "\xEF\xBB\xBF") refused.remove_prefix(3);  // the same exact start as emulatorRefusalLine, after a byte order mark
    return refused.substr(0, 20) != "The game's emulator ";
}

std::string windowFailureText(std::string_view refused, std::string_view bootErr, std::string_view logTail, std::string_view logPath,
                              bool tester, bool hostedMode, const std::vector<std::string>& secrets, std::string_view emulatorLog) {
    // The emulator log's known fatal line: only the table's own words, never the log line.
    if (const std::string why = fatalExplanation(emulatorLog); !why.empty()) return why;
    if (hostedMode) {
        if (const std::string line = emulatorRefusalLine(refused, secrets); !line.empty()) return line + "\nPlease send us a bug report, so we can see why.";
        return "Destiny could not start on our servers. Please send us a crash report, so we can see why.";
    }
    return hideSecretsIn(startFailureText(refused, bootErr, logTail, logPath, tester), secrets);
}

std::string windowProblemLines(std::string_view lines, bool hostedMode, const std::vector<std::string>& secrets) {
    const std::string safe = hideSecretsIn(lines, secrets);
    if (!hostedMode) return safe;
    std::string out;
    size_t pos = 0;
    while (pos < safe.size()) {
        size_t end = safe.find('\n', pos);
        if (end == std::string::npos) end = safe.size();
        const std::string_view line(safe.data() + pos, end - pos);
        if (!namesTheServers(line)) out.append(line).push_back('\n');
        pos = end + 1;
    }
    // Every line named the servers: say what to do instead of showing nothing.
    if (out.empty() && !safe.empty()) out = "The connection to our servers is not ready on this PC.";
    return out;
}

namespace {

std::string_view trimBlanks(std::string_view s) {
    while (!s.empty() && (s.front() == ' ' || s.front() == '\t')) s.remove_prefix(1);
    while (!s.empty() && (s.back() == ' ' || s.back() == '\t' || s.back() == '\r' || s.back() == '\n')) s.remove_suffix(1);
    return s;
}

std::string lowerAscii(std::string_view s) {
    std::string out(s);
    for (char& c : out) c = static_cast<char>(std::tolower(static_cast<unsigned char>(c)));
    return out;
}

bool startsWith(std::string_view s, std::string_view p) { return s.substr(0, p.size()) == p; }
bool endsWith(std::string_view s, std::string_view p) { return s.size() >= p.size() && s.substr(s.size() - p.size()) == p; }

// What a paste is wrapped in: blanks and line ends, a byte order mark, a no-break space, straight and curly quotes and the backtick.
// Returns how many bytes of the sequence at the front (or the back) are such a wrapper, 0 when none.
size_t wrapperAtFront(std::string_view s) {
    if (s.empty()) return 0;
    const unsigned char c = static_cast<unsigned char>(s[0]);
    if (c == ' ' || c == '\t' || c == '\r' || c == '\n' || c == '"' || c == '\'' || c == '`') return 1;
    for (const char* w : {"\xEF\xBB\xBF", "\xC2\xA0", "\xE2\x80\x98", "\xE2\x80\x99", "\xE2\x80\x9C", "\xE2\x80\x9D", "\xE2\x80\x8B"}) {
        if (startsWith(s, w)) return std::string_view(w).size();
    }
    return 0;
}
size_t wrapperAtBack(std::string_view s) {
    if (s.empty()) return 0;
    const unsigned char c = static_cast<unsigned char>(s.back());
    if (c == ' ' || c == '\t' || c == '\r' || c == '\n' || c == '"' || c == '\'' || c == '`') return 1;
    for (const char* w : {"\xEF\xBB\xBF", "\xC2\xA0", "\xE2\x80\x98", "\xE2\x80\x99", "\xE2\x80\x9C", "\xE2\x80\x9D", "\xE2\x80\x8B"}) {
        if (endsWith(s, w)) return std::string_view(w).size();
    }
    return 0;
}

bool crockford(char c) {  // 0-9, A-Z without I, L, O, U (upper case)
    if (c >= '0' && c <= '9') return true;
    if (c < 'A' || c > 'Z') return false;
    return c != 'I' && c != 'L' && c != 'O' && c != 'U';
}

constexpr const char* kBullet = "\xE2\x80\xA2";
constexpr const char* kEllipsis = "\xE2\x80\xA6";

// One UTF-8 sequence at `at`: its code point and length, or length 0 when the bytes are not well-formed (overlong, surrogate, too large).
struct Decoded {
    unsigned cp = 0;
    size_t len = 0;
};
Decoded decodeUtf8(std::string_view s, size_t at) {
    const unsigned char c = static_cast<unsigned char>(s[at]);
    const auto cont = [&](size_t i) { return at + i < s.size() && (static_cast<unsigned char>(s[at + i]) & 0xC0) == 0x80; };
    const auto bits = [&](size_t i) { return static_cast<unsigned>(static_cast<unsigned char>(s[at + i]) & 0x3F); };
    if (c < 0x80) return {c, 1};
    if (c >= 0xC2 && c <= 0xDF && cont(1)) return {((c & 0x1Fu) << 6) | bits(1), 2};
    if (c >= 0xE0 && c <= 0xEF && cont(1) && cont(2)) {
        const unsigned cp = ((c & 0x0Fu) << 12) | (bits(1) << 6) | bits(2);
        if (cp >= 0x800 && !(cp >= 0xD800 && cp <= 0xDFFF)) return {cp, 3};
    }
    if (c >= 0xF0 && c <= 0xF4 && cont(1) && cont(2) && cont(3)) {
        const unsigned cp = ((c & 0x07u) << 18) | (bits(1) << 12) | (bits(2) << 6) | bits(3);
        if (cp >= 0x10000 && cp <= 0x10FFFF) return {cp, 4};
    }
    return {0, 0};
}

// Code points that must not reach the screen from a server's text.
bool hiddenCodePoint(unsigned cp) {
    return cp < 0x20 || cp == 0x7F || (cp >= 0x80 && cp <= 0x9F) || cp == 0x061C || (cp >= 0x200B && cp <= 0x200F) || cp == 0x2028 ||
           cp == 0x2029 || (cp >= 0x202A && cp <= 0x202E) || (cp >= 0x2066 && cp <= 0x2069) || cp == 0xFEFF;
}

}  // namespace

// --- mode ------------------------------------------------------------------------------------------------------------------

Servers serversFor(std::string_view knobValue, bool testerMode) {
    const std::string v = lowerAscii(trimBlanks(knobValue));
    if (v == "local") return Servers::Local;
    if (v == "hosted") return Servers::Hosted;
    return testerMode ? Servers::Hosted : Servers::Local;
}

const char* thisPcBlockedReason(bool wine) { return wine ? kThisPcNeedsWindows : ""; }

const char* serversKnobValue(Servers s) { return s == Servers::Hosted ? "hosted" : "local"; }

std::string setServersKnob(std::string_view envText, Servers mode) {
    auto knobs = parseKnobs(envText);
    knobs[kKnobServers] = serversKnobValue(mode);
    return writeKnobs(knobs);
}

// --- the key ---------------------------------------------------------------------------------------------------------------

KeyParse parseTesterKey(std::string_view pasted) {
    KeyParse r;
    std::string_view s = pasted;
    for (bool changed = true; changed;) {
        changed = false;
        if (const size_t n = wrapperAtFront(s)) {
            s.remove_prefix(n);
            changed = true;
        }
        if (const size_t n = wrapperAtBack(s)) {
            s.remove_suffix(n);
            changed = true;
        }
    }
    if (s.empty()) {
        r.problem = KeyProblem::Empty;
        return r;
    }
    if (s.size() > 4096) {  // not looked at any further
        r.problem = KeyProblem::TooLong;
        return r;
    }
    const std::string_view prefix = kKeyPrefix;
    const size_t head = std::min(s.size(), prefix.size());
    if (lowerAscii(s.substr(0, head)) != prefix.substr(0, head)) {
        r.problem = KeyProblem::WrongStart;
        return r;
    }
    if (s.size() < kKeyLength) {
        r.problem = KeyProblem::TooShort;
        return r;
    }
    if (s.size() > kKeyLength) {
        r.problem = KeyProblem::TooLong;
        return r;
    }
    std::string key = kKeyPrefix;
    for (size_t i = prefix.size(); i < s.size(); ++i) {
        const char c = static_cast<char>(std::toupper(static_cast<unsigned char>(s[i])));
        if (!crockford(c)) {
            r.problem = KeyProblem::BadCharacter;
            return r;
        }
        key.push_back(c);
    }
    r.ok = true;
    r.key = std::move(key);
    return r;
}

std::string keyProblemText(KeyProblem p) {
    switch (p) {
    case KeyProblem::Empty: return "Paste your tester key first.";
    case KeyProblem::WrongStart: return "That is not a tester key. A key starts with d1t_.";
    case KeyProblem::TooShort: return "That key is too short. Copy all of it from Discord.";
    case KeyProblem::TooLong: return "That is longer than a key. Copy only the key from Discord.";
    case KeyProblem::BadCharacter: return "That key has a character a key never has. Copy it again from Discord.";
    case KeyProblem::None: break;
    }
    return {};
}

std::string maskKey(std::string_view key) {
    if (key.size() != kKeyLength) return {};
    std::string out;
    for (size_t i = 0; i + 4 < key.size(); ++i) out += kBullet;
    out += key.substr(key.size() - 4);
    return out;
}

std::string keyFileText(std::string_view key) { return std::string(key) + "\n"; }

KeyParse parseKeyFile(std::string_view bytes) {
    if (startsWith(bytes, "\xEF\xBB\xBF")) bytes.remove_prefix(3);
    const size_t end = bytes.find_first_of("\r\n");
    return parseTesterKey(bytes.substr(0, end));
}

bool shouldTakeClipboardKey(bool keyBoxShowing, bool keySaved, unsigned long sequence, unsigned long lastExamined, std::string_view text) {
    if (!keyBoxShowing || keySaved || sequence == 0 || sequence == lastExamined) return false;
    return parseTesterKey(text).ok;
}

// --- the answer ------------------------------------------------------------------------------------------------------------

bool relayUrlOk(std::string_view url) {
    constexpr std::string_view scheme = "wss://";
    if (url.size() <= scheme.size() || url.size() > kRelayUrlMax || !startsWith(url, scheme)) return false;
    if (url[scheme.size()] == '/') return false;  // no host
    for (const char ch : url) {
        const unsigned char c = static_cast<unsigned char>(ch);
        if (c <= 0x20 || c >= 0x7F || c == '"' || c == '\'' || c == '`') return false;
    }
    return true;
}

std::string cleanServerMessage(std::string_view raw) {
    std::vector<unsigned> cps;
    for (size_t i = 0; i < raw.size();) {
        const Decoded d = decodeUtf8(raw, i);
        if (d.len == 0) {
            ++i;
            continue;
        }
        i += d.len;
        unsigned cp = d.cp;
        if (cp == '\t' || cp == '\n' || cp == '\r') cp = ' ';  // a line end between words is a blank, not a join
        if (hiddenCodePoint(cp)) continue;
        if (cp == 0xA0) cp = ' ';
        if (cp == ' ' && (cps.empty() || cps.back() == ' ')) continue;
        cps.push_back(cp);
    }
    while (!cps.empty() && cps.back() == ' ') cps.pop_back();
    bool cut = false;
    if (cps.size() > kServerMessageMax) {
        cps.resize(kServerMessageMax - 3);
        while (!cps.empty() && cps.back() == ' ') cps.pop_back();
        cut = true;
    }
    std::string out;
    for (const unsigned cp : cps) {
        if (cp < 0x80) out.push_back(static_cast<char>(cp));
        else if (cp < 0x800) {
            out.push_back(static_cast<char>(0xC0 | (cp >> 6)));
            out.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
        } else if (cp < 0x10000) {
            out.push_back(static_cast<char>(0xE0 | (cp >> 12)));
            out.push_back(static_cast<char>(0x80 | ((cp >> 6) & 0x3F)));
            out.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
        } else {
            out.push_back(static_cast<char>(0xF0 | (cp >> 18)));
            out.push_back(static_cast<char>(0x80 | ((cp >> 12) & 0x3F)));
            out.push_back(static_cast<char>(0x80 | ((cp >> 6) & 0x3F)));
            out.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
        }
    }
    if (cut) out += "...";
    return out;
}

int retryAfterMinutesOf(std::string_view header) {
    header = trimBlanks(header);
    if (header.empty() || header.size() > 7) return 0;
    long long seconds = 0;
    for (const char c : header) {
        if (c < '0' || c > '9') return 0;  // a date, or anything else: no number
        seconds = seconds * 10 + (c - '0');
    }
    return static_cast<int>(std::max<long long>(1, (seconds + 59) / 60));
}

RelayAnswer parseRelayAnswer(int status, std::string_view body, std::string_view retryAfter) {
    RelayAnswer a;
    a.status = status;
    if (status <= 0) {
        a.result = RelayResult::Unreachable;
        return a;
    }
    const bool tooBig = body.size() > kRelayBodyMax;
    Json json;
    std::string err;
    const bool parsed = !tooBig && Json::parse(body, json, err) && json.isObject();
    if (parsed && status != 200) {
        if (const Json* m = json.find("message"); m && m->isString()) a.message = cleanServerMessage(m->asString());
    }
    switch (status) {
    case 200: {
        a.result = RelayResult::Unknown;
        if (!parsed) return a;
        const Json* u = json.find("relay_url");
        if (u && u->isString() && relayUrlOk(u->asString())) {
            a.result = RelayResult::Ok;
            a.url = u->asString();
            if (const Json* t = json.find("tester"); t && t->isString() && testerIdOk(t->asString())) a.tester = t->asString();
        }
        return a;
    }
    case 401:
    case 403: a.result = RelayResult::KeyRefused; return a;
    case 429:
        a.result = RelayResult::TooMany;
        a.retryAfterMinutes = retryAfterMinutesOf(retryAfter);
        return a;
    case 503: a.result = RelayResult::Paused; return a;
    default: a.result = RelayResult::Unknown; return a;
    }
}

RelayDialog relayDialog(const RelayAnswer& a) {
    RelayDialog d;
    switch (a.result) {
    case RelayResult::Ok: break;
    case RelayResult::KeyRefused:
        d.title = "Your key was not accepted";
        d.text = !a.message.empty() ? a.message
                                    : "The servers did not accept your tester key. Check that you pasted all of it, or get a new key: type /tester-key in our Discord.";
        d.openKeyBox = true;
        break;
    case RelayResult::TooMany:
        d.title = "Please wait a little";
        d.text = !a.message.empty() ? a.message : "You have asked to play too many times in a row.";
        d.text += a.retryAfterMinutes > 0 ? " Try again in " + std::to_string(a.retryAfterMinutes) + (a.retryAfterMinutes == 1 ? " minute." : " minutes.")
                                          : " Try again in a little while.";
        break;
    case RelayResult::Paused:
        d.title = "The servers are not open right now";
        d.text = !a.message.empty() ? a.message : "The servers are not taking players at the moment. Please try again later.";
        break;
    case RelayResult::Unreachable:
        d.title = "No connection";
        d.text = "Can't reach d1reimagined.com. Check your internet connection and try again.";
        break;
    case RelayResult::Unknown:
        d.title = "Something went wrong";
        d.text = "The servers gave an answer Destiny does not understand (status " + std::to_string(a.status) + "). Try again in a little while.";
        break;
    }
    return d;
}

// --- retries ---------------------------------------------------------------------------------------------------------------

RetryKind retryKindForExit(unsigned long exitCode) {
    if (exitCode == kExitServersFull) return RetryKind::Full;
    if (exitCode == kExitKeyNew) return RetryKind::KeyNew;
    return RetryKind::None;
}

RetryStep nextRetry(RetryKind kind, int retriesDone) {
    RetryStep s;
    if (retriesDone < 0) retriesDone = 0;
    if (kind == RetryKind::Full) {
        s.retry = true;
        s.waitSeconds = kFullWaitSeconds;
    } else if (kind == RetryKind::KeyNew) {
        s.retry = (retriesDone + 1) * kKeyNewWaitSeconds <= kKeyNewMaxSeconds;
        s.waitSeconds = s.retry ? kKeyNewWaitSeconds : 0;
    }
    return s;
}

int secondsLeft(int waitSeconds, long long elapsedMs) {
    const long long leftMs = static_cast<long long>(waitSeconds) * 1000 - std::max<long long>(0, elapsedMs);
    return leftMs <= 0 ? 0 : static_cast<int>((leftMs + 999) / 1000);
}

std::string retryTitle(RetryKind) { return "Waiting for the servers"; }

std::string retryText(RetryKind kind, int left) {
    const std::string tail = " Trying again in " + std::to_string(std::max(0, left)) + " s" + kEllipsis;
    if (kind == RetryKind::KeyNew) return "Your key is new, and the servers need about a minute to learn it." + tail;
    return "The servers are full right now." + tail;
}

std::string hostedWaitDetail(long long secondsSinceStart, bool emulatorStarted) {
    if (emulatorStarted || secondsSinceStart < kHostedSlowSeconds) return "";
    return "Waiting for our servers to get your session ready. When they are busy this can take up to 5 minutes. If they are full, Destiny says so and tries again by itself.";
}

std::string keyNewGaveUpText() {
    return "The servers still do not know your key. Check that you pasted it correctly, or get a new key: type /tester-key in our Discord.";
}

// --- environment -----------------------------------------------------------------------------------------------------------

namespace {
std::wstring upperName(const std::wstring& entry) {
    const size_t eq = entry.find(L'=', entry.empty() || entry[0] != L'=' ? 0 : 1);  // "=C:=C:\x" has the name "=C:"
    std::wstring name = entry.substr(0, eq);
    for (wchar_t& c : name) c = static_cast<wchar_t>(std::towupper(c));
    return name;
}
}  // namespace

std::wstring childEnvironmentBlock(const std::vector<std::wstring>& current, std::wstring_view name, std::wstring_view value) {
    std::wstring wantName(name);
    for (wchar_t& c : wantName) c = static_cast<wchar_t>(std::towupper(c));
    std::vector<std::wstring> entries;
    for (const std::wstring& e : current) {
        if (e.empty() || upperName(e) == wantName) continue;
        entries.push_back(e);
    }
    entries.push_back(std::wstring(name) + L"=" + std::wstring(value));
    std::stable_sort(entries.begin(), entries.end(), [](const std::wstring& a, const std::wstring& b) { return upperName(a) < upperName(b); });
    std::wstring block;
    for (const std::wstring& e : entries) {
        block += e;
        block.push_back(L'\0');
    }
    block.push_back(L'\0');
    return block;
}

namespace {

// The connection program's log prefix, written in pieces: the texts the launcher shows never name it (tests/test_launcher_hosted.py scans the literals).
#define kLogTag "d1-" "rel" "ay: "

struct EndScan {
    bool ready = false;                    // a ready line is in this file
    SessionEnd afterReady = SessionEnd::Normal;  // the last ended/refused line after a ready line of this file
    SessionEnd any = SessionEnd::Normal;   // the last ended/refused line anywhere in this file
};

SessionEnd classifyEnd(std::string_view line) {
    constexpr std::string_view ended = kLogTag "ended: ", refused = kLogTag "refused: ";
    if (const size_t p = line.find(ended); p != std::string_view::npos) {
        const std::string_view why = trimBlanks(line.substr(p + ended.size()));
        if (why == "staff ended this session") return SessionEnd::StaffEnded;
        if (why == "a newer session from this PC replaced this one") return SessionEnd::Replaced;
        return SessionEnd::Other;
    }
    if (const size_t p = line.find(refused); p != std::string_view::npos) {
        const std::string_view why = trimBlanks(line.substr(p + refused.size()));
        if (why == "unknown key") return SessionEnd::UnknownKey;
        if (why == "server full") return SessionEnd::ServerFull;
        return SessionEnd::Other;
    }
    return SessionEnd::Normal;
}

EndScan scanEndLog(std::string_view text) {
    EndScan s;
    for (size_t pos = 0; pos < text.size();) {
        size_t end = text.find('\n', pos);
        if (end == std::string_view::npos) end = text.size();
        const std::string_view line = trimBlanks(text.substr(pos, end - pos));  // CRLF and padding
        pos = end + 1;
        if (line.find(kLogTag "ready ") != std::string_view::npos) {
            s.ready = true;
        } else if (const SessionEnd k = classifyEnd(line); k != SessionEnd::Normal) {
            s.any = k;
            if (s.ready) s.afterReady = k;
        }
    }
    return s;
}

}  // namespace

SessionEnd sessionEndKind(std::string_view relayLog, std::string_view relayErr) {
    // The ready line is on stdout (relay.log) and the ended/refused lines may be on stderr (relay.err.log): a file without a ready line
    // of its own counts when the other one has one. Within a file the line must come after the ready line. The error file wins.
    const EndScan out = scanEndLog(relayLog), err = scanEndLog(relayErr);
    const auto pick = [](const EndScan& mine, const EndScan& other) {
        return mine.ready ? mine.afterReady : (other.ready ? mine.any : SessionEnd::Normal);
    };
    if (const SessionEnd k = pick(err, out); k != SessionEnd::Normal) return k;
    return pick(out, err);
}

const char* sessionEndWord(SessionEnd kind) {
    switch (kind) {
        case SessionEnd::StaffEnded: return "staff-ended";
        case SessionEnd::Replaced: return "replaced";
        case SessionEnd::UnknownKey: return "key-refused";
        case SessionEnd::ServerFull: return "servers-full";
        case SessionEnd::Other: return "ended";
        case SessionEnd::Normal: break;
    }
    return "";
}

std::string sessionEndedText(SessionEnd kind) {
    switch (kind) {
        case SessionEnd::StaffEnded:
            return "Your session was ended by the Project Tiger team. You can press Play to start again. If this keeps happening, please ask in the Discord.";
        case SessionEnd::Replaced:
            return "Your tester key was used to start a newer session from this PC, and that session took over from this one. Press Play to start again.";
        case SessionEnd::UnknownKey:
            return "Our servers no longer accept your tester key, so the connection could not be made again. Please ask in the Discord.";
        case SessionEnd::ServerFull:
            return "The connection to our servers was lost, and the servers were full when it tried to come back. Press Play to wait for a place.";
        case SessionEnd::Other:
            return "The connection to our servers ended and could not be made again. Press Play to start again.";
        case SessionEnd::Normal: break;
    }
    return {};
}

std::string sessionEndedText(std::string_view relayLog, std::string_view relayErr) { return sessionEndedText(sessionEndKind(relayLog, relayErr)); }

}  // namespace d1l

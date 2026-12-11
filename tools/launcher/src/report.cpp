// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Project Tiger launcher - the bug report core (see d1l/report.h).
#include "d1l/report.h"

#include "d1l/deflate.h"

#include <algorithm>
#include <array>
#include <cctype>
#include <filesystem>
#include <map>
#include <mutex>
#include <set>

namespace d1l {

namespace {

bool isSlash(char c) { return c == '/' || c == '\\'; }
char lower(char c) { return static_cast<char>(std::tolower(static_cast<unsigned char>(c))); }
bool isNameChar(char c) { return std::isalnum(static_cast<unsigned char>(c)) || c == '_' || c == '-' || c == '~'; }

bool isHex(char c) { return std::isxdigit(static_cast<unsigned char>(c)) != 0; }

// "%XY" at `i` with the hex digits `a` and `b` (any case): 3, else 0.
size_t percentIs(std::string_view t, size_t i, char a, char b) {
    return i + 2 < t.size() && t[i] == '%' && lower(t[i + 1]) == lower(a) && lower(t[i + 2]) == lower(b) ? 3 : 0;
}

// One path separator at `i`: '/', '\', or one written as %5C or %2F (any case). Its length in bytes, or 0.
size_t slashLen(std::string_view t, size_t i) {
    if (i >= t.size()) return 0;
    if (isSlash(t[i])) return 1;
    if (t[i] != '%') return 0;
    if (const size_t n = percentIs(t, i, '5', 'C')) return n;
    return percentIs(t, i, '2', 'F');
}
size_t colonLen(std::string_view t, size_t i) { return i < t.size() && t[i] == ':' ? 1 : percentIs(t, i, '3', 'A'); }
size_t spaceLen(std::string_view t, size_t i) { return i < t.size() && t[i] == ' ' ? 1 : percentIs(t, i, '2', '0'); }

// Matches `pattern` at `at`: letters without case, a slash in the pattern matches a run of separators (written plainly, doubled, or as
// %5C / %2F), a colon also matches %3A and a blank also %20. Returns the end, or npos.
size_t matchAt(std::string_view text, size_t at, std::string_view pattern) {
    size_t i = at;
    for (size_t k = 0; k < pattern.size(); ++k) {
        if (isSlash(pattern[k])) {
            size_t n = slashLen(text, i);
            if (n == 0) return std::string_view::npos;
            while (n != 0) {
                i += n;
                n = slashLen(text, i);
            }
            while (k + 1 < pattern.size() && isSlash(pattern[k + 1])) ++k;
        } else if (pattern[k] == ':') {
            const size_t n = colonLen(text, i);
            if (n == 0) return std::string_view::npos;
            i += n;
        } else if (pattern[k] == ' ') {
            const size_t n = spaceLen(text, i);
            if (n == 0) return std::string_view::npos;
            i += n;
        } else {
            if (i >= text.size() || lower(text[i]) != lower(pattern[k])) return std::string_view::npos;
            ++i;
        }
    }
    return i;
}

constexpr const char* kProfile = "%USERPROFILE%";
constexpr size_t kPartialLineMax = 4096;

bool isAlnum(char c) { return std::isalnum(static_cast<unsigned char>(c)) != 0; }

// The end of a tester-key-shaped text at `at` (d1t_ and at least 32 letters or digits, all of the run), or npos.
size_t keyShapeEnd(std::string_view text, size_t at) {
    size_t i = matchAt(text, at, "d1t_");
    if (i == std::string_view::npos) return i;
    const size_t start = i;
    while (i < text.size() && isAlnum(text[i])) {
        // A second key glued to this one begins here: stop, so it is hidden whole on its own (not left as "_<body>").
        if (i > start && matchAt(text, i, "d1t_") != std::string_view::npos) break;
        ++i;
    }
    return i - start >= 32 ? i : std::string_view::npos;
}

// The end of a wss:// address at `at` (to a blank, a quote, an angle bracket or a control character), or npos.
size_t addressShapeEnd(std::string_view text, size_t at) {
    size_t i = matchAt(text, at, "wss://");
    if (i == std::string_view::npos) return i;
    while (i < text.size()) {
        const unsigned char c = static_cast<unsigned char>(text[i]);
        if (c <= 0x20 || c == 0x7F || c == '"' || c == '\'' || c == '`' || c == '<' || c == '>') break;
        ++i;
    }
    return i;
}

// The secrets of Redaction::secrets, then anything shaped like a key or a relay address.
std::string hideSecrets(std::string_view text, const std::vector<std::string>& secrets) {
    std::string out;
    out.reserve(text.size());
    size_t i = 0;
    while (i < text.size()) {
        size_t end = std::string_view::npos;
        const char c = text[i];
        const bool couldStart = c == 'd' || c == 'D' || c == 'w' || c == 'W' || !secrets.empty();
        if (couldStart) {
            for (const std::string& s : secrets) {
                if (s.empty()) continue;
                const size_t e = matchAt(text, i, s);
                if (e != std::string_view::npos && (end == std::string_view::npos || e > end)) end = e;
            }
            if (end == std::string_view::npos) end = keyShapeEnd(text, i);
            if (end == std::string_view::npos) end = addressShapeEnd(text, i);
        }
        if (end != std::string_view::npos) {
            out += "(hidden)";
            i = end;
        } else {
            out.push_back(text[i++]);
        }
    }
    return out;
}

}  // namespace

Redaction Redaction::forProfile(std::string_view userProfile) {
    Redaction r;
    if (!userProfile.empty()) r.paths.push_back({std::string(userProfile), kProfile});
    return r;
}

std::string hideSecretsIn(std::string_view text, const std::vector<std::string>& secrets) { return hideSecrets(text, secrets); }

std::string redactUserPaths(std::string_view text, std::string_view userProfile) { return redactUserPaths(text, Redaction::forProfile(userProfile)); }

std::string redactUserPaths(std::string_view text, const Redaction& what) {
    // The folders without a trailing slash, longest first (the more specific folder names the more specific replacement).
    std::vector<std::pair<std::string, std::string>> paths;
    for (const auto& [folder, repl] : what.paths) {
        std::string_view f = folder;
        while (!f.empty() && (isSlash(f.back()) || f.back() == ' ')) f.remove_suffix(1);
        if (!f.empty()) paths.push_back({std::string(f), repl});
    }
    std::stable_sort(paths.begin(), paths.end(), [](const auto& a, const auto& b) { return a.first.size() > b.first.size(); });
    std::vector<std::pair<std::string, std::string>> names, shortNames;
    for (const auto& n : what.names) {
        if (n.first.size() >= 3) names.push_back(n);
        else if (!n.first.empty()) shortNames.push_back(n);  // a 1-2 character name: only as a path segment or, for the computer name, the exact token
    }
    // A path separator ends at `i` (plain, or written %5C / %2F): the text before `i` is a folder boundary.
    const auto segmentBefore = [&](const std::string_view t, size_t i) {
        return i == 0 ? false : isSlash(t[i - 1]) || (i >= 3 && (percentIs(t, i - 3, '5', 'C') || percentIs(t, i - 3, '2', 'F')));
    };
    // A word character: a name only matches as a whole token (bytes of a multi-byte character count as word characters).
    const auto isWord = [](char c) { return std::isalnum(static_cast<unsigned char>(c)) || c == '_' || static_cast<unsigned char>(c) >= 0x80; };

    std::string out;
    out.reserve(text.size());
    size_t i = 0;
    while (i < text.size()) {
        size_t end = std::string_view::npos;
        std::string_view repl = kProfile;
        const bool encodedBefore = i >= 3 && text[i - 3] == '%' && isHex(text[i - 2]) && isHex(text[i - 1]);
        const bool startsPath = i == 0 || encodedBefore || !isNameChar(text[i - 1]);
        if (startsPath) {
            for (const auto& [folder, r] : paths) {
                size_t e = matchAt(text, i, folder);
                if (e == std::string_view::npos || (e < text.size() && isNameChar(text[e]))) continue;  // "...\lukem2" is not "...\lukem"
                end = e;
                repl = r;
                break;
            }
        }
        // Any <drive>:\Users\<name>: another user's folder, an 8.3 short name, a profile on another drive's \Users. The name is
        // taken up to the next separator or quote (it may hold blanks and non-ASCII characters); with no separator after it, up to the
        // first blank.
        // (The colon and the separators may also be written %3A, %5C or %2F.)
        if (end == std::string_view::npos && startsPath && i + 2 < text.size() && std::isalpha(static_cast<unsigned char>(text[i]))) {
            const size_t colon = colonLen(text, i + 1);
            const size_t e = colon != 0 && slashLen(text, i + 1 + colon) != 0 ? matchAt(text, i + 1 + colon, "/Users/") : std::string_view::npos;
            if (e != std::string_view::npos) {
                size_t n = e;
                const auto stops = [](unsigned char c) { return c < 0x20 || c == '/' || c == '\\' || c == '"' || c == '\'' || c == '<' || c == '>' || c == '|' || c == '*' || c == '?'; };
                while (n < text.size() && !stops(static_cast<unsigned char>(text[n])) && slashLen(text, n) == 0) ++n;
                const bool bounded = n < text.size() && (slashLen(text, n) != 0 || text[n] == '"' || text[n] == '\'');
                if (!bounded) {
                    // no separator after the name: up to the first blank (a plain one or %20)
                    for (size_t b = e; b < n; ++b) {
                        if (spaceLen(text, b) != 0) {
                            n = b;
                            break;
                        }
                    }
                }
                if (n > e) {
                    end = n;
                    repl = kProfile;
                }
            }
        }
        // Bare names, whole tokens only (an encoded separator or blank in front, like %5C, also ends the word before).
        if (end == std::string_view::npos && (i == 0 || encodedBefore || !isWord(text[i - 1]))) {
            for (const auto& [name, r] : names) {
                size_t e = matchAt(text, i, name);
                if (e == std::string_view::npos || (e < text.size() && isWord(text[e]))) continue;
                end = e;
                repl = r;
                break;
            }
        }
        // Short names (under 3 characters): a whole path segment (\ab\, /ab/, or at the end of the text), or, for the computer name, the
        // exact token in its own case. Never a substring.
        if (end == std::string_view::npos) {
            for (const auto& [name, r] : shortNames) {
                const size_t e = matchAt(text, i, name);
                if (e == std::string_view::npos) continue;
                const bool segment = segmentBefore(text, i) && (e == text.size() || slashLen(text, e) != 0 || text[e] == '"' || text[e] == '\'' || text[e] == '\r' || text[e] == '\n' || text[e] == ' ' || text[e] == ',' || text[e] == ')' || text[e] == ']');
                const bool token = r == "%COMPUTERNAME%" && text.compare(i, name.size(), name) == 0 && (i == 0 || encodedBefore || !isWord(text[i - 1])) &&
                                   (e >= text.size() || !isWord(text[e]));
                if (!segment && !token) continue;
                end = e;
                repl = r;
                break;
            }
        }
        // Wine and Unix home folders: /home/<user>/ and Z:\home\<user>\ (the user is taken up to the next separator, a quote or a blank).
        if (end == std::string_view::npos && segmentBefore(text, i) && (text[i] == 'h' || text[i] == 'H')) {
            const size_t e = matchAt(text, i, "home/");
            if (e != std::string_view::npos && slashLen(text, i + 4) != 0) {
                size_t n = e;
                while (n < text.size() && slashLen(text, n) == 0 && static_cast<unsigned char>(text[n]) > 0x20 && text[n] != '"' && text[n] != '\'' && text[n] != '<' && text[n] != '>' &&
                       text[n] != '|' && text[n] != '*' && text[n] != '?')
                    ++n;
                if (n > e && text[e] != '%') {
                    out.append(text.substr(i, e - i));  // "home/" as written
                    out += "%USERNAME%";
                    i = n;
                    continue;
                }
            }
        }
        if (end != std::string_view::npos) {
            out += repl;
            i = end;
        } else {
            out.push_back(text[i++]);
        }
    }
    return hideSecrets(out, what.secrets);
}

bool isGenericName(std::string_view name) {
    std::string n;
    for (const char c : name) n.push_back(lower(c));
    for (const char* g : {"localhost", "localhost.localdomain", "root", "tmp", "temp", "home", "user", "users", "wine", "public", "default", "admin"}) {
        if (n == g) return true;
    }
    return false;
}

bool pathInside(const std::filesystem::path& child, const std::filesystem::path& parent) {
    const auto norm = [](const std::filesystem::path& p) {
        std::error_code ec;
        std::filesystem::path c = std::filesystem::weakly_canonical(p, ec);
        if (ec) c = std::filesystem::absolute(p, ec).lexically_normal();
        const std::u8string u = c.generic_u8string();
        std::string s(u.begin(), u.end());
        for (char& ch : s) ch = lower(ch);
        while (s.size() > 1 && s.back() == '/') s.pop_back();
        return s;
    };
    if (child.empty() || parent.empty()) return false;
    const std::string c = norm(child), p = norm(parent);
    if (p.empty() || c.size() <= p.size()) return false;
    return c.compare(0, p.size(), p) == 0 && (p.back() == '/' || c[p.size()] == '/');
}

bool reportFileAllowed(std::string_view relativePath) {
    std::string p(relativePath);
    for (char& c : p) c = isSlash(c) ? '/' : lower(c);
    if (p.empty()) return false;
    const size_t slash = p.rfind('/');
    const std::string base = slash == std::string::npos ? p : p.substr(slash + 1);
    // The exclusion list first (every part of the path counts).
    static const char* const kNever[] = {"config.json", "paths.json", "manifest", "eboot", "param.sfo", "screenshot", "frame", "capture",
                                         "secret", "token", "password", ".key", ".pem", "credential", "keystore", ".pkg", ".elf",
                                         "ticket_drop"};  // the login ticket a client uploads (it carries the account's id)
    for (const char* bad : kNever) {
        if (p.find(bad) != std::string::npos) return false;
    }
    // Client uploads: any file under an uploads/ folder whose name starts with "ticket" is a login ticket.
    if (base.rfind("ticket", 0) == 0 && (p.rfind("uploads/", 0) == 0 || p.find("/uploads/") != std::string::npos)) return false;
    const auto ends = [&](std::string_view suffix) { return base.size() > suffix.size() && base.compare(base.size() - suffix.size(), suffix.size(), suffix) == 0; };
    // An allow-list: the log kinds, and exact names of the small files a run leaves (an unknown name is never taken).
    if (ends(".log") || ends(".err") || ends(".console")) return true;
    static const char* const kExact[] = {"plan.txt",        "receipt.json",          "listeners.txt", "servers-stopped.txt", "boot-refused.txt", "emulator.env",
                                         "server.env",      "server-environment.txt", "relay-session.txt", "crash_info.txt",     "d1_crash.txt",
                                         "playtrace.txt"};  // the play trace the emulator writes once the terms are accepted (d1l/terms.h)
    for (const char* name : kExact) {
        if (base == name) return true;
    }
    return base.rfind("settings-", 0) == 0 && ends(".env");  // the settings a start was given (Start-D1Session.ps1 writes settings-<run name>.env)
}

bool rotateEmulatorCrash(const std::filesystem::path& emulatorDir) {
    if (emulatorDir.empty()) return false;
    const std::filesystem::path current = emulatorDir / "user" / "log" / "d1_crash.txt";
    const std::filesystem::path previous = emulatorDir / "user" / "log" / "d1_crash.previous.txt";
    std::error_code ec;
    if (!std::filesystem::is_regular_file(current, ec)) return false;
    std::filesystem::remove(previous, ec);  // rename over an existing file is not the same on every platform
    ec.clear();
    std::filesystem::rename(current, previous, ec);
    return !ec;
}

bool needsLiveEmulatorLog(const std::vector<std::string>& entryNames) {
    for (const std::string& n : entryNames) {
        std::string p;
        for (const char c : n) p.push_back(isSlash(c) ? '/' : lower(c));
        const std::size_t slash = p.rfind('/');
        const std::string base = slash == std::string::npos ? p : p.substr(slash + 1);
        if (p.rfind("run/", 0) == 0 && base == "emulator.log") return false;
    }
    return true;
}

std::string dropFirstPartialLine(std::string_view text) {
    // Up to the first line end; with none in the text (or only at its very end), up to the first blank, or else the first 4096 bytes.
    const size_t nl = text.find('\n');
    size_t drop = 0;
    if (nl != std::string_view::npos && nl + 1 < text.size()) {
        drop = nl + 1;
    } else {
        const size_t blank = text.find_first_of(" \t\r\n");
        drop = blank != std::string_view::npos && blank < kPartialLineMax ? blank + 1 : std::min<size_t>(kPartialLineMax, text.size());
        while (drop < text.size() && (static_cast<unsigned char>(text[drop]) & 0xC0) == 0x80) ++drop;  // not in the middle of a UTF-8 character
    }
    return std::string(text.substr(std::min(drop, text.size())));
}

std::string tailBytes(std::string_view bytes, std::size_t maxBytes) {
    if (bytes.size() <= maxBytes) return std::string(bytes);
    std::string_view cut = bytes.substr(bytes.size() - maxBytes);
    // The first line is partial unless the cut fell right after a line end: drop it (a key or a path cut in two must not be left half
    // hidden).
    const std::string kept = bytes[bytes.size() - maxBytes - 1] != '\n' ? dropFirstPartialLine(cut) : std::string(cut);
    return "[... earlier lines left out: the last " + std::to_string(kept.size()) + " bytes of " + std::to_string(bytes.size()) + " ...]\n" + kept;
}

// --- text encodings ---------------------------------------------------------------------------------------------------------------

namespace {

unsigned char uc(char c) { return static_cast<unsigned char>(c); }

// UTF-16 text without a BOM: ASCII-range text has a zero in every second byte (and none in the others).
bool utf16Pattern(std::string_view b, bool& bigEndian) {
    const size_t n = std::min<size_t>(b.size(), 4096) & ~static_cast<size_t>(1);
    if (n < 8) return false;
    size_t even = 0, odd = 0;
    for (size_t i = 0; i < n; i += 2) {
        even += b[i] == 0;
        odd += b[i + 1] == 0;
    }
    const size_t pairs = n / 2;
    if (odd * 10 >= pairs * 3 && even * 20 <= pairs) {
        bigEndian = false;
        return true;
    }
    if (even * 10 >= pairs * 3 && odd * 20 <= pairs) {
        bigEndian = true;
        return true;
    }
    return false;
}

void appendUtf8(std::string& out, unsigned cp) {
    if (cp < 0x80) {
        out.push_back(static_cast<char>(cp));
    } else if (cp < 0x800) {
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

}  // namespace

TextEncoding sniffEncoding(std::string_view head) {
    if (head.size() >= 2 && uc(head[0]) == 0xFF && uc(head[1]) == 0xFE) return TextEncoding::Utf16LE;
    if (head.size() >= 2 && uc(head[0]) == 0xFE && uc(head[1]) == 0xFF) return TextEncoding::Utf16BE;
    bool big = false;
    if (utf16Pattern(head, big)) return big ? TextEncoding::Utf16BE : TextEncoding::Utf16LE;
    return TextEncoding::Utf8;
}

bool looksUtf16(std::string_view head) { return sniffEncoding(head) != TextEncoding::Utf8; }

std::string toUtf8Text(std::string_view b, TextEncoding encoding) {
    if (encoding == TextEncoding::Auto) encoding = sniffEncoding(b);
    if (encoding == TextEncoding::Utf8) {
        if (b.size() >= 3 && uc(b[0]) == 0xEF && uc(b[1]) == 0xBB && uc(b[2]) == 0xBF) return std::string(b.substr(3));  // a UTF-8 mark would hide the first line from the redaction's word rules
        return std::string(b);
    }
    const bool big = encoding == TextEncoding::Utf16BE;
    size_t skip = 0;
    // the byte order mark of this very order, at the start
    if (b.size() >= 2 && ((!big && uc(b[0]) == 0xFF && uc(b[1]) == 0xFE) || (big && uc(b[0]) == 0xFE && uc(b[1]) == 0xFF))) skip = 2;
    std::string out;
    out.reserve(b.size() / 2 + 16);
    const auto unit = [&](size_t i) -> unsigned { return big ? (uc(b[i]) << 8 | uc(b[i + 1])) : (uc(b[i + 1]) << 8 | uc(b[i])); };
    for (size_t i = skip; i + 1 < b.size(); i += 2) {
        unsigned u = unit(i);
        if (u >= 0xD800 && u < 0xDC00) {
            if (i + 3 < b.size() && unit(i + 2) >= 0xDC00 && unit(i + 2) < 0xE000) {
                u = 0x10000 + ((u - 0xD800) << 10) + (unit(i + 2) - 0xDC00);
                i += 2;
            } else {
                u = 0xFFFD;
            }
        } else if (u >= 0xDC00 && u < 0xE000) {
            u = 0xFFFD;
        }
        appendUtf8(out, u);
    }
    return out;
}

// --- server addresses ------------------------------------------------------------------------------------------------------------

namespace {

std::string lowerStr(std::string_view s) {
    std::string out(s);
    for (char& c : out) c = lower(c);
    return out;
}

bool startsWithNoCase(std::string_view s, size_t at, std::string_view p) {
    if (at + p.size() > s.size()) return false;
    for (size_t k = 0; k < p.size(); ++k) {
        if (lower(s[at + k]) != p[k]) return false;
    }
    return true;
}

bool isLoopbackHost(std::string_view h) {
    return h == "localhost" || h == "::1" || h == "0.0.0.0" || h.rfind("127.", 0) == 0;
}

// The hosts a report may name: ours, GitHub (the release page) and this PC.
bool hostMayStay(std::string_view lowerHost) { return lowerHost == "d1reimagined.com" || lowerHost == "github.com" || isLoopbackHost(lowerHost); }

bool urlChar(unsigned char c) { return !(c <= 0x20 || c == 0x7F || c == '"' || c == '\'' || c == '`' || c == '<' || c == '>'); }

bool hostChar(char c) { return std::isalnum(static_cast<unsigned char>(c)) || c == '.' || c == '-' || c == '_'; }

// A URL (ws, wss, http or https) at `at`: its end, and the host and port in `host`/`port` (lower case); npos when none starts here.
size_t urlAt(std::string_view t, size_t at, std::string& host, std::string& port) {
    if (at > 0 && std::isalnum(static_cast<unsigned char>(t[at - 1]))) return std::string_view::npos;
    size_t i = std::string_view::npos;
    for (const char* scheme : {"https://", "http://", "wss://", "ws://"}) {
        i = matchAt(t, at, scheme);
        if (i != std::string_view::npos) break;
    }
    if (i == std::string_view::npos) return i;
    size_t end = i;
    while (end < t.size() && urlChar(static_cast<unsigned char>(t[end]))) ++end;
    size_t auth = i;
    while (auth < end && t[auth] != '/' && t[auth] != '?' && t[auth] != '#' && t[auth] != '\\' && t[auth] != '%') ++auth;
    std::string_view a = t.substr(i, auth - i);
    if (const size_t at2 = a.rfind('@'); at2 != std::string_view::npos) a.remove_prefix(at2 + 1);
    host.clear();
    port.clear();
    if (!a.empty() && a[0] == '[') {
        const size_t close = a.find(']');
        host = lowerStr(a.substr(0, close == std::string_view::npos ? a.size() : close + 1));
        if (close != std::string_view::npos && close + 1 < a.size() && a[close + 1] == ':') port = std::string(a.substr(close + 2));
    } else {
        const size_t colon = a.find(':');
        host = lowerStr(a.substr(0, colon));
        if (colon != std::string_view::npos) port = std::string(a.substr(colon + 1));
    }
    return end;
}

bool isIpv4(std::string_view s) {
    int dots = 0;
    for (const char c : s) {
        if (c == '.') ++dots;
        else if (!std::isdigit(static_cast<unsigned char>(c))) return false;
    }
    return dots == 3 && !s.empty() && s.front() != '.' && s.back() != '.';
}

// An address with a port, a.b.c.d:port, at `at` (the client's connection errors print the resolved address like this): its end, or npos.
size_t ipPortAt(std::string_view t, size_t at, std::string& ip, std::string& port) {
    if (at >= t.size() || !std::isdigit(static_cast<unsigned char>(t[at])) || (at > 0 && (hostChar(t[at - 1]) || t[at - 1] == ':'))) return std::string_view::npos;
    size_t i = at;
    while (i < t.size() && (std::isdigit(static_cast<unsigned char>(t[i])) || t[i] == '.')) ++i;
    if (i >= t.size() || t[i] != ':' || !isIpv4(t.substr(at, i - at))) return std::string_view::npos;
    size_t p = i + 1;
    while (p < t.size() && std::isdigit(static_cast<unsigned char>(t[p]))) ++p;
    if (p == i + 1 || p - i - 1 > 5) return std::string_view::npos;
    ip = std::string(t.substr(at, i - at));
    port = std::string(t.substr(i + 1, p - i - 1));
    return p;
}

// Pass 1 over one text: every URL whose host is not ours becomes (hidden), and so does every non-loopback address with a port; the
// hosts (and host:port) met go to `hosts`.
std::string hideUrlsIn(std::string_view t, std::set<std::string>& hosts) {
    std::string out;
    out.reserve(t.size());
    size_t i = 0;
    while (i < t.size()) {
        const char c = t[i];
        size_t end = std::string_view::npos;
        std::string host, port;
        if (c == 'h' || c == 'H' || c == 'w' || c == 'W') {
            end = urlAt(t, i, host, port);
            if (end != std::string_view::npos && hostMayStay(host)) end = std::string_view::npos;
        } else if (std::isdigit(static_cast<unsigned char>(c))) {
            end = ipPortAt(t, i, host, port);
            if (end != std::string_view::npos && isLoopbackHost(host)) end = std::string_view::npos;
        }
        if (end != std::string_view::npos) {
            const bool nameLike = host.find_first_of(".:") != std::string::npos;  // a one-word host would hide ordinary words
            if (nameLike) hosts.insert(host);
            if (nameLike && !port.empty()) hosts.insert(host + ":" + port);
            out += "(hidden)";
            i = end;
        } else {
            out.push_back(t[i++]);
        }
    }
    return out;
}

// Pass 2: a bare host or host:port that stood in a hidden URL, anywhere else in the text (whole names only).
std::string hideKnownHosts(std::string_view t, const std::vector<std::string>& sortedHosts) {
    bool first[256] = {};
    for (const std::string& h : sortedHosts) first[static_cast<unsigned char>(h[0])] = true;
    std::string out;
    out.reserve(t.size());
    size_t i = 0;
    while (i < t.size()) {
        size_t end = std::string_view::npos;
        const unsigned char c = static_cast<unsigned char>(lower(t[i]));
        if (first[c] && (i == 0 || !(hostChar(t[i - 1]) || t[i - 1] == ':'))) {
            for (const std::string& h : sortedHosts) {
                if (!startsWithNoCase(t, i, h)) continue;
                const size_t e = i + h.size();
                const bool more = e < t.size() && (std::isalnum(static_cast<unsigned char>(t[e])) || t[e] == '-' || t[e] == '_' ||
                                                   (t[e] == '.' && e + 1 < t.size() && std::isalnum(static_cast<unsigned char>(t[e + 1]))));
                if (more) continue;
                end = e;
                break;
            }
        }
        if (end != std::string_view::npos) {
            out += "(hidden)";
            i = end;
        } else {
            out.push_back(t[i++]);
        }
    }
    return out;
}

}  // namespace

bool serverAddressesApplyTo(std::string_view name) {
    (void)name;
    return true;  // every file, the emulator's logs too (streamed in one pass each, so a big log costs no more than another)
}

void hideServerAddresses(std::vector<ReportFile>& files) {
    std::set<std::string> hosts;
    for (ReportFile& f : files) {
        if (serverAddressesApplyTo(f.name)) f.bytes = hideUrlsIn(f.bytes, hosts);
    }
    if (hosts.empty()) return;
    std::vector<std::string> sorted(hosts.begin(), hosts.end());
    std::sort(sorted.begin(), sorted.end(), [](const std::string& a, const std::string& b) { return a.size() != b.size() ? a.size() > b.size() : a < b; });
    for (ReportFile& f : files) {
        if (serverAddressesApplyTo(f.name)) f.bytes = hideKnownHosts(f.bytes, sorted);
    }
}

void redactFileNames(std::vector<ReportFile>& files, const Redaction& what) {
    for (ReportFile& f : files) f.name = redactUserPaths(f.name, what);
}

void orderReportFiles(std::vector<ReportFile>& files) {
    const auto isErr = [](const ReportFile& f) { return f.name.size() > 4 && f.name.compare(f.name.size() - 4, 4, ".err") == 0; };
    std::stable_sort(files.begin(), files.end(), [&](const ReportFile& a, const ReportFile& b) {
        const bool ea = isErr(a), eb = isErr(b);
        if (ea != eb) return ea;
        return a.name < b.name;
    });
}

std::string zipEntryName(std::string_view name) {
    std::string out;
    std::string part;
    const auto flush = [&] {
        if (!part.empty() && part != "." && part != "..") {
            if (!out.empty()) out += '/';
            out += part;
        }
        part.clear();
    };
    for (const char c : name) {
        if (isSlash(c)) flush();
        else if (c != ':') part.push_back(c);
    }
    flush();
    return out;
}

std::string buildReportText(std::string_view releaseLabel, std::string_view releaseTxt, const std::vector<CheckResult>& checks,
                            const std::vector<std::string>& logNames, const Redaction& what, const std::vector<std::string>& notes,
                            std::string_view summary) {
    std::string t = "Project Tiger bug report\n\n";
    t += summary;
    t += "launcher: " + std::string(releaseLabel) + "\n";
    t += "release file (RELEASE.txt):\n";
    if (releaseTxt.empty()) t += "  (not found: a developer checkout)\n";
    else {
        std::string r(releaseTxt);
        if (r.size() > 2048) r.resize(2048);
        size_t pos = 0;
        while (pos < r.size()) {
            size_t end = r.find('\n', pos);
            if (end == std::string::npos) end = r.size();
            std::string line = r.substr(pos, end - pos);
            while (!line.empty() && line.back() == '\r') line.pop_back();
            t += "  " + line + "\n";
            pos = end + 1;
        }
    }
    t += "\nsetup checks";
    if (checks.empty()) t += ": not checked yet\n";
    else t += " (" + std::to_string(passedCount(checks)) + " of " + std::to_string(checks.size()) + " passed):\n";
    for (const CheckResult& c : checks) {
        t += std::string("  ") + (c.ok ? "ok   " : "FAIL ") + c.id;
        if (!c.detail.empty()) t += ": " + c.detail;
        t += "\n";
        if (!c.ok && !c.fix.empty()) t += "       fix: " + c.fix + "\n";
    }
    t += "\nfiles in this report (errors first; system.txt is the PC's facts, windows-events.txt Windows' records of our programs):\n";
    if (logNames.empty()) t += "  (none found)\n";
    for (const std::string& n : logNames) t += "  " + n + "\n";
    if (!notes.empty()) {
        t += "\nnotes:\n";
        for (const std::string& n : notes) t += "  " + n + "\n";
    }
    t += "\nNever included: game files, the manifest and ELF, frames, screenshots, config.json, paths.json, keys. Your home folder\n"
         "appears as %USERPROFILE%. Look through the logs before you share them.\n";
    return redactUserPaths(t, what);
}

std::uint32_t crc32(std::string_view bytes) {
    static const std::array<std::uint32_t, 256> table = [] {
        std::array<std::uint32_t, 256> t{};
        for (std::uint32_t i = 0; i < 256; ++i) {
            std::uint32_t c = i;
            for (int k = 0; k < 8; ++k) c = (c & 1) ? 0xEDB88320u ^ (c >> 1) : c >> 1;
            t[i] = c;
        }
        return t;
    }();
    std::uint32_t c = 0xFFFFFFFFu;
    for (const char ch : bytes) c = table[(c ^ static_cast<unsigned char>(ch)) & 0xFF] ^ (c >> 8);
    return c ^ 0xFFFFFFFFu;
}

namespace {
void put16(std::string& s, unsigned v) { s.push_back(static_cast<char>(v & 0xFF)); s.push_back(static_cast<char>((v >> 8) & 0xFF)); }
void put32(std::string& s, std::uint32_t v) { put16(s, v & 0xFFFF); put16(s, v >> 16); }
}  // namespace

std::size_t zipMemberSize(std::string_view bytes) {
    static std::mutex lock;
    static std::map<std::pair<std::uint32_t, std::size_t>, std::size_t> seen;
    const std::pair<std::uint32_t, std::size_t> key{crc32(bytes), bytes.size()};
    {
        std::lock_guard<std::mutex> guard(lock);
        if (const auto it = seen.find(key); it != seen.end()) return it->second;
    }
    const std::size_t size = std::min(bytes.size(), deflateRaw(bytes).size());
    std::lock_guard<std::mutex> guard(lock);
    if (seen.size() > 1024) seen.clear();
    seen[key] = size;
    return size;
}

std::string makeZip(const std::vector<ReportFile>& files) {
    constexpr unsigned kDosDate = ((2026 - 1980) << 9) | (1 << 5) | 1;  // a fixed date: the report names its own time
    std::string out, central;
    unsigned count = 0;
    for (const ReportFile& f : files) {
        const std::string name = zipEntryName(f.name);
        if (name.empty()) continue;
        const std::uint32_t crc = crc32(f.bytes);
        const std::uint32_t size = static_cast<std::uint32_t>(f.bytes.size());
        std::string packed = deflateRaw(f.bytes);
        const bool deflated = packed.size() < f.bytes.size();  // else stored: the member is never larger than its bytes
        const std::string_view data = deflated ? std::string_view(packed) : std::string_view(f.bytes);
        const unsigned method = deflated ? 8 : 0;
        const std::uint32_t csize = static_cast<std::uint32_t>(data.size());
        const std::uint32_t offset = static_cast<std::uint32_t>(out.size());
        put32(out, 0x04034B50);
        put16(out, 20); put16(out, 0x0800); put16(out, method); put16(out, 0); put16(out, kDosDate);
        put32(out, crc); put32(out, csize); put32(out, size);
        put16(out, static_cast<unsigned>(name.size())); put16(out, 0);
        out += name;
        out += data;
        put32(central, 0x02014B50);
        put16(central, 20); put16(central, 20); put16(central, 0x0800); put16(central, method); put16(central, 0); put16(central, kDosDate);
        put32(central, crc); put32(central, csize); put32(central, size);
        put16(central, static_cast<unsigned>(name.size())); put16(central, 0); put16(central, 0);
        put16(central, 0); put16(central, 0); put32(central, 0); put32(central, offset);
        central += name;
        ++count;
    }
    const std::uint32_t cdOffset = static_cast<std::uint32_t>(out.size());
    out += central;
    put32(out, 0x06054B50);
    put16(out, 0); put16(out, 0); put16(out, count); put16(out, count);
    put32(out, static_cast<std::uint32_t>(central.size())); put32(out, cdOffset); put16(out, 0);
    return out;
}

}  // namespace d1l

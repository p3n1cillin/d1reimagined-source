// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// D1 Reimagined launcher - the bug report core (see d1l/report.h).
#include "d1l/report.h"

#include <algorithm>
#include <array>
#include <cctype>

namespace d1l {

namespace {

bool isSlash(char c) { return c == '/' || c == '\\'; }
char lower(char c) { return static_cast<char>(std::tolower(static_cast<unsigned char>(c))); }
bool isNameChar(char c) { return std::isalnum(static_cast<unsigned char>(c)) || c == '_' || c == '-' || c == '~'; }

// Matches `pattern` at `at`: letters without case, a slash in the pattern matches a run of slashes. Returns the end, or npos.
size_t matchAt(std::string_view text, size_t at, std::string_view pattern) {
    size_t i = at;
    for (size_t k = 0; k < pattern.size(); ++k) {
        if (isSlash(pattern[k])) {
            if (i >= text.size() || !isSlash(text[i])) return std::string_view::npos;
            while (i < text.size() && isSlash(text[i])) ++i;
            while (k + 1 < pattern.size() && isSlash(pattern[k + 1])) ++k;
        } else {
            if (i >= text.size() || lower(text[i]) != lower(pattern[k])) return std::string_view::npos;
            ++i;
        }
    }
    return i;
}

constexpr const char* kProfile = "%USERPROFILE%";

bool isAlnum(char c) { return std::isalnum(static_cast<unsigned char>(c)) != 0; }

// The end of a tester-key-shaped text at `at` (d1t_ and at least 32 letters or digits, all of the run), or npos.
size_t keyShapeEnd(std::string_view text, size_t at) {
    size_t i = matchAt(text, at, "d1t_");
    if (i == std::string_view::npos) return i;
    const size_t start = i;
    while (i < text.size() && isAlnum(text[i])) ++i;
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
    std::vector<std::pair<std::string, std::string>> names;
    for (const auto& n : what.names) {
        if (n.first.size() >= 3) names.push_back(n);
    }
    // A word character: a name only matches as a whole token (bytes of a multi-byte character count as word characters).
    const auto isWord = [](char c) { return std::isalnum(static_cast<unsigned char>(c)) || c == '_' || static_cast<unsigned char>(c) >= 0x80; };

    std::string out;
    out.reserve(text.size());
    size_t i = 0;
    while (i < text.size()) {
        size_t end = std::string_view::npos;
        std::string_view repl = kProfile;
        const bool startsPath = i == 0 || !isNameChar(text[i - 1]);
        if (startsPath) {
            for (const auto& [folder, r] : paths) {
                size_t e = matchAt(text, i, folder);
                if (e == std::string_view::npos || (e < text.size() && isNameChar(text[e]))) continue;  // "...\owner2" is not "...\owner"
                end = e;
                repl = r;
                break;
            }
        }
        // Any <drive>:\Users\<name>: another user's folder, an 8.3 short name, a profile on another drive's \Users. The name is
        // taken up to the next separator or quote (it may hold blanks and non-ASCII characters); with no separator after it, up to the
        // first blank.
        if (end == std::string_view::npos && startsPath && i + 2 < text.size() && std::isalpha(static_cast<unsigned char>(text[i])) &&
            text[i + 1] == ':' && isSlash(text[i + 2])) {
            const size_t e = matchAt(text, i + 2, "/Users/");
            if (e != std::string_view::npos) {
                size_t n = e;
                const auto stops = [](unsigned char c) { return c < 0x20 || c == '/' || c == '\\' || c == '"' || c == '\'' || c == '<' || c == '>' || c == '|' || c == '*' || c == '?'; };
                while (n < text.size() && !stops(static_cast<unsigned char>(text[n]))) ++n;
                const bool bounded = n < text.size() && (isSlash(text[n]) || text[n] == '"' || text[n] == '\'');
                if (!bounded) {
                    const size_t blank = text.substr(e, n - e).find(' ');
                    if (blank != std::string_view::npos) n = e + blank;
                }
                if (n > e) {
                    end = n;
                    repl = kProfile;
                }
            }
        }
        // Bare names, whole tokens only.
        if (end == std::string_view::npos && (i == 0 || !isWord(text[i - 1]))) {
            for (const auto& [name, r] : names) {
                size_t e = matchAt(text, i, name);
                if (e == std::string_view::npos || (e < text.size() && isWord(text[e]))) continue;
                end = e;
                repl = r;
                break;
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
                                         "secret", "token", "password", ".key", ".pem", "credential", "keystore", ".pkg", ".elf"};
    for (const char* bad : kNever) {
        if (p.find(bad) != std::string::npos) return false;
    }
    const auto ends = [&](std::string_view suffix) { return base.size() > suffix.size() && base.compare(base.size() - suffix.size(), suffix.size(), suffix) == 0; };
    // An allow-list: the log kinds, and exact names of the small files a run leaves (an unknown name is never taken).
    if (ends(".log") || ends(".err") || ends(".console")) return true;
    static const char* const kExact[] = {"plan.txt",        "receipt.json",          "listeners.txt", "servers-stopped.txt", "boot-refused.txt", "emulator.env",
                                         "server.env",      "server-environment.txt", "relay-session.txt", "crash_info.txt"};
    for (const char* name : kExact) {
        if (base == name) return true;
    }
    return base.rfind("settings-", 0) == 0 && ends(".env");  // the settings a start was given (Start-D1Session.ps1 writes settings-<run name>.env)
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

std::string tailBytes(std::string_view bytes, std::size_t maxBytes) {
    if (bytes.size() <= maxBytes) return std::string(bytes);
    std::string_view cut = bytes.substr(bytes.size() - maxBytes);
    const size_t nl = cut.find('\n');
    if (nl != std::string_view::npos && nl + 1 < cut.size()) cut.remove_prefix(nl + 1);
    return "[... earlier lines left out: the last " + std::to_string(cut.size()) + " bytes of " + std::to_string(bytes.size()) + " ...]\n" + std::string(cut);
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
    std::string t = "D1 Reimagined bug report\n\n";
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

std::string makeZip(const std::vector<ReportFile>& files) {
    constexpr unsigned kDosDate = ((2026 - 1980) << 9) | (1 << 5) | 1;  // a fixed date: the report names its own time
    std::string out, central;
    unsigned count = 0;
    for (const ReportFile& f : files) {
        const std::string name = zipEntryName(f.name);
        if (name.empty()) continue;
        const std::uint32_t crc = crc32(f.bytes);
        const std::uint32_t size = static_cast<std::uint32_t>(f.bytes.size());
        const std::uint32_t offset = static_cast<std::uint32_t>(out.size());
        put32(out, 0x04034B50);
        put16(out, 20); put16(out, 0x0800); put16(out, 0); put16(out, 0); put16(out, kDosDate);
        put32(out, crc); put32(out, size); put32(out, size);
        put16(out, static_cast<unsigned>(name.size())); put16(out, 0);
        out += name;
        out += f.bytes;
        put32(central, 0x02014B50);
        put16(central, 20); put16(central, 20); put16(central, 0x0800); put16(central, 0); put16(central, 0); put16(central, kDosDate);
        put32(central, crc); put32(central, size); put32(central, size);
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

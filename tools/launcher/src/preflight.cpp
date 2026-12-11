// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The memory check before the emulator starts (d1l/preflight.h).
#include "d1l/preflight.h"

#include <algorithm>
#include <cctype>
#include <cstdlib>
#include <map>

#include "d1l/diag.h"
#include "d1l/json.h"

namespace d1l {

namespace {
constexpr unsigned long long kMb = 1024ull * 1024ull;
constexpr unsigned long long kMaxExtraMb = 1ull << 20;  // far beyond any real setting; keeps the sum from overflowing

unsigned long long extraOf(const Json& general, const char* key) {
    const Json* v = general.find(key);
    if (!v || v->type() != Json::Type::Number) return 0;
    const long long n = v->asInt(0);
    if (n <= 0) return 0;
    return std::min<unsigned long long>(static_cast<unsigned long long>(n), kMaxExtraMb);
}

// Whole decimal number at the start of `s` (after blanks); false when there is none.
bool readNumber(const std::string& s, size_t& pos, unsigned long long& out) {
    while (pos < s.size() && s[pos] == ' ') ++pos;
    if (pos >= s.size() || !std::isdigit(static_cast<unsigned char>(s[pos]))) return false;
    unsigned long long v = 0;
    while (pos < s.size() && std::isdigit(static_cast<unsigned char>(s[pos]))) {
        v = v * 10 + static_cast<unsigned>(s[pos] - '0');
        if (v > (1ull << 40)) v = 1ull << 40;
        ++pos;
    }
    out = v;
    return true;
}

// Rounded up to a multiple of 256 MB so the number the player is told to free is easy to act on.
unsigned long long roundUpBytes(unsigned long long bytes) {
    const unsigned long long step = 256 * kMb;
    return (bytes + step - 1) / step * step;
}
}  // namespace

unsigned long long extraMemoryMb(const std::string& configJson) {
    Json root;
    std::string error;
    if (!Json::parse(configJson, root, error) || !root.isObject()) return 0;
    const Json* general = root.find("General");
    if (!general || !general->isObject()) return 0;
    return extraOf(*general, "extra_dmem_in_mbytes") + extraOf(*general, "extra_fmem_in_mbytes");
}

unsigned long long commitNeededMb(unsigned long long extraMb) { return kEmulatorBackingMb + extraMb + kCommitMarginMb; }

std::vector<PagingFile> parsePagingFiles(const std::vector<std::string>& lines) {
    std::vector<PagingFile> out;
    for (const std::string& raw : lines) {
        size_t b = 0;
        while (b < raw.size() && raw[b] == ' ') ++b;
        if (b >= raw.size()) continue;  // an empty entry is no page file
        PagingFile f;
        std::string lower = raw;
        std::transform(lower.begin(), lower.end(), lower.begin(), [](unsigned char c) { return static_cast<char>(std::tolower(c)); });
        const size_t sys = lower.find(".sys", b);
        const bool shaped = raw.size() >= b + 3 && raw[b + 1] == ':' && raw[b + 2] == '\\' && sys != std::string::npos;
        if (!shaped || (!std::isalpha(static_cast<unsigned char>(raw[b])) && raw[b] != '?')) {
            f.onLetterDrive = false;
            out.push_back(f);
            continue;
        }
        f.drive = raw[b] == '?' ? 0 : static_cast<char>(std::toupper(static_cast<unsigned char>(raw[b])));
        size_t pos = sys + 4;
        unsigned long long a = 0, m = 0;
        const bool haveSizes = readNumber(raw, pos, a) && readNumber(raw, pos, m);
        f.initialMb = haveSizes ? a : 0;
        f.maxMb = haveSizes ? m : 0;
        f.systemManaged = raw[b] == '?' || !haveSizes || (a == 0 && m == 0);
        out.push_back(f);
    }
    return out;
}

Growth pageFileGrowth(bool listRead, const std::vector<PagingFile>& files, char systemDrive,
                      const std::function<bool(char, unsigned long long&)>& freeBytes) {
    Growth g;
    if (!listRead) return g;
    std::map<char, unsigned long long> left;  // free space still unclaimed, per drive
    unsigned long long best = 0;
    for (const PagingFile& f : files) {
        if (!f.onLetterDrive) return Growth{};  // cannot follow this entry
        const char drive = f.drive ? f.drive : static_cast<char>(std::toupper(static_cast<unsigned char>(systemDrive)));
        if (!drive) return Growth{};
        if (!left.count(drive)) {
            unsigned long long free = 0;
            if (!freeBytes || !freeBytes(drive, free)) return Growth{};
            left[drive] = free;
        }
        unsigned long long want = left[drive];  // system managed: up to the free space
        if (!f.systemManaged) want = std::min(want, f.maxMb > f.initialMb ? (f.maxMb - f.initialMb) * kMb : 0ull);
        left[drive] -= want;
        g.bytes += want;
        // Only a system-managed page file grows into its drive's free space, so only it names a drive to free; a sized one is
        // capped by its maximum, where freeing disk space does not help.
        if (f.systemManaged && (want > best || !g.drive)) {
            best = std::max(best, want);
            g.drive = drive;
        }
    }
    g.known = true;  // an empty list is known too: no page file, nothing to grow
    return g;
}

Preflight commitPreflight(unsigned long long needMb, unsigned long long availCommitBytes, unsigned long long growableBytes, bool growthKnown,
                          const std::string& drive) {
    Preflight r;
    const unsigned long long need = needMb * kMb;
    r.log = "memory check: needs " + formatBytes(need) + ", Windows can commit " + formatBytes(availCommitBytes) + " now" +
            (growthKnown ? ", the page file can add up to " + formatBytes(growableBytes) : ", page-file growth not known");
    if (availCommitBytes >= need) {
        r.log += " -> ok";
        return r;
    }
    if (growthKnown && availCommitBytes + growableBytes >= need) {
        r.log += " -> ok (needs the page file to grow)";
        return r;
    }
    const std::string needText = formatBytes(need);
    if (!growthKnown) {
        r.verdict = Verdict::Warn;
        r.log += " -> warning, started anyway";
        r.message = "Windows may not have enough memory free for the game (about " + needText + " needed). If it closes without a message, close other programs and free disk space.";
        return r;
    }
    const unsigned long long give = availCommitBytes + growableBytes;
    const unsigned long long shortBy = roundUpBytes(need - give);
    r.verdict = Verdict::Refuse;
    r.log += " -> refused, short by " + formatBytes(need - give);
    r.message = "The game needs about " + needText + " of memory it can reserve, and Windows can only give it " + formatBytes(give) + " right now. ";
    if (!drive.empty()) {
        // A system-managed page file grows into this drive's free space.
        r.message += "Free about " + formatBytes(shortBy) + " on " + drive + " (the drive with the page file), or close other programs, then press Play again.";
    } else {
        // No page file, or one with a set maximum: freeing disk space does not help.
        r.message += "Close other programs, or let Windows manage the page file size (or raise its maximum) in Windows' virtual memory settings, then press Play again.";
    }
    return r;
}

}  // namespace d1l

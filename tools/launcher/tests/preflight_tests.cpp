// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Unit tests for the memory check before the emulator starts (d1l/preflight.h): the need from the config's extras, the page-file list, how
// far the page files can grow, and the ok / warn / refuse decision with its message. Synthetic numbers only. Run: build.ps1 -Test.
#include <cstdio>
#include <map>
#include <string>
#include <vector>

#include "d1l/diag.h"
#include "d1l/preflight.h"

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
constexpr unsigned long long MB = 1024ull * 1024ull;
constexpr unsigned long long GB = 1024ull * MB;
}  // namespace

int main() {
    using namespace d1l;

    // --- what the start needs: 7936 + 512 MB, the config's extras, the margin.
    EXPECT(kEmulatorBackingMb == 8448);
    EXPECT(commitNeededMb(0) == 8448 + kCommitMarginMb);
    EXPECT(commitNeededMb(1024) == 8448 + 1024 + kCommitMarginMb);
    EXPECT(extraMemoryMb("{\"General\":{\"extra_dmem_in_mbytes\":2048,\"extra_fmem_in_mbytes\":256}}") == 2304);
    EXPECT(extraMemoryMb("{\"General\":{\"extra_dmem_in_mbytes\":-5,\"extra_fmem_in_mbytes\":100}}") == 100);
    EXPECT(extraMemoryMb("{\"General\":{\"extra_dmem_in_mbytes\":\"big\"}}") == 0);
    EXPECT(extraMemoryMb("{\"General\":{}}") == 0 && extraMemoryMb("{}") == 0 && extraMemoryMb("") == 0 && extraMemoryMb("not json") == 0);
    EXPECT(extraMemoryMb("{\"General\":{\"extra_dmem_in_mbytes\":999999999999}}") <= (1ull << 20));

    // --- the page-file list.
    {
        const auto f = parsePagingFiles({"C:\\pagefile.sys 1024 4096", "?:\\pagefile.sys", "d:\\pagefile.sys 0 0", "\\\\?\\Volume{x}\\pagefile.sys 100 200", ""});
        EXPECT(f.size() == 4);
        EXPECT(f[0].drive == 'C' && !f[0].systemManaged && f[0].initialMb == 1024 && f[0].maxMb == 4096 && f[0].onLetterDrive);
        EXPECT(f[1].drive == 0 && f[1].systemManaged && f[1].onLetterDrive);
        EXPECT(f[2].drive == 'D' && f[2].systemManaged);
        EXPECT(!f[3].onLetterDrive);
        EXPECT(parsePagingFiles({}).empty());
    }

    // --- how far they can grow.
    {
        std::map<char, unsigned long long> freeSpace = {{'C', 50 * GB}, {'D', 3 * GB}};
        const auto freeOf = [&](char d, unsigned long long& out) {
            const auto it = freeSpace.find(d);
            if (it == freeSpace.end()) return false;
            out = it->second;
            return true;
        };
        // system managed on the system drive: up to the drive's free space
        Growth g = pageFileGrowth(true, parsePagingFiles({"?:\\pagefile.sys"}), 'c', freeOf);
        EXPECT(g.known && g.bytes == 50 * GB && g.drive == 'C');
        // a range: up to its maximum, never beyond the free space
        g = pageFileGrowth(true, parsePagingFiles({"C:\\pagefile.sys 1024 4096"}), 'C', freeOf);
        EXPECT(g.known && g.bytes == 3072 * MB);
        g = pageFileGrowth(true, parsePagingFiles({"D:\\pagefile.sys 1024 40960"}), 'C', freeOf);
        EXPECT(g.known && g.bytes == 3 * GB && g.drive == 0);  // capped by its maximum: no drive to free
        // a fixed size cannot grow, and names no drive (freeing disk space would not help)
        g = pageFileGrowth(true, parsePagingFiles({"C:\\pagefile.sys 4096 4096"}), 'C', freeOf);
        EXPECT(g.known && g.bytes == 0 && g.drive == 0);
        // a system-managed file next to a sized one names its own drive
        g = pageFileGrowth(true, parsePagingFiles({"C:\\pagefile.sys 4096 4096", "D:\\pagefile.sys"}), 'C', freeOf);
        EXPECT(g.known && g.drive == 'D');
        // two files on one drive: the drive's space is counted once
        g = pageFileGrowth(true, parsePagingFiles({"?:\\pagefile.sys", "C:\\pagefile.sys 0 0"}), 'C', freeOf);
        EXPECT(g.known && g.bytes == 50 * GB);
        // no page file at all: known, nothing to grow
        g = pageFileGrowth(true, {}, 'C', freeOf);
        EXPECT(g.known && g.bytes == 0 && g.drive == 0);
        // not known: list unreadable, an entry that cannot be followed, a drive that cannot be read
        EXPECT(!pageFileGrowth(false, parsePagingFiles({"?:\\pagefile.sys"}), 'C', freeOf).known);
        EXPECT(!pageFileGrowth(true, parsePagingFiles({"\\\\?\\Volume{x}\\pagefile.sys 1 2"}), 'C', freeOf).known);
        EXPECT(!pageFileGrowth(true, parsePagingFiles({"Z:\\pagefile.sys 0 0"}), 'C', freeOf).known);
    }

    // --- the decision.
    {
        const unsigned long long need = commitNeededMb(0);  // 8960 MB
        // enough free commit now
        Preflight p = commitPreflight(need, 12 * GB, 0, true, "C:");
        EXPECT(p.verdict == Verdict::Ok && !p.log.empty());
        p = commitPreflight(need, need * MB, 0, false);  // exactly enough, growth unknown: still ok
        EXPECT(p.verdict == Verdict::Ok);
        // short now, but the page file can grow enough
        p = commitPreflight(need, 5 * GB, 20 * GB, true, "C:");
        EXPECT(p.verdict == Verdict::Ok && has(p.log, "grow"));
        // known not to fit: refuse, with the amount to free and the drive, in plain words
        p = commitPreflight(need, 5 * GB, 1 * GB, true, "C:");
        EXPECT(p.verdict == Verdict::Refuse);
        EXPECT(has(p.message, "needs about " + formatBytes(need * MB)) && has(p.message, "only give it " + formatBytes(6 * GB)));
        EXPECT(has(p.message, "Free about " + formatBytes(2816 * MB) + " on C:") && has(p.message, "press Play again"));  // 2.75 GB short, rounded up to 256 MB
        EXPECT(!has(p.message, "commit") && !has(p.message, "0xC0000005"));
        EXPECT(has(p.log, "refused"));
        // known, no page file and no drive: the message points at the Windows setting
        p = commitPreflight(need, 2 * GB, 0, true);
        EXPECT(p.verdict == Verdict::Refuse && has(p.message, "page file") && has(p.message, "press Play again"));
        // a sized page file that can grow a little but not enough: no "free disk space" advice
        p = commitPreflight(need, 5 * GB, 1 * GB, true);
        EXPECT(p.verdict == Verdict::Refuse && has(p.message, "maximum") && !has(p.message, "Free about"));
        // growth not known and too little free commit: a warning, never a refusal
        p = commitPreflight(need, 2 * GB, 0, false);
        EXPECT(p.verdict == Verdict::Warn && !p.message.empty() && has(p.log, "not known"));
        p = commitPreflight(need, 0, 0, false, "C:");
        EXPECT(p.verdict == Verdict::Warn);
    }

    if (failures) {
        std::fprintf(stderr, "%d failure(s)\n", failures);
        return 1;
    }
    std::puts("preflight_tests: all passed");
    return 0;
}

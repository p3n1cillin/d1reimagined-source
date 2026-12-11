// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Project Tiger launcher - the memory check before the emulator starts. shadPS4 on Windows backs the guest's memory with one file mapping
// that Windows must be able to commit at once (src/core/address_space.cpp: CreateFileMapping2 with SEC_COMMIT, BackingSize =
// ORBIS_KERNEL_TOTAL_MEM_DEV_PRO + ORBIS_KERNEL_FLEXIBLE_MEMORY_SIZE, plus the config's extra_dmem_in_mbytes and extra_fmem_in_mbytes).
// When Windows cannot, the emulator dies at boot with no window. This is the decision (pure, unit tested) and the readers of its inputs
// from text; the Windows reads (free commit, page-file drive space) live in diag_win.cpp.
#pragma once

#include <functional>
#include <string>
#include <vector>

namespace d1l {

// The emulator's fixed backing size in MB: 7936 (ORBIS_KERNEL_TOTAL_MEM_DEV_PRO) + 512 (ORBIS_KERNEL_FLEXIBLE_MEMORY_SIZE).
constexpr unsigned long long kEmulatorBackingMb = 7936 + 512;
// Room kept for the emulator's other allocations (the process, graphics, the servers) on top of the backing size. A
// judgement, not a measurement: the check refuses only when even the backing plus this cannot fit.
constexpr unsigned long long kCommitMarginMb = 512;

// extra_dmem_in_mbytes + extra_fmem_in_mbytes from the General group of the emulator's config.json text. 0 for text that does not parse,
// a missing group or key, or a value that is not a whole number of at least 0 (the emulator then adds nothing or its own default, 0).
unsigned long long extraMemoryMb(const std::string& configJson);

// The memory the start needs, in MB: the backing size, the config's extras, the margin.
unsigned long long commitNeededMb(unsigned long long extraMb);

// One entry of the registry's PagingFiles list ("C:\pagefile.sys 1024 4096", "?:\pagefile.sys", "c:\pagefile.sys 0 0").
struct PagingFile {
    char drive = 0;            // upper-case drive letter; 0 = "?:" (Windows picks the system drive)
    bool systemManaged = false;  // "?:\..." or sizes 0 0: Windows grows the file as needed
    unsigned long long initialMb = 0, maxMb = 0;
    bool onLetterDrive = true;  // false: the path is not on a letter drive, its free space cannot be read here
};
// Parses the list. An entry that cannot be read is kept with onLetterDrive = false.
std::vector<PagingFile> parsePagingFiles(const std::vector<std::string>& lines);

struct Growth {
    bool known = false;
    unsigned long long bytes = 0;  // how much more commit the page files can add (0 when known and none)
    char drive = 0;                // the drive holding the page file that can grow most (0 = none)
};
// How much the page files can still grow. `freeBytes(drive, out)` reads the free space of a drive (false when it cannot be read);
// `systemDrive` is what "?:" means. Space on one drive is counted once. A system-managed file may grow up to the free space; one with a
// range up to its maximum. Not known when the list could not be read or an entry cannot be followed.
Growth pageFileGrowth(bool listRead, const std::vector<PagingFile>& files, char systemDrive,
                      const std::function<bool(char, unsigned long long&)>& freeBytes);

enum class Verdict { Ok, Warn, Refuse };
struct Preflight {
    Verdict verdict = Verdict::Ok;
    std::string message;  // the plain text for the player (Refuse; Warn gets a short note for the log)
    std::string log;      // the technical line for the event log (always filled)
};
// Decides. Refuse only when it is known not to fit: availBytes + growableBytes < needMb. When the growth is not known and the free commit
// alone is too small, Warn (the emulator may still start). `drive` names the page-file drive for the message ("C:"), may be empty.
Preflight commitPreflight(unsigned long long needMb, unsigned long long availCommitBytes, unsigned long long growableBytes, bool growthKnown,
                          const std::string& drive = std::string());

}  // namespace d1l

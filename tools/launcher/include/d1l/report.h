// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// D1 Reimagined launcher - the bug report: what may go in it, the redaction of user paths, the report text and the zip.
// Portable (std only, no Windows calls), unit tested. The Windows side (which files, the Desktop) is src/bug_report.cpp.
#pragma once

#include <cstdint>
#include <string>
#include <string_view>
#include <vector>

#include "d1l/setup.h"

namespace d1l {

// A name for the report folder's contents: a log of the last run or of the launcher.
struct ReportFile {
    std::string name;   // the path inside the zip, '/' separated ("run/boot/d1-responder.err")
    std::string bytes;  // already redacted
};

// `text` with the user's home folder and any other drive:\Users\<name> folder replaced by %USERPROFILE%. Blanks, slash styles
// (/ \ and doubled \\ as in JSON) and case do not matter. A drive letter stays. `userProfile` may be empty.
std::string redactUserPaths(std::string_view text, std::string_view userProfile);

// Whether a file of the last run folder (a path relative to it, '/' or '\') may be put in a report. Only log files
// (.log, .err) are, and never one whose name or folder says it is a frame, a screenshot, game data, a configuration or a
// secret: the manifest, the ELF, eboot, config.json, paths.json, keys and tokens. The exclusion list wins over the .log/.err rule.
bool reportFileAllowed(std::string_view relativePath);

// The last `maxBytes` of `bytes`, starting at a line start when it had to cut (a note says so on the first line).
std::string tailBytes(std::string_view bytes, std::size_t maxBytes);

// Orders files for the zip: .err logs first, then the others, each by name.
void orderReportFiles(std::vector<ReportFile>& files);

// A name made safe for a zip entry: '\' to '/', no drive colon, no leading '/', no '.' or '..' parts.
std::string zipEntryName(std::string_view name);

// The first file of the zip, report.txt: the launcher label, RELEASE.txt (with its commit), the check results, the logs
// that follow and what is never included. User paths are redacted.
std::string buildReportText(std::string_view releaseLabel, std::string_view releaseTxt, const std::vector<CheckResult>& checks,
                            const std::vector<std::string>& logNames, std::string_view userProfile);

// A zip (stored, no compression; UTF-8 names) of the files, in order. Entries are limited to 4 GB by the format; the caller keeps
// reports small.
std::string makeZip(const std::vector<ReportFile>& files);
std::uint32_t crc32(std::string_view bytes);

}  // namespace d1l

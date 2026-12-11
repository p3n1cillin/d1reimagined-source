// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Project Tiger launcher - the bug report: what may go in it, the redaction of user paths, the report text and the zip.
// Portable (std only, no Windows calls), unit tested. The Windows side (which files, the Desktop) is src/bug_report.cpp.
#pragma once

#include <cstdint>
#include <filesystem>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

#include "d1l/setup.h"

namespace d1l {

// A name for the report folder's contents: a log of the last run or of the launcher.
struct ReportFile {
    std::string name;   // the path inside the zip, '/' separated ("run/boot/d1-responder.err")
    std::string bytes;  // already redacted
};

// What a report hides. `paths` are folders (any slash style, case does not matter) and their replacement ("%APPDATA%"); the
// longest folder wins where they overlap. `names` are bare words (the user name, the computer name) replaced wherever they stand as
// a whole token, case-insensitively, when they have at least 3 characters. The caller adds a name in every encoding the logs may
// hold it in (UTF-8 and the ANSI code page); the bytes are matched as they are.
struct Redaction {
    std::vector<std::pair<std::string, std::string>> paths;
    std::vector<std::pair<std::string, std::string>> names;
    // Values that must never appear: the tester key and the server address as this process knows them. Each is replaced wherever it
    // stands (no word boundary; letters without case; a slash also matches a JSON-escaped "\/") by "(hidden)". On top of that every
    // text in the shape of a tester key (d1t_ and 32 more letters or digits) and every wss:// address, known or not, is hidden too.
    std::vector<std::string> secrets;
    static Redaction forProfile(std::string_view userProfile);  // just the home folder -> %USERPROFILE%
};

// `text` with the Redaction applied, and any other <drive>:\Users\<name> folder (another user, an 8.3 name, a non-ASCII name: it
// is taken up to the next path separator or quote) replaced by %USERPROFILE%. Doubled backslashes as in JSON match too, and so do separators written %5C or %2F, a colon written %3A and a blank written %20 (any case). A drive
// letter stays.
std::string redactUserPaths(std::string_view text, const Redaction& what);
std::string redactUserPaths(std::string_view text, std::string_view userProfile);

// Only the secrets step of the redaction: the given values, then anything shaped like a tester key or a wss:// address.
std::string hideSecretsIn(std::string_view text, const std::vector<std::string>& secrets);

// True when `child` is below `parent` (not equal), after making both absolute and removing . and .. , ignoring case.
bool pathInside(const std::filesystem::path& child, const std::filesystem::path& parent);

// A name too generic to hide as a word (localhost, root, tmp, home, user, wine, public, default, admin ...), case-insensitive. The host name
// and the Unix home folder name are never registered when they are one of these.
bool isGenericName(std::string_view name);

// Whether a file of the last run folder (a path relative to it, '/' or '\') may be put in a report. Only log files
// (.log, .err, .console) and a fixed list of the small files a run leaves (plan.txt, receipt.json, listeners.txt, servers-stopped.txt,
// boot-refused.txt, emulator.env, server.env, server-environment.txt, relay-session.txt, crash_info.txt, settings-<name>.env) are, and
// never one whose name or folder says it is a frame, a screenshot, game data, a configuration or a secret: the manifest, the ELF,
// eboot, config.json, paths.json, keys and tokens. The exclusion list wins over the allow-list. (Their texts still go through the
// redaction: the tester key and the server address are hidden wherever they stand.)
bool reportFileAllowed(std::string_view relativePath);

// The emulator's live log, for a run whose own folder has no emulator.log yet (the boot copies it there only when it ends). Its
// place in the emulator's folder is fixed: <emulator folder>\user\log\shad_log.txt, never a path read from anywhere else. In the
// report it is named kLiveEmulatorLogName.
constexpr const char* kLiveEmulatorLogRel = "user\\log\\shad_log.txt";
constexpr const char* kLiveEmulatorLogName = "emulator/shad_log.txt";
// Windows unhandled fault summary written directly by the emulator beside shad_log.txt.
constexpr const char* kEmulatorCrashRel = "user\\log\\d1_crash.txt";
constexpr const char* kEmulatorCrashName = "emulator/d1_crash.txt";
// At the start of a session the previous run's d1_crash.txt is renamed to d1_crash.previous.txt (an older one is overwritten), so a
// clean run's report never carries an old crash site. The report never includes the .previous file (reportFileAllowed refuses it).
// `emulatorDir` is the emulator's folder; true when there was a file and it was moved, false when there was none or it could not be.
bool rotateEmulatorCrash(const std::filesystem::path& emulatorDir);
// True when the live log should be added: none of the report's entries (names as in the zip) is a run's emulator.log.
bool needsLiveEmulatorLog(const std::vector<std::string>& entryNames);

// The last `maxBytes` of `bytes`, starting at a line start when it had to cut (a note says so on the first line). The first line of
// a cut is partial unless the cut fell right after a line end, so it is dropped: up to the first line end; with none in the kept part,
// up to the first blank; with none within 4096 bytes, the first 4096 bytes. (A key or path cut in two is never left half visible.)
std::string tailBytes(std::string_view bytes, std::size_t maxBytes);
// `text` without its first (partial) line, by the same rule; for a reader that began in the middle of a file.
std::string dropFirstPartialLine(std::string_view text);

// How a file's bytes are to be read as text. Auto: decided from the bytes handed over (a byte order mark, then the zero-byte pattern of
// UTF-16 text). A reader that cuts a file's tail decides once from the file's head (sniffEncoding) and passes that on, so the head and
// the tail are never read two ways.
enum class TextEncoding { Auto, Utf8, Utf16LE, Utf16BE };
// The encoding of a file by its first bytes (a few KB): UTF-16 by a byte order mark or by the zero bytes of UTF-16 text; else Utf8.
TextEncoding sniffEncoding(std::string_view head);

// A log's bytes as UTF-8 text, before any redaction: UTF-16 (little or big endian, with a byte order mark or, without one, with the
// zero bytes of UTF-16 text) is converted, or by the `encoding` given; a UTF-8 byte order mark is dropped; anything else is as it is.
std::string toUtf8Text(std::string_view bytes, TextEncoding encoding = TextEncoding::Auto);
// True when the start of a file (a few KB) is UTF-16 by the rule of toUtf8Text; a reader that cuts a file's tail uses it to cut on an
// even offset.
bool looksUtf16(std::string_view head);

// Server addresses in every log, the emulator's own included: every ws, wss, http or https URL whose host is not d1reimagined.com,
// github.com or this PC, and every non-loopback address:port, becomes (hidden); so does any bare host or host:port that stood in such
// a URL anywhere in `files` (whole names only).
bool serverAddressesApplyTo(std::string_view name);
void hideServerAddresses(std::vector<ReportFile>& files);

// The names of the files (the paths inside the zip) go through the same redaction as their contents.
void redactFileNames(std::vector<ReportFile>& files, const Redaction& what);

// Orders files for the zip: .err logs first, then the others, each by name.
void orderReportFiles(std::vector<ReportFile>& files);

// A name made safe for a zip entry: '\' to '/', no drive colon, no leading '/', no '.' or '..' parts.
std::string zipEntryName(std::string_view name);

// The first file of the zip, report.txt: the launcher label, RELEASE.txt (with its commit), the check results, the logs
// that follow and what is never included. User paths are redacted.
// `notes` are lines that explain what was left out (a run folder outside the data folder, say). `summary` (d1l::buildSummaryText) goes
// right after the title.
std::string buildReportText(std::string_view releaseLabel, std::string_view releaseTxt, const std::vector<CheckResult>& checks,
                            const std::vector<std::string>& logNames, const Redaction& what, const std::vector<std::string>& notes = {},
                            std::string_view summary = {});

// A zip (each member deflated when that is smaller, else stored; UTF-8 names) of the files, in order. Entries are limited to 4 GB by the format; the caller keeps
// reports small.
std::string makeZip(const std::vector<ReportFile>& files);
std::uint32_t crc32(std::string_view bytes);
// The size of one member's data in the zip makeZip writes (deflated, or stored when deflate does not make it smaller). Remembered by crc and length,
// so the trimming loops, which ask for the same unchanged files again and again, compress each file once.
std::size_t zipMemberSize(std::string_view bytes);

}  // namespace d1l

// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// D1 Reimagined launcher - the detail of a bug report: the launcher's own timeline, the PC's facts (system.txt), Windows' crash records
// of our programs (windows-events.txt), the summary at the top of report.txt and the order in which a too-large report is shortened.
// Portable (std only, no Windows calls), unit tested by tests/diag_tests.cpp. The Windows side that reads the facts is src/diag_win.cpp.
#pragma once

#include <cstddef>
#include <cstdint>
#include <filesystem>
#include <functional>
#include <map>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

#include "d1l/report.h"
#include "d1l/upload.h"

namespace d1l {

// --- the launcher's timeline (destiny-launcher-events.log) ---------------------------------------------------------------------------

constexpr unsigned long long kEventLogMax = 1024ull * 1024ull;  // rotated to destiny-launcher-events.prev.log when it would pass this
// "2026-12-07T12:34:56.789Z" (UTC, milliseconds).
std::string isoUtcMs(int year, int month, int day, int hour, int minute, int second, int millis);
// One line of the timeline: "<iso> <text>\n". Control characters in the text become blanks, so one event is always one line.
std::string eventLine(std::string_view isoMs, std::string_view text);
// True when appending `incoming` bytes to a log of `currentSize` bytes would pass kEventLogMax (and the log is not empty).
bool eventLogNeedsRotation(unsigned long long currentSize, std::size_t incoming);
// "0xC0000005" (8 hex digits, upper case).
std::string hexCode(unsigned long code);
// What a well-known Windows exit code means ("" for any other).
const char* exitMeaning(unsigned long code);
// "code=3221225477 hex=0xC0000005 (access violation)"; no brackets for a code without a known meaning.
std::string exitCodeText(unsigned long code);
// The text of "The game closed unexpectedly": the game's window had opened and the emulator ended on its own with a non-zero exit code,
// with no session end from the servers and no specific fatal line. "" (show nothing) when the code is unreadable or 0. `secondsAlive`
// < 0: unknown (the time is left out); from 120 s on the time is in minutes. `genericFatalSentence` is the sentence of a generic fatal
// line of the emulator's log (fatalExplanation without specificOnly), "" when none; it is added before the last paragraph.
std::string unexpectedCloseText(bool haveCode, unsigned long code, double secondsAlive, std::string_view genericFatalSentence);
// "process started: shadPS4.exe pid=12 parent=7"
std::string processStartText(std::string_view name, unsigned long pid, unsigned long parentPid);
// "process ended: shadPS4.exe pid=12 started=<iso> code=... hex=...". `haveCode` false: the exit code could not be read.
// `stoppedByLauncher`: the launcher was ending the session and the code is the 1 it ends processes with; a note says so.
std::string processEndText(std::string_view name, unsigned long pid, std::string_view startedIso, bool haveCode, unsigned long code, bool stoppedByLauncher);
// The command line of the launcher for the timeline: the options it knows, a value only for --size, --scale and --updated-from; every
// other word is replaced by "(other)", a folder or file value by "<path>". Never a secret: nothing unknown is copied.
std::string safeLaunchArgs(const std::vector<std::string>& args);

// --- PC facts (system.txt) -----------------------------------------------------------------------------------------------------------

// One fact that may not be readable: the text, or the reason it could not be read.
struct Val {
    bool ok = false;
    std::string text;  // the value (ok) or the reason (not ok)
    static Val of(std::string t) { return {true, std::move(t)}; }
    static Val fail(std::string why) { return {false, std::move(why)}; }
};
// The value, or "not readable: <why>".
std::string showVal(const Val& v);
// "15.9 GB", "512.0 MB", "3.0 KB" (binary units, one decimal; below 1 KB "700 B").
std::string formatBytes(unsigned long long bytes);

// The CPUID words that tell what the processor can do (leaf 1 ECX, leaf 7 sub-leaf 0 EBX; `leaf7` false when leaf 7 does not exist).
struct CpuidBits {
    std::uint32_t leaf1Ecx = 0, leaf7Ebx = 0;
    bool leaf7 = false;
};
// "AVX yes, AVX2 yes, BMI1 yes, BMI2 yes, F16C yes, FMA yes, SSE4.2 yes".
std::string cpuFeatureText(const CpuidBits& b);

// True when file attributes say the file is online-only: its data is fetched when something opens it (OneDrive "files on demand").
bool isRecallAttribute(unsigned long attributes);
// The decision before any file is opened for a report (read, or asked for its version): false when the attributes are not known
// (0xFFFFFFFF) or say online-only. Such a file is never opened: opening it would make Windows download it.
bool mayOpenForReport(unsigned long attributes);
// The line a report carries for a file that was not opened because it is online-only.
std::string onlineOnlyNote(std::string_view name);
// True when the path has a byte above 127.
bool hasNonAscii(std::string_view path);
// True when `path` is inside one of the OneDrive folders (`roots`), or one of its folders is named OneDrive (also "OneDrive - <name>").
bool pathInOneDrive(std::string_view path, const std::vector<std::string>& roots);

// The warning shown before a start when `count` files of the game folder are online-only (stored in OneDrive, fetched when opened).
// "" for 0 or less. Plain words, no jargon; the one wording for the start path and the report.
std::string onlineGameWarningText(int count);

struct GpuFacts {
    std::string name, vendorId, deviceId;  // ids as "10DE"-style hex
    Val dedicatedMemory;                   // text, e.g. "8.0 GB"
    std::string driverVersion, driverDate;
    bool main = false;
};
struct DllFacts {
    std::string name;
    Val version;  // not ok: missing or unreadable
};
// A folder the game uses (the release, the data, the game dump).
struct FolderFacts {
    std::string label, path;
    Val driveType, fileSystem, freeSpace;
    int pathLength = 0;
    bool nonAscii = false, inOneDrive = false;
    std::vector<std::string> onlineOnly;  // names of the online-only files checked (a scan keeps only the first kOnlineNamesKept)
    int onlineOnlyTotal = 0;              // how many were online-only in all (0: use onlineOnly.size())
    std::string checked;                  // what was checked for that, "shadPS4.exe and 5 server programs" ("" none)
    std::string notChecked;               // why the check could not be made ("" when it was); then `checked` is not shown
};

// --- the game dump's package files, looked at for online-only (OneDrive) placeholders -----------------------------------------------

constexpr std::size_t kOnlineNamesKept = 30;  // names listed in system.txt; the count is always the full one
constexpr int kPackageScanBudget = 20000;     // directory entries looked at in all (a 56578 dump has about 2100 package files)
// The attributes of a file (0xFFFFFFFF: not readable). Windows: GetFileAttributesW; a test passes its own. Never opens the file.
using AttributesFn = std::function<unsigned long(const std::filesystem::path&)>;
// The "packages" folders of the game dump that the emulator reads, base first: the layouts pickDumpFolder (setup.h, the C++ twin of
// Resolve-D1Dump in tools/ps4_setup/D1Sfo.ps1) accepts give the base's packages and the update's packages (a split dump, an update
// folder, a parent holding both). A folder that is not recognised as a dump is tried as it is (<game>/packages). Only those that
// exist; empty when there is none.
std::vector<std::filesystem::path> gamePackageDirs(const std::filesystem::path& game);
struct PackageScan {
    int checked = 0;                    // files looked at
    int onlineTotal = 0;                // of those, online-only
    std::vector<std::string> names;     // the first kOnlineNamesKept online-only ones
    bool budgetHit = false;             // the scan stopped at the budget: the numbers are lower bounds
};
// Looks at every file under `dirs` (subfolders to depth 2, links not followed), at most `budget` entries in all.
PackageScan scanPackageDirs(const std::vector<std::filesystem::path>& dirs, int budget, const AttributesFn& attributes);
// How the scan reads in system.txt's "among ..." text: "2100 package files in 2 packages folders (stopped after the first 20000 entries)".
std::string packageScanText(const PackageScan& scan, std::size_t folderCount);

struct SystemFacts {
    Val windows, elevated;
    Val cpuName, cpuCount, cpuFeatures;
    Val ramTotal, ramFree, commitLimit;
    std::vector<GpuFacts> gpus;
    Val gpuList;  // why the list is empty
    Val vulkanLoader;
    std::vector<DllFacts> runtimes;
    std::vector<std::string> monitors;  // "1920x1080 at 60 Hz, HDR off"
    Val monitorList;
    std::vector<FolderFacts> folders;
    std::vector<std::string> settings;  // known launcher.env lines
    Val mode, session, sessionStarted;
};
// The launcher.env lines worth reporting: known D1_* knobs only (never the key, an address or an unknown knob), "NAME=value", in order.
std::vector<std::string> knownKnobLines(const std::map<std::string, std::string>& knobs);
// system.txt.
std::string formatSystemText(const SystemFacts& f);

// --- Windows' crash records of our programs (windows-events.txt) ----------------------------------------------------------------------

struct WinEvent {
    std::string channel;   // "Application" or "System"
    std::string timeUtc;   // "2026-12-07T12:00:00Z"
    int id = 0;
    std::string provider;
    std::string program, module, exception, offset;  // Application Error (1000) only
    std::string data;      // every data value, joined by " | "
};
// Parses the XML Windows gives for one event (EvtRender, EvtRenderEventXml). False when it has no event id.
bool parseEventXml(std::string_view xml, const std::string& channel, WinEvent& out);
// The query's XPath for a log, newest 14 days ("Application": 1000, 1001, 1002, 1026 of their providers; "System": 4101 and the
// graphics drivers' own providers).
std::string eventsXPath(const std::string& channel, int days);
// Whether an event of this log, id and provider is one the report wants at all.
bool wantedEvent(const std::string& channel, int id, std::string_view provider);
// True when the text names one of our programs (shadPS4.exe, Destiny.exe, d1-*.exe, shadnet-server.exe, and pwsh.exe only when its
// path is inside one of `releaseRoots`), as a whole file name.
bool isOurProgramText(std::string_view text, const std::vector<std::string>& releaseRoots);
// Of `events` (any order): the display-driver events of the System log, and the Application events that name our programs; at most
// `maxApplication` and `maxSystem` newest of each, newest first.
std::vector<WinEvent> selectOurEvents(std::vector<WinEvent> events, const std::vector<std::string>& releaseRoots, std::size_t maxApplication, std::size_t maxSystem);
// windows-events.txt: `note` first (why a log could not be read, or ""), then the events.
std::string formatWindowsEvents(const std::vector<WinEvent>& events, std::string_view note);

// --- the summary at the top of report.txt ---------------------------------------------------------------------------------------------

// What emulator-exit.log (written by the run's script beside relay.log) says.
struct EmulatorExit {
    bool started = false, exited = false;
    std::string startedAt, exitedAt, window, meaning;  // window: "yes", "no" or ""
    unsigned long pid = 0;
    double afterSeconds = -1;
    bool haveCode = false;
    unsigned long code = 0;
};
// Lines `started <UTC ISO time> pid=<n>` and `exited <UTC ISO time> pid=<n> after=<seconds>s code=<decimal> hex=0x<8 hex digits>
// window=<yes|no> meaning=<short text or ->`. Anything else is ignored.
EmulatorExit parseEmulatorExitLog(std::string_view text);

// What the launcher itself knows of the last session (set by Destiny.exe while it runs).
struct SessionFacts {
    std::string mode;          // "our servers" or "This PC"; "" before any start
    std::string session;       // "orbit", "mission1", "tower", with " activity <n>" for a mission, strike or raid; ""
    std::string startedUtc;    // ISO time; ""
    unsigned long long startedFileTime = 0;  // Play time for matching files to this attempt
    std::string lastOutcome;   // a short sentence; ""
    bool emulatorExitKnown = false;
    unsigned long emulatorExitCode = 0;
    double secondsUntilEnd = -1;  // from the emulator's start to its end; -1 unknown
    int windowSeen = 0;           // 0 unknown, 1 yes, 2 no
};
// The summary block of report.txt (ends with a blank line). `exitLog` (may be empty) wins over `facts` for what it knows.
std::string buildSummaryText(std::string_view releaseLabel, const SessionFacts& facts, const EmulatorExit& exitLog);

// Known fatal lines of the emulator's log. The table (text to look for, plain explanation) is in diag.cpp, the specific entries first and
// the generic one last. Returns "" when none is in `emulatorLog`; else one block per match, in table order: the explanation, then the
// matching log line quoted (the first match of that entry), redacted with `hide` first and cut to 400 characters after, so a key or a
// path is never cut in two before it is hidden. Ends with a blank line.
std::string fatalLinesText(std::string_view emulatorLog, const Redaction& hide = {});
// The same table for the player's dialogs: the plain explanation of the first entry (specific ones first) found in `emulatorLog`, "" when
// none. Only the table's own words, never text from the log. `specificOnly` skips the generic entry.
std::string fatalExplanation(std::string_view emulatorLog, bool specificOnly = false);

// --- which run folders are the previous ones, and the mission1 sibling --------------------------------------------------------------

struct DirInfo {
    std::string name;
    unsigned long long created = 0;  // any monotonic time
};
// The `count` newest run folders created before `current` among `dirs` (the folders beside it), newest first. Not counted: `current`,
// and a folder that is only the sibling of another ("<name>" beside "<time>-<name>", see siblingNames).
std::vector<std::string> pickPreviousRuns(const std::vector<DirInfo>& dirs, const std::string& current, std::size_t count);
// The names a run folder "<time>-<name>" may have as its sibling folder and "<name>.console" file: every part after a '-', longest first
// ("a-b-c" gives "b-c" and "c").
std::vector<std::string> siblingNames(std::string_view runFolderName);
// Where the session's own logs may be for the run folder `runPath`: for each sibling name (siblingNames, longest first) the folder
// "<name>" (launcher.log) and the file "<name>.console", first beside the run folder, then one folder above it. A hosted start's run folder
// is "<staging>/contained-boot/<time>-<name>" while the session script writes "<staging>/<name>" and "<staging>/<name>.console", so the
// level above is where they are; the same level is how an older layout had them. In the order to try; the first that exists wins.
struct SessionLogPath {
    std::string name;             // the sibling name, used in the report's file names
    std::filesystem::path dir;    // "<name>": holds launcher.log
    std::filesystem::path console;  // "<name>.console"
};
std::vector<SessionLogPath> sessionLogPaths(const std::filesystem::path& runPath);

// --- shortening a report that is too large -------------------------------------------------------------------------------------------

struct StagedTrim {
    std::vector<ReportFile> files;
    std::vector<std::string> dropped;    // dropped whole, in order
    std::vector<std::string> shortened;  // cut but kept (a note in the file says where)
    bool fits = true;                    // false when report.txt alone is too large
};
// Makes the zip at most `maxZipBytes`, in this order: the play trace's middle (cutPlaytrace: its start and end stay); the previous runs' files (previous-2 first, then previous-1); the beginnings
// of the server logs (run/ files other than the emulator's); the middle of the emulator log (head and tail both kept, the gap marked
// in the text); then, as trimReportFiles does, the largest remaining file whole. report.txt says what was cut or left out.
StagedTrim trimReportFilesStaged(std::vector<ReportFile> files, std::size_t maxZipBytes);
// A text with its middle left out: the first `head` and the last `tail` bytes at line breaks, with a marker line between them.
std::string cutMiddle(std::string_view text, std::size_t head, std::size_t tail);

// The play trace (playtrace.txt, tools/playtrace) is the first thing cut when a report is too large: its first kTraceKeepHead and last
// kTraceKeepTail bytes stay, so the header and the end of the run (the "E <t> stop ..." line) survive.
constexpr std::size_t kTraceKeepHead = 2u * 1024u * 1024u;
constexpr std::size_t kTraceKeepTail = 8u * 1024u * 1024u;
// True for the entry of a play trace (any folder, name "playtrace.txt").
bool isPlaytraceName(std::string_view entryName);
// `trace` with its middle left out, at line breaks: the first `head` and the last `tail` bytes, and between them the line
// "E <t> note trimmed <n> bytes\n" (n = the bytes left out; t = the time of the last S or E line of the kept start, 0 if none, so the trace
// never goes back in time). Unchanged when it is no longer than head + tail.
std::string cutPlaytrace(std::string_view trace, std::size_t head = kTraceKeepHead, std::size_t tail = kTraceKeepTail);
// The same for a trace read in two pieces (its first bytes and its last bytes, `totalBytes` long in all): used when the file is too large to hold.
// `tailStartsLine`: the tail piece begins at a line start (else its partial first line is dropped).
std::string joinPlaytraceEnds(std::string_view head, std::string_view tail, std::size_t totalBytes, bool tailStartsLine);

}  // namespace d1l

// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - "Copy bug report": the zip of the check results and the last run's logs (core: d1l/report.h).
#pragma once

#include <string>
#include <vector>

#include "d1l/diag.h"
#include "d1l/report.h"
#include "d1l/setup.h"

namespace d1_report {

// Writes %DESKTOP%\ProjectTiger-report-<time>.zip holding report.txt (a summary, launcher version, RELEASE.txt, `checks`), system.txt
// (the PC's facts), windows-events.txt (Windows' records of our programs), the logs and small files of the last run and its sibling,
// the previous two runs' logs, and the launcher's own logs and timeline, .err files first, with user paths redacted and the tester
// key and server address hidden. Never game files, frames, the manifest, the ELF,
// config.json, paths.json or keys. Opens the Desktop folder with the file selected. Returns "" and sets `zipPath` on success,
// else what went wrong. `root` is the release folder, `launcherLog` the start log (it names the last run folder). Only a run folder
// inside one of `runRoots` (the data folder, the folder of paths.json) is read; any other is skipped, with a note in report.txt.
// `session` (null: the launcher's own facts, UI thread only) is a snapshot taken on the UI thread by a caller that gathers on a worker
// thread. These functions are safe to call from a worker thread when it is given.
std::wstring write(const std::wstring& root, const std::string& releaseLabel, const std::vector<d1l::CheckResult>& checks,
                   const std::wstring& launcherLog, const std::vector<std::wstring>& runRoots, std::wstring& zipPath, const d1l::SessionFacts* session = nullptr, bool showInExplorer = true);

// The files `write` puts in the zip (report.txt first, then the logs, all redacted), without writing anything: what "Send report"
// shows and sends. Same inputs as `write`. Returns "" and fills `files` on success, else what went wrong.
std::wstring collect(const std::wstring& root, const std::string& releaseLabel, const std::vector<d1l::CheckResult>& checks,
                     const std::wstring& launcherLog, const std::vector<std::wstring>& runRoots, std::vector<d1l::ReportFile>& files, const d1l::SessionFacts* session = nullptr);

// The same files as `write`, written to `file` (any path) without opening Explorer: for a check of what a report holds, with no
// session started. Returns "" on success, else what went wrong.
std::wstring writeTo(const std::wstring& root, const std::string& releaseLabel, const std::vector<d1l::CheckResult>& checks,
                     const std::wstring& launcherLog, const std::vector<std::wstring>& runRoots, const std::wstring& file, const d1l::SessionFacts* session = nullptr);

// What the launcher knows of the last session: its mode, session, start time, last outcome and what it saw of the emulator. Destiny.exe
// fills it as a session goes; the report's summary and system.txt read it. UI thread only.
d1l::SessionFacts& sessionFacts();

// Whether a report holds the session's play trace (playtrace.txt, from the run folder or, for a mission1 session, its sibling folder). The
// launcher sets it from the tester terms: true exactly while they are accepted. Off at start.
void setIncludePlayTrace(bool include);

// What the report hides on this PC: the user's folders (%USERPROFILE%, %LOCALAPPDATA%, %APPDATA%, %HOMESHARE%, OneDrive, and
// Desktop, Documents and Downloads when they are elsewhere), the user name and the computer name, each also in the ANSI code page.
d1l::Redaction thisPcRedaction();

// The last run folder named by the start log ("run folder: ..."), else by the previous start log (destiny-launcher.prev.log, beside
// it); "" when neither names one that exists. `fromPrevious` (when given) says which log it came from.
// With a Play time, only the current log and folders created during this attempt qualify.
std::wstring lastRunFolder(const std::wstring& launcherLog, bool* fromPrevious = nullptr, unsigned long long startedFileTime = 0);

// The relay session id of a hosted run: the first line of relay-session.txt in the run folder or in its boot\ folder; "" when none.
std::string relaySessionOf(const std::wstring& runFolder);

// Where the emulator lives (the folder with shadPS4.exe, as the launcher resolved it). The report adds the tail of the emulator's live
// log (<folder>\user\log\shad_log.txt) when the run has no emulator.log yet. Empty (the default): the log is left out, with a note.
void setEmulatorFolder(const std::wstring& folder);

// The network setup's logs (d1-lab-net.ps1 writes them to the staging folder when it resolves, else to the temp folder).
// `newestNetworkSetupLog` is the newest file of that name in either place ("" when none; `writeTime` is a FILETIME as 64 bits).
// `networkSetupLogText` is the end of d1-lab-net.log as UTF-8 (refuses an online-only file, drops a byte order mark; "" when none);
// `fresh` says whether it was written at or after `notBefore` (a FILETIME as 64 bits), i.e. by the setup that just ended.
std::wstring newestNetworkSetupLog(const wchar_t* name, unsigned long long* writeTime);
std::string networkSetupLogText(unsigned long long notBefore, bool& fresh);

// The emulator log of a run, for the failure dialogs' known-fatal-line check: the first 1 MB and the last 256 KB of the run folder's
// emulator.log (or boot\emulator.log); with none there, the emulator's live log if it was written within `maxLiveAgeSeconds` (the caller passes the session's age, so an earlier start's error is never read). "" when none.
// One read per call: the caller reads it once per failure, on the thread that already does the failure work.
std::string emulatorLogForFailure(const std::wstring& runFolder, const std::wstring& root, unsigned long long maxLiveAgeSeconds);
// True when this run's own copy of the emulator log (the run folder's emulator.log or boot\emulator.log, copied when the emulator ends) shows the first
// story reaching the Tower (d1l::TowerMatcher). Never reads the live log.
bool emulatorRunLogReachedTower(const std::wstring& runFolder);
// The live emulator log, <emulator folder>\user\log\shad_log.txt, for a session that is running: the bytes after `cursor.offset` (advanced by what was read; at
// most 8 MB a call). Used only when the file was written at or after `notBefore` (a FILETIME: the start of this session's emulator process), so an earlier
// session's log is never read. `restarted`: the file was shorter than the offset, or is not the file the cursor was on (the log began again): the offset was set to 0, start a new matcher.
// Where the next read starts, and which file that was (creation time and index): when the file changes, the read starts at 0 again.
struct LiveLogCursor {
    unsigned long long offset = 0;
    bool known = false;
    unsigned long long created = 0, index = 0;
};
struct LiveLogRead {
    bool usable = false;
    bool restarted = false;
    std::string bytes;
};
LiveLogRead readLiveEmulatorLog(const std::wstring& root, LiveLogCursor& cursor, unsigned long long notBefore);

// The previous start log's path for a start log's path: destiny-launcher.log -> destiny-launcher.prev.log.
std::wstring previousLogPath(const std::wstring& launcherLog);

// The folder that holds the launcher's own logs (%LOCALAPPDATA%\d1reimagined).
std::wstring launcherLogFolder();

// Opens a folder in Explorer.
void openFolder(const std::wstring& folder);

}  // namespace d1_report

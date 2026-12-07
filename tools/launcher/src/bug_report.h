// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - "Copy bug report": the zip of the check results and the last run's logs (core: d1l/report.h).
#pragma once

#include <string>
#include <vector>

#include "d1l/report.h"
#include "d1l/setup.h"

namespace d1_report {

// Writes %DESKTOP%\D1Reimagined-report-<time>.zip holding report.txt (launcher version, RELEASE.txt, `checks`) and the server and
// launcher logs of the last run, .err files first, with user paths redacted. Never game files, frames, the manifest, the ELF,
// config.json, paths.json or keys. Opens the Desktop folder with the file selected. Returns "" and sets `zipPath` on success,
// else what went wrong. `root` is the release folder, `launcherLog` the start log (it names the last run folder). Only a run folder
// inside one of `runRoots` (the data folder, the folder of paths.json) is read; any other is skipped, with a note in report.txt.
std::wstring write(const std::wstring& root, const std::string& releaseLabel, const std::vector<d1l::CheckResult>& checks,
                   const std::wstring& launcherLog, const std::vector<std::wstring>& runRoots, std::wstring& zipPath);

// The files `write` puts in the zip (report.txt first, then the logs, all redacted), without writing anything: what "Send report"
// shows and sends. Same inputs as `write`. Returns "" and fills `files` on success, else what went wrong.
std::wstring collect(const std::wstring& root, const std::string& releaseLabel, const std::vector<d1l::CheckResult>& checks,
                     const std::wstring& launcherLog, const std::vector<std::wstring>& runRoots, std::vector<d1l::ReportFile>& files);

// What the report hides on this PC: the user's folders (%USERPROFILE%, %LOCALAPPDATA%, %APPDATA%, %HOMESHARE%, OneDrive, and
// Desktop, Documents and Downloads when they are elsewhere), the user name and the computer name, each also in the ANSI code page.
d1l::Redaction thisPcRedaction();

// The last run folder named by the start log ("run folder: ..."), else by the previous start log (destiny-launcher.prev.log, beside
// it); "" when neither names one that exists. `fromPrevious` (when given) says which log it came from.
std::wstring lastRunFolder(const std::wstring& launcherLog, bool* fromPrevious = nullptr);

// The relay session id of a hosted run: the first line of relay-session.txt in the run folder or in its boot\ folder; "" when none.
std::string relaySessionOf(const std::wstring& runFolder);

// Where the emulator lives (the folder with shadPS4.exe, as the launcher resolved it). The report adds the tail of the emulator's live
// log (<folder>\user\log\shad_log.txt) when the run has no emulator.log yet. Empty (the default): the log is left out, with a note.
void setEmulatorFolder(const std::wstring& folder);

// The previous start log's path for a start log's path: destiny-launcher.log -> destiny-launcher.prev.log.
std::wstring previousLogPath(const std::wstring& launcherLog);

// The folder that holds the launcher's own logs (%LOCALAPPDATA%\d1reimagined).
std::wstring launcherLogFolder();

// Opens a folder in Explorer.
void openFolder(const std::wstring& folder);

}  // namespace d1_report

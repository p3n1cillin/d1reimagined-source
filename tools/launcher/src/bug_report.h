// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - "Copy bug report": the zip of the check results and the last run's logs (core: d1l/report.h).
#pragma once

#include <string>
#include <vector>

#include "d1l/setup.h"

namespace d1_report {

// Writes %DESKTOP%\D1Reimagined-report-<time>.zip holding report.txt (launcher version, RELEASE.txt, `checks`) and the server and
// launcher logs of the last run, .err files first, with user paths redacted. Never game files, frames, the manifest, the ELF,
// config.json, paths.json or keys. Opens the Desktop folder with the file selected. Returns "" and sets `zipPath` on success,
// else what went wrong. `root` is the release folder, `launcherLog` the start log (it names the last run folder).
std::wstring write(const std::wstring& root, const std::string& releaseLabel, const std::vector<d1l::CheckResult>& checks,
                   const std::wstring& launcherLog, std::wstring& zipPath);

// The last run folder named by the start log ("run folder: ..."), "" when none or it no longer exists.
std::wstring lastRunFolder(const std::wstring& launcherLog);

// The folder that holds the launcher's own logs (%LOCALAPPDATA%\d1reimagined).
std::wstring launcherLogFolder();

// Opens a folder in Explorer.
void openFolder(const std::wstring& folder);

}  // namespace d1_report

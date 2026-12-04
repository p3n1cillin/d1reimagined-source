// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// D1 Reimagined launcher - the first-run setup of the tester release: the dump-folder pick, the paths.json
// the lab scripts read, the setup script's check lines and the commands the wizard runs. Portable (std only,
// no Windows calls), unit tested.
#pragma once

#include <filesystem>
#include <string>
#include <string_view>
#include <vector>

#include "d1l/session.h"

namespace d1l {

// "Tester mode": the release's own emulator sits next to Destiny.exe (<exeDir>\bin\shadPS4\shadPS4.exe).
bool testerModeAt(const std::filesystem::path& exeDir);

// The release's own binaries, as the paths.json values (forward slashes).
struct ReleasePaths {
    std::string shadps4;    // <release>/bin/shadPS4
    std::string serverBin;  // <release>/bin/servers
};
ReleasePaths releasePaths(const std::filesystem::path& exeDir);

// The default data folder: <LOCALAPPDATA>/D1Reimagined ("" when LOCALAPPDATA is empty).
std::string defaultDataRoot(std::string_view localAppData);

// What the tester picked as the game dump. Accepts the CUSA00219 folder itself or a parent holding exactly one
// CUSA00219 child; either way eboot.bin and sce_sys/param.sfo must exist. `folder` (forward slashes) is the
// CUSA00219 folder when ok; otherwise `error` says what is wrong.
struct DumpPick {
    bool ok = false;
    std::string folder;
    std::string error;
};
// A relative path is refused. A CUSA00219 folder without eboot.bin that holds a single CUSA00219 child (D:\CUSA00219\CUSA00219) is descended.
DumpPick pickDumpFolder(const std::filesystem::path& chosen);
// The same for text typed or pasted into a box (UTF-8): blanks and surrounding double quotes ("Copy as path") are removed first.
DumpPick pickDumpFolderText(std::string_view text);
// Blanks and surrounding double quotes removed (repeatedly).
std::string cleanPathInput(std::string_view text);
std::filesystem::path pathFromUtf8(std::string_view utf8);
// True when the bytes are well-formed UTF-8 (script output that is not is decoded with the OEM code page by the caller).
bool isValidUtf8(std::string_view s);

// paths.json with root, game, shadps4 and server_bin set; every other key of `existing` (and the order of the
// keys) is kept. `existing` may be empty (no file yet). False with `error` when it is not a JSON object, so
// that a file the tester edited is never overwritten.
bool mergePathsJson(std::string_view existing, std::string_view root, std::string_view game, std::string_view shadps4,
                    std::string_view serverBin, std::string& out, std::string& error);

// One line of `d1-tester-setup.ps1 -Json`: {"check": id, "ok": bool, "detail": text, "fix": text}.
struct CheckResult {
    std::string id;
    bool ok = false;
    std::string detail, fix;
};
// False for a line that is not such an object (log noise, blank lines, a progress line).
bool parseCheckLine(std::string_view line, CheckResult& out);
// Every check line of the script's stdout, in order; other lines are skipped.
std::vector<CheckResult> parseCheckOutput(std::string_view text);
// Exit code 0, at least one check, and every check ok.
bool allChecksPassed(const std::vector<CheckResult>& checks, unsigned long exitCode);
// True when the check with this id is present and failed.
bool checkFailed(const std::vector<CheckResult>& checks, std::string_view id);

// Line ends for a multi-line Win32 EDIT control, which needs CRLF: every lone LF or lone CR becomes CRLF, existing CRLF is kept.
std::string toCrlf(std::string_view text);

// A row for the wizard: "[ok] id: detail" / "[x] id: detail" with the fix on the next line when it failed.
std::string describeCheck(const CheckResult& c);

// The failed checks that must stop a start, one describeCheck row each ("" when none): every failed check except
// emulator_config, which a session start writes itself (the script reports it ok while the file is absent).
std::string blockingChecksText(const std::vector<CheckResult>& checks);

// The Setup screen's plain-words name for a check id ("game" -> "Game dump"); an unknown id is returned as is.
std::string plainCheckLabel(std::string_view id);
// How many checks passed (`passed` of checks.size()).
std::size_t passedCount(const std::vector<CheckResult>& checks);

// Which actions the wizard offers for a set of results.
struct Offers {
    bool prepareData = false;  // "manifest" or "eboot_elf" failed (-MakeManifest produces both)
    bool network = false;      // "network" failed
    bool installPwsh = false;  // pwsh is missing (the checks cannot run at all)
};
Offers offersFor(const std::vector<CheckResult>& checks, bool pwshFound);
constexpr const char* kInstallPwshCommand = "winget install --id Microsoft.PowerShell";

// `<pwsh> -NoProfile -ExecutionPolicy Bypass -File <script> -Json`, or with -MakeManifest (progress text, not check lines) to prepare the game data.
Command setupCheckCommand(std::string_view pwsh, std::string_view script);
Command setupMakeManifestCommand(std::string_view pwsh, std::string_view script);

}  // namespace d1l

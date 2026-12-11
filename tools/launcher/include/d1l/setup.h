// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Project Tiger launcher - the first-run setup of the tester release: the dump-folder pick, the paths.json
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

// The known Destiny 1 PS4 title ids with a short region label ("CUSA00219" -> "US", "CUSA00568" -> "EU"). The one place the
// launcher names titles; keep the ids in step with $D1KnownTitles in tools/ps4_setup/D1Sfo.ps1. Being known is not a
// support claim: the setup check's executable pin decides that. nullptr for an id that is not in the table (case-insensitive).
const char* knownTitleRegion(std::string_view titleId);
// The title id in a passed param_sfo check's detail ("<path> (CUSA00568, update 01.33)"), "" when there is none.
std::string titleIdFromParamSfoDetail(std::string_view detail);

// What the tester picked as the game dump. Accepts a known title id folder (see knownTitleRegion, e.g. CUSA00219) itself or a
// parent holding exactly one such child; either way eboot.bin and sce_sys/param.sfo must exist. `folder` (forward slashes) is the
// title folder when ok; otherwise `error` says what is wrong.
struct DumpPick {
    bool ok = false;
    std::string folder;
    std::string error;
    // A dump that came as a base folder and an update (patch) folder: `folder` is the base (the emulator overlays the update
    // when it is named <base>-UPDATE or <base>-patch), `update` the update folder ("" when the dump is one folder).
    // `note` says how to rename an update folder named otherwise (nothing is renamed for the tester; "" when fine).
    std::string update;
    std::string note;
};
// Also accepted (split dumps, category read from sce_sys/param.sfo: gd base, gp update): a base folder with its update beside it,
// the update folder itself (its base is found beside it), and a parent holding exactly one base and one update of one known title.
// A relative path is refused. A known title folder without eboot.bin that holds a single known title child (D:\CUSA00219\CUSA00219) is descended.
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

// After an update or a move of the release folder, paths.json still names the old folder's emulator and servers (it is written only when the
// Setup screen saves), so the checks and the network setup name files of a release that may be gone. This points "shadps4" and "server_bin" at
// the running release, but only keys that are already there (a lab's paths.json is not given keys it never had), and keeps every other key.
// True with `out` set when something changed; false (out untouched) when nothing needed changing, the text is blank, or it is not a JSON object.
bool refreshReleasePathsJson(std::string_view existing, std::string_view shadps4, std::string_view serverBin, std::string& out);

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
// The first line of the script's output is {"servers":"hosted"} or {"servers":"local"} (rule E). Returns "hosted", "local" or "" (no such
// line: an older script; the caller then uses the launcher's own rule A). Any other value is "".
std::string serversFromCheckOutput(std::string_view text);
// Exit code 0, at least one check, and every check ok.
bool allChecksPassed(const std::vector<CheckResult>& checks, unsigned long exitCode);
// True when the check with this id is present and failed.
bool checkFailed(const std::vector<CheckResult>& checks, std::string_view id);

// Line ends for a multi-line Win32 EDIT control, which needs CRLF: every lone LF or lone CR becomes CRLF, existing CRLF is kept.
std::string toCrlf(std::string_view text);

// A row for the wizard: "[ok] id: detail" / "[x] id: detail" with the fix on the next line when it failed.
std::string describeCheck(const CheckResult& c);

// The failed checks that must stop a start, one describeCheck row each ("" when none): every failed check except
// emulator_config, which a session start writes itself (the script reports it ok while the file is absent), and
// sku_config, a warning about a text-mode copy of sku_config.txt (shown, never a stop).
std::string blockingChecksText(const std::vector<CheckResult>& checks);

// True when a failed row never blocks but the player must read it before going on (sku_config only; emulator_config is
// written by a session start and is not one). Setup then stays open instead of saying "ready" and leaving.
bool hasWarning(const std::vector<CheckResult>& checks);

// --- sku_config.txt: the game checks its RSA signature at every boot (the first u32 is 1, the second 0, then the signature) and ends itself about 6 s in
// when it is wrong. A good copy is exactly 440 bytes and starts with 01 00 00 00 00 00 00 00. No hash is kept here: size and header only.
constexpr const char* kSkuFileCheckId = "sku_file";
constexpr std::size_t kSkuConfigSize = 440;
constexpr const char* kSkuConfigDamagedText =
    "sku_config.txt in your game folder is damaged or missing (the game checks its signature and closes itself about 6 seconds in). "
    "Copy it again from your own dump in binary mode; a good copy is 440 bytes.";
// The game itself checks only the two header words and the signature; 440 bytes is the size of the one copy that was tested. So: a missing file, or a
// header that is not 01 00 00 00 00 00 00 00, REFUSES the start (row sku_file, kSkuConfigDamagedText); another size, or a file that exists but could not
// be read, is a WARNING row (kSkuSizeCheckId) that never blocks. The warning ids: isWarningCheckId.
constexpr const char* kSkuSizeCheckId = "sku_size";
constexpr const char* kSkuConfigSizeText =
    "sku_config.txt is a different size from the copy we tested (440 bytes). If the game closes itself about 6 seconds in, copy it again from your own "
    "dump in binary mode.";
constexpr const char* kSkuConfigUnreadableText =
    "sku_config.txt could not be read to check it. If the game closes itself about 6 seconds in, copy it again from your own dump in binary mode.";
// A failed row with one of these ids is a warning: shown, never a stop (sku_config from the setup script, sku_size from the launcher).
bool isWarningCheckId(std::string_view id);
// True when the first 8 bytes are 01 00 00 00 00 00 00 00 (at least 8 bytes given).
bool skuConfigHeaderGood(std::string_view firstBytes);
// True when the file is there, exactly 440 bytes, and the header is good.
bool skuConfigGood(bool exists, unsigned long long size, std::string_view firstBytes);
// The row for it: ok (id sku_file); or failed sku_file (missing, or a wrong header: blocks); or a failed sku_size row (another size, or `readable` false:
// a warning). The detail has no path in it.
CheckResult skuConfigCheck(bool exists, bool readable, unsigned long long size, std::string_view firstBytes);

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
constexpr const char* kPwshDownloadUrl = "https://aka.ms/powershell";
// What the Setup screen runs in a visible console (when winget exists) to install it.
constexpr const char* kInstallPwshWingetCommand = "winget install --id Microsoft.PowerShell -e --source winget";

// `<pwsh> -NoProfile -ExecutionPolicy Bypass -File <script> -Json`, or with -MakeManifest (progress text, not check lines) to prepare the game data.
Command setupCheckCommand(std::string_view pwsh, std::string_view script);
Command setupMakeManifestCommand(std::string_view pwsh, std::string_view script);
// With -RenameUpdate: renames a split dump's update folder to `<base folder>-UPDATE` so the emulator overlays it (nothing else changes).
Command setupRenameUpdateCommand(std::string_view pwsh, std::string_view script);

// --- finding the dump -----------------------------------------------------------------------------------------

// One dump folder found by `d1-tester-setup.ps1 -FindGame -Json` (tools/ps4_setup/d1-find-game.ps1).
struct GameCandidate {
    std::string path, titleId, version, region;
    bool supported = false;  // the supported US build (title, update and eboot pin)
    bool unverified = false; // "supported": null: title and update match, but eboot.bin was not hashed (time limit); the checks decide
    std::string reason;      // why not, with the region message ("" when supported); "not verified (time limit)" when unverified
    bool usable() const { return supported || unverified; }  // fill it in / offer it: "probably, will be checked"
};
struct FindResult {
    std::vector<GameCandidate> candidates;  // supported ones first, as the script sorts them
    std::vector<std::string> searched;
    bool timedOut = false;
};
// Parses the script's one JSON object (log noise before it is skipped: the last line that is a JSON object wins).
// False when no such object is there.
bool parseFindGame(std::string_view text, FindResult& out);
// `<pwsh> -NoProfile -ExecutionPolicy Bypass -File <script> -FindGame -Json`.
Command setupFindGameCommand(std::string_view pwsh, std::string_view script);
// The usable candidates of a result (supported, or unverified), in order.
std::vector<GameCandidate> supportedCandidates(const FindResult& r);

// --- the one next step ----------------------------------------------------------------------------------------

// What the tester should do next, from the failed checks, in this order: PowerShell, the dump, the game data, the
// network, anything else (the release's own files), then Play. `Unknown` when there are no results yet.
enum class NextStep { Unknown, InstallPowerShell, FindGame, PrepareData, SetupNetwork, FixRelease, Play, None, EnterKey };
NextStep nextStepFor(const std::vector<CheckResult>& checks, bool pwshFound);
// The same on the hosted servers, where the tester key is a step of its own: with `keyMissing` the key comes right after PowerShell and
// the game (whatever else is left waits behind it) and before Play. Which checks there are is the script's list: nothing is added here.
NextStep nextStepFor(const std::vector<CheckResult>& checks, bool pwshFound, bool keyMissing);
// The button text: "Find your game", "Prepare game data", "Set up the network (needs admin once)", "Play", ...
std::string nextStepLabel(NextStep s);
// One short sentence under it.
std::string nextStepHint(NextStep s);

// --- what fixes a failed check ---------------------------------------------------------------------------------------

// The one button a failed check gets, when the launcher can fix it (the Setup screen puts it on the row).
enum class FixAction { None, InstallPowerShell, FindGame, ChooseFolder, PrepareData, SetupNetwork, RenameUpdate };
FixAction fixActionFor(std::string_view checkId);
// The text d1-tester-setup.ps1 puts in a failed param_sfo detail when a split dump's update folder has a name the emulator does not overlay.
constexpr const char* kRenameUpdateMarker = "overlays an update only when it is named";
// True for that failed param_sfo row (read from its detail).
bool needsUpdateRename(const CheckResult& c);
// fixActionFor by id, except that the failed split-dump param_sfo row gets RenameUpdate ("Rename update folder") instead of ChooseFolder.
FixAction fixActionFor(const CheckResult& c);
// plainProblem by id, except for that row, which says the update folder needs a new name.
std::string plainProblem(const CheckResult& c);
std::string fixActionLabel(FixAction a);
// One plain sentence for a failed check, for someone who is not technical; "" for an id the launcher does not know (the script's own
// text is shown then).
std::string plainProblem(std::string_view checkId);

// --- "Set up everything" ---------------------------------------------------------------------------------------------

// The four steps the Setup screen lists; the first three can need the tester, the last one only re-checks.
enum class GuidedStep { FindGame, PrepareData, Network, Verify };
// Whether these results show the step done (false for no results).
bool guidedStepDone(const std::vector<CheckResult>& checks, GuidedStep step);
// What the guided run does next. `tried` says which jobs already ran in this run, so one that did not fix its step is never run again.
struct GuidedProgress {
    bool findTried = false, checked = false, prepareTried = false, networkTried = false;
    bool renameTried = false;  // the update folder rename ran (it is never run twice in one guided run)
    bool failed = false;  // the last step ended with a failure note (timeout, no results, declined, error): stop, do not retry
};
enum class GuidedDo { Find, Check, Prepare, Network, RenameUpdate, Done, NeedsPowerShell, NeedsGame, NeedsData, NeedsNetwork, NeedsRelease, StepFailed, NeedsKey };
// `keyMissing` (hosted servers only): the run stops with NeedsKey where Play would otherwise be next.
GuidedDo guidedNext(const std::vector<CheckResult>& checks, bool pwshFound, bool dumpUsable, const GuidedProgress& tried, bool keyMissing = false);

// --- the hosted servers' Setup -------------------------------------------------------------------------------------------

// The id and label of the tester key as a row of the checks list (the key is the launcher's own step, not a line of the script).
constexpr const char* kKeyCheckId = "tester_key";
// The three steps of the hosted Setup screen, in order ("Find your game", "Your tester key", "Check everything") with whether each is done.
struct StepMark {
    std::string name;
    bool done = false;
};
std::vector<StepMark> hostedSteps(const std::vector<CheckResult>& checks, bool keyOk);
// True when the script's list has a check with this id (present, passed or not).
bool hasCheck(const std::vector<CheckResult>& checks, std::string_view id);
// Which one-step buttons the Setup screen offers beyond "Find my game" and "Check again": only for a check that needs them being in the
// list the script returned (rule E: no data preparation or network step on the hosted servers unless the list says so).
struct ExtraButtons {
    bool prepareData = false;  // manifest or eboot_elf is in the list
    bool network = false;      // network is in the list
};
ExtraButtons extraButtonsFor(const std::vector<CheckResult>& checks);
// The count shown for a set of results: `total` is the number of checks returned, plus one for the key on the hosted servers.
struct CheckCount {
    int passed = 0, total = 0;
};
CheckCount countChecks(const std::vector<CheckResult>& checks, bool hosted, bool keyOk);

// --- before Prepare game data ---------------------------------------------------------------------------------

constexpr unsigned long long kLowDiskBytes = 1ull << 30;  // 1 GiB
// "" when `freeBytes` is enough, else a warning naming the drive ("D:") and the need (the ELF and manifest are ~30 MB, run folders more).
std::string lowDiskWarning(unsigned long long freeBytes, std::string_view drive);

// --- after the network setup (d1-lab-net.ps1, run elevated) ended --------------------------------------------------

// The step the network setup names in its log ("The network setup failed in this step: <step>") and the reason line after it; both ""
// when the log has no such line. `log` is the setup's own log (UTF-8, with or without a byte order mark; each line starts with a
// time stamp the script adds). The last such lines count.
struct NetworkFailure {
    std::string step, reason;
};
NetworkFailure parseNetworkSetupLog(std::string_view log);
// What the Setup window says when the network setup ended with `exitCode` (not 0): plain words for 1, 2, 3 and 4, with the step and the
// reason for 3 when the log was written by this setup run (`logIsFromThisSetup`) and names one, always ending with the exit code in
// brackets. Any other code: "The network setup ended with exit code N." The buttons it names are on the Setup screen.
std::string networkSetupNote(unsigned long exitCode, std::string_view log, bool logIsFromThisSetup);

// Where d1-lab-net.ps1 may have written its logs. D1Paths.ps1 resolves Staging as D1_STAGING, the "staging" key of paths.json,
// <workspace>\cfw-staging (workspace: D1_WORKSPACE, the "workspace" key, else <root>\d1preservation-main), or, with a game folder set
// and no workspace, <folder of paths.json>\staging; the script uses it only if the folder exists, else %TEMP%. Which of these is in
// force depends on settings the launcher cannot see in full, so every candidate is listed and the caller takes the newest file.
// Empty = unset. Values must already have %VAR% and a leading ~ expanded.
struct StagingInputs {
    std::string envStaging, envWorkspace, envRoot;  // D1_STAGING, D1_WORKSPACE, D1_ROOT
    std::string cfgStaging, cfgWorkspace, cfgRoot;  // the same keys of paths.json
    std::string pathsJsonFolder;                    // the folder holding paths.json (D1_PATHS_CONFIG decides which file)
    std::string defaultRoot;                        // the launcher's data folder: a root when none is set
    std::string tempFolder;                         // %TEMP%
};
// Every candidate folder, without duplicates, the temp folder last.
std::vector<std::string> networkSetupLogFolders(const StagingInputs& in);

}  // namespace d1l

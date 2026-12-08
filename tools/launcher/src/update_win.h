// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - updating itself to the latest release at start, the Windows side (the pure parts are update.h): the request for the
// latest release, the download, the SHA-256 check, the unpacking (the system's tar.exe), the swap of the program files with its
// rollback, the restart, and the state the update screen shows. Everything that can take time runs on a worker thread.
#pragma once

#include <windows.h>

#include <cstdint>
#include <functional>
#include <string>
#include <vector>

#include "update.h"

namespace d1_update {

constexpr UINT kMsgUpdate = WM_APP + 30;  // posted to the main window: state() changed

using LogFn = std::function<void(const std::wstring&)>;

// --- files (also used by the tests) -----------------------------------------------------------------------------------------
// SHA-256 of a file as lower-case hex (bcrypt). False when it could not be read.
bool sha256File(const std::wstring& path, std::string& hexLower);
// Every file below `dir` as a relative path with '/' (folders are not listed). False with `why` when the tree holds a link
// (reparse point) or cannot be read.
bool listFiles(const std::wstring& dir, std::vector<std::string>& rels, std::string& why);
// What <root>\<rel> is now.
d1l::ExistsIn existsIn(const std::wstring& root, const std::string& rel);
// Does the plan: moves in order; on the first failure puts back what was moved (last first) and returns false with `why`.
// `rolledBack` is false when something could not be put back (then `why` names it).
bool applySwap(const std::wstring& root, const std::wstring& unpacked, const std::wstring& backup, const d1l::SwapPlan& plan, std::string& why,
               bool& rolledBack);
// Puts back a plan that was done completely (the new program would not start). Same result rules as applySwap.
bool undoSwap(const std::wstring& root, const std::wstring& unpacked, const std::wstring& backup, const d1l::SwapPlan& plan, std::string& why);
// Deletes a folder with everything in it (links are removed, never followed). True when it is gone.
bool deleteTree(const std::wstring& dir);
// True when `root` or any existing path component under it up to `path` is a reparse point (junction or link).
bool hasReparsePointInTree(const std::wstring& root, const std::wstring& path, std::string& why);
// Rolls back any swap left by an interrupted update using SWAP-IN-PROGRESS.txt. True when nothing was interrupted or rollback succeeded.
bool recoverInterruptedSwap(const std::wstring& root, const LogFn& logFn);
// <root>\.update
std::wstring updateFolder(const std::wstring& root);
// Deletes the folders of <root>\.update that are not newer than `installed` (and .update itself when it is then empty). Worker thread.
void removeStaleFolders(const std::wstring& root, const d1l::Version& installed, const LogFn& log);
// Deletes <root>\.update at once (after an update). Worker thread.
void removeAfterUpdate(const std::wstring& root, const LogFn& log);

// Another Destiny.exe of this very file is running.
bool anotherInstanceRunning();

// --- the update -------------------------------------------------------------------------------------------------------------
enum class Phase { Idle, Checking, Updating, Failed, Restarting, Done };  // Done: nothing to do (continue to Home)
enum class Step { Download, Verify, Unpack, Install, Restart };
struct State {
    Phase phase = Phase::Idle;
    Step step = Step::Download;
    std::uint64_t done = 0, total = 0;  // bytes of the download
    std::string target;                 // "0.1.8"
    std::string failure;                // plain words, when Failed
};

struct Config {
    HWND window = nullptr;
    std::wstring root;       // the install: the folder of Destiny.exe
    d1l::Version installed;
    std::vector<std::string> args;  // this run's arguments (without the program)
    LogFn log;
};
// Starts the check (and, when a newer release exists, the whole update). The state changes are posted as kMsgUpdate.
void start(const Config& config);
State state();
// "Try again" on a failed update.
void retry();
// False while the files are being swapped: closing then would leave a half-done install.
bool closeAllowed();

}  // namespace d1_update

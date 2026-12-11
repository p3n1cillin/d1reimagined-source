// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - reads the facts of this PC (system.txt) and Windows' crash records of our programs (windows-events.txt) for a bug
// report. The text formats are d1l/diag.h (unit tested). Nothing here throws; what cannot be read says so and why.
#pragma once

#include <windows.h>

#include <functional>
#include <memory>
#include <string>
#include <vector>

#include "d1l/diag.h"
#include "d1l/preflight.h"

namespace d1_diag {

// What the facts are read about.
struct Inputs {
    std::wstring release;      // the release folder (the one holding Destiny.exe's repository)
    std::wstring data;         // the data folder ("" when unknown)
    std::wstring game;         // the game dump folder from paths.json ("" when unknown)
    std::wstring emulator;     // the folder of shadPS4.exe ("" until a start was checked)
    d1l::SessionFacts session; // mode, session, start time
};

// The facts. Never throws. Bounded work (folder scans stop at a fixed number of entries).
d1l::SystemFacts gatherSystemFacts(const Inputs& in);
// How many package files of the game dump folder `game` are online-only (OneDrive files on demand). Reads attributes only, so nothing is
// downloaded. 0 when the folder is empty/unknown or nothing is online-only. Never throws.
int gameOnlineOnlyCount(const std::wstring& game);
// What the memory check (d1l/preflight.h) needs from Windows: the free commit now and how far the page files can grow. Never throws.
struct CommitReading {
    bool ok = false;  // false: the memory status could not be read (`error` says why)
    unsigned long long availBytes = 0;
    d1l::Growth growth;  // known = false when the page-file list could not be read or followed
    std::string error;
};
CommitReading readCommit();
// system.txt, ready to put in a report (not yet redacted).
std::string systemText(const Inputs& in);
// windows-events.txt: the Application log's records of our programs and the System log's display-driver resets, last 14 days. `roots`
// are the release folders (pwsh.exe counts as ours only inside one). Not yet redacted.
std::string windowsEventsText(const std::vector<std::string>& roots);

// A text made on another thread, waited for with a limit. The thread is never stopped: when the wait runs out it finishes by itself and
// its result is dropped.
class Async {
public:
    explicit Async(std::function<std::string()> make);
    // Waits until `deadlineTick` (GetTickCount64 value). False when it ran out; `out` is then untouched.
    bool wait(ULONGLONG deadlineTick, std::string& out) const;

private:
    struct State;
    std::shared_ptr<State> state_;
};

}  // namespace d1_diag

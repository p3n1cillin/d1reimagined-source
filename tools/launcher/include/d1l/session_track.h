// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// D1 Reimagined launcher - the processes of one session, found by parentage (Windows). A Microsoft Store PowerShell leaves its
// job object's children outside the job; the launcher still has to end them with the session. The growth rule itself is
// d1l::growSessionProcesses (session.h, unit tested); this class holds the handles that make it safe (a held process keeps its id).
#pragma once

#include <windows.h>

#include <functional>
#include <string>
#include <vector>

namespace d1l {

struct TrackedProcess {
    DWORD id = 0, parentId = 0;
    ULONGLONG created = 0;  // FILETIME
    HANDLE handle = nullptr;
    std::wstring name;
};

class SessionTracker {
public:
    // `launcherId`: never tracked. `sessionStart`: FILETIME; a child created earlier is not this session's.
    // `onOpenFailed(name, id, error)` is called once per process that could not be opened (it is then not tracked).
    SessionTracker(DWORD launcherId, ULONGLONG sessionStart, std::function<void(const std::wstring&, DWORD, DWORD)> onOpenFailed = {});
    ~SessionTracker();
    SessionTracker(const SessionTracker&) = delete;
    SessionTracker& operator=(const SessionTracker&) = delete;

    // A root of the session (the start script, a job member): held without any parentage check. Unknown or gone ids are ignored.
    void seed(DWORD id);
    // Takes a snapshot and adds every descendant of a held process (repeating for grandchildren).
    void grow();

    bool has(DWORD id) const;
    // Held and still running (an exited process stays in process snapshots while its handle is held).
    bool isRunning(DWORD id) const;
    const std::vector<TrackedProcess>& all() const { return held_; }
    // Whether the process is in `job` (false when `job` is null or the question fails).
    static bool inJob(const TrackedProcess& p, HANDLE job);
    static bool running(const TrackedProcess& p);
    // The held processes that are running and outside `job`.
    std::vector<const TrackedProcess*> runningOutside(HANDLE job) const;
    // Terminates the held running processes outside `job` for which `skip` is false, by their handles (never by name), and waits up to
    // `waitMs` for them. `stopped` gets the processes it ended; `stillRunning` the ones still alive after the wait.
    void stopOutside(HANDLE job, const std::function<bool(const TrackedProcess&)>& skip, DWORD waitMs, std::vector<TrackedProcess>& stopped,
                     std::vector<TrackedProcess>& stillRunning);
    // Closes every handle (the ids may be reused afterwards).
    void closeAll();

private:
    DWORD launcherId_;
    ULONGLONG start_;
    std::function<void(const std::wstring&, DWORD, DWORD)> onOpenFailed_;
    std::vector<TrackedProcess> held_;
    std::vector<DWORD> failed_;  // ids already reported
};

}  // namespace d1l

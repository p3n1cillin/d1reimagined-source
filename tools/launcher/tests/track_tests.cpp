// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Windows test of the launcher's session tracking (d1l::SessionTracker). The test starts a middle process inside a job object;
// the middle starts a grandchild OUTSIDE the job (CREATE_BREAKAWAY_FROM_JOB) and exits. The tracker, seeded with the middle process,
// must find the grandchild by parentage and end it, and must leave an unrelated process of the same program alone.
// Run: build.ps1 -Test (the program starts itself with --middle / --sleep).
#include <windows.h>

#include <cstdio>
#include <cstring>
#include <string>

#include "d1l/session_track.h"

namespace {
int failures = 0;
void expect(bool ok, const char* what, int line) {
    if (!ok) {
        std::fprintf(stderr, "FAIL line %d: %s\n", line, what);
        ++failures;
    }
}
#define EXPECT(cond) expect((cond), #cond, __LINE__)

std::wstring selfPath() {
    wchar_t buf[MAX_PATH * 4];
    GetModuleFileNameW(nullptr, buf, static_cast<DWORD>(std::size(buf)));
    return buf;
}

// Starts this program with `arg`; `suspended` for the middle (put in the job before it runs).
bool spawn(const wchar_t* arg, DWORD flags, PROCESS_INFORMATION& pi) {
    std::wstring line = L"\"" + selfPath() + L"\" " + arg;
    STARTUPINFOW si{};
    si.cb = sizeof si;
    return CreateProcessW(nullptr, line.data(), nullptr, nullptr, FALSE, flags | CREATE_NO_WINDOW, nullptr, nullptr, &si, &pi) != 0;
}

bool alive(DWORD id) {
    HANDLE h = OpenProcess(SYNCHRONIZE, FALSE, id);
    if (!h) return false;
    const bool r = WaitForSingleObject(h, 0) == WAIT_TIMEOUT;
    CloseHandle(h);
    return r;
}
}  // namespace

int main(int argc, char** argv) {
    if (argc > 1 && std::strcmp(argv[1], "--sleep") == 0) {
        Sleep(60000);  // a helper that ends itself if the test never does
        return 0;
    }
    if (argc > 1 && std::strcmp(argv[1], "--middle") == 0) {
        PROCESS_INFORMATION pi{};
        if (!spawn(L"--sleep", CREATE_BREAKAWAY_FROM_JOB, pi)) return 77;  // an outer job forbids breakaway: the test skips
        CloseHandle(pi.hThread);
        CloseHandle(pi.hProcess);
        return 0;  // exits at once: the grandchild's parent is gone
    }

    FILETIME ft{};
    GetSystemTimeAsFileTime(&ft);
    const ULONGLONG sessionStart = (static_cast<ULONGLONG>(ft.dwHighDateTime) << 32) | ft.dwLowDateTime;

    HANDLE job = CreateJobObjectW(nullptr, nullptr);
    JOBOBJECT_EXTENDED_LIMIT_INFORMATION limits{};
    limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_BREAKAWAY_OK | JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
    EXPECT(job && SetInformationJobObject(job, JobObjectExtendedLimitInformation, &limits, sizeof limits));

    PROCESS_INFORMATION unrelated{}, middle{};
    EXPECT(spawn(L"--sleep", 0, unrelated));  // the same program, started by the test, not by the session
    EXPECT(spawn(L"--middle", CREATE_SUSPENDED, middle));
    EXPECT(AssignProcessToJobObject(job, middle.hProcess));

    d1l::SessionTracker tracker(GetCurrentProcessId(), sessionStart);
    tracker.seed(middle.dwProcessId);
    EXPECT(tracker.has(middle.dwProcessId));
    ResumeThread(middle.hThread);

    // The middle exits; its grandchild is outside the job. Poll until the tracker has found it (the middle's handle is held, so the
    // grandchild's parent id cannot be taken by another process).
    DWORD middleExit = 0;
    WaitForSingleObject(middle.hProcess, 20000);
    GetExitCodeProcess(middle.hProcess, &middleExit);
    if (middleExit == 77) {
        std::puts("track_tests: skipped (the test runs inside a job that forbids breakaway)");
        TerminateProcess(unrelated.hProcess, 1);
        return 0;
    }
    EXPECT(middleExit == 0);
    // (Windows may also give the grandchild a console host, a tracked descendant too; the grandchild is the one with this program's name.)
    const std::wstring self = selfPath();
    const std::wstring exeName = self.substr(self.find_last_of(L'\\') + 1);
    DWORD grandchild = 0;
    for (int i = 0; i < 200 && !grandchild; ++i) {
        tracker.grow();
        for (const d1l::TrackedProcess& p : tracker.all()) {
            if (_wcsicmp(p.name.c_str(), exeName.c_str()) == 0 && p.id != middle.dwProcessId) grandchild = p.id;
        }
        if (!grandchild) Sleep(50);
    }
    EXPECT(grandchild != 0 && grandchild != unrelated.dwProcessId);
    EXPECT(grandchild && alive(grandchild));
    bool grandchildOutside = false;
    for (const d1l::TrackedProcess* p : tracker.runningOutside(job)) grandchildOutside |= p->id == grandchild;
    EXPECT(grandchildOutside);  // outside the job, still found
    EXPECT(!tracker.has(unrelated.dwProcessId));

    // Stop: the job first (as the launcher does), then every tracked process outside it.
    TerminateJobObject(job, 1);
    tracker.grow();
    std::vector<d1l::TrackedProcess> stopped, still;
    tracker.stopOutside(job, {}, 10000, stopped, still);
    bool grandchildStopped = false;
    for (const d1l::TrackedProcess& p : stopped) grandchildStopped |= p.id == grandchild;
    EXPECT(grandchildStopped && still.empty());
    EXPECT(grandchild && !alive(grandchild));
    EXPECT(alive(unrelated.dwProcessId));  // another process of the same program is left alone
    tracker.closeAll();

    TerminateProcess(unrelated.hProcess, 1);
    CloseHandle(unrelated.hThread);
    CloseHandle(unrelated.hProcess);
    CloseHandle(middle.hThread);
    CloseHandle(middle.hProcess);
    CloseHandle(job);
    if (failures) {
        std::fprintf(stderr, "%d failure(s)\n", failures);
        return 1;
    }
    std::puts("track_tests: all passed");
    return 0;
}

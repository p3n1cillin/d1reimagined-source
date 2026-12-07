// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - the launcher's timeline: %LOCALAPPDATA%\d1reimagined\destiny-launcher-events.log, one line per event with UTC
// milliseconds, kept across sessions, rotated at 1 MB to destiny-launcher-events.prev.log (one generation). State changes only, never
// a timer. Every line goes through the same hiding of the tester key and the server address as a bug report. The pure parts
// (line format, exit codes, rotation rule) are d1l/diag.h.
#pragma once

#include <windows.h>

#include <map>
#include <string>
#include <vector>

namespace d1_events {

// The timeline's file ("" when neither LOCALAPPDATA nor TEMP is set).
std::wstring logPath();
// The time now as the timeline writes it: "2026-12-07T12:34:56.789Z" (UTC).
std::string nowUtcIso();
// Appends one event. Thread-safe; never throws; a failure to write is silent.
void write(const std::wstring& text);
void writeUtf8(const std::string& text);

// The processes of one session, found by the tracker, each held by a handle of its own so that its exit code can be read after the
// tracker has let go. Used from the UI thread only.
class ProcessWatch {
public:
    ~ProcessWatch();
    // A process of the session. `borrowed`: a handle the caller holds (duplicated here); null: opened by id. Logs its start once.
    void note(DWORD id, DWORD parentId, const std::wstring& name, HANDLE borrowed);
    // True when a process with this id is already watched (running or ended).
    bool knows(DWORD id) const;
    // Logs the end, with its exit code, of every watched process that has ended since the last call. `stopping`: the launcher is
    // ending the session (a process that ended with code 1 then says so).
    void poll(bool stopping);
    // The exit code of a watched process that has ended (false: unknown, or still running).
    bool exitOf(DWORD id, unsigned long& code) const;
    // Seconds from the creation of a watched process to now, or to its end when it has ended (-1: unknown).
    double secondsAlive(DWORD id) const;
    void clear();

private:
    struct Entry {
        DWORD id = 0, parentId = 0;
        ULONGLONG created = 0;  // FILETIME
        ULONGLONG ended = 0;    // FILETIME of the moment the end was seen (0: running)
        std::wstring name;
        HANDLE handle = nullptr;
        bool haveCode = false;
        DWORD code = 0;
    };
    std::vector<Entry> list_;
};

}  // namespace d1_events

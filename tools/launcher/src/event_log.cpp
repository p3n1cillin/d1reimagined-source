// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - the launcher's timeline (see event_log.h).
#include "event_log.h"

#include <mutex>

#include "bug_report.h"
#include "d1l/diag.h"
#include "d1l/report.h"
#include "hosted_win.h"
#include "win_util.h"

namespace d1_events {
namespace {

using d1lw::narrow;
using d1lw::widen;

std::mutex g_lock;

std::string isoOfFileTime(ULONGLONG ft) {
    FILETIME f{static_cast<DWORD>(ft & 0xFFFFFFFFull), static_cast<DWORD>(ft >> 32)};
    SYSTEMTIME t{};
    if (!FileTimeToSystemTime(&f, &t)) return {};
    return d1l::isoUtcMs(t.wYear, t.wMonth, t.wDay, t.wHour, t.wMinute, t.wSecond, t.wMilliseconds);
}

ULONGLONG nowFileTime() {
    FILETIME f{};
    GetSystemTimeAsFileTime(&f);
    return (static_cast<ULONGLONG>(f.dwHighDateTime) << 32) | f.dwLowDateTime;
}

bool creationOf(HANDLE h, ULONGLONG& out) {
    FILETIME c{}, e{}, k{}, u{};
    if (!GetProcessTimes(h, &c, &e, &k, &u)) return false;
    out = (static_cast<ULONGLONG>(c.dwHighDateTime) << 32) | c.dwLowDateTime;
    return true;
}

}  // namespace

std::string nowUtcIso() {
    SYSTEMTIME t;
    GetSystemTime(&t);
    return d1l::isoUtcMs(t.wYear, t.wMonth, t.wDay, t.wHour, t.wMinute, t.wSecond, t.wMilliseconds);
}

std::wstring logPath() {
    const std::wstring dir = d1_report::launcherLogFolder();
    return dir.empty() ? std::wstring() : dir + L"\\destiny-launcher-events.log";
}

void writeUtf8(const std::string& text) {
    try {
        const std::wstring path = logPath();
        if (path.empty()) return;
        // The same hiding as a report: the tester key and the server address, as this process knows them, then anything shaped like them.
        const std::string line = d1l::eventLine(nowUtcIso(), d1l::hideSecretsIn(text, d1_hosted::secretsForRedaction()));
        std::lock_guard<std::mutex> guard(g_lock);
        d1lw::makeDirs(d1_report::launcherLogFolder());
        WIN32_FILE_ATTRIBUTE_DATA info{};
        if (GetFileAttributesExW(path.c_str(), GetFileExInfoStandard, &info)) {
            const unsigned long long size = (static_cast<unsigned long long>(info.nFileSizeHigh) << 32) | info.nFileSizeLow;
            if (d1l::eventLogNeedsRotation(size, line.size())) MoveFileExW(path.c_str(), d1_report::previousLogPath(path).c_str(), MOVEFILE_REPLACE_EXISTING);
        }
        HANDLE f = CreateFileW(path.c_str(), FILE_APPEND_DATA, FILE_SHARE_READ | FILE_SHARE_WRITE, nullptr, OPEN_ALWAYS, FILE_ATTRIBUTE_NORMAL, nullptr);
        if (f == INVALID_HANDLE_VALUE) return;
        DWORD put = 0;
        WriteFile(f, line.data(), static_cast<DWORD>(line.size()), &put, nullptr);
        CloseHandle(f);
    } catch (...) {
    }
}

void write(const std::wstring& text) { writeUtf8(narrow(text)); }

ProcessWatch::~ProcessWatch() { clear(); }

void ProcessWatch::clear() {
    for (Entry& e : list_) {
        if (e.handle) CloseHandle(e.handle);
    }
    list_.clear();
}

void ProcessWatch::note(DWORD id, DWORD parentId, const std::wstring& name, HANDLE borrowed) {
    HANDLE mine = nullptr;
    if (borrowed) {
        if (!DuplicateHandle(GetCurrentProcess(), borrowed, GetCurrentProcess(), &mine, SYNCHRONIZE | PROCESS_QUERY_LIMITED_INFORMATION, FALSE, 0)) mine = nullptr;
    }
    if (!mine) mine = OpenProcess(SYNCHRONIZE | PROCESS_QUERY_LIMITED_INFORMATION, FALSE, id);
    ULONGLONG created = 0;
    if (!mine || !creationOf(mine, created)) {
        if (mine) CloseHandle(mine);
        return;
    }
    for (const Entry& e : list_) {
        if (e.id == id && e.created == created) {  // already watched (a reused id has another creation time)
            CloseHandle(mine);
            return;
        }
    }
    Entry e;
    e.id = id;
    e.parentId = parentId;
    e.created = created;
    e.name = name;
    e.handle = mine;
    list_.push_back(std::move(e));
    writeUtf8(d1l::processStartText(narrow(name), id, parentId));
}

void ProcessWatch::poll(bool stopping) {
    for (Entry& e : list_) {
        if (!e.handle || WaitForSingleObject(e.handle, 0) != WAIT_OBJECT_0) continue;
        DWORD code = 0;
        e.haveCode = GetExitCodeProcess(e.handle, &code) != 0;
        e.code = code;
        e.ended = nowFileTime();
        CloseHandle(e.handle);
        e.handle = nullptr;
        writeUtf8(d1l::processEndText(narrow(e.name), e.id, isoOfFileTime(e.created), e.haveCode, e.code, stopping && e.haveCode && e.code == 1));
    }
}

bool ProcessWatch::knows(DWORD id) const {
    for (const Entry& e : list_) {
        if (e.id == id) return true;
    }
    return false;
}

bool ProcessWatch::exitOf(DWORD id, unsigned long& code) const {
    for (const Entry& e : list_) {
        if (e.id == id && e.ended != 0 && e.haveCode) {
            code = e.code;
            return true;
        }
    }
    return false;
}

double ProcessWatch::secondsAlive(DWORD id) const {
    for (const Entry& e : list_) {
        if (e.id != id) continue;
        const ULONGLONG to = e.ended != 0 ? e.ended : nowFileTime();
        return to >= e.created ? static_cast<double>(to - e.created) / 1e7 : -1;
    }
    return -1;
}

}  // namespace d1_events

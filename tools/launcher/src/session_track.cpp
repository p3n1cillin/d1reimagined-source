// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
#include "d1l/session_track.h"

#include <tlhelp32.h>

#include <algorithm>
#include <map>

#include "d1l/session.h"

namespace d1l {
namespace {

constexpr DWORD kRights = PROCESS_QUERY_LIMITED_INFORMATION | SYNCHRONIZE | PROCESS_TERMINATE;

bool creationTime(HANDLE h, ULONGLONG& out) {
    FILETIME c{}, e{}, k{}, u{};
    if (!GetProcessTimes(h, &c, &e, &k, &u)) return false;
    out = (static_cast<ULONGLONG>(c.dwHighDateTime) << 32) | c.dwLowDateTime;
    return true;
}

struct Entry {
    DWORD id, parentId;
    std::wstring name;
};
std::vector<Entry> snapshotProcesses() {
    std::vector<Entry> list;
    HANDLE snap = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
    if (snap == INVALID_HANDLE_VALUE) return list;
    PROCESSENTRY32W e{};
    e.dwSize = sizeof e;
    for (BOOL ok = Process32FirstW(snap, &e); ok; ok = Process32NextW(snap, &e)) list.push_back({e.th32ProcessID, e.th32ParentProcessID, e.szExeFile});
    CloseHandle(snap);
    return list;
}

}  // namespace

SessionTracker::SessionTracker(DWORD launcherId, ULONGLONG sessionStart, std::function<void(const std::wstring&, DWORD, DWORD)> onOpenFailed)
    : launcherId_(launcherId), start_(sessionStart), onOpenFailed_(std::move(onOpenFailed)) {}

SessionTracker::~SessionTracker() { closeAll(); }

bool SessionTracker::has(DWORD id) const {
    return std::any_of(held_.begin(), held_.end(), [id](const TrackedProcess& p) { return p.id == id; });
}

bool SessionTracker::isRunning(DWORD id) const {
    return std::any_of(held_.begin(), held_.end(), [id](const TrackedProcess& p) { return p.id == id && running(p); });
}

void SessionTracker::seed(DWORD id) {
    if (id == 0 || id == 4 || id == launcherId_ || has(id)) return;
    HANDLE h = OpenProcess(kRights, FALSE, id);
    if (!h) h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION | SYNCHRONIZE, FALSE, id);  // enough to hold the id and read times
    ULONGLONG created = 0;
    if (!h || !creationTime(h, created)) {
        if (h) CloseHandle(h);
        return;
    }
    TrackedProcess p;
    p.id = id;
    p.created = created;
    p.handle = h;
    for (const Entry& e : snapshotProcesses()) {
        if (e.id == id) {
            p.parentId = e.parentId;
            p.name = e.name;
            break;
        }
    }
    held_.push_back(std::move(p));
}

void SessionTracker::grow() {
    const std::vector<Entry> entries = snapshotProcesses();
    for (;;) {
        // Candidates: processes whose parent id is held, with a handle opened to read the creation time (kept only when they join).
        std::map<DWORD, std::pair<HANDLE, const Entry*>> opened;
        std::vector<SnapshotProc> candidates;
        for (const Entry& e : entries) {
            if (e.id == 0 || e.id == 4 || e.id == launcherId_ || has(e.id) || !has(e.parentId)) continue;
            if (std::find(failed_.begin(), failed_.end(), e.id) != failed_.end()) continue;
            HANDLE h = OpenProcess(kRights, FALSE, e.id);
            ULONGLONG created = 0;
            if (!h || !creationTime(h, created)) {
                const DWORD error = GetLastError();
                if (h) CloseHandle(h);
                failed_.push_back(e.id);
                if (onOpenFailed_) onOpenFailed_(e.name, e.id, error);
                continue;
            }
            opened[e.id] = {h, &e};
            candidates.push_back({e.id, e.parentId, created});
        }
        std::vector<TrackedProc> known;
        for (const TrackedProcess& p : held_) known.push_back({p.id, p.created});
        const std::vector<TrackedProc> added = growSessionProcesses(known, candidates, launcherId_, start_);
        for (const SnapshotProc& c : candidates) {
            const auto joined = std::any_of(added.begin(), added.end(), [&](const TrackedProc& a) { return a.id == c.id && a.created == c.created; });
            const auto it = opened.find(c.id);
            if (!joined) {
                CloseHandle(it->second.first);
                continue;
            }
            TrackedProcess p;
            p.id = c.id;
            p.parentId = c.parentId;
            p.created = c.created;
            p.handle = it->second.first;
            p.name = it->second.second->name;
            held_.push_back(std::move(p));
        }
        if (added.empty()) break;
    }
}

bool SessionTracker::inJob(const TrackedProcess& p, HANDLE job) {
    if (!job) return false;
    BOOL in = FALSE;
    return IsProcessInJob(p.handle, job, &in) && in;
}

bool SessionTracker::running(const TrackedProcess& p) { return WaitForSingleObject(p.handle, 0) == WAIT_TIMEOUT; }

std::vector<const TrackedProcess*> SessionTracker::runningOutside(HANDLE job) const {
    std::vector<const TrackedProcess*> out;
    for (const TrackedProcess& p : held_) {
        if (running(p) && !inJob(p, job)) out.push_back(&p);
    }
    return out;
}

void SessionTracker::stopOutside(HANDLE job, const std::function<bool(const TrackedProcess&)>& skip, DWORD waitMs,
                                 std::vector<TrackedProcess>& stopped, std::vector<TrackedProcess>& stillRunning) {
    std::vector<const TrackedProcess*> ended;
    for (const TrackedProcess* p : runningOutside(job)) {
        if (skip && skip(*p)) continue;
        if (TerminateProcess(p->handle, 1)) ended.push_back(p);
        else stillRunning.push_back(*p);  // not ended (no right to, or it just exited: re-checked below)
    }
    const ULONGLONG until = GetTickCount64() + waitMs;
    for (const TrackedProcess* p : ended) {
        const ULONGLONG now = GetTickCount64();
        const DWORD left = now >= until ? 0 : static_cast<DWORD>(until - now);
        if (WaitForSingleObject(p->handle, left) == WAIT_OBJECT_0) stopped.push_back(*p);
        else stillRunning.push_back(*p);
    }
    stillRunning.erase(std::remove_if(stillRunning.begin(), stillRunning.end(), [](const TrackedProcess& p) { return !running(p); }), stillRunning.end());
}

void SessionTracker::closeAll() {
    for (TrackedProcess& p : held_) {
        if (p.handle) CloseHandle(p.handle);
        p.handle = nullptr;
    }
    held_.clear();
}

}  // namespace d1l

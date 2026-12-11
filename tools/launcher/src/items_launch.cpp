// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - the "Items (This PC)" button (items_launch.h). The paths, address and tooltip rules are pure and live in
// d1l/items_path.h (unit tested); this file only applies them: start pythonw.exe on tools\item_manager\item_manager.py
// hidden, put it in a kill-on-close job (so its helper, d1-oracle, ends with it), and end it by its process id on exit.
#include "items_launch.h"

#include <winsock2.h>
#include <ws2tcpip.h>
#include <windows.h>
#include <shellapi.h>

#include <cstdlib>
#include <string>

#include "win_util.h"

namespace d1items {
namespace {

struct Running {
    HANDLE process = nullptr;  // the item manager; ended by its process id
    HANDLE job = nullptr;      // kill-on-close: whatever the item manager started goes with it
    DWORD pid = 0;
} running;

std::wstring pythonExe() {
    // D1_ITEMS_PYTHON: a developer checkout (no bin\python) can name its own pythonw.exe.
    if (const std::wstring own = d1lw::envVar(L"D1_ITEMS_PYTHON"); !own.empty() && d1lw::exists(own)) return own;
    return d1l::bundledPythonExe(d1lw::ownExeDir());
}

std::wstring script() { return d1l::itemManagerScript(d1lw::ownExeDir()); }

std::wstring port() { return d1l::itemManagerPort(d1lw::envVar(L"D1_ITEM_MANAGER_PORT")); }

bool alive() {
    return running.process && WaitForSingleObject(running.process, 0) == WAIT_TIMEOUT;
}

void forget() {
    if (running.process) CloseHandle(running.process);
    if (running.job) CloseHandle(running.job);  // kill-on-close ends anything still in it
    running = {};
}

// True when something already answers on the item manager's port (ours, or one the tester started by hand).
bool answering() {
    WSADATA wsa;
    if (WSAStartup(MAKEWORD(2, 2), &wsa) != 0) return false;
    bool open = false;
    SOCKET s = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
    if (s != INVALID_SOCKET) {
        sockaddr_in addr{};
        addr.sin_family = AF_INET;
        addr.sin_port = htons(static_cast<u_short>(std::wcstol(port().c_str(), nullptr, 10)));
        InetPtonW(AF_INET, L"127.0.0.1", &addr.sin_addr);
        open = connect(s, reinterpret_cast<const sockaddr*>(&addr), sizeof addr) == 0;  // loopback: answers or refuses at once
        closesocket(s);
    }
    WSACleanup();
    return open;
}

void openPage() {
    ShellExecuteW(nullptr, L"open", d1l::itemManagerUrl(port()).c_str(), nullptr, nullptr, SW_SHOWNORMAL);
}

void problem(const wchar_t* text) {
    MessageBoxW(GetActiveWindow(), text, L"Items (This PC)", MB_OK | MB_ICONINFORMATION);
}

}  // namespace

d1l::ItemsButton button(bool ourServers) {
    // Looked at once: the files do not appear or vanish while the launcher is open.
    static const bool havePython = d1lw::exists(pythonExe());
    static const bool haveScript = d1lw::exists(script());
    return d1l::itemsButton(ourServers, havePython, haveScript);
}

void stop() {
    if (!running.process) return;
    if (alive()) {
        TerminateProcess(running.process, 0);  // by the process id we started: never by name
        WaitForSingleObject(running.process, 3000);
    }
    forget();
}

static bool start(bool quiet) {  // true: running or answering afterwards
    if (answering()) {  // already up (started earlier, or by hand): just show it
        if (!quiet) openPage();
        return true;
    }
    if (alive()) {
        if (!quiet) problem(L"The item manager is still starting. The first start downloads the item names (about 3 MB), "
                L"so give it a minute: the page opens by itself when it is ready.");
        return true;
    }
    forget();
    const std::wstring py = pythonExe(), root = d1lw::ownExeDir();
    std::wstring line = d1l::itemManagerCommandLine(py, script());
    STARTUPINFOW si{};
    si.cb = sizeof si;
    PROCESS_INFORMATION pi{};
    // Suspended until it is in the job, so nothing it starts can slip out. No console: pythonw.exe has none.
    if (!CreateProcessW(nullptr, line.data(), nullptr, nullptr, FALSE, CREATE_NO_WINDOW | CREATE_SUSPENDED, nullptr,
                        root.empty() ? nullptr : root.c_str(), &si, &pi)) {
        if (!quiet) problem(L"The item manager could not be started (the bundled Python did not run).");
        return false;
    }
    HANDLE job = CreateJobObjectW(nullptr, nullptr);
    if (job) {
        JOBOBJECT_EXTENDED_LIMIT_INFORMATION limits{};
        limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
        if (!SetInformationJobObject(job, JobObjectExtendedLimitInformation, &limits, sizeof limits) ||
            !AssignProcessToJobObject(job, pi.hProcess)) {
            CloseHandle(job);  // still stopped by process id below
            job = nullptr;
        }
    }
    running.process = pi.hProcess;
    running.job = job;
    running.pid = pi.dwProcessId;
    ResumeThread(pi.hThread);
    CloseHandle(pi.hThread);
    static const bool registered = (std::atexit(stop), true);  // the launcher closing ends it, once
    (void)registered;
    return true;
}

void open() { start(false); }

bool autoStart() { return start(true); }

}  // namespace d1items

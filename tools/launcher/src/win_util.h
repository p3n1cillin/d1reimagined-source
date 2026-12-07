// SPDX-FileCopyrightText: Copyright 2026 xpbeats00-sudo (Platinum Banner)
// SPDX-License-Identifier: GPL-2.0-or-later
// Destiny.exe - small Win32 helpers shared by its windows.
#pragma once

#include <windows.h>

#include <string>
#include <string_view>
#include <iterator>

#include "d1l/pwsh_path.h"

namespace d1lw {

inline std::wstring widen(std::string_view s) {
    if (s.empty()) return {};
    const int n = MultiByteToWideChar(CP_UTF8, 0, s.data(), static_cast<int>(s.size()), nullptr, 0);
    std::wstring w(static_cast<size_t>(n), L'\0');
    MultiByteToWideChar(CP_UTF8, 0, s.data(), static_cast<int>(s.size()), w.data(), n);
    return w;
}
inline std::string narrow(std::wstring_view w) {
    if (w.empty()) return {};
    const int n = WideCharToMultiByte(CP_UTF8, 0, w.data(), static_cast<int>(w.size()), nullptr, 0, nullptr, nullptr);
    std::string s(static_cast<size_t>(n), '\0');
    WideCharToMultiByte(CP_UTF8, 0, w.data(), static_cast<int>(w.size()), s.data(), n, nullptr, nullptr);
    return s;
}
inline bool exists(const std::wstring& path) { return GetFileAttributesW(path.c_str()) != INVALID_FILE_ATTRIBUTES; }

// Whole file as bytes (shared with writers); empty when it cannot be read.
inline std::string readFile(const std::wstring& path) {
    HANDLE f = CreateFileW(path.c_str(), GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, nullptr,
                           OPEN_EXISTING, 0, nullptr);
    if (f == INVALID_HANDLE_VALUE) return {};
    std::string out;
    char buf[65536];
    DWORD got = 0;
    while (ReadFile(f, buf, sizeof buf, &got, nullptr) && got) out.append(buf, got);
    CloseHandle(f);
    return out;
}
inline bool writeFile(const std::wstring& path, std::string_view bytes) {
    HANDLE f = CreateFileW(path.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, nullptr);
    if (f == INVALID_HANDLE_VALUE) return false;
    DWORD put = 0;
    const BOOL ok = WriteFile(f, bytes.data(), static_cast<DWORD>(bytes.size()), &put, nullptr);
    CloseHandle(f);
    return ok && put == bytes.size();
}


// The value of an environment variable ("" when unset).
inline std::wstring envVar(const wchar_t* name) {
    wchar_t buf[MAX_PATH * 4];
    const DWORD n = GetEnvironmentVariableW(name, buf, static_cast<DWORD>(std::size(buf)));
    return n > 0 && n < std::size(buf) ? std::wstring(buf, n) : std::wstring();
}

// The folder Destiny.exe is in ("" when it cannot be read).
inline std::wstring ownExeDir() {
    wchar_t buf[MAX_PATH * 2];
    const DWORD n = GetModuleFileNameW(nullptr, buf, static_cast<DWORD>(std::size(buf)));
    if (n == 0 || n >= std::size(buf)) return {};
    std::wstring p(buf, n);
    const size_t slash = p.find_last_of(L"\\/");
    return slash == std::wstring::npos ? std::wstring() : p.substr(0, slash);
}

// True when the bundled copy exists but its folder could not be put on PATH (children then find no `pwsh` by name; the
// launcher has no logger here, so callers that can report it check this).
inline bool& bundledPwshPathFailed() {
    static bool failed = false;
    return failed;
}

// The release's own PowerShell (<Destiny.exe folder>\bin\pwsh\pwsh.exe), or "" outside a release. When there is one its
// folder goes first on this process' PATH, once, so every child the launcher starts finds `pwsh` by name. Only this
// process' environment changes: nothing is written to the user's or the system's.
inline std::wstring useBundledPwsh() {
    static const std::wstring bundled = [] {
        const std::wstring dir = ownExeDir();
        const std::wstring exe = d1l::bundledPwshExe(dir);
        if (exe.empty() || !exists(exe)) return std::wstring();
        // PATH can be far longer than envVar()'s buffer, so read it at its real size; never write back a truncated value.
        const DWORD need = GetEnvironmentVariableW(L"PATH", nullptr, 0);
        std::wstring path(need > 0 ? need : 0, L'\0');
        if (need > 0) {
            const DWORD got = GetEnvironmentVariableW(L"PATH", path.data(), need);
            if (got == 0 || got >= need) {  // changed under us: leave PATH alone
                bundledPwshPathFailed() = true;
                return exe;
            }
            path.resize(got);
        }
        if (!SetEnvironmentVariableW(L"PATH", d1l::pathWithFirst(path, d1l::bundledPwshDir(dir)).c_str())) {  // e.g. PATH would pass 32767 characters
            bundledPwshPathFailed() = true;
            OutputDebugStringW(L"Destiny: could not put bin\\pwsh first on PATH\n");
        }
        return exe;
    }();
    return bundled;
}

// PowerShell 7 (the lab scripts start `pwsh` themselves): the bundled copy first, then PATH, then where the installer
// puts it. "" when absent.
inline std::wstring findPwsh() {
    if (const std::wstring bundled = useBundledPwsh(); !bundled.empty()) return bundled;
    wchar_t found[MAX_PATH * 2];
    if (SearchPathW(nullptr, L"pwsh.exe", nullptr, static_cast<DWORD>(std::size(found)), found, nullptr)) return found;
    // Just installed (winget, the MSI): this process's PATH predates it, so look where the installer puts it.
    for (const wchar_t* var : {L"ProgramFiles", L"ProgramW6432"}) {
        wchar_t base[MAX_PATH];
        const DWORD n = GetEnvironmentVariableW(var, base, static_cast<DWORD>(std::size(base)));
        if (n == 0 || n >= std::size(base)) continue;
        const std::wstring candidate = std::wstring(base, n) + L"\\PowerShell\\7\\pwsh.exe";
        if (GetFileAttributesW(candidate.c_str()) != INVALID_FILE_ATTRIBUTES) return candidate;
    }
    return {};
}

// Runs a command line hidden, with nothing on stdin, and returns what it wrote to stdout and stderr.
// False when it could not be started or did not end within `timeoutMs` (it is then terminated).
// When `job` is given the process is put in that job object (kill-on-close, so it ends with the launcher).
inline bool runCapture(const std::wstring& commandLine, const std::wstring& workDir, DWORD timeoutMs, std::string& output,
                       DWORD& exitCode, HANDLE job = nullptr, const std::wstring* environment = nullptr) {
    SECURITY_ATTRIBUTES inherit{sizeof(SECURITY_ATTRIBUTES), nullptr, TRUE};
    HANDLE readEnd = nullptr, writeEnd = nullptr;
    if (!CreatePipe(&readEnd, &writeEnd, &inherit, 0)) return false;
    SetHandleInformation(readEnd, HANDLE_FLAG_INHERIT, 0);
    HANDLE nul = CreateFileW(L"NUL", GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE, &inherit, OPEN_EXISTING, 0, nullptr);
    STARTUPINFOW si{};
    si.cb = sizeof si;
    si.dwFlags = STARTF_USESTDHANDLES;
    si.hStdInput = nul;
    si.hStdOutput = writeEnd;
    si.hStdError = writeEnd;
    PROCESS_INFORMATION pi{};
    std::wstring mutableLine = commandLine;
    // `environment` (an environment block as for CreateProcess) is this child's alone; null: it inherits this process' environment.
    const BOOL ok = CreateProcessW(nullptr, mutableLine.data(), nullptr, nullptr, TRUE,
                                   CREATE_NO_WINDOW | (job ? CREATE_SUSPENDED : 0) | (environment ? CREATE_UNICODE_ENVIRONMENT : 0),
                                   environment ? const_cast<wchar_t*>(environment->data()) : nullptr, workDir.empty() ? nullptr : workDir.c_str(), &si, &pi);
    CloseHandle(writeEnd);
    if (nul != INVALID_HANDLE_VALUE) CloseHandle(nul);
    if (!ok) {
        CloseHandle(readEnd);
        return false;
    }
    if (job) {
        // Created suspended and put in the job before it runs, so nothing it starts escapes the job; resumed even if that fails.
        AssignProcessToJobObject(job, pi.hProcess);
        ResumeThread(pi.hThread);
    }
    CloseHandle(pi.hThread);
    const ULONGLONG started = GetTickCount64();
    bool finished = false;
    for (;;) {
        DWORD avail = 0;
        while (PeekNamedPipe(readEnd, nullptr, 0, nullptr, &avail, nullptr) && avail > 0) {
            char buf[8192];
            DWORD got = 0;
            if (!ReadFile(readEnd, buf, static_cast<DWORD>(sizeof buf), &got, nullptr) || got == 0) break;
            output.append(buf, got);
        }
        if (WaitForSingleObject(pi.hProcess, 50) == WAIT_OBJECT_0) {
            finished = true;
            // Whatever was written just before it ended.
            while (PeekNamedPipe(readEnd, nullptr, 0, nullptr, &avail, nullptr) && avail > 0) {
                char buf[8192];
                DWORD got = 0;
                if (!ReadFile(readEnd, buf, static_cast<DWORD>(sizeof buf), &got, nullptr) || got == 0) break;
                output.append(buf, got);
            }
            break;
        }
        if (GetTickCount64() - started > timeoutMs) break;
    }
    if (!finished) TerminateProcess(pi.hProcess, 1);
    exitCode = 1;
    GetExitCodeProcess(pi.hProcess, &exitCode);
    CloseHandle(pi.hProcess);
    CloseHandle(readEnd);
    return finished;
}

// Creates a folder and the ones above it (like mkdir -p). Existing folders are fine.
inline void makeDirs(const std::wstring& path) {
    for (size_t i = 3; i <= path.size(); ++i) {
        if (i == path.size() || path[i] == L'\\' || path[i] == L'/') CreateDirectoryW(path.substr(0, i).c_str(), nullptr);
    }
}

}  // namespace d1lw

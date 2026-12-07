// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Where a release's bundled PowerShell lives and how its folder goes first on PATH. Pure string logic (no Windows
// calls) so it is unit tested; win_util.h's findPwsh() applies it to the real process.
#pragma once

#include <string>

namespace d1l {

// "<exeDir>\bin\pwsh" and the binary inside it, for the folder Destiny.exe sits in ("" when exeDir is empty).
inline std::wstring bundledPwshDir(std::wstring exeDir) {
    while (!exeDir.empty() && (exeDir.back() == L'\\' || exeDir.back() == L'/')) exeDir.pop_back();
    return exeDir.empty() ? std::wstring() : exeDir + L"\\bin\\pwsh";
}
inline std::wstring bundledPwshExe(const std::wstring& exeDir) {
    const std::wstring dir = bundledPwshDir(exeDir);
    return dir.empty() ? std::wstring() : dir + L"\\pwsh.exe";
}

// `path` (a PATH value) with `dir` first. Unchanged when `dir` already is the first entry, so applying it twice is the
// same as once.
inline std::wstring pathWithFirst(const std::wstring& path, const std::wstring& dir) {
    if (dir.empty()) return path;
    if (path.empty()) return dir;
    if (path == dir || path.compare(0, dir.size() + 1, dir + L";") == 0) return path;
    return dir + L";" + path;
}

}  // namespace d1l

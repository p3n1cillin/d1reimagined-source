# SPDX-FileCopyrightText: Copyright 2026 xpbeats00-sudo (Platinum Banner)
# SPDX-License-Identifier: GPL-2.0-or-later
<#
.SYNOPSIS
  Builds Destiny.exe (the launcher) with the installed Visual Studio / Build Tools C++ toolchain.
.DESCRIPTION
  Adapted from Platinum Banner's tools/build.ps1 (xpbeats00-sudo). Finds Visual Studio with vswhere,
  loads its x64 build environment into this process only, and uses the CMake and Ninja on PATH or the
  ones Visual Studio ships. Installs nothing. The build runs at BelowNormal priority so it stays out
  of the way of a lab run. Output: tools\launcher\build\<Config>\bin\Destiny.exe.
.EXAMPLE
  pwsh tools/launcher/build.ps1 -Test
.EXAMPLE
  pwsh tools/launcher/build.ps1 -Version 0.1.8
  Stamps 0.1.8 into Destiny.exe (its user-agent "D1ReimaginedLauncher/0.1.8", bug reports and log). Without -Version the
  exe reports CMake's project version, a placeholder. tools/release/New-TesterRelease.ps1 refuses an exe stamped otherwise.
#>
param(
    [ValidateSet('Debug', 'RelWithDebInfo', 'Release')]
    [string]$Config = 'Release',
    # Also build and run the unit tests (ctest).
    [switch]$Test,
    # The release version to stamp into Destiny.exe (for example 0.1.8). Empty keeps CMake's project version.
    [ValidatePattern('^([0-9]+(\.[0-9]+){1,3}([-+][0-9A-Za-z.-]+)?)?$')][string]$Version = ''
)
$ErrorActionPreference = 'Stop'
(Get-Process -Id $PID).PriorityClass = 'BelowNormal'   # children inherit it
$root = $PSScriptRoot
$vswhere = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\Installer\vswhere.exe'
if (-not (Test-Path -LiteralPath $vswhere)) { throw 'vswhere.exe was not found: install the Visual Studio Build Tools (C++ workload).' }
$vs = & $vswhere -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
if (-not $vs) { throw 'Visual Studio with the C++ x64 toolset was not found.' }
$vcvars = Join-Path $vs 'VC\Auxiliary\Build\vcvars64.bat'

# Import the MSVC environment into this process.
cmd /c "`"$vcvars`" >nul 2>&1 && set" | ForEach-Object {
    if ($_ -match '^([^=]+)=(.*)$') { Set-Item -Path "env:$($Matches[1])" -Value $Matches[2] }
}
# Visual Studio's own CMake and Ninja, when none is on PATH.
$vsCmake = Join-Path $vs 'Common7\IDE\CommonExtensions\Microsoft\CMake'
foreach ($sub in 'CMake\bin', 'Ninja') {
    $dir = Join-Path $vsCmake $sub
    if (Test-Path -LiteralPath $dir) { $env:PATH = "$env:PATH;$dir" }
}
foreach ($tool in 'cmake', 'ninja') {
    if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) { throw "$tool was not found (install CMake and Ninja, or the Visual Studio CMake component)." }
}

$build = Join-Path $root "build\$Config"
& cmake -S $root -B $build -G Ninja "-DCMAKE_BUILD_TYPE=$Config" "-DD1L_BUILD_TESTS=$(if ($Test) { 'ON' } else { 'OFF' })" "-DD1L_RELEASE_VERSION=$Version"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
& cmake --build $build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
if ($Test) {
    & ctest --test-dir $build --output-on-failure
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}
"Built: $(Join-Path $build 'bin\Destiny.exe')"

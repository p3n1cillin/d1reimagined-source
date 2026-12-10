# SPDX-License-Identifier: GPL-2.0-or-later
<#
.SYNOPSIS
  The geared Guardian's profile with the new-character completion flags set, so that the
  character screen draws the Guardian and every weapon slot opens.
.DESCRIPTION
  With characters/profile-geared-385-director-c.bin the character screen never draws the Guardian
  (a spinner stays where the model goes) and all three weapon slots are padlocked. With the
  profile the mission route ends with (postgame/arcadia-profile-xp900-owned.draft.bin) the Guardian
  is drawn. Decoded with d1-oracle (object --tag 0x80801743), the two differ in their completion
  flags: the geared profile has 65 set, the other the same 65 and 29 more, among them the flag the
  Breach rifle pickup sets (the only flag byte that differs between characters/profile-tutorial-t.bin
  and grants/profile-tutorial-th.bin).

  This script decodes both, sets in the geared profile every completion flag the mission-route
  profile has (nothing else: gear, level and progress stay the geared Guardian's), re-encodes it
  with the client's own encoder and checks that it decodes back identically. Serve the result with
  D1_PROFILE_FILE. The flag array is found from the data, not from a fixed offset; the padlock
  completions are the 56578 table (+0x53C0, the subs dress_guardian.py lists), so use the 56578 eboot.

  Needs the owned 56578 executable (the build registry's eboot, as d1-oracle reads it) and a
  d1-oracle build. Writes only to the staging folder.
#>
param(
    # Where the profile goes (default: <Staging>\profile\profile-geared-unlocked.bin).
    [string]$OutFile = '',
    [string]$Fixtures = (& "$PSScriptRoot\D1Paths.ps1" Fixtures),
    # The lab workspace (D1_WORKSPACE); empty in tester mode (D1_GAME set), which has none.
    [string]$Workspace = '',
    [string]$Staging = (& "$PSScriptRoot\D1Paths.ps1" Staging),
    # The d1-oracle to run. Default: D1_SERVER_BIN\d1-oracle (the prebuilt servers), else the workspace's cargo build
    # (ps4/d1-server: cargo build --release -p d1-oracle).
    [string]$Oracle = '',
    # Resolve and check the inputs, print them, and run nothing.
    [switch]$DryRun
)
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\D1Paths.ps1"
$IsWin = ($PSVersionTable.PSEdition -eq 'Desktop') -or $IsWindows
$Tester = Test-D1TesterMode
if (-not $Workspace -and -not $Tester) { $Workspace = Get-D1Path Workspace }
if (-not $Oracle) {
    $serverBin = Get-D1ServerBin
    $Oracle = if ($serverBin) { Join-Path $serverBin "d1-oracle$(if ($IsWin) { '.exe' })" } else { Join-Path $Workspace 'd1-server\target\release\d1-oracle.exe' }
}
$stage = Join-Path $Staging 'profile'
if (-not $OutFile) { $OutFile = Join-Path $stage 'profile-geared-unlocked.bin' }
if (-not (Test-Path -LiteralPath $Oracle)) { throw "d1-oracle.exe is not built ($Oracle)" }
if ($Tester) {
    # Tester mode: the plain ELF d1-tester-setup.ps1 -MakeManifest wrote (D1_EBOOT), not a workspace dump.
    $env:D1_EBOOT = Get-D1Path Elf
} else {
    $registry = Get-Content -LiteralPath (Join-Path $Workspace 'capture-rig\builds.json') -Raw | ConvertFrom-Json
    $env:D1_EBOOT = Join-Path $Workspace $registry.builds.($registry.default).eboot
}
if ($DryRun) { "oracle: $Oracle"; "eboot: $($env:D1_EBOOT)"; "out: $OutFile"; return }
if (-not (Test-Path -LiteralPath $env:D1_EBOOT)) { throw "Missing $env:D1_EBOOT" }
New-Item -ItemType Directory -Force $stage | Out-Null
$tag = '0x80801743'   # the family-4/type-1 character profile
function Invoke-Oracle([string[]]$arguments) {
    Push-Location $(if ($Workspace) { $Workspace } else { $stage })
    try { $text = & $Oracle @arguments 2>&1 | Out-String } finally { Pop-Location }
    if ($LASTEXITCODE -ne 0) { throw "d1-oracle $($arguments -join ' ') failed:`n$text" }
    $text
}
$gearedObj = Join-Path $stage 'geared.obj'; $routeObj = Join-Path $stage 'route.obj'
[void](Invoke-Oracle @('object', '--tag', $tag, '--decode-file', (Join-Path $Fixtures 'characters\profile-geared-385-director-c.bin'), '--out-obj', $gearedObj))
[void](Invoke-Oracle @('object', '--tag', $tag, '--decode-file', (Join-Path $Fixtures 'postgame\arcadia-profile-xp900-owned.draft.bin'), '--out-obj', $routeObj))
$geared = [IO.File]::ReadAllBytes($gearedObj); $route = [IO.File]::ReadAllBytes($routeObj)
if ($geared.Length -ne $route.Length) { throw 'The two decoded profiles differ in size.' }
# The completion flags are one byte each (2 = complete). The array is the stretch between the
# first and the last byte that is 2 in either profile, inside the object's last third, where every
# byte is 0, 1 or 2. Only 2 is copied.
$from = [int]($geared.Length * 2 / 3); $first = -1; $last = -1
for ($i = $from; $i -lt $geared.Length; $i++) { if ($geared[$i] -eq 2 -or $route[$i] -eq 2) { if ($first -lt 0) { $first = $i }; $last = $i } }
if ($first -lt 0) { throw 'No completion flags were found.' }
$set = 0; $kept = 0
for ($i = $first; $i -le $last; $i++) {
    if ($geared[$i] -gt 2 -or $route[$i] -gt 2) { throw ('Unexpected value in the flag array at +0x{0:x}' -f $i) }
    if ($route[$i] -eq 2 -and $geared[$i] -ne 2) { $geared[$i] = 2; $set++ }
    if ($route[$i] -ne 2 -and $geared[$i] -eq 2) { $kept++ }
}
# The character screen's padlocks: the route profile opens only the primary slot, so a Guardian at
# level 40 would still have special and heavy padlocked. Set the padlock completions as
# tools/item_manager/dress_guardian.py does (UNLOCK_SUBS, read from the running 56578 client's
# unlock-flag table with tools/ps4_setup/d1-flagtable.py): completions are one byte per sub from
# +0x53C0, 2 = completed.
$completions = 0x53C0
$slotSubs = [ordered]@{ 614 = 'heavy slot (flag 2502)'; 615 = 'primary slot (flag 2503)'; 616 = 'special slot (flag 2504)'
    1182 = 'bottom-right slot (flag 4998)'; 609 = 'flag 2497'; 610 = 'flag 2498'; 613 = 'flag 2501' }
$slots = 0
foreach ($sub in $slotSubs.Keys) {
    $at = $completions + $sub
    if ($at -ge $geared.Length -or $geared[$at] -gt 2) { throw ('Completion {0} (+0x{1:x}) is outside the flag array' -f $sub, $at) }
    if ($geared[$at] -ne 2) { $geared[$at] = 2; $slots++ }
}
$newObj = Join-Path $stage 'geared-unlocked.obj'
[IO.File]::WriteAllBytes($newObj, $geared)
[void](Invoke-Oracle @('object', '--tag', $tag, '--obj-file', $newObj, '--out', $OutFile))
$check = Join-Path $stage 'check.obj'
[void](Invoke-Oracle @('object', '--tag', $tag, '--decode-file', $OutFile, '--out-obj', $check))
if ((Get-FileHash $check).Hash -ne (Get-FileHash $newObj).Hash) { throw 'The new profile does not decode back to what was encoded.' }
"Geared profile: $set completion flags added, $slots slot padlocks opened (array +0x$('{0:x}' -f $first)..+0x$('{0:x}' -f $last); $kept geared-only flags kept); written to $OutFile"

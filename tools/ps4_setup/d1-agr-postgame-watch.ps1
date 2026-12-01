# SPDX-License-Identifier: GPL-2.0-or-later
<#
.SYNOPSIS
  The end of A Guardian Rises for a person at the controls: makes lab/tower-route/postgame5.sh's
  pushes at the same moments, read from the activity host's log. It sends no input and reads no
  game memory.
.DESCRIPTION
  postgame5.sh is part of the unattended route: it waits for the replay's "DIVIDE REACHED" line.
  A hand-played session has no replay, so its pushes never came, the post-game screens stayed
  empty and CONTINUE did nothing. This watcher takes its cues from the host log instead:
    client is now in slice set 96 (the Divide)   profile: activity 164 active, XP 0
    client is now in slice set 104 (Dock 13)     profile: activity 164 active, XP 900
    the outro over                               the completed profile with the Arcadia and its
                                                 item; 20 s later the scoreboard, 15 s later phase 7
  "The outro over" is postgame5.sh's own rule: four mission steps after a cohort reads exactly zero.
  A schedule that completes the mission by a step (lab-agr-quick-then-reveal-steps.txt) has no last
  fight; its "activity 0x6e0dae89 complete" line is the cue instead, and the Breach rifle is
  granted first, because the completed profile equips it and the client looks every equipped item
  up in the inventory (a missing one faulted at eboot+0x573be6, reading +0x58 of the null result).

  The session must serve D1_PROFILE_PUSH_FILE=<Staging>\profile-push.bin and
  D1_AH_CONTROL_FILE=<Staging>\ah-control.txt (the defaults ending-run.ps1 and d1-agr-run.ps1 use).
  Start it beside the session (d1-agr-run.ps1 -Name N; this script -Name N). It writes
  <run folder>\postgame-watch.log and ends when the activity host stops.
#>
param(
    [Parameter(Mandatory)][ValidatePattern('^[A-Za-z0-9_-]{1,64}$')][string]$Name,
    [string]$Staging = (& "$PSScriptRoot\D1Paths.ps1" Staging),
    [string]$Fixtures = (& "$PSScriptRoot\D1Paths.ps1" Fixtures),
    [int]$StartTimeoutSeconds = 900
)
$ErrorActionPreference = 'Stop'
$bootRoot = Join-Path $Staging 'contained-boot'
$deadline = (Get-Date).AddSeconds($StartTimeoutSeconds)
$dir = $null
while (-not $dir) {
    $dir = Get-ChildItem -LiteralPath $bootRoot -Directory -Filter "*-$Name" -ErrorAction SilentlyContinue | Select-Object -Last 1
    if (-not $dir) { if ((Get-Date) -gt $deadline) { exit 2 }; Start-Sleep -Seconds 3 }
}
$hostLog = Join-Path $dir.FullName 'activity-host.log'
$log = Join-Path $dir.FullName 'postgame-watch.log'
function Note([string]$text) { Add-Content -LiteralPath $log -Value ('{0} {1}' -f (Get-Date).ToString('HH:mm:ss'), $text) -Encoding utf8 }
Note "watching $hostLog"

# A control line is split at spaces, so its path is given in the 8.3 form.
$fso = New-Object -ComObject Scripting.FileSystemObject
function Get-ShortPath([string]$p) { $fso.GetFile($p).ShortPath }

$post = Join-Path $Fixtures 'postgame'
$ch = Join-Path $Fixtures 'characters'
$need = @{
    xp0        = Join-Path $post 'profile-active164-xp0.draft.bin'
    xp900      = Join-Path $post 'profile-active164-xp900.draft.bin'
    owned      = Join-Path $post 'arcadia-profile-xp900-owned.draft.bin'
    item       = Join-Path $post 'arcadia-3517-inventory.draft.bin'
    scoreboard = Join-Path $post 'agr-postgame-scoreboard-arcadia-ratio30.draft.txt'
    phase7     = Join-Path $Fixtures 'mission\agr-postgame-phase7.draft.txt'
    rifle      = Join-Path $ch 'grants\khvostov-3598.bin'
    rifleProf  = Join-Path $ch 'grants\profile-tutorial-th.bin'
}
foreach ($k in $need.Keys) { if (-not (Test-Path -LiteralPath $need[$k])) { Note "MISSING $k : $($need[$k]); stopping"; exit 3 } }

function Wait-Taken([string]$path, [int]$seconds, [string]$what) {
    for ($i = 0; $i -lt $seconds; $i++) { if (-not (Test-Path -LiteralPath $path)) { Note "$what taken"; return }; Start-Sleep -Seconds 1 }
    Note "$what NOT taken after $seconds s"
}
function Push-Profile([string]$file, [string]$what, [string]$item = '', [string]$soid = '') {
    if ($item) {
        Copy-Item -LiteralPath $item -Destination (Join-Path $Staging 'profile-push.item') -Force
        [IO.File]::WriteAllText((Join-Path $Staging 'profile-push.soid'), "$soid`n", [Text.Encoding]::ASCII)
    }
    Copy-Item -LiteralPath $file -Destination (Join-Path $Staging 'profile-push.bin') -Force
    Wait-Taken (Join-Path $Staging 'profile-push.bin') 120 "profile push ($what)"
}
function Publish([string]$file, [string]$what) {
    $control = Join-Path $Staging 'ah-control.txt'
    [IO.File]::WriteAllText($control, "clients 0x4786c0e0 $(Get-ShortPath $file)`n", [Text.Encoding]::ASCII)
    Wait-Taken $control 120 "list ($what)"
}

$state = @{ divide = $false; dock = $false; zero = $false; after = 0; quick = $false; done = $false; seen = $false }
$pos = 0L; $carry = ''
while ($true) {
    $alive = @(Get-Process -Name 'd1-activity-host' -ErrorAction SilentlyContinue).Count -gt 0
    $lines = @()
    if (Test-Path -LiteralPath $hostLog) {
        $fs = [IO.File]::Open($hostLog, 'Open', 'Read', 'ReadWrite,Delete')
        try {
            if ($fs.Length -gt $pos) {
                [void]$fs.Seek($pos, 'Begin')
                $buf = New-Object byte[] ($fs.Length - $pos)
                $n = $fs.Read($buf, 0, $buf.Length); $pos += $n
                $text = $carry + [Text.Encoding]::UTF8.GetString($buf, 0, $n)
                $cut = $text.LastIndexOf("`n")
                if ($cut -ge 0) { $lines = $text.Substring(0, $cut) -split "`n"; $carry = $text.Substring($cut + 1) } else { $carry = $text }
            }
        } finally { $fs.Dispose() }
    }
    foreach ($line in $lines) {
        if (-not $state.divide -and $line -match 'client is now in slice set 96\b') { $state.divide = $true; Note 'the Divide'; Push-Profile $need.xp0 'activity 164, XP 0' }
        if (-not $state.dock -and $line -match 'client is now in slice set 104\b') { $state.dock = $true; Note 'Dock 13'; Push-Profile $need.xp900 'activity 164, XP 900' }
        if ($line -match 'is exactly zero') { if (-not $state.zero) { Note 'the last cohort reads zero' }; $state.zero = $true }
        elseif ($state.zero -and $line -match 'mission step \d+ at ') { $state.after++ }
        if ($line -match 'activity 0x6e0dae89 complete') { Note 'the schedule completed the mission'; $state.quick = $true }
    }
    if ((($state.zero -and $state.after -ge 4) -or $state.quick) -and -not $state.done) {
        $state.done = $true
        Start-Sleep -Seconds 5
        if ($state.quick) {
            Push-Profile $need.rifleProf 'the Breach rifle (skipped by the schedule)' $need.rifle 'd100000000000401'
            Start-Sleep -Seconds 5
        }
        Push-Profile $need.owned 'mission complete, XP 900, Arcadia owned' $need.item 'd1000000000003f1'
        Start-Sleep -Seconds 20
        Publish $need.scoreboard 'scoreboard'
        Start-Sleep -Seconds 15
        Publish $need.phase7 'phase 7'
        Note 'post-game screens published; CONTINUE (triangle held about 3 s) leaves for the Tower'
    }
    if ($alive) { $state.seen = $true }
    elseif ($state.seen) { Note 'the activity host has stopped'; break }
    elseif ((Get-Date) -gt $deadline) { Note 'the activity host never started'; break }
    Start-Sleep -Seconds 2
}

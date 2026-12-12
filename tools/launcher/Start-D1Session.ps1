# SPDX-FileCopyrightText: Copyright 2026 xpbeats00-sudo (Platinum Banner)
# SPDX-License-Identifier: GPL-2.0-or-later
<#
.SYNOPSIS
  What Destiny.exe runs for one session: the repository's own lab scripts, with the settings the
  Settings window wrote.
.DESCRIPTION
  Adapted from Platinum Banner's tools/pc-route/Play-Destiny.ps1 (xpbeats00-sudo). That script
  carried its own copy of the start-up; this one only chooses which of this repository's scripts to
  run, and with what:

    orbit     tools/ps4_setup/d1-full-game.ps1 -Profile tools/launcher/session-base.env: the geared
              Guardian at orbit with the Director open. The geared profile gets the completion flags
              tools/ps4_setup/d1-geared-profile-flags.ps1 sets, so the character screen draws the
              Guardian (built once; the stock geared profile is served if it cannot be built).
    mission1  A Guardian Rises, hand-played: tools/ps4_setup/d1-agr-run.ps1 with
              ps4/fixtures/56578/mission/agr-steps-hand-played.txt, and
              tools/ps4_setup/d1-agr-postgame-watch.ps1 beside it for the post-game screens.
    tower     The route lab run ec1 proved: A Guardian Rises started at its last phase
              (D1_AH_SCRIPTS_START_PHASE=164:6), its real scripted completion, the rewards screen, CONTINUE
              (hold triangle), the reveal (165) and Tower North. It is d1-full-game.ps1 on the full-game
              profile (the script bridge: node, the tiger checkout and the bundle export, D1_BUNDLES_DIR),
              with the tutorial Guardian served as gh2.ps1 serves it. The start-phase activity table is
              the committed ps4/fixtures/56578/scripts/activities.txt with the `regions=5:104,6:105` entry
              of AGR's phases 5 and 6 (the bridge's own phase log lines; docs/STATUS.md,
              notes/ps4-56578-story-missions-2026-11-05.md) added to its row 164, staged beside the run.
              "Tower characters" (D1_LAUNCHER_TOWER_NPCS=1, experimental) also places the characters of all
              three Tower areas: tools/ps4_setup/d1-tower-npcs.py into a staged copy of the mission folder
              whose world-table-cine-live.txt Tower rows name the new list, with D1_AH_SENSOR_AUTHORITY=3,1,0.

  Settings: -Settings is a file of D1_KEY=VALUE lines (the launcher's launcher.env). Each emulator knob is
  passed as an optional (`?`) line of a generated profile that includes the session's own, so an emulator
  build that lacks a knob drops it and reports it instead of refusing to start (orbit and tower), and as
  an environment variable of the emulator for the mission1 session. An empty value unsets the knob, except D1_FPS: empty is "Default" and is skipped, so the profile's frame rate (60) stays; 0 is uncapped. Keys
  that start with D1_LAUNCHER_ are the launcher's own and are not passed on. The knobs and where they are
  documented: tools/launcher/README.md.
  -Activity <index> plays one story mission, strike or raid from tools/launcher/activities.tsv (its 56578 index) instead of
  A Guardian Rises: it is valid only with -Session mission1 on hosted servers (our servers), else this script stops with a message.
  The relay is told with `-RelayActivity <index>` (Start-D1ContainedBoot.ps1; the relay client's `--activity`), and the Discord
  status is the activity's name. 0 (the default) is no activity.
  Every session also sets D1_DISCORD=1 (0 when the settings turn it off: D1_LAUNCHER_DISCORD=0) and D1_DISCORD_STATE (the session's name) unless the settings give them.
  -PlayTrace (the launcher passes it exactly while the tester terms are accepted) makes every session, on our servers and on This PC, set
  D1_PLAYTRACE=<folder>\playtrace.txt for the emulator: orbit and tower record into the run folder beside the emulator log (<run>\boot, named
  with the run's ${RUN} placeholder); mission1 into its session folder (<staging>\<name>), because the contained boot's own folder is named
  only when it starts. The lab does not pass it: no play trace unless a D1_PLAYTRACE setting asks.

  This script changes no firewall rule, adapter, hosts entry or system setting. The contained boot
  checks the lab network itself and refuses to start without it (tools/ps4_setup/d1-lab-net.cmd,
  set up once by you; docs/full-game-test.md).

  -DryRun prints what would run, and starts nothing and writes nothing in the lab (the generated
  profile of a dry run goes to the temp folder and is removed).
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)][ValidateSet('orbit', 'mission1', 'tower')][string]$Session,
    [ValidatePattern('^[A-Za-z0-9_-]{1,64}$')][string]$Name = ('play-' + (Get-Date).ToString('yyyyMMdd-HHmmss')),
    # D1_KEY=VALUE lines written by the Settings window (empty or missing: the profile's own values).
    [string]$Settings = '',
    # The launch profile (or D1_LAUNCHER_PROFILE): a name in ps4/profiles or a path. The default for orbit
    # and mission1, session-base.env beside this script, is lab-base.env (the geared Guardian) with the PC
    # client's emulator knobs; the tower session uses ps4/profiles/full-game.env (the script bridge).
    [string]$Profile = '',
    # Session length in minutes (the contained boot stops the emulator and servers after it).
    [int]$Minutes = 240,
    # A story mission, strike or raid from tools/launcher/activities.tsv (its 56578 index); 0 = none. Mission 1 on hosted servers only.
    [int]$Activity = 0,
    # Record a play trace (D1_PLAYTRACE) for the session: the launcher passes it while the tester terms are accepted.
    [switch]$PlayTrace,
    [switch]$DryRun
)
$ErrorActionPreference = 'Stop'
$Repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$Setup = Join-Path $Repo 'tools\ps4_setup'
. (Join-Path $Setup 'D1Paths.ps1')

# A location, or its placeholder in a dry run when it is not set up on this machine.
function Get-Loc([string]$Location, [string]$Child = '') {
    try { if ($Child) { Get-D1Path $Location $Child } else { Get-D1Path $Location } }
    catch {
        if (-not $DryRun) { throw }
        $p = "<D1_$($Location.ToUpperInvariant())>"
        if ($Child) { "$p\$Child" } else { $p }
    }
}
function Show-Command([string]$Why, [string[]]$Words) {
    $quoted = $Words | ForEach-Object { if ($_ -match '[\s"]') { '"' + $_.Replace('"', '\"') + '"' } else { $_ } }
    "would run ($Why): " + ($quoted -join ' ')
}

# -- the settings -----------------------------------------------------------------------------------
$knobs = [ordered]@{}
$own = [ordered]@{}
# Where the servers run (D1_SERVERS: local or hosted) and the relay's address (D1_RELAY_URL, the older way to give it):
# the session's own choice, never an emulator knob.
$hosting = [ordered]@{}
# Why a numeric knob's value cannot be used ('' = fine); the same ranges as the launcher's own check (session.cpp).
function Get-KnobProblem([string]$Key, [string]$Value) {
    function Test-Whole([long]$Lo, [long]$Hi, [bool]$AllowEmpty, [long[]]$Also = @()) {
        if ($Value -eq '') { if ($AllowEmpty) { return '' } else { return 'needs a number' } }
        $n = 0L
        if (-not [long]::TryParse($Value, [ref]$n)) { return 'is not a whole number' }
        if ($Also -contains $n) { return '' }
        if ($n -lt $Lo -or $n -gt $Hi) { return "is out of range $Lo-$Hi" }
        ''
    }
    switch ($Key) {
        'D1_FPS' { return (Test-Whole 10 1000 $true @(0)) }
        'D1_FPS_FLOOR' { return (Test-Whole 10 60 $true) }
        'D1_FPS_FAST_GUARD' { if ($Value -in '', '1', '2') { return '' } else { return 'must be 1, 2 or empty' } }
        'D1_LAUNCHER_WIDTH' { return (Test-Whole 640 7680 $false) }
        'D1_LAUNCHER_HEIGHT' { return (Test-Whole 360 4320 $false) }
        'D1_FULLSCREEN' { if ($Value -in '', 'off', 'borderless', 'exclusive') { return '' } else { return 'must be off, borderless or exclusive' } }
        { $_ -in 'D1_MOUSE_LOOK_SENS', 'D1_MOUSE_ADS_SENS' } {
            if ($Value -eq '') { return '' }
            $d = 0.0
            if ([double]::TryParse($Value, [Globalization.NumberStyles]::Float, [Globalization.CultureInfo]::InvariantCulture, [ref]$d) -and $d -gt 0 -and $d -le 100) { return '' }
            return 'must be a number above 0 and up to 100'
        }
    }
    ''
}
# -Activity: the row of activities.tsv (index kind name identifier unlock lab; '#' lines are comments), checked here so that a bad index
# stops the start before anything runs. The session and the servers are checked once the servers' mode is known (below).
$activityName = ''
if ($Activity -ne 0) {
    if ($Activity -lt 0) { throw "-Activity $Activity is not valid: it is a positive activity index from tools/launcher/activities.tsv." }
    $activityFile = Join-Path $PSScriptRoot 'activities.tsv'
    if (-not (Test-Path -LiteralPath $activityFile -PathType Leaf)) { throw "-Activity ${Activity}: tools/launcher/activities.tsv is missing." }
    $activityRow = $null
    foreach ($row in ([IO.File]::ReadAllText($activityFile).TrimStart([char]0xFEFF) -split "`r?`n")) {
        if (-not $row.Trim() -or $row.TrimStart().StartsWith('#')) { continue }
        $cols = $row -split "`t"
        if ($cols.Count -ge 6 -and $cols[0].Trim() -eq "$Activity") { $activityRow = $cols; break }
    }
    if (-not $activityRow) { throw "-Activity $Activity is not in tools/launcher/activities.tsv." }
    $activityName = $activityRow[2].Trim()
}
# The settings file is written by a program but may be edited by hand: it is read tolerantly (a BOM, blanks
# around the key and the value), and a line that is not D1_KEY=VALUE or a value out of range is skipped with a warning.
$localPlayerName = ''
if ($Settings -and (Test-Path -LiteralPath $Settings -PathType Leaf)) {
    $text = [IO.File]::ReadAllText($Settings).TrimStart([char]0xFEFF)
    $n = 0
    foreach ($raw in ($text -split "`r?`n")) {
        $n++
        $line = $raw.Trim()
        if (-not $line -or $line.StartsWith('#')) { continue }
        if ($line -notmatch '^(D1_[A-Z0-9_]+)\s*=\s*(.*?)\s*$') { Write-Warning "launcher.env line ${n}: ignored (not D1_KEY=VALUE)"; continue }
        $key = $Matches[1]; $value = $Matches[2]
        # An empty D1_FPS is "Default" (older Settings saves wrote it): the profile's own value stays, it is not unset.
        if ($key -eq 'D1_FPS' -and $value -eq '') { continue }
        if ($key -in 'D1_SERVERS', 'D1_RELAY_URL') { $hosting[$key] = $value; continue }
        # D1: the player's own name for a This PC session (the item manager writes it); checked as the boot checks it.
        if ($key -eq 'D1_PLAYER_NAME') { $localPlayerName = $value; continue }
        $problem = Get-KnobProblem $key $value
        if ($problem) { Write-Warning "launcher.env line ${n}: $key $problem; ignored"; continue }
        if ($key.StartsWith('D1_LAUNCHER_')) { $own[$key] = $value } else { $knobs[$key] = $value }
    }
}
# Launcher sessions always have the D1 Video controls (the F10 panel), at 1920x1080 too, whatever launcher.env says: older Settings
# saves wrote D1_VIDEO=0 at that size. The lab profiles (lab-base.env) keep them off; this script's sessions are the launcher's.
# The emulator takes D1_FPS over a frame rate saved in config.json, and the launcher writes the render size for the session.
$knobs['D1_VIDEO'] = '1'
# Discord rich presence ("Destiny 1 Reimagined", with the session as its state line): on unless the settings say
# D1_DISCORD=0; a D1_DISCORD_STATE or D1_DISCORD_APP_ID there wins. An emulator build without these knobs ignores them.
# The Settings switch "Show what I'm playing in Discord" is D1_LAUNCHER_DISCORD (0 = off; the launcher's own key, so it is in $own).
if ($own['D1_LAUNCHER_DISCORD'] -eq '0') { $knobs['D1_DISCORD'] = '0' }
elseif (-not $knobs.Contains('D1_DISCORD') -or $knobs['D1_DISCORD'] -eq '') { $knobs['D1_DISCORD'] = '1' }
if (-not $knobs.Contains('D1_DISCORD_STATE')) {
    $knobs['D1_DISCORD_STATE'] = switch ($Session) { 'orbit' { 'In orbit' } 'mission1' { if ($activityName) { $activityName } else { 'A Guardian Rises' } } 'tower' { 'The Tower' } }
}

# The profile's [emulator] knobs, resolved the way d1-full-game.ps1 reads them (includes, later wins).
function Read-EmulatorKnobs([string]$Path, [string[]]$Stack = @()) {
    $out = [ordered]@{}
    if ($Stack -contains $Path) { throw "profile include cycle at $Path" }
    $section = ''
    foreach ($raw in Get-Content -LiteralPath $Path) {
        $line = $raw.Trim()
        if (-not $line -or $line.StartsWith('#')) { continue }
        if ($line -match '^@include\s+(\S+)$') {
            $inc = Join-Path (Split-Path $Path) $Matches[1]
            foreach ($e in (Read-EmulatorKnobs $inc ($Stack + $Path)).GetEnumerator()) { $out[$e.Key] = $e.Value }
            continue
        }
        if ($line -match '^\[(\w+)\]$') { $section = $Matches[1]; continue }
        if ($section -ne 'emulator') { continue }
        if ($line -match '^\??([A-Za-z_][A-Za-z0-9_]*)=(.*)$') {
            $key = $Matches[1]; $value = $Matches[2]
            # A value with a ${PLACEHOLDER} names a lab path: the lab scripts expand those, this does not.
            if ($value -notmatch '\$\{') { $out[$key] = $value }
        }
    }
    $out
}
function Resolve-Profile([string]$Wanted) {
    if (Test-Path -LiteralPath $Wanted -PathType Leaf) { return (Resolve-Path -LiteralPath $Wanted).Path }
    $found = @((Join-Path $Repo "ps4\profiles\$Wanted"), (Join-Path $Repo "ps4\profiles\$Wanted.env")) |
        Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1
    if (-not $found) { throw "profile not found: $Wanted (looked in ps4\profiles)" }
    $found
}
# Where the servers run (see the hosted-servers block below for the rule). Decided here because the Tower on our servers is Mission 1's
# own start (the hosted set plays Mission 1, then goes on to the Tower): it takes Mission 1's branch and profile, with the relay session 'tower'.
$Hosted = (Resolve-D1ServersMode $(if ($hosting.Contains('D1_SERVERS')) { $hosting['D1_SERVERS'] } else { '' })) -eq 'hosted'
if ($Activity -ne 0 -and $Session -ne 'mission1') { throw "-Activity $Activity needs -Session mission1: a story mission, strike or raid plays on the Mission 1 session (this one is $Session)." }
if ($Activity -ne 0 -and -not $Hosted) { throw "-Activity $Activity needs hosted servers (our servers): This PC cannot start a story mission, strike or raid." }
# #660 A tester release's Tower is Mission 1's own start on either servers: the player plays Mission 1, the post-game watch
# publishes the rewards screens and CONTINUE goes to the Tower (activity 165 on world-table-tower.txt). The lab's tower stays d1-full-game.ps1's.
$missionTower = $Session -eq 'tower' -and (Test-D1TesterMode)
$hostedTower = $Hosted -and $missionTower
if (-not $Profile) { $Profile = $env:D1_LAUNCHER_PROFILE }
if (-not $Profile) { $Profile = Join-Path $PSScriptRoot $(if ($Session -eq 'tower' -and -not $missionTower) { 'session-tower.env' } else { 'session-base.env' }) }
$profilePath = Resolve-Profile $Profile
$statusFilePath = if ($knobs.Contains('D1_DISCORD_STATUS_FILE')) {
    $knobs['D1_DISCORD_STATUS_FILE']
} else {
    Join-Path (Get-Loc Staging) "$Name\discord-status.json"
}

$pwsh = (Get-Process -Id $PID).Path

# -- hosted servers: the relay stands in for the local servers (hosted servers, "the VPS") ---------------------
# Hosted mode starts d1-relay client (Start-D1ContainedBoot.ps1 -Hosted) instead of the servers. Where the emulator's exe carries its
# own contained network the boot uses that (no lab adapter, firewall rule or hosts entry); an older one takes the lab network as before.
# The mode: launcher.env's D1_SERVERS (local or hosted) if it is there and not empty; otherwise hosted in tester mode and local
# in the lab (Resolve-D1ServersMode, D1Paths.ps1: the same rule the launcher uses).
# The mode is decided by launcher.env and tester mode alone: an ambient D1_SERVERS or D1_RELAY_* in this environment is neither read nor
# passed on to the emulator or the servers.
foreach ($ambient in @(Get-ChildItem env: | Where-Object { $_.Name -eq 'D1_SERVERS' -or $_.Name -like 'D1_RELAY_*' })) { Remove-Item -Path "env:$($ambient.Name)" }
# D1_PLAYER_NAME reaches the boot only from the launcher's hosted child environment; a This PC session never takes one from the tester's own.
# D1: a This PC session signs in with launcher.env's D1_PLAYER_NAME when it is a valid name (the local servers get the
# same name as --npid, so the Guardian stays the knobs' own); otherwise the default, as before.
if (-not $Hosted) {
    Remove-Item -Path env:D1_PLAYER_NAME -ErrorAction SilentlyContinue
    if ($localPlayerName -cmatch '^[A-Za-z0-9_-]{3,16}\z') { $env:D1_PLAYER_NAME = $localPlayerName }
}
# The relay's address: D1_LAUNCHER_RELAY_URL in this script's environment (the launcher sets it for this script only), else launcher.env's
# D1_RELAY_URL. It goes on from script to script in the environment under that name, never as an argument, -Set value, profile, receipt,
# dry-run line, log or error text: only d1-relay.exe's own command line carries it, and the contained boot takes it out of the
# environment before the emulator starts. Everywhere else it is shown as (hidden).
$relayUrl = if ($env:D1_LAUNCHER_RELAY_URL) { $env:D1_LAUNCHER_RELAY_URL } elseif ($hosting['D1_RELAY_URL']) { $hosting['D1_RELAY_URL'] } else { '' }
Remove-Item -Path env:D1_LAUNCHER_RELAY_URL -ErrorAction SilentlyContinue
# The boot reports the outcome of a hosted start here (ready, server-full, unknown-key or failed); this script reads it after the start
# (Wait-HostedOutcome), so that the relay's exact refusals end this script with their own code (Exit-Session's table), whatever session it is.
$statusFile = ''
# The install id: one lowercase UUIDv4 line, made once and kept. -NoWrite (a dry run) makes none.
function Get-D1InstallId([string]$Path, [switch]$NoWrite) {
    if (Test-Path -LiteralPath $Path -PathType Leaf) {
        $first = @(Get-Content -LiteralPath $Path -TotalCount 1 -ErrorAction SilentlyContinue)[0]
        $id = if ($first) { $first.Trim().TrimStart([char]0xFEFF) } else { '' }
        if ($id -cmatch '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$') { return $id }
    }
    $id = [guid]::NewGuid().ToString()
    if (-not $NoWrite) {
        New-Item -ItemType Directory -Force (Split-Path $Path) | Out-Null
        [IO.File]::WriteAllText($Path, $id + "`n", (New-Object Text.UTF8Encoding($false)))
    }
    $id
}
# The release version for the relay ('' when this is a developer checkout): RELEASE.txt's first line.
function Get-D1ReleaseVersion([string]$ReleaseFile) {
    if (-not (Test-Path -LiteralPath $ReleaseFile -PathType Leaf)) { return '' }
    $first = @(Get-Content -LiteralPath $ReleaseFile -TotalCount 1)[0]
    if ($first -match 'tester release (\S+)') { $Matches[1] } else { '' }
}
$relay = $null
if ($Hosted) {
    if (-not $relayUrl) { throw 'Hosted servers: no relay address set.' }
    $appData = Join-Path $env:LOCALAPPDATA 'd1reimagined'
    $keyFile = Join-Path $appData 'tester-key.txt'
    # The key is only checked for being there; it is never printed, logged or copied, and the relay gets the file's path.
    $keyLine = if (Test-Path -LiteralPath $keyFile -PathType Leaf) { @(Get-Content -LiteralPath $keyFile -TotalCount 1)[0] } else { '' }
    if (-not $keyLine -or -not $keyLine.Trim()) { throw 'Hosted servers: no tester key. Get one with /tester-key in the Discord.' }
    $relay = [ordered]@{
        KeyFile = $keyFile; Session = $Session
        InstallId = (Get-D1InstallId (Join-Path $appData 'install-id.txt') -NoWrite:$DryRun)
        Release = (Get-D1ReleaseVersion (Join-Path $Repo 'RELEASE.txt'))
    }
}

if (-not $DryRun) {
    $running = @(Get-Process shadPS4, d1-activity-host, d1-responder, shadnet-server -ErrorAction SilentlyContinue)
    if ($Hosted) { $running += @(Get-Process d1-relay -ErrorAction SilentlyContinue) }
    if ($running.Count) { throw "A lab run is active (process ids $($running.Id -join ', ')). Close the game window and wait a few seconds." }
}
if ($Hosted -and -not $DryRun) {
    # The address and the status file travel in the environment to the boot (see above); nothing else carries them.
    $env:D1_LAUNCHER_RELAY_URL = $relayUrl
    $statusFile = Join-Path ([IO.Path]::GetTempPath()) "d1-hosted-status-$PID.txt"
    Remove-Item -LiteralPath $statusFile -Force -ErrorAction SilentlyContinue
    $env:D1_LAUNCHER_STATUS_FILE = $statusFile
}
# Hosted: how the start ended, from the boot's status file ('' = not written). Waits up to $Seconds for it (the relay answers in
# seconds; 420 covers the relay's up to 300 s for a cold hosted set, and the emulator's 30 s for its network line). 'server-full' is the relay's exact refusal: this script then ends with 75
# ("wait and start again"), with the relay stopped by the boot. Any other outcome keeps the exit code and text it always had.
function Wait-HostedOutcome([int]$Seconds) {
    $deadline = (Get-Date).AddSeconds($Seconds)
    do {
        if ($statusFile -and (Test-Path -LiteralPath $statusFile -PathType Leaf)) {
            Start-Sleep -Milliseconds 200   # the boot writes it whole (a rename); this is for the file system's sake
            return ((@(Get-Content -LiteralPath $statusFile -TotalCount 1 -ErrorAction SilentlyContinue)[0]) + '').Trim()
        }
        if ($Seconds -le 0) { break }
        Start-Sleep -Milliseconds 500
    } while ((Get-Date) -lt $deadline)
    ''
}
# Status word the boot wrote -> exit code: 75 the relay said "refused: server full" (wait and start again), 76 "refused: unknown key".
$D1OutcomeExit = New-Object 'Collections.Generic.Dictionary[string,int]' ([StringComparer]::Ordinal)
$D1OutcomeExit['server-full'] = 75
$D1OutcomeExit['unknown-key'] = 76
function Exit-Session([int]$Code, [int]$WaitSeconds = 0) {
    if ($Hosted -and $statusFile) {
        $outcome = Wait-HostedOutcome $WaitSeconds
        Remove-Item -LiteralPath $statusFile -Force -ErrorAction SilentlyContinue
        if ($D1OutcomeExit.ContainsKey($outcome)) { exit $D1OutcomeExit[$outcome] }
        # The boot reported a failure (the relay or the emulator's contained network): an error code, whatever the script before returned.
        # So did a boot that said nothing in all that time: the launcher then stops what is still there.
        if ($Code -eq 0 -and ($outcome -ceq 'failed' -or ($WaitSeconds -gt 0 -and $outcome -eq ''))) { exit 1 }
    }
    exit $Code
}

# -- orbit and tower (not the Tower on hosted servers, which is mission1 below): the lab's own launcher, d1-full-game.ps1 ------------------------------------------------
if ($Session -in 'orbit', 'tower' -and -not $missionTower) {
    $stage = Join-Path (Get-Loc Staging) 'launcher'
    $set = @()
    # Only a settings override is passed on. The default is the profile's own ${RUN}/discord-status.json (an output the run folder
    # holds, which the readiness check does not demand to exist); an absolute default in a staging folder that is not made yet made
    # the check refuse the start: "MISSING D1_DISCORD_STATUS_FILE".
    if ($knobs.Contains('D1_DISCORD_STATUS_FILE') -and $statusFilePath -and -not $Hosted) { $set += "server:D1_DISCORD_STATUS_FILE=$statusFilePath" }   # hosted sessions start no local servers
    # Settings "Frame rate above 30": the 60 Hz engine clock patch ([launch] CLIENT_PATCH; ${REPO} is expanded by d1-full-game.ps1).
    if ($own['D1_LAUNCHER_FPS60'] -and $own['D1_LAUNCHER_FPS60'] -ne '0') { $set += 'launch:CLIENT_PATCH=${REPO}/ps4/patches/CUSA00219-56578-lab-orbit-60hz.xml' }
    if ($Hosted) {
        $set += @('launch:HOSTED=1', "launch:RELAY_KEY_FILE=$($relay.KeyFile)",
            "launch:RELAY_INSTALL_ID=$($relay.InstallId)", "launch:RELAY_RELEASE=$($relay.Release)", "launch:RELAY_SESSION=$($relay.Session)")
    }
    $planned = @()   # what a dry run says it would write

    if ($Session -eq 'orbit' -and $Hosted) { }   # the served Guardian is the hosted servers' own: nothing to build here
    elseif ($Session -eq 'orbit') {
        $gearedDir = Get-Loc Staging 'profile'
        $geared = Join-Path $gearedDir 'profile-geared-unlocked.bin'
        $flags = Join-Path $Setup 'd1-geared-profile-flags.ps1'
        # The profile is built once per staging folder, so a copy built by an older script keeps that script's
        # flags: before #706 the weapon slots stayed padlocked and the fixture's exotics (Gjallarhorn, Thousand
        # Yard Stare) sat hidden in them, refusing every other exotic. The build records the script's hash
        # next to the profile; a different hash (or none) builds it again.
        $stamp = "$geared.script-sha256"
        # A hash that cannot be read (a locked file) skips the check: the start goes on with the copy it has.
        $want = ''; $have = ''
        try { if (Test-Path -LiteralPath $flags) { $want = (Get-FileHash -LiteralPath $flags -Algorithm SHA256).Hash } } catch { $want = '' }
        try { if (Test-Path -LiteralPath $stamp) { $have = "$(Get-Content -LiteralPath $stamp -Raw)".Trim() } } catch { $have = '' }
        if ((Test-Path -LiteralPath $geared) -and $want -and $have -ne $want) {
            if ($DryRun) { $planned += "would rebuild $geared (built by an older d1-geared-profile-flags.ps1)" }
            else { Remove-Item -LiteralPath $geared, $stamp -Force -ErrorAction SilentlyContinue }
        }
        if (-not (Test-Path -LiteralPath $geared)) {
            if ($DryRun) { Show-Command 'once, if the geared profile is not built yet' @($pwsh, '-NoProfile', '-File', $flags) }
            else {
                try {
                    & $pwsh -NoProfile -File $flags; if ($LASTEXITCODE -ne 0) { throw "exit $LASTEXITCODE" }
                    if ($want -and (Test-Path -LiteralPath $geared)) { [IO.File]::WriteAllText($stamp, $want) }
                }
                catch {
                    # A build that failed after writing (its decode check) leaves no half-checked profile behind.
                    Remove-Item -LiteralPath $geared, $stamp -Force -ErrorAction SilentlyContinue
                    Write-Warning "The geared profile could not be built ($($_.Exception.Message)); serving the stock geared profile."
                }
            }
        }
        if (Test-Path -LiteralPath $geared) { $set += 'server:D1_PROFILE_FILE=${STAGING}/profile/profile-geared-unlocked.bin' }
    }
    else {
        # Lab run ec1 (build 56578, emulator fork d1 b5088541): mission 1 started at phase 6, the real completion,
        # CONTINUE, the reveal, Tower North. The start-phase table is the committed one plus the regions entry.
        $Fix = Get-Loc Fixtures
        $tableSrc = Join-Path $Fix 'scripts\activities.txt'
        $table = Join-Path $stage 'activities-start-phase-6.txt'
        $tableText = $null
        if (Test-Path -LiteralPath $tableSrc) {
            $rows = 0
            $tableText = (([IO.File]::ReadAllText($tableSrc) -replace "`r`n", "`n") -split "`n" | ForEach-Object {
                if ($_ -match '^164\s+act_cosmo_m0_highway\s' -and $_ -match '\sstart=113(\s|$)' -and $_ -notmatch '\sregions=') { $rows++; "$_ regions=5:104,6:105" } else { $_ }
            }) -join "`n"
            if ($rows -eq 0) {
                if ($DryRun) { $planned += "MISSING start-phase table: no `164 act_cosmo_m0_highway ... start=113` row without regions= in $tableSrc (the table changed?)" }
                else { throw "The start-phase activity table cannot be made: no '164 act_cosmo_m0_highway ... start=113' row without regions= in $tableSrc (the table changed?)." }
            }
        }
        else {
            if ($DryRun) { $planned += "MISSING activity table: $tableSrc" } else { throw "Missing $tableSrc" }
        }
        $planned += "would write: $table (ps4/fixtures/56578/scripts/activities.txt with regions=5:104,6:105 on its row 164)"
        $C = '${FIXTURES}/characters'
        $set += @(
            'server:D1_AH_SCRIPTS_START_PHASE=164:6',
            'server:D1_AH_SCRIPTS_ACTIVITIES=${STAGING}/launcher/activities-start-phase-6.txt',
            'server:D1_AH_SCRIPTS_LIST_RETRY=0',
            'server:D1_AH_SCRIPTS_START_DELAY=5',
            # The tutorial Guardian, as lab/gh2.ps1 serves it for the ending route.
            "server:D1_LOOT_GRANT=0x827dbaf0=0xd100000000000401:$C/grants/khvostov-3598.bin|$C/grants/profile-tutorial-th.bin",
            "server:D1_LOOT_GRANT_ROSTER=$C/roster-def1200-helm-saint14",
            "server:D1_PROFILE_FILE=$C/profile-tutorial-t.bin",
            "server:D1_INVENTORY=$C/inventory-tutorial",
            "server:D1_ROSTER_DIR=$C/rosters-f0-tutorial",
            'server:D1_UNLOCK_FLAGS=98,419,433,440,830,832,833,834,2480,2539,2549,2667,2668,2669,2670,3520,3527,3531,3533,3534,3535,3536,3544,3558,3568,3587,3594,3595,3912,5015,5021,5436,5987,5998,6018,6029'
        )
        $towerNpcs = $own['D1_LAUNCHER_TOWER_NPCS'] -and $own['D1_LAUNCHER_TOWER_NPCS'] -ne '0'
        $stageMission = Join-Path $stage 'mission'
        $npcTool = Join-Path $Setup 'd1-tower-npcs.py'
        $python = (Get-Command python -ErrorAction SilentlyContinue).Source
        if ($towerNpcs) {
            if (-not (Test-Path -LiteralPath $npcTool)) {
                $m = "MISSING tools/ps4_setup/d1-tower-npcs.py (PR #438: not in this checkout; update the checkout or turn Tower characters off)"
                if ($DryRun) { $planned += $m } else { throw $m.Substring(8) }
            }
            if (-not $python) { $m = 'MISSING python on PATH (d1-tower-npcs.py needs it)'; if ($DryRun) { $planned += $m } else { throw $m.Substring(8) } }
            $list = 'sensor-clients-city_tower_all-areas.txt'
            $planned += "would copy $(Join-Path $Fix 'mission') to $stageMission, run: python -I $npcTool --out $(Join-Path $stageMission $list) --fixtures $Fix"
            $planned += "would swap, in $(Join-Path $stageMission 'world-table-cine-live.txt'), the two Tower rows' list sensor-clients-city_tower_default1-squads.txt for $list"
            $set += @('server:D1_AH_WORLD_TABLE=${STAGING}/launcher/mission/world-table-cine-live.txt', 'server:D1_AH_SENSOR_AUTHORITY=3,1,0')
            if (-not $DryRun) {
                if (Test-Path -LiteralPath $stageMission) { Remove-Item -LiteralPath $stageMission -Recurse -Force }
                New-Item -ItemType Directory -Force $stage | Out-Null
                Copy-Item -LiteralPath (Join-Path $Fix 'mission') -Destination $stageMission -Recurse
                & $python -I $npcTool --out (Join-Path $stageMission $list) --fixtures $Fix
                if ($LASTEXITCODE -ne 0) { throw "d1-tower-npcs.py failed (exit $LASTEXITCODE)" }
                $tablePath = Join-Path $stageMission 'world-table-cine-live.txt'
                $tt = [IO.File]::ReadAllText($tablePath)
                $old = 'sensor-clients-city_tower_default1-squads.txt'
                $count = ([regex]::Matches($tt, [regex]::Escape($old))).Count
                if ($count -ne 2) { throw "Expected the Tower's list named twice in $tablePath, found $count (upstream's table changed?)" }
                [IO.File]::WriteAllText($tablePath, $tt.Replace($old, $list))
            }
        }
        if (-not $DryRun) {
            New-Item -ItemType Directory -Force $stage | Out-Null
            [IO.File]::WriteAllText($table, $tableText + "`n")
        }
    }

    # The settings' emulator knobs, every one optional (`?`): an emulator build without it drops it and says so.
    # d1-full-game.ps1's @include takes a name without blanks, so the generated profile sits in a folder beside
    # the base profile's (tools/launcher/.generated, git-ignored) and includes it by a relative name.
    $genDir = Join-Path $PSScriptRoot '.generated'
    $gen = Join-Path $genDir "settings-$Name.env"
    $includeName = if ((Split-Path $profilePath) -eq $PSScriptRoot) { '../' + (Split-Path $profilePath -Leaf) } else { $profilePath }
    if ($includeName -match '\s') { throw "The profile $profilePath is outside tools/launcher and its path has a blank, which d1-full-game.ps1's @include cannot take. Put the profile in tools/launcher or in a folder without blanks." }
    $genText = @('# Generated by tools/launcher/Start-D1Session.ps1 from the Settings window; every knob is optional.',
        "@include $includeName", '', '[emulator]')
    foreach ($k in $knobs.Keys) { $genText += "# Destiny.exe Settings: $k"; $genText += "?$k=$($knobs[$k])" }
    # The tester terms are accepted: the play trace goes in the run folder, beside the emulator log (the run's boot folder). Last, so it wins.
    if ($PlayTrace) { $genText += '# Destiny.exe tester terms: D1_PLAYTRACE'; $genText += '?D1_PLAYTRACE=${RUN}/boot/playtrace.txt' }
    New-Item -ItemType Directory -Force $genDir | Out-Null
    [IO.File]::WriteAllLines($gen, $genText)
    try {
        $fullArgs = @('-NoProfile', '-File', (Join-Path $Setup 'd1-full-game.ps1'), '-Name', $Name, '-Profile', $gen)
        $set += "launch:MINUTES=$Minutes"
        $fullArgs += @('-Set', ($set -join ','))
        if ($DryRun) {
            $planned
            if ($Hosted) { "hosted servers: d1-relay.exe client --url (hidden) --key-file $($relay.KeyFile) --install-id $($relay.InstallId) --release `"$($relay.Release)`" --session $($relay.Session) (no local server starts; the tester key is not printed)" }
            "would write: $gen, a profile of the settings' knobs (all optional) with '@include $includeName' (a relative name, so a repository path with blanks works)"
            if ($PlayTrace) { 'play trace: D1_PLAYTRACE=<run folder>\boot\playtrace.txt (the run folder the emulator log goes to; the lab launcher expands the run''s ${RUN})' }
            Show-Command $Session (@($pwsh) + $fullArgs + '-DryRun')
            ''
            & $pwsh @fullArgs -DryRun
            exit $LASTEXITCODE
        }
        & $pwsh @fullArgs
        $code = $LASTEXITCODE
        # d1-full-game.ps1 returns once the boot is started: hosted, wait here for the relay's answer (ready, or the refusal) before the session is over.
        if ($code -eq 0) { Exit-Session 0 420 } else { Exit-Session $code }
    }
    finally { Remove-Item -LiteralPath $gen -Force -ErrorAction SilentlyContinue }   # read once at the start: nothing is left in the repository
}

# -- mission1: d1-agr-run.ps1 and the post-game watch ----------------------------------------------
$profileKnobs = Read-EmulatorKnobs $profilePath
# d1-agr-run.ps1 quotes every path it hands to a child process (ConvertTo-D1ProcessArg), so a folder with a blank in its path
# works as it is. Where the drive has 8.3 short names the short name is still used (the D1_* location variables the lab's path
# resolver reads first, and this repository's scripts); where it has none the long path is passed on unchanged.
function Get-ShortPath([string]$Path) {
    if ($Path -notmatch '\s') { return $Path }
    try {
        $fso = New-Object -ComObject Scripting.FileSystemObject
        if (Test-Path -LiteralPath $Path -PathType Container) { $short = $fso.GetFolder($Path).ShortPath }
        elseif (Test-Path -LiteralPath $Path -PathType Leaf) { $short = $fso.GetFile($Path).ShortPath }
        else { $short = Join-Path (Get-ShortPath (Split-Path $Path)) (Split-Path $Path -Leaf) }
        if ($short -match '\s') { return $Path }   # no 8.3 name on this drive
        $short
    }
    catch { $Path }   # no COM (not Windows), or the path is gone: the long path, quoted by the callee
}
foreach ($pair in @(@('Fixtures', 'D1_FIXTURES'), @('Staging', 'D1_STAGING'), @('Workspace', 'D1_WORKSPACE'))) {
    if ($pair[0] -eq 'Workspace' -and (Test-D1TesterMode) -and -not (Test-D1PathSet Workspace)) { continue }   # tester mode has no lab workspace
    $full = Get-Loc $pair[0]
    $short = Get-ShortPath $full
    if ($short -ne $full) { Set-Item -Path "env:$($pair[1])" -Value $short }
}
$SetupRun = Get-ShortPath $Setup
$Fix = Get-Loc Fixtures
$S = Get-Loc Staging
$mission = Join-Path $Fix 'mission'
# The Tower (tester release) is the hosted tower session's schedule: A Guardian Rises skipped to its completion, then the post-game
# screens, with the steps held while a slice loads (#625). Mission 1 is played by hand.
$steps = Join-Path $mission $(if ($missionTower) { 'lab-agr-quick-only-steps.txt' } else { 'agr-steps-hand-played.txt' })
$unlock = '98,308,419,440,834,2668,3391,5021,5998,6029,433,2539,2549,3558,3587,3520,3527,3531,3533,3534,3535,3536,3544,3568,3594,3595,305,2669,2670,3389'
# Prebuilt servers (D1_SERVER_BIN, tester mode) hold d1-oracle too; else the lab workspace's build.
$serverBin = Get-D1ServerBin
$exeSuffix = if (($PSVersionTable.PSEdition -eq 'Desktop') -or $IsWindows) { '.exe' } else { '' }
$oracle = if ($serverBin) { Join-Path $serverBin "d1-oracle$exeSuffix" } else { Get-Loc Workspace 'd1-server\target\release\d1-oracle.exe' }
$V = Join-Path $Fix 'vendor'
$extra = @(
    "D1_AH_WORLD_TABLE=$(Join-Path $mission 'world-table-tower.txt')",
    'D1_AH_WORLD_PERIOD_MS=33.333333',
    'D1_AH_SENSE_SCHEMAS=1:0x80800357,2:0x808005D9,3:0x80800830,4:0x80800387,0xC:0x80802C30,0x18:0x8080048A,0x1C:0x808005C3,0x27:0x80802B18',
    "D1_PROFILE_PUSH_FILE=$S\profile-push.bin",
    'D1_INACTIVITY_MS=86400000',
    "D1_AH_SENSOR_CACHE=$S\sensor-cache",
    # #317 The activity host encodes the mission's 36 step lists before the game can start. Through the client's own codec that is
    # about 12 s each, so the first start (no cache yet) took 7 minutes and more. The native encoder writes the same 78 frames in
    # seconds. The host's other messages go through it too, as they already do for orbit and tower (full-game.env).
    'D1_RSAT_NATIVE=1'
)
if ($statusFilePath) { $extra += "D1_DISCORD_STATUS_FILE=$statusFilePath" }
if ($missionTower) { $extra += 'D1_AH_HOLD_STEPS_IN_SLICE_LOAD=1' }   # as the hosted tower session (#625)
if (Test-Path -LiteralPath $oracle) {
    $extra += @("D1_ACCOUNT_FILE=$V\account-currencies.bin", "D1_ACCOUNT_PUSH_FILE=$S\account-push.bin",
        "D1_VENDOR_SALES=$V\vendor-sales.tsv", "D1_VENDOR_PROFILE_OBJ=$V\vendor-profile.obj",
        "D1_VENDOR_ITEM_TEMPLATE=$V\vendor-item-template.obj", 'D1_VENDOR_ACCOUNT_SLOTS=308:869:25000,309:873:500,310:4548:200',
        "D1_ORACLE=$oracle")
}
$agr = @($pwsh, '-NoProfile', '-File', (Join-Path $SetupRun 'd1-agr-run.ps1'), '-Name', $Name, '-Minutes', "$Minutes",
    '-UnlockFlags', $unlock, '-Extra', ($extra -join ','), '-Steps', $steps, '-HostTimeoutSeconds', '1800')
if ($Hosted) {
    # d1-agr-run.ps1 quotes every argument with ConvertTo-D1ProcessArg; keep the 8.3 name when available.
    $agr += @('-Hosted', '-RelayKeyFile', (Get-ShortPath $relay.KeyFile), '-RelayInstallId', $relay.InstallId, '-RelaySession', $relay.Session)
    if ($Activity -gt 0) { $agr += @('-RelayActivity', "$Activity") }   # the relay client's --activity (Start-D1ContainedBoot.ps1)
    if ($relay.Release) { $agr += @('-RelayRelease', $relay.Release) }
}
# Settings "Frame rate above 30": the 60 Hz engine clock patch instead of d1-lab-served.ps1's default (the stock 30 Hz one).
$fps60 = $own['D1_LAUNCHER_FPS60'] -and $own['D1_LAUNCHER_FPS60'] -ne '0'
if ($fps60) { $agr += @('-ClientPatch', (Join-Path $Repo 'ps4\patches\CUSA00219-56578-lab-orbit-60hz.xml')) }
if (Test-D1TesterMode) { $agr += '-NoAutoSkip' }   # tester sessions: cutscenes play and the player skips (the lab keeps auto-skipping)
$watch = @($pwsh, '-NoProfile', '-File', (Join-Path $SetupRun 'd1-agr-postgame-watch.ps1'), '-Name', $Name)

# The emulator's knobs: the profile's, then the settings' (an empty value unsets).
$env_ = [ordered]@{}
foreach ($e in $profileKnobs.GetEnumerator()) { $env_[$e.Key] = $e.Value }
# #474 Discord presence: the emulator and servers use the same default or settings override (an empty value disables the file).
$env_['D1_DISCORD_STATUS_FILE'] = $statusFilePath
foreach ($e in $knobs.GetEnumerator()) { $env_[$e.Key] = $e.Value }
# The tester terms are accepted: the play trace, in the session's folder (d1-agr-run.ps1 makes it before the boot starts the emulator).
if ($PlayTrace) { $env_['D1_PLAYTRACE'] = Join-Path (Get-Loc Staging) "$Name\playtrace.txt" }

if ($DryRun) {
    'session mission1 (A Guardian Rises, hand-played)'
    if ($Activity -gt 0) { "activity $Activity ($activityName): the relay client gets --activity $Activity" }
    if ($hostedTower) { 'the Tower on hosted servers: Mission 1''s start; the relay session is tower (the hosted set plays Mission 1, then goes on to the Tower)' }
    elseif ($missionTower) { 'the Tower on This PC: Mission 1''s start; the post-game watch publishes the rewards screens and CONTINUE goes to the Tower' }
    'emulator environment (profile ' + (Split-Path $profilePath -Leaf) + ', then the settings; empty = unset):'
    $env_.GetEnumerator() | ForEach-Object { '  {0,-26} {1}' -f $_.Key, $(if ($_.Value -eq '') { '(unset)' } else { $_.Value }) }
    if ($Hosted) { "hosted servers: d1-relay.exe client --url (hidden) --key-file $($relay.KeyFile) --install-id $($relay.InstallId) --release `"$($relay.Release)`" --session $($relay.Session)$(if ($Activity -gt 0) { " --activity $Activity" }) (started by d1-lab-served.ps1 instead of the servers; the tester key is not printed)" }
    "would remove before the start: $S\profile-push.bin, .item, .soid, $S\ah-control.txt, $S\account-push.bin"
    if ($Hosted) { 'post-game screens: not started (the hosted servers run their own copy)' } else { Show-Command 'background, hidden: the post-game screens' $watch }
    Show-Command 'waits for "in gameplay (112)"' $agr
    'inputs:'
    $inputs = @(@('schedule', $steps), @('world table', (Join-Path $mission 'world-table-tower.txt')), @('d1-agr-run.ps1', $agr[3]), @('post-game watch', $watch[3]))
    foreach ($i in $inputs) { '  {0,-8} {1}: {2}' -f $(if (Test-Path -LiteralPath $i[1]) { 'ok' } else { 'MISSING' }), $i[0], $i[1] }
    '  {0,-8} d1-oracle (vendor purchases): {1}' -f $(if (Test-Path -LiteralPath $oracle) { 'ok' } else { 'absent' }), $oracle
    exit 0
}

foreach ($f in $steps, (Join-Path $mission 'world-table-tower.txt')) {
    if (-not (Test-Path -LiteralPath $f -PathType Leaf)) { throw "Missing $f" }
}
New-Item -ItemType Directory -Force (Join-Path $S 'sensor-cache') | Out-Null
foreach ($f in 'profile-push.bin', 'profile-push.item', 'profile-push.soid', 'ah-control.txt', 'account-push.bin') {
    Remove-Item -LiteralPath (Join-Path $S $f) -Force -ErrorAction SilentlyContinue
}
foreach ($e in $env_.GetEnumerator()) {
    if ($e.Value -eq '') { Remove-Item -Path "env:$($e.Key)" -ErrorAction SilentlyContinue } else { Set-Item -Path "env:$($e.Key)" -Value $e.Value }
}
# Beside the session, hidden: the post-game pushes. It waits for this run's host log by name. Hosted servers run their own
# copy beside the servers, so none starts here.
if (-not $Hosted) {
    Start-Process -FilePath $watch[0] -WindowStyle Hidden -ArgumentList @($watch[1..($watch.Count - 1)] | ForEach-Object { ConvertTo-D1ProcessArg $_ }) | Out-Null
}
& $agr[0] $agr[1..($agr.Count - 1)]
Exit-Session $LASTEXITCODE

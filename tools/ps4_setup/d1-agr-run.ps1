param(
    [Parameter(Mandatory)][string]$Name,
    # Extra NAME=VALUE server variables (comma-joined), appended to the tutorial set.
    [string]$Extra = '',
    # Optional execute breakpoint (eboot-relative) and register peeks for d1-watchwrite.
    [string]$WatchExec = '',
    [string[]]$Peek = @(),
    [int]$WatchSeconds = 220,
    # Raw d1-watchwrite arguments (e.g. --read ADDR) instead of -WatchExec.
    [string[]]$WatchArgs = @(),
    # The mission schedule: the repo's (ps4/fixtures/56578/mission), or one promoted with
    # d1-agr-steps.py --promote-steps.
    [string]$Steps = (& "$PSScriptRoot\D1Paths.ps1" Fixtures 'mission\agr-steps-divide.txt'),
    # The served profile. profile-tutorial-t.bin is the unarmed tutorial Guardian (no weapons in the
    # inventory or the roster) who owes the starter Khvostov as pending loot.
    [string]$Profile = (& "$PSScriptRoot\D1Paths.ps1" Fixtures 'characters\profile-tutorial-t.bin'),
    # -Geared: the old fixture (geared inventory and roster, hand cannon in hand, no rifle grant).
    [switch]$Geared,
    # Session length passed to d1-lab-served.ps1 (its default is 90 minutes).
    [int]$Minutes = 90,
    # Unlock-flag indices served on the 503/205 pair list. Not 308 or 3391 by default: the Tower's own
    # activity (index 0) requires both CLEAR (notes/ps4-56578-tower-social-vendors-2026-10-30.md).
    # lab/tower-route serves both, as run sense73 did (it reaches the Tower through 165).
    [string]$UnlockFlags = '98,419,433,440,830,832,833,834,2480,2539,2549,2667,2668,2669,2670,3520,3527,3531,3533,3534,3535,3536,3544,3558,3568,3587,3594,3595,3912,5015,5021,5436,5987,5998,6018,6029',
    # A cold shader/content load can take longer than the old 200-second world wait.
    [ValidateRange(1, 3600)][int]$WorldTimeoutSeconds = 900,
    # The host encodes every mission-step list before it listens; a long schedule (25 steps with
    # dropship pilot images) took about 6 minutes in run sense41, past the old fixed 300 s.
    [ValidateRange(1, 3600)][int]$HostTimeoutSeconds = 900,
    # The client patch, passed to d1-lab-served.ps1 (empty: its default, lab-orbit.xml).
    [string]$ClientPatch = '',
    # Tester sessions: cutscenes play and the player skips; this script presses no skip key.
    [switch]$NoAutoSkip,
    # Hosted servers (Start-D1Session.ps1 with D1_SERVERS=hosted): the relay is started instead of the servers. The relay's
    # settings are passed explicitly (never read from the environment); the tester key is a file path, never the key.
    # The relay's address is not a parameter: it travels in the environment (D1_LAUNCHER_RELAY_URL), never as an argument.
    [switch]$Hosted,
    [string]$RelayKeyFile = '',
    [string]$RelayInstallId = '',
    [string]$RelayRelease = '',
    [string]$RelaySession = '',
    # A story mission, strike or raid (its 56578 index) for the hosted set to play: the relay client's --activity (mission1 only).
    [ValidateRange(0, 65535)][int]$RelayActivity = 0
)
# A Guardian Rises tutorial lab boot: title (X), skip the opening Mars
# cinematic in character:prologue (X, then O - left playing it can trip the BLOCK_DETECT watchdog),
# then skip the revival and wake-up cutscenes (the host ends them on incident 1726) and wait for the
# teleport to 112. Keep the emulator window focused: input only reaches the focused window.
$ErrorActionPreference = 'Continue'
. "$PSScriptRoot\D1Paths.ps1"
$existing = @(Get-Process shadPS4, d1-activity-host, d1-responder, shadnet-server, d1-relay -ErrorAction SilentlyContinue)
if ($existing.Count) { throw "Refusing to replace an active lab run (process ids: $($existing.Id -join ', ')). End that run first." }
if (-not (Test-Path -LiteralPath $Steps -PathType Leaf)) { throw "Missing mission schedule: $Steps" }
$runStartedAt = Get-Date
Start-Sleep 3
$B = Get-D1Path Fixtures 'characters'   # served characters (ps4/fixtures/56578)
$D = Get-D1Path Staging $Name
New-Item -ItemType Directory -Force $D | Out-Null
# Milestones also go to RUN\launcher.log: d1-agr-replay.py waits there for "in gameplay (112)" even
# when nobody redirected this script's output (run divide22 waited forever for a boot.log).
$LaunchLog = "$D\launcher.log"
Set-Content -LiteralPath $LaunchLog -Value "launch $(Get-Date -Format o) $Name"
function Say($m) { $m; Add-Content -LiteralPath $LaunchLog -Value $m }
# The launcher's bug report finds a run through a "run folder: <path> (manifest.json..." line of its start log (the paren text is
# only for people; the report reads up to " (manifest.json"). It is said by Publish-BootFolder once the contained boot's own
# folder exists (the servers', relay's and emulator's logs are there), not before: a start that fails in its first seconds names
# no run, so the launcher keeps the log of the run before it as destiny-launcher.prev.log.
$L = Get-D1Path ShadPS4 'user\log\shad_log.txt'
$pad = (Join-Path $PSScriptRoot 'd1-pad.ps1')
# Prebuilt servers (D1_SERVER_BIN, tester mode) run from that folder (d1-lab-served.ps1 passes it on); else the workspace's build.
$serverBin = Get-D1ServerBin
$hostExe = if ($serverBin) { Join-Path (Get-Item -LiteralPath $serverBin).FullName 'd1-activity-host.exe' } else { Get-D1Path Workspace 'd1-server\target\release\d1-activity-host.exe' }
# The Breach props (lights, barrier, rifle) are created by the client only while it holds their
# authority block: every block assigned to machine 3 (the client's machine in bubble 3), not yet
# applied, so the client acknowledges it and keeps it (notes 26 Oct).
$x = "D1_AH_MISSION_STEPS=$Steps,D1_AH_SENSOR_AUTHORITY=3,1,0"
# The live control file: d1-agr-replay.py opens the garage door through it (`clients GROUP PATH`).
# Run 18 was launched without it, and its replay stopped at the garage with the list unconsumed.
if ($Extra -notmatch 'D1_AH_CONTROL_FILE=') {
    $x += ",D1_AH_CONTROL_FILE=$(Get-D1Path Staging 'ah-control.txt')"
}
if (-not $Geared) {
    # The unarmed tutorial: weaponless inventory and peer roster. Claiming the Breach rifle (601)
    # grants the Khvostov (item + profile with the primary slot unlocked) and equips it (peer cards).
    $GD = "$B\grants"
    $x += ",D1_INVENTORY=$B\inventory-tutorial,D1_ROSTER_DIR=$B\rosters-f0-tutorial"
    $x += ",D1_LOOT_GRANT=0x827dbaf0=0xd100000000000401:$GD\khvostov-3598.bin|$GD\profile-tutorial-th.bin"
    # The cards served after the rifle: the Khvostov's full weapon-stat table, as ending-run serves.
    # grants/rosters-f0-tutorial-khv carries an all-zero table, which the stat group maps to Impact 2
    # (about a tenth of the damage; continuation notes 27 Oct).
    $x += ",D1_LOOT_GRANT_ROSTER=$B\roster-def1200-helm-saint14"
}
if ($Extra) { $x += ",$Extra" }
if ($RelayActivity -gt 0 -and (-not $Hosted -or $RelaySession -ne 'mission1')) { throw '-RelayActivity needs -Hosted and -RelaySession mission1' }
$served = @('-NoProfile', '-File', (Join-Path $PSScriptRoot 'd1-lab-served.ps1'), '-Name', $Name,
    '-Profile', $Profile, '-Minutes', "$Minutes",
    '-UnlockFlags', $UnlockFlags,
    '-Extra', $x)
if ($ClientPatch) { $served += '-ClientPatch', $ClientPatch }
if ($Hosted) {
    $served += @('-Hosted', '-RelayKeyFile', $RelayKeyFile, '-RelayInstallId', $RelayInstallId, '-RelaySession', $RelaySession)
    if ($RelayActivity -gt 0) { $served += @('-RelayActivity', "$RelayActivity") }
    if ($RelayRelease) { $served += @('-RelayRelease', $RelayRelease) }
}
# Start-Process joins an argument list with blanks and adds no quotes: each argument (the script, the profile, the key file, the
# -Extra string with its paths) goes through ConvertTo-D1ProcessArg, so a path with a blank stays one argument.
$servedProc = Start-Process pwsh -WindowStyle Hidden -ArgumentList @($served | ForEach-Object { ConvertTo-D1ProcessArg $_ }) -PassThru
# Hosted servers: when the boot refuses (the relay's refusal, a missing firewall rule, a bind failure) it writes boot-refused.txt
# into its run folder, and the session script ends. Say why at once instead of waiting out the emulator's start-up timeout.
$script:BootFolderSaid = $false
function Publish-BootFolder {
    if ($script:BootFolderSaid) { return }
    $dirs = @(Get-ChildItem -LiteralPath (Get-D1Path Staging 'contained-boot') -Directory -Filter "*-$Name" -ErrorAction SilentlyContinue |
        Where-Object { $_.CreationTime -ge $runStartedAt.AddSeconds(-5) } | Sort-Object CreationTime -Descending)
    if ($dirs.Count) {
        $script:BootFolderSaid = $true
        # Out-Host: WaitFor and WaitForHost call this inside their loops, and their output is the value `if` tests.
        Say "run folder: $($dirs[0].FullName) (manifest.json is not copied; the servers', relay and emulator logs of this start, relay-session.txt)" | Out-Host
    }
}
function Stop-HostedStart($why) {
    Say "REFUSED: $why" | Out-Host   # not output: `if (WaitFor ...)` would collect it, and `exit` would throw it away
    # What this script started is stopped by its pid (the boot stops its emulator and relay by pid, up to 15 s plus 10 s each, then ends itself; the wait is for that).
    if ($servedProc -and -not $servedProc.HasExited) {
        $servedProc.WaitForExit(90000) | Out-Null   # longer than the boot's own stops can take (emulator 15 s, each server 10 s)
        if (-not $servedProc.HasExited) { Stop-Process -Id $servedProc.Id -Force -ErrorAction SilentlyContinue }
    }
    exit 2
}
# The one line this script says when the emulator ended while a start wait was running, from the "exited" line of the boot's
# emulator-exit.log (seconds, exit code and meaning as the boot wrote them), or $null when the line is not that shape.
function Get-D1EmulatorExitText([string]$Line) {
    if ($Line -notmatch '^exited \S+ pid=\d+ after=(\d+)s code=(-?\d+|\?) hex=(0x[0-9A-Fa-f]{8}|\?) window=(yes|no) meaning=(.*)$') { return $null }
    $seconds = $Matches[1]; $hex = $Matches[3]; $window = $Matches[4]; $meaning = $Matches[5].Trim()
    $seen = if ($window -eq 'yes') { 'It had opened a window.' } else { 'It did not open a window.' }
    if ($meaning -eq 'stopped by the session') { return "The game's emulator was stopped $seconds s after it started (by the session). $seen" }
    $what = if ($hex -eq '?') { 'its exit code could not be read' } elseif ($meaning -and $meaning -ne '-') { "exit code ${hex}: $meaning" } else { "exit code $hex" }
    "The game's emulator closed $seconds s after it started ($what). $seen"
}
# Ends this script at once (exit 2, through Stop-HostedStart) when the start cannot go on: the boot refused it (hosted: any refusal; local:
# the emulator's own text), the emulator has ended (the "exited" line of emulator-exit.log, window or not), or the boot process has ended.
# Called by every wait, so it costs the wait one look at the run folder every few seconds. It writes boot-refused.txt only when there is none.
function Stop-IfHostedFailed {
    Publish-BootFolder
    $why = $null
    $dirs = @(Get-ChildItem -LiteralPath (Get-D1Path Staging 'contained-boot') -Directory -Filter "*-$Name" -ErrorAction SilentlyContinue |
        Where-Object { $_.CreationTime -ge $runStartedAt.AddSeconds(-5) })
    $firstRefusal = $null
    foreach ($d in $dirs) {
        $f = Join-Path $d.FullName 'boot-refused.txt'
        if (Test-Path -LiteralPath $f -PathType Leaf) {
            $first = (@(Get-Content -LiteralPath $f -TotalCount 1)[0])
            if (-not $firstRefusal) { $firstRefusal = $first }
            # Local servers: only an emulator that ended or never started ("The game's emulator closed 2 s after it started ...", written by
            # Start-D1ContainedBoot.ps1) ends the wait on its refusal; another local refusal ends it through the boot process below.
            if ($Hosted -or ($first -like "The game's emulator *")) { $why = $first; break }
        }
    }
    if (-not $why) {
        foreach ($d in $dirs) {
            $x = Join-Path $d.FullName 'emulator-exit.log'
            if (-not (Test-Path -LiteralPath $x -PathType Leaf)) { continue }
            $raw = [string](Get-Content -LiteralPath $x -Raw -ErrorAction SilentlyContinue)
            if (-not $raw.EndsWith("`n")) { continue }   # still being written: the next look has the whole line
            $exited = @($raw -split "`r?`n" | Where-Object { $_ -like 'exited *' } | Select-Object -First 1)
            if ($exited.Count -and $exited[0] -match '^exited \S+ pid=\d+ after=\d+s code=0 hex=0x00000000 window=yes meaning=closed normally$') {
                Say 'emulator closed normally; ending start wait' | Out-Host
                if ($servedProc -and -not $servedProc.HasExited) {
                    $servedProc.WaitForExit(90000) | Out-Null
                    if (-not $servedProc.HasExited) { Stop-Process -Id $servedProc.Id -Force -ErrorAction SilentlyContinue }
                }
                exit 0
            }
            $text = if ($exited.Count) { Get-D1EmulatorExitText $exited[0] } else { $null }
            if ($text) {
                $why = $text
                $f = Join-Path $d.FullName 'boot-refused.txt'
                if (-not (Test-Path -LiteralPath $f)) { try { [IO.File]::AppendAllText($f, "$text`r`n") } catch { } }   # never a second refusal over an existing one
                break
            }
        }
    }
    if (-not $why -and $servedProc.HasExited) {
        $why = if ($Hosted) { "Hosted servers: the session script ended (exit $($servedProc.ExitCode)) before the game started; see $(Get-D1Path Staging)\$Name.console" }
               elseif ($firstRefusal) { $firstRefusal }
               else { "The game's emulator did not run: the start script ended (exit $($servedProc.ExitCode)) before the game started; see $(Get-D1Path Staging)\$Name.console" }
    }
    if ($why) { Stop-HostedStart $why }
}
function WaitFor($pattern, $seconds) {
    $t = 0
    while ($t -lt $seconds) {
        Stop-IfHostedFailed
        $client = @(Get-Process shadPS4 -ErrorAction SilentlyContinue | Where-Object { $_.StartTime -ge $runStartedAt })
        if ($client.Count -eq 1 -and (Test-Path $L) -and (Get-Item -LiteralPath $L).LastWriteTime -ge $runStartedAt -and
            (Select-String -Path $L -Pattern $pattern -Quiet)) { return $true }
        Start-Sleep 3; $t += 3
    }
    Say "TIMEOUT waiting for $pattern" | Out-Host; return $false
}
function Skip {
    & $pad -Keys 'Hold:A:80,Hold:D:80' | Out-Null
    & $pad -Keys NumPad2 | Out-Null; Start-Sleep 1; & $pad -Keys NumPad6 | Out-Null
}
function WaitForHost($seconds) {
    $deadline = (Get-Date).AddSeconds($seconds)
    while ((Get-Date) -lt $deadline) {
        Stop-IfHostedFailed
        foreach ($listener in @(Get-NetTCPConnection -LocalPort 4110 -State Listen -ErrorAction SilentlyContinue)) {
            $server = Get-Process -Id $listener.OwningProcess -ErrorAction SilentlyContinue
            if ($server -and $server.StartTime -ge $runStartedAt -and
                $server.Path -eq $hostExe) {
                Say "activity host ready (pid $($server.Id), port 4110)" | Out-Host
                return $true
            }
        }
        Start-Sleep 3
    }
    Say 'TIMEOUT waiting for this run''s activity host on port 4110' | Out-Host
    return $false
}
# The state the client says it is in now: the newest "Entering state" line of this start's log ($null when there is none yet).
function Get-D1ClientState {
    if (-not (Test-Path -LiteralPath $L)) { return $null }
    $m = @(Select-String -Path $L -Pattern "Entering state '([^']+)'" -ErrorAction SilentlyContinue | Select-Object -Last 1)
    if ($m.Count) { return $m[0].Matches[0].Groups[1].Value }
    $null
}
# --- the waits of the start ---
# Limits (seconds). A wait that times out ends the script (exit 2), so each is one a slow first start meets:
#  - local bootflow:start: the boot waits up to 600 s for the activity host and starts the emulator only after that, so the host's limit plus 300 s
#    for the emulator's own start (was 300; the launcher passes 1800 for the host, so 2100; the default 900 gives 1200);
#  - the prologue: a cold start can need as long as the world does (was 300, which only skipped the prologue handling when it ran out);
#  - activity:in_world: at least 1800 (was $WorldTimeoutSeconds, 900 by default, and a timeout was not acted on);
#  - the teleport: 600 when this script presses the skips (was 150, and not acted on), 1800 when a person watches the cutscenes.
$StartWaitSeconds = $HostTimeoutSeconds + 300
$PrologueWaitSeconds = $WorldTimeoutSeconds
$InWorldWaitSeconds = [Math]::Max($WorldTimeoutSeconds, 1800)
$TeleportWaitSeconds = $(if ($NoAutoSkip) { 1800 } else { 600 })
Start-Sleep 20
Publish-BootFolder   # the boot's folder usually exists by now; the waits below ask again
if ($Hosted) {
    # The relay may need 300 s for a cold set of servers, the emulator 30 s for its network line, then the game has to start.
    if (@(WaitFor "Entering state 'bootflow:start'" 480)[-1] -ne $true) {
        # The boot ends itself, its emulator and its relay when its stop file appears.
        Get-ChildItem -LiteralPath (Get-D1Path Staging 'contained-boot') -Directory -Filter "*-$Name" -ErrorAction SilentlyContinue |
            Where-Object { $_.CreationTime -ge $runStartedAt.AddSeconds(-5) } |
            ForEach-Object { New-Item -ItemType File -Path (Join-Path $_.FullName 'stop') -Force | Out-Null }
        Stop-HostedStart 'Hosted servers: the game did not start in time'
    }
} elseif (-not (WaitFor "Entering state 'bootflow:start'" $StartWaitSeconds)) { exit 2 }
# A cold host can finish its codec setup after the client reaches the title screen.
# Starting the activity first produces Currant and leaves an error dialog waiting for input.
# Start-D1ContainedBoot.ps1 -ActivityHost now waits for the host too before it starts the emulator,
# so this wait is a second check (harmless) rather than the only one.
# Hosted servers: there is no local host to wait for; the boot started the emulator only after the relay was ready.
if (-not $Hosted -and -not (WaitForHost $HostTimeoutSeconds)) { exit 2 }
Start-Sleep 6; & $pad -Keys NumPad2 | Out-Null
if (WaitFor "Entering state 'character:prologue'" $PrologueWaitSeconds) {
    # A skip can be lost (focus, or pressed before the cinematic accepts input): retry until the
    # client leaves the prologue (run agr-breach12 sat in it for ten minutes). It retries only while the
    # newest "Entering state" line is still character:prologue: once the client has moved on, the skip is
    # done and no key is pressed again. At most 4 tries.
    if ($NoAutoSkip) {
        if (WaitFor "Leaving state 'character:prologue'" $WorldTimeoutSeconds) { Say 'prologue ended' }
    } else {
    for ($k = 0; $k -lt 4; $k++) {
        Start-Sleep 8
        $state = Get-D1ClientState
        # Nothing is pressed once the state is anything but the prologue. An unknown one presses nothing either, but is looked at again.
        if (-not $state) { Say 'prologue: the client state is not known; no key pressed'; continue }
        if ($state -ne 'character:prologue') { Say 'prologue skipped'; break }
        Skip
        if (WaitFor "Leaving state 'character:prologue'" 20) { Say 'prologue skipped'; break }
    }
    }
}
$w = $null
if ($WatchExec) {
    $a = @('-I', (Join-Path $PSScriptRoot 'd1-watchwrite.py'), '--seconds', "$WatchSeconds", '--max-hits', '60', '--exec', $WatchExec, '--out', "$D\watch.jsonl")
    foreach ($p in $Peek) { $a += @('--peek', $p) }
    $w = Start-Process python -ArgumentList @($a | ForEach-Object { ConvertTo-D1ProcessArg $_ }) -PassThru -WindowStyle Hidden
}
if (-not (WaitFor "Entering state 'activity:in_world'" $InWorldWaitSeconds)) { exit 2 }
if (-not $NoAutoSkip) { Start-Sleep 8; Skip; Start-Sleep 10; Skip; Say 'cutscenes skipped' }
# A person may watch the cutscenes in full: wait up to 30 minutes for the teleport.
if (-not (WaitFor "transitioning:teleportation' due to completed" $TeleportWaitSeconds)) { exit 2 }
Say 'in gameplay (112)'
Start-Sleep 10
& (Join-Path $PSScriptRoot 'd1-shot.ps1') -Out "$D\gameplay.png" | Out-Null
if ($w) { Wait-Process -Id $w.Id -Timeout ($WatchSeconds + 30) -ErrorAction SilentlyContinue }
python -I (Join-Path $PSScriptRoot 'd1-winguest.py') masks 2>&1 | Select-Object -Last 1
Say "run dir: $D"

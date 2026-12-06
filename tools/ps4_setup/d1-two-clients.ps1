# SPDX-License-Identifier: GPL-2.0-or-later
<#
.SYNOPSIS
Two shadPS4 instances of D1 (PS4 56578) to orbit against ONE set of servers, with distinct identities
(Crucible milestone M1; ps4/design/peer-and-platform.md section 6.5). Dry run by default.

.DESCRIPTION
Nothing starts unless BOTH -Arm and -ActivationReviewed are given: section 6 of the design leaves the
two-instance run unarmed until the operator's activation review, and that review is a person, not a flag
an agent passes. Without them the script prints the plan and changes nothing (no folder, no file, no
process, no service).

The plan:
  * One run folder under -RunRoot (or STAGING\two-clients) with two instance folders, inst-a and inst-b.
    Each holds its own user\ (the emulator resolves $PWD\user first and has no --user-dir flag):
    config.json (a copy of -BaseConfig, with Network.p2p_port set), users.json (a copy of the deployed
    emulator's, user 1000 given the instance's shadnet_npid), keys.json, and copies of sys_modules, fonts
    and custom_modules. The deployed emulator folder is only read, never written; its config.json and
    users.json hashes are checked before and after.
  * Both instances run the SAME emulator executable (the lab's outbound firewall block is keyed to that
    exact path), each with its own working folder, its own D1_GUEST_IP and window.
  * ONE server set, started by d1-full-game.ps1 -Only servers with D1_MP=1: d1-responder serves every BAP
    connection its own account, character and profile SOID (stream O3, players.rs), so two responders are
    not needed. shadnet-server runs in the contained boot's fixed identity mode (that launcher does not
    forward --identity-mode); the npid each client reports is what the responder keys on.
  * Instance A starts, B follows -StaggerSeconds later. Title/start/character taps are posted to each
    instance's own window by process id. Both emulator logs are watched for "Entering state 'setup:orbit'".
  * The identities each client signed on as are read from the responder log ("MP: connection #N is ...").
  * Everything started is stopped in a finally block: each emulator by its exact process id, the servers by
    RUN\boot\stop. Nothing is stopped by name.

-NegativeControl gives both instances the SAME npid. The responder must refuse the second sign-on
("could not sign on"); the run passes only if it does.

  d1-two-clients.ps1                       # dry run: print the plan
  d1-two-clients.ps1 -Json                 # the plan as JSON
  d1-two-clients.ps1 -Arm -ActivationReviewed -Name two1     # the real run (operator, after the review)
  d1-two-clients.ps1 -Arm -ActivationReviewed -NegativeControl -Name two1neg
#>
[CmdletBinding()]
param(
    [ValidatePattern('^[A-Za-z0-9_-]{1,64}$')][string]$Name = 'two-clients',
    # Actually launch. Needs -ActivationReviewed as well.
    [switch]$Arm,
    # The operator's activation review is done (section 6 of the design). Never pass it on the operator's behalf.
    [switch]$ActivationReviewed,
    # The default behaviour; only here so a caller can say it. Refused together with -Arm.
    [switch]$DryRun,
    # Print the dry-run plan as JSON only.
    [switch]$Json,
    # Both instances get the same npid; the second sign-on must be refused.
    [switch]$NegativeControl,
    [ValidatePattern('^[A-Za-z0-9_-]{3,16}$')][string]$NpidA = 'D1GuardianA',
    [ValidatePattern('^[A-Za-z0-9_-]{3,16}$')][string]$NpidB = 'D1GuardianB',
    [int]$P2pPortA = 3658,
    [int]$P2pPortB = 3659,
    # The emulator config to start both instances from (default: <ROOT>\private\config.json.pre-agr42).
    [string]$BaseConfig = '',
    # Subfolders of the deployed emulator's user\ copied into each instance (read only).
    [string[]]$UserCopy = @('sys_modules', 'fonts', 'custom_modules'),
    [string]$Profile = 'full-game',
    # Extra d1-full-game.ps1 -Set entries for the servers (later wins), e.g. server:D1_X=1.
    [string[]]$Set = @(),
    [string]$RunRoot = '',
    [int]$StaggerSeconds = 60,
    [int]$OrbitTimeoutMinutes = 25,
    [int]$TitleTaps = 6,
    [int]$TapIntervalSeconds = 12
)
$ErrorActionPreference = 'Stop'
$Repo = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
. (Join-Path $PSScriptRoot 'D1Paths.ps1')
$IsWin = ($PSVersionTable.PSEdition -eq 'Desktop') -or $IsWindows
# Write-Error under $ErrorActionPreference='Stop' throws and loses the exit code; a refusal must exit with its own.
function Stop-Run([int]$code, [string]$msg) { [Console]::Error.WriteLine($msg); exit $code }

if ($Arm -and $DryRun) { Stop-Run 1 'd1-two-clients: -Arm and -DryRun contradict each other' }
$dry = -not $Arm
if ($NegativeControl) { $NpidB = $NpidA }

# -- locations (a dry run tolerates ones this machine does not have) --------------------------------
function Try-Path([string]$what, [string]$child = '') {
    try { Get-D1Path $what $child } catch { "<unresolved $what>" }
}
$shadDir = Try-Path 'ShadPS4'
$emuExe = if ($shadDir -like '<unresolved*') { $shadDir } else { Join-Path $shadDir 'shadPS4.exe' }
$deployedUser = if ($shadDir -like '<unresolved*') { $shadDir } else { Join-Path $shadDir 'user' }
$staging = Try-Path 'Staging'
if (-not $BaseConfig) {
    $root = Try-Path 'Root'
    $BaseConfig = if ($root -like '<unresolved*') { '<unresolved Root>/private/config.json.pre-agr42' } else { Join-Path (Join-Path $root 'private') 'config.json.pre-agr42' }
}
$runRootDir = if ($RunRoot) { $RunRoot } elseif ($staging -like '<unresolved*') { '<unresolved Staging>/two-clients' } else { Join-Path $staging 'two-clients' }
$labIp = '10.77.0.2'   # the only address the contained boot accepts for -LabIp

$instances = @(
    [ordered]@{ id = 'a'; npid = $NpidA; p2pPort = $P2pPortA; userId = 1000 }
    [ordered]@{ id = 'b'; npid = $NpidB; p2pPort = $P2pPortB; userId = 1000 }
)

# -- guards that need no machine state --------------------------------------------------------------
$refusals = [Collections.Generic.List[string]]::new()
if (-not $NegativeControl -and $NpidA -ceq $NpidB) { $refusals.Add("A1: both instances would sign in as '$NpidA'; give them distinct npids (or -NegativeControl to prove the refusal)") }
if ($P2pPortA -eq $P2pPortB) { $refusals.Add("both instances share p2p_port $P2pPortA") }
foreach ($p in @($P2pPortA, $P2pPortB)) {
    if ($p -lt 1024 -or $p -gt 65535) { $refusals.Add("p2p_port $p is outside 1024-65535") }
    if ($p -in 443, 3074, 3075, 2001, 2002, 4110, 31313, 31314, 31315, 32556, 8080, 8788) { $refusals.Add("p2p_port $p collides with a server or guest port") }
}
$labNames = @('shadPS4', 'd1-responder', 'd1-activity-host', 'shadnet-server', 'd1-oracle')
$busy = @(Get-Process -Name $labNames -ErrorAction SilentlyContinue | ForEach-Object { "$($_.ProcessName) ($($_.Id))" })
if ($Arm -and -not $ActivationReviewed) {
    Stop-Run 3 'd1-two-clients: REFUSED. -Arm needs -ActivationReviewed (the operator''s activation review, ps4/design/peer-and-platform.md section 6). Nothing was started.'
}
if ($refusals.Count) { Stop-Run 3 ("d1-two-clients: REFUSED. " + ($refusals -join '; ')) }
if ($Arm -and $busy.Count) { Stop-Run 2 "d1-two-clients: a lab process is running ($($busy -join ', ')); end it first. Nothing was started." }

# -- the plan ---------------------------------------------------------------------------------------
$fullGame = Join-Path $PSScriptRoot 'd1-full-game.ps1'
$serverSets = @("server:D1_MP=1", 'server:D1_STORE_DIR=${RUN}/player-store', "launch:MINUTES=$($OrbitTimeoutMinutes + 15)", "launch:OPERATOR_INPUT=1") + $Set
$plan = [ordered]@{
    schema = 1; tool = 'tools/ps4_setup/d1-two-clients.ps1'; name = $Name
    mode = if ($dry) { 'dry-run' } else { 'armed' }
    negativeControl = [bool]$NegativeControl
    guards = [ordered]@{
        armRequiresActivationReviewed = $true
        activationReviewedPassed = [bool]$ActivationReviewed
        distinctNpidRequired = (-not $NegativeControl)
        distinctP2pPortRequired = $true
        refusesWhenLabProcessRunning = $labNames
        labProcessesRunningNow = $busy
        wouldRefuseNow = ($busy.Count -gt 0)
    }
    runFolder = Join-Path $runRootDir '<utc>-<Name>'
    emulator = [ordered]@{ exe = $emuExe; sameExecutableForBoth = $true; deployedUserDirIsReadOnly = $deployedUser; launchArgs = '-p <CLIENT_PATCH of the profile> | -i, then -g <build launch path>'; env = [ordered]@{ D1_GUEST_IP = $labIp; note = 'plus the profile [emulator] knobs from RUN\emulator.env' } }
    instances = @(foreach ($i in $instances) {
        [ordered]@{
            id = $i.id; workingDir = "<RUN>/inst-$($i.id)"; userDir = "<RUN>/inst-$($i.id)/user"
            shadnet_npid = $i.npid; shadnet_userId = $i.userId; 'Network.p2p_port' = $i.p2pPort
            files = [ordered]@{ 'config.json' = "copy of $BaseConfig + Network.p2p_port"; 'users.json' = 'copy of the deployed users.json, user 1000 shadnet_npid set'; 'keys.json' = 'copy if present'; copiedFolders = $UserCopy }
            log = "<RUN>/inst-$($i.id)/user/log/shad_log.txt"
            startsAtSeconds = if ($i.id -eq 'a') { 0 } else { $StaggerSeconds }
        }
    })
    servers = [ordered]@{
        count = 1; startedBy = "$(Split-Path $fullGame -Leaf) -Only servers -Profile $Profile"
        sets = $serverSets
        identity = 'D1_MP=1: one d1-responder serves each BAP connection its own account/character/profile SOID (players.rs); no second responder'
        shadnetIdentityMode = 'fixed (the contained boot does not forward --identity-mode per-client); the responder keys on the npid each client reports'
        stop = 'RUN\boot\stop, then wait for RUN\boot\servers-stopped.txt'
    }
    waitFor = [ordered]@{ pattern = "Entering state 'setup:orbit' for"; inEach = 'instance log'; timeoutMinutes = $OrbitTimeoutMinutes }
    identityEvidence = [ordered]@{ source = 'responder.log'; pattern = "MP: connection #N is '<npid>', <account>, in <fireteam>: character <soid>, profile <soid>"; refusal = "MP: connection #N could not sign on as '<npid>'" }
    pass = if ($NegativeControl) { 'the second sign-on is refused (could not sign on); no second MP identity line' } else { 'both logs reach orbit; two MP identity lines with different npid, account, character and profile' }
    stopAndRestore = @('each emulator by exact process id', 'servers by RUN\boot\stop', 'deployed user\config.json and users.json hashes compared before/after (never written)')
    unknowns = @(
        'guest binds UDP 3074/2001/2002 on 0.0.0.0 (Linux observation): two instances on one Windows host may collide; bind errors are scanned in both logs',
        'Network.p2p_port: the fork at 8d939d95 (and the current presence checkout) reads it (emulator_settings.h:241,726; net_kernel.cpp:92; net_p2p.cpp), but whether the DEPLOYED exe is that revision is for DEPLOYED.txt to say; only the older perf checkout (1ac34e44) lacked it. If the port is in use net_p2p.cpp falls back, so read the bound port in each log',
        'the emulator reads shadnet_npid from users.json (np_handler.cpp, np_manager.cpp:825 in the presence checkout); what remains unread is whether shadnet-server fixed mode (one npid in every LoginReply) disturbs the second client',
        'a fresh user\home (no save data) may show the profile wizard; posted keys are sent per window and are not proven with two windows',
        'one pad: both windows are driven by posted keys, no controller separation exists for a human operator'
    )
}
function Show-Plan {
    ($plan | ConvertTo-Json -Depth 8)
}
if ($dry) {
    if ($Json) { Show-Plan; exit 0 }
    "d1-two-clients: DRY RUN (nothing started, nothing written). Plan for '$Name':"
    "  instances : A npid=$NpidA p2p_port=$P2pPortA | B npid=$NpidB p2p_port=$P2pPortB$(if ($NegativeControl) { ' (negative control: same npid)' })"
    "  servers   : ONE set, $(Split-Path $fullGame -Leaf) -Only servers -Profile $Profile -Set $($serverSets -join ', ')"
    "  emulator  : $emuExe (same executable, one working folder each)"
    "  wait for  : $($plan.waitFor.pattern) in both logs (timeout $OrbitTimeoutMinutes min)"
    "  guards    : -Arm needs -ActivationReviewed; lab processes running now: $(if ($busy.Count) { $busy -join ', ' } else { 'none' })"
    "  re-run with -Json for the full plan; the real run is -Arm -ActivationReviewed (operator only)"
    exit 0
}

# == ARMED from here ================================================================================
if (-not $IsWin) { Stop-Run 2 'd1-two-clients: Windows only' }
foreach ($p in @($emuExe, $deployedUser, $BaseConfig)) { if ($p -like '<unresolved*' -or -not (Test-Path -LiteralPath $p)) { Stop-Run 2 "d1-two-clients: missing input: $p" } }

# Containment, the same checks the contained boot makes for the lab address (it is not called, because it
# starts the emulator itself, once).
$fw = Get-NetFirewallProfile
if (@($fw | Where-Object { -not $_.Enabled }).Count) { Stop-Run 2 'd1-two-clients: a firewall profile is off' }
$blocks = @(Get-NetFirewallRule -PolicyStore ActiveStore -Direction Outbound -Action Block -Enabled True -ErrorAction SilentlyContinue |
    Where-Object { $_.Profile -eq 'Any' -and (($_ | Get-NetFirewallApplicationFilter).Program -eq (Get-Item -LiteralPath $emuExe).FullName) })
if (-not $blocks.Count) { Stop-Run 2 'd1-two-clients: no enabled outbound block for the exact emulator executable' }
$labAddr = Get-NetIPAddress -IPAddress $labIp -AddressFamily IPv4 -ErrorAction SilentlyContinue
$nic = if ($labAddr) { Get-NetAdapter -InterfaceIndex $labAddr.InterfaceIndex -IncludeHidden } else { $null }
if (-not $nic -or -not ($nic.ComponentID -eq '*msloop' -or $nic.InterfaceDescription -like 'Microsoft KM-TEST Loopback Adapter*')) { Stop-Run 2 "d1-two-clients: $labIp is not on the virtual lab adapter" }

$stamp = [DateTime]::UtcNow.ToString('yyyyMMdd-HHmmss')
$emuProcs = @()
$runDir = $null
$serversStarted = $false
$hashTargets = @((Join-Path $deployedUser 'config.json'), (Join-Path $deployedUser 'users.json'))
function Get-Hashes { @($hashTargets | ForEach-Object { if (Test-Path -LiteralPath $_) { (Get-FileHash -LiteralPath $_).Hash } else { 'absent' } }) }
$hashBefore = Get-Hashes
$summary = [ordered]@{ name = $Name; startedUtc = [DateTime]::UtcNow.ToString('o'); negativeControl = [bool]$NegativeControl; pass = $false; instances = @(); notes = @() }

function Read-Tail([string]$path, [ref]$pos) {
    if (-not (Test-Path -LiteralPath $path)) { return '' }
    try {
        $fs = [IO.File]::Open($path, 'Open', 'Read', 'ReadWrite, Delete')
        try {
            if ($fs.Length -lt $pos.Value) { $pos.Value = 0L }
            [void]$fs.Seek($pos.Value, 'Begin')
            $t = (New-Object IO.StreamReader($fs)).ReadToEnd()
            $pos.Value = $fs.Length
            $t
        } finally { $fs.Dispose() }
    } catch { '' }
}
Add-Type -Namespace D1 -Name TwoWin -MemberDefinition @'
[DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
[DllImport("user32.dll")] public static extern uint MapVirtualKey(uint code, uint type);
'@
Add-Type -AssemblyName System.Windows.Forms
function Send-Tap([IntPtr]$h, [string]$key) {
    $vk = [uint32][Windows.Forms.Keys]::$key
    $scan = [D1.TwoWin]::MapVirtualKey($vk, 0)
    [void][D1.TwoWin]::PostMessage($h, 0x100, [IntPtr]$vk, [IntPtr](1 -bor ($scan -shl 16)))
    Start-Sleep -Milliseconds 120
    [void][D1.TwoWin]::PostMessage($h, 0x101, [IntPtr]$vk, [IntPtr]((1 -bor ($scan -shl 16)) -bor 0xC0000000))
}

try {
    # -- servers: one set -----------------------------------------------------------------------------
    $pre = New-Item -ItemType Directory -Force -Path $runRootDir
    # d1-full-game expands ${RUN} itself, so the store lands in the run folder it creates.
    $setArgs = @($serverSets)
    $launchedAt = Get-Date
    $serversStarted = $true   # from here the servers may exist even if d1-full-game fails
    $out = & pwsh -NoProfile -File $fullGame -Only servers -Name $Name -Profile $Profile -RunRoot $runRootDir -Set $setArgs 2>&1 | ForEach-Object { "$_" }
    $line = $out | Where-Object { $_ -match 'run folder: ' } | Select-Object -Last 1
    if (-not $line -or $line -notmatch 'run folder: (.+?) \(manifest') { throw "d1-two-clients: could not find the server run folder in d1-full-game's output:`n$($out -join "`n")" }
    $runDir = $Matches[1]
    $boot = Join-Path $runDir 'boot'
    $deadline = (Get-Date).AddSeconds(300)
    while (-not (Test-Path -LiteralPath (Join-Path $boot 'servers.ready'))) {
        if ((Get-Date) -gt $deadline) { throw 'servers did not become ready' }
        Start-Sleep -Seconds 2
    }
    $manifest = Get-Content -LiteralPath (Join-Path $runDir 'manifest.json') -Raw | ConvertFrom-Json
    $patch = ($manifest.knobs | Where-Object { $_.section -eq 'launch' -and $_.key -eq 'CLIENT_PATCH' } | Select-Object -First 1).value
    $reg = Get-D1BuildRegistry
    $launch = Join-Path (Get-D1Path Workspace) $reg.Entry.launch
    $emuEnv = @{ D1_GUEST_IP = $labIp }
    $emuEnvFile = Join-Path $runDir 'emulator.env'
    if (Test-Path -LiteralPath $emuEnvFile) {
        foreach ($l in Get-Content -LiteralPath $emuEnvFile) { if ($l -match '^([A-Za-z_][A-Za-z0-9_]*)=(.*)$') { $emuEnv[$Matches[1]] = $Matches[2] } }
    }

    # -- instance folders -----------------------------------------------------------------------------
    $usersSrc = Join-Path $deployedUser 'users.json'
    foreach ($i in $instances) {
        $dir = Join-Path $runDir "inst-$($i.id)"
        $ud = Join-Path $dir 'user'
        if (Test-Path -LiteralPath $dir) { throw "refusing an existing instance folder: $dir" }
        New-Item -ItemType Directory -Path (Join-Path $ud 'log') | Out-Null
        $cfg = Get-Content -LiteralPath $BaseConfig -Raw | ConvertFrom-Json
        $cfg.Network.p2p_port = $i.p2pPort
        $cfg | ConvertTo-Json -Depth 20 | Set-Content -LiteralPath (Join-Path $ud 'config.json') -Encoding utf8
        $users = Get-Content -LiteralPath $usersSrc -Raw | ConvertFrom-Json
        $u = $users.Users.user | Where-Object { $_.user_id -eq $i.userId } | Select-Object -First 1
        if (-not $u) { throw "users.json has no user $($i.userId)" }
        $u.shadnet_npid = $i.npid; $u.shadnet_enabled = $true
        # Never invent a credential: the deployed users.json must already carry one (the local lab
        # default is documented in ps4/status/server.md, "Client side must be configured to match").
        if (-not $u.shadnet_password) { throw "the deployed users.json user $($i.userId) has no shadnet_password; set up the lab user first" }
        $users | ConvertTo-Json -Depth 20 | Set-Content -LiteralPath (Join-Path $ud 'users.json') -Encoding utf8
        $keys = Join-Path $deployedUser 'keys.json'
        if (Test-Path -LiteralPath $keys) { Copy-Item -LiteralPath $keys -Destination $ud }
        foreach ($sub in $UserCopy) {
            $src = Join-Path $deployedUser $sub
            if (Test-Path -LiteralPath $src) { Copy-Item -LiteralPath $src -Destination (Join-Path $ud $sub) -Recurse }
        }
        $i.dir = $dir; $i.log = Join-Path $ud 'log\shad_log.txt'
        $i.pos = 0L; $i.taps = 0; $i.nextTap = Get-Date; $i.state = @{ Title = $false; Wizard = $false; Character = $false; Start = $false }
        $i.orbit = $false; $i.proc = $null
    }

    # -- emulators ------------------------------------------------------------------------------------
    foreach ($kv in $emuEnv.GetEnumerator()) { if ($kv.Value -eq '') { Remove-Item "env:$($kv.Key)" -ErrorAction SilentlyContinue } else { Set-Item "env:$($kv.Key)" $kv.Value } }
    $emuArgs = @($(if ($patch) { @('-p', "`"$((Get-Item -LiteralPath $patch).FullName)`"") } else { @('-i') }) + @('-g', "`"$launch`""))
    $t0 = Get-Date
    $end = $t0.AddMinutes($OrbitTimeoutMinutes)
    $pending = @($instances)
    $stop = Join-Path $boot 'stop'
    while ((Get-Date) -lt $end) {
        foreach ($i in $instances) {
            if (-not $i.proc -and ((Get-Date) -ge $t0.AddSeconds($(if ($i.id -eq 'a') { 0 } else { $StaggerSeconds })))) {
                $i.proc = Start-Process -FilePath $emuExe -WorkingDirectory $i.dir -PassThru -ArgumentList $emuArgs
                $emuProcs += $i.proc
                "$([DateTime]::UtcNow.ToString('o')) started emulator $($i.id) pid $($i.proc.Id) cwd $($i.dir)" | Add-Content -LiteralPath (Join-Path $runDir 'two-clients.log')
            }
            if (-not $i.proc) { continue }
            $i.proc.Refresh()
            $text = Read-Tail $i.log ([ref]$i.pos)
            if ($text) {
                foreach ($s in @(@('Title', 'bootflow:intro_screen_display'), @('Wizard', 'bootflow:profile_setup'), @('Character', 'character:signin'), @('Start', 'bootflow:start'))) {
                    $last = $null
                    foreach ($m in [regex]::Matches($text, "(Entering|Leaving) state '$([regex]::Escape($s[1]))'")) { $last = $m.Groups[1].Value }
                    if ($last) { $i.state[$s[0]] = ($last -eq 'Entering') }
                }
                if ($text -match "Entering state 'setup:orbit' for") { $i.orbit = $true }
            }
            $h = $i.proc.MainWindowHandle
            if (-not $i.orbit -and $h -ne [IntPtr]::Zero -and $i.taps -lt $TitleTaps * 4 -and (Get-Date) -ge $i.nextTap -and
                ($i.state.Title -or $i.state.Wizard -or $i.state.Character -or $i.state.Start)) {
                Send-Tap $h 'NumPad2'; $i.taps++; $i.nextTap = (Get-Date).AddSeconds($TapIntervalSeconds)
            }
            if ($i.proc.HasExited) { $summary.notes += "emulator $($i.id) exited early (code $($i.proc.ExitCode))" }
        }
        $dead = @($instances | Where-Object { $_.proc -and $_.proc.HasExited })
        if ($dead.Count) { break }
        $need = if ($NegativeControl) { @($instances | Where-Object { $_.id -eq 'a' }) } else { $instances }
        if (@($need | Where-Object { -not $_.orbit }).Count -eq 0) { Start-Sleep -Seconds 20; break }   # let the second sign-on land in the responder log
        if (Test-Path -LiteralPath $stop) { $summary.notes += 'stopped early: stop file'; break }
        Start-Sleep -Seconds 2
    }

    # -- evidence -------------------------------------------------------------------------------------
    $respLog = Join-Path $boot 'responder.log'
    $resp = if (Test-Path -LiteralPath $respLog) { Get-Content -LiteralPath $respLog } else { @() }
    $idLines = @($resp | Where-Object { $_ -match "MP: connection #\d+ is '" })
    $refusedLines = @($resp | Where-Object { $_ -match "MP: connection #\d+ could not sign on as '" })
    $ids = @(foreach ($l in $idLines) {
        if ($l -match "connection #(\d+) is '([^']*)', (.+?), in (.+?): character (0x[0-9a-fA-F]+), profile (0x[0-9a-fA-F]+)") {
            [ordered]@{ connection = [int]$Matches[1]; npid = $Matches[2]; account = $Matches[3]; fireteam = $Matches[4]; character = $Matches[5]; profile = $Matches[6] }
        }
    })
    foreach ($i in $instances) {
        $log = if (Test-Path -LiteralPath $i.log) { Get-Content -LiteralPath $i.log } else { @() }
        $binds = @($log | Where-Object { $_ -match '(?i)bind.*(fail|error|in use|10048|EADDRINUSE)|(fail|error).*bind' } | Select-Object -First 5)
        $npidLines = @($log | Where-Object { $_ -like "*$($i.npid)*" })
        $summary.instances += [ordered]@{
            id = $i.id; npid = $i.npid; p2pPort = $i.p2pPort; pid = if ($i.proc) { $i.proc.Id } else { $null }
            orbit = [bool]$i.orbit; windowTaps = $i.taps; bindErrors = $binds
            npidInOwnLog = $npidLines.Count; firstNpidLine = ($npidLines | Select-Object -First 1)
        }
    }
    $summary.identities = $ids
    $summary.refusals = $refusedLines
    $distinct = ($ids.Count -ge 2) -and (@($ids.npid | Sort-Object -Unique).Count -eq $ids.Count) -and
        (@($ids.account | Sort-Object -Unique).Count -eq $ids.Count) -and (@($ids.character | Sort-Object -Unique).Count -eq $ids.Count)
    $summary.pass = if ($NegativeControl) { ($refusedLines.Count -ge 1) -and ($ids.Count -le 1) }
                    else { $distinct -and (@($instances | Where-Object { -not $_.orbit }).Count -eq 0) }
} catch {
    $summary.notes += "FAILED: $($_.Exception.Message)"
} finally {
    foreach ($p in $emuProcs) { try { if ($p -and -not $p.HasExited) { Stop-Process -Id $p.Id -Force; $p.WaitForExit(15000) | Out-Null } } catch { } }
    if ($serversStarted -and -not $runDir) {
        # d1-full-game may have started servers and then failed or printed differently: find its folder.
        $cand = @(Get-ChildItem -LiteralPath $runRootDir -Directory -Filter "*-$Name" -ErrorAction SilentlyContinue |
            Where-Object { $_.CreationTime -ge $launchedAt.AddSeconds(-5) } | Sort-Object CreationTime -Descending)
        if ($cand.Count) { $runDir = $cand[0].FullName }
        else {
            $left = @(Get-Process -Name 'd1-responder', 'd1-activity-host', 'shadnet-server' -ErrorAction SilentlyContinue | ForEach-Object { "$($_.ProcessName) ($($_.Id))" })
            $msg = "LOUD: servers may be running and no run folder was found under $runRootDir; stop by exact PID: $($left -join ', ')"
            $summary.notes += $msg
            [Console]::Error.WriteLine($msg)
        }
    }
    if ($runDir) {
        $boot = Join-Path $runDir 'boot'
        New-Item -ItemType Directory -Force -Path $boot | Out-Null
        New-Item -ItemType File -Force -Path (Join-Path $boot 'stop') | Out-Null
        $w = (Get-Date).AddSeconds(90)
        while (-not (Test-Path -LiteralPath (Join-Path $boot 'servers-stopped.txt')) -and (Get-Date) -lt $w) { Start-Sleep -Seconds 2 }
        $summary.serversStopped = Test-Path -LiteralPath (Join-Path $boot 'servers-stopped.txt')
    }
    $hashAfter = Get-Hashes
    $summary.deployedFilesUnchanged = (($hashBefore -join ',') -eq ($hashAfter -join ','))
    $summary.endedUtc = [DateTime]::UtcNow.ToString('o')
    if ($runDir) {
        $summary | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath (Join-Path $runDir 'two-clients-summary.json') -Encoding utf8
        "run folder: $runDir"
    }
    $summary | ConvertTo-Json -Depth 8
}
if (-not $summary.pass) { exit 4 }

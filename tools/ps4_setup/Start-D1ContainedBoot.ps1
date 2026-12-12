param(
    [Parameter(Mandatory)][ValidatePattern('^[A-Za-z0-9_-]{1,64}$')][string]$Name,
    [string]$Build = '',
    # The lab workspace (D1_WORKSPACE); empty in tester mode (D1_GAME set), which has no workspace.
    [string]$Repo = '',
    [string]$Emulator = (& "$PSScriptRoot\D1Paths.ps1" ShadPS4 'shadPS4.exe'),
    [string]$HostsList = (Join-Path $PSScriptRoot 'd1-hosts.txt'),
    [string]$Distro = 'Ubuntu-24.04',
    [string]$ServerScript = (Join-Path $PSScriptRoot 'wsl-servers-loopback.sh'),
    [int]$Minutes = 8,
    [int]$TitleDelaySeconds = 60,
    [int]$TitleTaps = 3,
    [int]$TapIntervalSeconds = 12,
    [string]$TitleKey = 'NumPad2',
    # bootflow:profile_setup is the local first-run wizard (screen bounds, brightness, subtitles).
    # It advances only on confirm, and left alone the client halts with a hitch. While the emulator
    # log says the client is in that state, tap $TitleKey every $WizardIntervalSeconds, at most
    # $WizardTaps times. Ignored with -OperatorInput.
    [int]$WizardTaps = 15,
    [int]$WizardIntervalSeconds = 4,
    # bootflow:start is where "PRESS X TO PLAY" waits for a press (run gh42: over 6 minutes there until a
    # key was pressed, then bootflow:platform_signin). A slow first boot (shader compile) reaches it after
    # the timed taps are spent. Once the log has said the client is in that state for $StartGraceSeconds
    # without leaving it, tap $TitleKey every $TapIntervalSeconds, at most $StartTaps times per run
    # (0 = never). Ignored with -OperatorInput. When a parameter is not passed, $env:D1_BOOT_START_TAPS /
    # $env:D1_BOOT_START_GRACE set its default; a non-integer value is ignored and noted in input.log.
    [int]$StartTaps = 6,
    [int]$StartGraceSeconds = 5,
    # character:signin is the character screen. The stall was not here (the game passed it by itself after
    # the title press); these taps are a bounded guard for flows that wait at the character screen. Once
    # the log has said the client is in that state for $CharacterGraceSeconds without leaving it, tap
    # $TitleKey every $TapIntervalSeconds, at most $CharacterTaps times per run, not per visit (0 = never).
    # Ignored with -OperatorInput. When a parameter is not passed, $env:D1_BOOT_CHARACTER_TAPS /
    # $env:D1_BOOT_CHARACTER_GRACE set its default (d1-full-game.ps1 forwards no tap parameters; a flow
    # that drives the character screen sets D1_BOOT_CHARACTER_TAPS=0). A non-integer value is ignored and
    # noted in input.log.
    [int]$CharacterTaps = 3,
    [int]$CharacterGraceSeconds = 20,
    [string]$Manifest = '',
    # Explicit, address-specific client patch (synthetic). Never applied by default.
    [string]$ClientPatch = '',
    [switch]$OperatorInput,
    # By default each virtual tap first brings the emulator window to the foreground and is then
    # sent as real keyboard input: the emulator ignores keys posted to an unfocused window, so the
    # profile_setup wizard never saw them. -NoForeground restores the posted-message-only taps.
    [switch]$NoForeground,
    # Extra responder knobs for this run, as KEY=VALUE (lab mode). They override the canonical set
    # below and are recorded in server-environment.txt with it.
    [string[]]$ExtraServerEnv = @(),
    # Lab mode: also run d1-activity-host on <LabIp>:4110 and point BAP messages 7/17 at it (the
    # rung-30 deliverable; see capture-rig/run-boot.sh for why the three values must agree).
    [switch]$ActivityHost,
    [string]$Activity = '',
    [switch]$AllowUnredirected,
    # The isolated "D1 Lab" adapter address from d1-lab-net.cmd (the game rejects a loopback-only
    # transport). Empty = the original loopback setup.
    [ValidateSet('', '10.77.0.2')][string]$LabIp = '',
    # The run's evidence folder (must not exist yet). Empty = cfw-staging\contained-boot\<utc>-<Name>.
    [string]$OutDir = '',
    # With -LabIp: the folder the Windows servers are started from. Empty = the workspace's
    # d1-server\target\release (d1-full-game.ps1 passes a per-run snapshot of the binaries).
    [string]$ServerBin = '',
    # A file of D1_KEY=VALUE lines (blank lines and # comments skipped), applied before
    # -ExtraServerEnv. An empty VALUE unsets the knob. Avoids passing long lists through -File.
    [string]$ServerEnvFile = '',
    # With -LabIp: start the servers only. They run until a file named `stop` appears in the
    # output folder or -Minutes pass. Containment is checked as for a full boot.
    [switch]$NoEmulator,
    # With -LabIp: start the emulator only, against servers already listening on <LabIp>:443
    # (for example from a -NoEmulator run). Containment is checked as for a full boot.
    [switch]$NoServers,
    # With -LabIp: hosted servers. Start d1-relay client (from -ServerBin) instead of the servers; it carries the game's
    # traffic to the hosted servers at -RelayUrl. The tester key is read by the relay from -RelayKeyFile (never
    # passed, printed or logged here). Set by d1-full-game.ps1 from the launcher's D1_SERVERS=hosted.
    # The relay's address is not a parameter: it is read from the environment variable D1_LAUNCHER_RELAY_URL (and removed from it at
    # once), so it is on no command line but d1-relay's own, and in no log or receipt.
    [switch]$Hosted,
    [string]$RelayKeyFile = '',
    [string]$RelayInstallId = '',
    [string]$RelayRelease = '',
    # The session (orbit, mission1 or tower): the relay's --session, the same value as Start-D1Session.ps1's -Session.
    [ValidateSet('', 'orbit', 'mission1', 'tower')][string]$RelaySession = '',
    # A story mission, strike or raid (its 56578 index) for the hosted set to play: the relay client's --activity. Only with -RelaySession mission1.
    [ValidateRange(0, 65535)][int]$RelayActivity = 0,
    # How long the emulator has to write its "D1 contained network: ..." line (hosted servers with a contained-network emulator). Tests shorten it.
    # Not 30: the emulator writes its log in 4 KiB blocks and flushes it only when a block fills, and the line is logged while
    # libSceNet registers, before any game code runs. A start with a warm pipeline cache can keep it in memory past 30 s (two
    # 0.1.6 reports, each log exactly 20480 bytes when the boot stopped the emulator). Waiting longer lets no traffic out: until the
    # line, the game has not run.
    [ValidateRange(1, 600)][int]$ContainedLineSeconds = 120,
    # An emulator that is alive but has opened no window after this long is not stopped: one line says so in launcher.log and on the console.
    [ValidateRange(1, 86400)][int]$NoWindowSeconds = 120,
    # The hosts file the redirect check reads (default: Windows' own). Tests point it at a stand-in.
    [string]$SystemHosts = "$env:SystemRoot\System32\drivers\etc\hosts"
)
$ErrorActionPreference = 'Stop'
# Hosted servers: the relay's address comes in the environment (D1_LAUNCHER_RELAY_URL, set by tools/launcher/Start-D1Session.ps1) and is
# taken out of it here, before anything is started, so neither the relay (it gets --url), the servers nor the emulator inherit it.
# D1_LAUNCHER_STATUS_FILE is the session script's wait for the outcome of this start: ready, a refusal's status word below, or failed (first write wins).
$RelayUrl = ''
if ($Hosted) { $RelayUrl = [string]$env:D1_LAUNCHER_RELAY_URL }
Remove-Item -Path env:D1_LAUNCHER_RELAY_URL -ErrorAction SilentlyContinue
$statusFile = [string]$env:D1_LAUNCHER_STATUS_FILE
Remove-Item -Path env:D1_LAUNCHER_STATUS_FILE -ErrorAction SilentlyContinue
# Exact message -> status word (case-sensitive match through the table's own comparer).
$D1RefusalStatus = New-Object 'Collections.Generic.Dictionary[string,string]' ([StringComparer]::Ordinal)
$D1RefusalStatus['Hosted servers: d1-relay: refused: server full'] = 'server-full'
$D1RefusalStatus['Hosted servers: d1-relay: refused: unknown key'] = 'unknown-key'
function Write-D1Status([string]$Text) {
    if (-not $statusFile) { return }
    try {
        if (Test-Path -LiteralPath $statusFile) { return }
        $tmp = "$statusFile.$PID.tmp"
        [IO.File]::WriteAllText($tmp, $Text + "`n")
        Move-Item -LiteralPath $tmp -Destination $statusFile -ErrorAction Stop
    } catch { Remove-Item -LiteralPath "$statusFile.$PID.tmp" -Force -ErrorAction SilentlyContinue }
}
# What happened to the emulator, in the run's boot folder as emulator-exit.log: line 1 "started <UTC time> pid=<n>" right after the start,
# line 2 "exited <UTC time> pid=<n> after=<s>s code=<decimal> hex=0x<8 hex digits> window=<yes|no> meaning=<text or ->" as soon as it ended
# (also when this script stopped it: meaning=stopped by the session). code=? hex=? when the code could not be read
# (meaning=the exit code could not be read: never 0 or "closed normally").
# The text of an exit code is the Windows status the loader or the runtime reports; any code not in the table has no text ('-').
function Get-D1ExitHex([int]$Code) { '{0:X8}' -f [BitConverter]::ToUInt32([BitConverter]::GetBytes($Code), 0) }
function Get-D1EmulatorExitMeaning([int]$Code) {
    switch (Get-D1ExitHex $Code) {
        'C0000135' { 'a DLL is missing' }
        'C000007B' { 'a damaged or wrong-architecture DLL' }
        'C0000142' { 'a DLL failed to start' }
        'C0000005' { 'crashed (access violation)' }
        'C000001D' { 'the game ended itself after a fatal error, or the processor lacks an instruction the emulator needs' }
        'C0000409' { 'stopped itself after an internal error' }
        'C0000374' { 'crashed (heap corruption)' }
        '40010004' { 'ended by Windows or another program' }
        'C000013A' { 'closed from the console' }
        '00000000' { 'closed normally' }
        '00000001' { 'ended with an error' }
        default { '-' }
    }
}
# $Code is $null when the exit code could not be read.
function Format-D1EmulatorExitLine([int]$ProcessId, [DateTime]$StartedUtc, [DateTime]$EndedUtc, [object]$Code, [bool]$Window, [bool]$ByTheSession) {
    $after = [int][Math]::Max(0, [Math]::Round(($EndedUtc - $StartedUtc).TotalSeconds))
    $known = $null -ne $Code
    $meaning = if ($ByTheSession) { 'stopped by the session' } elseif (-not $known) { 'the exit code could not be read' } else { Get-D1EmulatorExitMeaning ([int]$Code) }
    "exited $($EndedUtc.ToUniversalTime().ToString('o')) pid=$ProcessId after=${after}s code=$(if ($known) { [int]$Code } else { '?' }) hex=$(if ($known) { '0x' + (Get-D1ExitHex ([int]$Code)) } else { '?' }) window=$(if ($Window) { 'yes' } else { 'no' }) meaning=$meaning"
}
# The refusal's text for an emulator that ended before it opened a window (it is the first line of boot-refused.txt; d1-agr-run.ps1
# recognises it by its first words, "The game's emulator ").
function Get-D1EmulatorEndedText([int]$Seconds, [object]$Code) {
    if ($null -eq $Code) { return "The game's emulator closed $Seconds s after it started (its exit code could not be read). It did not open a window." }
    $m = Get-D1EmulatorExitMeaning ([int]$Code)
    "The game's emulator closed $Seconds s after it started (exit code 0x$(Get-D1ExitHex ([int]$Code))$(if ($m -ne '-') { ": $m" })). It did not open a window."
}
$script:EmuExitLog = $null; $script:EmuStartedUtc = $null; $script:EmuWindowSeen = $false
$script:EmuExitWritten = $false; $script:EmuStoppedByUs = $false; $script:EmuExitInfo = $null
# Notes whether the emulator has a window yet (a polled fact: a window that opens and closes between two polls is not seen).
function Update-D1EmulatorWindow {
    if ($script:EmuWindowSeen -or -not $emu) { return }
    try { if (-not $emu.HasExited) { $emu.Refresh(); if ($emu.MainWindowHandle -ne [IntPtr]::Zero) { $script:EmuWindowSeen = $true } } } catch { }
}
# Writes line 2 once, when the emulator has ended; does nothing while it runs or before it started.
function Write-D1EmulatorExit {
    if ($script:EmuExitWritten -or -not $emu -or -not $script:EmuExitLog) { return }
    try {
        if (-not $emu.HasExited) { return }
        $script:EmuExitWritten = $true
        $ended = try { $emu.ExitTime.ToUniversalTime() } catch { [DateTime]::UtcNow }
        # Its own try: an exit code that cannot be read is said so, never taken for 0.
        $code = $null
        # (A failing property read can also come back as $null with an error record, and [int]$null is 0: test for it.)
        try { $raw = $emu.ExitCode; $code = $(if ($null -eq $raw) { $null } else { [int]$raw }) } catch { $code = $null }
        [IO.File]::AppendAllText($script:EmuExitLog, (Format-D1EmulatorExitLine $emu.Id $script:EmuStartedUtc $ended $code $script:EmuWindowSeen $script:EmuStoppedByUs) + "`n")
        $script:EmuExitInfo = [ordered]@{ seconds = [int][Math]::Max(0, [Math]::Round(($ended - $script:EmuStartedUtc).TotalSeconds)); code = $code
            hex = $(if ($null -ne $code) { "0x$(Get-D1ExitHex $code)" } else { '?' }); windowSeen = $script:EmuWindowSeen; stoppedByTheSession = $script:EmuStoppedByUs
            meaning = $(if ($script:EmuStoppedByUs) { 'stopped by the session' } elseif ($null -eq $code) { 'the exit code could not be read' } else { Get-D1EmulatorExitMeaning $code }) }
    } catch { }
}
# Every refusal (a "Refusing ..." throw, a missing input, a failed setup step) is also written, as plain text, to
# boot-refused.txt beside the run's boot\ folder (the run folder d1-full-game.ps1 makes; the output folder itself
# when -OutDir is not given). The launcher reads that file, because boot.err can stay empty when this process is
# stopped early. `break` keeps the error and the exit code exactly as they were.
trap {
    # Record the refusal before cleanup, which can block waiting for the emulator or a server to stop.
    try {
        $refusedDir = if ($OutDir) { Split-Path $OutDir -Parent } elseif ($out -and (Test-Path -LiteralPath $out -PathType Container)) { $out } else { $null }
        if ($refusedDir -and (Test-Path -LiteralPath $refusedDir -PathType Container)) {
            [IO.File]::AppendAllText((Join-Path $refusedDir 'boot-refused.txt'), "$($_.Exception.Message)`r`n")
        }
    } catch { }
    # Whatever this script started is stopped by its exact process id on every failure path, before the status is written (the
    # Microsoft Store PowerShell starts programs outside the launcher's job, so nobody else will): the emulator, then the relay or servers.
    # Only for hosted starts: local and lab runs keep the trap they always had.
    $stopped = @()
    try { if ($Hosted -and $emu -and -not $emu.HasExited) { $script:EmuStoppedByUs = $true; Stop-Process -Id $emu.Id -Force -ErrorAction SilentlyContinue; $emu.WaitForExit(15000) | Out-Null; $stopped += $emu.Id } } catch { }
    try { Write-D1EmulatorExit } catch { }   # an emulator that ended before this script did (stopped just above or on its own) is recorded on every failure path
    try {
        foreach ($sp in @($winServers)) { if ($Hosted -and $sp -and -not $sp.HasExited) { Stop-Process -Id $sp.Id -Force -ErrorAction SilentlyContinue; $sp.WaitForExit(10000) | Out-Null; $stopped += $sp.Id } }
        if ($stopped.Count -and $out -and (Test-Path -LiteralPath $out -PathType Container) -and -not (Test-Path -LiteralPath (Join-Path $out 'servers-stopped.txt'))) {
            "stopped $([DateTime]::UtcNow.ToString('o')): $($stopped -join ' ') alive= how=stopped by its pid after a failure" | Set-Content -LiteralPath (Join-Path $out 'servers-stopped.txt')
        }
    } catch { }
    # The relay's exact refusals that have an exit code of their own (the table below; Start-D1Session.ps1 maps each status word to its
    # code: server-full 75, unknown-key 76). Any other failure is 'failed' and keeps its code and text.
    try { $st = $D1RefusalStatus[$_.Exception.Message]; Write-D1Status $(if ($st) { $st } else { 'failed' }) } catch { }
    break
}
if ($NoEmulator -and $NoServers) { throw '-NoEmulator and -NoServers exclude each other' }
if ($Hosted -and -not $LabIp) { throw '-Hosted needs -LabIp (the relay listens on the lab address)' }
if ($Hosted -and -not $RelayUrl) { throw 'Hosted servers: no relay address set.' }
if ($RelayActivity -gt 0 -and (-not $Hosted -or $RelaySession -ne 'mission1')) { throw '-RelayActivity needs -Hosted and -RelaySession mission1' }
if ($Hosted -and ($NoServers -or -not $RelayKeyFile -or -not $RelayInstallId -or -not $RelaySession)) { throw '-Hosted needs -RelayKeyFile, -RelayInstallId and -RelaySession, and excludes -NoServers' }
if (($NoEmulator -or $NoServers -or $ServerBin) -and -not $LabIp) { throw '-NoEmulator, -NoServers and -ServerBin need -LabIp (the Windows servers)' }
if ($ServerEnvFile) {
    $fromFile = @(Get-Content -LiteralPath $ServerEnvFile | Where-Object { $_.Trim() -and -not $_.TrimStart().StartsWith('#') })
    $ExtraServerEnv = $fromFile + @($ExtraServerEnv)
}
# The default of a tap parameter from the environment: Value is $default when the parameter was
# passed, the variable is unset, or it is not an integer (then Note says so, for input.log).
function Resolve-D1EnvInt([int]$default, [bool]$passed, [string]$name, [string]$envValue) {
    $r = @{ Value = $default; Note = $null }
    if ($passed -or [string]::IsNullOrEmpty($envValue)) { return $r }
    $n = 0
    if ([int]::TryParse($envValue.Trim(), [Globalization.NumberStyles]::Integer, [Globalization.CultureInfo]::InvariantCulture, [ref]$n) -and $n -ge 0) { $r.Value = $n }
    else { $r.Note = "ignored $name='$envValue' (not a non-negative integer); using $default" }
    $r
}
$envNotes = @()
$resolved = Resolve-D1EnvInt $CharacterTaps $PSBoundParameters.ContainsKey('CharacterTaps') 'D1_BOOT_CHARACTER_TAPS' $env:D1_BOOT_CHARACTER_TAPS
$CharacterTaps = $resolved.Value; if ($resolved.Note) { $envNotes += $resolved.Note }
$resolved = Resolve-D1EnvInt $CharacterGraceSeconds $PSBoundParameters.ContainsKey('CharacterGraceSeconds') 'D1_BOOT_CHARACTER_GRACE' $env:D1_BOOT_CHARACTER_GRACE
$CharacterGraceSeconds = $resolved.Value; if ($resolved.Note) { $envNotes += $resolved.Note }
$resolved = Resolve-D1EnvInt $StartTaps $PSBoundParameters.ContainsKey('StartTaps') 'D1_BOOT_START_TAPS' $env:D1_BOOT_START_TAPS
$StartTaps = $resolved.Value; if ($resolved.Note) { $envNotes += $resolved.Note }
$resolved = Resolve-D1EnvInt $StartGraceSeconds $PSBoundParameters.ContainsKey('StartGraceSeconds') 'D1_BOOT_START_GRACE' $env:D1_BOOT_START_GRACE
$StartGraceSeconds = $resolved.Value; if ($resolved.Note) { $envNotes += $resolved.Note }
# A contained Windows boot of the selected build: shadPS4 on Windows, the existing servers in WSL
# bound to loopback. Containment is checked first and the run refuses on any failure: the exact
# emulator has an enabled outbound block on every profile, all firewall profiles are on, and the
# hosts redirects are applied. No client patch is passed and automatic patch loading is disabled
# (-i): patches are address-specific. Evidence stays in private staging.

. "$PSScriptRoot\D1Paths.ps1"
. "$PSScriptRoot\D1Sfo.ps1"
. "$PSScriptRoot\D1ClientPatch.ps1"
$Tester = (-not $Repo) -and (Test-D1TesterMode)
if (-not $Repo -and -not $Tester) { $Repo = Get-D1Path Workspace }
# Prebuilt servers (D1_SERVER_BIN) are used unless -ServerBin names a folder.
if (-not $ServerBin) { $preset = Get-D1ServerBin; if ($preset) { $ServerBin = $preset } }

# The lab's self-signed server certificate, written as PEM (the formats `openssl req -x509 -newkey rsa:2048
# -nodes` wrote: a CERTIFICATE block, and an unencrypted PKCS#8 PRIVATE KEY block) from pwsh itself, so no
# Git openssl is needed. Returns $true when written. Only when this runtime cannot (no ExportPkcs8PrivateKeyPem,
# before .NET 7) does the caller fall back to Git's openssl.
function New-D1LabCertificate([string]$CertPath, [string]$KeyPath, [string[]]$DnsNames, [int]$Days = 2) {
    try {
        $rsa = [Security.Cryptography.RSA]::Create(2048)
        $dn = [Security.Cryptography.X509Certificates.X500DistinguishedName]::new("CN=$($DnsNames[0])")
        $req = [Security.Cryptography.X509Certificates.CertificateRequest]::new($dn, $rsa,
            [Security.Cryptography.HashAlgorithmName]::SHA256, [Security.Cryptography.RSASignaturePadding]::Pkcs1)
        $san = [Security.Cryptography.X509Certificates.SubjectAlternativeNameBuilder]::new()
        foreach ($n in $DnsNames) { $san.AddDnsName($n) }
        $req.CertificateExtensions.Add($san.Build())
        $req.CertificateExtensions.Add([Security.Cryptography.X509Certificates.X509BasicConstraintsExtension]::new($true, $false, 0, $true))
        $req.CertificateExtensions.Add([Security.Cryptography.X509Certificates.X509SubjectKeyIdentifierExtension]::new($req.PublicKey, $false))
        $cert = $req.CreateSelfSigned([DateTimeOffset]::UtcNow.AddMinutes(-5), [DateTimeOffset]::UtcNow.AddDays($Days))
        [IO.File]::WriteAllText($CertPath, $cert.ExportCertificatePem() + "`n")
        [IO.File]::WriteAllText($KeyPath, $rsa.ExportPkcs8PrivateKeyPem() + "`n")
        return $true
    } catch {
        Remove-Item -LiteralPath $CertPath, $KeyPath -Force -ErrorAction SilentlyContinue
        return $false
    }
}

function Linux([string]$p) { '/mnt/' + $p.Substring(0, 1).ToLowerInvariant() + ($p.Substring(2) -replace '\\', '/') }
if ($Tester) {
    # Tester mode: this repository's registry (or D1_BUILDS), the tester's own dump and the manifest file.
    $reg = Get-D1BuildRegistry
    $registryPath = $reg.Path; $registry = $reg.Registry
} else {
    $registryPath = (Get-Item -LiteralPath (Join-Path $Repo 'capture-rig\builds.json')).FullName
    $registry = Get-Content -LiteralPath $registryPath -Raw | ConvertFrom-Json
}
if ($registry.schema -ne 1) { throw 'Unsupported build registry schema' }
if (-not $Build) { $Build = if ($env:D1_BUILD) { $env:D1_BUILD } else { $registry.default } }
$entry = $registry.builds.$Build
if ($null -eq $entry) { throw "Unknown build: $Build" }
# A split dump (base folder + update folder, Resolve-D1Dump): the emulator is pointed at the BASE eboot.bin and overlays the update
# from <base>-UPDATE / <base>-patch; the pin and param.sfo checks read the update's files (the final executable).
$dumpInfo = if ($Tester) { Resolve-D1Dump (Get-D1Path Game) } else { $null }
$launch = if ($Tester) { Join-Path $(if ($dumpInfo.Base) { $dumpInfo.Base } else { Get-D1Path Game }) 'eboot.bin' } else { Join-Path $Repo $entry.launch }
$pinDir = if ($Tester -and $dumpInfo.EbootDir) { $dumpInfo.EbootDir } else { Split-Path $launch }
$pinEboot = Join-Path $pinDir 'eboot.bin'
if (-not $Manifest) { $Manifest = if ($Tester) { Get-D1ManifestPath } else { Join-Path $Repo $entry.manifest } }
$stamp = (Get-Date).ToUniversalTime().ToString('yyyyMMdd-HHmmss')
$out = if ($OutDir) { $OutDir } elseif ($Tester) { Join-Path (Get-D1Path Staging) "contained-boot\$stamp-$Name" } else { Join-Path $Repo "cfw-staging\contained-boot\$stamp-$Name" }
if (Test-Path -LiteralPath $out) { throw "Refusing existing output: $out" }
New-Item -ItemType Directory -Path $out | Out-Null
$checks = [ordered]@{}
function Check([string]$label, [bool]$ok, $detail) { $checks[$label] = [ordered]@{ pass = $ok; detail = $detail } }
# One line per step before the emulator starts, so a start that stops early shows where. Never throws; no paths, keys or addresses in the text.
function Write-D1BootProgress([string]$step) {
    try { Add-Content -LiteralPath (Join-Path $out 'boot-progress.log') -Value "$([DateTime]::UtcNow.ToString('o')) $step" -ErrorAction Stop } catch { }
}

# Wine or Proton on Linux: Wine's ntdll.dll exports wine_get_version, and Windows' own ntdll.dll does not. A Software\Wine
# registry key alone is not proof: a real Windows PC can have one, left by another program (a tester on Windows 11 was refused
# This PC because of it, 11 Dec 2026). If the export can't be checked, Wine's own environment variables decide. Asked once per run.
function Test-D1Wine {
    if ($null -ne $script:D1IsWine) { return $script:D1IsWine }
    $script:D1IsWine = [bool]($env:WINEPREFIX -or $env:WINELOADER)
    try {
        if (-not ('D1Probe.Wine' -as [type])) {
            Add-Type -Namespace D1Probe -Name Wine -MemberDefinition @'
[DllImport("kernel32.dll", CharSet = CharSet.Ansi)] public static extern IntPtr GetModuleHandleA(string name);
[DllImport("kernel32.dll", CharSet = CharSet.Ansi)] public static extern IntPtr GetProcAddress(IntPtr module, string name);
'@
        }
        $ntdll = [D1Probe.Wine]::GetModuleHandleA('ntdll.dll')
        if ($ntdll -ne [IntPtr]::Zero) { $script:D1IsWine = [D1Probe.Wine]::GetProcAddress($ntdll, 'wine_get_version') -ne [IntPtr]::Zero }
    } catch { }
    $script:D1IsWine
}
# Wine on a Mac (CrossOver, Whisky, Wine on Apple Silicon): Wine's ntdll exports wine_get_host_version, whose sysname is "Darwin" on
# macOS; Wine also maps the Mac's root as drive Z:, where macOS keeps System\Library\CoreServices\SystemVersion.plist. Under Wine on a Mac
# a probe bind of 127.77.0.2 can succeed and the relay's own bind then fail ("cannot bind 127.77.0.2:20080: Bad device type (os error 66)",
# 0.1.15, Apple M4), so the probe is not trusted there. Asked once per run; $false when not under Wine.
function Test-D1WineMacHost {
    if ($null -ne $script:D1WineMac) { return $script:D1WineMac }
    $script:D1WineMac = $false
    if (-not (Test-D1Wine)) { return $false }
    try {
        if (-not ('D1Probe.WineHost' -as [type])) {
            Add-Type -Namespace D1Probe -Name WineHost -MemberDefinition @'
[System.Runtime.InteropServices.UnmanagedFunctionPointer(System.Runtime.InteropServices.CallingConvention.Cdecl)]
public delegate void HostVersion(out IntPtr sysname, out IntPtr release);
[DllImport("kernel32.dll", CharSet = CharSet.Ansi)] public static extern IntPtr GetModuleHandleA(string name);
[DllImport("kernel32.dll", CharSet = CharSet.Ansi)] public static extern IntPtr GetProcAddress(IntPtr module, string name);
public static string SysName() {
    IntPtr f = GetProcAddress(GetModuleHandleA("ntdll.dll"), "wine_get_host_version");
    if (f == IntPtr.Zero) return null;
    IntPtr s, r;
    ((HostVersion)Marshal.GetDelegateForFunctionPointer(f, typeof(HostVersion)))(out s, out r);
    return s == IntPtr.Zero ? null : Marshal.PtrToStringAnsi(s);
}
'@
        }
        $script:D1WineMac = ([D1Probe.WineHost]::SysName() -eq 'Darwin')
    } catch { }
    if (-not $script:D1WineMac) {
        $script:D1WineMac = [bool](Test-Path -LiteralPath 'Z:\System\Library\CoreServices\SystemVersion.plist' -ErrorAction SilentlyContinue)
    }
    [bool]$script:D1WineMac
}
# Hosted servers on the contained network bind 127.77.0.2. Windows and Linux carry all of 127.0.0.0/8; macOS carries only 127.0.0.1 until an
# alias is added, so under CrossOver (Wine) on a Mac the relay stopped with "cannot bind 127.77.0.2:20080: OS Error 10049". Bind once and
# release before anything starts. Returns the host address to use: $Address, or 127.0.0.1 when $Address can't be bound and the emulator
# accepts it ($LoopbackOk: it carries D1_NET_HOST_PORTS and so limits the guest to the relay's ports). Otherwise it refuses with the
# one-line fix. The address is a parameter only so an offline test can inject one.
function Assert-D1ContainedHostBindable([string]$Address = '127.77.0.2', [bool]$LoopbackOk = $false) {
    $err = $null
    $l = $null
    try {
        $l = New-Object System.Net.Sockets.TcpListener ([System.Net.IPAddress]::Parse($Address)), 0
        $l.Start()
    } catch { $err = $_.Exception.Message } finally { if ($l) { try { $l.Stop() } catch { } } }
    # Under Wine on a Mac the probe can pass where the relay's real bind fails: only 127.0.0.1 is trusted there.
    if ($null -eq $err -and $Address -ne '127.0.0.1' -and (Test-D1WineMacHost)) { $err = 'Wine on macOS: only 127.0.0.1 is on the loopback' }
    if ($null -eq $err) { return $Address }
    if ($LoopbackOk) { return '127.0.0.1' }
    if (Test-D1Wine) {
        throw "Refusing: this Mac carries only 127.0.0.1 on its loopback, so Our servers' address $Address can't be used. In macOS Terminal (outside CrossOver/Wine) run once: sudo ifconfig lo0 alias $Address up  - then start again (repeat after each restart of the Mac). Or use the native macOS route: macos/d1-mac.sh (see macos/README.md)."
    }
    throw "Refusing: Our servers' address $Address can't be bound on this PC ($err). Check that no security program or network setting blocks the loopback address, then press Play again."
}
# The host ports the emulator lets the guest reach when the host side is 127.0.0.1 (D1_NET_HOST_PORTS): every role 0 (lab address) TCP
# port the relay listens on, ports below 1024 moved up by the low-port offset as the relay moves them. The role 0 list is
# Allowlist::standard() in ps4/d1-server/crates/d1-relay/src/ports.rs (tests/test_wine_loopback.py fails when they differ).
function Get-D1HostPortsList([int]$Offset) {
    $role0Tcp = 80, 443, 3075, 4110, 8080, 8788, 31315, 32556
    ($role0Tcp | ForEach-Object { if ($_ -lt 1024) { $_ + $Offset } else { $_ } }) -join ','
}
# The emulator's side: set only for a loopback host side, and never let one be inherited otherwise (as D1_NET_LOW_PORT_OFFSET).
function Set-D1NetHostPortsEnv([string]$Ports) {
    if ($Ports) { $env:D1_NET_HOST_PORTS = $Ports }
    else { Remove-Item -Path env:D1_NET_HOST_PORTS -ErrorAction SilentlyContinue }
}
# -- containment ----------------------------------------------------------------------------------
$exe = (Get-Item -LiteralPath $Emulator).FullName
# Hosted servers and an emulator that carries its own contained network (the ASCII string D1_NET_CONTAINED is in the exe): the
# emulator's network is the contained one (guest 10.77.0.2, host side 127.77.0.2, only the names of the hosts list resolve, everything
# else is refused inside the emulator), so there is no lab adapter, firewall block or hosts redirect to check. The emulator must then
# confirm that network in its log within $ContainedLineSeconds seconds, or it is stopped by its pid below. An older emulator, and every
# local run, take the gates and addresses below as they always did.
$Contained = [bool]($Hosted -and (Test-D1ContainedCapable $exe))
$ContainedHost = '127.77.0.2'
$HostPortsFallback = $false
# The emulator reads D1_NET_HOSTS as a narrow string: it needs a path of ASCII characters only (the path, or its 8.3 name).
if ($Contained) {
    $HostsFull = (Get-Item -LiteralPath $HostsList).FullName
    $HostsEnv = Get-D1AsciiPath $HostsFull
    if (-not $HostsEnv) { throw "Refusing: the contained network reads its hosts list ($HostsFull) through the emulator's narrow environment string, and that path has characters outside ASCII and no ASCII short name on this disk. Put the release in a folder with an ASCII-only path (or turn on 8.3 names for the drive)." }
}
# macOS lo0 carries only 127.0.0.1: when 127.77.0.2 can't be bound, an emulator that limits the guest to listed host ports
# (D1_NET_HOST_PORTS in its exe) takes 127.0.0.1; an older one gets the refusal naming the alias.
if ($Contained) {
    Write-D1BootProgress 'checking the contained host address'
    $ContainedHost = Assert-D1ContainedHostBindable $ContainedHost (Test-D1ContainedCapable $exe 'D1_NET_HOST_PORTS')
    $HostPortsFallback = ($ContainedHost -eq '127.0.0.1')
}
# Where Windows reaches the servers: the contained host address, the lab address, or loopback.
$target = if ($Contained) { $ContainedHost } else { $(if ($LabIp) { $LabIp } else { '127.0.0.1' }) }
if ($Contained) {
    Check 'contained network: the emulator carries it (D1_NET_CONTAINED); no lab adapter, firewall block or hosts redirect is used' $true "guest $LabIp, host $ContainedHost"
} else {
# The firewall block, the lab adapter and the hosts redirect are Windows-only: under Wine an emulator without its own contained network cannot be started.
if (Test-D1Wine) {
    if ($Hosted) { throw 'Refusing: this emulator build has no contained network, which Wine/Proton needs for our servers; update to the current tester release.' }
    throw 'Refusing: This PC servers need the Windows lab network, which Wine/Proton does not have; on Linux choose Our servers in Settings.'
}
$profiles = Get-NetFirewallProfile
Check 'all firewall profiles enabled' (@($profiles | Where-Object { -not $_.Enabled }).Count -eq 0) (@($profiles | ForEach-Object { "$($_.Name)=$($_.Enabled)" }) -join ' ')
$blocks = @(Get-NetFirewallRule -PolicyStore ActiveStore -Direction Outbound -Action Block -Enabled True -ErrorAction SilentlyContinue |
    Where-Object { $_.Profile -eq 'Any' -and (($_ | Get-NetFirewallApplicationFilter).Program -eq $exe) })
Check 'enabled outbound block for the exact emulator, all profiles' ($blocks.Count -ge 1) (@($blocks.DisplayName) -join '; ')
if ($LabIp) {
    $labAddr = Get-NetIPAddress -IPAddress $LabIp -AddressFamily IPv4 -ErrorAction SilentlyContinue
    $nic = if ($labAddr) { Get-NetAdapter -InterfaceIndex $labAddr.InterfaceIndex -IncludeHidden } else { $null }
    Check 'lab address on the virtual KM-TEST adapter' ([bool]$nic -and ($nic.ComponentID -eq '*msloop' -or $nic.InterfaceDescription -like 'Microsoft KM-TEST Loopback Adapter*')) ([ordered]@{ alias = $labAddr.InterfaceAlias; description = $nic.InterfaceDescription })
    $labRoutes = @(if ($labAddr) { Get-NetRoute -InterfaceIndex $labAddr.InterfaceIndex -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue })
    Check 'lab adapter has no default route' ($labRoutes.Count -eq 0) $labRoutes.Count
    $blockRanges = @(foreach ($b in $blocks) { ($b | Get-NetFirewallAddressFilter).RemoteAddress }) | Sort-Object -Unique
    $expectedRanges = @('0.0.0.0-10.76.255.255', '10.78.0.0-255.255.255.255', '::-ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff') | Sort-Object
    Check 'emulator block covers everything except 10.77.0.0/24' ((@($blockRanges) -join ',') -eq ($expectedRanges -join ',')) $blockRanges
}
$hostsText = Get-Content -LiteralPath $SystemHosts
$wanted = @(Get-Content -LiteralPath $HostsList | Where-Object { $_ -match '^\s*127\.0\.0\.1\s+(\S+)' } | ForEach-Object { ($_ -split '\s+')[1] })
$missing = @($wanted | Where-Object { $n = $_; -not ($hostsText | Where-Object { $_ -match "^\s*$([regex]::Escape($target))\s+$([regex]::Escape($n))\s*$" }) })
Check 'hosts redirects applied' ($missing.Count -eq 0 -or $AllowUnredirected) ([ordered]@{ wanted = $wanted.Count; missing = $missing; allowedBecauseFirewallBlocks = [bool]$AllowUnredirected })
foreach ($hostName in $wanted | Where-Object { $missing -notcontains $_ }) {
    $resolved = @(try { [Net.Dns]::GetHostAddresses($hostName) | ForEach-Object { $_.ToString() } } catch { 'UNRESOLVED' })
    if (@($resolved | Where-Object { $_ -ne $target -and $_ -ne '::1' }).Count) { Check "resolves to ${target}: $hostName" $false $resolved }
}
}
# shadPS4 0.19's -i also drops an explicit -p patch, so with -ClientPatch the emulator's automatic
# patch folder must be empty instead.
$autoPatches = @(Get-ChildItem -LiteralPath (Join-Path (Split-Path $exe) 'user\patches') -Recurse -File -ErrorAction SilentlyContinue)
Check 'emulator automatic patch folder empty' ($autoPatches.Count -eq 0) $autoPatches.Count
$running = @(Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -match '^shadps4$|^rpcs3$' })
Check 'no emulator already running' ($running.Count -eq 0) (@($running.Id) -join ' ')

# -- inputs ---------------------------------------------------------------------------------------
if ($Tester -and $dumpInfo.Kind -eq 'update-only') { Check 'base folder found for the update' $false $dumpInfo.Error }
if ($Tester -and $dumpInfo.Kind -eq 'split' -and -not $dumpInfo.Conventional) { Check 'update folder named for the emulator' $false "$($dumpInfo.Note). $($dumpInfo.Fix)" }
$launchItem = Get-Item -LiteralPath $pinEboot
$launchSha = (Get-FileHash -LiteralPath $pinEboot).Hash.ToLowerInvariant()
$pinOk = (($launchItem.Length -eq $entry.launch_bytes -and $launchSha -eq $entry.launch_sha256) -or ($Tester -and $entry.eboot_sha256 -and $launchItem.Length -eq $entry.eboot_bytes -and $launchSha -eq $entry.eboot_sha256))
Check "launch executable is build $Build" $pinOk "$($launchItem.Length) $launchSha"
$sfo = Join-Path $pinDir 'sce_sys\param.sfo'
Check 'param.sfo beside the executable' (Test-Path -LiteralPath $sfo) $sfo
# The emulator skips a patch's byte lines when its AppVer differs from the loaded param.sfo's APP_VER (the update's,
# for a split dump). On the supported build only, pass a copy whose "01.00" entries carry the game's APP_VER (D1ClientPatch.ps1).
$clientPatchAppVer = $null
if ($ClientPatch -and $pinOk) {
    $adj = Resolve-D1ClientPatch $ClientPatch $sfo $out
    Check 'client patch prepared for the game APP_VER' $adj.Ok $adj.Error
    if ($adj.Ok) {
        Write-Host $adj.Message
        $clientPatchAppVer = [ordered]@{ appVer = $adj.AppVer; rewritten = $adj.Rewritten; entriesChanged = $adj.Changed }
        $ClientPatch = $adj.Path
    }
}
# Only servers on this PC read the manifest; hosted servers have their own.
if (-not $Hosted) {
    $manifestItem = Get-Item -LiteralPath $Manifest -ErrorAction SilentlyContinue
    $manifestSha = if ($manifestItem) { (Get-FileHash -LiteralPath $Manifest).Hash.ToLowerInvariant() } else { $null }
    $manifestPinned = $entry.manifest_sha256 -and $manifestSha -eq $entry.manifest_sha256 -and $manifestItem.Length -eq $entry.manifest_bytes
    Check 'served manifest matches the recorded build pin' $manifestPinned ([ordered]@{ path = $Manifest; sha256 = $manifestSha })
}

$receipt = [ordered]@{
    name = $Name; labIp = $(if ($LabIp) { $LabIp } else { $null }); build = $Build; build_label = $entry.build_label; addresses_valid = $entry.addresses_valid
    startedUtc = [DateTime]::UtcNow.ToString('o'); emulator = $exe
    emulatorSha256 = (Get-FileHash -LiteralPath $exe).Hash.ToLowerInvariant()
    launch = $launch; autoPatchesDisabled = (-not $ClientPatch); autoPatchFolderEmpty = ($autoPatches.Count -eq 0)
    clientPatch = if ($ClientPatch) { [ordered]@{ path = (Get-Item -LiteralPath $ClientPatch).FullName
        sha256 = (Get-FileHash -LiteralPath $ClientPatch).Hash.ToLowerInvariant(); synthetic = $true } } else { $null }
    clientPatchAppVer = $clientPatchAppVer
    input = if ($OperatorInput) { 'operator' } else { "virtual key $TitleKey x$TitleTaps after ${TitleDelaySeconds}s; up to $WizardTaps wizard taps every ${WizardIntervalSeconds}s while in profile_setup; up to $CharacterTaps character taps every ${TapIntervalSeconds}s once character:signin has lasted ${CharacterGraceSeconds}s; up to $StartTaps start taps every ${TapIntervalSeconds}s once bootflow:start has lasted ${StartGraceSeconds}s" }
    checks = $checks
    mode = if ($NoEmulator) { 'servers only' } elseif ($NoServers) { 'emulator only' } else { 'servers and emulator' }
}
# Hosted servers: which network the emulator runs on (the contained one when its exe carries it, else the lab adapter's).
if ($Hosted) { $receipt.network = if ($Contained) { [ordered]@{ kind = 'contained'; guest = $LabIp; host = $ContainedHost } } else { [ordered]@{ kind = 'lab adapter'; guest = $LabIp } } }
$failed = @($checks.Keys | Where-Object { -not $checks[$_].pass })
if ($failed.Count) {
    $receipt.refused = $failed
    $receipt | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath (Join-Path $out 'receipt.json') -Encoding utf8
    throw "Refusing launch: $(@($failed | ForEach-Object { $d = $checks[$_].detail; if ($d -is [string] -and $d) { "$_ ($d)" } else { $_ } }) -join '; ')"
}

# -- servers --------------------------------------------------------------------------------------
# Loopback runs use the WSL servers (mirrored networking forwards 127.0.0.1). With -LabIp the same
# servers run natively on Windows: under mirrored networking Windows owns 10.77.0.2 itself, so a
# Windows client never reaches a WSL listener on that address.
$winServers = @()
function Stop-WinServers {
    foreach ($p in $winServers) { if (-not $p.HasExited) { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue; $p.WaitForExit(10000) | Out-Null } }
    $alive = @($winServers | Where-Object { -not $_.HasExited } | ForEach-Object { $_.Id })
    "stopped $([DateTime]::UtcNow.ToString('o')): $(@($winServers.Id) -join ' ') alive=$($alive -join ' ')" |
        Set-Content -LiteralPath (Join-Path $out 'servers-stopped.txt')
}
# Hosted servers: starts d1-relay client and waits for its ready line. Returns the relay's process and session id.
# On a refusal, a bind failure, an early exit or the timeout it stops the relay by its exact PID and throws the
# reason line from the relay's log (the relay never prints the tester key; only its own refusal lines are shown).
# Local servers check their ports before starting. For the hosted relay, its socket binds check
# for collisions on the addresses it uses, and the same listener scope check runs after startup.
# Wine or Proton's PowerShell has no NetTCPIP module (Get-NetTCPConnection, Get-NetUDPEndpoint). Without them the listener
# checks use .NET's IPGlobalProperties, which gives an address and a port but no owning process: OwningProcess is then $null, and
# every check that needs the owner says so in boot-progress.log (once per kind) and is skipped, never failed. Test-D1Cmdlet is the
# one place that asks whether a cmdlet exists (tests replace it).
function Test-D1Cmdlet([string]$Name) { [bool](Get-Command $Name -ErrorAction SilentlyContinue) }
function Write-D1Degrade([string]$Line) {
    if ($script:D1DegradeNoted -notcontains $Line) {
        $script:D1DegradeNoted = @($script:D1DegradeNoted) + $Line
        if (Get-Command Write-D1BootProgress -ErrorAction SilentlyContinue) { Write-D1BootProgress $Line }
    }
}
# Listening TCP sockets as objects with LocalAddress, LocalPort and OwningProcess. With -Owners and a known owner, only those
# processes' sockets; with the owner unknown, every listener (the caller then matches by address and port).
function Get-D1TcpListen([int[]]$Owners = $null) {
    if (Test-D1Cmdlet 'Get-NetTCPConnection') {
        # With WMI/CIM broken ("Cannot connect to CIM server. Not found") the cmdlet throws under $ErrorActionPreference = 'Stop'
        # whatever -ErrorAction says: any error falls back to the .NET listener list below.
        try {
            $all = @(Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue)
            if ($null -ne $Owners) { $all = @($all | Where-Object { $_.OwningProcess -in $Owners }) }
            return $all
        } catch {
            Write-D1Degrade 'CIM unavailable: TCP/UDP listeners read without their owning process'
        }
    } else {
        Write-D1Degrade 'no Get-NetTCPConnection (Wine): TCP listeners are read without their owning process'
    }
    try {
        @([System.Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners() |
            ForEach-Object { [pscustomobject]@{ LocalAddress = $_.Address.ToString(); LocalPort = [int]$_.Port; OwningProcess = $null } })
    } catch {
        Write-D1Degrade 'TCP listeners could not be read (Wine): the port check is skipped'
        @()
    }
}
function Get-D1UdpEndpoint([int[]]$Owners = $null) {
    if (Test-D1Cmdlet 'Get-NetUDPEndpoint') {
        try {
            $all = @(Get-NetUDPEndpoint -ErrorAction SilentlyContinue)
            if ($null -ne $Owners) { $all = @($all | Where-Object { $_.OwningProcess -in $Owners }) }
            return $all
        } catch {
            Write-D1Degrade 'CIM unavailable: TCP/UDP listeners read without their owning process'
            return @()
        }
    }
    Write-D1Degrade 'no Get-NetUDPEndpoint (Wine): UDP listeners are not checked'
    @()
}
function Assert-D1ServerPortsFree {
    $busy = @(Get-D1TcpListen | Where-Object { $_.LocalPort -in 80,443,8080,8788,3075,31313,31315,32556 })
    if (-not $busy.Count) { return }
    # Name the program holding each port: a player's own proxy or dev server on 8080 is fixed by closing it, and the message
    # has to say which program that is (the owning process comes with Get-NetTCPConnection; Wine's fallback has none).
    $held = @($busy | ForEach-Object {
        $owner = if ($_.OwningProcess) {
            $p = Get-Process -Id $_.OwningProcess -ErrorAction SilentlyContinue
            if ($p) { " (held by $($p.ProcessName), pid $($_.OwningProcess))" } else { " (held by pid $($_.OwningProcess))" }
        } else { '' }
        "$($_.LocalAddress):$($_.LocalPort)$owner"
    })
    throw "Refusing: server ports already in use: $($held -join ' '). Close the program named, or restart the PC, then press Play again."
}
function Get-D1ListenerScope([int[]]$ProcessIds, [string]$LabAddress, $Listen = $null) {
    # Whose socket is whose needs the NetTCPIP cmdlets; without them (Wine) the scope cannot be judged, so it is reported as not
    # checked and nothing is refused.
    if ($null -eq $Listen -and -not (Test-D1Cmdlet 'Get-NetTCPConnection')) {
        Write-D1Degrade 'listener scope not checked: no Get-NetTCPConnection (Wine) to say which listener belongs to the server'
        return [pscustomobject]@{ Lines = @('not checked: the owner of a listener is unknown on this system'); Outside = @() }
    }
    if ($null -eq $Listen) { $Listen = @(Get-D1TcpListen $ProcessIds) }
    $udp = @(Get-D1UdpEndpoint $ProcessIds)
    [pscustomobject]@{
        Lines = @($Listen | ForEach-Object { "tcp $($_.LocalAddress):$($_.LocalPort)" }) + @($udp | ForEach-Object { "udp $($_.LocalAddress):$($_.LocalPort)" })
        Outside = @($Listen + $udp | Where-Object { $_.LocalAddress -notin @('127.0.0.1', $LabAddress) })
    }
}
# Linux refuses ports below 1024 to an ordinary program, so under Wine or Proton the relay (--low-port-offset) and the emulator
# (D1_NET_LOW_PORT_OFFSET) move the game's ports 80 and 443 up by this much: 80 -> 20080, 443 -> 20443 on the contained host
# address. The one place the number is written; the game still sees 80 and 443, and the servers are not told.
function Get-D1LowPortOffset { if (Test-D1Wine) { 20000 } else { 0 } }
# The emulator's side of it: set D1_NET_LOW_PORT_OFFSET for an offset above 0, and never let one be inherited otherwise.
function Set-D1NetLowPortEnv([int]$Offset) {
    if ($Offset -gt 0) { $env:D1_NET_LOW_PORT_OFFSET = [string]$Offset }
    else { Remove-Item -Path env:D1_NET_LOW_PORT_OFFSET -ErrorAction SilentlyContinue }
}
# The relay could not bind a port with "access denied" (10013). Under Wine or Proton, Linux lets an ordinary program use a port below
# 1024 only when the system allows it. On Windows another program or a port reservation holds the port. The reason says which, and
# what to do.
function Get-D1BindHint([string]$Reason, [bool]$Wine) {
    if ($Reason -notmatch '^d1-relay: cannot bind \S+:(\d+): .*(10013|denied)') { return $Reason }
    $port = [int]$Matches[1]
    if ($Wine) {
        if ($port -ge 1024) { return $Reason }
        return "$Reason. On Linux (Wine or Proton) a program may use ports below 1024 only when the system allows it: run " +
            "'sudo sysctl -w net.ipv4.ip_unprivileged_port_start=80' and play again (it lasts until a restart)"
    }
    return "$Reason. Another program or a Windows port reservation holds port $port (for port 80 often the Windows HTTP " +
        "service: 'netsh http show servicestate' lists it)"
}
# The relay's words for the contained host address. Normally the game's lab address is separate from loopback, and loopback carries
# only the emulator's shadNet 31313 and WebAPI 31315 (--loop-ports). In the 127.0.0.1 fallback (macOS) both roles share one address:
# role 0 already listens on 127.0.0.1:31315 (d1-responder's WebAPI on the lab address, the friendList service), so the emulator's own
# 127.0.0.1:31315 reaches that same service, and a role 1 listener on 31315 would be a second bind of the same address and port.
# Only 31313 is then a loopback port. D1_NET_HOST_PORTS applies to TCP and UDP in the emulator, so the list also covers UDP 3075.
function Get-D1RelayLabWords([string]$LabAddr) {
    $loop = if ($LabAddr -eq '127.0.0.1') { '31313' } else { '31313,31315' }
    @('--lab-addr', $LabAddr, '--loop-ports', $loop)
}
# The refusal for a release program Windows would not start. "Access is denied" at process start is a security program, Windows
# Security's Controlled folder access, or Smart App Control blocking the file, not a fault of the release; say which, when it can be read.
function Get-D1BlockedStartHint([string]$Name, [string]$Message) {
    if ($Message -notmatch 'denied|blocked|virus|0x80070005|0xC0000022') { return "Hosted servers: $Name could not start: $Message" }
    $sac = $null
    try { $sac = (Get-ItemProperty -LiteralPath 'HKLM:\SYSTEM\CurrentControlSet\Control\CI\Policy' -Name VerifiedAndReputablePolicyState -ErrorAction Stop).VerifiedAndReputablePolicyState } catch { }
    $who = if ($sac -eq 1) { 'Smart App Control is on and blocks programs without a known signature' }
           else { 'a security program (or Windows Security''s Controlled folder access) blocked it' }
    "Refusing: Windows would not start $Name ($Message): $who. Allow the release folder in your security program (or restore $Name from its quarantine), then press Play again. Smart App Control can't allow single programs: if it is on, Windows Security > App & browser control > Smart App Control settings decides."
}
function Start-D1Relay([string]$Exe, [string]$Url, [string]$KeyFile, [string]$InstallId, [string]$Release, [string]$Session, [string]$RunDir, [int]$TimeoutSeconds = 60, [string]$LabAddr = '', [int]$LowPortOffset = 0, [int]$Activity = 0) {
    function Format-RelayArg([string]$v) { ConvertTo-D1ProcessArg $v }   # one quoting rule (D1Paths.ps1)
    # The address $Url is on this command line and nowhere else. $LabAddr (the contained network's host side) is given only when the emulator has one.
    $relayWords = @('client', '--url', $Url, '--key-file', $KeyFile, '--install-id', $InstallId, '--release', $Release, '--session', $Session)
    if ($LabAddr) {
        # The contained game talks to the lab address. Only shadPS4's shadnet and WebAPI use host loopback.
        $relayWords += Get-D1RelayLabWords $LabAddr
    }
    if ($LowPortOffset -gt 0) { $relayWords += @('--low-port-offset', [string]$LowPortOffset) }
    if ($Activity -gt 0) { $relayWords += @('--activity', [string]$Activity) }
    $relayArgs = $relayWords | ForEach-Object { Format-RelayArg $_ }
    $outLog = Join-Path $RunDir 'relay.log'; $errLog = Join-Path $RunDir 'relay.err.log'
    # Windows can refuse to run the release's programs: a security program or Smart App Control blocks d1-relay.exe while it
    # loads, and Start-Process then fails with "Access is denied" (0.1.15, a tester's Windows 11 PC; the relay ended 0xC0000022).
    try {
        $p = Start-Process -FilePath $Exe -ArgumentList ($relayArgs -join ' ') -PassThru -WindowStyle Hidden `
            -RedirectStandardOutput $outLog -RedirectStandardError $errLog -ErrorAction Stop
    } catch {
        throw (Get-D1BlockedStartHint 'd1-relay.exe' $_.Exception.Message)
    }
    $p.Id | Set-Content -LiteralPath (Join-Path $RunDir 'relay.pid')
    function Read-RelayLines { @(foreach ($f in $outLog, $errLog) { if (Test-Path -LiteralPath $f) { Get-Content -LiteralPath $f -ErrorAction SilentlyContinue } }) }
    function Stop-Relay { if (-not $p.HasExited) { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue; $p.WaitForExit(10000) | Out-Null } }
    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    $reason = $null
    do {
        $lines = Read-RelayLines
        $ready = @($lines | Where-Object { $_ -match '^d1-relay: ready session=(\S+) slot=\d+\s*$' }) | Select-Object -First 1
        if ($ready) {
            $null = $ready -match '^d1-relay: ready session=(\S+)'
            $relaySessionId = $Matches[1]
            [IO.File]::WriteAllText((Join-Path $RunDir 'relay-session.txt'), $relaySessionId + "`n")
            return [pscustomobject]@{ Process = $p; Session = $relaySessionId }
        }
        $bad = @($lines | Where-Object { $_ -match '^d1-relay: (refused: |cannot bind )' }) | Select-Object -First 1
        if ($bad) { $reason = $bad.Trim(); break }
        if ($p.HasExited) {
            $lines = Read-RelayLines   # whatever it wrote last
            $bad = @($lines | Where-Object { $_ -match '^d1-relay: (refused: |cannot bind )' }) | Select-Object -First 1
            $reason = if ($bad) { $bad.Trim() } else { "d1-relay exited with code $($p.ExitCode) before it was ready" }
            break
        }
        if ((Get-Date) -gt $deadline) { $reason = "d1-relay was not ready after $TimeoutSeconds s"; break }
        Start-Sleep -Milliseconds 200
    } while ($true)
    $reason = Get-D1BindHint $reason (Test-D1Wine)
    Stop-Relay
    # The same record a local stop leaves (Stop-WinServers): what was stopped, and how.
    "stopped $([DateTime]::UtcNow.ToString('o')): $($p.Id) alive=$(@(if (-not $p.HasExited) { $p.Id }) -join ' ') how=stopped by its pid after: $reason" |
        Set-Content -LiteralPath (Join-Path $RunDir 'servers-stopped.txt')
    throw "Hosted servers: $reason"
}
# Hosted servers on the contained network under Wine or Proton: ports 80 and 443 are listened on at +offset (0 elsewhere).
# Only an emulator that reads D1_NET_LOW_PORT_OFFSET (the name is in its exe) follows the move; an older one keeps the real
# ports, and Linux then needs the sysctl the relay's bind refusal names.
$LowPortOffset = if ($Contained) { Get-D1LowPortOffset } else { 0 }
if ($LowPortOffset -gt 0 -and -not (Test-D1ContainedCapable $exe 'D1_NET_LOW_PORT_OFFSET')) {
    Write-D1BootProgress 'Wine found, but this emulator cannot move ports 80/443: they are used as they are'
    $LowPortOffset = 0
}
if ($LowPortOffset -gt 0) { Write-D1BootProgress "Wine found: ports 80/443 are moved +$LowPortOffset" }
$HostPorts = if ($Contained -and $HostPortsFallback) { Get-D1HostPortsList $LowPortOffset } else { '' }
if ($HostPorts) {
    Write-D1BootProgress "contained host 127.77.0.2 isn't available (macOS loopback): using 127.0.0.1 with ports $HostPorts"
    # The relay listens on 127.0.0.1 then: another program on those ports would take the game's connections.
    $hp = @($HostPorts -split "," | ForEach-Object { [int]$_ })
    $taken = @(Get-D1TcpListen | Where-Object { $_.LocalPort -in $hp -and $_.LocalAddress -in @('127.0.0.1', '0.0.0.0') })
    if ($taken.Count) { throw "Refusing: server ports already in use on 127.0.0.1: $(@($taken | ForEach-Object { $_.LocalPort }) -join ' '). Close the program using them, or restart the PC, then press Play again." }
}
# The hosted launcher passes the tester's Guardian name as D1_PLAYER_NAME; unset or not a valid name: the default (D1Guardian).
# The emulator signs on with it (users.json) and the local responders are told it too (--npid): with D1_MP=1 only the
# responder's own npid keeps the knobs' identity and geared profile, and any other name gets a fresh, empty Guardian (no
# light, no emblem, no Director nodes; seen on our servers, 10 Dec 2026).
$npid = if ($env:D1_PLAYER_NAME -cmatch '^[A-Za-z0-9_-]{3,16}\z') { $env:D1_PLAYER_NAME } else { 'D1Guardian' }
if ($NoServers) {
    # Emulator only: the servers of an earlier -NoEmulator run must already be listening.
    $up = @(Get-D1TcpListen | Where-Object { $_.LocalAddress -eq $LabIp -and $_.LocalPort -eq (443 + $LowPortOffset) })
    if (-not $up.Count) { throw "Refusing: -NoServers but nothing listens on ${LabIp}:$(443 + $LowPortOffset) (start the servers first)" }
    $receipt.serverPids = @($up.OwningProcess | Where-Object { $null -ne $_ } | Sort-Object -Unique)
} elseif ($Hosted) {
    # Hosted servers: no local server starts here; the relay
    # listens on the lab address and on loopback for the emulator and carries the traffic to the hosted servers.
    $bin = if ($ServerBin) { (Get-Item -LiteralPath $ServerBin).FullName } elseif ($Repo) { Join-Path $Repo 'd1-server\target\release' } else { throw 'Refusing: tester mode has no relay to start. Set D1_SERVER_BIN (or "server_bin" in paths.json) to the folder of the prebuilt servers, or pass -ServerBin.' }
    $relayExe = Join-Path $bin 'd1-relay.exe'
    if (-not (Test-Path -LiteralPath $relayExe -PathType Leaf)) { throw 'Hosted servers: this release has no d1-relay.exe' }
    # The relay's inbound allow rule for this exact program (made by d1-lab-net.ps1, checked as d1-tester-setup.ps1 checks the
    # servers'): a setup from before the relay existed has none, and the first connection would wait on a Windows prompt.
    # The contained network listens on 127.77.0.2, which needs no inbound rule: the check is for the lab adapter's address only.
    if (-not $Contained) {
        . (Join-Path $PSScriptRoot 'd1-lab-net.ps1')
        if (@(Get-D1ServerFirewallProblems @(Get-D1ServerFirewallRules @((Get-Item -LiteralPath $relayExe).FullName)) @((Get-Item -LiteralPath $relayExe).FullName) $LabIp).Count) {
            throw 'Hosted servers: re-run setup (the relay has no firewall rule yet).'
        }
    }
    $receipt.serverBin = $bin
    # The relay's address is never written down (it is on d1-relay's own command line only).
    $receipt.hosted = [ordered]@{ relayUrl = '(hidden)'; release = $RelayRelease; session = $RelaySession }
    $relayRun = Start-D1Relay $relayExe $RelayUrl $RelayKeyFile $RelayInstallId $RelayRelease $RelaySession $out 300 $(if ($Contained) { $ContainedHost } else { '' }) $LowPortOffset $RelayActivity
    $winServers += $relayRun.Process
    $receipt.hosted.relaySession = $relayRun.Session
    # Only loopback and the lab address (the contained network's host address) may be listened on, as for the local servers; a relay
    # outside that is stopped by its pid.
    $scope = Get-D1ListenerScope @($relayRun.Process.Id) $(if ($Contained) { $ContainedHost } else { $LabIp })
    $scope.Lines | Set-Content -LiteralPath (Join-Path $out 'listeners.txt')
    if ($scope.Outside.Count) { Stop-WinServers; throw "Refusing: a server listener is outside loopback/lab: $(@($scope.Outside | ForEach-Object { "$($_.LocalAddress):$($_.LocalPort)" }) -join ' ')" }
    Set-Content -LiteralPath (Join-Path $out 'servers.ready') -Value 'ready'
    Write-D1BootProgress 'servers ready (hosted)'
} elseif ($LabIp) {
    if (-not $ServerBin -and -not $Repo) { throw 'Refusing: tester mode has no servers to start. Set D1_SERVER_BIN (or "server_bin" in paths.json) to the folder of the prebuilt servers, or pass -ServerBin.' }
    $bin = if ($ServerBin) { (Get-Item -LiteralPath $ServerBin).FullName } else { Join-Path $Repo 'd1-server\target\release' }
    $receipt.serverBin = $bin
    $labNames = @('signon.deadorbit.net', 'signon.gravityshavings.net', 'www1.signon.deadorbit.net', 'www1.signon.gravityshavings.net')
    if (-not (New-D1LabCertificate (Join-Path $out 'tls.crt') (Join-Path $out 'tls.key') $labNames)) {
        # Fallback only: a runtime without the PEM export methods uses Git's openssl when it is installed.
        $openssl = 'C:\Program Files\Git\mingw64\bin\openssl.exe'
        if (Test-Path -LiteralPath $openssl -PathType Leaf) {
            & $openssl req -x509 -newkey rsa:2048 -nodes -keyout (Join-Path $out 'tls.key') -out (Join-Path $out 'tls.crt') -days 2 `
                -subj '/CN=signon.deadorbit.net' `
                -addext "subjectAltName=$(($labNames | ForEach-Object { "DNS:$_" }) -join ',')" 2>$null
        }
    }
    if (-not (Test-Path -LiteralPath (Join-Path $out 'tls.key'))) { throw 'Lab certificate generation failed (pwsh 7.3 or newer writes it itself; older needs Git openssl)' }
    Assert-D1ServerPortsFree
    # The canonical responder knobs (same as wsl-servers-loopback.sh), transport pointed at the lab.
    $serverEnv = [ordered]@{
        # Binaries may have been built in another checkout. Do not let their compiled-in
        # registry path or default build choose a different executable from this launch.
        D1_BUILDS = $registryPath; D1_BUILD = $Build
        D1_ACCOUNT_SOID = '0xD100000000000001'; D1_CHARACTER_SOID = '0xD100000000000101'; D1_503_SOID = '1'
        # The profile fixture is a serialised 01.29 profile object; other builds get the sparse
        # encoder's minimal profile (SOID + orbit destination) with their own instance checksum.
        D1_CHARACTER_LIFECYCLE = '1'
        D1_PROFILE_FILE = $(if ($Repo -and $Build -eq $registry.reference) { Join-Path $Repo 'capture-rig\profiles\profile-old-russia.bin' } else { '' })
        D1_PUSH_CHARACTER = '1'; D1_PUSH_FAMILY = '4,3'; D1_PUSH_AT = 'echo'; D1_PUSH_AFTER_206 = '1'; D1_ACTIVITY_HOST = '0'
        D1_IP = $LabIp; D1_BAP_IP = $LabIp; D1_CLIENT_IP = $LabIp; D1_MANIFEST_FILE = $Manifest
        D1_UPLOAD_DIR = (Join-Path $out 'uploads'); D1_CHARACTER_TRANSCRIPT_DIR = (Join-Path $out 'character-transcripts')
    }
    # Tester mode: the servers read the plain ELF unwrapped from the tester's dump (d1-tester-setup.ps1 -MakeManifest).
    if ($Tester) { $serverEnv['D1_EBOOT'] = Get-D1Path Elf }
    # Tester mode: the dump's packages\ folder for the d1-oracle calls the responder makes (a live
    # equip's art, default dyes and weapon stats); d1-oracle's own default is the lab dump path.
    if ($Tester) { $pk = Join-Path $(if ($dumpInfo.Base) { $dumpInfo.Base } else { Get-D1Path Game }) 'packages'; if (Test-Path -LiteralPath $pk) { $serverEnv['D1_PKGDIR'] = $pk } }
    if ($ActivityHost) {
        $serverEnv['D1_ACTIVITY_HOST'] = '1'
        $serverEnv['D1_AH_HOST_TOKEN'] = '0xD1A0000000000001'
        $serverEnv['D1_AH_HOST_TEXT'] = 'd1ah-d1a0000000000001'
        $serverEnv['D1_AH_PORT'] = '4110'
        if ($Activity) { $serverEnv['D1_AH_ACTIVITY'] = $Activity }
    }
    foreach ($kv in $ExtraServerEnv) {
        if ($kv -notmatch '^(D1_[A-Z0-9_]+)=(.*)$') { throw "ExtraServerEnv entry is not D1_KEY=VALUE: $kv" }
        $serverEnv[$Matches[1]] = $Matches[2]
    }
    # An empty value UNSETS the knob. PowerShell 7.6 keeps a variable that Set-Item gives an empty
    # value, and a server reading an empty knob as a path or number fails (run fg1, 6 Nov 2026).
    foreach ($k in $serverEnv.Keys) {
        if ($serverEnv[$k] -eq '') { Remove-Item -Path "env:$k" -ErrorAction SilentlyContinue }
        else { Set-Item -Path "env:$k" -Value $serverEnv[$k] }
    }
    $serverEnv.GetEnumerator() | ForEach-Object { "$($_.Key)=$($_.Value)" } | Set-Content -LiteralPath (Join-Path $out 'server-environment.txt')
    # Quoted: Start-Process joins an argument list with blanks, and the run folder can have one (a user folder, no 8.3 name).
    $cert = @('--cert', (ConvertTo-D1ProcessArg (Join-Path $out 'tls.crt')), '--key', (ConvertTo-D1ProcessArg (Join-Path $out 'tls.key')))
    $winServers += Start-Process -FilePath (Join-Path $bin 'shadnet-server.exe') -ArgumentList @('--bind', '127.0.0.1:31313') -PassThru -WindowStyle Hidden `
        -RedirectStandardOutput (Join-Path $out 'shadnet.log') -RedirectStandardError (Join-Path $out 'shadnet.err.log')
    $winServers += Start-Process -FilePath (Join-Path $bin 'd1-responder.exe') -ArgumentList (@('--bind', $LabIp, '--npid', $npid) + $cert) -PassThru -WindowStyle Hidden `
        -RedirectStandardOutput (Join-Path $out 'responder.log') -RedirectStandardError (Join-Path $out 'responder.err.log')
    $ahProc = $null
    if ($ActivityHost) {
        $ahArgs = @('serve', '--bind', "${LabIp}:4110")
        if ($Activity) { $ahArgs += @('--activity', (ConvertTo-D1ProcessArg $Activity)) }
        $ahProc = Start-Process -FilePath (Join-Path $bin 'd1-activity-host.exe') -ArgumentList $ahArgs -PassThru -WindowStyle Hidden `
            -RedirectStandardOutput (Join-Path $out 'activity-host.log') -RedirectStandardError (Join-Path $out 'activity-host.err.log')
        $winServers += $ahProc
    }
    # The emulator's own WebAPI (friend list) is configured on 127.0.0.1:31315.
    # The player store, its command file and the multiplayer services belong to the serving responder
    # only: a second responder with D1_STORE would open the same record, poll the same control file
    # (taking the host's grants and checkpoints half the time) and overwrite the record at its next
    # save (integration review, 5 Nov, finding 2). The loopback responder starts without them.
    $primaryOnly = @('D1_STORE', 'D1_STORE_DIR', 'D1_STORE_PLAYER', 'D1_STORE_CONTROL', 'D1_MP', 'D1_REWARDS', 'D1_AH_PUBLIC_INSTANCES_FILE')
    $kept = @{}
    foreach ($k in $primaryOnly) {
        $v = [Environment]::GetEnvironmentVariable($k)
        if ($null -ne $v) { $kept[$k] = $v; Remove-Item -Path "env:$k" }
    }
    try {
        $winServers += Start-Process -FilePath (Join-Path $bin 'd1-responder.exe') -ArgumentList (@('--bind', '127.0.0.1', '--npid', $npid) + $cert) -PassThru -WindowStyle Hidden `
            -RedirectStandardOutput (Join-Path $out 'responder-loopback.log') -RedirectStandardError (Join-Path $out 'responder-loopback.err.log')
    } finally {
        foreach ($k in $kept.Keys) { Set-Item -Path "env:$k" -Value $kept[$k] }
    }
    # The client waits for each reply, and shows "Contacting Destiny Servers" when one is slow. At orbit
    # load the emulator takes every core, and at normal priority a trivial reply waited 0.9-1.4 s
    # (session toast-stock-b, notes/ps4-56578-new-guardian-2026-11-03.md). Above normal keeps the servers
    # ahead of the emulator's threads; they use little CPU themselves.
    foreach ($p in $winServers) { try { $p.PriorityClass = 'AboveNormal' } catch { } }
    # A first start (a new player store being seeded, a new server path being scanned) took longer
    # than 30 s (run fg2b, 6 Nov 2026); a normal start listens within a few seconds. With the F: disk
    # busy (another program's video checks, run agr27, 7 Nov 2026) the responder had not listened
    # after 90 s.
    # With an activity host, the game must not start before it listens: a cold host can finish its codec
    # setup after the client reaches the title screen, and pressing X then gives error Currant. The host
    # gets a longer deadline (a first start can be slow) and a progress line says why the start waits.
    # 600 s is a judgement, not a measurement: on the lab PC the host listened 6-8 s after the other servers
    # (runs 20261206-204407 and sa39), and a tester's first start on a slower disk can take minutes.
    $deadline = (Get-Date).AddSeconds($(if ($ActivityHost) { 600 } else { 240 }))
    $ahMessage = "The activity host did not start listening on ${LabIp}:4110; see $(Join-Path $out 'activity-host.log') and activity-host.err.log"
    $ahWaitNoted = $false
    # Without the NetTCPIP cmdlets (Wine) a listener's owner is unknown: readiness is then matched by address and port only.
    $ownersKnown = Test-D1Cmdlet 'Get-NetTCPConnection'
    if (-not $ownersKnown) { Write-D1Degrade 'server readiness matched by address and port only: the owner of a listener is unknown (Wine)' }
    do {
        Start-Sleep -Milliseconds 300
        $listen = @(Get-D1TcpListen @($winServers.Id))
        $ready = @($listen | Where-Object { $_.LocalAddress -eq $LabIp -and $_.LocalPort -eq 443 }).Count -and
                 @($listen | Where-Object { $_.LocalAddress -eq '127.0.0.1' -and $_.LocalPort -eq 31313 }).Count
        if ($ActivityHost) {
            $ahListening = if ($ownersKnown) { $ahProc -and @($listen | Where-Object { $_.OwningProcess -eq $ahProc.Id -and $_.LocalAddress -eq $LabIp -and $_.LocalPort -eq 4110 }).Count }
                           else { $ahProc -and @($listen | Where-Object { $_.LocalAddress -eq $LabIp -and $_.LocalPort -eq 4110 }).Count }
            if ($ready -and -not $ahListening) {
                if (-not $ahWaitNoted) { 'waiting for the activity host to finish starting...'; $ahWaitNoted = $true }
                $ready = $false
            }
        }
        if ($ActivityHost -and $ahProc.HasExited) { Stop-WinServers; throw $ahMessage }
        if (@($winServers | Where-Object HasExited).Count) { Stop-WinServers; throw 'Windows servers did not become ready' }
        if ((Get-Date) -gt $deadline) {
            Stop-WinServers
            # Blame the activity host only when the other servers were up and it alone was missing.
            $othersUp = @($listen | Where-Object { $_.LocalAddress -eq $LabIp -and $_.LocalPort -eq 443 }).Count -and
                        @($listen | Where-Object { $_.LocalAddress -eq '127.0.0.1' -and $_.LocalPort -eq 31313 }).Count
            if ($ActivityHost -and -not $ahListening -and $othersUp) { throw $ahMessage }
            throw 'Windows servers did not become ready'
        }
    } until ($ready)
    if ($ownersKnown) {
        $scope = Get-D1ListenerScope @($winServers.Id) $LabIp $listen
    } else {
        Write-D1Degrade 'listener scope not checked: the owner of a listener is unknown (Wine)'
        $scope = [pscustomobject]@{ Lines = @('not checked: the owner of a listener is unknown on this system'); Outside = @() }
    }
    $scope.Lines | Set-Content -LiteralPath (Join-Path $out 'listeners.txt')
    $outside = $scope.Outside
    if ($outside.Count) { Stop-WinServers; throw "Refusing: a server listener is outside loopback/lab: $(@($outside | ForEach-Object { "$($_.LocalAddress):$($_.LocalPort)" }) -join ' ')" }
    'ready' | Set-Content -LiteralPath (Join-Path $out 'servers.ready')
    Write-D1BootProgress 'servers ready (local)'
} else {
$linuxOut = Linux $out
$serverLog = Join-Path $out 'wsl-servers.console.log'
$server = Start-Process -FilePath 'wsl.exe' -PassThru -WindowStyle Hidden `
    -ArgumentList @('-d', $Distro, '-u', 'root', '--', 'bash', (Linux $ServerScript), $linuxOut, (Linux $Manifest), $target) `
    -RedirectStandardOutput $serverLog -RedirectStandardError "$serverLog.err"
$deadline = (Get-Date).AddSeconds(45)
while (-not (Test-Path -LiteralPath (Join-Path $out 'servers.ready'))) {
    if ($server.HasExited -or (Get-Date) -gt $deadline) {
        New-Item -ItemType File -Path (Join-Path $out 'stop') -Force | Out-Null
        throw "Servers did not become ready; see $serverLog"
    }
    Start-Sleep -Milliseconds 250
}
Write-D1BootProgress 'servers ready (wsl)'
}
# Informational only: a bounded connect (5 s at most), never a reason to refuse or fail the start.
Write-D1BootProgress 'reachability probe start'
$reach443 = $false
$probe = $null
try {
    $probe = New-Object Net.Sockets.TcpClient
    $reach443 = [bool]($probe.ConnectAsync($target, 443 + $LowPortOffset).Wait(5000) -and $probe.Connected)
} catch { $reach443 = $false } finally { if ($probe) { try { $probe.Dispose() } catch { } } }
$receipt.windowsReaches443 = [ordered]@{ address = $target; ok = $reach443 }
Write-D1BootProgress 'reachability probe done'
if ($NoEmulator) {
    # Servers only: hold them until `stop` appears in the output folder or the time is up.
    $receipt.serverPids = @($winServers.Id)
    $receipt | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath (Join-Path $out 'receipt.json') -Encoding utf8
    "Servers up (pids $(@($winServers.Id) -join ' ')); create $(Join-Path $out 'stop') to stop them"
    $end = (Get-Date).AddMinutes($Minutes)
    while ((Get-Date) -lt $end -and -not (Test-Path -LiteralPath (Join-Path $out 'stop')) -and
        -not @($winServers | Where-Object HasExited).Count) { Start-Sleep -Seconds 1 }
    $receipt.serversExitedByThemselves = @($winServers | Where-Object HasExited | ForEach-Object { $_.Id })
    Stop-WinServers
    $receipt.endedUtc = [DateTime]::UtcNow.ToString('o')
    $receipt | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath (Join-Path $out 'receipt.json') -Encoding utf8
    "Run evidence: $out"
    return
}

# -- emulator -------------------------------------------------------------------------------------
Write-D1BootProgress 'add-type win start'
Add-Type -Namespace D1 -Name Win -MemberDefinition @'
[DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
[DllImport("user32.dll")] public static extern uint MapVirtualKey(uint code, uint type);
[DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
[DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
[DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
[DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
[DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
[StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
'@
Write-D1BootProgress 'add-type win done'
Add-Type -AssemblyName System.Drawing
Write-D1BootProgress 'add-type drawing done'
function Snap([IntPtr]$h, [string]$file) {
    $r = New-Object D1.Win+RECT
    if (-not [D1.Win]::GetWindowRect($h, [ref]$r)) { return }
    $w = $r.Right - $r.Left; $hh = $r.Bottom - $r.Top
    if ($w -le 0 -or $hh -le 0) { return }
    $bmp = New-Object Drawing.Bitmap $w, $hh
    $g = [Drawing.Graphics]::FromImage($bmp)
    # A locked or disconnected session makes CopyFromScreen throw; a missing frame must never
    # abort the run (and orphan the emulator and servers).
    try { $g.CopyFromScreen($r.Left, $r.Top, 0, 0, $bmp.Size); $bmp.Save($file, [Drawing.Imaging.ImageFormat]::Png) }
    catch { Add-Content -LiteralPath (Join-Path $out 'frames-skipped.log') "$([DateTime]::UtcNow.ToString('o')) $($_.Exception.Message)" }
    finally { $g.Dispose(); $bmp.Dispose() }
}
function Tap([IntPtr]$h, [string]$key) {
    $vk = [uint32][Windows.Forms.Keys]::$key
    $scan = [D1.Win]::MapVirtualKey($vk, 0)
    if (-not $NoForeground) {
        if ([D1.Win]::GetForegroundWindow() -ne $h) {
            # A background process may only take the foreground right after keyboard input; a
            # bare Alt press/release grants that without typing anything.
            [D1.Win]::keybd_event(0x12, 0, 0, [UIntPtr]::Zero); [D1.Win]::keybd_event(0x12, 0, 2, [UIntPtr]::Zero)
            [void][D1.Win]::ShowWindow($h, 9)
            [void][D1.Win]::SetForegroundWindow($h)
            Start-Sleep -Milliseconds 300
        }
        if ([D1.Win]::GetForegroundWindow() -eq $h) {
            [D1.Win]::keybd_event([byte]$vk, [byte]$scan, 0, [UIntPtr]::Zero)
            Start-Sleep -Milliseconds 120
            [D1.Win]::keybd_event([byte]$vk, [byte]$scan, 2, [UIntPtr]::Zero)
            return 'foreground'
        }
    }
    [void][D1.Win]::PostMessage($h, 0x100, [IntPtr]$vk, [IntPtr](1 -bor ($scan -shl 16)))
    Start-Sleep -Milliseconds 120
    [void][D1.Win]::PostMessage($h, 0x101, [IntPtr]$vk, [IntPtr]((1 -bor ($scan -shl 16)) -bor 0xC0000000))
    'posted'
}
# Which boot states the client is in after a chunk of the emulator log. $state holds the booleans
# Title, Wizard, Character and Start from before the chunk. When a chunk has both the Entering and the
# Leaving line of a state, the later one wins. Returns the new state; LeftWizard is true when the
# chunk has the Leaving line of profile_setup.
function Get-D1BootState([string]$text, [hashtable]$state) {
    $new = @{ Title = [bool]$state.Title; Wizard = [bool]$state.Wizard; Character = [bool]$state.Character; Start = [bool]$state.Start; LeftWizard = $false }
    foreach ($s in @(@('Title', 'bootflow:intro_screen_display'), @('Wizard', 'bootflow:profile_setup'), @('Character', 'character:signin'), @('Start', 'bootflow:start'))) {
        $q = [regex]::Escape($s[1])
        $last = $null
        foreach ($m in [regex]::Matches($text, "(Entering|Leaving) state '$q'")) { $last = $m.Groups[1].Value }
        if ($last) { $new[$s[0]] = ($last -eq 'Entering') }
        if ($s[0] -eq 'Wizard' -and $text -match "Leaving state '$q'") { $new.LeftWizard = $true }
    }
    $new
}
Add-Type -AssemblyName System.Windows.Forms
Write-D1BootProgress 'add-type forms done'
$userDir = Join-Path (Split-Path $exe) 'user'
# The D1 shadPS4 build (shadps4-0.19.0-local-ip.patch) reports this as the guest's own address;
# a stock build ignores it and falls back to its blocked 1.1.1.1 probe.
if ($LabIp) { $env:D1_GUEST_IP = $LabIp } else { Remove-Item env:D1_GUEST_IP -ErrorAction SilentlyContinue }
$receipt.guestIpOverride = $env:D1_GUEST_IP
# The contained network (hosted servers, an emulator that carries it): the host side address and the names that resolve to the guest
# address. The emulator fails closed on a bad value, and is stopped below when it does not say it has the network.
if ($Contained) { $env:D1_NET_CONTAINED = $ContainedHost; $env:D1_NET_HOSTS = $HostsEnv }
else { Remove-Item -Path env:D1_NET_CONTAINED, env:D1_NET_HOSTS -ErrorAction SilentlyContinue }   # an emulator that is not confirmed contained never inherits them
Set-D1NetLowPortEnv $(if ($Contained) { $LowPortOffset } else { 0 })
Set-D1NetHostPortsEnv $(if ($Contained) { $HostPorts } else { '' })
# The D1 emulator ignores keyboard and mouse while its window is unfocused (D1_FOCUS_INPUT_GATE, on by default), so typing
# in another window can't skip a cutscene. Lab runs drive the game with key messages posted to the window (d1-pad.ps1 -Post),
# often with the desktop locked, so lab mode turns the gate off unless the caller set it. Tester mode keeps the default.
if (-not $Tester -and -not $env:D1_FOCUS_INPUT_GATE) { $env:D1_FOCUS_INPUT_GATE = '0' }
# Tester mode only: a fresh shadPS4 has the network and the local shadNet off, so it could not reach these servers.
# Only the settings in shadps4-config.d1.json are set; every other key stays. Lab mode never touches config.json.
# (The launcher saves config.json before this and restores it after the session, so these keys are set again each start.)
if ($Tester -and -not $NoEmulator) { Write-D1BootProgress 'emulator config start' }   # before the block: tests read its first line
if ($Tester -and -not $NoEmulator) {
    $receipt.emulatorConfig = Update-D1EmulatorConfig (Join-Path $userDir 'config.json')
    Write-D1BootProgress 'emulator config done'
    # users.json: user 1000 signs in to the local shadNet (a fresh emulator has it off). Lab mode never touches it.
    Write-D1BootProgress 'emulator users start'
    $receipt.emulatorUsers = Update-D1EmulatorUsers (Join-Path $userDir 'users.json') -Npid $npid
    Write-D1BootProgress 'emulator users done'
    # A fresh emulator otherwise stops at a modal "Save Migration" question before the game starts (D1Paths.ps1).
    Write-D1BootProgress 'emulator home start'
    $receipt.emulatorHome = Initialize-D1EmulatorHome $userDir
    Write-D1BootProgress 'emulator home done'
}
$shadLog = Join-Path $userDir 'log\shad_log.txt'
# The contained network is confirmed from this start's log only: an old log (the lab scripts remove it too) must not confirm it.
if ($Contained) { Remove-Item -LiteralPath $shadLog -Force -ErrorAction SilentlyContinue }
$started = Get-Date
$emu = $null
$emuStartError = $null
# Downloaded releases can carry Mark-of-the-Web (Zone.Identifier); clear it and start directly via
# CreateProcess (UseShellExecute = $false) so SmartScreen cannot block inside ShellExecuteExW under a hidden host.
Unblock-File -LiteralPath $exe -ErrorAction SilentlyContinue
Write-D1BootProgress 'emulator start'
try {
    $emuPsi = [Diagnostics.ProcessStartInfo]::new($exe)
    $emuPsi.WorkingDirectory = Split-Path $exe
    $emuPsi.UseShellExecute = $false
    if ($ClientPatch) {
        $emuPsi.ArgumentList.Add('-p')
        $emuPsi.ArgumentList.Add((Get-Item -LiteralPath $ClientPatch).FullName)
    } else {
        $emuPsi.ArgumentList.Add('-i')
    }
    $emuPsi.ArgumentList.Add('-g')
    $emuPsi.ArgumentList.Add($launch)
    $emu = [Diagnostics.Process]::Start($emuPsi)
} catch { $emuStartError = $_.Exception.Message }
# Keeping the handle makes ExitCode readable once the emulator has ended; a failure here is not a failed start.
if ($emu) { try { $null = $emu.Handle } catch { } }
if (-not $emu) {
    Write-D1BootProgress 'emulator start failed'
    # Windows would not start the program at all: the servers started above must not outlive this failed start.
    $receipt.emulatorExitedByItself = $false
    $receipt.refused = @('the emulator did not start')
    $receipt.endedUtc = [DateTime]::UtcNow.ToString('o')
    if ($LabIp) { Stop-WinServers } else { New-Item -ItemType File -Path (Join-Path $out 'stop') -Force | Out-Null; $server.WaitForExit(30000) | Out-Null }
    $receipt | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath (Join-Path $out 'receipt.json') -Encoding utf8
    throw "The game's emulator did not start ($emuStartError)."
}
Write-D1BootProgress 'emulator started'
$script:EmuStartedUtc = [DateTime]::UtcNow
$script:EmuExitLog = Join-Path $out 'emulator-exit.log'
[IO.File]::WriteAllText($script:EmuExitLog, "started $($script:EmuStartedUtc.ToString('o')) pid=$($emu.Id)`n")
$receipt.emulatorPid = $emu.Id
# Hosted: the session script is told 'ready' only when the emulator runs on a network that is checked: after its confirmation line
# in the contained network (below), at once when the lab network's gates were passed above.
if ($Hosted -and -not $Contained) { Write-D1Status 'ready' }
if ($Contained) {
    # The emulator must run with the firewall block OR this line, never neither: the block was not checked, so the line is the gate.
    # Within $ContainedLineSeconds seconds its log must say it has the contained network; otherwise it is stopped by its pid, the
    # servers are stopped and the start fails.
    $wantLine = '^.*D1 contained network: 10\.77\.0\.2 -> 127\.77\.0\.2(?!\d).*$'
    $confirmed = $null
    $lineDeadline = $started.AddSeconds($ContainedLineSeconds)
    while (-not $confirmed -and (Get-Date) -lt $lineDeadline -and -not $emu.HasExited) {
        Update-D1EmulatorWindow
        if (Test-Path -LiteralPath $shadLog -PathType Leaf) {
            try {
                $fs = [IO.File]::Open($shadLog, 'Open', 'Read', 'ReadWrite, Delete')
                try { $logText = (New-Object IO.StreamReader($fs)).ReadToEnd() } finally { $fs.Dispose() }
                $m = [regex]::Match($logText, $wantLine, 'Multiline')
                if ($m.Success) { $confirmed = $m.Value.Trim() }
            } catch { }
        }
        if (-not $confirmed) { Start-Sleep -Milliseconds 250 }
    }
    if (-not $confirmed) {
        $why = if ($emu.HasExited) { "the emulator exited (code $($emu.ExitCode)) before it said so" } else { "none in $ContainedLineSeconds s" }
        $endedByItself = $emu.HasExited
        if (-not $emu.HasExited) { $script:EmuStoppedByUs = $true; Stop-Process -Id $emu.Id -Force -ErrorAction SilentlyContinue; $emu.WaitForExit(15000) | Out-Null }
        Write-D1EmulatorExit
        $receipt.emulatorExitedByItself = $endedByItself
        $receipt.containedNetworkConfirmed = $false
        $receipt.refused = @('emulator log line: D1 contained network: 10.77.0.2 -> 127.77.0.2')
        $receipt.emulatorWindowSeen = $script:EmuWindowSeen
        if ($script:EmuExitInfo) { $receipt.emulatorExit = $script:EmuExitInfo; $receipt.emulatorExitCode = $script:EmuExitInfo.code }
        $receipt.endedUtc = [DateTime]::UtcNow.ToString('o')
        Stop-WinServers
        $receipt | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath (Join-Path $out 'receipt.json') -Encoding utf8
        # It ended on its own before it opened a window: say that, with the code, instead of the missing line.
        if ($endedByItself -and -not $script:EmuWindowSeen -and $script:EmuExitInfo) { throw (Get-D1EmulatorEndedText $script:EmuExitInfo.seconds $script:EmuExitInfo.code) }
        throw "Refusing: the emulator did not confirm the contained network ($why); it was stopped by its process id $($emu.Id)."
    }
    $receipt.containedNetworkConfirmed = $true
    Write-D1Status 'ready'
    $receipt.containedNetworkLine = $confirmed
}
$taps = 0; $nextSnap = $started.AddSeconds(15); $shot = 0
$logPos = 0L; $inWizard = $false; $wizardTapCount = 0; $nextWizardTap = Get-Date; $nextLogRead = Get-Date
$atTitle = $false; $titleStateTaps = 0; $nextTitleStateTap = Get-Date
$atStart = $false; $startSince = $null; $startTapCount = 0; $nextStartTap = Get-Date
$atCharacter = $false; $characterSince = $null; $characterTapCount = 0; $nextCharacterTap = Get-Date
$end = $started.AddMinutes($Minutes)
# A stuck run can end early and cleanly: create OUT\stop (as with -ServersOnly); the evidence still runs.
$stopFile = Join-Path $out 'stop'
$noWindowSaid = $false; $noWindowLine = $null
foreach ($note in $envNotes) { Add-Content -LiteralPath (Join-Path $out 'input.log') "$([DateTime]::UtcNow.ToString('o')) $note" }
while (-not $emu.HasExited -and (Get-Date) -lt $end -and -not (Test-Path -LiteralPath $stopFile)) {
    Start-Sleep -Milliseconds 500
    $emu.Refresh()
    $h = $emu.MainWindowHandle
    if ($h -eq [IntPtr]::Zero) {
        # Alive but no window yet: leave it running (a cold start can compile shaders for minutes) and say so once.
        if (-not $script:EmuWindowSeen -and -not $noWindowSaid -and -not $emu.HasExited -and (Get-Date) -ge $started.AddSeconds($NoWindowSeconds)) {
            $noWindowSaid = $true
            $noWindowLine = "no window after $NoWindowSeconds s, still running"
            Write-Host $noWindowLine
            try { Add-Content -LiteralPath (Join-Path $out 'launcher.log') $noWindowLine } catch { }
        }
        continue
    }
    $script:EmuWindowSeen = $true
    if ((Get-Date) -ge $nextSnap) {
        $shot++; Snap $h (Join-Path $out ('frame-{0:D3}.png' -f $shot)); $nextSnap = (Get-Date).AddSeconds(15)
    }
    if (-not $OperatorInput -and $taps -lt $TitleTaps -and
        (Get-Date) -ge $started.AddSeconds($TitleDelaySeconds + $taps * $TapIntervalSeconds)) {
        $how = Tap $h $TitleKey; $taps++
        Add-Content -LiteralPath (Join-Path $out 'input.log') "$([DateTime]::UtcNow.ToString('o')) tap $TitleKey ($how)"
    }
    if (-not $OperatorInput -and (Get-Date) -ge $nextLogRead -and (Test-Path -LiteralPath $shadLog)) {
        $nextLogRead = (Get-Date).AddSeconds(1)
        try {
            $fs = [IO.File]::Open($shadLog, 'Open', 'Read', 'ReadWrite, Delete')
            try {
                if ($fs.Length -lt $logPos) {
                    # A new log: the states come from it, not from the old one.
                    $logPos = 0L; $atTitle = $false; $inWizard = $false; $atCharacter = $false; $atStart = $false
                }
                [void]$fs.Seek($logPos, 'Begin')
                $text = (New-Object IO.StreamReader($fs)).ReadToEnd()
                $logPos = $fs.Length
            } finally { $fs.Dispose() }
            # The timed taps can all land before the title: a boot that compiles shaders reached it
            # 4 minutes in (run base1, 6 Nov 2026). Tap again while the log says the title is up.
            $bootState = Get-D1BootState $text @{ Title = $atTitle; Wizard = $inWizard; Character = $atCharacter; Start = $atStart }
            $atTitle = $bootState.Title; $inWizard = $bootState.Wizard
            if ($bootState.Character -and -not $atCharacter) { $characterSince = Get-Date }
            $atCharacter = $bootState.Character
            if ($bootState.Start -and -not $atStart) { $startSince = Get-Date }
            $atStart = $bootState.Start
            if ($bootState.LeftWizard) {
                Add-Content -LiteralPath (Join-Path $out 'input.log') "$([DateTime]::UtcNow.ToString('o')) left profile_setup after $wizardTapCount wizard tap(s)"
            }
        } catch { }
    }
    if (-not $OperatorInput -and $atTitle -and $titleStateTaps -lt $TitleTaps -and (Get-Date) -ge $nextTitleStateTap) {
        $how = Tap $h $TitleKey; $titleStateTaps++; $nextTitleStateTap = (Get-Date).AddSeconds($TapIntervalSeconds)
        Add-Content -LiteralPath (Join-Path $out 'input.log') "$([DateTime]::UtcNow.ToString('o')) title tap $TitleKey ($titleStateTaps, $how; the log shows the title)"
    }
    if (-not $OperatorInput -and $atStart -and $startTapCount -lt $StartTaps -and
        (Get-Date) -ge $startSince.AddSeconds($StartGraceSeconds) -and (Get-Date) -ge $nextStartTap) {
        $how = Tap $h $TitleKey; $startTapCount++; $nextStartTap = (Get-Date).AddSeconds($TapIntervalSeconds)
        Add-Content -LiteralPath (Join-Path $out 'input.log') "$([DateTime]::UtcNow.ToString('o')) start tap $TitleKey ($startTapCount, $how; the log shows bootflow:start)"
    }
    if (-not $OperatorInput -and $atCharacter -and $characterTapCount -lt $CharacterTaps -and
        (Get-Date) -ge $characterSince.AddSeconds($CharacterGraceSeconds) -and (Get-Date) -ge $nextCharacterTap) {
        $how = Tap $h $TitleKey; $characterTapCount++; $nextCharacterTap = (Get-Date).AddSeconds($TapIntervalSeconds)
        Add-Content -LiteralPath (Join-Path $out 'input.log') "$([DateTime]::UtcNow.ToString('o')) character tap $TitleKey ($characterTapCount, $how; the log shows character:signin)"
    }
    if ($inWizard -and $wizardTapCount -lt $WizardTaps -and (Get-Date) -ge $nextWizardTap) {
        $how = Tap $h $TitleKey; $wizardTapCount++; $nextWizardTap = (Get-Date).AddSeconds($WizardIntervalSeconds)
        Add-Content -LiteralPath (Join-Path $out 'input.log') "$([DateTime]::UtcNow.ToString('o')) wizard tap $TitleKey ($wizardTapCount, $how)"
    }
}
$receipt.wizardTaps = $wizardTapCount
$receipt.characterTaps = $characterTapCount
$receipt.startTaps = $startTapCount
$receipt.emulatorExitedByItself = $emu.HasExited
if (-not $emu.HasExited) { $script:EmuStoppedByUs = $true; Stop-Process -Id $emu.Id; $emu.WaitForExit(15000) | Out-Null }
$receipt.emulatorExitCode = if ($emu.HasExited) { try { $emu.ExitCode } catch { $null } } else { $null }
Write-D1EmulatorExit
$receipt.emulatorWindowSeen = $script:EmuWindowSeen
if ($script:EmuExitInfo) { $receipt.emulatorExit = $script:EmuExitInfo }
$receipt.endedUtc = [DateTime]::UtcNow.ToString('o')

# -- evidence -------------------------------------------------------------------------------------
# The responder saves a player's record when the client's connection closes (Bungie's WorldServer
# saved on disconnect); give it a moment after the emulator exits before the servers are stopped.
Start-Sleep -Seconds 3
New-Item -ItemType File -Path (Join-Path $out 'stop') -Force | Out-Null
if ($LabIp) { Stop-WinServers } else { $server.WaitForExit(30000) | Out-Null }
$receipt.serverHost = if ($LabIp) { 'windows' } else { 'wsl' }
$receipt.serversStopped = Test-Path -LiteralPath (Join-Path $out 'servers-stopped.txt')
# shad_log.txt is the emulator's full log; shadps4.log holds only the launcher lines.
Copy-Item -LiteralPath (Join-Path $userDir 'log\shad_log.txt') -Destination (Join-Path $out 'emulator.log') -ErrorAction SilentlyContinue
Copy-Item -LiteralPath (Join-Path $userDir 'log\shadps4.log') -Destination (Join-Path $out 'launcher.log') -ErrorAction SilentlyContinue
# The copy above replaces the file the line was first written to while the emulator ran: put the line back when it is gone.
if ($noWindowLine) {
    try {
        $launcherLog = Join-Path $out 'launcher.log'
        if (-not ((Test-Path -LiteralPath $launcherLog) -and (Select-String -LiteralPath $launcherLog -SimpleMatch $noWindowLine -Quiet))) { Add-Content -LiteralPath $launcherLog $noWindowLine }
    } catch { }
}
$receipt.emulatorFault = @(Select-String -LiteralPath (Join-Path $out 'emulator.log') -Pattern 'Unhandled Exception code' -ErrorAction SilentlyContinue | ForEach-Object { $_.Line })
$guest = Join-Path $out 'guest-files'
foreach ($sub in 'temp', 'data', 'home') {
    $root = Join-Path $userDir $sub
    if (-not (Test-Path -LiteralPath $root)) { continue }
    Get-ChildItem -LiteralPath $root -Recurse -File | Where-Object { $_.LastWriteTime -ge $started } | ForEach-Object {
        $dest = Join-Path $guest ($sub + $_.FullName.Substring($root.Length))
        New-Item -ItemType Directory -Path (Split-Path $dest) -Force | Out-Null
        Copy-Item -LiteralPath $_.FullName -Destination $dest
    }
}
$receipt.guestCrashReport = @(Get-ChildItem -LiteralPath $guest -Recurse -Filter 'crash_info.txt' -ErrorAction SilentlyContinue).FullName
$receipt.nativeBootAccepted = $false
$receipt | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath (Join-Path $out 'receipt.json') -Encoding utf8
"Run evidence: $out"
# The emulator ended on its own before it ever had a window (nothing here stopped it): that start failed. The servers are stopped and the
# receipt and both emulator files are written; the trap above writes boot-refused.txt and the status, as for every refusal.
if ($receipt.emulatorExitedByItself -and -not $script:EmuWindowSeen -and $script:EmuExitInfo) {
    throw (Get-D1EmulatorEndedText $script:EmuExitInfo.seconds $script:EmuExitInfo.code)
}

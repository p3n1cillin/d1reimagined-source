# Destiny 1 (PS4) lab network for shadPS4 on Windows: an isolated, non-loopback guest address.
#   apply  : install the "Microsoft KM-TEST Loopback Adapter" if it is missing (D1Loopback.ps1; the hardware wizard
#            is only the fallback), then configure it as "D1 Lab" with 10.77.0.2/24 (no
#            gateway, no DNS registration), point the D1 hosts redirects at 10.77.0.2, and narrow the
#            shadPS4 outbound block to every address EXCEPT 10.77.0.0/24.
#            When this release's own server folder exists (<repo root>\bin\servers, found from this script's
#            location, never from D1_SERVER_BIN) it also allows the servers (d1-responder,
#            d1-activity-host, shadnet-server and the hosted-servers relay d1-relay) inbound on the lab address, by exact program path, in the
#            firewall group "Project Tiger servers", and removes the block rules Windows creates when its
#            prompt for those exact programs is cancelled (Block beats Allow). Every removed rule is logged.
#   remove : restore 127.0.0.1 redirects and the full outbound block; remove the lab address and the
#            firewall group "Project Tiger servers" (and the older "D1 Reimagined servers" one).
# The game rejects a loopback-only transport (error marionberry / transport_method_invalid), which
# is why it needs a real-looking interface. The adapter is virtual: nothing on it leaves this PC.
# Run elevated via d1-lab-net.cmd (apply) or d1-lab-net-remove.cmd (remove).
# Dot-sourced (. d1-lab-net.ps1) it only defines the server firewall functions below (the tester setup check
# and the tests use them); nothing runs and no administrator is needed.
param([ValidateSet('apply','remove')][string]$Mode = 'apply')
$ErrorActionPreference = 'Stop'
# A helper that cannot load is reported by the run below (step, reason, log) instead of closing the window; dot-sourced it throws as before.
$script:startupError = $null
try {
. "$PSScriptRoot\D1Paths.ps1"
. "$PSScriptRoot\D1Loopback.ps1"   # Install-D1LoopbackAdapter: adds the KM-TEST adapter when it is missing
} catch { $script:startupError = $_ }
if ($script:startupError -and $MyInvocation.InvocationName -eq '.') { throw $script:startupError }

# -- the release's servers: inbound allow rules on the lab address (pure logic first) ---------------------
$D1ServerGroup = 'Project Tiger servers'
# The group name before the rename: rules still in it are replaced on setup and removed on remove.
$D1LegacyServerGroups = @('D1 Reimagined servers')
$D1ServerExes = @('d1-responder.exe', 'd1-activity-host.exe', 'shadnet-server.exe')
# Programs that get rules only when they are in the server folder: the lab's own folder and releases before the hosted-servers
# mode have no d1-relay.exe, and the setup must still work for them.
$D1OptionalServerExes = @('d1-relay.exe')
# Listeners (read from the servers' code and Start-D1ContainedBoot.ps1):
#   d1-responder      TCP 80,8080,31315,8788 / 443,32556 / 3075 (BAP), UDP 3075 (BAP observer), bound to --bind <lab address>
#   d1-activity-host  TCP 4110 on <lab address>
#   shadnet-server    TCP 31313 on 127.0.0.1 (UDP port+1 only with --matching2, which the session does not pass)
#   d1-relay          hosted servers (D1_SERVERS=hosted): the same ports as the servers above, on the same addresses: TCP 80, 443,
#                     3075, 4110, 8080, 8788, 31313, 31315, 32556 and UDP 3075 (optional: only when the exe is in the folder)
$D1ServerPorts = @{ 'd1-responder' = @(80, 8080, 31315, 8788, 443, 32556, 3075); 'd1-activity-host' = @(4110); 'shadnet-server' = @(31313)
    'd1-relay' = @(80, 8080, 31315, 8788, 443, 32556, 3075, 4110, 31313) }
$D1RelayUdpPorts = @(3075)
# The programs of $BinDir that get rules: the required servers, and d1-relay.exe when it is there.
function Get-D1ServerExesIn([string]$BinDir) {
    $D1ServerExes
    foreach ($e in $D1OptionalServerExes) { if (Test-Path -LiteralPath (Join-Path $BinDir $e) -PathType Leaf) { $e } }
}

# One spec per rule, as the New-NetFirewallRule parameters, for the given exes of $BinDir.
# Scope: the exact program, local address the lab address (and loopback), remote address the lab /24 (and loopback).
function Get-D1ServerFirewallSpecs([string]$BinDir, [string]$LabIp = '10.77.0.2', [string[]]$Exes = $null) {
    if (-not $Exes) { $Exes = @(Get-D1ServerExesIn $BinDir) }
    foreach ($exe in $Exes) {
        $name = [IO.Path]::GetFileNameWithoutExtension($exe)
        $program = Join-Path $BinDir $exe
        foreach ($proto in $(if ($name -in 'd1-responder', 'd1-relay') { @('TCP', 'UDP') } else { @('TCP') })) {
            $spec = [ordered]@{
                DisplayName   = "D1 server - $name$(if ($proto -eq 'UDP') { ' (UDP)' })"
                Group         = $D1ServerGroup
                Program       = $program
                Direction     = 'Inbound'
                Action        = 'Allow'
                Profile       = 'Any'
                LocalAddress  = @($LabIp, '127.0.0.1')
                RemoteAddress = @('10.77.0.0/24', '127.0.0.1')
                Protocol      = $proto
                Description   = 'Destiny 1 preservation: the release''s own server may accept connections from the emulator on the lab address only.'
            }
            # The relay's rule is limited to the game's ports (the servers' rules are per program only).
            if ($name -eq 'd1-relay') { $spec['LocalPort'] = @(if ($proto -eq 'UDP') { $D1RelayUdpPorts } else { $D1ServerPorts['d1-relay'] }) }
            $spec
        }
    }
}
function ConvertTo-D1IPv4Number([string]$Ip) {
    $a = $null
    if (-not [Net.IPAddress]::TryParse($Ip, [ref]$a) -or $a.AddressFamily -ne 'InterNetwork') { return $null }
    $b = $a.GetAddressBytes(); [uint64]$b[0] * 16777216 + [uint64]$b[1] * 65536 + [uint64]$b[2] * 256 + [uint64]$b[3]
}
# Does a firewall address list (Any, 192.0.2.4, 192.0.2.0/24, 192.0.2.0/255.255.255.0 - the form Windows reads
# subnets back in - or 192.0.2.1-192.0.2.9; keywords such as LocalSubnet count as not covering) include $Ip?
function Test-D1AddressCovered([string]$Ip, $Spec) {
    $n = ConvertTo-D1IPv4Number $Ip
    foreach ($s in @($Spec)) {
        $t = "$s".Trim()
        if ($t -in 'Any', '*', '0.0.0.0/0') { return $true }
        if ($null -eq $n) { continue }
        if ($t -match '^([\d.]+)/(\d+\.\d+\.\d+\.\d+)$') {
            $base = ConvertTo-D1IPv4Number $Matches[1]; $mask = ConvertTo-D1IPv4Number $Matches[2]
            if ($null -ne $base -and $null -ne $mask -and ([uint64]$n -band [uint64]$mask) -eq ([uint64]$base -band [uint64]$mask)) { return $true }
        } elseif ($t -match '^([\d.]+)/(\d+)$') {
            $base = ConvertTo-D1IPv4Number $Matches[1]; $bits = [int]$Matches[2]
            if ($null -eq $base -or $bits -gt 32) { continue }
            $size = [Math]::Pow(2, 32 - $bits); $lo = [Math]::Floor($base / $size) * $size
            if ($n -ge $lo -and $n -lt $lo + $size) { return $true }
        } elseif ($t -match '^([\d.]+)-([\d.]+)$') {
            $lo = ConvertTo-D1IPv4Number $Matches[1]; $hi = ConvertTo-D1IPv4Number $Matches[2]
            if ($null -ne $lo -and $null -ne $hi -and $n -ge $lo -and $n -le $hi) { return $true }
        } elseif ((ConvertTo-D1IPv4Number $t) -eq $n) { return $true }
    }
    $false
}
# Does a firewall port list (Any, 80, 100-200) include $Port?
function Test-D1PortCovered([int]$Port, $Spec) {
    foreach ($s in @($Spec)) {
        $t = "$s".Trim()
        if ($t -in 'Any', '*') { return $true }
        if ($t -match '^(\d+)$' -and [int]$Matches[1] -eq $Port) { return $true }
        if ($t -match '^(\d+)-(\d+)$' -and $Port -ge [int]$Matches[1] -and $Port -le [int]$Matches[2]) { return $true }
    }
    $false
}
function Test-D1RuleEnabled($Rule) { "$($Rule.Enabled)" -in 'True', 'true' }
# One flat object per firewall rule (read only): the fields the selection functions and the check use.
function ConvertTo-D1FlatRule($Rule, [string]$Program = '') {
    $port = $Rule | Get-NetFirewallPortFilter
    $addr = $Rule | Get-NetFirewallAddressFilter
    [pscustomobject]@{ Name = $Rule.Name; DisplayName = $Rule.DisplayName; Group = "$($Rule.Group)"; Enabled = "$($Rule.Enabled)"
        Direction = "$($Rule.Direction)"; Action = "$($Rule.Action)"; Profile = "$($Rule.Profile)"; Program = $Program
        LocalAddress = @($addr.LocalAddress); RemoteAddress = @($addr.RemoteAddress); LocalPort = @($port.LocalPort); Protocol = "$($port.Protocol)" }
}
# Read only: every rule (any direction, enabled or not) whose program is one of $Programs, flat.
function Get-D1ServerFirewallRules([string[]]$Programs) {
    $want = @($Programs | ForEach-Object { $_.ToLowerInvariant() })
    $filters = @(Get-NetFirewallApplicationFilter -PolicyStore ActiveStore -ErrorAction SilentlyContinue | Where-Object { $_.Program -and $_.Program.ToLowerInvariant() -in $want })
    foreach ($f in $filters) { foreach ($r in @($f | Get-NetFirewallRule -ErrorAction SilentlyContinue)) { ConvertTo-D1FlatRule $r $f.Program } }
}
# The prompt rules Windows made for these programs, which the setup may remove: enabled, inbound, Block, the exact
# program, DisplayName the exe's base name (what Windows names them) and no group. A Block the user made (any other
# name, a group, disabled, a different program) is never selected.
function Select-D1PromptBlocks($Rules, [string[]]$Programs) {
    foreach ($p in $Programs) {
        $base = [IO.Path]::GetFileNameWithoutExtension($p)
        $Rules | Where-Object { $_.Program -and $_.Program -ieq $p -and (Test-D1RuleEnabled $_) -and $_.Direction -eq 'Inbound' -and $_.Action -eq 'Block' -and
            $_.DisplayName -ieq $base -and -not $_.Group }
    }
}
# Our own rules (group "Project Tiger servers" or the older "D1 Reimagined servers") that are not in the set just created: the old ones to remove.
function Select-D1ObsoleteOwnRules($Rules, [string[]]$KeepNames) {
    $Rules | Where-Object { $_.Group -in (@($D1ServerGroup) + $D1LegacyServerGroups) -and $_.Name -notin $KeepNames }
}
# A rule that lets $Program accept the emulator on the lab address: enabled, inbound, Allow, exact program, every
# profile, local address the lab address, remote address the whole lab /24, TCP (or any protocol), all the server's ports.
function Test-D1RuleAllows($Rule, [string]$Program, [string]$LabIp = '10.77.0.2') {
    $ports = $D1ServerPorts[[IO.Path]::GetFileNameWithoutExtension($Program).ToLowerInvariant()]
    $profileAll = "$($Rule.Profile)" -eq 'Any' -or (@('Domain', 'Private', 'Public') | Where-Object { "$($Rule.Profile)" -notmatch $_ }).Count -eq 0
    (Test-D1RuleEnabled $Rule) -and $Rule.Direction -eq 'Inbound' -and $Rule.Action -eq 'Allow' -and $Rule.Program -and $Rule.Program -ieq $Program -and
        $profileAll -and "$($Rule.Protocol)" -in 'TCP', 'Any', '*', '6' -and
        (Test-D1AddressCovered $LabIp $Rule.LocalAddress) -and
        (Test-D1AddressCovered '10.77.0.0' $Rule.RemoteAddress) -and (Test-D1AddressCovered '10.77.0.255' $Rule.RemoteAddress) -and
        -not @($ports | Where-Object { -not (Test-D1PortCovered $_ $Rule.LocalPort) }).Count
}
# Problems with the servers' rules, from the flat rule list (or a fake one in the tests): an enabled inbound Block of any
# kind, or no rule that allows the emulator.
function Get-D1ServerFirewallProblems($Rules, [string[]]$Programs, [string]$LabIp = '10.77.0.2') {
    foreach ($p in $Programs) {
        $mine = @($Rules | Where-Object { $_.Program -and $_.Program -ieq $p -and (Test-D1RuleEnabled $_) -and $_.Direction -eq 'Inbound' })
        $blocks = @($mine | Where-Object { $_.Action -eq 'Block' })
        if ($blocks.Count) { "inbound Block rule for $p ($(($blocks | ForEach-Object { "'$($_.DisplayName)'" }) -join ', '))" }
        if (-not @($mine | Where-Object { Test-D1RuleAllows $_ $p $LabIp }).Count) { "no enabled inbound Allow rule for $p on $LabIp (all profiles, remote 10.77.0.0/24, its ports)" }
    }
}

# -- this release's own server folder (never an environment variable's) ------------------------------------
function Initialize-D1Native {
    if ('D1.Native' -as [type]) { return }
    Add-Type -Namespace D1 -Name Native -MemberDefinition @'
[System.Runtime.InteropServices.DllImport("kernel32.dll", CharSet = System.Runtime.InteropServices.CharSet.Unicode)]
public static extern uint GetLongPathNameW(string path, System.Text.StringBuilder buf, uint size);
[System.Runtime.InteropServices.DllImport("kernel32.dll", CharSet = System.Runtime.InteropServices.CharSet.Unicode)]
public static extern uint QueryDosDeviceW(string device, System.Text.StringBuilder buf, uint size);
'@
}
function Get-D1LongPath([string]$Path) {
    $full = [IO.Path]::GetFullPath($Path)
    try { Initialize-D1Native; $sb = New-Object Text.StringBuilder 32768; if ([D1.Native]::GetLongPathNameW($full, $sb, 32768) -gt 0) { return $sb.ToString() } } catch { }
    $full
}
# Why $Path must not get firewall rules, or $null: not an absolute local path, UNC, a network drive or a subst drive.
function Get-D1ServerBinRefusal([string]$Path) {
    if (-not $Path -or -not [IO.Path]::IsPathRooted($Path) -or $Path -notmatch '^[A-Za-z]:[\\/]') { return "not an absolute local path with a drive letter: $Path" }
    $drive = $Path.Substring(0, 2)
    try { $type = ([IO.DriveInfo]::new($drive)).DriveType } catch { return "cannot read the drive type of ${drive}" }
    if ("$type" -ne 'Fixed') { return "$drive is a $type drive, not a fixed local disk" }
    try { Initialize-D1Native; $sb = New-Object Text.StringBuilder 1024; if ([D1.Native]::QueryDosDeviceW($drive, $sb, 1024) -gt 0 -and $sb.ToString().StartsWith('\??\')) { return "$drive is a subst drive" } }
    catch { return "cannot tell whether $drive is a subst drive" }
    $null
}
# The server folder the elevated setup may act on: <repo root>\bin\servers from the script's own folder
# ($ScriptRoot = <repo root>\tools\ps4_setup). $Requested (D1_SERVER_BIN, paths.json) only decides whether to warn that
# it is ignored. Returns { Path, Refused, Messages }: Path is $null when there is nothing to act on.
function Resolve-D1OwnServerBin([string]$ScriptRoot, [string]$Requested = '') {
    $msg = [Collections.Generic.List[string]]::new()
    $fail = { param($m) $msg.Add($m); [pscustomobject]@{ Path = $null; Refused = $true; Messages = $msg.ToArray() } }
    $root = Split-Path (Split-Path $ScriptRoot)
    if (-not $root) { return & $fail "refused: cannot find the release folder above $ScriptRoot" }
    $cand = Join-Path (Join-Path $root 'bin') 'servers'
    $why = Get-D1ServerBinRefusal $cand
    if ($why) { return & $fail "refused: this release's server folder ($cand): $why" }
    if (-not (Test-Path -LiteralPath $cand -PathType Container)) {
        $msg.Add("no bin\servers beside this repository ($cand): no server rules (lab mode copies the servers per run)")
        return [pscustomobject]@{ Path = $null; Refused = $false; Messages = $msg.ToArray() }
    }
    $long = Get-D1LongPath $cand
    $missing = @($D1ServerExes | Where-Object { -not (Test-Path -LiteralPath (Join-Path $long $_) -PathType Leaf) })
    if ($missing.Count) { return & $fail "refused: $long does not hold $($missing -join ', ')" }
    if ($Requested) {
        $req = try { Get-D1LongPath $Requested } catch { $Requested }
        if ($req.TrimEnd('\') -ine $long.TrimEnd('\')) { $msg.Add("ignoring the server folder $Requested (D1_SERVER_BIN or paths.json): this setup only acts on this release's own $long") }
    }
    [pscustomobject]@{ Path = $long; Refused = $false; Messages = $msg.ToArray() }
}
if ($MyInvocation.InvocationName -eq '.') { return }
function Write-Hosts([string]$target) {
    $lines = @(Get-Content -LiteralPath $hosts)
    $keep = New-Object System.Collections.Generic.List[string]; $skip = $false
    foreach ($l in $lines) { if ($l -eq $begin) { $skip = $true; continue }; if ($l -eq $end) { $skip = $false; continue }; if (-not $skip) { $keep.Add($l) } }
    Copy-Item -LiteralPath $hosts -Destination "$hosts.d1-backup-$(Get-Date -Format yyyyMMdd-HHmmss)"
    $keep.Add($begin); $names | ForEach-Object { $keep.Add(('{0,-11} {1}' -f $target, $_)) }; $keep.Add($end)
    $tmp = Join-Path $env:TEMP "hosts.d1.$PID.tmp"
    [IO.File]::WriteAllLines($tmp, [string[]]$keep, [Text.Encoding]::ASCII)
    for ($i = 1; $i -le 10; $i++) { try { Copy-Item -LiteralPath $tmp -Destination $hosts -Force -ErrorAction Stop; Remove-Item -LiteralPath $tmp; return } catch { Start-Sleep -Milliseconds 500 } }
    throw "Could not write $hosts; previous content is in $tmp"
}
function Set-Block([string[]]$remote) {
    # Create the new rule first, then remove the older ones (by name, so the new one stays): a failure in between never
    # leaves the emulator without a block rule. The old rules still block until they are removed.
    $old = @(Get-NetFirewallRule -DisplayName $rule -ErrorAction SilentlyContinue)
    $new = New-NetFirewallRule -DisplayName $rule -Direction Outbound -Program $exe -Action Block -Profile Any `
        -RemoteAddress $remote -Description 'Destiny 1 preservation: the emulator may only talk to local servers.'
    if (-not $new -or -not $new.Name) { throw "the block rule '$rule' was not created" }
    # Try every old rule (a group-policy rule cannot be removed here); report the ones left once, at the end.
    $failed = @()
    foreach ($o in $old) {
        if ($o.Name -ne $new.Name) { try { Remove-NetFirewallRule -Name $o.Name } catch { $failed += "'$($o.Name)' ($($_.Exception.Message))" } }
    }
    if ($failed.Count) { throw "the new block rule is in place, but these older '$rule' rules could not be removed: $($failed -join '; ')" }
}
# Where the log of removed rules goes: the staging folder when it resolves, else the temp folder.
function Get-RemovedRulesLog {
    $dir = try { Get-D1Path Staging } catch { $null }
    if (-not $dir -or -not (Test-Path -LiteralPath $dir -PathType Container)) { $dir = $env:TEMP }
    Join-Path $dir 'd1-lab-net-removed-rules.log'
}
# The elevated setup never writes through a link: a log file, or the folder it is in, that is a reparse point (junction, symbolic link) is refused.
function Test-D1LogPathSafe([string]$Path) {
    foreach ($p in @($Path, (Split-Path $Path))) {
        $i = if ($p) { Get-Item -LiteralPath $p -Force -ErrorAction SilentlyContinue }
        if ($i -and ($i.Attributes -band [IO.FileAttributes]::ReparsePoint)) { return $false }
    }
    $true
}
# Every exit: try the "Enter to close" prompt (it throws without a usable console), then leave with the intended code.
function Exit-D1LabNet([int]$Code) {
    try { $null = Read-Host 'Enter to close' } catch { }
    exit $Code
}
# The run's own log (overwritten per run), in the same folder. Everything the script prints, and the failing step, goes in.
function Get-D1LabNetLog { Join-Path (Split-Path (Get-RemovedRulesLog)) 'd1-lab-net.log' }
function Add-D1LabNetLog([string]$Text) {
    if (-not $script:labNetLog) { return }
    try { Add-Content -LiteralPath $script:labNetLog -Value "$(Get-Date -Format s) $Text" -Encoding UTF8 } catch { }
}
function Write-Host {
    param([Parameter(Position = 0)][object]$Object = '', [ConsoleColor]$ForegroundColor, [switch]$NoNewline)
    Add-D1LabNetLog "$Object"
    $p = @{ Object = $Object }
    if ($NoNewline) { $p.NoNewline = $true }
    if ($PSBoundParameters.ContainsKey('ForegroundColor')) { $p.ForegroundColor = $ForegroundColor }
    Microsoft.PowerShell.Utility\Write-Host @p
}
function Set-D1LabNetStep([string]$Name) { $script:labNetStep = $Name; Add-D1LabNetLog "STEP: $Name" }
# Defined only when the caller has not (the tests run this script under stand-ins for it and for the network cmdlets).
if (-not (Test-Path -LiteralPath Function:\Test-D1Administrator)) {
function Test-D1Administrator { ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator) }
}

$script:labNetLog = $null
$script:labNetStep = 'start'
try {
$logRefused = $null
try {
    $candidate = Get-D1LabNetLog
    if (Test-D1LogPathSafe $candidate) { Set-Content -LiteralPath $candidate -Value "$(Get-Date -Format s) d1-lab-net -Mode $Mode" -Encoding UTF8; $script:labNetLog = $candidate } else { $logRefused = $candidate }
} catch { $script:labNetLog = $null }
if ($logRefused) { Write-Host "No log is written: $logRefused or its folder is a link (junction or symbolic link)." -ForegroundColor Yellow }
Set-D1LabNetStep 'load the helper scripts'
if ($script:startupError) { throw $script:startupError }
Set-D1LabNetStep 'check administrator'
if (-not (Test-D1Administrator)) {
    Write-Host 'Right-click the .cmd and choose Run as administrator.' -ForegroundColor Red
    if ($script:labNetLog) { Write-Host "The same text is saved in $script:labNetLog" }
    Exit-D1LabNet 1
}
Set-D1LabNetStep 'read the settings'
$labIp   = '10.77.0.2'
$alias   = 'D1 Lab'
$exe     = Get-D1Path ShadPS4 'shadPS4.exe'
$rule    = 'D1 shadPS4 - block outbound'
$hosts   = "$env:SystemRoot\System32\drivers\etc\hosts"
$begin   = "# >>> D1 local redirects ($(Get-D1Path Tools 'contain-d1.ps1'))"
$end     = '# <<< D1 local redirects'
$names   = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'd1-hosts.txt') | Where-Object { $_ -match '^\s*127\.0\.0\.1\s' } | ForEach-Object { ($_ -split '\s+')[1] }

if ($Mode -eq 'apply') {
    Set-D1LabNetStep 'find the virtual network adapter'
    $nic = Get-NetAdapter -IncludeHidden | Where-Object { ($_.ComponentID -eq '*msloop' -or $_.InterfaceDescription -like 'Microsoft KM-TEST Loopback Adapter*') } | Select-Object -First 1
    if (-not $nic) {
        # Add the virtual adapter ourselves (D1Loopback.ps1); only when that fails, fall back to the hardware wizard.
        Write-Host 'Adding the virtual network adapter (Microsoft KM-TEST Loopback Adapter)...' -ForegroundColor Yellow
        $installError = $null
        $installed = $false
        try {
            $reboot = Install-D1LoopbackAdapter
            $installed = $true
            if ($reboot) { Write-Host 'Windows says a restart is needed to finish the adapter; continuing, restart if the network check still fails.' -ForegroundColor Yellow }
            for ($i = 0; $i -lt 30 -and -not $nic; $i++) {
                $nic = Get-NetAdapter -IncludeHidden -ErrorAction SilentlyContinue | Where-Object { ($_.ComponentID -eq '*msloop' -or $_.InterfaceDescription -like 'Microsoft KM-TEST Loopback Adapter*') } | Select-Object -First 1
                if (-not $nic) { Start-Sleep -Seconds 1 }
            }
            if (-not $nic) { $installError = 'the adapter did not appear within 30 seconds' }
        } catch { $installError = $_.Exception.Message }
        if (-not $nic -and $installed) {
            # Windows installed the device but has not brought it up yet: adding another by hand would make a second one.
            Write-Host 'The adapter was added, but Windows has not finished setting it up. Restart the PC, then run the network setup again (do not add another adapter).' -ForegroundColor Yellow
            Exit-D1LabNet 2
        }
        if (-not $nic) {
            Write-Host "Could not add the adapter automatically: $installError" -ForegroundColor Red
            Write-Host 'Add it by hand in the Add Hardware wizard (opening now; if it does not open, press Win+R, type hdwwiz and press Enter):' -ForegroundColor Yellow
            Write-Host '  1. Click Next.'
            Write-Host '  2. Choose "Install the hardware that I manually select from a list (Advanced)", then Next.'
            Write-Host '  3. Choose "Network adapters", then Next. The list can take a while to fill; wait for it.'
            Write-Host '  4. Manufacturer: Microsoft. Model: Microsoft KM-TEST Loopback Adapter. Click Next, then Next again.'
            Write-Host '  5. Click Finish.'
            Write-Host '  6. Run the network setup again.'
            Start-Process hdwwiz.exe; Exit-D1LabNet 2
        }
        Write-Host 'The virtual network adapter is installed.' -ForegroundColor Green
    }
    Set-D1LabNetStep 'rename the adapter'
    if ($nic.Name -ne $alias) { Rename-NetAdapter -Name $nic.Name -NewName $alias; $nic = Get-NetAdapter -Name $alias }
    Set-D1LabNetStep 'set the lab address 10.77.0.2'
    Get-NetIPAddress -InterfaceAlias $alias -AddressFamily IPv4 -ErrorAction SilentlyContinue | Remove-NetIPAddress -Confirm:$false -ErrorAction SilentlyContinue
    Set-NetIPInterface -InterfaceAlias $alias -AddressFamily IPv4 -Dhcp Disabled -InterfaceMetric 9999
    New-NetIPAddress -InterfaceAlias $alias -IPAddress $labIp -PrefixLength 24 | Out-Null   # no DefaultGateway
    Set-DnsClient -InterfaceAlias $alias -RegisterThisConnectionsAddress $false
    Set-DnsClientServerAddress -InterfaceAlias $alias -ResetServerAddresses
    Disable-NetAdapterBinding -Name $alias -ComponentID ms_tcpip6 -ErrorAction SilentlyContinue
    Set-D1LabNetStep 'write the hosts redirects'
    Write-Hosts $labIp
    Set-D1LabNetStep 'set the emulator outbound block'
    # The emulator's outbound block first, so nothing below can leave it unblocked.
    # Block every remote address except the lab /24 (block rules beat allow rules, so carve it out).
    Set-Block @('0.0.0.0-10.76.255.255', '10.78.0.0-255.255.255.255', '::-ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff')
    # This release's own servers: exact-program inbound allow rules on the lab address. Order keeps a failure safe:
    # create the new rules, then remove our older ones, then Windows' cancelled-prompt Blocks.
    Set-D1LabNetStep 'create the server firewall rules'
    $script:serverProblems = $false
    try {
        $own = Resolve-D1OwnServerBin $PSScriptRoot $(try { Get-D1ServerBin } catch { '' })
        foreach ($m in $own.Messages) { Write-Host $m -ForegroundColor $(if ($own.Refused) { 'Red' } else { 'Yellow' }) }
        if ($own.Path) {
            $programs = @(Get-D1ServerExesIn $own.Path | ForEach-Object { Join-Path $own.Path $_ })
            $keepNames = @()
            foreach ($spec in @(Get-D1ServerFirewallSpecs $own.Path $labIp)) {
                $made = New-NetFirewallRule @spec
                $keepNames += $made.Name
                Write-Host "Allowed inbound: $($spec.DisplayName) ($($spec.Protocol), $($spec.Program), local $($spec.LocalAddress -join ','), remote $($spec.RemoteAddress -join ','))"
            }
            $old = @(@($D1ServerGroup) + $D1LegacyServerGroups | ForEach-Object { Get-NetFirewallRule -Group $_ -ErrorAction SilentlyContinue } | ForEach-Object { ConvertTo-D1FlatRule $_ })
            foreach ($o in @(Select-D1ObsoleteOwnRules $old $keepNames)) {
                Write-Host "Replacing an older '$D1ServerGroup' rule: '$($o.DisplayName)'"
                Remove-NetFirewallRule -Name $o.Name
            }
            $prompt = @(Select-D1PromptBlocks @(Get-D1ServerFirewallRules $programs) $programs)
            if ($prompt.Count) {
                $log = Get-RemovedRulesLog
                $logOk = Test-D1LogPathSafe $log
                if (-not $logOk) { Write-Host "Not writing the removed-rules log: $log or its folder is a link (junction or symbolic link). The rules are printed here." -ForegroundColor Yellow }
                foreach ($r in $prompt) {
                    $line = "$(Get-Date -Format s) removing Block rule '$($r.DisplayName)' program=$($r.Program) profile=$($r.Profile) protocol=$($r.Protocol) local=$($r.LocalAddress -join ',') remote=$($r.RemoteAddress -join ',') localport=$($r.LocalPort -join ',')"
                    if ($logOk) { Add-Content -LiteralPath $log -Value $line }
                    Write-Host $line
                    # Only from the local store: a group-policy rule cannot be removed here and is reported instead.
                    try { Remove-NetFirewallRule -Name $r.Name -PolicyStore PersistentStore -ErrorAction Stop }
                    catch {
                        $script:serverProblems = $true
                        if ($logOk) { Add-Content -LiteralPath $log -Value "$(Get-Date -Format s) FAILED to remove '$($r.DisplayName)': $($_.Exception.Message)" }
                        Write-Host "Could not remove '$($r.DisplayName)' (a policy rule?): $($_.Exception.Message)" -ForegroundColor Red
                    }
                }
                if ($logOk) { Write-Host "The removed rules are logged in $log" }
            }
        }
    } catch {
        $script:serverProblems = $true
        Write-Host "The server firewall rules were not all made: $($_.Exception.Message)" -ForegroundColor Red
        Write-Host 'The emulator block and the lab address are in place. Run this again; the Setup window''s network check says what is missing.' -ForegroundColor Red
    }
    $summary = "Applied: '$alias' = $labIp/24 (no gateway), $($names.Count) redirects -> $labIp, shadPS4 blocked except 10.77.0.0/24."
    if ($script:serverProblems) { Write-Host "$summary The server rules had problems (above): run this again." -ForegroundColor Yellow }
    else { Write-Host $summary -ForegroundColor Green }
} else {
    Set-D1LabNetStep 'remove the lab address'
    Get-NetIPAddress -InterfaceAlias $alias -AddressFamily IPv4 -ErrorAction SilentlyContinue | Remove-NetIPAddress -Confirm:$false -ErrorAction SilentlyContinue
    Set-D1LabNetStep 'write the hosts redirects'
    Write-Hosts '127.0.0.1'
    Set-D1LabNetStep 'set the emulator outbound block'
    Set-Block @('Any')
    Set-D1LabNetStep 'remove the server firewall rules'
    $mine = @(@($D1ServerGroup) + $D1LegacyServerGroups | ForEach-Object { Get-NetFirewallRule -Group $_ -ErrorAction SilentlyContinue })
    if ($mine.Count) { Write-Host "Removing the firewall group '$D1ServerGroup': $(($mine | ForEach-Object DisplayName) -join ', ')"; $mine | Remove-NetFirewallRule }
    Write-Host "Removed the lab address; redirects back to 127.0.0.1; full shadPS4 outbound block restored." -ForegroundColor Green
}
Set-D1LabNetStep 'flush the DNS cache'
ipconfig /flushdns | Out-Null
} catch {
    $why = $_.Exception.Message
    Add-D1LabNetLog "FAILED in step '$script:labNetStep': $why"
    Add-D1LabNetLog "$($_.InvocationInfo.PositionMessage)"
    Add-D1LabNetLog "$($_.ScriptStackTrace)"
    Write-Host "The network setup failed in this step: $script:labNetStep" -ForegroundColor Red
    Write-Host "Reason: $why" -ForegroundColor Red
    if ($script:labNetLog) { Write-Host "The same text is saved in $script:labNetLog" -ForegroundColor Red }
    Write-Host 'The emulator''s outbound block is never removed before its new rule exists. Fix the reason above, then run this again.' -ForegroundColor Yellow
    Exit-D1LabNet 3
}
Exit-D1LabNet $(if ($script:serverProblems) { 4 } else { 0 })

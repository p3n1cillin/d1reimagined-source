# SPDX-License-Identifier: GPL-2.0-or-later
<#
.SYNOPSIS
Checks what a tester needs before the launcher can start the orbit and A Guardian Rises sessions with
the tester's own dump and the prebuilt servers, and says how to fix what is missing.

.DESCRIPTION
Tester mode is D1_GAME (environment variable or "game" in paths.json): the folder of the tester's own
CUSA00219 build 56578 dump, holding eboot.bin, sce_sys\param.sfo and packages\. The other locations
(tools/ps4_setup/D1Paths.ps1): D1_SERVER_BIN (folder of the prebuilt servers), D1_SHADPS4 (the emulator
folder), D1_MANIFEST (the served manifest file). Pins (size, SHA-256) come from the build registry,
ps4/capture-rig/builds.json, or the file D1_BUILDS names.

One check per line; -Json prints each as {"check","ok","detail","fix"}. Exit 0 when all nine pass, else 1.
The checks are: pwsh, game, eboot_pin, param_sfo, packages, manifest, emulator, servers, network.
Nothing on the system is changed, except by -MakeManifest, which writes the manifest file.

  d1-tester-setup.ps1                 # readable lines
  d1-tester-setup.ps1 -Json           # one JSON object per line
  d1-tester-setup.ps1 -MakeManifest   # d1-pkg writes the served manifest from Game\packages, then checks its pin

-MakeManifest runs ServerBin\d1-pkg.exe (`d1-pkg --dir <Game\packages> manifest -o <file>`, the default
policy the registry's manifest pin was made with). A file that does not match the pin is deleted and the
script exits 2; a good one replaces the manifest file.
#>
[CmdletBinding()]
param(
    [switch]$Json,
    [switch]$MakeManifest,
    # The d1-pkg to run for -MakeManifest (default: ServerBin\d1-pkg.exe).
    [string]$PkgExe = ''
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'D1Paths.ps1')
$IsWin = ($PSVersionTable.PSEdition -eq 'Desktop') -or $IsWindows
$Exe = if ($IsWin) { '.exe' } else { '' }
$ServerNames = @('d1-responder', 'd1-activity-host', 'shadnet-server', 'd1-oracle', 'd1-pkg')
$LabIp = '10.77.0.2'

$results = [Collections.Generic.List[object]]::new()
function Add-Check([string]$Id, [bool]$Ok, [string]$Detail, [string]$Fix = '') {
    $results.Add([ordered]@{ check = $Id; ok = $Ok; detail = $Detail; fix = $(if ($Ok) { '' } else { $Fix }) })
}
function Try-Path([string]$Name) { try { Get-D1Path $Name } catch { $null } }
function Get-Sha([string]$Path) { (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant() }

# The registry entry the pins come from.
$entry = $null; $registryNote = ''
try { $reg = Get-D1BuildRegistry; $entry = $reg.Entry; if ($null -eq $entry) { $registryNote = "the build registry has no build '$($reg.Build)'" } }
catch { $registryNote = $_.Exception.Message }
$game = Try-Path 'Game'
$manifestPath = try { Get-D1ManifestPath } catch { $null }
$serverBin = Try-Path 'ServerBin'

# -- -MakeManifest ----------------------------------------------------------------------------------
if ($MakeManifest) {
    $fail = $null
    if (-not $game) { $fail = 'D1_GAME is not set' }
    elseif (-not $entry) { $fail = "no build pins ($registryNote)" }
    elseif (-not $entry.manifest_sha256) { $fail = 'the registry has no manifest pin for this build' }
    elseif (-not (Test-Path -LiteralPath (Join-Path $game 'packages') -PathType Container)) { $fail = "no packages folder in D1_GAME: $(Join-Path $game 'packages')" }
    elseif (-not $manifestPath) { $fail = 'D1_MANIFEST is not set and there is no D1_ROOT to default below' }
    $pkg = if ($PkgExe) { $PkgExe } elseif ($serverBin) { Join-Path $serverBin "d1-pkg$Exe" } else { $null }
    if (-not $fail -and (-not $pkg -or -not (Test-Path -LiteralPath $pkg -PathType Leaf))) { $fail = "d1-pkg not found ($pkg): set D1_SERVER_BIN to the prebuilt servers" }
    if ($fail) { [Console]::Error.WriteLine("d1-tester-setup -MakeManifest: $fail"); exit 1 }
    New-Item -ItemType Directory -Force (Split-Path $manifestPath -Parent) | Out-Null
    $tmp = "$manifestPath.new"
    Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue
    & $pkg --dir (Join-Path $game 'packages') manifest -o $tmp | ForEach-Object { [Console]::Error.WriteLine($_) }
    $code = $LASTEXITCODE
    $made = Test-Path -LiteralPath $tmp -PathType Leaf
    $good = $code -eq 0 -and $made -and (Get-Item -LiteralPath $tmp).Length -eq $entry.manifest_bytes -and (Get-Sha $tmp) -eq $entry.manifest_sha256
    if (-not $good) {
        $why = if ($code -ne 0) { "d1-pkg exited $code" } elseif (-not $made) { 'd1-pkg wrote no file' } else { 'the manifest does not match the pin (a different package set or build)' }
        Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue
        [Console]::Error.WriteLine("d1-tester-setup -MakeManifest: refused: $why; the output was deleted")
        exit 2
    }
    Move-Item -LiteralPath $tmp -Destination $manifestPath -Force
    [Console]::Error.WriteLine("d1-tester-setup -MakeManifest: wrote $manifestPath (pin ok)")
}

# -- pwsh -------------------------------------------------------------------------------------------
$v = $PSVersionTable.PSVersion
Add-Check 'pwsh' (($PSVersionTable.PSEdition -eq 'Core') -and $v -ge [version]'7.3') "PowerShell $v ($($PSVersionTable.PSEdition))" `
    'Install PowerShell 7.3 or newer (winget install Microsoft.PowerShell) and run the launcher from pwsh.'

# -- the dump -----------------------------------------------------------------------------------------
$setGame = 'Set D1_GAME (or "game" in paths.json) to your CUSA00219 build 56578 dump folder: the one holding eboot.bin, sce_sys and packages.'
if (-not $game) { Add-Check 'game' $false 'D1_GAME is not set' $setGame }
elseif (-not (Test-Path -LiteralPath $game -PathType Container)) { Add-Check 'game' $false "not a folder: $game" $setGame }
else { Add-Check 'game' $true $game }
$haveGame = $game -and (Test-Path -LiteralPath $game -PathType Container)

if (-not $entry) { Add-Check 'eboot_pin' $false $(if ($registryNote) { $registryNote } else { 'no build registry entry' }) 'Use the repository as released: ps4/capture-rig/builds.json holds the pins.' }
elseif (-not $haveGame) { Add-Check 'eboot_pin' $false 'no D1_GAME folder to read eboot.bin from' $setGame }
else {
    $eboot = Join-Path $game 'eboot.bin'
    if (-not (Test-Path -LiteralPath $eboot -PathType Leaf)) { Add-Check 'eboot_pin' $false "missing $eboot" 'Dump your own copy of the game from your PS4; eboot.bin must sit directly in the D1_GAME folder.' }
    else {
        $len = (Get-Item -LiteralPath $eboot).Length
        $sha = Get-Sha $eboot
        $ok = $len -eq $entry.launch_bytes -and $sha -eq $entry.launch_sha256
        Add-Check 'eboot_pin' $ok $(if ($ok) { "build $($reg.Build) ($($entry.build_label)): $len bytes, pin ok" } else { "not build $($reg.Build)'s pinned image: $len bytes, sha256 $sha (expected $($entry.launch_bytes) bytes, $($entry.launch_sha256))" }) `
            'Only CUSA00219 build 56578 (package version 01.33) is supported. Update the game on your console to the final version and dump it again.'
    }
}

$sfo = if ($haveGame) { Join-Path $game 'sce_sys/param.sfo' } else { $null }
if ($sfo -and (Test-Path -LiteralPath $sfo -PathType Leaf)) { Add-Check 'param_sfo' $true $sfo }
else { Add-Check 'param_sfo' $false $(if ($sfo) { "missing $sfo" } else { 'no D1_GAME folder' }) 'The dump must include its sce_sys folder (sce_sys\param.sfo) beside eboot.bin.' }

$pkgDir = if ($haveGame) { Join-Path $game 'packages' } else { $null }
$pkgs = @(if ($pkgDir -and (Test-Path -LiteralPath $pkgDir -PathType Container)) { Get-ChildItem -LiteralPath $pkgDir -Filter '*.pkg' -File -ErrorAction SilentlyContinue })
Add-Check 'packages' ($pkgs.Count -gt 0) $(if ($pkgs.Count) { "$($pkgs.Count) package file(s) in $pkgDir" } elseif ($pkgDir) { "no .pkg files in $pkgDir" } else { 'no D1_GAME folder' }) `
    'The dump must include its packages folder (the game''s .pkg content files) beside eboot.bin.'

# -- the served manifest ----------------------------------------------------------------------------
$mfix = 'Run tools\ps4_setup\d1-tester-setup.ps1 -MakeManifest (needs D1_SERVER_BIN and your dump) to generate it from your own packages.'
if (-not $entry -or -not $entry.manifest_sha256) { Add-Check 'manifest' $false 'no manifest pin in the build registry' 'Use the repository as released.' }
elseif (-not $manifestPath) { Add-Check 'manifest' $false 'D1_MANIFEST is not set and there is no D1_ROOT to default below' 'Set D1_MANIFEST to where the manifest file should live, then run -MakeManifest.' }
elseif (-not (Test-Path -LiteralPath $manifestPath -PathType Leaf)) { Add-Check 'manifest' $false "missing $manifestPath" $mfix }
else {
    $len = (Get-Item -LiteralPath $manifestPath).Length
    $sha = Get-Sha $manifestPath
    $ok = $sha -eq $entry.manifest_sha256 -and (-not $entry.manifest_bytes -or $len -eq $entry.manifest_bytes)
    Add-Check 'manifest' $ok $(if ($ok) { "$manifestPath, pin ok ($len bytes)" } else { "$manifestPath is not the pinned manifest ($len bytes, sha256 $sha)" }) $mfix
}

# -- the emulator and the servers ---------------------------------------------------------------------
$emuDir = Try-Path 'ShadPS4'
$emuExe = if ($emuDir) { Join-Path $emuDir 'shadPS4.exe' } else { $null }
Add-Check 'emulator' ([bool]$emuExe -and (Test-Path -LiteralPath $emuExe -PathType Leaf)) $(if ($emuExe) { $emuExe } else { 'D1_SHADPS4 is not set' }) `
    'Unpack the release''s emulator folder and set D1_SHADPS4 (or "shadps4" in paths.json) to the folder holding shadPS4.exe.'

if (-not $serverBin) { Add-Check 'servers' $false 'D1_SERVER_BIN is not set' 'Unpack the release''s server folder and set D1_SERVER_BIN (or "server_bin" in paths.json) to it.' }
else {
    $missingBins = @($ServerNames | Where-Object { -not (Test-Path -LiteralPath (Join-Path $serverBin "$_$Exe") -PathType Leaf) })
    Add-Check 'servers' ($missingBins.Count -eq 0) $(if ($missingBins.Count) { "missing in ${serverBin}: $(($missingBins | ForEach-Object { "$_$Exe" }) -join ', ')" } else { "all $($ServerNames.Count) servers in $serverBin" }) `
        'Use the server folder from the release unchanged: d1-responder, d1-activity-host, shadnet-server, d1-oracle and d1-pkg.'
}

# -- the lab network: the same checks as Start-D1ContainedBoot.ps1's containment, read only -----------------
function Get-NetworkProblems {
    if (-not $IsWin -or -not (Get-Command Get-NetFirewallProfile -ErrorAction SilentlyContinue)) { return @('the lab network is Windows only') }
    $p = [Collections.Generic.List[string]]::new()
    $profiles = Get-NetFirewallProfile
    if (@($profiles | Where-Object { -not $_.Enabled }).Count) { $p.Add('all firewall profiles enabled') }
    $blocks = @()
    if ($emuExe -and (Test-Path -LiteralPath $emuExe -PathType Leaf)) {
        $exeFull = (Get-Item -LiteralPath $emuExe).FullName
        $blocks = @(Get-NetFirewallRule -PolicyStore ActiveStore -Direction Outbound -Action Block -Enabled True -ErrorAction SilentlyContinue |
            Where-Object { $_.Profile -eq 'Any' -and (($_ | Get-NetFirewallApplicationFilter).Program -eq $exeFull) })
    }
    if (-not $blocks.Count) { $p.Add('enabled outbound block for the exact emulator, all profiles') }
    $labAddr = Get-NetIPAddress -IPAddress $LabIp -AddressFamily IPv4 -ErrorAction SilentlyContinue
    $nic = if ($labAddr) { Get-NetAdapter -InterfaceIndex $labAddr.InterfaceIndex -IncludeHidden -ErrorAction SilentlyContinue } else { $null }
    if (-not ($nic -and $nic.InterfaceDescription -like 'Microsoft KM-TEST Loopback Adapter*')) { $p.Add("lab address $LabIp on the virtual KM-TEST adapter") }
    if ($labAddr -and @(Get-NetRoute -InterfaceIndex $labAddr.InterfaceIndex -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue).Count) { $p.Add('lab adapter has no default route') }
    if ($blocks.Count) {
        $ranges = @(foreach ($b in $blocks) { ($b | Get-NetFirewallAddressFilter).RemoteAddress }) | Sort-Object -Unique
        $expected = @('0.0.0.0-10.76.255.255', '10.78.0.0-255.255.255.255', '::-ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff') | Sort-Object
        if ((@($ranges) -join ',') -ne ($expected -join ',')) { $p.Add('emulator block covers everything except 10.77.0.0/24') }
    }
    $hostsFile = Join-Path $PSScriptRoot 'd1-hosts.txt'
    $hostsText = Get-Content -LiteralPath "$env:SystemRoot\System32\drivers\etc\hosts" -ErrorAction SilentlyContinue
    $wanted = @(Get-Content -LiteralPath $hostsFile | Where-Object { $_ -match '^\s*127\.0\.0\.1\s+(\S+)' } | ForEach-Object { ($_ -split '\s+')[1] })
    $missing = @($wanted | Where-Object { $n = $_; -not ($hostsText | Where-Object { $_ -match "^\s*$([regex]::Escape($LabIp))\s+$([regex]::Escape($n))\s*$" }) })
    if ($missing.Count) { $p.Add("hosts redirects applied ($($missing.Count) of $($wanted.Count) missing)") }
    $p
}
$netFix = 'Run tools\ps4_setup\d1-lab-net.cmd as administrator (once): it adds the lab adapter, the emulator''s firewall block and the hosts redirects.'
try {
    $netProblems = @(Get-NetworkProblems)
    Add-Check 'network' ($netProblems.Count -eq 0) $(if ($netProblems.Count) { "failing: $($netProblems -join '; ')" } else { "lab network ready ($LabIp, firewall block, hosts)" }) $netFix
} catch { Add-Check 'network' $false "could not check: $($_.Exception.Message)" $netFix }

# -- report ---------------------------------------------------------------------------------------------
foreach ($r in $results) {
    if ($Json) { $r | ConvertTo-Json -Compress }
    else {
        '{0,-4} {1,-10} {2}' -f $(if ($r.ok) { 'ok' } else { 'FAIL' }), $r.check, $r.detail
        if ($r.fix) { '     fix: ' + $r.fix }
    }
}
exit $(if (@($results | Where-Object { -not $_.ok }).Count) { 1 } else { 0 })

# SPDX-License-Identifier: GPL-2.0-or-later
#requires -Version 7.3
<#
.SYNOPSIS
  Assembles a tester release zip from a clean committed tree and already-built binaries.
.DESCRIPTION
  Layout of D1Reimagined-tester-<Version>.zip (the zip root is the repository snapshot):
    <repo files from `git archive <Commit>`>
    Destiny.exe
    bin/shadPS4/shadPS4.exe (+ the fork build's runtime files, never user/ or config.json)
    bin/servers/{d1-responder,d1-activity-host,shadnet-server,d1-oracle,d1-pkg,d1-relay}.exe
    bin/pwsh/ (the official portable PowerShell 7 zip, pinned below; its LICENSE.txt and ThirdPartyNotices.txt stay)
    RELEASE.txt, SHA256SUMS.txt (hashes of the bundled files)
  Publish the ZIP and the separate SHA256SUMS.txt beside it. This second file contains the ZIP's hash for the
  launcher's updater. Use a separate -Out directory for each release. A test pin uses SHA256SUMS-TESTPIN.txt.
  -PwshZip must be the official PowerShell-<version>-win-x64.zip: its SHA-256 is pinned in this script and any other
  file is refused. The pinned zip is exempt from the name, folder and size rules; everything else is not.
  It builds nothing, never touches the network and never uploads. It refuses a dirty tracked tree, a missing
  binary, and anything game-shaped (packages, eboot, captures, config.json, keys, files over -MaxFileMB).
  -LauncherExe must carry the release version: the exe holds the text "D1L-VERSION=<version>" (stamped by
  tools/launcher/build.ps1 -Version <version>); an exe built without it or with another version is refused.
  -DryRun lists what would go in and writes nothing.
.EXAMPLE
  pwsh tools/release/New-TesterRelease.ps1 -Version 0.1.0 -LauncherExe <Destiny.exe> -EmulatorDir <fork build folder> `
    -ServerDir <folder with the six server exes> -PwshZip <PowerShell-7.x.y-win-x64.zip> -ForkCommit <fork sha> -Out <folder>
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)][ValidatePattern('^\d+\.\d+\.\d+([-+.][0-9A-Za-z.-]+)?$')][string]$Version,
    [string]$Commit = 'HEAD',
    [Parameter(Mandatory)][string]$LauncherExe,
    [Parameter(Mandatory)][string]$EmulatorDir,
    [Parameter(Mandatory)][string]$ServerDir,
    [Parameter(Mandatory)][string]$PwshZip,
    [Parameter(Mandatory)][ValidatePattern('^[0-9a-f]{7,40}$')][string]$ForkCommit,
    [string]$Out = (Join-Path (Get-Location) 'dist'),
    [string]$Repo = (Split-Path -Parent (Split-Path -Parent $PSScriptRoot)),
    [int]$MaxFileMB = 50,
    # Tests only: swap the pin so a small synthetic zip can stand in. Both together, or neither, and only with
    # D1_RELEASE_TESTPIN=1 in the environment; the result is marked as not a release (zip name, RELEASE.txt, warning).
    [string]$TestPinVersion,
    [string]$TestPinSha256,
    [switch]$DryRun
)
$ErrorActionPreference = 'Stop'

# The working copy of the PowerShell zip (made below) is removed on every way out.
$pwshWork = $null
function Remove-PwshWork { if ($script:pwshWork -and (Test-Path -LiteralPath $script:pwshWork)) { Remove-Item -LiteralPath $script:pwshWork -Force -ErrorAction SilentlyContinue } }
trap { Remove-PwshWork; break }

# The one pinned PowerShell: the official portable zip from https://github.com/PowerShell/PowerShell/releases
# (the hash is from that release's hashes.sha256). Bumping it means changing these two values together.
$Pwsh = @{ Version = '7.7.0'; Sha256 = '7c74e03b20a75b59715847439d046a6214b1863ee79b187872980f139bb4a05f' }
if ($TestPinVersion -or $TestPinSha256) {
    if (-not ($TestPinVersion -and $TestPinSha256)) { throw 'New-TesterRelease: -TestPinVersion and -TestPinSha256 go together' }
    if ($env:D1_RELEASE_TESTPIN -ne '1') { throw 'New-TesterRelease: -TestPinVersion/-TestPinSha256 are for the tests only (they need D1_RELEASE_TESTPIN=1); a release uses the pinned PowerShell' }
    $Pwsh = @{ Version = $TestPinVersion; Sha256 = $TestPinSha256.ToLowerInvariant() }
    $IsTestPin = $true
    Write-Host 'WARNING: TEST PIN, NOT A RELEASE: the bundled PowerShell is not checked against the official hash.'
}
$PwshRequired = 'pwsh.exe', 'LICENSE.txt', 'ThirdPartyNotices.txt'
$ServerExes = 'd1-responder.exe', 'd1-activity-host.exe', 'shadnet-server.exe', 'd1-oracle.exe', 'd1-pkg.exe', 'd1-relay.exe'
$Licence = 'Licence: GPL-2.0-or-later. The source for everything in this zip is in this zip (the repository snapshot) and at https://github.com/p3n1cillin/d1reimagined-source ; the emulator is https://github.com/p3n1cillin/d1reimagined-shadps4 (branch d1).'
# Names that must never ship, matched on the file name or a folder name of the relative path.
$ForbiddenName = '(?i)\.(pkg|pcap|pcapng|rif|pfs|key|pem|pfx|p12)$|^eboot(\.[^/]*)?$|^config\.json$|^param\.sfo$|\.(elf|self|sprx|sdat|edat|rap|dmp|cap|har)$'
$ForbiddenDir = '(?i)^(sce_sys|\.git)$'

function Fail([string]$m) { throw "New-TesterRelease: $m" }
function Invoke-Git { $o = & git -C $Repo @args 2>&1; if ($LASTEXITCODE -ne 0) { Fail "git $($args -join ' ') failed: $o" }; $o }

# Returns the offending entries of (relative path, size) pairs.
function Get-Forbidden($entries) {
    $limit = [int64]$MaxFileMB * 1MB
    foreach ($e in $entries) {
        $parts = $e.Path -split '/'
        $why = $null
        if ($parts[-1] -match $ForbiddenName) { $why = 'game-shaped or private file name' }
        elseif ($parts.Count -gt 1 -and ($parts[0..($parts.Count - 2)] | Where-Object { $_ -match $ForbiddenDir })) { $why = 'game-shaped or private folder' }
        elseif ($e.Size -gt $limit) { $why = "larger than $MaxFileMB MB" }
        if ($why) { "$($e.Path) ($why)" }
    }
}

# Checks first, so nothing is written for a refused run.
$Repo = (Resolve-Path -LiteralPath $Repo).Path
$sha = (Invoke-Git rev-parse "$Commit^{commit}" | Select-Object -First 1).Trim()
$dirty = Invoke-Git status --porcelain --untracked-files=no
if ($dirty) { Fail "the tracked tree has uncommitted changes; commit or stash them first:`n$($dirty -join "`n")" }

$binaries = [ordered]@{ 'Destiny.exe' = $LauncherExe; 'bin/shadPS4/shadPS4.exe' = (Join-Path $EmulatorDir 'shadPS4.exe') }
foreach ($n in $ServerExes) { $binaries["bin/servers/$n"] = Join-Path $ServerDir $n }
foreach ($k in $binaries.Keys) { if (-not (Test-Path -LiteralPath $binaries[$k] -PathType Leaf)) { Fail "missing binary for ${k}: $($binaries[$k])" } }

# The launcher must report this release's version (build.ps1 -Version): its exe holds "D1L-VERSION=<version>" as a plain string.
$launcherText = [Text.Encoding]::Latin1.GetString([IO.File]::ReadAllBytes($LauncherExe))
$stamped = @([regex]::Matches($launcherText, 'D1L-VERSION=([!-~]*)') | ForEach-Object { $_.Groups[1].Value } | Select-Object -Unique)
if ($stamped -notcontains $Version) {
    Fail "refusing -LauncherExe: it reports version $(if ($stamped) { $stamped -join ', ' } else { '(none)' }), not $Version. Build it with: pwsh tools/launcher/build.ps1 -Version $Version"
}

# The bundled PowerShell: only the pinned zip is accepted, and it must carry the binary and the licence files.
if (-not (Test-Path -LiteralPath $PwshZip -PathType Leaf)) { Fail "missing PowerShell zip: $PwshZip" }
# The zip is copied once; that copy is hashed, listed and extracted, so what is checked is what ships.
$pwshWork = Join-Path ([IO.Path]::GetTempPath()) "d1-pwsh-$([guid]::NewGuid().ToString('N')).zip"
Copy-Item -LiteralPath $PwshZip -Destination $pwshWork
$pwshHash = (Get-FileHash -LiteralPath $pwshWork -Algorithm SHA256).Hash.ToLowerInvariant()
if ($pwshHash -ne $Pwsh.Sha256) { Fail "refusing -PwshZip: its SHA-256 $pwshHash is not the pinned PowerShell $($Pwsh.Version) ($($Pwsh.Sha256))" }
Add-Type -AssemblyName System.IO.Compression.FileSystem
$pz = [IO.Compression.ZipFile]::OpenRead($pwshWork)
try { $pwshEntries = @($pz.Entries | ForEach-Object { $_.FullName }) } finally { $pz.Dispose() }
foreach ($need in $PwshRequired) { if ($pwshEntries -notcontains $need) { Fail "the PowerShell zip has no $need at its top level" } }

# Emulator runtime files: an allow list. shadPS4.exe and top-level *.dll files go in; anything else beside it
# (backups, notes, user data, config, build leftovers, folders) is refused, never swept in.
$emuRoot = (Resolve-Path -LiteralPath $EmulatorDir).Path
$emuAll = @(Get-ChildItem -LiteralPath $emuRoot -Force)
$emuUnexpected = @($emuAll | Where-Object { $_.PSIsContainer -or ($_.Name -ne 'shadPS4.exe' -and $_.Extension -ne '.dll') } | ForEach-Object { $_.Name })
if ($emuUnexpected) { Fail "unexpected file in the emulator folder: $($emuUnexpected -join ', '); add it to the allow list or remove it" }
$emuExtra = @($emuAll | Where-Object { $_.Name -ne 'shadPS4.exe' } | ForEach-Object {
    [pscustomobject]@{ Path = "bin/shadPS4/$($_.Name)"; Size = $_.Length; Source = $_.FullName } })

# The repository snapshot, listed from the commit itself.
$tree = (Invoke-Git ls-tree -r -l -z $Commit) -join ''
$repoEntries = foreach ($rec in ($tree -split "`0" | Where-Object { $_ })) {
    if ($rec -match '^\d+ (blob|commit) \S+\s+(\S+)\t(.+)$') { [pscustomobject]@{ Path = $Matches[3]; Size = $(if ($Matches[2] -eq '-') { 0 } else { [int64]$Matches[2] }) } }
}
$bad = @(Get-Forbidden (@($repoEntries) + @($emuExtra)))
if ($bad) { Fail "refusing: forbidden content would be published:`n  $($bad -join "`n  ")" }

$zipName = "D1Reimagined-tester-$Version$(if ($IsTestPin) { '-TESTPIN' }).zip"
$zipSumsName = if ($IsTestPin) { 'SHA256SUMS-TESTPIN.txt' } else { 'SHA256SUMS.txt' }
if ($DryRun) {
    Remove-PwshWork
    Write-Host "Dry run: $zipName from $($sha.Substring(0, 12)) (nothing written)"
    Write-Host "  repository snapshot: $(@($repoEntries).Count) files"
    foreach ($k in $binaries.Keys) { Write-Host "  $k  <-  $(Split-Path -Leaf $binaries[$k])" }
    foreach ($x in $emuExtra) { Write-Host "  $($x.Path)" }
    Write-Host "  bin/pwsh/  <-  PowerShell $($Pwsh.Version) ($($pwshEntries.Count) entries, hash verified)"
    Write-Host '  RELEASE.txt'; Write-Host '  SHA256SUMS.txt'
    Write-Host "  beside the ZIP: $zipSumsName"
    return
}

New-Item -ItemType Directory -Force -Path $Out | Out-Null
$Out = (Resolve-Path -LiteralPath $Out).Path
$stage = Join-Path $Out ".stage-$([guid]::NewGuid().ToString('N'))"
$tmpZip = Join-Path $Out ".snapshot-$([guid]::NewGuid().ToString('N')).zip"
$archiveTemp = "$stage.zip"
$zipSumsTemp = "$stage.sha256"
try {
    Invoke-Git archive --format=zip -o $tmpZip $Commit | Out-Null
    Expand-Archive -LiteralPath $tmpZip -DestinationPath $stage
    Remove-Item -LiteralPath $tmpZip -Force

    foreach ($x in $emuExtra) {
        $dest = Join-Path $stage $x.Path
        New-Item -ItemType Directory -Force -Path (Split-Path -Parent $dest) | Out-Null
        Copy-Item -LiteralPath $x.Source -Destination $dest
    }
    # Last look at the staged tree before the executables go in.
    # -Name gives paths relative to the folder. Cutting them from FullName goes wrong when the folder is given by its short
    # Windows name (RUNNER~1): FullName is the long one.
    $staged = Get-ChildItem -LiteralPath $stage -Recurse -File -Name | ForEach-Object {
        [pscustomobject]@{ Path = ($_ -replace '\\', '/'); Size = (Get-Item -LiteralPath (Join-Path $stage $_) -Force).Length } }
    $bad = @(Get-Forbidden $staged)
    if ($bad) { Fail "refusing: forbidden content in the staging tree:`n  $($bad -join "`n  ")" }

    foreach ($k in $binaries.Keys) {
        $dest = Join-Path $stage $k
        New-Item -ItemType Directory -Force -Path (Split-Path -Parent $dest) | Out-Null
        Copy-Item -LiteralPath $binaries[$k] -Destination $dest
    }

    # PowerShell goes in last and unchecked by the name rules above: it is exempt only because it is the pinned zip.
    $pwshDir = Join-Path $stage 'bin/pwsh'
    [IO.Compression.ZipFile]::ExtractToDirectory($pwshWork, $pwshDir)
    foreach ($need in $PwshRequired) { if (-not (Test-Path -LiteralPath (Join-Path $pwshDir $need) -PathType Leaf)) { Fail "bin/pwsh/$need is missing after extraction" } }
    $pwshFiles = @(Get-ChildItem -LiteralPath $pwshDir -Recurse -File -Name | ForEach-Object { 'bin/pwsh/' + ($_ -replace '\\', '/') })

    $exeLines = foreach ($k in $binaries.Keys) { '{0}  {1}' -f (Get-FileHash -LiteralPath (Join-Path $stage $k) -Algorithm SHA256).Hash.ToLowerInvariant(), $k }
    $release = @(
        "D1 Reimagined tester release $Version"
        if ($IsTestPin) { 'TEST PIN, NOT A RELEASE: the bundled PowerShell was not checked against the official hash.' }
        ''
        "Source commit (d1reimagined-source): $sha"
        "Emulator commit (d1reimagined-shadps4, branch d1): $ForkCommit"
        "Build date (UTC): $([DateTime]::UtcNow.ToString('yyyy-MM-ddTHH:mm:ssZ'))"
        ''
        'SHA-256 of every executable:'
        $exeLines
        ''
        "Bundled PowerShell $($Pwsh.Version) in bin/pwsh/ (the official portable zip, SHA-256 $($Pwsh.Sha256)). Licence: MIT; bin/pwsh/LICENSE.txt and bin/pwsh/ThirdPartyNotices.txt are its own. Source: https://github.com/PowerShell/PowerShell/releases/tag/v$($Pwsh.Version)"
        ''
        $Licence
        'Bring your own game: this release contains no game files, keys or captures. You need your own legally obtained dump of Destiny for PS4 at build 56578 (CUSA00219 is the confirmed region; setup accepts any known region whose executable is that build). See docs/TESTING.md.'
        'Not affiliated with Bungie.'
    ) -join "`n"
    $utf8 = New-Object System.Text.UTF8Encoding($false)
    [IO.File]::WriteAllText((Join-Path $stage 'RELEASE.txt'), $release + "`n", $utf8)

    # SHA256SUMS.txt: every file we added to the snapshot (binaries, runtime files, RELEASE.txt).
    $added = @($binaries.Keys) + @($emuExtra.Path) + $pwshFiles + 'RELEASE.txt' | Sort-Object -Unique
    $sums = foreach ($p in $added) { '{0}  {1}' -f (Get-FileHash -LiteralPath (Join-Path $stage $p) -Algorithm SHA256).Hash.ToLowerInvariant(), $p }
    [IO.File]::WriteAllText((Join-Path $stage 'SHA256SUMS.txt'), ($sums -join "`n") + "`n", $utf8)

    $zip = Join-Path $Out $zipName
    $zipSums = Join-Path $Out $zipSumsName
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    [IO.Compression.ZipFile]::CreateFromDirectory($stage, $archiveTemp, [IO.Compression.CompressionLevel]::Optimal, $false)
    $zipSha = (Get-FileHash -LiteralPath $archiveTemp -Algorithm SHA256).Hash.ToLowerInvariant()
    [IO.File]::WriteAllText($zipSumsTemp, "$zipSha  $zipName`n", $utf8)
    [IO.File]::Move($archiveTemp, $zip, $true)
    [IO.File]::Move($zipSumsTemp, $zipSums, $true)
    Write-Host $zip
    Write-Host $zipSums
    Write-Host "sha256 $zipSha"
}
finally {
    Remove-PwshWork
    if (Test-Path -LiteralPath $stage) { Remove-Item -LiteralPath $stage -Recurse -Force }
    if (Test-Path -LiteralPath $tmpZip) { Remove-Item -LiteralPath $tmpZip -Force }
    if (Test-Path -LiteralPath $archiveTemp) { Remove-Item -LiteralPath $archiveTemp -Force }
    if (Test-Path -LiteralPath $zipSumsTemp) { Remove-Item -LiteralPath $zipSumsTemp -Force }
}

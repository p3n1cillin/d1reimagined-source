# SPDX-License-Identifier: GPL-2.0-or-later
<#
.SYNOPSIS
Looks for the tester's own game dump (a folder holding eboot.bin, sce_sys\param.sfo and packages\) and says
which title and update each one is, and whether it is the build the project supports.

.DESCRIPTION
Read only: nothing is written, changed or sent anywhere. Where it looks, in this order, each place to a depth of
about three folders:
  1. the folder above the release (the one holding the unzipped release), and the release folder itself;
  2. the user's Desktop, Downloads and Documents;
  3. the root of every fixed or removable drive (network and CD drives are skipped).
It skips Windows, Program Files, Program Files (x86), ProgramData, $Recycle.Bin, System Volume Information and
AppData, does not follow junctions or links, and stops after -TimeLimitSeconds (20) with "timed_out": true.

For each dump it reads sce_sys\param.sfo (D1Sfo.ps1) and compares it with the build registry like
d1-tester-setup.ps1 does (title id, update, then eboot.bin's size and, when the size matches, its SHA-256).

  d1-find-game.ps1                  # readable lines
  d1-find-game.ps1 -Json            # {"candidates":[{"path","title_id","version","region","supported","reason"}],
                                    #  "searched":[...], "timed_out":bool}
                                    # "supported" is null for a dump whose title and update match but whose eboot.bin was not hashed because the
                                    # time ran out (reason "not verified (time limit)").
  d1-tester-setup.ps1 -FindGame -Json   # the same

-SearchRoot (or the environment variable D1_FIND_GAME_ROOTS, ';' separated) replaces the places above with the
folders given, each searched to -MaxDepth; the tests use it on a fake tree. Exit 0 whenever the search ran.
#>
[CmdletBinding()]
param(
    [switch]$Json,
    [string[]]$SearchRoot = @(),
    [int]$MaxDepth = 3,
    [int]$TimeLimitSeconds = 20,
    # Hashing eboot.bin counts against the same budget; once this many seconds have passed it is skipped ("supported": null). Default: the time limit. The tests set 0.
    [double]$VerifyBudgetSeconds = -1,
    # The release folder (default: the one holding tools\ps4_setup).
    [string]$Release = ''
)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
. (Join-Path $PSScriptRoot 'D1Paths.ps1')
. (Join-Path $PSScriptRoot 'D1Sfo.ps1')

$deadline = [Diagnostics.Stopwatch]::StartNew()
$limit = [TimeSpan]::FromSeconds([Math]::Max(0, $TimeLimitSeconds))
$script:timedOut = $false
$skipNames = @('Windows', 'Program Files', 'Program Files (x86)', 'ProgramData', '$Recycle.Bin', 'System Volume Information', 'AppData')

function Test-DumpFolder([string]$Dir) {
    (Test-Path -LiteralPath (Join-Path $Dir 'eboot.bin') -PathType Leaf) -and
    (Test-Path -LiteralPath (Join-Path $Dir 'sce_sys\param.sfo') -PathType Leaf) -and
    (Test-Path -LiteralPath (Join-Path $Dir 'packages') -PathType Container)
}

# Breadth first below one root: a dump folder is a hit and is not searched further.
function Find-Dumps([string]$Root, [int]$Depth, [Collections.Generic.List[string]]$Found, [Collections.Generic.HashSet[string]]$Seen) {
    $queue = [Collections.Generic.Queue[object]]::new()
    $queue.Enqueue(@($Root, 0))
    while ($queue.Count -gt 0) {
        if ($deadline.Elapsed -gt $limit) { $script:timedOut = $true; return }
        $item = $queue.Dequeue(); $dir = [string]$item[0]; $level = [int]$item[1]
        $full = try { [IO.Path]::GetFullPath($dir).TrimEnd('\', '/') } catch { continue }
        if (-not $Seen.Add($full.ToLowerInvariant())) { continue }
        if (Test-DumpFolder $dir) { $Found.Add($full); continue }
        if ($level -ge $Depth) { continue }
        # The deadline is checked above, before each folder is listed. One listing that blocks (a hung share, a sleeping disk)
        # cannot be interrupted from here; the launcher ends this script after 60 s as the backstop.
        $kids = try { [IO.Directory]::GetDirectories($dir) } catch { @() }
        foreach ($k in $kids) {
            $name = [IO.Path]::GetFileName($k)
            if ($skipNames -contains $name) { continue }
            $attr = try { [IO.File]::GetAttributes($k) } catch { continue }
            if ($attr -band [IO.FileAttributes]::ReparsePoint) { continue }
            $queue.Enqueue(@($k, ($level + 1)))
        }
    }
}

# -- where to look ------------------------------------------------------------------------------------------
# Only a path on a fixed or removable local drive is searched (a UNC path, a mapped network drive or a CD is skipped).
function Test-LocalPlace([string]$Path) {
    if (-not $Path -or $Path.StartsWith('\\')) { return $false }
    try {
        $root = [IO.Path]::GetPathRoot([IO.Path]::GetFullPath($Path))
        if (-not $root -or $root.StartsWith('\\')) { return $false }
        $t = ([IO.DriveInfo]::new($root)).DriveType
        return ($t -eq [IO.DriveType]::Fixed -or $t -eq [IO.DriveType]::Removable)
    } catch { return $false }
}
$places = [Collections.Generic.List[object]]::new()   # @{ Path; Depth }
$override = @($SearchRoot | Where-Object { $_ })
if (-not $override.Count -and $env:D1_FIND_GAME_ROOTS) { $override = @($env:D1_FIND_GAME_ROOTS -split ';' | Where-Object { $_ }) }
if ($override.Count) {
    foreach ($r in $override) { $places.Add(@{ Path = $r; Depth = $MaxDepth }) }
} else {
    $rel = if ($Release) { $Release } else { [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..')) }
    $relParent = Split-Path $rel.TrimEnd('\', '/') -Parent
    if ($relParent -and (Test-LocalPlace $relParent)) { $places.Add(@{ Path = $relParent; Depth = 2 }) }
    if (Test-LocalPlace $rel) { $places.Add(@{ Path = $rel; Depth = 1 }) }
    foreach ($f in 'Desktop', 'MyDocuments') {
        $p = [Environment]::GetFolderPath($f); if ($p -and (Test-LocalPlace $p)) { $places.Add(@{ Path = $p; Depth = $MaxDepth }) }
    }
    $dl = if ($env:USERPROFILE) { Join-Path $env:USERPROFILE 'Downloads' } else { $null }
    if ($dl -and (Test-LocalPlace $dl)) { $places.Add(@{ Path = $dl; Depth = $MaxDepth }) }
    foreach ($d in [IO.DriveInfo]::GetDrives()) {
        # Only fixed and removable drives; a network or optical drive is never touched (it can hang).
        if ($d.DriveType -ne [IO.DriveType]::Fixed -and $d.DriveType -ne [IO.DriveType]::Removable) { continue }
        $ready = try { $d.IsReady } catch { $false }
        if ($ready) { $places.Add(@{ Path = $d.RootDirectory.FullName; Depth = $MaxDepth }) }
    }
}

$found = [Collections.Generic.List[string]]::new()
$seen = [Collections.Generic.HashSet[string]]::new()
$searched = [Collections.Generic.List[string]]::new()
foreach ($pl in $places) {
    if ($script:timedOut) { break }
    if (-not (Test-Path -LiteralPath $pl.Path -PathType Container)) { continue }
    $searched.Add([string]$pl.Path)
    Find-Dumps $pl.Path $pl.Depth $found $seen
}

# -- what each one is ------------------------------------------------------------------------------------------
$entry = $null
try { $entry = (Get-D1BuildRegistry).Entry } catch { }
$candidates = [Collections.Generic.List[object]]::new()
$seenBase = [Collections.Generic.HashSet[string]]::new()
foreach ($found1 in $found) {
    # A split dump (base folder + update folder) is one dump: the candidate is the base, read through the update (Resolve-D1Dump).
    $dumpInfo = try { Resolve-D1Dump $found1 } catch { $null }
    $dir = if ($dumpInfo -and $dumpInfo.Base) { [string]$dumpInfo.Base } else { $found1 }
    if (-not $seenBase.Add($dir.ToLowerInvariant())) { continue }
    $readDir = if ($dumpInfo -and $dumpInfo.EbootDir) { [string]$dumpInfo.EbootDir } else { $dir }
    $supported = $false; $reason = ''; $region = 'unknown'; $titleId = ''; $version = ''
    try {
        $sfo = Read-D1Sfo (Join-Path $readDir 'sce_sys\param.sfo')
        $titleId = [string]$sfo.TitleId; $version = Get-D1UpdateLevel $sfo
        if ($sfo.Ok -and $sfo.TitleId -and $script:D1KnownTitles.Contains([string]$sfo.TitleId)) { $region = $script:D1KnownTitles[[string]$sfo.TitleId] }
        if (-not $sfo.Ok) { $reason = $sfo.Error }
        elseif ($dumpInfo -and $dumpInfo.Kind -eq 'update-only') { $reason = $dumpInfo.Error }
        elseif (-not $entry) { $reason = 'no build registry entry to compare with' }
        else {
            $mm = Get-D1DumpMismatch (Join-Path $readDir 'sce_sys\param.sfo') $entry
            if ($mm) { $reason = $mm.Detail }
            else {
                # The title and update match: the eboot's size is the cheap check, its hash only when the size fits and
                # there is time left (the hash counts against the same budget as the search; "supported": null = not verified).
                $eb = Join-Path $readDir 'eboot.bin'
                $len = (Get-Item -LiteralPath $eb).Length
                $plainElf = [bool]($entry.eboot_bytes -and $len -eq $entry.eboot_bytes -and $entry.eboot_sha256)
                if ($entry.launch_bytes -and $len -ne $entry.launch_bytes -and -not $plainElf) { $reason = "eboot.bin is $len bytes, not the supported build's image" }
                elseif ($entry.launch_sha256 -and $deadline.Elapsed.TotalSeconds -gt $(if ($VerifyBudgetSeconds -ge 0) { $VerifyBudgetSeconds } else { $limit.TotalSeconds })) { $supported = $null; $reason = 'not verified (time limit)'; $script:timedOut = $true }
                elseif ($entry.launch_sha256 -and (Get-FileHash -LiteralPath $eb -Algorithm SHA256).Hash.ToLowerInvariant() -ne $(if ($plainElf) { $entry.eboot_sha256 } else { $entry.launch_sha256 })) { $reason = 'eboot.bin is not the supported build''s image (see docs/REGIONS.md)' }
                else { $supported = $true }
            }
        }
    } catch { $supported = $false; $reason = 'could not read this dump (eboot.bin or param.sfo is unreadable)' }
    if ($supported -eq $false -and $region -ne 'US' -and $region -ne 'unknown') { $reason = "$titleId ($region): " + $reason.TrimEnd('.') + '. See docs/REGIONS.md for other regions.' }
    if ($supported -and $dumpInfo -and $dumpInfo.Kind -eq 'split' -and $dumpInfo.Note) { $reason = $dumpInfo.Fix }
    $candidates.Add([ordered]@{
        path = $dir; title_id = $titleId; version = $version; region = $region
        supported = $supported; reason = $reason.Trim()
    })
}
# Supported dumps first, then the unverified, then by path.
$sorted = @($candidates | Sort-Object @{ Expression = { if ($_.supported -eq $true) { 0 } elseif ($null -eq $_.supported) { 1 } else { 2 } } }, @{ Expression = { $_.path } })

$out = [ordered]@{ candidates = @($sorted); searched = @($searched); timed_out = [bool]$script:timedOut }
if ($Json) { $out | ConvertTo-Json -Depth 5 -Compress; exit 0 }
if (-not $sorted.Count) { 'no game dump found' + $(if ($script:timedOut) { ' (the search stopped at the time limit)' } else { '' }) }
foreach ($c in $sorted) {
    '{0,-12} {1} {2} ({3}) {4}' -f $(if ($c.supported -eq $true) { 'supported' } elseif ($null -eq $c.supported) { 'unverified' } else { 'unsupported' }), $c.title_id, $c.version, $c.region, $c.path
    if ($c.reason) { '             ' + $c.reason }
}
if ($script:timedOut -and $sorted.Count) { '(the search stopped at the time limit)' }
exit 0

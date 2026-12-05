# SPDX-License-Identifier: GPL-2.0-or-later
# D1Sfo.ps1 - a read-only reader for a dump's sce_sys\param.sfo, and the check that the dump is the
# release the project supports. Dot-source it: . (Join-Path $PSScriptRoot 'D1Sfo.ps1')
#
# The public SFO layout: header { magic "\0PSF" (bytes 00 50 53 46), version u32, key_table_start u32,
# data_table_start u32, entry_count u32 }, then entry_count entries of 16 bytes { key_offset u16,
# data_fmt u16, data_len u32, data_max_len u32, data_offset u32 }. Keys are NUL-terminated strings at
# key_table_start + key_offset; data sits at data_table_start + data_offset. data_fmt 0x0004 and 0x0204
# are UTF-8 text, 0x0404 is a u32. Nothing is read beyond the file; anything out of range is "unreadable".

# The known Destiny 1 PS4 titles: title id -> region label. This is the one place to extend (setup, d1-find-game and
# d1-dump-id read it; the launcher keeps a short-label copy in tools/launcher/src/setup.cpp, keep the ids in step).
# A known title is not a support claim: the dump's executable (the eboot pin) decides that. From the public
# PlayStation Store listings: UP0002-CUSA00219 (US; the Asia English edition uses it too), EP0002-CUSA00568 (Europe) and
# JP9200-CUSA01000 (Japan, from the public ORBISPatches and SerialStation listings; its executable is not yet compared).
$script:D1KnownTitles = [ordered]@{ 'CUSA00219' = 'US'; 'CUSA00568' = 'Europe/Germany'; 'CUSA01000' = 'Japan' }

# Returns [pscustomobject]@{ Ok; Error; TitleId; Version; AppVer; Category; Values } (Values: key -> string or int).
function Read-D1Sfo([string]$Path) {
    $r = [pscustomobject]@{ Ok = $false; Error = ''; TitleId = $null; Version = $null; AppVer = $null; Category = $null; Values = @{} }
    try { $b = [IO.File]::ReadAllBytes($Path) } catch { $r.Error = 'unreadable param.sfo (cannot read the file)'; return $r }
    $bad = 'unreadable param.sfo (not a valid SFO file)'
    if ($b.Length -lt 20 -or $b[0] -ne 0 -or $b[1] -ne 0x50 -or $b[2] -ne 0x53 -or $b[3] -ne 0x46) { $r.Error = $bad; return $r }
    $keyStart = [uint64][BitConverter]::ToUInt32($b, 8)
    $dataStart = [uint64][BitConverter]::ToUInt32($b, 12)
    $count = [uint64][BitConverter]::ToUInt32($b, 16)
    if ($count -gt 512 -or (20 + 16 * $count) -gt $b.Length -or $keyStart -gt $b.Length -or $dataStart -gt $b.Length) { $r.Error = $bad; return $r }
    for ($i = 0; $i -lt $count; $i++) {
        $e = 20 + 16 * $i
        $ko = [uint64][BitConverter]::ToUInt16($b, $e)
        $fmt = [BitConverter]::ToUInt16($b, $e + 2)
        $len = [uint64][BitConverter]::ToUInt32($b, $e + 4)
        $do = [uint64][BitConverter]::ToUInt32($b, $e + 12)
        $k0 = $keyStart + $ko
        if ($k0 -ge $b.Length) { $r.Error = $bad; return $r }
        $k1 = $k0
        while ($k1 -lt $b.Length -and $b[$k1] -ne 0) { $k1++ }
        if ($k1 -ge $b.Length) { $r.Error = $bad; return $r }
        $key = [Text.Encoding]::UTF8.GetString($b, [int]$k0, [int]($k1 - $k0))
        $d0 = $dataStart + $do
        if ($d0 + $len -gt $b.Length) { $r.Error = $bad; return $r }
        if ($fmt -eq 0x0404) {
            if ($len -lt 4) { $r.Error = $bad; return $r }
            $r.Values[$key] = [long][BitConverter]::ToUInt32($b, [int]$d0)   # u32: any value fits a long
        } elseif ($fmt -eq 0x0004 -or $fmt -eq 0x0204) {
            $s = [Text.Encoding]::UTF8.GetString($b, [int]$d0, [int]$len)
            $r.Values[$key] = $s.TrimEnd([char]0)
        }
    }
    $r.TitleId = $r.Values['TITLE_ID']; $r.Version = $r.Values['VERSION']; $r.AppVer = $r.Values['APP_VER']; $r.Category = $r.Values['CATEGORY']
    $r.Ok = $true
    $r
}

# The update level of a dump's param.sfo: a merged or base dump (category gd) carries it in VERSION (the repack: 01.33),
# an update folder (category gp) in APP_VER (the console's patch: APP_VER 01.33, VERSION 01.00).
function Get-D1UpdateLevel($Sfo) { if ($Sfo.Category -eq 'gp') { [string]$Sfo.AppVer } else { [string]$Sfo.Version } }

# One folder as a dump part: $null without eboot.bin, else @{ Dir; Name; Sfo } (Sfo.Ok is false when param.sfo is missing or bad).
function Get-D1DumpPart([string]$Dir) {
    if (-not (Test-Path -LiteralPath (Join-Path $Dir 'eboot.bin') -PathType Leaf)) { return $null }
    $f = Join-Path $Dir 'sce_sys/param.sfo'
    $sfo = if (Test-Path -LiteralPath $f -PathType Leaf) { Read-D1Sfo $f } else { [pscustomobject]@{ Ok = $false; Category = $null; TitleId = $null } }
    [pscustomobject]@{ Dir = $Dir; Name = (Split-Path $Dir -Leaf); Sfo = $sfo }
}
# The folder names the emulator overlays: <base>-UPDATE or <base>-patch (fork src/core/file_sys/fs.cpp).
function Test-D1UpdateName([string]$UpdateName, [string]$BaseName) { $UpdateName -ieq "$BaseName-UPDATE" -or $UpdateName -ieq "$BaseName-patch" }

# What a game folder is: a merged dump, a base with its update beside it, an update folder (its base is found), or a
# parent holding exactly one base and one update of the same known title (any names). Read only; nothing is moved or renamed.
# Returns [pscustomobject]@{ Base; Update; EbootDir; Kind; Conventional; Note; Fix; Error }: Kind is none | merged | split |
# update-only; EbootDir is the folder whose eboot.bin and param.sfo the checks read (the update when there is one, else the
# base); Base is the folder the emulator is pointed at. Conventional is $false for a pair that the emulator would not overlay
# by name (Note says so, Fix names the rename).
function Resolve-D1Dump([string]$Path) {
    $r = [pscustomobject]@{ Base = $null; Update = $null; EbootDir = $null; Kind = 'none'; Conventional = $true; Note = ''; Fix = ''; Error = '' }
    $p = $Path.TrimEnd('\', '/')
    if (-not $p -or -not (Test-Path -LiteralPath $p -PathType Container)) { return $r }
    $parent = Split-Path $p -Parent
    $siblings = { param($dir) if ($dir -and (Test-Path -LiteralPath $dir -PathType Container)) { @(Get-ChildItem -LiteralPath $dir -Directory -ErrorAction SilentlyContinue | ForEach-Object { Get-D1DumpPart $_.FullName } | Where-Object { $_ }) } else { @() } }
    $here = Get-D1DumpPart $p
    if ($here) {
        $others = @(& $siblings $parent | Where-Object { $_.Name -ne $here.Name })
        if ($here.Sfo.Ok -and $here.Sfo.Category -eq 'gp') {
            $r.Update = $p
            $base = @($others | Where-Object { $_.Sfo.Category -ne 'gp' -and (Test-D1UpdateName $here.Name $_.Name) }) | Select-Object -First 1
            if (-not $base) {
                $same = @($others | Where-Object { $_.Sfo.Ok -and $_.Sfo.Category -eq 'gd' -and $_.Sfo.TitleId -eq $here.Sfo.TitleId })
                if ($same.Count -eq 1) { $base = $same[0] }
            }
            if ($base) { $r.Base = $base.Dir; $r.Kind = 'split' }
            else { $r.Kind = 'update-only'; $r.Error = 'this folder is a game update (category gp) and its base folder was not found next to it; keep the base and the update dump folders side by side' }
        } else {
            $r.Base = $p; $r.Kind = 'merged'
            # When both <base>-UPDATE and <base>-patch exist, -UPDATE wins (the emulator probes it first).
            $upd = @($others | Where-Object { $_.Sfo.Category -eq 'gp' -and (Test-D1UpdateName $_.Name $here.Name) } | Sort-Object { if ($_.Name -ieq "$($here.Name)-UPDATE") { 0 } else { 1 } }) | Select-Object -First 1
            if (-not $upd -and $here.Sfo.Ok -and $here.Sfo.Category -eq 'gd') {
                $same = @($others | Where-Object { $_.Sfo.Ok -and $_.Sfo.Category -eq 'gp' -and $_.Sfo.TitleId -eq $here.Sfo.TitleId })
                if ($same.Count -eq 1) { $upd = $same[0] }
            }
            if ($upd) { $r.Update = $upd.Dir; $r.Kind = 'split' }
        }
    } else {
        $kids = @(& $siblings $p | Where-Object { $_.Sfo.Ok -and $script:D1KnownTitles.Contains([string]$_.Sfo.TitleId) })
        $gd = @($kids | Where-Object { $_.Sfo.Category -eq 'gd' }); $gp = @($kids | Where-Object { $_.Sfo.Category -eq 'gp' })
        if ($gd.Count -eq 1 -and $gp.Count -eq 1 -and $gd[0].Sfo.TitleId -eq $gp[0].Sfo.TitleId) { $r.Base = $gd[0].Dir; $r.Update = $gp[0].Dir; $r.Kind = 'split' }
    }
    if ($r.Kind -eq 'split') {
        $r.EbootDir = $r.Update
        $bn = Split-Path $r.Base -Leaf; $un = Split-Path $r.Update -Leaf
        if (-not (Test-D1UpdateName $un $bn)) {
            $r.Conventional = $false
            $r.Note = "base folder '$bn' and update folder '$un' found; the emulator overlays an update only when it is named '$bn-UPDATE' or '$bn-patch'"
            $r.Fix = "Rename the update folder '$un' to '$bn-UPDATE' (next to '$bn'); nothing was renamed for you."
        }
    } elseif ($r.Kind -eq 'update-only') { $r.EbootDir = $r.Update }
    elseif ($r.Kind -eq 'merged') { $r.EbootDir = $r.Base }
    $r
}
# The folder whose eboot.bin and param.sfo the checks read for a game folder as given (the folder itself when it is not recognised).
function Get-D1EbootDir([string]$Path) { $d = Resolve-D1Dump $Path; if ($d.EbootDir) { $d.EbootDir } else { $Path } }
# The folder the emulator is pointed at (the base of a split dump).
function Get-D1BaseDir([string]$Path) { $d = Resolve-D1Dump $Path; if ($d.Base) { $d.Base } else { $Path } }

# Compares a dump's param.sfo (the update's when the dump is split: pass that file) with the registry entry. Returns $null when the dump is a known Destiny 1 title at the
# supported update (or the registry names none to compare), else [pscustomobject]@{ Detail; Fix; Hint }.
# The region does not matter here: whether the dump's executable is the supported build is the eboot pin's job.
# Hint is a short sentence for other failures (the eboot pin) to append. An unreadable file is a mismatch too.
function Get-D1DumpMismatch([string]$SfoPath, $Entry) {
    $sfo = Read-D1Sfo $SfoPath
    if (-not $sfo.Ok) { return [pscustomobject]@{ Detail = $sfo.Error; Fix = 'Dump the game again; sce_sys\param.sfo must be the file from your console.'; Hint = $sfo.Error } }
    $wantVer = if ($Entry) { [string]$Entry.package_version } else { '' }
    $known = ($script:D1KnownTitles.Keys -join ', ')
    if ($Entry -and -not $script:D1KnownTitles.Contains([string]$sfo.TitleId)) {
        $id = if ($sfo.TitleId) { $sfo.TitleId } else { 'a dump with no TITLE_ID' }
        $d = "this dump is $id, which is not a known Destiny 1 PS4 title"
        return [pscustomobject]@{ Detail = $d; Fix = "Use a dump of Destiny 1 for the PS4 (known title ids: $known) with update $wantVer."; Hint = $d }
    }
    $level = Get-D1UpdateLevel $sfo
    if ($wantVer -and $level -ne $wantVer) {
        $d = "update $level, the project needs $wantVer"
        $fix = "Use a dump with update $wantVer."
        if ($sfo.Category -ne 'gp') { $fix += ' If your dump came as a base folder and an update (patch) folder, keep both side by side (the update named <base folder>-UPDATE) so the update is found.' }
        return [pscustomobject]@{ Detail = $d; Fix = $fix; Hint = $d }
    }
    $null
}

# For a known title other than the registry's own: a sentence for a failed eboot pin (its executable differs from the
# supported build, so its region is not supported yet). $null for the registry's title, an unknown title or an unreadable file.
function Get-D1RegionNote([string]$SfoPath, $Entry) {
    $sfo = Read-D1Sfo $SfoPath
    if (-not $sfo.Ok -or -not $Entry -or -not $sfo.TitleId) { return $null }
    if (-not $script:D1KnownTitles.Contains([string]$sfo.TitleId) -or $sfo.TitleId -eq [string]$Entry.title_id) { return $null }
    "this dump is $($sfo.TitleId) ($($script:D1KnownTitles[[string]$sfo.TitleId])); its executable differs from the supported build ($($Entry.title_id), update $($Entry.package_version)), so this region is not supported yet - run tools\ps4_setup\d1-dump-id.ps1 and file a region report (docs/REGIONS.md)"
}

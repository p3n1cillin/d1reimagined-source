# SPDX-License-Identifier: GPL-2.0-or-later
# D1Sfo.ps1 - a read-only reader for a dump's sce_sys\param.sfo, and the check that the dump is the
# release the project supports. Dot-source it: . (Join-Path $PSScriptRoot 'D1Sfo.ps1')
#
# The public SFO layout: header { magic "\0PSF" (bytes 00 50 53 46), version u32, key_table_start u32,
# data_table_start u32, entry_count u32 }, then entry_count entries of 16 bytes { key_offset u16,
# data_fmt u16, data_len u32, data_max_len u32, data_offset u32 }. Keys are NUL-terminated strings at
# key_table_start + key_offset; data sits at data_table_start + data_offset. data_fmt 0x0004 and 0x0204
# are UTF-8 text, 0x0404 is a u32. Nothing is read beyond the file; anything out of range is "unreadable".

# Regions the project can name by title id (a hint for a tester, not a support list). From the public
# PlayStation Store listings: UP0002-CUSA00219 (US; the Asia English edition uses it too), EP0002-CUSA00568 (Europe).
$script:D1KnownTitles = @{ 'CUSA00568' = 'Europe/Germany'; 'CUSA00219' = 'US' }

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

# Compares a dump's param.sfo with the registry entry. Returns $null when the dump is the supported
# title and update (or the registry names none to compare), else [pscustomobject]@{ Detail; Fix; Hint }.
# Hint is a short sentence for other failures (the eboot pin) to append. An unreadable file is a mismatch too.
function Get-D1DumpMismatch([string]$SfoPath, $Entry) {
    $sfo = Read-D1Sfo $SfoPath
    if (-not $sfo.Ok) { return [pscustomobject]@{ Detail = $sfo.Error; Fix = 'Dump the game again; sce_sys\param.sfo must be the file from your console.'; Hint = $sfo.Error } }
    $wantTitle = if ($Entry) { [string]$Entry.title_id } else { '' }
    $wantVer = if ($Entry) { [string]$Entry.package_version } else { '' }
    $supported = "the project supports only the US release $wantTitle, update $wantVer, for now"
    if ($wantTitle -and $sfo.TitleId -ne $wantTitle) {
        $name = if ($script:D1KnownTitles.ContainsKey([string]$sfo.TitleId)) { " ($($script:D1KnownTitles[[string]$sfo.TitleId]))" } else { '' }
        $id = if ($sfo.TitleId) { $sfo.TitleId } else { 'a dump with no TITLE_ID' }
        $d = "this dump is $id$name; $supported"
        return [pscustomobject]@{ Detail = $d; Fix = "Use a dump of the US version ($wantTitle) with update $wantVer."; Hint = $d }
    }
    if ($wantVer -and $sfo.Version -ne $wantVer) {
        $d = "update $($sfo.Version), the project needs $wantVer"
        return [pscustomobject]@{ Detail = $d; Fix = "Use a dump of the US version ($wantTitle) with update $wantVer."; Hint = $d }
    }
    $null
}

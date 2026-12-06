# SPDX-License-Identifier: GPL-2.0-or-later
<#
.SYNOPSIS
Identifies a PS4 dump of Destiny (region, update, build) so we can tell whether it is the same build as
the supported US CUSA00219 update 01.33 (build 56578). Read-only, offline, no administrator rights.

.DESCRIPTION
  d1-dump-id.ps1 -Dump <the CUSAxxxxx folder, or its parent>  [-Json]

Prints, and nothing else (no game bytes, no keys, no account ids, no paths: the folder shows as "<dump>"):
  - from sce_sys\param.sfo: TITLE_ID, the CONTENT_ID's publisher prefix, title part and label, VERSION,
    APP_VER, CATEGORY and the TITLE string (store information);
  - eboot.bin: size, SHA-256 and a SELF header summary (segments, encrypted, compressed);
  - when the eboot is not encrypted or compressed: the unwrapped ELF's size, SHA-256, PT_LOAD segments and the
    build-label strings found in it (strings only);
  - the comparison with the build registry (ps4/capture-rig/builds.json, or -Registry): same build, same
    label but a different binary, or a different build;
  - the packages folder's file count and total size.

An encrypted or compressed eboot.bin is not converted (nothing is decrypted); the report says so.
Exit 0 when a report is printed, 1 when the folder is not a dump.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Dump,
    [switch]$Json,
    # The build registry to compare with (default: the repository's ps4/capture-rig/builds.json).
    [string]$Registry = ''
)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
function Stop-Id([string]$Message) { [Console]::Error.WriteLine("d1-dump-id: $Message"); exit 1 }

# The one SELF unwrapper: d1-tester-setup.ps1's function, taken through the parser (that script has side effects when run).
$ast = [Management.Automation.Language.Parser]::ParseFile((Join-Path $PSScriptRoot 'd1-tester-setup.ps1'), [ref]$null, [ref]$null)
$fn = $ast.Find({ param($n) $n -is [Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -eq 'Convert-D1SelfToElf' }, $true)
if (-not $fn) { Stop-Id 'Convert-D1SelfToElf not found in d1-tester-setup.ps1' }
. ([scriptblock]::Create($fn.Extent.Text))

# The known-title table (title id -> region label) is shared with the setup check.
. (Join-Path $PSScriptRoot 'D1Sfo.ps1')

function Get-Sha([byte[]]$Bytes) { [BitConverter]::ToString([Security.Cryptography.SHA256]::HashData($Bytes)).Replace('-', '').ToLowerInvariant() }

# param.sfo: "\0PSF", u32 version, u32 key table, u32 data table, u32 entries; entries of 16 bytes
# { u16 key offset, u16 format, u32 length, u32 max length, u32 data offset }. Formats 0x0004/0x0204 text, 0x0404 int32.
function Read-Sfo([byte[]]$B) {
    try {
        $r = [ordered]@{}
        if ($B.Length -lt 20 -or [BitConverter]::ToUInt32($B, 0) -ne 0x46535000) { return $null }
        [long]$kt = [BitConverter]::ToUInt32($B, 8); [long]$dt = [BitConverter]::ToUInt32($B, 12); [long]$n = [BitConverter]::ToUInt32($B, 16)
        if ($n -gt 1024) { return $null }
        for ($i = 0; $i -lt $n; $i++) {
            [long]$e = 20 + 16 * $i
            if ($e + 16 -gt $B.Length) { break }
            [long]$ko = $kt + [BitConverter]::ToUInt16($B, $e); $fmt = [BitConverter]::ToUInt16($B, $e + 2)
            [long]$len = [BitConverter]::ToUInt32($B, $e + 4); [long]$do = $dt + [BitConverter]::ToUInt32($B, $e + 12)
            if ($ko -ge $B.Length) { continue }
            [long]$ke = $ko; while ($ke -lt $B.Length -and $B[$ke] -ne 0) { $ke++ }
            $key = [Text.Encoding]::ASCII.GetString($B, [int]$ko, [int]($ke - $ko))
            if ($fmt -eq 0x0404) {
                if ($len -lt 4 -or $do + 4 -gt $B.Length) { continue }
                $r[$key] = [BitConverter]::ToUInt32($B, [int]$do)
            } else {
                if ($do + $len -gt $B.Length) { continue }
                $r[$key] = [Text.Encoding]::UTF8.GetString($B, [int]$do, [int]$len).TrimEnd([char]0)
            }
        }
        $r
    } catch { $null }
}
$labelPattern = '(?<![A-Za-z0-9])\d{5}\.\d\d\.\d\d\.\d\d\.\d{4}\.[A-Za-z0-9_]{1,16}(?![A-Za-z0-9_])'
function Get-BuildLabels([string]$Text) { @([regex]::Matches($Text, $labelPattern) | ForEach-Object { $_.Value } | Sort-Object -Unique) }
# The build of another dump folder's eboot.bin (the other half of a base + update pair): its first label, whether it is the registry's build.
function Get-FolderBuild([string]$Dir, $Pin) {
    $b = [ordered]@{ label = $null; same = $false; known = $false }
    try {
        $bytes = [IO.File]::ReadAllBytes((Join-Path $Dir 'eboot.bin'))
        $e = $null
        if ($bytes.Length -ge 0x40 -and [BitConverter]::ToUInt32($bytes, 0) -eq 0x1D3D154F) { $e = Convert-D1SelfToElf $bytes }
        elseif ($bytes.Length -ge 0x40 -and [BitConverter]::ToUInt32($bytes, 0) -eq 0x464C457F) { $e = $bytes }
        if ($e) {
            $labels = @(Get-BuildLabels ([Text.Encoding]::Latin1.GetString($e)))
            $b.known = $true; $b.label = $labels | Select-Object -First 1
            $b.same = [bool]($Pin -and (Get-Sha $e) -eq $Pin.eboot_sha256)
        }
    } catch { }
    $b
}
# A printable, short form of a text field from the dump: control characters removed, at most 64 characters.
function Get-Clean($v) {
    if ($null -eq $v) { return $null }
    # Control (Cc) and format (Cf: bidi overrides, zero-width) characters removed.
    $t = [regex]::Replace([string]$v, '[\p{Cc}\p{Cf}]', '')
    if ($t.Length -gt 64) { $t = $t.Substring(0, 64) }
    $t
}

# The folder: the CUSAxxxxx folder itself, or its parent.
$root = $null; $usedFolder = $null; $moreFolders = 0
if (Test-Path -LiteralPath $Dump -PathType Container) {
    if (Test-Path -LiteralPath (Join-Path $Dump 'eboot.bin') -PathType Leaf) { $root = $Dump }
    else {
        $kids = @(Get-ChildItem -LiteralPath $Dump -Directory -ErrorAction SilentlyContinue | Where-Object { $_.Name -like 'CUSA*' -and (Test-Path -LiteralPath (Join-Path $_.FullName 'eboot.bin') -PathType Leaf) } | Sort-Object Name)
        if ($kids.Count -ge 1) { $root = $kids[0].FullName; $usedFolder = $kids[0].Name; $moreFolders = $kids.Count - 1 }
    }
}
if (-not $root) { Stop-Id 'no eboot.bin in the folder given (-Dump takes the CUSAxxxxx folder or its parent)' }

$out = [ordered]@{ dump = '<dump>' }
if ($usedFolder) {
    $out.folder_used = Get-Clean $usedFolder
    if ($moreFolders) { $out.folder_note = "$moreFolders more found: run again with -Dump <that folder>" }
}

# -- param.sfo ------------------------------------------------------------------------------------------
$sfoPath = Join-Path $root 'sce_sys/param.sfo'
$sfo = $null
# A file that cannot be read (denied, locked, gone) is reported in fixed words, never the .NET message (it names the path).
if (Test-Path -LiteralPath $sfoPath -PathType Leaf) { try { $sfo = Read-Sfo ([IO.File]::ReadAllBytes($sfoPath)) } catch { $sfo = $null } }
if ($sfo) {
    $cid = [string](Get-Clean $sfo['CONTENT_ID'])
    $m = [regex]::Match($cid, '^([A-Z]{2}\d{4})-([A-Z]{4}\d{5}_\d\d)-(.{1,16})$')
    $lab = if ($m.Success -and $m.Groups[3].Value -match '^[A-Z0-9_]{1,16}$') { $m.Groups[3].Value } elseif ($m.Success) { '(unusual)' } else { $null }
    $out.param_sfo = [ordered]@{
        title_id = Get-Clean $sfo['TITLE_ID']
        region = $(if ($script:D1KnownTitles.Contains([string](Get-Clean $sfo['TITLE_ID']))) { $script:D1KnownTitles[[string](Get-Clean $sfo['TITLE_ID'])] } else { 'unknown' })
        content_id_publisher = $(if ($m.Success) { $m.Groups[1].Value } else { $null })
        content_id_title = $(if ($m.Success) { $m.Groups[2].Value } else { $null })
        content_id_label = $lab
        version = Get-Clean $sfo['VERSION']; app_ver = Get-Clean $sfo['APP_VER']; category = Get-Clean $sfo['CATEGORY']; title = Get-Clean $sfo['TITLE']
    }
} else { $out.param_sfo = $null; $out.param_sfo_note = 'param.sfo unreadable (missing or malformed)' }

# -- eboot.bin --------------------------------------------------------------------------------------------
try { $self = [IO.File]::ReadAllBytes((Join-Path $root 'eboot.bin')) } catch { Stop-Id 'eboot.bin could not be read (access denied, locked by another program, or removed)' }
$ebootSha = Get-Sha $self
$eb = [ordered]@{ bytes = $self.Length; sha256 = $ebootSha }
$isSelf = $self.Length -ge 0x40 -and [BitConverter]::ToUInt32($self, 0) -eq 0x1D3D154F
$isElf = $self.Length -ge 0x40 -and [BitConverter]::ToUInt32($self, 0) -eq 0x464C457F
$eb.self_magic_ok = $isSelf
$elf = $null; $refused = $null
if ($isSelf) {
    $count = [BitConverter]::ToUInt16($self, 0x18); $enc = 0; $cmp = 0
    for ($i = 0; $i -lt $count -and 0x20 + 0x20 * $i + 8 -le $self.Length; $i++) {
        $fl = [BitConverter]::ToUInt64($self, 0x20 + 0x20 * $i)
        if ($fl -band 0x800) { if ($fl -band 0x2) { $enc++ }; if ($fl -band 0x8) { $cmp++ } }
    }
    $eb.segments = $count; $eb.encrypted_segments = $enc; $eb.compressed_segments = $cmp
    if ($enc -or $cmp) { $refused = 'eboot.bin is encrypted or compressed; this tool does not decrypt anything and cannot compare it' }
    else { try { $elf = Convert-D1SelfToElf $self } catch { $refused = 'could not unwrap eboot.bin (malformed SELF)' } }
} elseif ($isElf) { $elf = $self }
else { $refused = 'eboot.bin is neither a SELF nor an ELF' }
$out.eboot = $eb
$out.elf = $null
if ($refused) { $out.elf_note = $refused }
$allLabels = @()
if ($elf) {
    $text = [Text.Encoding]::Latin1.GetString($elf)
    $allLabels = @(Get-BuildLabels $text)
    $out.elf = [ordered]@{ bytes = $elf.Length; sha256 = (Get-Sha $elf); pt_load = @(); build_labels = @($allLabels | Select-Object -First 8) }
    try {
        $phoff = [long][BitConverter]::ToUInt64($elf, 0x20); $phes = [BitConverter]::ToUInt16($elf, 0x36); $phn = [BitConverter]::ToUInt16($elf, 0x38)
        if ($phes -lt 0x38) { throw 'bad phentsize' }
        $out.elf.pt_load = @(for ($j = 0; $j -lt $phn; $j++) {
            [long]$o = $phoff + [long]$j * $phes
            if ($o -lt 0 -or $o + 0x38 -gt $elf.Length) { throw 'outside' }
            if ([BitConverter]::ToUInt32($elf, [int]$o) -ne 1) { continue }
            [ordered]@{
                offset = '0x{0:x}' -f [BitConverter]::ToUInt64($elf, [int]$o + 8); vaddr = '0x{0:x}' -f [BitConverter]::ToUInt64($elf, [int]$o + 0x10)
                filesz = '0x{0:x}' -f [BitConverter]::ToUInt64($elf, [int]$o + 0x20); memsz = '0x{0:x}' -f [BitConverter]::ToUInt64($elf, [int]$o + 0x28)
            }
        })
    } catch { $out.elf.pt_load = @(); $out.elf.note = 'ELF program headers unreadable' }
}

# -- the registry ---------------------------------------------------------------------------------------------
$regPath = if ($Registry) { $Registry } else { Join-Path $PSScriptRoot '../../ps4/capture-rig/builds.json' }
$cmp = [ordered]@{ result = 'unknown'; text = '' }
try {
    $reg = Get-Content -LiteralPath $regPath -Raw | ConvertFrom-Json
    $pin = $reg.builds.($reg.default)
    $cmp.supported_build = $reg.default; $cmp.supported_label = $pin.build_label
    if (-not $elf) { $cmp.text = "cannot compare: $refused" }
    elseif ($out.elf.sha256 -eq $pin.eboot_sha256) { $cmp.result = 'same'; $cmp.text = 'same build as the supported US build' }
    elseif ($allLabels -contains $pin.build_label) { $cmp.result = 'same-label'; $cmp.text = 'same build label, different binary' }
    else { $cmp.result = 'different'; $cmp.text = 'different build' }
    $cmp.eboot_bin_identical_to_pin = ($ebootSha -eq $pin.launch_sha256 -or $ebootSha -eq $pin.eboot_sha256)
} catch { $cmp.text = 'cannot compare: no readable build registry' }
$out.comparison = $cmp

# -- a base + update pair ---------------------------------------------------------------------------------------
# When this folder is one half of a split dump (base category gd + update category gp, Resolve-D1Dump finds the other half).
$pair = Resolve-D1Dump $root
if ($pair.Kind -eq 'split') {
    $pin2 = try { $reg.builds.($reg.default) } catch { $null }
    $bb = Get-FolderBuild $pair.Base $pin2
    $ub = Get-FolderBuild $pair.Update $pin2
    $bl = if ($bb.label) { $bb.label } elseif ($bb.known) { '(no label)' } else { '(unreadable)' }
    $ul = if ($ub.label) { $ub.label } elseif ($ub.known) { '(no label)' } else { '(unreadable)' }
    $verdict = if (-not $pin2) { 'cannot compare: no readable build registry' }
        elseif ($ub.same) { 'the update is the supported build' }
        elseif ($ub.known) { 'the update is not the supported build' }
        else { 'cannot compare: the update''s eboot.bin is encrypted, compressed or unreadable' }
    $out.pair = [ordered]@{
        base_build = $bl; update_build = $ul; update_is_supported_build = [bool]$ub.same
        named_for_the_emulator = [bool]$pair.Conventional
        text = "base build $bl + update build ${ul}: $verdict"
    }
    if (-not $pair.Conventional) { $out.pair.fix = $pair.Fix }
}

# -- packages ---------------------------------------------------------------------------------------------------
$pk = Join-Path $root 'packages'
if (Test-Path -LiteralPath $pk -PathType Container) {
    $files = @(Get-ChildItem -LiteralPath $pk -Recurse -File -ErrorAction SilentlyContinue)
    $out.packages = [ordered]@{ files = $files.Count; total_bytes = [long]($files | Measure-Object Length -Sum).Sum }
} else { $out.packages = $null }

if ($Json) { $out | ConvertTo-Json -Depth 6; exit 0 }

$L = [Collections.Generic.List[string]]::new()
$L.Add("dump:       <dump>")
if ($out.folder_used) { $L.Add("folder:     $($out.folder_used)$(if ($out.folder_note) { "  ($($out.folder_note))" })") }
if ($out.param_sfo) {
    $p = $out.param_sfo
    $L.Add("title:      $($p.title)"); $L.Add("title id:   $($p.title_id) ($($p.region))")
    $L.Add("content id: $($p.content_id_publisher) / $($p.content_id_title) / $($p.content_id_label)")
    $L.Add("version:    $($p.version)   app_ver: $($p.app_ver)   category: $($p.category)")
} else { $L.Add($out.param_sfo_note) }
$L.Add("eboot.bin:  $($eb.bytes) bytes, sha256 $($eb.sha256)")
if ($isSelf) { $L.Add("SELF:       magic ok, $($eb.segments) segments, $($eb.encrypted_segments) encrypted, $($eb.compressed_segments) compressed") }
elseif ($isElf) { $L.Add('eboot.bin:  a plain ELF (not a SELF)') }
if ($refused) { $L.Add("ELF:        $refused") }
if ($out.elf) {
    $L.Add("ELF:        $($out.elf.bytes) bytes, sha256 $($out.elf.sha256)")
    if ($out.elf.note) { $L.Add($out.elf.note) }
    foreach ($s in $out.elf.pt_load) { $L.Add("PT_LOAD:    offset $($s.offset) vaddr $($s.vaddr) filesz $($s.filesz) memsz $($s.memsz)") }
    $L.Add("build label: $(if ($out.elf.build_labels.Count) { $out.elf.build_labels -join ', ' } else { '(none found)' })")
}
if ($out.pair) {
    $L.Add("pair:       $($out.pair.text)")
    if ($out.pair.fix) { $L.Add("pair fix:   $($out.pair.fix)") }
}
$L.Add("result:     $($cmp.text)$(if ($cmp.supported_label) { " (supported: $($cmp.supported_label))" })")
if ($out.packages) { $L.Add("packages:   $($out.packages.files) files, $($out.packages.total_bytes) bytes") } else { $L.Add('packages:   no packages folder') }
$L
exit 0

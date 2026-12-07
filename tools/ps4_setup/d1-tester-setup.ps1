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

The network check also needs, for d1-responder, d1-activity-host and shadnet-server in ServerBin, an enabled
inbound Allow rule covering 10.77.0.2 (made by d1-lab-net.ps1) and no enabled inbound Block rule for them.

One check per line; -Json prints each as {"check","ok","detail","fix"}, after one first line {"servers":"hosted"|"local"}. Exit 0 when
all checks pass, else 1.
Where the servers run (rule A, the same as the launcher's): launcher.env's D1_SERVERS (-Settings; default
%APPDATA%\d1reimagined\launcher.env) if it says local or hosted, otherwise hosted in tester mode and local in the lab.
Local: the eleven checks pwsh, game, eboot_pin, param_sfo, packages, manifest, eboot_elf, emulator, emulator_config, servers, network.
Hosted servers need no prepared game data, no local servers and (with an emulator that carries its own contained network: the exe holds
the string D1_NET_CONTAINED) no network setup. Their checks are pwsh, game, eboot_pin, param_sfo, packages, emulator, emulator_config
and relay (d1-relay.exe in the server folder); with an older emulator, network as well.
One more row, sku_config, appears (ok false, a warning that never blocks a start) only when the dump's sku_config.txt looks changed by a
text-mode FTP copy: at most 64 KB, at least one LF byte, every LF byte directly after a CR byte.
Nothing on the system is changed, except by -MakeManifest, which writes the manifest file and the ELF, and by
-RenameUpdate, which renames a split dump's update folder.

  d1-tester-setup.ps1                 # readable lines
  d1-tester-setup.ps1 -Json           # one JSON object per line
  d1-tester-setup.ps1 -MakeManifest   # d1-pkg writes the served manifest from Game\packages, then checks its pin
  d1-tester-setup.ps1 -RenameUpdate   # renames the update folder of a split dump to '<base folder>-UPDATE' (only that, only when its name is not an overlay name)
  d1-tester-setup.ps1 -FindGame -Json # looks for the dump (d1-find-game.ps1): {"candidates":[...],"searched":[...],"timed_out":bool}

-MakeManifest ("Prepare game data") does two things from the tester's own dump:
  - writes the plain ELF the servers read (D1_EBOOT, default beside the manifest) from Game\eboot.bin with
    this script's own SELF unwrapper (Convert-D1SelfToElf: the public SELF layout, no keys, no
    decryption; an encrypted or compressed dump is refused), and checks it against the registry's
    eboot_sha256 and eboot_bytes;
  - runs ServerBin\d1-pkg.exe (`d1-pkg --dir <Game\packages> [--dir <update>\packages] manifest --allow-overflow -o <file>`, the default
    policy the registry's manifest pin was made with) and checks the manifest pin. --allow-overflow is
    needed: the pinned manifest itself has 1392 entries, above the 1325-descriptor cap d1-pkg checks (that cap
    was measured on the 01.29 client; 56578's is not measured, see manifest_note in the registry), so
    d1-pkg refuses without it. The pin check, not the cap, decides whether the output is right.
  A split dump (base folder plus update folder) passes both packages folders, base first: the update's packages
  replace the base's of the same name, which is how the console reads them.
A file that does not match its pin is deleted and the script exits 2; a good one replaces the old file.
#>
[CmdletBinding()]
param(
    [switch]$Json,
    [switch]$MakeManifest,
    # Renames a split dump's update folder to '<base folder>-UPDATE' beside the base, so the emulator overlays it. Changes nothing else.
    [switch]$RenameUpdate,
    # Looks for the game dump instead of checking (d1-find-game.ps1; with -Json prints its one JSON object).
    [switch]$FindGame,
    # The d1-pkg to run for -MakeManifest (default: ServerBin\d1-pkg.exe).
    [string]$PkgExe = '',
    # launcher.env, the launcher's settings file: its D1_SERVERS (local or hosted) decides which checks are made.
    [string]$Settings = $(if ($env:APPDATA) { Join-Path $env:APPDATA 'd1reimagined\launcher.env' } else { '' })
)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)   # piped -Json output is UTF-8
if ($FindGame) { & (Join-Path $PSScriptRoot 'd1-find-game.ps1') -Json:$Json; exit $LASTEXITCODE }
. (Join-Path $PSScriptRoot 'D1Paths.ps1')
. (Join-Path $PSScriptRoot 'd1-lab-net.ps1')   # dot-sourced: only the server firewall functions (rule specs, rule check); nothing runs
. (Join-Path $PSScriptRoot 'D1Sfo.ps1')
$IsWin = ($PSVersionTable.PSEdition -eq 'Desktop') -or $IsWindows
$Exe = if ($IsWin) { '.exe' } else { '' }
$ServerNames = @('d1-responder', 'd1-activity-host', 'shadnet-server', 'd1-oracle', 'd1-pkg')
$LabIp = '10.77.0.2'
# Where the servers run (rule A). A launcher.env that says something else is read as the launcher's own default for it.
$serversMode = try { Resolve-D1ServersMode (Read-D1LauncherServers $Settings) } catch { Resolve-D1ServersMode '' }
$Hosted = $serversMode -eq 'hosted'

$results = [Collections.Generic.List[object]]::new()
function Add-Check([string]$Id, [bool]$Ok, [string]$Detail, [string]$Fix = '') {
    $results.Add([ordered]@{ check = $Id; ok = $Ok; detail = $Detail; fix = $(if ($Ok) { '' } else { $Fix }) })
}
function Try-Path([string]$Name) { try { Get-D1Path $Name } catch { $null } }
function Get-Sha([string]$Path) { (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant() }

# A SELF (the console's signed executable wrapper) unwrapped to the plain ELF, from the public layout:
#   0x00 magic 4F 15 3D 1D;  0x18 u16 segment count;  0x20 segment entries of 0x20 bytes
#   { flags u64, offset u64, encrypted_size u64, decrypted_size u64 };  after the entries, the ELF header
#   and program headers.  Entry flags: 0x2 encrypted, 0x4 signed, 0x8 compressed, 0x800 blocked (a data
#   segment), bits 20..31 the index of the program header the data belongs to.
# Each data segment goes to its program header's p_offset; the rest is zero. The bytes after the last
# data segment's end (the one ending last in the SELF) are the end of the ELF image (program headers that no segment names,
# e.g. the dynlib tables): they continue the ELF where the last segment stopped. Nothing is decrypted: a
# segment marked encrypted or compressed is refused. Returns the ELF bytes.
function Convert-D1SelfToElf([byte[]]$Self) {
    if ($Self.Length -lt 0x40 -or [BitConverter]::ToUInt32($Self, 0) -ne 0x1D3D154F) { throw 'not a SELF file (no 4F 15 3D 1D magic)' }
    $count = [BitConverter]::ToUInt16($Self, 0x18)
    $elf = 0x20 + 0x20 * $count
    if ($elf + 0x40 -gt $Self.Length -or [BitConverter]::ToUInt32($Self, $elf) -ne 0x464C457F) { throw 'the SELF has no ELF header after its segment table' }
    $phoff = [BitConverter]::ToUInt64($Self, $elf + 0x20)
    $phentsize = [BitConverter]::ToUInt16($Self, $elf + 0x36)
    $phnum = [BitConverter]::ToUInt16($Self, $elf + 0x38)
    $headEnd = [long]$phoff + [long]$phentsize * $phnum
    if ($phentsize -lt 0x38 -or $elf + $headEnd -gt $Self.Length) { throw 'the ELF program header table is outside the file' }
    $ph = @(for ($j = 0; $j -lt $phnum; $j++) {
        $o = $elf + $phoff + $j * $phentsize
        [pscustomobject]@{ Offset = [long][BitConverter]::ToUInt64($Self, $o + 8); FileSize = [long][BitConverter]::ToUInt64($Self, $o + 0x20) }
    })
    $size = $headEnd
    foreach ($p in $ph) { if ($p.FileSize -gt 0 -and $p.Offset + $p.FileSize -gt $size) { $size = $p.Offset + $p.FileSize } }
    if ($size -gt 512MB) { throw 'the ELF would be implausibly large' }
    $out = New-Object byte[] $size
    [Buffer]::BlockCopy($Self, $elf, $out, 0, [int]$headEnd)
    $elfEnd = -1; $selfEnd = -1   # of the data segment that ends last in the SELF
    for ($i = 0; $i -lt $count; $i++) {
        $e = 0x20 + 0x20 * $i
        $flags = [BitConverter]::ToUInt64($Self, $e)
        if (-not ($flags -band 0x800)) { continue }   # signature and digest tables, not part of the image
        if ($flags -band 0xA) { throw "this dump's eboot.bin is still encrypted or compressed (segment $i, flags 0x$($flags.ToString('X'))); dump it decrypted" }
        $idx = [int]($flags -shr 20)
        if ($idx -ge $phnum) { throw "segment $i names program header $idx of $phnum" }
        $off = [long][BitConverter]::ToUInt64($Self, $e + 8)
        $len = [Math]::Min($ph[$idx].FileSize, [long][BitConverter]::ToUInt64($Self, $e + 0x18))
        if ($len -le 0) { continue }
        if ($off + $len -gt $Self.Length) { throw "segment $i is outside the file" }
        [Buffer]::BlockCopy($Self, [int]$off, $out, [int]$ph[$idx].Offset, [int]$len)
        if ($off + $len -gt $selfEnd) { $elfEnd = $ph[$idx].Offset + $len; $selfEnd = $off + $len }
    }
    $tail = [Math]::Min($size - $elfEnd, $Self.Length - $selfEnd)
    if ($elfEnd -ge 0 -and $tail -gt 0) { [Buffer]::BlockCopy($Self, [int]$selfEnd, $out, [int]$elfEnd, [int]$tail) }
    , $out
}

# The registry entry the pins come from.
$entry = $null; $registryNote = ''
try { $reg = Get-D1BuildRegistry; $entry = $reg.Entry; if ($null -eq $entry) { $registryNote = "the build registry has no build '$($reg.Build)'" } }
catch { $registryNote = $_.Exception.Message }
$game = Try-Path 'Game'
# A split dump (a base folder and its update/patch folder) is read as the console shipped it: the update's eboot.bin and
# param.sfo (the update has the final executable), the base's packages; the emulator is pointed at the base. See Resolve-D1Dump.
$dump = if ($game -and (Test-Path -LiteralPath $game -PathType Container)) { Resolve-D1Dump $game } else { $null }
$baseDir = if ($dump -and $dump.Base) { $dump.Base } else { $game }
$ebootDir = if ($dump -and $dump.EbootDir) { $dump.EbootDir } else { $game }
$manifestPath = try { Get-D1ManifestPath } catch { $null }
$elfPath = Try-Path 'Elf'
$serverBin = Try-Path 'ServerBin'

# -- -RenameUpdate ----------------------------------------------------------------------------------
if ($RenameUpdate) {
    $why = $null
    if (-not $dump -or $dump.Kind -ne 'split') { $why = 'D1_GAME is not a split dump (a base folder with its update folder beside it)' }
    elseif ($dump.Conventional) { $why = 'the update folder already has a name the emulator overlays; nothing to rename' }
    elseif (-not (Test-Path -LiteralPath $dump.Base -PathType Container) -or -not (Test-Path -LiteralPath $dump.Update -PathType Container)) { $why = 'the base or the update folder is missing' }
    else {
        $newName = "$(Split-Path $dump.Base -Leaf)-UPDATE"
        $target = Join-Path (Split-Path $dump.Base -Parent) $newName
        if (Test-Path -LiteralPath $target) { $why = "'$target' already exists; move it away first" }
    }
    if ($why) { [Console]::Error.WriteLine("d1-tester-setup -RenameUpdate: $why"); exit 1 }
    try { Rename-Item -LiteralPath $dump.Update -NewName $newName -ErrorAction Stop }
    catch { [Console]::Error.WriteLine("d1-tester-setup -RenameUpdate: could not rename '$($dump.Update)': $($_.Exception.Message)"); exit 1 }
    [Console]::Error.WriteLine("d1-tester-setup -RenameUpdate: renamed '$($dump.Update)' to '$newName'")
    # The saved game folder may have been the update folder itself: it no longer exists, so point it at the base
    # (the emulator is pointed at the base anyway). Only the value of "game" changes; the rest of the file stays as it was.
    $norm = { param($x) [IO.Path]::GetFullPath([string]$x).TrimEnd('\', '/') }
    $gameRef = $null
    try { $gameRef = Resolve-D1Path 'Game' } catch { }
    if ($gameRef -and $gameRef.Path -and (& $norm $gameRef.Path) -ieq (& $norm $dump.Update)) {
        if ($gameRef.Source -eq 'env') {
            [Console]::Error.WriteLine("d1-tester-setup -RenameUpdate: D1_GAME still names the old update folder; set D1_GAME to '$($dump.Base)' (the base folder), or to the folder holding both.")
        } elseif ($gameRef.Source -eq 'config') {
            $cfg = Get-D1PathConfigFile
            $raw = [IO.File]::ReadAllText($cfg)
            $bom = ([IO.File]::ReadAllBytes($cfg) | Select-Object -First 3) -join ',' -eq '239,187,191'
            $new = ConvertTo-Json -InputObject ($dump.Base -replace '\\', '/') -Compress
            $re = [regex]'("game"\s*:\s*)"(?:[^"\\]|\\.)*"'
            if ($re.IsMatch($raw)) {
                $raw = $re.Replace($raw, [Text.RegularExpressions.MatchEvaluator]{ param($m) $m.Groups[1].Value + $new }, 1)
                [IO.File]::WriteAllText($cfg, $raw, [Text.UTF8Encoding]::new($bom))
                [Console]::Error.WriteLine("d1-tester-setup -RenameUpdate: the saved game folder now names the base folder '$($dump.Base)'")
            }
        }
    }
    exit 0
}

# -- -MakeManifest ----------------------------------------------------------------------------------
if ($MakeManifest) {
    $fail = $null
    if (-not $game) { $fail = 'D1_GAME is not set' }
    elseif (-not $entry) { $fail = "no build pins ($registryNote)" }
    elseif (-not $entry.manifest_sha256) { $fail = 'the registry has no manifest pin for this build' }
    elseif (-not (Test-Path -LiteralPath (Join-Path $baseDir 'packages') -PathType Container)) { $fail = "no packages folder in D1_GAME: $(Join-Path $baseDir 'packages')" }
    elseif (-not $manifestPath -or -not $elfPath) { $fail = 'D1_MANIFEST is not set and there is no D1_ROOT to default below' }
    $pkg = if ($PkgExe) { $PkgExe } elseif ($serverBin) { Join-Path $serverBin "d1-pkg$Exe" } else { $null }
    if (-not $fail -and (-not $pkg -or -not (Test-Path -LiteralPath $pkg -PathType Leaf))) { $fail = "d1-pkg not found ($pkg): set D1_SERVER_BIN to the prebuilt servers" }
    if (-not $fail -and -not $entry.eboot_sha256) { $fail = 'the registry has no eboot pin for this build' }
    if (-not $fail -and -not (Test-Path -LiteralPath (Join-Path $ebootDir 'eboot.bin') -PathType Leaf)) { $fail = "missing $(Join-Path $ebootDir 'eboot.bin')" }
    if ($fail) { [Console]::Error.WriteLine("d1-tester-setup -MakeManifest: $fail"); exit 1 }
    # The plain ELF first (no tools needed), checked against the registry's eboot pin.
    New-Item -ItemType Directory -Force (Split-Path $elfPath -Parent) | Out-Null
    $elfTmp = "$elfPath.new"
    Remove-Item -LiteralPath $elfTmp -Force -ErrorAction SilentlyContinue
    try {
        $srcEboot = Join-Path $ebootDir 'eboot.bin'
        if ((Get-Item -LiteralPath $srcEboot).Length -eq $entry.eboot_bytes -and (Get-Sha $srcEboot) -eq $entry.eboot_sha256) {
            # The dump's eboot.bin is already the plain ELF of the supported build: copy it, no unwrapping.
            Copy-Item -LiteralPath $srcEboot -Destination $elfTmp -Force
            $elfBytes = [IO.File]::ReadAllBytes($elfTmp)
        } else {
            $elfBytes = Convert-D1SelfToElf ([IO.File]::ReadAllBytes($srcEboot))
            [IO.File]::WriteAllBytes($elfTmp, $elfBytes)
        }
        $elfOk = $elfBytes.Length -eq $entry.eboot_bytes -and (Get-Sha $elfTmp) -eq $entry.eboot_sha256
        $elfWhy = 'the unwrapped ELF does not match the pin (a different build, or a dump that is not the final 56578 eboot)'
    } catch { $elfOk = $false; $elfWhy = $_.Exception.Message }
    if (-not $elfOk) {
        Remove-Item -LiteralPath $elfTmp -Force -ErrorAction SilentlyContinue
        [Console]::Error.WriteLine("d1-tester-setup -MakeManifest: refused: $elfWhy; no ELF was written")
        exit 2
    }
    Move-Item -LiteralPath $elfTmp -Destination $elfPath -Force
    [Console]::Error.WriteLine("d1-tester-setup -MakeManifest: wrote $elfPath (pin ok)")
    New-Item -ItemType Directory -Force (Split-Path $manifestPath -Parent) | Out-Null
    $tmp = "$manifestPath.new"
    Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue
    # A split dump: base first, update second (the update's package wins a name clash).
    $pkgDirs = @('--dir', (Join-Path $baseDir 'packages'))
    if ($dump -and $dump.Kind -eq 'split' -and $dump.Update -and (Test-Path -LiteralPath (Join-Path $dump.Update 'packages') -PathType Container)) { $pkgDirs += @('--dir', (Join-Path $dump.Update 'packages')) }
    & $pkg @pkgDirs manifest --allow-overflow -o $tmp | ForEach-Object { [Console]::Error.WriteLine($_) }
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

# Which title and update the dump is (param.sfo), so a wrong region or update is named, not just a failed pin.
$sfoPath = if ($haveGame) { Join-Path $ebootDir 'sce_sys/param.sfo' } else { $null }
$dumpMismatch = if ($sfoPath -and (Test-Path -LiteralPath $sfoPath -PathType Leaf)) { Get-D1DumpMismatch $sfoPath $entry } else { $null }
$regionNote = if ($sfoPath -and (Test-Path -LiteralPath $sfoPath -PathType Leaf)) { Get-D1RegionNote $sfoPath $entry } else { $null }

if (-not $entry) { Add-Check 'eboot_pin' $false $(if ($registryNote) { $registryNote } else { 'no build registry entry' }) 'Use the repository as released: ps4/capture-rig/builds.json holds the pins.' }
elseif (-not $haveGame) { Add-Check 'eboot_pin' $false 'no D1_GAME folder to read eboot.bin from' $setGame }
else {
    $eboot = Join-Path $ebootDir 'eboot.bin'
    if (-not (Test-Path -LiteralPath $eboot -PathType Leaf)) { Add-Check 'eboot_pin' $false "missing $eboot" 'Dump your own copy of the game from your PS4; eboot.bin must sit directly in the D1_GAME folder.' }
    else {
        $len = (Get-Item -LiteralPath $eboot).Length
        $sha = Get-Sha $eboot
        $isSelf = $len -eq $entry.launch_bytes -and $sha -eq $entry.launch_sha256
        $isElf = [bool]$entry.eboot_sha256 -and $len -eq $entry.eboot_bytes -and $sha -eq $entry.eboot_sha256
        $ok = $isSelf -or $isElf
        Add-Check 'eboot_pin' $ok $(if ($ok) { "build $($reg.Build) ($($entry.build_label)): $len bytes, pin ok$(if ($isElf -and -not $isSelf) { ' (already a plain ELF)' })$(if ($dump -and $dump.Kind -eq 'split') { ' (the update folder''s executable)' })" } else { "not build $($reg.Build)'s pinned image: $len bytes, sha256 $sha (expected $($entry.launch_bytes) bytes, $($entry.launch_sha256))$(if ($dumpMismatch) { "; $($dumpMismatch.Hint)" } elseif ($regionNote) { "; $regionNote" })" }) `
            "Only the Destiny 1 PS4 executable of build $($entry.build_label)$(if ($entry.package_version) { " (package version $($entry.package_version))" }) is supported. Update the game on your console to the final version and dump it again."
    }
}

$sfo = $sfoPath
if ($sfo -and (Test-Path -LiteralPath $sfo -PathType Leaf)) {
    if ($dump -and $dump.Kind -eq 'update-only') { Add-Check 'param_sfo' $false $dump.Error 'Point D1_GAME at the base dump folder (or at the folder holding both); keep the update next to it named <base folder>-UPDATE.' }
    elseif ($dumpMismatch) { Add-Check 'param_sfo' $false $dumpMismatch.Detail $dumpMismatch.Fix }
    else {
        $si = Read-D1Sfo $sfo
        $splitNote = if ($dump -and $dump.Kind -eq 'split') { $(if ($dump.Note) { "; split dump: $($dump.Note)" } else { '; split dump: base and update folders, the emulator overlays the update' }) } else { '' }
        # A split dump whose update folder is not named as an overlay fails: the emulator would run the base without its update.
        $splitOk = -not ($dump -and $dump.Kind -eq 'split' -and -not $dump.Conventional)
        Add-Check 'param_sfo' $splitOk "$sfo ($($si.TitleId), update $(Get-D1UpdateLevel $si))$splitNote" $(if ($dump -and $dump.Fix) { "$($dump.Fix -replace '; nothing was renamed for you\.', '.') Run Set up again after, or press Rename update folder (d1-tester-setup.ps1 -RenameUpdate)." } else { '' })
    }
}
else { Add-Check 'param_sfo' $false $(if ($sfo) { "missing $sfo" } else { 'no D1_GAME folder' }) 'The dump must include its sce_sys folder (sce_sys\param.sfo) beside eboot.bin.' }

$pkgDir = if ($haveGame) { Join-Path $baseDir 'packages' } else { $null }
$pkgs = @(if ($pkgDir -and (Test-Path -LiteralPath $pkgDir -PathType Container)) { Get-ChildItem -LiteralPath $pkgDir -Filter '*.pkg' -File -ErrorAction SilentlyContinue })
$updPkgDir = if ($haveGame -and $dump -and $dump.Kind -eq 'split' -and $dump.Update) { Join-Path $dump.Update 'packages' } else { $null }
$updPkgs = @(if ($updPkgDir -and (Test-Path -LiteralPath $updPkgDir -PathType Container)) { Get-ChildItem -LiteralPath $updPkgDir -Filter '*.pkg' -File -ErrorAction SilentlyContinue })
Add-Check 'packages' (($pkgs.Count + $updPkgs.Count) -gt 0) $(if ($updPkgDir -and ($pkgs.Count -or $updPkgs.Count)) { "$($pkgs.Count) in base + $($updPkgs.Count) in update (split dump; $pkgDir$(if ($updPkgs.Count) { " and $updPkgDir" }))" } elseif ($pkgs.Count) { "$($pkgs.Count) package file(s) in $pkgDir" } elseif ($pkgDir) { "no .pkg files in $pkgDir" } else { 'no D1_GAME folder' }) `
    'The dump must include its packages folder (the game''s .pkg content files) beside eboot.bin.'

# sku_config.txt is a small signed binary file despite its name. A text-mode (ASCII) FTP copy turns every LF byte into CR LF,
# one extra byte per LF, and the game then ends itself at its signature check. A warning only: a valid file can match by chance
# (about 1 in 256 with a single LF), so this row never blocks a start. No row when the file is absent, unreadable, over 64 KB, or fine.
# The copy the game uses: the update folder's when it has one, else the base folder's. Bytes are read, never text.
function Test-D1TextModeCopy([string]$Path) {
    $bytes = [IO.File]::ReadAllBytes($Path)
    $lf = 0
    for ($i = 0; $i -lt $bytes.Length; $i++) {
        if ($bytes[$i] -eq 0x0A) {
            if ($i -eq 0 -or $bytes[$i - 1] -ne 0x0D) { return 0 }
            $lf++
        }
    }
    $lf
}
if ($haveGame) {
    $skuPath = $null
    foreach ($dir in @($(if ($dump -and $dump.Kind -eq 'split' -and $dump.Update) { $dump.Update }), $baseDir)) {
        if ($dir -and (Test-Path -LiteralPath (Join-Path $dir 'sku_config.txt') -PathType Leaf)) { $skuPath = Join-Path $dir 'sku_config.txt'; break }
    }
    if ($skuPath) {
        try {
            if ((Get-Item -LiteralPath $skuPath).Length -le 65536) {
                $skuLf = Test-D1TextModeCopy $skuPath
                if ($skuLf -gt 0) {
                    Add-Check 'sku_config' $false "$skuPath has $skuLf line-feed byte(s), each after a carriage return" `
                        'sku_config.txt looks changed by a text-mode copy (FTP programs do this to .txt files). If the game closes right after it starts, copy sku_config.txt again with the transfer type set to Binary.'
                }
            }
        } catch { }
    }
}

# -- the served manifest ----------------------------------------------------------------------------
# Hosted servers need neither the served manifest nor the plain ELF: the hosted servers hold their own game data.
if (-not $Hosted) {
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

$efix = 'Run Prepare game data (tools\ps4_setup\d1-tester-setup.ps1 -MakeManifest): it unwraps your eboot.bin to the plain ELF the servers read.'
if (-not $entry -or -not $entry.eboot_sha256) { Add-Check 'eboot_elf' $false 'no eboot pin in the build registry' 'Use the repository as released.' }
elseif (-not $elfPath) { Add-Check 'eboot_elf' $false 'D1_EBOOT is not set and there is no D1_ROOT to default below' 'Set D1_EBOOT (or D1_MANIFEST) to where the files should live, then run -MakeManifest.' }
elseif (-not (Test-Path -LiteralPath $elfPath -PathType Leaf)) { Add-Check 'eboot_elf' $false "missing $elfPath" $efix }
else {
    $len = (Get-Item -LiteralPath $elfPath).Length
    $sha = Get-Sha $elfPath
    $ok = $sha -eq $entry.eboot_sha256 -and $len -eq $entry.eboot_bytes
    Add-Check 'eboot_elf' $ok $(if ($ok) { "$elfPath, pin ok ($len bytes)" } else { "$elfPath is not the pinned ELF ($len bytes, sha256 $sha)" }) $efix
}
}

# -- the emulator and the servers ---------------------------------------------------------------------
$emuDir = Try-Path 'ShadPS4'
$emuExe = if ($emuDir) { Join-Path $emuDir "shadPS4$Exe" } else { $null }
Add-Check 'emulator' ([bool]$emuExe -and (Test-Path -LiteralPath $emuExe -PathType Leaf)) $(if ($emuExe) { $emuExe } else { 'D1_SHADPS4 is not set' }) `
    'Unpack the release''s emulator folder and set D1_SHADPS4 (or "shadps4" in paths.json) to the folder holding shadPS4.exe.'

# The emulator's settings (network and the local shadNet on): tester mode writes them into user\config.json at
# every session start; an absent file is fine, it is created then. Read only here.
$cfgFix = 'Start a session once: tester mode writes these settings (shadps4-config.d1.json) into the emulator''s user\config.json before it starts.'
if (-not $emuDir) { Add-Check 'emulator_config' $false 'D1_SHADPS4 is not set' 'Set D1_SHADPS4 first.' }
else {
    $cfgPath = Join-Path (Join-Path $emuDir 'user') 'config.json'
    if (-not (Test-Path -LiteralPath $cfgPath -PathType Leaf)) { Add-Check 'emulator_config' $true "no $cfgPath yet: it is created, with these settings, at the first start" }
    else {
        try {
            $diff = @(Get-D1EmulatorConfigDiff $cfgPath)
            Add-Check 'emulator_config' ($diff.Count -eq 0) $(if ($diff.Count) { "$cfgPath differs from shadps4-config.d1.json in: $($diff -join ', ')" } else { "$cfgPath has the settings" }) $cfgFix
        } catch { Add-Check 'emulator_config' $false "could not read ${cfgPath}: $($_.Exception.Message)" 'Fix or remove the emulator''s user\config.json (it must be a JSON object).' }
    }
}

# Hosted servers: no local servers run, only d1-relay.exe, which carries the game's traffic to the hosted servers.
if ($Hosted) {
    $relayExe = if ($serverBin) { Join-Path $serverBin "d1-relay$Exe" } else { $null }
    $relayFix = 'Use the release folder unchanged: its server folder holds d1-relay.exe (set D1_SERVER_BIN, or "server_bin" in paths.json, to it).'
    if (-not $serverBin) { Add-Check 'relay' $false 'D1_SERVER_BIN is not set' $relayFix }
    elseif (-not (Test-Path -LiteralPath $relayExe -PathType Leaf)) { Add-Check 'relay' $false "missing $relayExe" $relayFix }
    else { Add-Check 'relay' $true $relayExe }
}
elseif (-not $serverBin) { Add-Check 'servers' $false 'D1_SERVER_BIN is not set' 'Unpack the release''s server folder and set D1_SERVER_BIN (or "server_bin" in paths.json) to it.' }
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
    if (-not ($nic -and ($nic.ComponentID -eq '*msloop' -or $nic.InterfaceDescription -like 'Microsoft KM-TEST Loopback Adapter*'))) { $p.Add("lab address $LabIp on the virtual KM-TEST adapter") }
    if ($labAddr -and @(Get-NetRoute -InterfaceIndex $labAddr.InterfaceIndex -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue).Count) { $p.Add('lab adapter has no default route') }
    if ($blocks.Count) {
        $ranges = @(foreach ($b in $blocks) { ($b | Get-NetFirewallAddressFilter).RemoteAddress }) | Sort-Object -Unique
        $expected = @('0.0.0.0-10.76.255.255', '10.78.0.0-255.255.255.255', '::-ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff') | Sort-Object
        if ((@($ranges) -join ',') -ne ($expected -join ',')) { $p.Add('emulator block covers everything except 10.77.0.0/24') }
    }
    # The release's servers: an enabled inbound Allow rule covering the lab address for each, and no Block rule.
    if ($serverBin -and (Test-Path -LiteralPath $serverBin -PathType Container)) {
        # d1-relay.exe is checked only when the folder has it (the lab's folder and releases before the hosted mode do not).
        # Hosted servers: only the relay runs, so only its rule is wanted.
        $programs = @(Get-D1ServerExesIn $serverBin | Where-Object { -not $Hosted -or $_ -eq 'd1-relay.exe' } | ForEach-Object { Join-Path (Get-Item -LiteralPath $serverBin).FullName $_ } | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf })
        foreach ($m in @(Get-D1ServerFirewallProblems @(Get-D1ServerFirewallRules $programs) $programs $LabIp)) { $p.Add($m) }
    }
    $hostsFile = Join-Path $PSScriptRoot 'd1-hosts.txt'
    $hostsText = Get-Content -LiteralPath "$env:SystemRoot\System32\drivers\etc\hosts" -ErrorAction SilentlyContinue
    $wanted = @(Get-Content -LiteralPath $hostsFile | Where-Object { $_ -match '^\s*127\.0\.0\.1\s+(\S+)' } | ForEach-Object { ($_ -split '\s+')[1] })
    $missing = @($wanted | Where-Object { $n = $_; -not ($hostsText | Where-Object { $_ -match "^\s*$([regex]::Escape($LabIp))\s+$([regex]::Escape($n))\s*$" }) })
    if ($missing.Count) { $p.Add("hosts redirects applied ($($missing.Count) of $($wanted.Count) missing)") }
    $p
}
$netFix = 'Run tools\ps4_setup\d1-lab-net.cmd as administrator (the launcher''s Set up network (administrator) button) again: it adds the lab adapter, the emulator''s firewall block, the hosts redirects and, when this release''s bin\servers folder exists, the allow rules for its servers (and removes the block rules Windows made when its prompt for them was cancelled). A Block rule you made yourself for a server must be removed by hand.'
# Hosted servers with an emulator that carries its own contained network (its exe holds D1_NET_CONTAINED): no network setup is needed, so
# no network check. An older emulator (and the local servers, always) still need the lab network. The exe is read once.
$needNetwork = -not $Hosted
if ($Hosted -and $emuExe -and (Test-Path -LiteralPath $emuExe -PathType Leaf)) {
    $needNetwork = try { -not (Test-D1ContainedCapable $emuExe) } catch { $true }
}
if ($needNetwork) {
    try {
        $netProblems = @(Get-NetworkProblems)
        Add-Check 'network' ($netProblems.Count -eq 0) $(if ($netProblems.Count) { "failing: $($netProblems -join '; ')" } else { "lab network ready ($LabIp, firewall block, hosts)" }) $netFix
    } catch { Add-Check 'network' $false "could not check: $($_.Exception.Message)" $netFix }
}

# -- report ---------------------------------------------------------------------------------------------
# -Json: first a line with where the servers run (hosted or local); the launcher shows the checks it is given after it.
if ($Json) { [ordered]@{ servers = $serversMode } | ConvertTo-Json -Compress }
elseif ($Hosted) { 'servers: hosted (the checks of the hosted servers)' }
foreach ($r in $results) {
    if ($Json) { $r | ConvertTo-Json -Compress }
    else {
        '{0,-4} {1,-10} {2}' -f $(if ($r.ok) { 'ok' } elseif ($r.check -eq 'sku_config') { 'WARN' } else { 'FAIL' }), $r.check, $r.detail
        if ($r.fix) { '     fix: ' + $r.fix }
    }
}
# -MakeManifest's exit code is its own job's (it only reaches here with the ELF and manifest written and
# pinned; refusals exit 2 and missing prerequisites exit 1 above): the summary may still show other failing
# checks (the network, say), which the Prepare step is not about.
# sku_config is a warning (a damaged-looking file can be valid by chance), so it alone never makes the exit code 1.
exit $(if ($MakeManifest) { 0 } elseif (@($results | Where-Object { -not $_.ok -and $_.check -ne 'sku_config' }).Count) { 1 } else { 0 })

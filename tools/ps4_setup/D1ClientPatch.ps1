# SPDX-License-Identifier: GPL-2.0-or-later
# D1ClientPatch.ps1 - makes a client patch's AppVer match the game's APP_VER. Dot-source it after D1Sfo.ps1.
#
# The emulator compares each <Metadata AppVer="..."> with the APP_VER of the param.sfo it loads and skips every
# "bytes" line of a Metadata whose AppVer differs. That param.sfo is the one at /app0/sce_sys: the update folder's when
# a base has a <base>-UPDATE (or -patch) folder beside it (fork src/core/file_sys/fs.cpp, update overlay first), else
# the base's. The shipped patches say AppVer="01.00" (the repack's APP_VER); an update's APP_VER is 01.33, so the
# patch would be skipped whole. This writes a copy with those AppVer values set to the game's APP_VER and changes
# nothing else (the file is edited as bytes, so encoding, comments, order and spacing stay). Only "01.00" entries are
# changed: the patches of another game build (AppVer="01.29") hold that build's addresses, so they must stay skipped.
$script:D1PatchAppVer = '01.00'   # the AppVer every build-56578 patch in ps4/patches carries

# Returns [pscustomobject]@{ Ok; Error; Path; Rewritten; AppVer; Changed; Message }. Path is the patch to pass with -p:
# the original when no entry needs changing, else the copy in $OutDir. Ok is $false when the patch or the
# param.sfo cannot be read (Error says which).
function Resolve-D1ClientPatch([string]$Patch, [string]$SfoPath, [string]$OutDir) {
    $r = [pscustomobject]@{ Ok = $false; Error = ''; Path = $Patch; Rewritten = $false; AppVer = $null; Changed = 0; Message = '' }
    $sfo = Read-D1Sfo $SfoPath
    if (-not $sfo.Ok) { $r.Error = "client patch not adjusted: $($sfo.Error)"; return $r }
    $ver = [string]$sfo.AppVer
    if ($ver -notmatch '^[0-9A-Za-z._-]{1,16}$') { $r.Error = 'client patch not adjusted: param.sfo has no usable APP_VER'; return $r }
    $r.AppVer = $ver
    # Resolve a relative path against the PowerShell location, as the emulator's -p argument always was.
    try { $bytes = [IO.File]::ReadAllBytes((Get-Item -LiteralPath $Patch -ErrorAction Stop).FullName) } catch { $r.Error = 'client patch not adjusted: the patch file cannot be read'; return $r }
    $latin1 = [Text.Encoding]::GetEncoding(28591)   # one char per byte: the edit cannot disturb the encoding
    $text = $latin1.GetString($bytes)
    $script:d1PatchChanged = 0
    $newText = [regex]::Replace($text, '(?s)<!--.*?-->|<Metadata\b[^>]*>', {
        param($m)
        if ($m.Value.StartsWith("<!--")) { return $m.Value }   # comments stay as they are
        [regex]::Replace($m.Value, '(\bAppVer\s*=\s*)(["''])([^"'']*)\2', {
            param($a)
            if ($a.Groups[3].Value -cne $script:D1PatchAppVer -or $ver -ceq $script:D1PatchAppVer) { return $a.Value }
            $script:d1PatchChanged++
            $a.Groups[1].Value + $a.Groups[2].Value + $ver + $a.Groups[2].Value
        })
    })
    $r.Changed = $script:d1PatchChanged
    $r.Ok = $true
    if ($r.Changed -eq 0) { $r.Message = "client patch: passed unchanged (no entry to adjust for the game's APP_VER $ver)"; return $r }
    $copy = Join-Path $OutDir ("client-patch-appver-$ver.xml")
    try { [IO.File]::WriteAllBytes($copy, $latin1.GetBytes($newText)) } catch { $r.Ok = $false; $r.Error = 'client patch not adjusted: the adjusted copy cannot be written'; return $r }
    $r.Path = $copy; $r.Rewritten = $true
    $r.Message = "client patch: AppVer set to $ver in $($r.Changed) Metadata entries (the game's APP_VER), copy passed to the emulator"
    $r
}

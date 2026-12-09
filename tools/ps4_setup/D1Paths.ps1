# SPDX-License-Identifier: GPL-2.0-or-later
# D1Paths.ps1 - the PowerShell twin of d1paths.py: where the local D1 lab files live.
# Resolution (first match wins): environment variable (D1_ROOT, D1_TOOLS, ...), then for a
# packaged tester release (RELEASE.txt beside Destiny.exe) the release's own bundled bin\shadPS4
# and bin\servers, then the same name lowercase without D1_ ("root", "tools", ...) in
# %APPDATA%\d1reimagined\paths.json (Windows) or ${XDG_CONFIG_HOME:-~/.config}/d1reimagined/paths.json
# (D1_PATHS_CONFIG overrides), then the default below. Nothing is resolved until asked, so a script
# whose parameters are all given never needs D1_ROOT.
#
#   Root         D1_ROOT         required unless every location used is set directly
#   Tools        D1_TOOLS        Root\tools
#   ShadPS4      D1_SHADPS4      Tools\shadPS4\0.19.0
#   LibOrbisPkg  D1_LIBORBISPKG  Tools\liborbispkg\0.2.245
#   ThirdParty   D1_THIRD_PARTY  Root\third-party (other people's code and data, read-only inputs)
#   Workspace    D1_WORKSPACE    Root\d1preservation-main
#   Staging      D1_STAGING      Workspace\cfw-staging
#   PkgDir       D1_PKG_DIR      Root\01.29\d1shad
#   Fixtures     D1_FIXTURES     this repository's ps4\fixtures\56578 (served characters, mission lists)
#   Game         D1_GAME         no default: a tester's own dump folder (eboot.bin, sce_sys\param.sfo, packages\).
#                                Setting it switches the scripts to tester mode.
#   ServerBin    D1_SERVER_BIN   no default: folder of prebuilt d1-responder, d1-activity-host, shadnet-server,
#                                d1-oracle and d1-pkg (.exe); when set, nothing runs cargo
#   Manifest     D1_MANIFEST     Root\manifests\later-56578-full_en.bin (the served manifest file)
#   Elf          D1_EBOOT        the plain ELF the servers read (key "eboot"): beside the manifest,
#                                later-56578-eboot.elf; tester mode writes it from Game\eboot.bin (d1-tester-setup.ps1 -MakeManifest)
#
# In a script body:        . "$PSScriptRoot/D1Paths.ps1"; Get-D1Path Workspace
# In a param() default:    [string]$Repo = (& "$PSScriptRoot/D1Paths.ps1" Workspace)
#   (param defaults run before the body, so they call this file instead of dot-sourcing it.)

$script:D1PathLocations = [ordered]@{
    Root        = @{ Key = 'root';        Parent = $null;       Below = $null }
    Tools       = @{ Key = 'tools';       Parent = 'Root';      Below = 'tools' }
    ShadPS4     = @{ Key = 'shadps4';     Parent = 'Tools';     Below = 'shadPS4\0.19.0' }
    LibOrbisPkg = @{ Key = 'liborbispkg'; Parent = 'Tools';     Below = 'liborbispkg\0.2.245' }
    ThirdParty  = @{ Key = 'third_party'; Parent = 'Root';      Below = 'third-party' }
    Workspace   = @{ Key = 'workspace';   Parent = 'Root';      Below = 'd1preservation-main' }
    Staging     = @{ Key = 'staging';     Parent = 'Workspace'; Below = 'cfw-staging' }
    PkgDir      = @{ Key = 'pkg_dir';     Parent = 'Root';      Below = '01.29\d1shad' }
    # 'Repo': below this repository (two folders up from tools/ps4_setup), not below the root.
    Fixtures    = @{ Key = 'fixtures';    Parent = 'Repo';      Below = 'ps4\fixtures\56578' }
    # No default and no D1_ROOT needed: unset means "not in use" (see Test-D1PathSet).
    Game        = @{ Key = 'game';        Parent = $null;       Below = $null; NoDefault = $true }
    ServerBin   = @{ Key = 'server_bin';  Parent = $null;       Below = $null; NoDefault = $true }
    Manifest    = @{ Key = 'manifest';    Parent = 'Root';      Below = 'manifests\later-56578-full_en.bin' }
    Elf         = @{ Key = 'eboot';       Parent = 'Manifest';  Below = 'later-56578-eboot.elf'; Sibling = $true }
}
$script:D1RepoRoot = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent

function Get-D1PathConfigFile {
    if ($env:D1_PATHS_CONFIG) { return $env:D1_PATHS_CONFIG }
    $isWin = ($PSVersionTable.PSEdition -eq 'Desktop') -or $IsWindows
    if ($isWin) {
        $base = if ($env:APPDATA) { $env:APPDATA } else { Join-Path $HOME 'AppData\Roaming' }
    } else {
        $base = if ($env:XDG_CONFIG_HOME) { $env:XDG_CONFIG_HOME } else { Join-Path $HOME '.config' }
    }
    Join-Path (Join-Path $base 'd1reimagined') 'paths.json'
}

function Get-D1ConfigDir { Split-Path ([IO.Path]::GetFullPath((Get-D1PathConfigFile))) -Parent }

function ConvertTo-D1CleanPath([string]$Value) {
    $Value = [Environment]::ExpandEnvironmentVariables($Value)
    if ($Value -eq '~' -or $Value -match '^~[\\/]') { $Value = $HOME + $Value.Substring(1) }
    $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Value)
}

function Resolve-D1Path {
    [CmdletBinding()]
    param([Parameter(Mandatory)][string]$Name)
    $entry = $null
    foreach ($k in $script:D1PathLocations.Keys) { if ($k -eq $Name) { $Name = $k; $entry = $script:D1PathLocations[$k] } }
    if (-not $entry) { throw "Unknown D1 location '$Name' (known: $($script:D1PathLocations.Keys -join ', '))." }
    $envName = 'D1_' + $entry.Key.ToUpperInvariant()
    $value = [Environment]::GetEnvironmentVariable($envName)
    if ($value) { return [pscustomobject]@{ Name = $Name; Variable = $envName; Source = 'env'; Path = (ConvertTo-D1CleanPath $value) } }
    # A packaged tester release (RELEASE.txt beside Destiny.exe) carries its own bundled emulator and servers;
    # prefer them over stale paths recorded in paths.json by an earlier release.
    if (Test-D1Release) {
        if ($Name -eq 'ShadPS4') {
            $cand = Join-Path $script:D1RepoRoot 'bin\shadPS4'
            $exe = if (($PSVersionTable.PSEdition -eq 'Desktop') -or $IsWindows) { 'shadPS4.exe' } else { 'shadPS4' }
            if (Test-Path -LiteralPath (Join-Path $cand $exe) -PathType Leaf) {
                return [pscustomobject]@{ Name = $Name; Variable = $envName; Source = 'release'; Path = $cand }
            }
        }
        if ($Name -eq 'ServerBin') {
            $cand = Join-Path $script:D1RepoRoot 'bin\servers'
            if (Test-Path -LiteralPath $cand -PathType Container) {
                return [pscustomobject]@{ Name = $Name; Variable = $envName; Source = 'release'; Path = $cand }
            }
        }
    }
    $file = Get-D1PathConfigFile
    if (Test-Path -LiteralPath $file -PathType Leaf) {
        try { $config = Get-Content -LiteralPath $file -Raw | ConvertFrom-Json -ErrorAction Stop }
        catch { throw "D1Paths: cannot read ${file}: $($_.Exception.Message)" }
        $value = $config.($entry.Key)
        if ($value) { return [pscustomobject]@{ Name = $Name; Variable = $envName; Source = 'config'; Path = (ConvertTo-D1CleanPath $value) } }
    }
    if ($entry.Parent -eq 'Repo') {
        return [pscustomobject]@{ Name = $Name; Variable = $envName; Source = 'default'; Path = (Join-Path $script:D1RepoRoot $entry.Below) }
    }
    if ($entry.NoDefault) {
        throw "D1Paths: $Name is not set. Set the environment variable $envName or the '$($entry.Key)' key in $file."
    }
    if (-not $entry.Parent) {
        $others = @($script:D1PathLocations.Values | Where-Object { $_.Parent -or $_.NoDefault } | ForEach-Object { 'D1_' + $_.Key.ToUpperInvariant() }) -join ', '
        throw ("D1Paths: the D1 root folder is not set. Either set the environment variable D1_ROOT " +
            "(e.g. D1_ROOT=D:\Games\D1), or create $file containing {`"root`": `"D:/Games/D1`"} " +
            "(see tools/ps4_setup/paths.example.json). Individual locations can be set the same way: $others.")
    }
    if ($entry.Sibling) {
        $dir = Split-Path (Get-D1ManifestPath) -Parent
        return [pscustomobject]@{ Name = $Name; Variable = $envName; Source = 'default'; Path = (Join-Path $dir $entry.Below) }
    }
    # Tester mode (D1_GAME set, no lab workspace): runs write their folders beside paths.json, not below a
    # D1_ROOT the tester does not have.
    if ($Name -eq 'Staging' -and (Test-D1PathSet Game) -and -not (Test-D1PathSet Workspace)) {
        return [pscustomobject]@{ Name = $Name; Variable = $envName; Source = 'default'; Path = (Join-Path (Get-D1ConfigDir) 'staging') }
    }
    $parent = (Resolve-D1Path $entry.Parent).Path
    [pscustomobject]@{ Name = $Name; Variable = $envName; Source = 'default'; Path = (Join-Path $parent $entry.Below) }
}

function Get-D1Path {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory, Position = 0)]
        [ValidateSet('Root', 'Tools', 'ShadPS4', 'LibOrbisPkg', 'ThirdParty', 'Workspace', 'Staging', 'PkgDir', 'Fixtures', 'Game', 'ServerBin', 'Manifest', 'Elf')]
        [string]$Name,
        # Optional path below the location, e.g. Get-D1Path Tools 'd1-pad.ps1'.
        [Parameter(Position = 1)][string]$ChildPath
    )
    $p = (Resolve-D1Path $Name).Path
    if ($ChildPath) { Join-Path $p $ChildPath } else { $p }
}

# True when a location is set (env or paths.json) or has a default; never throws. Use it for the
# no-default locations: `if (Test-D1PathSet Game) { ...tester mode... }`.
function Test-D1PathSet {
    [CmdletBinding()]
    param([Parameter(Mandatory, Position = 0)][string]$Name)
    try { $null = Resolve-D1Path $Name; $true } catch { $false }
}

# Tester mode: D1_GAME resolves, so the tester's own dump, the repository's build registry and (when set)
# the prebuilt servers stand in for the lab workspace. The lab layout (no D1_GAME) is unchanged.
function Test-D1TesterMode { Test-D1PathSet Game }

# Do these scripts run from a tester release? The release script writes RELEASE.txt at the release's root (beside Destiny.exe),
# which a source checkout does not have. A fresh release with no game chosen yet is hosted already.
function Test-D1Release { Test-Path -LiteralPath (Join-Path $script:D1RepoRoot 'RELEASE.txt') -PathType Leaf }

# Where the servers run (rule A of the hosted-servers setup, the same on the launcher's side): $Setting is launcher.env's
# D1_SERVERS ('' when absent or empty). local or hosted if it says so; otherwise hosted when tester mode is on and local when
# it is off and the scripts do not run from a release. An ambient D1_SERVERS in the environment is never read here: the caller passes the settings file's value.
function Resolve-D1ServersMode([string]$Setting = '') {
    $s = if ($Setting) { $Setting.Trim().ToLowerInvariant() } else { '' }
    if ($s -eq '') { return $(if ((Test-D1TesterMode) -or (Test-D1Release)) { 'hosted' } else { 'local' }) }
    if ($s -in 'local', 'hosted') { return $s }
    throw "D1_SERVERS must be local or hosted (launcher.env says '$Setting')."
}
# D1_SERVERS from a launcher.env file ('' when the file or the line is missing; the last line wins), read as tolerantly
# as Start-D1Session.ps1 reads it (a BOM, blanks around the key and the value).
function Read-D1LauncherServers([string]$File) {
    if (-not $File -or -not (Test-Path -LiteralPath $File -PathType Leaf)) { return '' }
    $value = ''
    foreach ($raw in ([IO.File]::ReadAllText($File).TrimStart([char]0xFEFF) -split "`r?`n")) {
        if ($raw.Trim() -match '^D1_SERVERS\s*=\s*(.*?)\s*$') { $value = $Matches[1] }
    }
    $value
}

# A form of $Path that is ASCII only, or $null. The emulator reads D1_NET_HOSTS through the narrow getenv (the ANSI code page), which
# cannot carry every character of a path (a Cyrillic folder name on a Western Windows): the path itself when it is ASCII, else the
# file's 8.3 short name when that is ASCII, else $null.
function Get-D1AsciiPath([string]$Path) {
    if ($Path -cnotmatch '[^\x00-\x7F]') { return $Path }
    try {
        $fso = New-Object -ComObject Scripting.FileSystemObject
        $short = $fso.GetFile($Path).ShortPath
        if ($short -and $short -cnotmatch '[^\x00-\x7F]') { return $short }
    } catch { }
    $null
}

# Does the emulator exe support the contained network (the emulator's D1_NET_CONTAINED)? True when the ASCII string
# D1_NET_CONTAINED (or the name given as $Needle, e.g. D1_NET_LOW_PORT_OFFSET) is in the exe's bytes. The exe is about 100 MB:
# it is streamed in 4 MB blocks (each decoded as Latin-1, one char per byte, and searched natively); the last name-length - 1
# bytes of a block are kept so a name across a block edge is found.
function Test-D1ContainedCapable([string]$ExePath, [string]$Needle = 'D1_NET_CONTAINED') {
    $needle = $Needle
    $keep = $needle.Length - 1
    $block = 4MB
    $fs = [IO.File]::Open($ExePath, [IO.FileMode]::Open, [IO.FileAccess]::Read, ([IO.FileShare]::ReadWrite -bor [IO.FileShare]::Delete))
    try {
        $buf = New-Object byte[] ($block + $keep)
        $latin1 = [Text.Encoding]::GetEncoding(28591)
        $have = 0
        while (($n = $fs.Read($buf, $have, $block)) -gt 0) {
            $total = $have + $n
            if ($latin1.GetString($buf, 0, $total).Contains($needle)) { return $true }
            $have = [Math]::Min($keep, $total)
            [Buffer]::BlockCopy($buf, $total - $have, $buf, 0, $have)
        }
    } finally { $fs.Dispose() }
    $false
}

# The build registry: { Path; Registry }. Lab: WORKSPACE\capture-rig\builds.json. Tester mode (or a lab without
# one): this repository's ps4\capture-rig\builds.json; D1_BUILDS names another file in tester mode only.
function Get-D1BuildRegistry {
    $path = $null
    if ((Test-D1TesterMode) -and $env:D1_BUILDS) { $path = $env:D1_BUILDS }
    else {
        try { $w = Join-Path (Get-D1Path Workspace) 'capture-rig\builds.json'; if (Test-Path -LiteralPath $w -PathType Leaf) { $path = $w } } catch { }
        if (-not $path) { $path = Join-Path $script:D1RepoRoot 'ps4\capture-rig\builds.json' }
    }
    if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { throw "D1Paths: no build registry at $path" }
    $registry = Get-Content -LiteralPath $path -Raw | ConvertFrom-Json
    $id = if ($env:D1_BUILD) { $env:D1_BUILD } else { $registry.default }
    [pscustomobject]@{ Path = (Get-Item -LiteralPath $path).FullName; Registry = $registry; Build = $id; Entry = $registry.builds.$id }
}

# The folder of prebuilt servers (D1_SERVER_BIN), or $null: when set, nothing runs cargo.
function Get-D1ServerBin { if (Test-D1PathSet ServerBin) { Get-D1Path ServerBin } else { $null } }

# The manifest file location: D1_MANIFEST, else Root\manifests\... ; without a root (tester mode) the same file
# name in a manifests folder beside paths.json.
function Get-D1ManifestPath {
    try { Get-D1Path Manifest }
    catch {
        if (Test-D1TesterMode) { Join-Path (Join-Path (Get-D1ConfigDir) 'manifests') 'later-56578-full_en.bin' } else { throw }
    }
}

# The emulator settings tester mode needs (tools/ps4_setup/shadps4-config.d1.json: the fork's d1/config.d1.json).
# A stock shadPS4 has the network and the local shadNet off. Schema: the fork's src/core/emulator_settings.h,
# NetworkSettings (connected_to_network, shad_net_enabled, shadnet_server, shadnet_webapi_server, enable_upnp)
# lives in the "Network" section; EmulatorSettings::Load() only migrates those keys from "General" when "Network"
# lacks them, and Save() writes the full "Network" section and erases them from "General". So the keys are read
# and written under Network, and stale General copies are removed.
$script:D1NetworkKeys = @('connected_to_network', 'shad_net_enabled', 'shadnet_server', 'shadnet_webapi_server', 'enable_upnp')

# The settings that differ in the config file, as "Section.key" strings (an empty array when all are right).
function Get-D1EmulatorConfigDiff([string]$ConfigPath, [string]$TemplatePath = (Join-Path $PSScriptRoot 'shadps4-config.d1.json')) {
    $want = Get-Content -LiteralPath $TemplatePath -Raw | ConvertFrom-Json
    $have = Get-Content -LiteralPath $ConfigPath -Raw | ConvertFrom-Json
    foreach ($sec in $want.PSObject.Properties) {
        foreach ($k in $sec.Value.PSObject.Properties) {
            $cur = if ($have.PSObject.Properties[$sec.Name] -and $have.($sec.Name) -is [pscustomobject]) { $have.($sec.Name).PSObject.Properties[$k.Name] } else { $null }
            if (-not $cur -or $cur.Value -ne $k.Value) { "$($sec.Name).$($k.Name)" }
        }
    }
}

# Tester mode only (callers check): set exactly those settings in <ShadPS4>\user\config.json. A missing file or
# folder is created with just these keys; an existing file keeps every other key and value (the launcher's video
# size and window choices), except that the five network keys are removed from "General" where an older file
# kept them (the emulator's own Save() does the same). Returns 'created', 'updated' or 'unchanged'. A file that is
# not a JSON object is an error and is left alone.
function Update-D1EmulatorConfig([string]$ConfigPath, [string]$TemplatePath = (Join-Path $PSScriptRoot 'shadps4-config.d1.json')) {
    $want = Get-Content -LiteralPath $TemplatePath -Raw | ConvertFrom-Json
    $exists = Test-Path -LiteralPath $ConfigPath -PathType Leaf
    if ($exists) {
        $text = Get-Content -LiteralPath $ConfigPath -Raw
        try { $have = $text | ConvertFrom-Json -ErrorAction Stop } catch { throw "D1Paths: $ConfigPath is not valid JSON ($($_.Exception.Message)); not changed" }
        if ($have -isnot [pscustomobject]) { throw "D1Paths: $ConfigPath is not a JSON object; not changed" }
    } else { $have = [pscustomobject]@{} }
    $changed = $false
    foreach ($sec in $want.PSObject.Properties) {
        if (-not $have.PSObject.Properties[$sec.Name] -or $have.($sec.Name) -isnot [pscustomobject]) {
            $have | Add-Member -NotePropertyName $sec.Name -NotePropertyValue ([pscustomobject]@{}) -Force; $changed = $true
        }
        foreach ($k in $sec.Value.PSObject.Properties) {
            $cur = $have.($sec.Name).PSObject.Properties[$k.Name]
            if (-not $cur -or $cur.Value -ne $k.Value) { $have.($sec.Name) | Add-Member -NotePropertyName $k.Name -NotePropertyValue $k.Value -Force; $changed = $true }
        }
    }
    $general = $have.PSObject.Properties['General']
    if ($general -and $general.Value -is [pscustomobject]) {
        foreach ($k in $script:D1NetworkKeys) {
            if ($general.Value.PSObject.Properties[$k]) { $general.Value.PSObject.Properties.Remove($k); $changed = $true }
        }
    }
    if (-not $changed) { return 'unchanged' }
    New-Item -ItemType Directory -Force (Split-Path $ConfigPath -Parent) | Out-Null
    [IO.File]::WriteAllText($ConfigPath, ($have | ConvertTo-Json -Depth 32) + "`n", [Text.UTF8Encoding]::new($false))
    if ($exists) { 'updated' } else { 'created' }
}

# Tester mode only (callers check): sign user 1000 in to the local shadNet in <ShadPS4>\user\users.json. The emulator
# signs in only when that user has shadnet_enabled, shadnet_npid and shadnet_password (ps4/status/server.md); the
# password is only for the bundled local server. An existing file keeps every other user and key. A missing file
# (a fresh emulator before its first start) is written in the layout the fork writes by default: this mirrors
# UserManager::CreateDefaultUsers() in src/core/user_manager.cpp (four users, 1000-1003) with the field names of
# NLOHMANN_DEFINE_TYPE_NON_INTRUSIVE_WITH_DEFAULT(User, ...) in user_manager.h, wrapped as {"Users":{"commit_hash",
# "user"}} as UserSettings::Save() writes it. commit_hash is left empty (the fork's own build id is not known here);
# the fork then refreshes the file at its first start. Returns 'created', 'updated' or 'unchanged'. Invalid JSON
# is an error and the file is left alone.
# -Npid is the Guardian name a hosted run signs in as (the launcher passes the tester's account name as D1_PLAYER_NAME); the default is
# the one name every install used before. It must match the account name rule ^[A-Za-z0-9_-]{3,16}$ (the same one the website
# and the launcher use); anything else is refused and nothing is written.
function Update-D1EmulatorUsers([string]$UsersPath, [string]$Npid = 'D1Guardian') {
    if ($Npid -cnotmatch '^[A-Za-z0-9_-]{3,16}\z') { throw 'D1Paths: the Guardian name must be 3 to 16 letters, digits, _ or -; users.json not changed' }
    $want = [ordered]@{ shadnet_enabled = $true; shadnet_npid = $Npid; shadnet_password = 'd1-local' }
    $exists = Test-Path -LiteralPath $UsersPath -PathType Leaf
    if ($exists) {
        try { $have = (Get-Content -LiteralPath $UsersPath -Raw) | ConvertFrom-Json -ErrorAction Stop } catch { throw "D1Paths: $UsersPath is not valid JSON ($($_.Exception.Message)); not changed" }
        if ($have -isnot [pscustomobject]) { throw "D1Paths: $UsersPath is not a JSON object; not changed" }
    } else {
        $users = foreach ($i in 0..3) {
            [ordered]@{
                user_id = 1000 + $i; user_color = $i + 1; user_name = $(if ($i) { 'shadPS4-' + ($i + 1) } else { 'shadPS4' }); player_index = $i + 1
                shadnet_npid = ''; shadnet_password = ''; shadnet_token = ''; shadnet_email = ''; shadnet_enabled = $false
                np_country = 'us'; np_language = 'en'; np_age = 30; np_date_of_birth = '1994-01-01'
            }
        }
        $have = [pscustomobject]@{ Users = [pscustomobject]@{ commit_hash = ''; user = @($users | ForEach-Object { [pscustomobject]$_ }) } }
    }
    $list = if ($have.PSObject.Properties['Users'] -and $have.Users -is [pscustomobject] -and $have.Users.PSObject.Properties['user']) { @($have.Users.user) } else { @() }
    $u = $list | Where-Object { $_.user_id -eq 1000 } | Select-Object -First 1
    if (-not $u) { throw "D1Paths: $UsersPath has no user 1000; not changed" }
    $changed = -not $exists
    foreach ($k in $want.Keys) {
        $cur = $u.PSObject.Properties[$k]
        if (-not $cur -or $cur.Value -cne $want[$k]) { $u | Add-Member -NotePropertyName $k -NotePropertyValue $want[$k] -Force; $changed = $true }   # -cne: a Guardian renamed only in case (Foo to foo) is still a change
    }
    if (-not $changed) { return 'unchanged' }
    # PowerShell 7.0-7.4 parse "1994-01-01" as a DateTime and would write it back as a timestamp, which the fork
    # rejects (it wants exactly YYYY-MM-DD). Put any such date back as the date-only string it was.
    foreach ($x in $list) {
        foreach ($p in @($x.PSObject.Properties)) {
            if ($p.Value -is [datetime]) { $x | Add-Member -NotePropertyName $p.Name -NotePropertyValue $p.Value.ToString('yyyy-MM-dd', [Globalization.CultureInfo]::InvariantCulture) -Force }
        }
    }
    $have.Users.user = $list
    New-Item -ItemType Directory -Force (Split-Path $UsersPath -Parent) | Out-Null
    [IO.File]::WriteAllText($UsersPath, ($have | ConvertTo-Json -Depth 32) + "`n", [Text.UTF8Encoding]::new($false))
    if ($exists) { 'updated' } else { 'created' }
}

# Tester mode: the emulator's per-user home folders (user\home\1000-1003, each with savedata, trophy and inputs).
# When home\1000 is missing, the fork (user_manager.cpp CreateDefaultUsers) creates it and then always shows a modal
# "Save Migration" question (copy / move / do nothing from its old save location), whether or not any old saves exist.
# Nobody may be there to answer it, and it can open behind other windows, so the game never starts. Creating the
# folders first is the same as answering "Do nothing": saves from another shadPS4 stay where they are.
# Folders that exist are left alone. Returns 'created' or 'unchanged'.
function Initialize-D1EmulatorHome([string]$UserDir) {
    if (Test-Path -LiteralPath (Join-Path $UserDir 'home\1000') -PathType Container) { return 'unchanged' }
    foreach ($id in 1000..1003) {
        foreach ($sub in 'savedata', 'trophy', 'inputs') {
            New-Item -ItemType Directory -Force (Join-Path $UserDir "home\$id\$sub") | Out-Null
        }
    }
    'created'
}

# One argument for a Start-Process -ArgumentList (or any command line built from strings): Start-Process joins the list with
# blanks and adds no quotes, so a path with a blank would arrive as several arguments. Quotes by the CommandLineToArgvW rules:
# backslashes before an embedded quote are doubled and the quote escaped, and so are trailing backslashes (they sit before the
# closing quote). An argument with no blank, tab or quote is returned unchanged; an empty one becomes "".
function ConvertTo-D1ProcessArg([string]$Arg) {
    if ($Arg -eq '') { return '""' }
    if ($Arg -notmatch '[\s"]') { return $Arg }
    $q = [regex]::Replace($Arg, '(\\*)"', '$1$1\"')
    $q = [regex]::Replace($q, '(\\+)$', '$1$1')
    '"' + $q + '"'
}

# Called (not dot-sourced) with a name: print that location, e.g. & D1Paths.ps1 Staging 'x.txt'.
# Called with no arguments: list every location and its source.
if ($MyInvocation.InvocationName -ne '.') {
    if ($args.Count) { Get-D1Path @args }
    else {
        "config file: $(Get-D1PathConfigFile)"
        foreach ($k in $script:D1PathLocations.Keys) {
            try { $r = Resolve-D1Path $k; '{0,-12} {1,-15} {2,-8} {3}' -f $r.Name, $r.Variable, $r.Source, $r.Path }
            catch { '{0,-12} {1,-15} unresolved ({2})' -f $k, ('D1_' + $script:D1PathLocations[$k].Key.ToUpperInvariant()), $_.Exception.Message }
        }
    }
}

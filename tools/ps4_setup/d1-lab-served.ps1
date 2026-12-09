param(
    [Parameter(Mandatory)][string]$Name,
    [int]$Minutes = 90,
    # The world the Activity Host publishes (global_activity_state+0x688).
    [string]$World = 'pvp_moonbase',
    # The world's sensor-client list (d1-winguest.py sensor-clients --all --bundle).
    [string]$SensorClients = (& "$PSScriptRoot\D1Paths.ps1" Fixtures 'mission\sensor-clients-pvp_moonbase-bundle7-team0.txt'),
    # The served profile (completion flags live here).
    [string]$Profile = (& "$PSScriptRoot\D1Paths.ps1" Fixtures 'characters\profile-geared-385-director-c.bin'),
    # Unlock-flag indices on the 503/205 pair list (<= 50). Never 308 or 3391: the Tower's own activity
    # (index 0) requires both CLEAR (notes/ps4-56578-tower-social-vendors-2026-10-30.md).
    [string]$UnlockFlags = '98,419,440,834,2668,5021,5998,6029,433,2539,2549,3558,3587',
    # The client patch (the -wizard variant lets the first-run display wizard run).
    [string]$ClientPatch = (Join-Path $PSScriptRoot '..\..\ps4\patches\CUSA00219-56578-lab-orbit.xml'),
    # Extra NAME=VALUE server variables appended after the served set.
    [string[]]$Extra = @(),
    # Hosted servers (Start-D1Session.ps1 with D1_SERVERS=hosted): the relay is started instead of the servers. The relay's
    # settings are passed explicitly (never read from the environment); the tester key is a file path, never the key.
    # The relay's address is not a parameter: it travels in the environment (D1_LAUNCHER_RELAY_URL), never as an argument.
    [switch]$Hosted,
    [string]$RelayKeyFile = '',
    [string]$RelayInstallId = '',
    [string]$RelayRelease = '',
    [string]$RelaySession = '',
    # A story mission, strike or raid (its 56578 index) for the hosted set to play: the relay client's --activity (mission1 only).
    [ValidateRange(0, 65535)][int]$RelayActivity = 0
)
# The fully served 56578 lab session: geared Guardian, Director flags served (profile completions +
# D1_UNLOCK_FLAGS gates), and the Activity Host following the launched activity. No memory writes.
# Called through `powershell -File`, an array arrives as one comma-joined string.
# Split only at commas that start a new NAME=, so values may contain commas (e.g. bubble lists).
if ($Extra.Count -eq 1 -and $Extra[0] -match ',') { $Extra = $Extra[0] -split ',(?=[A-Z0-9_]+=)' }
. "$PSScriptRoot\D1Paths.ps1"
$B = Get-D1Path Fixtures 'characters'   # served characters and tables (ps4/fixtures/56578)
$M = Get-D1Path Fixtures 'mission'      # world tables and sensor lists
$S = Get-D1Path Staging
# The pad drivers search the emulator log; old-session lines ("Entering state 'setup:orbit'") must
# not survive into this boot, or a driver presses keys while the client is still signing in.
Remove-Item (Get-D1Path ShadPS4 'user\log\shad_log.txt') -ErrorAction SilentlyContinue
$follow = "$S\$Name-launched-activity.txt"
Remove-Item $follow -ErrorAction SilentlyContinue
$envs = @(
    'D1_ANSWER_FAMILIES=0,2',
    "D1_ROSTER_DIR=$B\rosters-f0-geared",
    'D1_AH_SENSOR_PHASE=3', 'D1_AH_SENSOR_REPEAT_S=10',
    "D1_AH_SENSOR_CLIENTS=$SensorClients",
    "D1_ACTIVITY_FOLLOW_FILE=$follow", "D1_AH_ACTIVITY_FOLLOW_FILE=$follow",
    "D1_AH_ACTIVITY_TABLE=$B\activity-table.tsv",
    "D1_PROFILE_FILE=$Profile",
    "D1_UNLOCK_FLAGS=$UnlockFlags",
    "D1_INVENTORY=$B\inventory", 'D1_FAMILY42=1', 'D1_UNLOCKS=key',
    'D1_AH_TEAM0_ACTIVITIES=410,416', "D1_AH_WORLD_TABLE=$M\world-table.txt"
) + $Extra
# Prebuilt servers (D1_SERVER_BIN, tester mode): the boot starts them from that folder; unset, from the workspace's build.
# A hashtable: an array splatted into a script binds by position, so '-ServerBin' would land in -Build
# and the folder in -Repo (the mission1 session of a tester release then looked for a lab workspace).
$bootBin = @{}; $serverBin = Get-D1ServerBin
if ($serverBin) { $bootBin = @{ ServerBin = $serverBin } }
if ($RelayActivity -gt 0 -and (-not $Hosted -or $RelaySession -ne 'mission1')) { throw '-RelayActivity needs -Hosted and -RelaySession mission1' }
if ($Hosted) {
    # Hosted servers (Start-D1Session.ps1 mission1 with D1_SERVERS=hosted): the relay stands in for the servers.
    $relayBoot = @{ RelayKeyFile = $RelayKeyFile; RelayInstallId = $RelayInstallId; RelaySession = $RelaySession }
    if ($RelayRelease) { $relayBoot.RelayRelease = $RelayRelease }
    if ($RelayActivity -gt 0) { $relayBoot.RelayActivity = $RelayActivity }
    & (Join-Path $PSScriptRoot 'Start-D1ContainedBoot.ps1') -Name $Name -LabIp 10.77.0.2 -Minutes $Minutes -OperatorInput -Hosted `
        -ClientPatch $ClientPatch @bootBin @relayBoot *> "$S\$Name.console"
}
else {
& (Join-Path $PSScriptRoot 'Start-D1ContainedBoot.ps1') -Name $Name -LabIp 10.77.0.2 -Minutes $Minutes -OperatorInput -ActivityHost `
    -Activity $World -ClientPatch $ClientPatch @bootBin `
    -ExtraServerEnv $envs *> "$S\$Name.console"
}
"done exit=$LASTEXITCODE"

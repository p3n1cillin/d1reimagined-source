<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# cosmo_portal_2: the project's own The Will of Crota script (build 56578)

BullShcript source for the strike The Will of Crota (world `cosmo_portal_2`; activity 79 and the weekly and nightfall strike activities that name the same world). It is **ours**: written for this
project from the rows of the content export and the order of the triggers in a live capture. It is not
Bungie's script and nothing here is copied from the restored scripts (their `cosmo_portal_2` is a start-only
stub that names the world and its start slice and nothing else). It is the strike's own folder: load it
with `D1_SCRIPTS_DIR_FOR=cosmo_portal_2=<this folder>`.

Offline results only: the replay below is a unit test on the content export, with no emulator, no
client and no player. Nothing here says the strike works in game.

## Layout

| Path | What it is |
|---|---|
| `es/cosmo_portal_2/cosmo_portal_2.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/cosmo_portal_2/cosmo_portal_2/cosmo_portal_2_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/cosmo_portal_2/cosmo_portal_2/enc_*_portal*.es` | one file per encounter bundle (squads, objects, the encounter's flow) |
| `es/cosmo_portal_2/*.esu` | small classes for rows that come in groups (the phase objective and its variants) |

## The binder is written from the rows

The world's own group (`0x4786c0e0`, the FNV-1 of `story_common`) holds the lifetime, the lifetime
timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`. No script of this folder is its script.
The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle
0x4786c0e0`. Nothing about the binder is stored in this repository, and no restored file is needed to
load this folder (the shared binders of `D1_SCRIPTS_DIR` are not required, but harmless when set).

## Provenance of each thing

Labels: **row** = a row of the 56578 content export; **capture** = the Xbox 360 (51539) live capture as
already decoded in `ps4/fixtures/56578/activities/sequences/strike-the-will-of-crota.json` (times, slice sets and trigger
group/type/index only, never an incident id: those do not decode in 56578); **ours** = an arrangement we
chose; **inferred** = a reading of ours with the way to confirm it; **open value** = a number that no row
or source gives, a placeholder of ours.

**No community source was consulted.** The brief for this script named Destinypedia for the mechanics; the
session that wrote it had no way to read it, so no mechanic or number is cited to the community. Every flow
below is read from row names and capture triggers and is labelled ours or inferred. A reviewer with the
D1 pages can compare the flows with the strike as it was played; where they differ, the pages win.

**Capture trigger indices decode here.** Each trigger marker in the capture is `group/type/index`. For this
strike all 16 trigger markers land, by `index` into the 56578 export's group, on a row of type 29
(a player trigger) whose name fits the order of events (for example an arrival volume right after a slice
change, a boss volume late in the run). That is strong enough to use the triggers' names and times as the
order; it is still a decoding by index of a different build's capture, so each use below says `capture`.

## Bundle names

Every group id of the export is the FNV-1 of a file name. Candidate names were hashed against the
export's 53 bundle hashes; 33 match a name, and the rest (ambient, public-event and object bundles, the empty ones and one audio bundle at most) hold neither a phase row nor an encounter of the strike. Four are the strike's own:

| Bundle | Group id | What it holds |
|---|---|---|
| `cosmo_portal2_activity` | `0x7edbc161` | the eight phase rows (type 60), their objectives, triggers and volumes |
| `enc_dome_c_portal2` | `0x5485bb38` | Dome C: the Fallen squads, majors, array and drop squads (236 rows) |
| `enc_dome_hive_portal2` | `0x74d68dd5` | the Hive dome: hillside, the witch and her doppelgangers, the last boss (297 rows) |
| `cosmo_portal2_audio` | `0x63a7c9c8` | dialogue and audio sequences and their triggers (not scripted) |

The names follow the restored scripts' own pattern (`cosmo_portal1_activity` / `_audio`, `enc_<region>_portal3`):
the number is the strike's portal number, and the region is the slice set's region name (cracked the same way:
`dry_sea`, `dome_c`, `dome_hive` are the FNV-1 of the names whose hashes the export gives as regions of slice
sets 88, 72 and 80). Each encounter bundle sits in the slice set of the region its name carries, which is the
check that the match is not a hash coincidence (a hit on a name list this size can be one). The remaining bundles are the ambient `enc_<region>_amb1` layers and their `_loot` and
`_materials` bundles, shared object bundles and the world binder; they are the public or ambient layers other
scripts own and are not scripted here.

## Phase to encounter mapping

Order is the number in the phase rows' names (the bundle lists them in no order), checked against the capture:
the phase rows' own triggers fire in this order (`phase01.pt_md_10_40` 88 s, `pt_cue3_start` 96 s,
`pt_objective_start01` and `pt_dome_c_central01` 396 s, `phase02.pt_dialog_70` 452 s,
`phase05..._player_trigger` 857 s, `phase06.pt_awaken_boss01` 1328 s).

| # | Phase row | Region (slice set) | Encounter bundle | The phase |
|---|---|---|---|---|
| 1 | `phase00` | `dry_sea` (88) | none | goto objective, ends in its volume (`_trigger_volume`) |
| 2 | `phase01` | `dome_c` (72) | `enc_dome_c_portal2` | the ground Fallen in four rounds, then the party upstairs and at the central console |
| 3 | `phase02` | `dome_c` (72) | `enc_dome_c_portal2` | the scan codes, the door, the phase-two squads, then the two majors |
| 4 | `phase03` | `dome_c` (72) | `enc_dome_c_portal2` | two ground squads and six drop squads (three Fallen dropships), then a goto bound to the `array` location |
| 5 | `phase04` | `dome_c` (72) | `enc_dome_c_portal2` | the last squad, the Hive and Fallen trash at the two trash volumes (capture 690 s, 740 s), then the dome |
| 6 | `phase05` | `dome_hive` (80) | `enc_dome_hive_portal2` | ground Hive, then the hillside at the capture's volumes (init 825 s, attack01 856 s, hill01 872 s, attack02 1022 s, final hillside 1043 s, boss fight 1052 s) |
| 7 | `phase06` | `dome_hive` (80) | `enc_dome_hive_portal2` | the witch and five doppelganger rounds, then the last boss |
| 8 | `phase07` | `dome_hive` (80) | none | `set_activity_complete()`; the lifetime's `end_game(30)` |

Regions: each phase's `@phase` region is the region name of the slice set the capture shows the party in
when the phase's own triggers fire (stages 88 from 26 s, 72 from 64 s, 80 from 796 s). The start is `dry_sea`
(slice set 88), as the activity table and the capture say. Which of `phase02..phase04` run in 72 and whether
`phase04` already runs in 80 is **inferred**: the capture's slice change (796 s) comes 56 s after the second
trash volume and shows no phase trigger of `phase03` or `phase04`.

Replay (script seconds, from the test): `phase01` begins at 23 s, `phase02` 192, `phase03` 298, `phase04` 403,
`phase05` 549, `phase06` 752, `phase07` 1022, `activity_complete` at about 1025 s with 52 assists; nearly all
of it assist waits (20 s each) where a player would be the real wait.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective.esu`, `*_goto.esu`,
  `*_goto_area.esu`). Open value, placeholder of ours.
- 30 s: how long a boss's `is_alive()` is waited on before its death is (so a boss killed before it is seen
  standing does not hang a phase). Ours.
- 3 s: the pause before the last phase completes the activity. Ours.
- `end_game(30)`: follows the restored scripts' usage, unverified.
- Test budgets (assist 20 s, 7200 s limit) are ours.
- The order of the squads within a phase and which squads belong to which phase: ours (the rows say neither).
- No hard wipe is armed (`@hard_wipe()` appears nowhere): retail's flags for this strike are unknown, and a
  phase without the decorator is never wiped.

## Not written (open items)

- The Fallen dropships' flight (pilots, enter and exit control-point sets): the drop squads are placed
  directly. The lasers' and blocking grids' behaviour beyond standing until the ground floor is clear.
- The squad groups (`sqg_*`: the rows list no children), the AI objectives (`obj_*` rows), the firing areas,
  the kill volumes and the Ghost prefabs (`pf_strike_ghost01`, `pf_strike_ghost02`).
- The flame sequences and their nav points, the fog horn and laugh cues, the reinforcement timer, the dialogue
  prefab (`pf_md_020_30`), the dialogue-volume triggers of the audio bundle.
- The scan: `phase01`'s objective has an object and a nav point; we only announce it and wait for the central
  console's volume.
- `phase03`'s second objective has a player trigger and no volume row: it is bound to the phase's `array`
  location row from the phase's `user_import` (our reading; the Nexus's restored script binds a monitor to a
  location the same way).
- Whether `phase04` plays in Dome C or already in the Hive dome (above).

## Run it

```sh
node --test test/four_strikes.test.mjs     # in tools/script-host; the replay needs D1_BUNDLES_DIR
```

`D1_BUNDLES_DIR` is the content export folder holding `cosmo_portal_2.json`. The test compiles the folder (no
errors), checks that every declared member is a row of its bundle with the row's type (204 members), then
replays from phase 0 with an assist of 20 s and expects the eight phases once each, in order,
`activity_complete` and `ended`, no failed thread and every assist logged. The same test file runs the other
three strikes (`mars_portal_1`, `mars_portal_2`, `venus_portal_2`).

In the lab, the sidecar knob `D1_SCRIPTS_DIR_FOR=cosmo_portal_2=<this folder>` (one world per run, set in the profile's `[sidecar]` section; the lab's extra-settings list is itself split on `;`, so pass one entry) and
`D1_AH_SCRIPTS_ASSIST=15` run the strike's own scripts for activity 79, the same way King's Fall and the Vault of
Glass are loaded; no profile knob names it.

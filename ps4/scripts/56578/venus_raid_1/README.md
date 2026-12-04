<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# venus_raid_1: the project's own Vault of Glass script (build 56578)

BullShcript source for the Vault of Glass raid (world `venus_raid_1`; activities 12, 13, 14, 619 and
623). It is **ours**: written for this project from the rows of the content export, the order of the
encounters in a live capture and the community's description of the raid. It is not Bungie's script and
nothing here is copied from the restored scripts (their `venus_raid_1` is a start-only stub). It is the
raid's own folder: load it with `D1_SCRIPTS_DIR_FOR=venus_raid_1=<this folder>`.

Offline results only: the replay below is a unit test on the content export, with no emulator, no
client and no player. Nothing here says the raid works in game.

## Layout

| Path | What it is |
|---|---|
| `es/venus_raid_1/venus_raid_1.es` | the root: the ten phases in order, their slice regions, the lifetime start |
| `es/venus_raid_1/venus_raid_1/venus_raid_1_missionN.esp` | one file per phase (objective, triggers, the flow of the phase) |
| `es/venus_raid_1/venus_raid_1/enc_*.es` | one file per encounter bundle (squads, objects, the encounter's flow) |
| `es/venus_raid_1/*.esu` | small classes for rows that come in groups (objective, relic, oracle, conflux, teleport, ...) |

## The start slice is 224, not 120

The content (and the live capture) start the raid in region `warp_ruins`, slice set 224. The lab's
older activity table still lists `start=120` for the five activities (`plaza`, a public Venus patrol
region): that table is stale. The root names `@start_slice("warp_ruins", "landing_phase01")`.

## The binder is written from the rows

The world's own group (`0x4786c0e0`) holds the lifetime, the lifetime timer, the scoreboard,
`players[0..15]`, `hard_wipe_globals` and `new_user_experience`. No script of this folder is its script,
and there is none to restore. The script host writes the binder in memory from the rows
(`synthesiseLifetimeBinders` in `tools/script-host/src/scripts.mjs`); the sidecar logs
`synthesised a lifetime binder for bundle 0x4786c0e0`. Nothing about the binder is stored in this
repository.

## The phase bundle has no known name

The ten phase rows (type 60), the objectives, the relic prefab and the phase triggers are in bundle
`0x43e66b43`. It is not the FNV-1 of `venus_raid_1` (`0x9999443b`) or of any other name tried, so the root
names it by its group id: `@activity_bundle(0x43E66B43)`. The encounter bundles all resolve by name (the
FNV-1 of each name is the group id; checked in the test).

## Provenance of each thing

Labels: **row** = a row of the 56578 content export; **capture** = the Xbox 360 (51539) live capture as
already decoded in `ps4/fixtures/56578/activities/sequences/raid-vault-of-glass.json` (times, slice
sets, group hashes and trigger names only, never an index: the capture's row layout differs from 56578's
for every group but the phase bundle); **community** = D1 community knowledge (Destinypedia),
unverified; **ours** = an arrangement we chose; **inferred** = a reading of ours with the way to confirm
it; **open value** = a number that no row or source gives, a placeholder of ours.

| What | Source |
|---|---|
| Bundle names `enc_warp_ruins_amb1`, `enc_raid_bridge`, `enc_raid_bridge_defense`, `enc_raid_bridge_oracle`, `enc_raid_bridge_boss`, `enc_raid_cavern`, `enc_raid_blocks`, `enc_raid_throne`, `enc_raid_throne_boss`, `enc_raid_throne_relic` | row: each is the FNV-1 whose hash is the bundle's group id (checked in the test) |
| Region names `warp_ruins` (224), `baby_ruins` (16), `raid_bridge` (128), `raid_pit` (136), `raid_throne` (144) | row: FNV-1 of the names equals the slice sets' region hashes (checked in the test) |
| The ten phase rows, their objectives, triggers, monitors, member names | row |
| Run order landing, bridge_phase00 to 03, pit_phase01, pit_phase00, throne_phase00 to 02 | the bundle lists them alphabetically; order is inferred from the capture's trigger order (`bridge_phase01.pt_start` 395.8 s, `pt_cavern_floor` 1925.3 s, `pt_chasm` 2235.4 s, `pt_entrance_door` 2312 s), its hard-wipe windows and the bundle names. The `raid_phaseNN_objective` numbers are not the run order |
| Hard wipe armed in bridge_phase01, 02, 03, pit_phase00, throne_phase01, 02 | capture: its hard-wipe windows (386.6-996 s, 996-1537, 1537-1770.3, 1923.9-2244.2, 2361.8-2561, 2561-2751.7). The jump and the walks have none |
| bridge_phase00 plays in `baby_ruins` | inferred: the capture's client went 224, 16 (299.6 s), 128 (347.3 s), and no phase row has a region |
| Which encounter bundle belongs to which phase | inferred by name (defense: Confluxes, oracle: Oracles, boss: Templar, cavern: Gorgons, blocks: the jump) |
| Throne: 00 jump, 01 Gatekeepers (`enc_raid_throne_relic`), 02 Atheon (`enc_raid_throne` and `enc_raid_throne_boss`) | **inferred, weak**: three phases and three encounters, and nothing says which is which. The capture crosses `throne_phase01.pt_past_relic` at 2593.6 s, 32 s into the window the notes read as Atheon's, so the relic triggers may be armed whatever phase is active |
| Confluxes: front, then left and right, then all three; lvl0 to lvl2 are the three stages | community for the order; inferred for lvl = stage |
| Oracles: seven fixed stations, about 10 to 15 s each; the solfege order ti, do, re, mi, fa, so, la of the rows | community for the seven and the time; the order of the stations is ours (the rows' list order) |
| Templar: Aegis relic, red circle keeps him from teleporting, Oracles after the teleports, enrage 7 to 8 min | community, unverified |
| Gorgons: nine of them, seen means a wipe in 5 s, an exit hole | community, unverified; the rows have twelve patrols |
| Jump: standing on a platform spawns the next | community, unverified; the rows have no monitor on a block |
| Gatekeepers and Atheon (Timestream, relics, Oracles inside, Time's Vengeance) | community, unverified; only the pieces that have rows are written |
| Everything inside an encounter: which squad comes when, what each object does | ours, from the row names; the squads, objects and triggers themselves are rows |
| Sync plates held about 300 s (`hold_seconds` in `enc_warp_ruins_amb1.es`) | community (Destinypedia, "about five minutes"), unverified; not Bungie's value |
| Station time 15 s (`station_seconds`) | open value in the middle of the community's 10 to 15 s; the same number is the objectives' line limit below |
| Templar enrage 450 s (`enrage_seconds` in `enc_raid_bridge_boss.es`) | ours: the middle of the community's 7 to 8 minutes; no row has it |
| Atheon enrage 600 s (`enrage_seconds` in `enc_raid_throne_boss.es`) | stand-in: no row and no source has it. Not Bungie's value |
| Atheon cycles 3 (`cycles`) and the 60 s wait for the relics | ours / open value: the rows have no count |
| Jump block gap 3 s (`block_gap`) | open value |
| `end_game(30)` | follows the restored scripts' usage, unverified |
| The 15 s limit on each objective line (`venus_raid_1_objective.esu`) | open value: a placeholder of ours |

## Phase to encounter mapping

| # | Phase row | Slice region | Encounter bundle (group) | Completes on |
|---|---|---|---|---|
| 1 | `landing_phase01` | warp_ruins | `enc_warp_ruins_amb1` (0x726e51de) | the plates held, the leaders down, then `pm_phase00_gate_open` |
| 2 | `bridge_phase00` | baby_ruins (inferred) | `enc_raid_bridge` (0xef7f392e) | `pm_bridge00_encounter` |
| 3 | `bridge_phase01` | raid_bridge | `enc_raid_bridge_defense` (0x13dfffbf) | the three stages down |
| 4 | `bridge_phase02` | raid_bridge | `enc_raid_bridge_oracle` (0xeca3f46f) | the seven stations done |
| 5 | `bridge_phase03` | raid_bridge | `enc_raid_bridge_boss` (0xc2611d12) | the Templar falls, then `pt_phase03_end` |
| 6 | `pit_phase01` | raid_pit | `enc_raid_cavern` (0xdaff45ea), its floor trigger | `pt_cavern_floor` |
| 7 | `pit_phase00` | raid_pit | `enc_raid_cavern` | `pm_cavern01_encounter`, `pm_cavern02_encounter` |
| 8 | `throne_phase00` | raid_throne | `enc_raid_blocks` (0x40735c1f) | `pm_chasm_end` and the blocks raised |
| 9 | `throne_phase01` | raid_throne | `enc_raid_throne_relic` (0x51804887) (inferred, weak) | both relics, the waves down |
| 10 | `throne_phase02` | raid_throne | `enc_raid_throne` (0xe815dc7f) + `enc_raid_throne_boss` (0xe9b6f45d) (inferred, weak) | Atheon falls: `set_activity_complete()` |

## Run it

```sh
node --test test/venus_raid_1.test.mjs          # in tools/script-host; the replay needs D1_BUNDLES_DIR
```

`D1_BUNDLES_DIR` is the content export folder holding `venus_raid_1.json`. The test compiles the folder
(no errors), checks that every declared member is a row of its bundle with the row's type (about 670
members), then replays from phase 0 with `D1_AH_SCRIPTS_ASSIST` equivalent 20 s and expects the ten phases
once each, in order, `activity_complete` and `ended`, no failed thread and every assist logged. The last
offline replay's phases lasted (script seconds): landing 364, bridge_phase00 22, bridge_phase01 184,
bridge_phase02 148, bridge_phase03 234, pit_phase01 22, pit_phase00 43, throne_phase00 48, throne_phase01
341, throne_phase02 25 to `activity_complete` at about 1433 and `ended` at about 1463; nearly all of it assist
waits and the plain `sleep`s (the 300 s hold), where a player would be the real wait.

## Not written (open items)

- Rows left unused: the Expulsion hydra (`venus_raid_expulsion`, in three bundles, and the phase's
  `sq_bridge_expulsion`: nothing says when it stands), the pit wells (`venus_raid_pit_p1`, `_p2`), all
  hostile objects (`ho_*`: Praetorian shields, gaze, effects, relic extras), the object filters (`of_*`),
  the firing areas and action points, the squad groups (`sqg_*`), the hard-mode rows (`hard_mode_*`,
  `vog_hard_mode_push` x9, `oracle_h[0..5]`: no hard-mode capture exists), the corridor bundle
  `0x2e7a352e` (scenery and a reward entrance; its name is not known), the timers without a length
  (`teleport_timer`, `expulsion_timer`, `p_timer`, `at_p8_*`, `init_defense_timer`), the type-30 trigger
  groups, `pm_warp_ruins`, `pm_raid_pit`, `pm_throne01_encounter`, `pm_temp` (monitors with no volume, or
  with no use found), `of_relic`, test rows (`pt_test`, `test_node`, `test_sound`), and the
  ambient music and cue sequences.
- Which throne phase is which encounter (above). A lab read of the active phase row at the capture's
  2312 s, 2362 s and 2561 s points would settle it.
- bridge_phase00's region (`baby_ruins`) is inferred from the capture's slice order; if the host follows
  the client's slice reports and the client never reports 16, write the phase in `raid_bridge`.
- `bridge_phase02.pt_bridge02_encounter` fires 1.9 s after `bridge_phase01.pt_start` in the capture, far
  before the Oracles; the script treats it as a latched start trigger, which is not explained.
- The plates' "held continuously" rule, the Conflux sacrifice counts, the teleport itself, the relic's
  super and the Aegis timer have no rows or no known values and are not written. The hold is a plain
  `sleep` after the plates are first held.
- Checkpoints are server-side `insertion_point` incidents (pairs at each encounter start in the capture),
  not rows; none is written here.
- The host's array of a name can run past this bundle's rows when another bundle has more rows of that
  name (`dynamic_object_candy` has 18, 20, 20 and 10 rows in four bundles); the scripts index their arrays
  with their own `range`.

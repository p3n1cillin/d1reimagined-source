<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# act_cosmo_m4_dome_c: the project's own The Last Array script (build 56578)

BullShcript source for the story mission The Last Array (world `act_cosmo_m4_dome_c`; activity 172 and the activities that name the same world). It is **ours**: written for this
project from the rows of the content export, with its start slice, phase and objective order and slice sequence taken from one run of the live capture (Xbox 360, build 51539) of this
same world. It is not Bungie's script: the repo holds no script for this world; the restored sets were not read for this folder. The activity host starts it with its own start-only
stub otherwise. It is the mission's own folder: load it with `D1_SCRIPTS_DIR_FOR=act_cosmo_m4_dome_c=<this folder>`. It is written the way the strikes were (#506,
`tools/script-host/tools/strike-gen`) and the way the earlier story missions were (#515, #519, #520); the generator is `tools/script-host/tools/story-gen` (`last_array.mjs`).

Offline results only: the replay below is a unit test (`tools/script-host/test/story_batch3.test.mjs`) on the content export, with no emulator, no
client and no player. Nothing here says the mission works in game.

## Layout

| Path | What it is |
|---|---|
| `es/act_cosmo_m4_dome_c/act_cosmo_m4_dome_c.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/act_cosmo_m4_dome_c/act_cosmo_m4_dome_c/act_cosmo_m4_dome_c_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/act_cosmo_m4_dome_c/act_cosmo_m4_dome_c/enc_*.es` | one file per encounter bundle, named for its bundle |
| `es/act_cosmo_m4_dome_c/*.esu` | small classes for rows that come in groups (the phase objective and its variants, the o2 and finish interactions) |

## The binder is written from the rows

The world's own group (`0x4786c0e0`, 21 rows: the lifetime, its timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`; its name was not found among the names tried) is
not in this folder. The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle 0x4786c0e0`. No restored file is needed to load this folder.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **capture** = one run of the live capture (Xbox 360, build 51539) of this same world:
its values are test targets, not constants, and no timing is taken from it (phase membership comes from row-name prefixes; type-60 phase rows, trigger firing and cinematic state are never on its wire); **ours** =
an arrangement we chose; **inferred** = a reading of ours with the way to confirm it; **open value** = a number that no row or source gives, a placeholder of ours.

**The start slice is `capture`: slice set 48** (`delta_n`), which matches the activity table's start.

**The slice sequence is `capture`:** one run of the live capture shows 48, 64, 72 (`delta_n`, `dome_a`, `dome_c`). The objective order in that run is `capture`: `obj_m4_o1a` (48), `obj_m4_o1b`, `obj_m4_o2` (announced again at 72), `obj_m4_o3a`, `obj_m4_finish`, then the activity completes. Phase membership (row-name prefixes) gives, in that order, `phase00_array`, `phase01_dome_c`, `phase02_dome_c` and `phase_end`. **`obj_m4_o3b` is never seen and is not scripted as reached (open).** The trigger `obj_m4_o1a._player_trigger` and the monitor `pm_array` are served; the finish trigger and the monitors `pm_assault_start` and `pm_trigger_volume` on entering 72; the loot row of `obj_m4_o1b` is also served.

**The squads are the ones one run of the live capture serves, in the order it serves them.** The upper level `enc_dome_a_m4` (on entering 64): the Hive and Fallen upper squads. The control level `enc_dome_c_m4` (once 72 is entered): the corridor squads, the landing, flank and raised squads, the control entrance, the control ambush, then the placement and the satellite objects with `obj_m4_o3a`, and the Hive assault in three groups. Which objective each belongs to is ours. The sequence bundle `0xf9e600a7` is not written.

**One community source:** the gate and the auto door opening (device position 1; ours: both at the mission's start, the reference does it at startup), the satellite objects (a01 set to 1 when the terminal appears, the reference first holds it at 0; a02 at 0, then 1 three seconds later) and the console's device position 0.28 follow Blam Network's restored 56578 mission scripts (Fukugen Daihon, read from a local checkout; see THIRD_PARTY.md), as values, order and timing in our own words; the console's flicker is not written. Every other flow below is read from row names and is labelled ours or inferred.

## Bundle names

Every group id of the export is the FNV-1 of a file name. The phase bundle is the world's own name; both encounters matched a name (`enc_dome_a_m4`, `enc_dome_c_m4`, found by hashing `enc_<region>_<mission>` candidates against the export's group ids).

| Bundle | Group id | What it holds |
|---|---|---|
| `act_cosmo_m4_dome_c` | `0xead551eb` | the four phase rows (type 60), their objectives, triggers and volumes (51 rows) |
| `enc_dome_a_m4` | `0x41d61611` | the dome's upper level: Hive and Fallen squads, a door, two monitors (42 rows) |
| `enc_dome_c_m4` | `0x85639457` | the control level: Fallen corridors, control, the Hive assault, two placements (210 rows) |

The regions `array` 0, `delta_n` 48, `dome_a` 64 and `dome_c` 72 each equal the region hash of that slice set, which is the check that a match is not a hash coincidence (`array` is never seen in the capture).

## Phases and objectives

Order is `capture`. The objectives of a phase are listed in the order one run of the live capture shows them.

| # | Phase row | Region (slice set) | Objectives (row group) | Encounter | The phase |
|---|---|---|---|---|---|
| 1 | `cosmo_m4_phase00_array` | `delta_n` (48, the start) | o1a (goto), o1b | `enc_dome_a_m4` | ready, o1a at its trigger bound to the `array` location; the upper squads for o1b, done once dead (ours) |
| 2 | `cosmo_m4_phase01_dome_c` | `dome_c` (72) | o2 | `enc_dome_c_m4` | the corridor, landing, control squads, then the o2 placement used (ours) |
| 3 | `cosmo_m4_phase02_dome_c` | `dome_c` (72) | o3a (o3b not scripted) | `enc_dome_c_m4` | the satellite objects and the three assault groups, done once the third is dead (ours) |
| 4 | `cosmo_m4_phase_end` | `dome_c` (72) | finish (goto) | `enc_dome_c_m4` | the finish placement, the finish at its trigger, a 3 s wait (open value: ours), `set_activity_complete()` and the lifetime's `end_game(30)` |

Regions: the first phase plays in the start slice (48), the later three in `dome_c` (72), the slice their names carry; slice 64 is passed through with the first phase's second objective and has no phase of its own.

## Offline replay against the content export (synthetic, the lab assist's 20 s release; script seconds)

`cosmo_m4_phase00_array` begins at 0 s, `cosmo_m4_phase01_dome_c` 46, `cosmo_m4_phase02_dome_c` 154, `cosmo_m4_phase_end` 220, `activity_complete` at about 246 s with 11 assists. Most of it is assist waits where a player would be the real wait; the figures are the replay's own, not the mission's.
The test also checks that every declared member (66 of them) is a row of its bundle with the row type of its native type, and that the objectives are announced in the order one run of the live capture shows.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective*.esu`, `*_goto*.esu`). Open value, placeholder of ours.
- 30 s: how long a boss's `is_alive()` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
- 3 s: the wait before the activity completes (`cosmo_m4_phase_end`). Open value, ours.
- Which squads each objective counts, and where and when each is placed, are ours (one run of the live capture serves them and says no more).

## Not observable (open)

Dialogue, music and cinematics (playback and state), trigger conditions and firing, counters, failure and retry, checkpoints and rewards are in neither the rows nor the capture.
Open: `obj_m4_o3b` (never seen, not scripted as reached); what completes `obj_m4_o1b`, `obj_m4_o2` and `obj_m4_o3a` beyond our readings; the loot of `obj_m4_o1b`; the sequences.
Everything the scripts do about them is ours and labelled so above.

## Not written

- The mission's dialogue and music sequences (the sequence bundle `0xf9e600a7`) and the objectives' own incoming and completion lines beyond waiting on them.
- `obj_m4_o3b`, the loot and squad rows of `obj_m4_o1b`, the volumes `tv_obj_m4_o1b` and `tv_assault_start`, the action point `ap_mission05b`, and the objectives' phase-side objects and nav points.
- The monitors of the upper level; the other thrall elements, troopers, heavies, second landing and `sq_ds_*` squads, the sniper squad, the spawn monitors, the wave announce sequence and action points of the control level.
- The other slice bundles (patrols, chests, events, ambient squads of the world).
- Checkpoints and rewards: not in the rows.

## Running it

```sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch3.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
```

The compile tests need only BullShcript; the replays skip, saying so, without `D1_BUNDLES_DIR`.

<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# act_cosmo_m2_dome_c: the project's own The Warmind script (build 56578)

BullShcript source for the story mission The Warmind (world `act_cosmo_m2_dome_c`; activity 170 and the activities that name the same world). It is **ours**: written for this
project from the rows of the content export, with its start slice, phase and objective order and slice sequence taken from one run of the live capture (Xbox 360, build 51539) of this
same world. It is not Bungie's script: the repo holds no script for this world; the restored sets were not read for this folder. The activity host starts it with its own start-only
stub otherwise. It is the mission's own folder: load it with `D1_SCRIPTS_DIR_FOR=act_cosmo_m2_dome_c=<this folder>`. It is written the way the strikes were (#506,
`tools/script-host/tools/strike-gen`) and the way the earlier story missions were (#515, #519, #520); the generator is `tools/script-host/tools/story-gen` (`warmind.mjs`).

Offline results only: the replay below is a unit test (`tools/script-host/test/story_batch3.test.mjs`) on the content export, with no emulator, no
client and no player. Nothing here says the mission works in game.

## Layout

| Path | What it is |
|---|---|
| `es/act_cosmo_m2_dome_c/act_cosmo_m2_dome_c.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/act_cosmo_m2_dome_c/act_cosmo_m2_dome_c/act_cosmo_m2_dome_c_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/act_cosmo_m2_dome_c/act_cosmo_m2_dome_c/*.es` | one file per encounter bundle (the named one by its name, the others `bundle_<group id>.es`) |
| `es/act_cosmo_m2_dome_c/*.esu` | small classes for rows that come in groups (the phase objective and its variants, the o1, o3a and o4b interactions) |

## The binder is written from the rows

The world's own group (`0x4786c0e0`, 21 rows: the lifetime, its timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`; its name was not found among the names tried) is
not in this folder. The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle 0x4786c0e0`. No restored file is needed to load this folder.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **capture** = one run of the live capture (Xbox 360, build 51539) of this same world:
its values are test targets, not constants, and no timing is taken from it (phase membership comes from row-name prefixes; type-60 phase rows, trigger firing and cinematic state are never on its wire); **ours** =
an arrangement we chose; **inferred** = a reading of ours with the way to confirm it; **open value** = a number that no row or source gives, a placeholder of ours.

**The start slice is `capture`: slice set 56** (`delta_s`), which matches the activity table's start.

**The slice sequence is `capture`:** one run of the live capture shows 56, 48, 88, 72 (`delta_s`, `delta_n`, `dry_sea`, `dome_c`). The objective order in that run is `capture`: `obj_m2_o1` (56), `obj_m2_o2a` and `obj_m2_o2b` (each active in 48 then 88), `obj_m2_o3` (88, announced again after 72), `obj_m2_o4a`, `obj_m2_o4b`, then the activity completes. Phase membership (row-name prefixes) gives, in that order, `phase00_delta_n`, `phase01_dry_sea`, `phase02_dome_c`, `phase03_dome_c`, `phase04_dome_c`. The trigger `obj_m2_o2a._player_trigger` and the monitor `pm_dry_sea` are served on entering 88, the monitor `pm_delta_n` on entering 48.

**The squads are the ones one run of the live capture serves, in the order it serves them.** The dome bundle `enc_dome_c_m2` (once 72 is entered): the first placement, the pipe room squads and the basement door (created open 1.3 s after both of the first pair are dead; the 56578 reference script's timing, which waits for one of the two), the reinforcement, the guards with the early wave squads, the later guards, then the three waves (the first with `obj_m2_o4a`) and the second placement (with `obj_m2_o4b`); the first placement's console goes to device position 1 13.3 s after the last wave is dead (the 56578 reference script's timing). The tank and road bundles are served from the start until 72 is entered. The dry sea objects of `0x96268dc5` (the two antenna cages) are served by an area host and are in this world's export, so the script creates them as `obj_m2_o2b` starts (ours). Which objective each squad belongs to is ours. The sequence bundle `0x82945a01` is not written.

**One community source:** the basement door's opening (device position 1, 1.3 s after the pipe room's first pair is dead; ours waits for both squads, the reference for the second alone) and the first console's device position 1 (13.3 s after the last wave is dead) follow Blam Network's restored 56578 mission scripts (Fukugen Daihon, read from a local checkout; see THIRD_PARTY.md), as values, order and timing in our own words. Every other flow below is read from row names and is labelled ours or inferred.

## Bundle names

Every group id of the export is the FNV-1 of a file name. The phase bundle is the world's own name; one encounter matched a name (`enc_dome_c_m2`, found by hashing `enc_<region>_<mission>` candidates against the export's group ids); the road and dry sea bundles hold no name found, so their scripts are files named for their group id.

| Bundle | Group id | What it holds |
|---|---|---|
| `act_cosmo_m2_dome_c` | `0x79d97fdd` | the five phase rows (type 60), their objectives, triggers and volumes (59 rows) |
| `enc_dome_c_m2` | `0x85639451` | the dome's Fallen: pipe room, guards, waves, two placements (166 rows) |
| `bundle_51f665ba` | `0x51f665ba` | the road's tank and dropship tank, ambient squad prefabs (85 rows; no name found) |
| `bundle_6071a5f0` | `0x6071a5f0` | the road's Fallen and Hive squads, the Hive sea squads (62 rows; no name found) |
| `bundle_a2f66e1a` | `0xa2f66e1a` | a shared public bundle (the public Earth activities listed in `bubbles.tsv`): the vehicle grid placement `obj_placement_m2_o1` (no name found) |
| `bundle_96268dc5` | `0x96268dc5` | the dry sea: antenna cages, the o2b placement (169 rows; no name found) |

The regions `delta_n` 48, `delta_s` 56, `dome_c` 72 and `dry_sea` 88 each equal the region hash of that slice set, which is the check that a match is not a hash coincidence.

## Phases and objectives

Order is `capture`. The objectives of a phase are listed in the order one run of the live capture shows them.

| # | Phase row | Region (slice set) | Objectives (row group) | Encounter | The phase |
|---|---|---|---|---|---|
| 1 | `cosmo_m2_phase00_delta_n` | `delta_s` (56, the start) | o1 | `bundle_a2f66e1a`, road bundles | ready, the vehicle grid armed (inferred: the original mission script declares the placement but does not arm it), the road squads, done once a player has used the grid or is in `pm_delta_n`, whichever comes first (the area fallback is ours, kept so the mission cannot stall while the grid prompt is unverified in game) |
| 2 | `cosmo_m2_phase01_dry_sea` | `dry_sea` (88) | o2a (goto), o2b | `bundle_96268dc5` | o2a at its trigger; the antenna cages created, then a wait (open value: ours) for o2b |
| 3 | `cosmo_m2_phase02_dome_c` | `dome_c` (72) | o3 | `enc_dome_c_m2` | the placement armed and the pipe room and guards placed; done once the placement is used (ours) |
| 4 | `cosmo_m2_phase03_dome_c` | `dome_c` (72) | o4a | `enc_dome_c_m2` | the three waves, done once they are dead (ours) |
| 5 | `cosmo_m2_phase04_dome_c` | `dome_c` (72) | o4b | `enc_dome_c_m2` | the second placement, then a 3 s wait (open value: ours), `set_activity_complete()` and the lifetime's `end_game(30)` |

Regions: the first phase plays in the start slice (56), the dry sea phase in `dry_sea` (88) and the later three in `dome_c` (72), the slices their names carry; slice 48 is passed through and has no phase of its own.

## Offline replay against the content export (synthetic, the lab assist's 20 s release; script seconds)

`cosmo_m2_phase00_delta_n` begins at 0 s, `cosmo_m2_phase01_dry_sea` 23, `cosmo_m2_phase02_dome_c` 58, `cosmo_m2_phase03_dome_c` 80, `cosmo_m2_phase04_dome_c` 146, `activity_complete` at about 173 s with 12 assists. Most of it is assist waits where a player would be the real wait; the figures are the replay's own, not the mission's.
The test also checks that every declared member (64 of them) is a row of its bundle with the row type of its native type, and that the objectives are announced in the order one run of the live capture shows.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective*.esu`, `*_goto*.esu`). Open value, placeholder of ours.
- 30 s: how long a boss's `is_alive()` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
- 10 s: how long `obj_m2_o2b` waits (`cosmo_m2_phase01_dry_sea`): nothing in the rows or the capture says what completes it. Open value, placeholder of ours.
- 3 s: the wait before the activity completes (`cosmo_m2_phase04_dome_c`). Open value, ours.
- Which squads each objective counts, and where and when each is placed, are ours (one run of the live capture serves them and says no more).

## Not observable (open)

Dialogue, music and cinematics (playback and state), trigger conditions and firing, counters, failure and retry, checkpoints and rewards are in neither the rows nor the capture.
Open: what completes `obj_m2_o1`, `obj_m2_o2b`, `obj_m2_o3` and `obj_m2_o4a/b` beyond our readings; how the capture's early wave 2 squads map to the rows (the tier-2 rows are only a and b); the o2b placement objects.
Everything the scripts do about them is ours and labelled so above.

## Not written

- The mission's dialogue and music sequences (the sequence bundle `0x82945a01`) and the objectives' own incoming and completion lines beyond waiting on them.
- The phase volumes `tv_obj_m2_o2b`, `tv_obj_m2_04a`, `tv_obj_m2_04b`, the action point `ap_m2_o4a`, the o2b placement objects (`obj_m2_o2b._objects`, `obj_m2_o2b_placement`) and the objectives' phase-side objects and nav points.
- The other tier-2 squads, the stairs ambush squad, the spawn monitors and triggers, the wave announce sequence and the firing areas of the dome bundle; the ambient squad prefabs of the tank bundle; the fourth sea cave squad and exploratory squad of the road bundle.
- The other slice bundles (patrols, chests, events, ambient squads of the world).
- Checkpoints and rewards: not in the rows.

## Running it

```sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch3.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
```

The compile tests need only BullShcript; the replays skip, saying so, without `D1_BUNDLES_DIR`.

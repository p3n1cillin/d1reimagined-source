<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# act_cosmo_m0_5_hangar: the project's own Restoration script (build 56578)

BullShcript source for the story mission Restoration (world `act_cosmo_m0_5_hangar`; activity 166 and the activities that name the same world). It is **ours**: written for this
project from the rows of the content export, with its start slice, phase and objective order and slice sequence taken from one run of the live capture (Xbox 360, build 51539) of this
same world. It is not Bungie's script: the repo holds no script for this world; the restored sets were not read for this folder. The activity host starts it with its own start-only
stub otherwise. It is the mission's own folder: load it with `D1_SCRIPTS_DIR_FOR=act_cosmo_m0_5_hangar=<this folder>`. It is written the way the strikes were (#506,
`tools/script-host/tools/strike-gen`) and the way the other story missions were (#515, #519); the generator is `tools/script-host/tools/story-gen` (`restoration.mjs`).

Offline results only: the replay below is a unit test (`tools/script-host/test/story_batch9.test.mjs`) on the content export, with no emulator, no
client and no player. Nothing here says the mission works in game.

## Layout

| Path | What it is |
|---|---|
| `es/act_cosmo_m0_5_hangar/act_cosmo_m0_5_hangar.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/act_cosmo_m0_5_hangar/act_cosmo_m0_5_hangar/act_cosmo_m0_5_hangar_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/act_cosmo_m0_5_hangar/act_cosmo_m0_5_hangar/bundle_*.es` | one file per encounter bundle, named for its group id (no name found for any) |
| `es/act_cosmo_m0_5_hangar/*.esu` | small classes for rows that come in groups (the phase objective and its variants, the placement class) |

## The binder is written from the rows

The world's own group (`0x4786c0e0`, 21 rows: the lifetime, its timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`; its name was not found among the names tried) is
not in this folder. The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle 0x4786c0e0`. No restored file is needed to load this folder.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **capture** = one run of the live capture (Xbox 360, build 51539) of this same world:
its values are test targets, not constants, and no timing is taken from it (every row it serves exists in the export; type-60 phase rows and trigger state are never on its wire);
**ours** = an arrangement we chose; **inferred** = a reading of ours with the way to confirm it; **open value** = a number that no row or source gives, a placeholder of ours (each is marked
`# open value: ours` in the script).

**One run of the live capture (Xbox 360, build 51539) shows slice set 56 as the start** (`delta_s`, public), which matches the fixture.

**One run of the live capture (Xbox 360, build 51539) shows the slice sequence:** 56, then 104 (`delta_s` is slice set 56, `hangar` 104). The mission host serves the phase bundle and the slice-104 content. The objective order in that run is `capture`: the first and second opening objectives (slice 56); the go-to-the-hangar objective (56, then 104); the loot objective (104); then the activity completes. Never served in that run: the third opening objective (`obj_m0_5_o3`) and the last phase's only objective (`obj_m0_5_generic`); they are not scripted (open).

**The phase order is `capture` for the first two phases; the last is inferred.** The type-60 rows are the opening phase (`cosmo_m0_5_phase00_delta_s`), the hangar phase and a last hangar phase (`cosmo_m0_5_phase02_hangar`), which is placed last because its one objective is never served and ends at once.

**The slice-56 encounters and the mission's own placements were served by the public instance in that run, not by the mission host.** The placements (`obj_placement_m0_5_o1._object`, `obj_placement_m0_5_o2._object` and `o_m0_5_map_marker`) exist in this world's export (bundle `0xd7f68da0`) and are placed by the script anyway (ours, labelled: in that run a public instance served them). The public instance's ambient squads are not mission content and are not written.

**The squads are the ones one run of the live capture shows change on the mission host in slice 104; which phase and objective each belongs to is ours.** The north Fallen squad 2 and the south Fallen squad 1 of `0x7556a7bb`; the ultra and the first three Vandal squads of `0xb41e2f1d`. The other squads of both bundles never change in that run and are not placed.

**The two triggers are not observed to fire (never on the wire).** The go-to-the-hangar objective's own trigger and the final fallback trigger are rows in that run's served set; the script waits on the first (inferred: it is the objective's) and only declares the second.

The squad and object rows the scripts place are rows of the 56578 export; every one of them is served in that run by the mission host unless a row below says a public instance served it.

**No community source was consulted.** Every flow below is read from row names and is labelled ours or inferred.

## Bundle names

Every group id of the export is the FNV-1 of a file name. The phase bundle is the world's own name; no name was found for the three encounter bundles, so each is a file named for its group id. The other slice bundles are not written.

| Bundle | Group id | What it holds |
|---|---|---|
| `act_cosmo_m0_5_hangar` | `0x1200a031` | the phase rows (type 60), their objectives, triggers and locations (51 rows) |
| `bundle_d7f68da0` | `0xd7f68da0` | slice 56: the mission's placements (and the ambient set, not written) (194 rows) |
| `bundle_7556a7bb` | `0x7556a7bb` | slice 104: the Fallen of the hangar and the final fallback trigger (42 rows) |
| `bundle_b41e2f1d` | `0xb41e2f1d` | slice 104: the ultra and the Vandals (42 rows) |

The regions `delta_s` (slice set 56) and `hangar` (slice set 104) each equal the region hash of that slice set.

## Phases and objectives

Order is `capture` except the last phase's place, which is inferred (above). The objectives of a phase are listed in the order one run of the live capture shows them.

| # | Phase row | Region (slice set) | Objectives (row group) | Encounter | The phase |
|---|---|---|---|---|---|
| 1 | `cosmo_m0_5_phase00_delta_s` | `delta_s` (56, the start) | `obj_m0_5_o1`, `obj_m0_5_o2` | `bundle_d7f68da0` | ready; the placements and the map marker; a 10 s wait per objective (open value, ours) |
| 2 | `cosmo_m0_5_phase01_hangar` | `hangar` (104) | `obj_m0_5_goto_hangar`, `obj_m0_5_loot` | `bundle_7556a7bb`, `bundle_b41e2f1d` | the objective's trigger (inferred); the hangar's Fallen squads; a 10 s wait (open value, ours) |
| 3 | `cosmo_m0_5_phase02_hangar` | `hangar` (104) | none (inferred) | none | a 3 s wait (open value, ours), then `set_activity_complete()` and the lifetime's `end_game(30)` |

Regions: a phase's region is the slice its first objective is served in in that run.

## Offline replay against the content export (synthetic, the offline replay's assist release (20 s, ours, a test value); script seconds)

`cosmo_m0_5_phase01_hangar` begins at 26 s, `cosmo_m0_5_phase02_hangar` 60, `activity_complete` at about 63 s with 1 assist release in that replay (the placeholder assist's own output) (the first phase begins at 0 s). Most of it is assist waits where a player would be the real wait. This is a unit test on the content export, not a play.
The test also checks that every declared member (25 of them) is a row of its bundle with the row type of its native type, that the phases begin once each in the order above, that the start region holds the start slice, that every squad and object the encounter scripts declare is placed (its rows change in the replay; every element of an array and every member of a prefab instance), and that the objectives are announced in the order one run of the live capture shows.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective*.esu`, `*_goto*.esu`). Open value, placeholder of ours.
- 30 s: how long a boss's `is_alive()` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
- 10 s (three times): what completes the two opening objectives and the loot objective. Nothing in the rows or the live capture says. Open value, placeholder of ours.
- 3 s: the wait before the activity completes. Open value, ours.
- Which objective each placement and squad belongs to, and that the squads are not waited on, are ours.

## Not observable (open)

Sequences, music and cinematic playback, trigger conditions, what causes a transition, counters, the objectives one run of the live capture never shows, failure and retry, checkpoints and rewards are in neither the rows nor the capture.
Open: the third opening objective and the last phase's objective; what completes the opening and loot objectives; the conditions of every trigger; the hangar's other squads; the cinematics.
Everything the scripts do about them is ours and labelled so above. Where a section waits on a trigger whose condition is inferred, it would stall in game if the trigger never fires.

## Not written

- The dialogue sequences, the objectives' own incoming and completion lines beyond waiting on them.
- The third opening objective (`obj_m0_5_o3`, its trigger, volume and nav point) and the last phase's objective (`obj_m0_5_generic`).
- The loot row and squad row of the loot objective, the objectives' object rows and nav points, the phase monitors and volumes and the crashed ship's flare.
- The public instance's ambient encounters of slice 56 (patrols, dropships, ambushes, the cable placement, beacons and candy objects) and the hangar bundle's other squads, firing areas and squad groups.
- Checkpoints and rewards: not in the rows.

## Running it

```sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch9.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
```

The compile tests need only BullShcript; the replays skip, saying so, without `D1_BUNDLES_DIR`.

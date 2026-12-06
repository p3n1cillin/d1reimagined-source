<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# quest_bonzo_dlc01: the project's own Fist of Crota script (build 56578)

BullShcript source for the story mission Fist of Crota (world `quest_bonzo_dlc01`; activity 207 and the activities that name the same world). It is **ours**: written for this
project from the rows of the content export, with its start slice, phase and objective order and slice sequence taken from one run of the live capture (Xbox 360, build 51539) of this
same world. It is not Bungie's script: the repo holds no script for this world; the restored sets were not read for this folder. The activity host starts it with its own start-only
stub otherwise. It is the mission's own folder: load it with `D1_SCRIPTS_DIR_FOR=quest_bonzo_dlc01=<this folder>`. It is written the way the strikes were (#506,
`tools/script-host/tools/strike-gen`) and the way the other story missions were (#515, #519); the generator is `tools/script-host/tools/story-gen` (`bonzo.mjs`).

Offline results only: the replay below is a unit test (`tools/script-host/test/story_batch9.test.mjs`) on the content export, with no emulator, no
client and no player. Nothing here says the mission works in game.

## Layout

| Path | What it is |
|---|---|
| `es/quest_bonzo_dlc01/quest_bonzo_dlc01.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/quest_bonzo_dlc01/quest_bonzo_dlc01/quest_bonzo_dlc01_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/quest_bonzo_dlc01/quest_bonzo_dlc01/bundle_*.es` | one file per encounter bundle, named for its group id (no name found for any) |
| `es/quest_bonzo_dlc01/*.esu` | small classes for rows that come in groups (the phase objective and its variants, the thrall spawner and ritual prefab classes) |

## The binder is written from the rows

The world's own group (`0x4786c0e0`, 21 rows: the lifetime, its timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`; its name was not found among the names tried) is
not in this folder. The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle 0x4786c0e0`. No restored file is needed to load this folder.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **capture** = one run of the live capture (Xbox 360, build 51539) of this same world:
its values are test targets, not constants, and no timing is taken from it (every row it serves exists in the export; type-60 phase rows and trigger state are never on its wire);
**ours** = an arrangement we chose; **inferred** = a reading of ours with the way to confirm it; **open value** = a number that no row or source gives, a placeholder of ours (each is marked
`# open value: ours` in the script).

**One run of the live capture (Xbox 360, build 51539) shows slice set 16 as the start** (`blast`, private), which matches the fixture.

**One run of the live capture (Xbox 360, build 51539) shows the slice sequence:** 16, 152, 120 (`blast` is slice set 16, `refinery` 152, `hive_shore` 120). The objective order in that run is `capture`: go to the grotto (active from slice 16; it completes near the move from 152 to 120); then the approach and the fight objectives of the kill phase (slice 120; both go live together; the fight completes); then the activity completes. Never crossed in that run: the phase's grotto start trigger (`pt_grotto_start`); it is not written (open).

**The phase order is `capture`.** The type-60 rows are the go-to-Bonzo phase and the kill-Bonzo phase. In that run the Omnigul, ritual and Bonzo fights all happen inside the first phase across slices 16, 152 and 120; which squads belong to which objective is ours.

**The squads are the ones one run of the live capture shows change; the order within a bundle is capture, the rest is ours.** The blast bundle (`0xb94fb2d7`, slice 16): the Fallen squads 4, 3, 1 and 2, the second dropship squad, the four Hive thrall spawners' squads and Omnigul's squad. The refinery bundle (`0x478ee338`, slice 152): the ritual prefab's acolytes, spawn of Crota and wave spawns and the five wave squads. The grotto bundle (`0x02136f70`, slice 120): the knight boss, the hall thrall squad with the shooters, the lake thrall squad and the two boomers. Omnigul's squad waits for her start trigger (inferred from its name; trigger firing is never on the wire). The two overlapping objectives of the kill phase are scripted one after the other (ours): the approach, then the fight.

The squad and object rows the scripts place are rows of the 56578 export; every one of them is served in that run by the mission host unless a row below says a public instance served it.

**No community source was consulted.** Every flow below is read from row names and is labelled ours or inferred.

## Bundle names

Every group id of the export is the FNV-1 of a file name. The phase bundle is the world's own name; no name was found for the three encounter bundles of the visited slices, so each is a file named for its group id. The dialogue and music bundle (`0xda7309d3`) and the other slice bundles are not written.

| Bundle | Group id | What it holds |
|---|---|---|
| `quest_bonzo_dlc01` | `0x9b9740c7` | the phase rows (type 60), their objectives and triggers (19 rows) |
| `bundle_b94fb2d7` | `0xb94fb2d7` | slice 16: the blast's Fallen, the thrall spawners, the dropships, Omnigul (165 rows) |
| `bundle_478ee338` | `0x478ee338` | slice 152: the ritual prefab, the wave squads, the ramp and railyard triggers (55 rows) |
| `bundle_02136f70` | `0x02136f70` | slice 120: the knight boss, the thrall and boomer squads, the cloud trap placements (73 rows) |

The regions `blast` (slice set 16), `refinery` (152) and `hive_shore` (120) each equal the region hash of that slice set; only `blast` and `hive_shore` are used by a phase.

## Phases and objectives

Order is `capture`. The objectives of a phase are listed in the order one run of the live capture shows them.

| # | Phase row | Region (slice set) | Objectives (row group) | Encounter | The phase |
|---|---|---|---|---|---|
| 1 | `goto_bonzo_phase00` | `blast` (16, the start) | `pf_goto_grotto` | `bundle_b94fb2d7`, `bundle_478ee338` | ready; the blast and refinery squads on their own threads; the objective's trigger (inferred); Omnigul waits for her start trigger (inferred) |
| 2 | `kill_bonzo_phase01` | `hive_shore` (120) | `po_approach`, `po_fight` (rows of their own) | `bundle_02136f70` | the grotto squads; the grotto trigger (inferred); done once the knight boss's squad is dead (ours); a 3 s wait (open value, ours), then `set_activity_complete()` and the lifetime's `end_game(30)` |

Regions: a phase's region is the slice its first objective is served in in that run; slice 152 is passed through and has no phase of its own.

## Offline replay against the content export (synthetic, the offline replay's assist release (20 s, ours, a test value); script seconds)

`kill_bonzo_phase01` begins at 23 s, `activity_complete` at about 68 s with 4 assist releases in that replay (the placeholder assist's own output) (the first phase begins at 0 s). Most of it is assist waits where a player would be the real wait. This is a unit test on the content export, not a play.
The test also checks that every declared member (69 of them) is a row of its bundle with the row type of its native type, that the phases begin once each in the order above, that the start region holds the start slice, that every squad and object the encounter scripts declare is placed (its rows change in the replay; every element of an array and every member of a prefab instance), and that the objectives are announced in the order one run of the live capture shows.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective*.esu`, `*_goto*.esu`). Open value, placeholder of ours.
- 30 s: how long a boss's `is_alive()` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
- 3 s: the wait before the activity completes. Open value, ours.
- Which objective each squad belongs to, that the blast and refinery squads are placed together and not waited on, and that the knight boss's squad is what the fight counts are ours.

## Not observable (open)

Sequences, music and cinematic playback, trigger conditions, what causes a transition, counters, the objectives one run of the live capture never shows, failure and retry, checkpoints and rewards are in neither the rows nor the capture.
Open: the grotto start trigger; what completes the approach objective; the conditions of every trigger; the squads and objects no run of the capture shows change; the cinematics.
Everything the scripts do about them is ours and labelled so above. Where a section waits on a trigger whose condition is inferred, it would stall in game if the trigger never fires.

## Not written

- The dialogue and music sequences (`0xda7309d3`), the objectives' own incoming and completion lines beyond waiting on them.
- The blast's first, second and third Hive squads, fifth and sixth Fallen squads, first dropship squad, the spawners' squads t03 to t05, their effect objects and sequences, the announce and laugh sequences, the invulnerable hop-on and filter, the dropship paths and the kill volume.
- The refinery prefab's spawner object, objective, firing areas, timer, monitor and volume.
- The grotto's teleport points, wizard spawn object, 28 cloud trap placements, grounded hop-on and filter and kill volumes.
- The squad groups (the rows list no children).
- Checkpoints and rewards: not in the rows.

## Running it

```sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch9.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
```

The compile tests need only BullShcript; the replays skip, saying so, without `D1_BUNDLES_DIR`.

<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# act_mars_m01_valley: the project's own Exclusion Zone script (build 56578)

BullShcript source for the story mission Exclusion Zone (world `act_mars_m01_valley`; activity 196 and the activities that name the same world). It is **ours**: written for this
project from the rows of the content export, with its start slice, phase and objective order and slice sequence taken from one run of the live capture (Xbox 360, build 51539) of this
same world. It is not Bungie's script: the repo holds no script for this world; the restored sets were not read for this folder. The activity host starts it with its own start-only
stub otherwise. It is the mission's own folder: load it with `D1_SCRIPTS_DIR_FOR=act_mars_m01_valley=<this folder>`. It is written the way the strikes were (#506,
`tools/script-host/tools/strike-gen`) and the way the other story missions were (#515, #519, #522); the generator is `tools/script-host/tools/story-gen` (`mars_m01.mjs`).

Offline results only: the replay below is a unit test (`tools/script-host/test/story_batch5.test.mjs`) on the content export, with no emulator, no
client and no player. Nothing here says the mission works in game.

## Layout

| Path | What it is |
|---|---|
| `es/act_mars_m01_valley/act_mars_m01_valley.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/act_mars_m01_valley/act_mars_m01_valley/act_mars_m01_valley_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/act_mars_m01_valley/act_mars_m01_valley/enc_*.es` | one file per encounter bundle, named for its bundle |
| `es/act_mars_m01_valley/*.esu` | small classes for rows that come in groups (the phase objective and its variants, the cutscene, the placements) |

## The binder is written from the rows

The world's own group (`0x4786c0e0`, 21 rows: the lifetime, its timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`; its name was not found among the names tried) is
not in this folder. The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle 0x4786c0e0`. No restored file is needed to load this folder.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **capture** = one run of the live capture (Xbox 360, build 51539) of this same world:
its values are test targets, not constants, and no timing is taken from it (phase membership comes from row-name prefixes; type-60 phase rows, trigger firing and cinematic state are never on its wire);
**ours** = an arrangement we chose; **inferred** = a reading of ours with the way to confirm it; **open value** = a number that no row or source gives, a placeholder of ours (each is marked
`# open value: ours` in the script).

**The start slice is `capture`: slice set 145** (`plains`), which matches the fixture; slice sets 144 and 145 share one region hash, so the region name is `plains` for both.

**The slice sequence is `capture`:** one run of the live capture shows 145, 144, 8, 24, 208 (`plains`, `battleground`, `cabal_checkpoint`, `valley`). The objective order in that run is `capture`: the vent, the control and the kill in 144; the goto from 144 to 24; the console and the loot in 24; the monitor from 24 to 208; then the activity completes. Phase membership comes from the row-name prefixes. The type-60 phase order phase_plains_intro, phase_plains_base, phase_checkpoint, phase_checkpoint_boss, phase_valley is `capture`.

**The first phase is inferred.** `phase_plains_cinematic` holds a cutscene and no objective; it is placed first. Cinematic playback and type-60 rows are never on the capture's wire.

**The squads are the ones one run of the live capture shows activate; which objective each belongs to is ours.** The plains bundle's squads in slice 144, in order (the base dropship, the base legionaries and phalanx, the backup legionaries, the sand dropship, the anchor centurion and the sand legionaries; `sq_anchor_phalanx` never changed), and the checkpoint bundle's in slice 24 (the road, the overlook and the bunker squads, then the boss part: the dropship, the phalanxes, the psions, the boss and its legionaries). Which trigger starts which group is read from the names (ours).

**One community source:** the garage's doors and cages (the garage control and the Sparrow terminal's cage created and set to 1, then the door and the lights set to 1; ours: once the control placement has been used, where the reference waits for the cage to be destroyed), the checkpoint's Ghost cage (created and set to 1 after the console is used) and the valley's warp gate (created at 0, then 1; ours: when the party is near the overlook, where the reference waits for the Vex squad at the gate to die) follow Blam Network's restored 56578 mission scripts (Fukugen Daihon, read from a local checkout; see THIRD_PARTY.md), as values, order and timing in our own words. Every other flow below is read from row names and is labelled ours or inferred.

## Bundle names

Every group id of the export is the FNV-1 of a file name. The phase bundle is the world's own name; three encounters matched a name (`enc_plains_m01`, `enc_checkpoint_m01` and `enc_valley_amb1`); the other bundles of the world hold no name found. `0x11b7a83e` holds the mission's music sequences (37 rows) and is not written.

| Bundle | Group id | What it holds |
|---|---|---|
| `act_mars_m01_valley` | `0xc1799e02` | the six phase rows (type 60), their objectives, triggers and volumes (68 rows) |
| `enc_plains_m01` | `0x420903e4` | the plains: the base and sand squads, the vent and control placements, the triggers, the garage door, lights, control and cage (92 rows) |
| `enc_checkpoint_m01` | `0x20e6676d` | the Cabal checkpoint: the road, overlook and bunker squads, the boss part, the console placement, the Ghost's cage (105 rows) |
| `enc_valley_amb1` | `0x866b68df` | the valley's ambient bundle: only its warp gate is written (161 rows) |

The regions `plains` 144 and 145 (one hash for both), `cabal_checkpoint` 24 and `valley` 208 each equal the region hash of that slice set, which is the check that a match is not a hash coincidence.

## Phases and objectives

Order is `capture` except the first phase, which is inferred (above). The objectives of a phase are listed in the order one run of the live capture shows them.

| # | Phase row | Region (slice set) | Objectives (row group) | Encounter | The phase |
|---|---|---|---|---|---|
| 1 | `phase_plains_cinematic` | `plains` (145, the start) | none (inferred) | none | ready, then the cutscene, until it is done |
| 2 | `phase_plains_intro` | `plains` (144) | vent, control | `enc_plains_m01` | the dunes trigger, the plains' squads and the vent placement; the control near trigger and the control placement |
| 3 | `phase_plains_base` | `plains` (144) | kill | `enc_plains_m01` | done once the plains' squads are dead (ours) |
| 4 | `phase_checkpoint` | `plains` (144, then 24) | goto, console | `enc_checkpoint_m01` | the goto; the road squads behind their triggers and the console placement |
| 5 | `phase_checkpoint_boss` | `cabal_checkpoint` (24) | loot | `enc_checkpoint_m01` | the boss part, done once the boss is dead (ours) |
| 6 | `phase_valley` | `cabal_checkpoint` (24, then 208) | monitor | none | the overlook trigger and a wait (open value, ours), then a 3 s wait, `set_activity_complete()` and the lifetime's `end_game(30)` |

Regions: a phase's region is the slice its first objective is served in in that run.

## Offline replay against the content export (synthetic, the lab assist's 20 s release; script seconds)

`phase_plains_cinematic` begins at 0 s, `phase_plains_intro` 21, `phase_plains_base` 107, `phase_checkpoint` 126, `phase_checkpoint_boss` 173, `phase_valley` 197, `activity_complete` at about 234 s with 16 assists. Most of it is assist waits where a player would be the real wait. This is a unit test on the content export, not a play.
The test also checks that every declared member (81 of them) is a row of its bundle with the row type of its native type, that the phases begin once each in the order above, that the start region holds the start slice, and that the objectives are announced in the order one run of the live capture shows.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective*.esu`, `*_goto*.esu`). Open value, placeholder of ours.
- 30 s: how long a boss's `is_alive()` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
- 10 s: the monitor objective: nothing in the rows or the capture says what completes it. Open value, placeholder of ours.
- 3 s: the wait before the activity completes. Open value, ours.
- Which squads each objective counts, which trigger starts which group, and what the vent, control and console placements need are ours.

## Not observable (open)

Sequences, music and cinematic playback, trigger conditions, what causes a transition, counters, the objectives one run of the live capture never shows, failure and retry, checkpoints and rewards are in neither the rows nor the capture.
Open: what completes the monitor; the loot; what the placements do in the world; the squads that run does not show change.
Everything the scripts do about them is ours and labelled so above.

## Not written

- The mission's music sequences (the bundle `0x11b7a83e`), the alarm and ambience sequences and the objectives' own incoming and completion lines beyond waiting on them.
- The music trigger `pt_checkpoint_music_start` and its volume (rows of the phase bundle outside every phase, which the generator does not declare), the objectives' nav points, encounter bindings and the loot row.
- The plains' doors, lights, garage and terminal objects, its pilots, firing areas, squad groups and control points; the checkpoint's ghost cage and dynamic objects.
- The squads that run does not show change (`sq_anchor_phalanx`).
- Checkpoints and rewards: not in the rows.

## Running it

```sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch5.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
```

The compile tests need only BullShcript; the replays skip, saying so, without `D1_BUNDLES_DIR`.

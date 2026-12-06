<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# act_cosmo_m0_highway: the project's own A Guardian Rises script (build 56578)

BullShcript source for the story mission A Guardian Rises (world `act_cosmo_m0_highway`; activity 164 and the activities that name the same world). It is **ours**: written for this
project from the rows of the content export, with its start slice, phase and objective order and slice sequence taken from one run of the live capture (Xbox 360, build 51539) of this same world. It is not Bungie's script: the repo holds no script for this world; the restored sets were not read for this folder. The activity host starts it with its own start-only
stub otherwise. It is the mission's own folder: load it with `D1_SCRIPTS_DIR_FOR=act_cosmo_m0_highway=<this folder>`. It is written the way the strikes were (#506,
`tools/script-host/tools/strike-gen`) and the way the other story missions were (#515, #519); the generator is `tools/script-host/tools/story-gen` (`agr.mjs`).

Offline results only: the replay below is a unit test (`tools/script-host/test/story_batch10.test.mjs`) on the content export, with no emulator, no
client and no player. Nothing here says the mission works in game.

## Layout

| Path | What it is |
|---|---|
| `es/act_cosmo_m0_highway/act_cosmo_m0_highway.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/act_cosmo_m0_highway/act_cosmo_m0_highway/act_cosmo_m0_highway_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/act_cosmo_m0_highway/act_cosmo_m0_highway/bundle_*.es` | one file per encounter bundle (four), named for its group id (no name found for any) |
| `es/act_cosmo_m0_highway/*.esu` | small classes for rows that come in groups (the phase objective and its variants, the cutscene and placement classes) |

## The binder is written from the rows

The world's own group (`0x4786c0e0`, 21 rows: the lifetime, its timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`; its name was not found among the names tried) is
not in this folder. The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle 0x4786c0e0`. No restored file is needed to load this folder.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **capture** = one run of the live capture (Xbox 360, build 51539) of this same world: its values are test targets, not constants, and no timing is taken from it (every row it serves exists in the export; type-60 phase rows and trigger state are never on its wire); **inferred** = a reading of ours with the way to confirm it; **ours** = an arrangement we chose; **open value** = a number that no row or source gives, a placeholder of ours (each is marked
`# open value: ours` in the script).

**One run of the live capture (Xbox 360, build 51539) shows slice set 113 as the start** (`highway`, which shares its hash with slice set 112).

**One run of the live capture (Xbox 360, build 51539) shows the slice sequence:** 113, 112, 24, 96, 104, 105 (`highway` is slice sets 112 and 113, `breach` 24, `graveyard` 96, `hangar` 104 and 105). The objective order in that run is `capture`: the first highway objective (112); the wall investigation (112, then as the party enters 24); the weapon objective (announced only; scripted as announced and then done); the walk to the graveyard (24, then 96); the graveyard objective (96); the first hangar objective (104) and the second (104); then the activity completes (105). Never served in that run: the phase's go-to-the-hangar objective; it is not scripted (open).

**The phase order is `capture` for the five middle phases; the intro and the outro are inferred.** The type-60 rows are the intro, highway, breach (two), graveyard, hangar and outro phases. The intro phase (cinematics and a static skeleton) is placed first and ends at once; the outro phase (the cinematic `pf_105_cto`) is placed last because that run shows the activity complete just after the move to 105.

**The squads are the ones that run shows change on the mission host; which objective each belongs to is ours, read from when that run shows them change.** The 22 pigeon objects of `0xecf574b5` (slice 112); the 16 squads of `0xfc0e45a3` that change while the walk to the graveyard is active (slice 24); the six squads of `0x9243dffb` (96); the eight squads and the placement of `0x062dd95d` (104 and 105). The squads that never change in that run are not placed.

The squad and object rows the scripts place are rows of the 56578 export, in bundles served in one slice set of the world; the bundles the world shares with other worlds or serves publicly are not mission content and are not written.

**No community source was consulted.** Every flow below is read from row names and one run of the live capture (Xbox 360, build 51539) and is labelled ours or inferred.

## Bundle names

Every group id of the export is the FNV-1 of a file name. The phase bundle is the world's own name; no name was found for the four encounter bundles, so each is a file named for its group id. The dialogue and music bundle (`0x3c2f5ed5`) and the other slice bundles are not written.

| Bundle | Group id | What it holds |
|---|---|---|
| `act_cosmo_m0_highway` | `0x992bb471` | the phase rows (type 60), their objectives, triggers and cinematics (93 rows) |
| `bundle_ecf574b5` | `0xecf574b5` | slice 112: the pigeons, the ghost objects and performance (40 rows) |
| `bundle_fc0e45a3` | `0xfc0e45a3` | slice 24: the breach's Fallen squads, objects and triggers (244 rows) |
| `bundle_9243dffb` | `0x9243dffb` | slice 96: the graveyard's drops, dropships and triggers (97 rows) |
| `bundle_062dd95d` | `0x062dd95d` | slice 104: the hangar's Fallen squads and placement (47 rows) |

The regions `highway` (slice sets 112 and 113), `breach` (24), `graveyard` (96) and `hangar` (104 and 105) each equal the region hash of those slice sets.

## Phases and objectives

Order is `capture` except the intro's and the outro's places, which are inferred (above). The objectives of a phase are listed in the order of the phase files (the order one run of the live capture (Xbox 360, build 51539) shows them, where it shows them).

| # | Phase row | Region (slice set) | Objectives (row group) | Encounter | The phase |
|---|---|---|---|---|---|
| 1 | `cosmo_m0_phase00_highway_intro` | `highway` (113, the start) | none (inferred) | none | ready; ends at once |
| 2 | `cosmo_m0_phase00_highway` | `highway` (112) | `obj_m0_phase00_m1` | `bundle_ecf574b5` | the pigeons; the objective's trigger (inferred) |
| 3 | `cosmo_m0_phase01_breach` | `highway` (112) | `obj_investigate_wall`, `obj_get_weapon` | none | the first objective's trigger (inferred); the weapon object; a 3 s wait (open value, ours) |
| 4 | `cosmo_m0_phase01b_breach` | `breach` (24) | `obj_goto_graveyard` | `bundle_fc0e45a3` | the breach's 16 squads, one after the other, not waited on (ours); the objective's trigger (inferred) |
| 5 | `cosmo_m0_phase02_graveyard` | `graveyard` (96) | `obj_m0_m04` | `bundle_9243dffb` | the six squads; done once they are dead (ours) |
| 6 | `cosmo_m0_phase03_hangar` | `hangar` (104) | `obj_m0_m04a`, `obj_m0_m04b` | `bundle_062dd95d` | the placement and the gating and playership squads; the first objective's trigger (inferred); the two hangar squads, done once they are dead (ours) |
| 7 | `cosmo_m0_phase04_outro` | `hangar` (105) | none (inferred) | `bundle_062dd95d` | the two initial squads; `set_activity_complete()`; the cinematic `pf_105_cto`; the lifetime's `end_game(30)` |

Regions: a phase's region is the slice its first objective is served in in that run.

## Offline replay against the content export (synthetic, the offline replay's assist release (20 s, ours, a test value); script seconds)

`cosmo_m0_phase00_highway` begins at 1 s, `cosmo_m0_phase01_breach` 24, `cosmo_m0_phase01b_breach` 51, `cosmo_m0_phase02_graveyard` 74, `cosmo_m0_phase03_hangar` 98, `cosmo_m0_phase04_outro` 146, `activity_complete` at about 146 s with 7 assist releases in that replay (the placeholder assist's own output; the first phase begins at 0 s). Most of it is assist waits where a player would be the real wait. This is a unit test on the content export, not a play.
The test also checks that every declared member (92 of them) is a row of its bundle with the row type of its native type, that the phases begin once each in the order above, that the start region holds the start slice, that every squad and object the encounter scripts and the phase files declare is placed (its rows change in the replay; every element of an array and every member of a class instance), and that the objectives are announced in the order of the phase files.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective*.esu`, `*_goto*.esu`). Open value, placeholder of ours.
- 30 s: how long a boss's `is_alive()` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
- 3 s (twice): the wait before the weapon objective is done and the wait before the activity completes. Open value, ours.
- Which objective each squad belongs to, that the breach and graveyard squads are placed one after the other and that the graveyard and hangar objectives count their squads are ours.

## Not observable (open)

Sequences, music and cinematic playback, trigger conditions, what causes a transition, counters, the objectives one run of the live capture (Xbox 360, build 51539) never shows, failure and retry, checkpoints and rewards are in neither the rows nor the live capture (Xbox 360, build 51539).
Open: the go-to-the-hangar objective; whether the weapon objective goes active; the conditions of every trigger; the intro's and the weapon's cinematics; the squads and objects that run never shows change.
Everything the scripts do about them is ours and labelled so above. Where a section waits on a trigger whose condition is inferred, it would stall in game if the trigger never fires.

## Not written

- The dialogue and music sequences (`0x3c2f5ed5`), the objectives' own incoming and completion lines beyond waiting on them.
- The intro's cinematics, the weapon cinematic and its trigger, the gating trigger and volume, the wall monitor and the skeleton object.
- The breach's 14 squads that never change in that run, its objects (the controls, lights, cables, tripwires, grates, chest and invisible light), its 21 triggers, the sequences and the ghost performance.
- The graveyard's squads that never change (the dropships and the drop-down), the ketch, signal flare and gantry objects, the ten triggers, the skiff passenger and the objective.
- The hangar's gating, exit and ship objects, the placement's filter, the four triggers and the objective; the highway bundle's ghost objects, ghost squad and performance, and its triggers.
- The squad groups (the rows list no children).
- Checkpoints and rewards: not in the rows.

## Running it

```sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch10.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
```

The compile tests need only BullShcript; the replays skip, saying so, without `D1_BUNDLES_DIR`.

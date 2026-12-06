<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# mission_hound: the project's own The Plaguelands script (build 56578)

BullShcript source for the story mission The Plaguelands (world `mission_hound`; activity 391 and 392 and the activities that name the same world). It is **ours**: written for this
project from the rows of the content export, with no live capture behind it: its phase and objective order and its slices are inferred from the row names. It is not Bungie's script: the repo holds no script for this world; the restored sets were not read for this folder. The activity host starts it with its own start-only
stub otherwise. It is the mission's own folder: load it with `D1_SCRIPTS_DIR_FOR=mission_hound=<this folder>`. It is written the way the strikes were (#506,
`tools/script-host/tools/strike-gen`) and the way the other story missions were (#515, #519); the generator is `tools/script-host/tools/story-gen` (`hound.mjs`).

Offline results only: the replay below is a unit test (`tools/script-host/test/story_batch10.test.mjs`) on the content export, with no emulator, no
client and no player. Nothing here says the mission works in game.

## Layout

| Path | What it is |
|---|---|
| `es/mission_hound/mission_hound.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/mission_hound/mission_hound/mission_hound_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/mission_hound/mission_hound/bundle_*.es` | one file per encounter bundle (five), named for its group id (no name found for any) |
| `es/mission_hound/*.esu` | small classes for rows that come in groups (the phase objective and its variants, none beyond the objective classes) |

## The binder is written from the rows

The world's own group (`0x4786c0e0`, 21 rows: the lifetime, its timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`; its name was not found among the names tried) is
not in this folder. The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle 0x4786c0e0`. No restored file is needed to load this folder.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **inferred** = a reading of ours from the row names, the bundle structure and the slice sets the bundles are served in, with the way to confirm it (a lab run; there is no live capture of this world); **ours** = an arrangement we chose; **open value** = a number that no row or source gives, a placeholder of ours (each is marked
`# open value: ours` in the script).

**There is no live capture of this world. No run of the live capture (Xbox 360, build 51539) exists for it, so the order is inferred from the row names: each phase's name, and the names of its objectives and squads, say where it is (the rocketyard, the foundry, the bluff, the bunker, the trenches), the foundry, bluff, bunker and trenches bundles are named for those places, and the mission's own bundles are served in one slice set each; the way to confirm it is a lab run.** Every start slice, phase order, objective order and squad assignment below is ours or inferred, and the replay below shows only that the scripts compile and run offline on the export.

**The start slice is inferred:** slice set 112 (`rocketyard`). The slice sets of the foundry (168), the bluff (8) and the bunker (32) have no region name found: the phases there are in the region's hash. The bundles served in several worlds are not mission content.

The squad and object rows the scripts place are rows of the 56578 export, in bundles served in one slice set of the world; the bundles the world shares with other worlds or serves publicly are not mission content and are not written.

**No community source was consulted.** Every flow below is read from row names and is labelled ours or inferred.

## Bundle names

Every group id of the export is the FNV-1 of a file name. The phase bundle is the world's own name; no name was found for the five encounter bundles, so each is a file named for its group id. The other slice bundles are shared with the other Plaguelands worlds or public and are not written.

| Bundle | Group id | What it holds |
|---|---|---|
| `mission_hound` | `0xcb140fae` | the phase rows (type 60), their objectives and triggers (96 rows) |
| `bundle_79d0106b` | `0x79d0106b` | slice 112: the rocketyard's three squads (21 rows) |
| `bundle_9d3694b6` | `0x9d3694b6` | slice 168: the foundry's 16 squads (154 rows) |
| `bundle_d8f569fa` | `0xd8f569fa` | slice 8: the bluff's five squads (81 rows) |
| `bundle_7aae6008` | `0x7aae6008` | slice 32: the bunker's 27 squads (168 rows) |
| `bundle_56182075` | `0x56182075` | slice 160: the trenches' 30 squads (321 rows) |

The regions `rocketyard` (slice set 112) and `turret` (160) each equal the region hash of that slice set; the slice sets 168, 8 and 32 are named by their hashes (`0x4eeec4db`, `0xd14405b8`, `0x9dc7da06`).

## Phases and objectives

Order is inferred (above): the phase and objective names. The objectives of a phase are listed in the order of the phase files.

| # | Phase row | Region (slice set) | Objectives (row group) | Encounter | The phase |
|---|---|---|---|---|---|
| 1 | `phase_rocketyard_intro` | `rocketyard` (112, the start) | `rocketyard_goto_foundry_obj` | `bundle_79d0106b` | ready; the rocketyard squads; the objective's trigger (inferred) |
| 2 | `phase_foundry_arrival` | `0x4eeec4db` (168) | `foundry_interior_enter_plaguelands_generic_objective`, `foundry_interior_kill_ai_generic_objective`, `foundry_goto_bluff_obj` | `bundle_9d3694b6` | the skiff squad; a 10 s wait (open value, ours); the interior squads, done once dead (ours); the objective's trigger (inferred) |
| 3 | `phase_bluff_plaguelands` | `0xd14405b8` (8) | `bluff_wait_until_guns_generic_objective`, `bluff_goto_bunker_objective` | `bundle_d8f569fa` | the bluff squads, done once dead (ours); the objective's trigger (inferred) |
| 4 | `phase_bunker_takedown` | `0x9dc7da06` (32) | `bunker_go_to_gun_obj`, `bunker_goto_shield_obj`, `bunker_destroy_generators_generic_obj`, `bunker_go_to_trenches_obj` | `bundle_7aae6008` | the exterior, interior and top squads (ours); the two goto triggers (inferred) |
| 5 | `phase_trenches_infiltrate` | `turret` (160) | `trenches_go_to_exterior_obj`, `trenches_destroy_aaguns_generic_obj` | `bundle_56182075` | the objective's trigger (inferred); the trench squads one after the other, each once the one before is dead (ours) |
| 6 | `phase_trenches_destroy` | `turret` (160) | `trenches_kill_tank_generic_obj` | `bundle_56182075` | the tank squads in steps (ours); a 3 s wait (open value, ours), `set_activity_complete()`, the lifetime's `end_game(30)` |

Regions: a phase's region is the slice set the bundle of its objectives is served in (inferred).

## Offline replay against the content export (synthetic, the offline replay's assist release (20 s, ours, a test value); script seconds)

`phase_foundry_arrival` begins at 23 s, `phase_bluff_plaguelands` 81, `phase_bunker_takedown` 129, `phase_trenches_infiltrate` 223, `phase_trenches_destroy` 611, `activity_complete` at about 857 s with 40 assist releases in that replay (the placeholder assist's own output; the first phase begins at 0 s). Most of it is assist waits where a player would be the real wait. This is a unit test on the content export, not a play.
The test also checks that every declared member (132 of them) is a row of its bundle with the row type of its native type, that the phases begin once each in the order above, that the start region holds the start slice, that every squad and object the encounter scripts and the phase files declare is placed (its rows change in the replay; every element of an array and every member of a class instance), and that the objectives are announced in the order of the phase files.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective*.esu`, `*_goto*.esu`). Open value, placeholder of ours.
- 30 s: how long a boss's `is_alive()` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
- 10 s: what completes the entry to the foundry. Open value, placeholder of ours.
- 3 s: the wait before the activity completes. Open value, ours.
- Which phase and objective each squad belongs to, the grouping of the squads and that each step is waited on are ours.

## Not observable (open)

Sequences, music and cinematic playback, trigger conditions, what causes a transition, counters, the objectives (nothing shows any of them), failure and retry, checkpoints and rewards are in neither the rows nor any capture.
Open: everything about the order and the slices (the way to confirm it is a lab run); the conditions of every trigger; the bundles' own triggers (their volumes carry other names); the region names of three slice sets.
Everything the scripts do about them is ours and labelled so above. Where a section waits on a trigger whose condition is inferred, it would stall in game if the trigger never fires.

## Not written

- The dialogue and music sequences, the objectives' own incoming and completion lines beyond waiting on them.
- The phases' dialogue triggers and the rocketyard's splicer ghost link.
- The bundles' triggers (the bluff's three, the bunker's four, the trenches' three captain triggers, the foundry's six; their volumes carry other names), shield barriers, scorch and light-up server objects and enemy objectives.
- The squad groups (the rows list no children).
- Checkpoints and rewards: not in the rows.

## Running it

```sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch10.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
```

The compile tests need only BullShcript; the replays skip, saying so, without `D1_BUNDLES_DIR`.

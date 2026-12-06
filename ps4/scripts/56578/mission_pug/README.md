<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# mission_pug: the project's own King of the Mountain script (build 56578)

BullShcript source for the story mission King of the Mountain (world `mission_pug`; activity 387 and 388 and the activities that name the same world). It is **ours**: written for this
project from the rows of the content export, with no live capture behind it: its phase and objective order and its slices are inferred from the row names. It is not Bungie's script: the repo holds no script for this world; the restored sets were not read for this folder. The activity host starts it with its own start-only
stub otherwise. It is the mission's own folder: load it with `D1_SCRIPTS_DIR_FOR=mission_pug=<this folder>`. It is written the way the strikes were (#506,
`tools/script-host/tools/strike-gen`) and the way the other story missions were (#515, #519); the generator is `tools/script-host/tools/story-gen` (`pug.mjs`).

Offline results only: the replay below is a unit test (`tools/script-host/test/story_batch10.test.mjs`) on the content export, with no emulator, no
client and no player. Nothing here says the mission works in game.

## Layout

| Path | What it is |
|---|---|
| `es/mission_pug/mission_pug.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/mission_pug/mission_pug/mission_pug_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/mission_pug/mission_pug/bundle_85519f31.es` | the one other bundle that holds squads, named for its group id (no name found) |
| `es/mission_pug/*.esu` | small classes for rows that come in groups (the phase objective and its variants, the cutscene class) |

## The binder is written from the rows

The world's own group (`0x4786c0e0`, 21 rows: the lifetime, its timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`; its name was not found among the names tried) is
not in this folder. The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle 0x4786c0e0`. No restored file is needed to load this folder.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **inferred** = a reading of ours from the row names, the bundle structure and the slice sets the bundles are served in, with the way to confirm it (a lab run; there is no live capture of this world); **ours** = an arrangement we chose; **open value** = a number that no row or source gives, a placeholder of ours (each is marked
`# open value: ours` in the script).

**There is no live capture of this world. No run of the live capture (Xbox 360, build 51539) exists for it, so the order is inferred from the row names: each phase's name says what it does (landing, intro to the gondola, the gondola, the mountain climb, the mountain top, the boss fight, the cave after the mountain is clear), the two cinematic phases are first and last by their names, and every phase that names a location names peak; the way to confirm it is a lab run.** Every start slice, phase order, objective order and squad assignment below is ours or inferred, and the replay below shows only that the scripts compile and run offline on the export.

**The start slice is inferred:** slice set 8 (`peak`; the world's four slice sets, 0, 8, 9 and 10, serve the same bundles). **The squads are mostly rows of the phase bundle itself** (named `<phase>.<squad>`), declared by the phase files; the one other bundle of squads is served in every slice set of the world.

The squad and object rows the scripts place are rows of the 56578 export, in bundles served in one slice set of the world; the bundles the world shares with other worlds or serves publicly are not mission content and are not written.

**No community source was consulted.** Every flow below is read from row names and is labelled ours or inferred.

## Bundle names

Every group id of the export is the FNV-1 of a file name. The phase bundle is the world's own name; no name was found for the other bundle of squads, so it is a file named for its group id. The dialogue and music bundle (`0x67755624`) is not written.

| Bundle | Group id | What it holds |
|---|---|---|
| `mission_pug` | `0x898e3eb8` | the phase rows (type 60), their objectives, triggers, squads and objects (289 rows) |
| `bundle_85519f31` | `0x85519f31` | 27 squads (dropships, Sepiks, worshippers, boss reinforcements, gondola), objects, three triggers (178 rows) |

The region `peak` equals the region hash of slice sets 8, 9 and 10 (which share one hash).

## Phases and objectives

Order is inferred (above): the phase names. The objectives of a phase are listed in the order of the phase files.

| # | Phase row | Region (slice set) | Objectives (row group) | Encounter | The phase |
|---|---|---|---|---|---|
| 1 | `phase_landing_cinematic` | `peak` (8, the start) | none | none | ready; the cinematic `bookened_cine_220_lnd` |
| 2 | `phase_intro_to_gondola` | `peak` | `obj_goto_gondola` | none | the shank and dreg squads, the gondola defence once the approach trigger fired (inferred); the gondola trigger (inferred) |
| 3 | `phase_gondola` | `peak` | `obj_start_gondola`, `obj_ride_the_gondola`, `obj_escape_gondola` | `bundle_85519f31` | the interactable object; the ridgeline squads; the escape trigger (inferred); 10 s waits (open values, ours) |
| 4 | `phase_mountain_climb` | `peak` | `obj_ascend_mountain` | `bundle_85519f31` | the campfire squads; the climb dropship once its trigger fired (inferred); the objective's trigger (inferred) |
| 5 | `phase_mountain_top` | `peak` | `obj_mountain_clear`, `obj_sepiks_investigate`, `obj_kill_worshippers`, `obj_sepiks_kill` | `bundle_85519f31` | the stealth, mid, reinforcement, dropship and top squads; the worshippers and Sepiks; done once dead (ours) |
| 6 | `phase_boss_fight` | `peak` | `obj_kill_sepiks` | `bundle_85519f31` | the boss dropships and four pairs of reinforcements, in steps (ours) |
| 7 | `phase_post_mountain_clear` | `peak` | none (inferred) | none | `set_activity_complete()`, the cinematic `bookend_cine_230_cav`, the lifetime's `end_game(30)` |

Regions: every phase is in `peak`, the one region of the world.

## Offline replay against the content export (synthetic, the offline replay's assist release (20 s, ours, a test value); script seconds)

`phase_intro_to_gondola` begins at 21 s, `phase_gondola` 64, `phase_mountain_climb` 111, `phase_mountain_top` 135, `phase_boss_fight` 271, `phase_post_mountain_clear` 394, `activity_complete` at about 394 s with 20 assist releases in that replay (the placeholder assist's own output; the first phase begins at 0 s). Most of it is assist waits where a player would be the real wait. This is a unit test on the content export, not a play.
The test also checks that every declared member (156 of them) is a row of its bundle with the row type of its native type, that the phases begin once each in the order above, that the start region holds the start slice, that every squad and object the encounter scripts and the phase files declare is placed (its rows change in the replay; every element of an array and every member of a class instance), and that the objectives are announced in the order of the phase files.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective*.esu`, `*_goto*.esu`). Open value, placeholder of ours.
- 30 s: how long a boss's `is_alive()` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
- 10 s (twice): what completes the start of the gondola and the ride. Open value, placeholder of ours.
- Which phase and objective each squad belongs to and that the steps are sequential are ours.

## Not observable (open)

Sequences, music and cinematic playback, trigger conditions, what causes a transition, counters, the objectives (nothing shows any of them), failure and retry, checkpoints and rewards are in neither the rows nor any capture.
Open: everything about the order and the slices (the way to confirm it is a lab run); what completes the gondola objectives; the conditions of every trigger; what the cinematics show.
Everything the scripts do about them is ours and labelled so above. Where a section waits on a trigger whose condition is inferred, it would stall in game if the trigger never fires.

## Not written

- The dialogue and music sequences (`0x67755624` and the phase bundle's own), the objectives' own incoming and completion lines beyond waiting on them.
- The gondola object, its shoot objects, power box and AI objective, the three AI objectives of the mountain top, the swords and vandal-drop sequences, the siva clouds, the boss door and tower gate objects, the stim and signal objects.
- The boss-fight volumes and monitor.
- The squad groups (the rows list no children).
- Checkpoints and rewards: not in the rows.

## Running it

```sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch10.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
```

The compile tests need only BullShcript; the replays skip, saying so, without `D1_BUNDLES_DIR`.

<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# mission_pitbull: the project's own Download Complete script (build 56578)

BullShcript source for the story mission Download Complete (world `mission_pitbull`; activity 393 and 394 and the activities that name the same world). It is **ours**: written for this
project from the rows of the content export, with no live capture behind it: its phase and objective order and its slices are inferred from the row names. It is not Bungie's script: the repo holds no script for this world; the restored sets were not read for this folder. The activity host starts it with its own start-only
stub otherwise. It is the mission's own folder: load it with `D1_SCRIPTS_DIR_FOR=mission_pitbull=<this folder>`. It is written the way the strikes were (#506,
`tools/script-host/tools/strike-gen`) and the way the other story missions were (#515, #519); the generator is `tools/script-host/tools/story-gen` (`pitbull.mjs`).

Offline results only: the replay below is a unit test (`tools/script-host/test/story_batch10.test.mjs`) on the content export, with no emulator, no
client and no player. Nothing here says the mission works in game.

## Layout

| Path | What it is |
|---|---|
| `es/mission_pitbull/mission_pitbull.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/mission_pitbull/mission_pitbull/mission_pitbull_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/mission_pitbull/mission_pitbull/bundle_*.es` | one file per encounter bundle (three), named for its group id (no name found for any) |
| `es/mission_pitbull/*.esu` | small classes for rows that come in groups (the phase objective and its variants, the placement class) |

## The binder is written from the rows

The world's own group (`0x4786c0e0`, 21 rows: the lifetime, its timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`; its name was not found among the names tried) is
not in this folder. The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle 0x4786c0e0`. No restored file is needed to load this folder.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **inferred** = a reading of ours from the row names, the bundle structure and the slice sets the bundles are served in, with the way to confirm it (a lab run; there is no live capture of this world); **ours** = an arrangement we chose; **open value** = a number that no row or source gives, a placeholder of ours (each is marked
`# open value: ours` in the script).

**There is no live capture of this world. No run of the live capture (Xbox 360, build 51539) exists for it, so the order is inferred from the row names: each phase's name says where it is and what it asks (the penthouse: go there, interact; the atrium: open the door, get the data, defend it; then the end), the phase bundle's objectives carry the same names, and the mission's own bundles are served in one slice set each (the courtyard 40, the penthouse 136, the atrium 0); the way to confirm it is a lab run.** Every start slice, phase order, objective order and squad assignment below is ours or inferred, and the replay below shows only that the scripts compile and run offline on the export.

**The start slice is inferred:** slice set 40 (the courtyard, no region name found: `0x1fe2db2a`), because the first phase's objective walks to the penthouse and the courtyard bundle is the mission's only other bundle before it. **The phase bundle's name was not found** (the world's name is not its group id): the root names it by its group id, `0xaf720cf5`.

The squad and object rows the scripts place are rows of the 56578 export, in bundles served in one slice set of the world; the bundles the world shares with other worlds or serves publicly are not mission content and are not written.

**No community source was consulted.** Every flow below is read from row names and is labelled ours or inferred.

## Bundle names

Every group id of the export is the FNV-1 of a file name. The phase bundle's name was not found (its group id is `0xaf720cf5`; the root names it by id); no name was found for the three encounter bundles either, so each is a file named for its group id. The dialogue and music bundle (`0x3c1908b9`) and the other slice bundles are not written.

| Bundle | Group id | What it holds |
|---|---|---|
| (no name found) | `0xaf720cf5` | the phase rows (type 60), their objectives and objects (65 rows) |
| `bundle_b3107af0` | `0xb3107af0` | slice 40: the courtyard's eight squads (40 rows) |
| `bundle_88fb49f0` | `0x88fb49f0` | slice 136: the penthouse's 15 squads and two placements (78 rows) |
| `bundle_e45dbdc3` | `0xe45dbdc3` | slice 0: the atrium's 16 squads and two placements (95 rows) |

The region `penthouse` (slice set 136) equals the region hash of that slice set; slice sets 40 and 0 are named by their hashes (`0x1fe2db2a`, `0x92a9921f`).

## Phases and objectives

Order is inferred (above): the phase names. The objectives of a phase are listed in the order of the phase files.

| # | Phase row | Region (slice set) | Objectives (row group) | Encounter | The phase |
|---|---|---|---|---|---|
| 1 | `pitbull_penthouse_goto_phase` | `0x1fe2db2a` (40, the start) | `pitbull_penthouse_goto_objective` | `bundle_b3107af0` | ready; the courtyard squads; the penthouse monitor (inferred) |
| 2 | `pitbull_penthouse_interact_phase` | `penthouse` (136) | `pitbull_penthouse_interactable_objective`, `pitbull_penthouse_terminal_objective` | `bundle_88fb49f0` | the placements and the upper and lower squads; 10 s waits (open values, ours) |
| 3 | `pitbull_atrium_open_door_phase` | `0x92a9921f` (0) | `pitbull_atrium_open_door_objective`, `pitbull_atrium_drop_down_objective` | `bundle_e45dbdc3` | the door placement and squads; a 10 s wait (open value, ours); the drop-down trigger (inferred) |
| 4 | `pitbull_atrium_get_data_phase` | `0x92a9921f` (0) | `pitbull_atrium_clear_objective` | `bundle_e45dbdc3` | the engineering squads, done once dead (ours) |
| 5 | `pitbull_atrium_defend_phase` | `0x92a9921f` (0) | `pitbull_atrium_get_data_objective`, `pitbull_atrium_clear_again_objective` | `bundle_e45dbdc3` | the get-data placement; a 10 s wait (open value, ours); the three waves in steps (ours) |
| 6 | `pitbull_end_phase` | `0x92a9921f` (0) | none (inferred) | none | a 3 s wait (open value, ours), then `set_activity_complete()` and the lifetime's `end_game(30)` |

Regions: a phase's region is the slice set the bundle of its objectives is served in (inferred).

## Offline replay against the content export (synthetic, the offline replay's assist release (20 s, ours, a test value); script seconds)

`pitbull_penthouse_interact_phase` begins at 23 s, `pitbull_atrium_open_door_phase` 48, `pitbull_atrium_get_data_phase` 82, `pitbull_atrium_defend_phase` 149, `pitbull_end_phase` 227, `activity_complete` at about 230 s with 8 assist releases in that replay (the placeholder assist's own output; the first phase begins at 0 s). Most of it is assist waits where a player would be the real wait. This is a unit test on the content export, not a play.
The test also checks that every declared member (72 of them) is a row of its bundle with the row type of its native type, that the phases begin once each in the order above, that the start region holds the start slice, that every squad and object the encounter scripts and the phase files declare is placed (its rows change in the replay; every element of an array and every member of a class instance), and that the objectives are announced in the order of the phase files.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective*.esu`, `*_goto*.esu`). Open value, placeholder of ours.
- 30 s: how long a boss's `is_alive()` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
- 10 s (four times): what completes the interaction, the terminal, the opening of the door and the get-data objective. Open value, placeholder of ours.
- 3 s: the wait before the activity completes. Open value, ours.
- Which phase and objective each squad belongs to, that the penthouse monitor is the first objective's end and that the waves are in steps are ours.

## Not observable (open)

Sequences, music and cinematic playback, trigger conditions, what causes a transition, counters, the objectives (nothing shows any of them), failure and retry, checkpoints and rewards are in neither the rows nor any capture.
Open: everything about the order and the slices (the way to confirm it is a lab run); what completes the interaction, terminal, door and data objectives; the conditions of every trigger; the region names of two slice sets.
Everything the scripts do about them is ours and labelled so above. Where a section waits on a trigger whose condition is inferred, it would stall in game if the trigger never fires.

## Not written

- The dialogue and music sequences (`0x3c1908b9`), the objectives' own incoming and completion lines beyond waiting on them.
- The archive ghost link, the clear volumes and the nav points of the phases.
- The courtyard's dummy door and control-panel objects, the spawn-ambush monitor and volume, the penthouse's door objects and fallback volumes and spawn trigger, the atrium's elevator door devices, screens, alert trigger and volumes, and the bundles' objectives.
- The squad groups (the rows list no children).
- Checkpoints and rewards: not in the rows.

## Running it

```sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch10.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
```

The compile tests need only BullShcript; the replays skip, saying so, without `D1_BUNDLES_DIR`.

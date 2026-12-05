<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# act_moon_m7_selection: the project's own The Wakening script (build 56578)

BullShcript source for the story mission The Wakening (world `act_moon_m7_selection`; activity 211 and the activities that name the same world). It is **ours**: written for this
project from the rows of the content export, with its start slice, phase and objective order and slice sequence taken from one run of the live capture (Xbox 360, build 51539) of this
same world. It is not Bungie's script: the repo holds no script for this world; the restored sets were not read for this folder. The activity host starts it with its own start-only
stub otherwise. It is the mission's own folder: load it with `D1_SCRIPTS_DIR_FOR=act_moon_m7_selection=<this folder>`. It is written the way the strikes were (#506,
`tools/script-host/tools/strike-gen`) and the way Shrine of Oryx and The Archive were (#515); the generator is `tools/script-host/tools/story-gen` (`wakening.mjs`).

Offline results only: the replay below is a unit test (`tools/script-host/test/story_batch2.test.mjs`) on the content export, with no emulator, no
client and no player. Nothing here says the mission works in game.

## Layout

| Path | What it is |
|---|---|
| `es/act_moon_m7_selection/act_moon_m7_selection.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/act_moon_m7_selection/act_moon_m7_selection/act_moon_m7_selection_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/act_moon_m7_selection/act_moon_m7_selection/enc_*.es` | one file per encounter bundle, named for its bundle |
| `es/act_moon_m7_selection/*.esu` | small classes for rows that come in groups (the phase objective and its variants) |

## The binder is written from the rows

The world's own group (`0x4786c0e0`, 21 rows: the lifetime, its timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`; its name was not found among the names tried) is
not in this folder. The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle 0x4786c0e0`. No restored file is needed to load this folder.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **capture** = the live capture (Xbox 360, build 51539) of this same world, one run
each: its values are test targets, not constants, and no timing is taken from it (phase membership comes from row-name prefixes; type-60 phase rows and trigger firing are never on its wire); **ours** =
an arrangement we chose; **inferred** = a reading of ours with the way to confirm it; **open value** = a number that no row or source gives, a placeholder of ours.

**The start slice is `capture`: slice set 8** (`accelerator`), which matches the activity table's start.

**The slice sequence is `capture`:** one run of the live capture shows 8, 48, 24, 88, 80 (`accelerator`, `moonbase`, `launchtubes`, `strength`, `selection`). The objective order in that run is `capture`: the launch tubes goto is active from 8 until the party is in 24; the selection goto is active in 24 and then 88; the hall goto and the boss kill are served in 80. The trigger rows served agree with the phases they belong to (`pt_crota` of the boss phase among them).

**The last phase is inferred.** `moon_m7_phase_selection_final` has no objective and no other row; it is placed after the boss. **The accelerator phase is not scripted:** `moon_m7_phase_accelerator` is never seen in the capture, nothing says where it plays, and the root does not declare it (open). Slice 8 is the accelerator's region, which is the start.

**The squads are the ones one run of the live capture serves.** The twist troopers (`sq_twist_left_trooper`, `sq_twist_right_trooper` of `enc_selection_m7`) and, on the load of slice 88, the first two exploders (`sq_m7_exploder1`, `sq_m7_exploder2` of `enc_strength_m7`). Where and when each is placed is ours. The boss is no squad one run of the live capture serves.

**No community source was consulted.** Every flow below is read from row names and is labelled ours or inferred.

## Bundle names

Every group id of the export is the FNV-1 of a file name. The phase bundle is the world's own name; the three encounters matched a name (`enc_<region>_m7`); the other bundles of the world hold no name found.

| Bundle | Group id | What it holds |
|---|---|---|
| `act_moon_m7_selection` | `0xf8725c53` | the six phase rows (type 60; five are played), their objectives, triggers and volumes (43 rows) |
| `enc_selection_m7` | `0x1bf75a33` | the selection chamber (slice set 80): twist, hall, cave, deck, arena, Crota's spawns (473 rows) |
| `enc_strength_m7` | `0x7da1d57c` | strength (slice set 88): exploders, shriekers, wizard (57 rows) |
| `enc_launchtubes_m7` | `0x52f0f353` | the launch tubes (slice set 24): gates and squads (135 rows; not served by the capture, not written) |

The regions `accelerator` 8, `launchtubes` 24, `moonbase` 48, `selection` 80 and `strength` 88 each equal the region hash of that slice set, which is the check that a match is not a hash coincidence.

## Phases and objectives

Order is `capture` except the last phase, which is inferred (above). The objectives of a phase are listed in the order one run of the live capture shows them.

| # | Phase row | Region (slice set) | Objectives (row group) | Encounter | The phase |
|---|---|---|---|---|---|
| 1 | `moon_m7_phase_launchtubes` | `accelerator` (8, the start) | goto | none | ready, then the goto to the launch tubes |
| 2 | `moon_m7_phase_selection` | `selection` (80) | goto | `enc_strength_m7` | the two exploders, then the goto through Strength |
| 3 | `moon_m7_phase_selection_hall` | `selection` (80) | goto | `enc_selection_m7` | the two twist troopers, then the hall goto |
| 4 | `moon_m7_phase_selection_boss` | `selection` (80) | kill | none | Crota's trigger, a 10 s wait (open value), then the kill is done |
| 5 | `moon_m7_phase_selection_final` | `selection` (80) | none (inferred) | none | a 3 s wait (ours), then `set_activity_complete()` and the lifetime's `end_game(30)` |

Regions: the first phase plays in the start slice (its goto is done on entering 24); the selection phases play in `selection` (80), the slice their names carry (the selection goto is active in 24 and 88 before it).

## Replay

Against the content export, with the lab assist (20 s) releasing the player-only waits: `moon_m7_phase_launchtubes` begins at 0 s, `moon_m7_phase_selection` 23, `moon_m7_phase_selection_hall` 46, `moon_m7_phase_selection_boss` 68, `moon_m7_phase_selection_final` 101, `activity_complete` at about 105 s with 4 assists. Most of it is assist waits where a player would be the real wait.
The test also checks that every declared member (28 of them) is a row of its bundle with the row type of its native type, and that the objectives are announced in the order one run of the live capture shows.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective*.esu`, `*_goto*.esu`). Open value, placeholder of ours.
- 30 s: how long a boss's `is_alive()` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
- 10 s: how long the boss objective waits after the Crota trigger (`moon_m7_phase_selection_boss`): nothing in the rows or the capture says what kills the boss. Open value, placeholder of ours.
- 3 s: the wait before the activity completes. Ours.

## Not observable (open)

Dialogue, music and cinematics, trigger conditions, what causes a transition, counters, failure and retry, checkpoints and rewards are in neither the rows nor the capture.
Open: the accelerator phase (never seen, position unknown, not declared); what the boss is and what kills it; the rest of the selection bundle.
Everything the scripts do about them is ours and labelled so above.

## Not written

- The mission's dialogue and music sequences (the audio bundle, the crota chant) and the objectives' own incoming and completion lines beyond waiting on them.
- The accelerator phase (`moon_m7_phase_accelerator`, no rows), the selection dialogue trigger (`pt_selection_phase_dialog_a`), the arena volume and nav point of the boss phase, and the phases' location rows beyond a declaration.
- The rest of the selection bundle (twist knights and troopers, hall, cave, deck and ogre, the arena squads and minions, Crota's thrall spawns, the oversoul prefab, the flame sequences) and of the strength bundle (the other four exploders, shriekers, the wizard).
- The other slice bundles (patrols, chests, coils, events, ambient squads of the world).
- Checkpoints and rewards: not in the rows.

## Running it

```sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch2.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
```

The compile tests need only BullShcript; the replays skip, saying so, without `D1_BUNDLES_DIR`.

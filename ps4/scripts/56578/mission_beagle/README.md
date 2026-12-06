<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# mission_beagle: the project's own The Walls Come Down script (build 56578)

BullShcript source for the story mission The Walls Come Down (world `mission_beagle`; activity 389 and 390 and the activities that name the same world). It is **ours**: written for this
project from the rows of the content export, with no live capture behind it: its phase and objective order and its slices are inferred from the row names. It is not Bungie's script: the repo holds no script for this world; the restored sets were not read for this folder. The activity host starts it with its own start-only
stub otherwise. It is the mission's own folder: load it with `D1_SCRIPTS_DIR_FOR=mission_beagle=<this folder>`. It is written the way the strikes were (#506,
`tools/script-host/tools/strike-gen`) and the way the other story missions were (#515, #519); the generator is `tools/script-host/tools/story-gen` (`beagle.mjs`).

Offline results only: the replay below is a unit test (`tools/script-host/test/story_batch10.test.mjs`) on the content export, with no emulator, no
client and no player. Nothing here says the mission works in game.

## Layout

| Path | What it is |
|---|---|
| `es/mission_beagle/mission_beagle.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/mission_beagle/mission_beagle/mission_beagle_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/mission_beagle/mission_beagle/bundle_*.es` | one file per encounter bundle (four), named for its group id (no name found for any) |
| `es/mission_beagle/*.esu` | small classes for rows that come in groups (the phase objective and its variants, the goto-area variant) |

## The binder is written from the rows

The world's own group (`0x4786c0e0`, 21 rows: the lifetime, its timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`; its name was not found among the names tried) is
not in this folder. The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle 0x4786c0e0`. No restored file is needed to load this folder.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **inferred** = a reading of ours from the row names, the bundle structure and the slice sets the bundles are served in, with the way to confirm it (a lab run; there is no live capture of this world); **ours** = an arrangement we chose; **open value** = a number that no row or source gives, a placeholder of ours (each is marked
`# open value: ours` in the script).

**There is no live capture of this world. No run of the live capture (Xbox 360, build 51539) exists for it, so the order is inferred from the row names: each phase's name says where it goes (highway, breach, graveyard, rocketyard) and its objective rows name that place as the phase's location, the intro and the reveal are first and last by their names, and the mission's own bundles are served in the slice set of the same name; the way to confirm it is a lab run.** Every start slice, phase order, objective order and squad assignment below is ours or inferred, and the replay below shows only that the scripts compile and run offline on the export.

**The start slice is inferred:** slice set 88 (`highway`). The bundles served in several worlds (the other Plaguelands missions') are not mission content.

The squad and object rows the scripts place are rows of the 56578 export, in bundles served in one slice set of the world; the bundles the world shares with other worlds or serves publicly are not mission content and are not written.

**No community source was consulted.** Every flow below is read from row names and is labelled ours or inferred.

## Bundle names

Every group id of the export is the FNV-1 of a file name. The phase bundle is the world's own name; no name was found for the four encounter bundles, so each is a file named for its group id. The other slice bundles are shared with the other Plaguelands worlds or public and are not written.

| Bundle | Group id | What it holds |
|---|---|---|
| `mission_beagle` | `0xe2277a66` | the phase rows (type 60), their objectives and triggers (60 rows) |
| `bundle_d7bf1a45` | `0xd7bf1a45` | slice 88: the highway's fodder, sniper, skiff and ketch squads (44 rows) |
| `bundle_e5211e7b` | `0xe5211e7b` | slice 16: the breach's squads and two triggers (74 rows) |
| `bundle_2abcc44b` | `0x2abcc44b` | slice 56: the graveyard's six cutter squads (31 rows) |
| `bundle_9cf102d4` | `0x9cf102d4` | slice 112: the rocketyard's Hive and Fallen squads (76 rows) |

The regions `highway` (slice set 88), `breach` (16), `graveyard` (56) and `rocketyard` (112) each equal the region hash of that slice set.

## Phases and objectives

Order is inferred (above): the phase names. The objectives of a phase are listed in the order of the phase files.

| # | Phase row | Region (slice set) | Objectives (row group) | Encounter | The phase |
|---|---|---|---|---|---|
| 1 | `phase_highway_intro` | `highway` (88, the start) | none (inferred) | none | ready; ends at once |
| 2 | `phase_highway_gameplay` | `highway` (88) | `obj_goto_breach` | `bundle_d7bf1a45` | the highway squads; the objective's trigger (inferred) |
| 3 | `phase_goto_graveyard` | `breach` (16) | `obj_goto_graveyard` | `bundle_e5211e7b` | the breach squads; the objective's trigger (inferred) |
| 4 | `phase_scan_graveyard` | `graveyard` (56) | `obj_scannables` | `bundle_2abcc44b` | the scan objects; the cutter squads; the scan trigger (inferred) |
| 5 | `phase_goto_rocketyard` | `graveyard` (56) | `obj_goto_rocketyard` | none | the objective's trigger (inferred) |
| 6 | `phase_rocketyard_boss` | `rocketyard` (112) | `obj_kill_hive` | `bundle_9cf102d4` | the Hive squads, done once dead (ours) |
| 7 | `phase_siva_reveal` | `rocketyard` (112) | `obj_sensor_grid`, `obj_clear_out_hostiles` | `bundle_9cf102d4` | a 10 s wait (open value, ours); the Fallen groups, done once dead (ours); a 3 s wait, `set_activity_complete()`, the lifetime's `end_game(30)` |

Regions: a phase's region is the slice set its objective's destination or its bundle is served in (inferred).

## Offline replay against the content export (synthetic, the offline replay's assist release (20 s, ours, a test value); script seconds)

`phase_highway_gameplay` begins at 1 s, `phase_goto_graveyard` 24, `phase_scan_graveyard` 46, `phase_goto_rocketyard` 68, `phase_rocketyard_boss` 92, `phase_siva_reveal` 137, `activity_complete` at about 218 s with 9 assist releases in that replay (the placeholder assist's own output; the first phase begins at 0 s). Most of it is assist waits where a player would be the real wait. This is a unit test on the content export, not a play.
The test also checks that every declared member (81 of them) is a row of its bundle with the row type of its native type, that the phases begin once each in the order above, that the start region holds the start slice, that every squad and object the encounter scripts and the phase files declare is placed (its rows change in the replay; every element of an array and every member of a class instance), and that the objectives are announced in the order of the phase files.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective*.esu`, `*_goto*.esu`). Open value, placeholder of ours.
- 30 s: how long a boss's `is_alive()` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
- 10 s: what completes the sensor grid. Open value, placeholder of ours.
- 3 s: the wait before the activity completes. Open value, ours.
- Which phase and objective each squad belongs to and that the steps are sequential are ours.

## Not observable (open)

Sequences, music and cinematic playback, trigger conditions, what causes a transition, counters, the objectives (nothing shows any of them), failure and retry, checkpoints and rewards are in neither the rows nor any capture.
Open: everything about the order and the slices (the way to confirm it is a lab run); what the sensor grid waits for; the conditions of every trigger; the highway's dialogue trigger (no volume row of its own name); the seven sniper and five hall squads of the breach (their names are also rows of public bundles of the world, which the offline host cannot tell apart).
Everything the scripts do about them is ours and labelled so above. Where a section waits on a trigger whose condition is inferred, it would stall in game if the trigger never fires.

## Not written

- The dialogue and music sequences (`0xdf5c1ea0` and the phase bundle's own), the objectives' own incoming and completion lines beyond waiting on them.
- The breach's seven sniper squads and five hall squads (names shared with public bundles of the world), the bundles' objectives, the rocketyard's laser wall, blocker and Hive attack object.
- The siva-stalk ghost link and the highway's dialogue trigger.
- The squad groups (the rows list no children).
- Checkpoints and rewards: not in the rows.

## Running it

```sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch10.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
```

The compile tests need only BullShcript; the replays skip, saying so, without `D1_BUNDLES_DIR`.

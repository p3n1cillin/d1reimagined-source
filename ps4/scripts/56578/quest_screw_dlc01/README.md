<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# quest_screw_dlc01: the project's own Ritual of Sacrifice script (build 56578)

BullShcript source for the story mission Ritual of Sacrifice (world `quest_screw_dlc01`; activity 213 and 612 and the activities that name the same world). It is **ours**: written for this
project from the rows of the content export, with no live capture behind it: its phase and objective order and its slices are inferred from the row names. It is not Bungie's script: the repo holds no script for this world; the restored sets were not read for this folder. The activity host starts it with its own start-only
stub otherwise. It is the mission's own folder: load it with `D1_SCRIPTS_DIR_FOR=quest_screw_dlc01=<this folder>`. It is written the way the strikes were (#506,
`tools/script-host/tools/strike-gen`) and the way the other story missions were (#515, #519); the generator is `tools/script-host/tools/story-gen` (`screw.mjs`).

Offline results only: the replay below is a unit test (`tools/script-host/test/story_batch10.test.mjs`) on the content export, with no emulator, no
client and no player. Nothing here says the mission works in game.

## Layout

| Path | What it is |
|---|---|
| `es/quest_screw_dlc01/quest_screw_dlc01.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/quest_screw_dlc01/quest_screw_dlc01/quest_screw_dlc01_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/quest_screw_dlc01/quest_screw_dlc01/bundle_*.es` | one file per encounter bundle (two), named for its group id (no name found for any) |
| `es/quest_screw_dlc01/*.esu` | small classes for rows that come in groups (the phase objective and its variants, the goto-area variant) |

## The binder is written from the rows

The world's own group (`0x4786c0e0`, 21 rows: the lifetime, its timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`; its name was not found among the names tried) is
not in this folder. The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle 0x4786c0e0`. No restored file is needed to load this folder.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **inferred** = a reading of ours from the row names, the bundle structure and the slice sets the bundles are served in, with the way to confirm it (a lab run; there is no live capture of this world); **ours** = an arrangement we chose; **open value** = a number that no row or source gives, a placeholder of ours (each is marked
`# open value: ours` in the script).

**There is no live capture of this world. No run of the live capture (Xbox 360, build 51539) exists for it, so the order is inferred from the row names: the phase rows carry the numbers 00 to 03 in their names (goto, kill, boss, end), the phases that name a location name strength, and the mission's own bundles are served in that one slice set (88), where the encounter's squads are named entrance, mid and final; slice sets 8, 16 and 48 are public and the other slice sets' bundles are shared with other worlds; the way to confirm it is a lab run.** Every start slice, phase order, objective order and squad assignment below is ours or inferred, and the replay below shows only that the scripts compile and run offline on the export.

**The start slice is inferred:** slice set 88 (`strength`).

The squad and object rows the scripts place are rows of the 56578 export, in bundles served in one slice set of the world; the bundles the world shares with other worlds or serves publicly are not mission content and are not written.

**No community source was consulted.** Every flow below is read from row names and is labelled ours or inferred.

## Bundle names

Every group id of the export is the FNV-1 of a file name. The phase bundle is the world's own name; no name was found for the two encounter bundles, so each is a file named for its group id. The other slice bundles are public or shared with other worlds and are not written.

| Bundle | Group id | What it holds |
|---|---|---|
| `quest_screw_dlc01` | `0x6eac4853` | the phase rows (type 60), their objectives and triggers (36 rows) |
| `bundle_b3127db4` | `0xb3127db4` | slice 88: the entrance and mid squads, the gate objects, two triggers (48 rows) |
| `bundle_1870f9a8` | `0x1870f9a8` | slice 88: the final encounter's 22 squads, the door and urn objects (253 rows) |

The region `strength` equals the region hash of slice set 88.

## Phases and objectives

Order is inferred (above): the numbers in the phase names. The objectives of a phase are listed in the order of the phase files.

| # | Phase row | Region (slice set) | Objectives (row group) | Encounter | The phase |
|---|---|---|---|---|---|
| 1 | `screw_goto_phase00` | `strength` (88, the start) | `pf_goto_temple` | `bundle_b3127db4` | ready; the entrance squads; the objective's trigger (inferred) |
| 2 | `screw_kill_phase01` | `strength` (88) | `trigger_volume_objective` | `bundle_b3127db4` | the mid squads; the objective's trigger (inferred) |
| 3 | `screw_boss_phase02` | `strength` (88) | `screw_phase02_objective`, `screw_phase02_endure_objective` | `bundle_1870f9a8` | five waves and the two ogres, each once the one before is dead (ours); a 10 s wait (open value, ours) |
| 4 | `screw_end_phase03` | `strength` (88) | none (inferred) | none | a 3 s wait (open value, ours), then `set_activity_complete()` and the lifetime's `end_game(30)` |

Regions: every phase is in `strength` (88), the one slice set whose bundles are the mission's own.

## Offline replay against the content export (synthetic, the offline replay's assist release (20 s, ours, a test value); script seconds)

`screw_kill_phase01` begins at 23 s, `screw_boss_phase02` 46, `screw_end_phase03` 186, `activity_complete` at about 189 s with 8 assist releases in that replay (the placeholder assist's own output; the first phase begins at 0 s). Most of it is assist waits where a player would be the real wait. This is a unit test on the content export, not a play.
The test also checks that every declared member (46 of them) is a row of its bundle with the row type of its native type, that the phases begin once each in the order above, that the start region holds the start slice, that every squad and object the encounter scripts and the phase files declare is placed (its rows change in the replay; every element of an array and every member of a class instance), and that the objectives are announced in the order of the phase files.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective*.esu`, `*_goto*.esu`). Open value, placeholder of ours.
- 30 s: how long a boss's `is_alive()` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
- 10 s: what completes the endure objective. Open value, placeholder of ours.
- 3 s: the wait before the activity completes. Open value, ours.
- Which objective each squad belongs to, that the waves are in the order a to e and that the ogres come last are ours.

## Not observable (open)

Sequences, music and cinematic playback, trigger conditions, what causes a transition, counters, the objectives (nothing shows any of them), failure and retry, checkpoints and rewards are in neither the rows nor any capture.
Open: everything about the order and the slices (the way to confirm it is a lab run); what the endure objective waits for; the approach trigger; the conditions of every trigger; the slices other than 88 the mission may visit.
Everything the scripts do about them is ours and labelled so above. Where a section waits on a trigger whose condition is inferred, it would stall in game if the trigger never fires.

## Not written

- The dialogue and music sequences, the objectives' own incoming and completion lines beyond waiting on them.
- The gate, door and urn objects, the cloud spawner on the players, the strength entrance and mid objectives and the final objective, the summon and arena monitors and volumes, the approach trigger's volume.
- The slice sets other than 88 (public, or bundles shared with other worlds).
- The squad groups (the rows list no children).
- Checkpoints and rewards: not in the rows.

## Running it

```sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch10.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
```

The compile tests need only BullShcript; the replays skip, saying so, without `D1_BUNDLES_DIR`.

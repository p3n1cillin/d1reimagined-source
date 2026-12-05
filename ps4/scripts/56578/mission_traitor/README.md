<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# mission_traitor: the project's own Queen's Ransom script (build 56578)

BullShcript source for the story mission Queen's Ransom (world `mission_traitor`; activity 218 and the activities that name the same world). It is **ours**: written for this
project from the rows of the content export, with its start slice, phase and objective order and slice sequence taken from one run of the live capture (Xbox 360, build 51539) of this
same world. It is not Bungie's script: the repo holds no script for this world; the restored sets were not read for this folder. The activity host starts it with its own start-only
stub otherwise. It is the mission's own folder: load it with `D1_SCRIPTS_DIR_FOR=mission_traitor=<this folder>`. It is written the way the strikes were (#506,
`tools/script-host/tools/strike-gen`) and the way the other story missions were (#515, #519, #524); the generator is `tools/script-host/tools/story-gen` (`traitor.mjs`).

Offline results only: the replay below is a unit test (`tools/script-host/test/story_batch7.test.mjs`) on the content export, with no emulator, no
client and no player. Nothing here says the mission works in game.

## Layout

| Path | What it is |
|---|---|
| `es/mission_traitor/mission_traitor.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/mission_traitor/mission_traitor/mission_traitor_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/mission_traitor/mission_traitor/bundle_*.es` | one file per encounter bundle, named for its group id (no name found for either) |
| `es/mission_traitor/*.esu` | small classes for rows that come in groups (the phase objective and its variants, no other class) |

## The binder is written from the rows

The world's own group (`0x4786c0e0`, 21 rows: the lifetime, its timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`; its name was not found among the names tried) is
not in this folder. The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle 0x4786c0e0`. No restored file is needed to load this folder.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **capture** = one run of the live capture (Xbox 360, build 51539) of this same world:
its values are test targets, not constants, and no timing is taken from it (phase membership comes from row-name prefixes; type-60 phase rows, trigger firing and cinematic state are never on its wire);
**ours** = an arrangement we chose; **inferred** = a reading of ours with the way to confirm it; **open value** = a number that no row or source gives, a placeholder of ours (each is marked
`# open value: ours` in the script).

**The start slice is `capture`: slice set 224** (`warp_ruins`), which matches the fixture. Slices 224 and 32 are served by public hosts; their content is not part of the mission script.

**The slice sequence is `capture`:** one run of the live capture shows 224, 32, 96, 192 (`warp_ruins` is slice set 224, `lower_tower` 96 and `tower` 192; `complex` is slice set 32, which is public too and not used). The objective order in that run is `capture`: enter the lower tower in 224; eliminate the vanguard and then the tower elevator in 96 (the activation order differs from the rows' index order, which the script follows from that run); ascend the tower in 96 and then 192; cross the chasm, find the boss and kill the boss in 192; then the activity completes. The type-60 order of the phase rows in that run is `capture` for five of them (lower tower main, elevator, cross, find, kill); the sixth (`phase_tower_outro`) is **inferred** last.

**The squads are the ones one run of the live capture shows change; which phase and objective each belongs to is ours.** The lower tower's squads, served on the entry to 96, in the order that run shows them (one Vex squad; the Fallen sniper and reinforcements, a second Vex squad and the cloud squad; the major Vandal blade squad); the tower's squads, served on the entry to 192, in the order that run shows them, split by us over the chasm, find-boss and kill-boss objectives by their names. The bundle served on the entry to 192 that holds only blocks and a volume (`0x4c527387`) is not written.

**Trigger rows are `row`; what each gates is inferred.** The goto objectives' triggers end their objectives (inferred from the names). The tower bundle's skiff and spawn triggers, the phase monitors and the music-cue trigger (no phase prefix) are declared; what they gate is not observed.

**No community source was consulted.** Every flow below is read from row names and is labelled ours or inferred.

## Bundle names

Every group id of the export is the FNV-1 of a file name. The phase bundle is the world's own name (`mission_traitor`); no name was found for the two script bundles of the visited slices, so each is a file named for its group id. The phase bundle also holds the mission's dialogue and music sequences (not written).

| Bundle | Group id | What it holds |
|---|---|---|
| `mission_traitor` | `0x532e5a33` | the six phase rows (type 60), their objectives, triggers, volumes and the dialogue and music sequences (86 rows) |
| `bundle_253d3c66` | `0x253d3c66` | the lower tower: the Vex and Fallen squads, the cloud squad, the elevator object, the gravity lift shield (76 rows) |
| `bundle_8a595800` | `0x8a595800` | the tower: the chasm, boss, adds, Shank and captain squads, the skiffs, the warp gate prefabs, the triggers (180 rows) |

The regions `warp_ruins` 224, `lower_tower` 96 and `tower` 192 each equal the region hash of that slice set.

## Phases and objectives

Order is `capture` except the last phase, which is inferred (above). The objectives of a phase are listed in the order one run of the live capture shows them.

| # | Phase row | Region (slice set) | Objectives (row group) | Encounter | The phase |
|---|---|---|---|---|---|
| 1 | `phase_lower_tower_main` | `warp_ruins` (224, the start) | enter the lower tower (goto) | none | ready; the objective's trigger; a location, a monitor and the music-cue trigger declared |
| 2 | `phase_lower_tower_elevator` | `lower_tower` (96) | eliminate the vanguard, then the tower elevator | `bundle_253d3c66` | the Vex and Fallen squads, then the Vex and cloud squads, each done once dead (ours) |
| 3 | `phase_tower_cross` | `lower_tower` (96, then 192) | ascend the tower (goto), cross the chasm (goto) | `bundle_253d3c66`, `bundle_8a595800` | the major Vandal squad; the chasm squads; the two triggers |
| 4 | `phase_tower_find` | `tower` (192) | find the boss (goto) | `bundle_8a595800` | the boss and end cloud squads; the trigger |
| 5 | `phase_tower_kill` | `tower` (192) | kill the boss | `bundle_8a595800` | seven squad steps, each done once dead (ours), then the boss squad |
| 6 | `phase_tower_outro` | `tower` (192) | none | none | `set_activity_complete()` after a short wait (open value), the lifetime's `end_game(30)` |

Regions: a phase's region is the slice its first objective is served in in that run.

## Offline replay against the content export (synthetic, the offline replay's assist release (20 s, ours, a test value); script seconds)

`phase_lower_tower_elevator` begins at 23 s, `phase_tower_cross` 70, `phase_tower_find` 116, `phase_tower_kill` 140, `phase_tower_outro` 309, `activity_complete` at 312 s with 14 assists (the first phase begins at 0 s). Most of it is assist waits where a player would be the real wait. This is a unit test on the content export, not a play.
The test also checks that every declared member (72 of them) is a row of its bundle with the row type of its native type, that the phases begin once each in the order above, that the start region holds the start slice, and that the objectives are announced in the order one run of the live capture shows.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective*.esu`, `*_goto*.esu`). Open value, placeholder of ours.
- 30 s: how long a boss's `is_alive()` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
- 3 s: the wait before the activity completes. Open value, ours.
- Which squads each objective counts, that the kill-boss steps are sequential and that the boss squad is what the kill counts are ours.

## Not observable (open)

Sequences, music and cinematic playback, trigger conditions, what causes a transition, counters, the objectives one run of the live capture never shows, failure and retry, checkpoints and rewards are in neither the rows nor the capture.
Open: what the elevator objective waits for; what the vanguard is; what the skiff and spawn triggers of the tower gate; the conditions of every trigger; the cinematics; the last phase.
A section that waits on an in-game trigger whose condition is inferred from its row name would stall the mission in game if that trigger never fires (open). Everything the scripts do about them is ours and labelled so above.

## Not written

- The dialogue and music sequences and the objectives' own incoming and completion lines beyond waiting on them.
- The elevator phase's invisible device and object, the kill-Fallen volume and action point, the kill phase's defend-ghost action point, the bridge guardian filter, the nav points and the jump, grav and citadel volumes.
- The lower tower's other Vex and Fallen squads, major captain, entrance squad, lift shield, bridge cage, dynamic and explosive objects, triggers and monitor; the tower's other skiffs, second-tier adds, warp gate prefabs, escort prefab, monitors, boss capture performance, captain announce and kill volumes; the blocks bundle (`0x4c527387`).
- The firing areas and the squad groups (the rows list no children).
- Checkpoints and rewards: not in the rows.

## Running it

```sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch7.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
```

The compile tests need only BullShcript; the replays skip, saying so, without `D1_BUNDLES_DIR`.

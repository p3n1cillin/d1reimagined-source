<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# quest_scissors: the project's own A Ranger Lost script (build 56578)

BullShcript source for the quest A Ranger Lost (world `quest_scissors`; activity 265). It is **ours**: written for this
project from the rows of the content export. It is not Bungie's script: the repo holds no script for this world; the restored sets were not read for this folder.
The activity host starts it with its own start-only stub otherwise. It is the mission's own folder: load it with `D1_SCRIPTS_DIR_FOR=quest_scissors=<this folder>`. It is
written the way the strikes were (#506, `tools/script-host/tools/strike-gen`) and the way the other story missions were (#515, #519, #530); the generator is
`tools/script-host/tools/story-gen` (`scissors.mjs`).

Offline results only: the replay below is a unit test (`tools/script-host/test/story_batch14.test.mjs`) on the content export, with no emulator, no
client and no player. Nothing here says the mission works in game.

## There is no capture behind this script

**No live capture of this world exists** (no run of the live capture, Xbox 360, build 51539, covers it). So nothing is taken from one: the order of the phases and objectives,
the start slice, the squad assignments and every wait below are inferred from the row names, the bundle structure and the slice sets (the way #530 did for King of the Mountain,
The Plaguelands and The Iron Tomb), and the way to confirm them is a lab run.

The world has 28 slice sets (a slice set 169 is added beside 168 for the opening: both are `southern_tides`); our world table starts the world in slice set 0 (`ps4/fixtures/56578/scripts/activities.txt`, activity 265: `start=0`, a stand-in) and the script starts in `southern_tides`, the region of slice set 169, whose state hash is the FNV-1 of `phase_opening_cri` (inferred: a state belongs to the mission phase it is named for). The one encounter bundle is served in slice set 104 (`northern_tides`) only. The world table is not changed in this change; with no capture, which slice set a party really starts in is not known.

**Joining it:** the activity's join rule needs flag 2487 (read from `activity-rule-programs.json`; that the flag means Hunter is an inference). Run it with a Hunter character.

## Layout

| Path | What it is |
|---|---|
| `es/quest_scissors/quest_scissors.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/quest_scissors/quest_scissors/quest_scissors_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/quest_scissors/quest_scissors/bundle_*.es` | one file per encounter bundle (one), named for its group id (no name found for any) |
| `es/quest_scissors/*.esu` | small classes for rows that come in groups (the cutscene class, the interaction class and the objective classes) |

## The binder is written from the rows

The world's own group (`0x4786c0e0`, 21 rows: the lifetime, its timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`; its name was not found among the names tried) is
not in this folder. The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle 0x4786c0e0`. No restored file is needed to load this folder.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **inferred** = a reading of ours from the row names, the bundle structure and the slice sets the bundles are served in, with the way to confirm it (a lab run);
**ours** = an arrangement we chose; **open value** = a number that no row or source gives, a placeholder of ours (each is marked `# open value: ours` in the script).
Nothing is labelled capture: there is none.

**The phases** are the five type-60 rows (`phase_opening_cri`, `phase_northerntides_goto`, `phase_northerntides_track`, `phase_northerntides_kill`, `phase_northerntides_gate`); the order is ours, inferred from their names (the export's row order is kill, goto, track, gate, opening; its objective rows are kill, ghost, tvo, goto). There is no end phase row: the last phase completes the activity (ours). **The objectives** are `pf_obj_northerntides_goto` (an incoming and a completion line and a trigger with no volume row, bound to the phase's `northern_tides` location), `pf_obj_northerntides_tvo` (a trigger with its volume), `pf_obj_northerntides_kill` and `pf_obj_northerntides_ghost` (an incoming and a completion line, no trigger); the opening phase has none.

**The squads** are the encounter bundle's (`0xe33925e9`, served in slice set 104: 17 squads, four of the steps and six ambush squads with their six clouds, the dead Ghost's interaction and one monitor with its volume) with the kill and gate phases. Which squad belongs to which step is inferred from the names: the last ambush squad waits for the monitor `pm_ambush06_spawn` of its own name. The order of the groups is ours. The world's second own bundle (`0x0c9a43ed`: six dialogue sequences, the music, two triggers with volumes and a monitor) is served in every slice set and is not written.

The squad and object rows the scripts place are rows of the 56578 export, in bundles served in the world's own slice sets; the bundles the world shares with other worlds or serves publicly are not mission content and are not written.

**No community source was consulted.** Every flow below is read from row names and is labelled ours or inferred.

## Bundle names

Every group id of the export is the FNV-1 of a file name. The phase bundle is the world's own name (`quest_scissors`: the FNV-1 of that name is the bundle's group id); no name was found for the encounter bundle, so it is a file named for its group id. The regions `southern_tides` and `northern_tides` are the FNV-1 names of the region hashes.

| Bundle | Group id | What it holds |
|---|---|---|
| `quest_scissors` | `0x7f205ec1` | the phase rows (type 60), the four objectives, the opening cinematic and the nav points (33 rows) |
| (`0x0c9a43ed`) | `0x0c9a43ed` | six dialogue sequences, the music, two triggers with volumes and a monitor (14 rows); not written |
| `bundle_e33925e9` | `0xe33925e9` | slice set 104: the Northern Tides, 17 squads, the dead Ghost's interaction, a monitor and kill volumes (75 rows) |

The regions `southern_tides` (slice sets 168 and 169) and `northern_tides` (104) equal the region hashes of those slice sets.

## Phases and objectives

Order is inferred (above): the phase names (not the export's row order). The objectives of a phase are listed in the order of the phase files.

| # | Phase row | Region (slice set) | Objectives (row group) | Encounter | The phase |
|---|---|---|---|---|---|
| 1 | `phase_opening_cri` | `southern_tides` (168 and 169; 169 is the start) | none | none | ready; the opening cinematic `pf_135a_wil` |
| 2 | `phase_northerntides_goto` | `northern_tides` (104) | `pf_obj_northerntides_goto` | none | the objective's own trigger, bound to the `northern_tides` location (inferred) |
| 3 | `phase_northerntides_track` | `northern_tides` | `pf_obj_northerntides_tvo` | none | the objective's trigger and volume (inferred) |
| 4 | `phase_northerntides_kill` | `northern_tides` | `pf_obj_northerntides_kill` | `bundle_e33925e9` | the steps squads, the ambush in three groups, the last on its monitor (inferred) |
| 5 | `phase_northerntides_gate` | `northern_tides` | `pf_obj_northerntides_ghost` | `bundle_e33925e9` | the dead Ghost's interaction used (ours); a 3 s wait (open value, ours); `set_activity_complete()` and the lifetime's `end_game(30)` |

Regions: the world has 28 slice sets; the phases use two of them.

## Offline replay against the content export (synthetic, the offline replay's assist release (20 s, ours, a test value); script seconds)

`phase_northerntides_goto` begins at 21 s, `phase_northerntides_track` 44, `phase_northerntides_kill` 66, `phase_northerntides_gate` 196, `activity_complete` at about 222 s with 10 assist releases in that replay (the placeholder assist's own output; the first phase begins at 0 s). Most of it is assist waits where a player would be the real wait. This is a unit test on the content export, not a play.
The test also checks that every declared member (38 of them) is a row of its bundle with the row type of its native type, that the phases begin once each in the order above, that the start region holds the start slice, that every squad and object the encounter scripts and the phase files declare is placed (its rows change in the replay; every element of an array and every member of a class instance), and that the objectives are announced in the order of the phase files.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective*.esu`). Open value, placeholder of ours.
- 30 s: how long a boss's `is_alive()` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
- 3 s: the pause before the end. Open value, ours.
- The order of the squad groups, which monitor the last ambush squad waits for, that the Ghost is used and that the objective waits on it are ours.

## Not observable (open)

Sequences, music and cinematic playback, trigger conditions, what causes a transition, counters, the objectives (there is no capture), failure and retry, checkpoints and rewards are in the rows only as names.
Open: everything about the order and the slices (the way to confirm it is a lab run); what the track and goto triggers do; what completes the gate in the real mission; the conditions of every trigger and monitor.
Everything the scripts do about them is ours and labelled so above. Where a section waits on a trigger or a monitor whose condition is inferred, it would stall in game if the trigger never fires.

## Not written

- The dialogue bundle and the second bundle's sequences and triggers, the music, the objectives' own incoming and completion lines beyond waiting on them, the nav points.
- The enemy objective and its side gate, the Vex warpgate prefab (a squad, its gate squad and an animated object), the guards fallback volume, the kill volumes, the clouds' members, the squad in slice set 168 (`0x2f79b0c7`).
- The firing areas and influencer sets, the squad groups (the rows list no children) and the globals.
- Checkpoints and rewards: not in the rows.

## Running it

```sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch14.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
```

The compile tests need only BullShcript; the replays skip, saying so, without `D1_BUNDLES_DIR`.

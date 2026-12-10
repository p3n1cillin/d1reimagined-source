<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# mission_marathon_titan: the project's own Bound by Fire script (build 56578)

BullShcript source for the quest Bound by Fire (world `mission_marathon_titan`; activity 248). It is **ours**: written for this
project from the rows of the content export. It is not Bungie's script: the repo holds no script for this world; the restored sets were not read for this folder.
The activity host starts it with its own start-only stub otherwise. It is the mission's own folder: load it with `D1_SCRIPTS_DIR_FOR=mission_marathon_titan=<this folder>`. It is
written the way the strikes were (#506, `tools/script-host/tools/strike-gen`) and the way the other story missions were (#515, #519, #530); the generator is
`tools/script-host/tools/story-gen` (`titan.mjs`).

Offline results only: the replay below is a unit test (`tools/script-host/test/story_batch12.test.mjs`) on the content export, with no emulator, no
client and no player. Nothing here says the mission works in game.

## There is no capture behind this script

**No live capture of this world exists** (no run of the live capture, Xbox 360, build 51539, covers it). So nothing is taken from one: the order of the phases and objectives,
the start slice, the squad assignments and every wait below are inferred from the row names, the bundle structure and the slice sets (the way #530 did for King of the Mountain,
The Plaguelands and The Iron Tomb), and the way to confirm them is a lab run.

The world has two slice sets (0 and 1) that share one region hash (`0xEF476688`; no name was found for it, so the script writes the hash); our world table starts the world in slice set 0 (`activities.txt`, activity 248: `start=0`) and the script starts in that region. Slice set 0 serves the encounter bundle; slice set 1 serves the phase bundle, a dialogue bundle and the world's group only. The world table is not changed in this change; with no capture, which slice set a party really starts in is not known.

## Layout

| Path | What it is |
|---|---|
| `es/mission_marathon_titan/mission_marathon_titan.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/mission_marathon_titan/mission_marathon_titan/mission_marathon_titan_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/mission_marathon_titan/mission_marathon_titan/bundle_*.es` | one file per encounter bundle (one), named for its group id (no name found for any) |
| `es/mission_marathon_titan/*.esu` | small classes for rows that come in groups (the cutscene class, the interaction class and the objective class) |

## The binder is written from the rows

The world's own group (`0x4786c0e0`, 21 rows: the lifetime, its timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`; its name was not found among the names tried) is
not in this folder. The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle 0x4786c0e0`. No restored file is needed to load this folder.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **inferred** = a reading of ours from the row names, the bundle structure and the slice sets the bundles are served in, with the way to confirm it (a lab run);
**ours** = an arrangement we chose; **open value** = a number that no row or source gives, a placeholder of ours (each is marked `# open value: ours` in the script).
Nothing is labelled capture: there is none.

**The phases** are the five type-60 rows (`phase_solarforge_goto`, `_activate`, `_cinematic`, `_kill`, `_end`). The order is inferred from the names: go to the forge, activate and focus the lasers, the cinematic, kill, the end. **The export lists the lasers' phase before the goto phase**, so the order of those two is ours (a goto first is the natural start; a lab run would confirm it). **The objectives** are `pf_obj_goto_forge`, `pf_obj_activate_laser`, `pf_obj_focus_laser` and `pf_obj_kill_vex` (each with an incoming and a completion line and no trigger of its own).

**The squads and objects** are the one encounter bundle's (`0x9bbee020`, served in slice set 0): the first emitter and the first laser's four beam objects go with the activate objective, the second emitter, the focus squad and the second laser's two beam objects with the focus objective, and the eight ambush squads with their clouds with the kill phase. That split is inferred from the names; the order is ours.

The squad and object rows the scripts place are rows of the 56578 export, in bundles served in the world's own slice sets; the bundles the world shares with other worlds or serves publicly are not mission content and are not written.

**No community source was consulted.** Every flow below is read from row names and is labelled ours or inferred.

## Bundle names

Every group id of the export is the FNV-1 of a file name. The phase bundle's name was not found (`0xd21c7894`), so the root names it by its group id; no name was found for the encounter bundle either, so it is a file named for its group id.

| Bundle | Group id | What it holds |
|---|---|---|
| (`0xc17d6719`) | `0xc17d6719` | the dialogue sequences and the music (6 rows); not written |
| (`0xd21c7894`) | `0xd21c7894` | the phase rows (type 60), four objectives, the cinematic, the forge monitor and volume (32 rows) |
| `bundle_9bbee020` | `0x9bbee020` | slice set 0: the forge, the lasers, 19 squads, two laser placements, devices and firing areas (95 rows) |

The region `0xEF476688` is the region hash of both slice sets (0 and 1).

## Phases and objectives

Order is inferred (above): the phase names, with the first two phases' order ours (see above). The objectives of a phase are listed in the order of the phase files.

| # | Phase row | Region (slice set) | Objectives (row group) | Encounter | The phase |
|---|---|---|---|---|---|
| 1 | `phase_solarforge_goto` | `0xEF476688` (0 and 1, the start) | `pf_obj_goto_forge` | `bundle_9bbee020` | ready; the forge raised; the monitor `pm_enter_forge` bound to `tv_enter_forge` (inferred) |
| 2 | `phase_solarforge_activate` | `0xEF476688` | `pf_obj_activate_laser`, `pf_obj_focus_laser` | `bundle_9bbee020` | each laser's placement used (ours) and its squads dead; the beam objects raised |
| 3 | `phase_solarforge_cinematic` | `0xEF476688` | none | `bundle_9bbee020` | the cinematic object and the forge's spark; the cinematic `pf_135e_ham` |
| 4 | `phase_solarforge_kill` | `0xEF476688` | `pf_obj_kill_vex` | `bundle_9bbee020` | the eight ambush squads and their clouds in two groups (ours) |
| 5 | `phase_solarforge_end` | `0xEF476688` | none | none | a 3 s wait (open value, ours); `set_activity_complete()` and the lifetime's `end_game(30)` |

Regions: every phase is in the one region the world has (both slice sets).

## Offline replay against the content export (synthetic, the offline replay's assist release (20 s, ours, a test value); script seconds)

`phase_solarforge_activate` begins at 23 s, `phase_solarforge_cinematic` 70, `phase_solarforge_kill` 91, `phase_solarforge_end` 136, `activity_complete` at about 140 s with 8 assist releases in that replay (the placeholder assist's own output; the first phase begins at 0 s). Most of it is assist waits where a player would be the real wait. This is a unit test on the content export, not a play.
The test also checks that every declared member (48 of them) is a row of its bundle with the row type of its native type, that the phases begin once each in the order above, that the start region holds the start slice, that every squad and object the encounter scripts and the phase files declare is placed (its rows change in the replay; every element of an array and every member of a class instance), and that the objectives are announced in the order of the phase files.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective*.esu`). Open value, placeholder of ours.
- 30 s: how long a boss's `is_alive()` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
- 3 s: the pause before the end. Open value, ours.
- That the lasers' phase follows the goto phase, which squads belong to which laser, that a laser's objective is done by using its placement and the order of the ambush groups are ours.

## Not observable (open)

Sequences, music and cinematic playback, trigger conditions, what causes a transition, counters, the objectives (there is no capture), failure and retry, checkpoints and rewards are in the rows only as names.
Open: everything about the order and the slices (the way to confirm it is a lab run); what the lasers' sequences do; what kills the Vex in the kill phase (the world's squads are named for the ambush).
Everything the scripts do about them is ours and labelled so above. Where a section waits on a trigger or a monitor whose condition is inferred, it would stall in game if the trigger never fires.

## Not written

- The dialogue bundle and the music, the objectives' own incoming and completion lines beyond waiting on them, the two nav points and the action point `ap_forge`.
- The two enemy objectives (pre-forge and ambush), the squad members (the goblins and clouds), the three devices, the two laser activation sequences, the laser origins, the infinite super hop-on.
- The firing areas and influencer sets, the squad group (the rows list no children).
- Checkpoints and rewards: not in the rows.

## Running it

```sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch12.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
```

The compile tests need only BullShcript; the replays skip, saying so, without `D1_BUNDLES_DIR`.

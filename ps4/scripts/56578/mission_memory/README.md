<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# mission_memory: the project's own A Khvostov Rising script (build 56578)

BullShcript source for the quest A Khvostov Rising (world `mission_memory`; activity 458). It is **ours**: written for this
project from the rows of the content export. It is not Bungie's script: the repo holds no script for this world; the restored sets were not read for this folder.
The activity host starts it with its own start-only stub otherwise. It is the mission's own folder: load it with `D1_SCRIPTS_DIR_FOR=mission_memory=<this folder>`. It is
written the way the strikes were (#506, `tools/script-host/tools/strike-gen`) and the way the other story missions were (#515, #519, #530); the generator is
`tools/script-host/tools/story-gen` (`memory.mjs`).

Offline results only: the replay below is a unit test (`tools/script-host/test/story_batch14.test.mjs`) on the content export, with no emulator, no
client and no player. Nothing here says the mission works in game.

## There is no capture behind this script

**No live capture of this world exists** (no run of the live capture, Xbox 360, build 51539, covers it). So nothing is taken from one: the order of the phases and objectives,
the start slice, the squad assignments and every wait below are inferred from the row names, the bundle structure and the slice sets (the way #530 did for King of the Mountain,
The Plaguelands and The Iron Tomb), and the way to confirm them is a lab run.

The world has 26 slice sets, each a region of its own (the four the phases use are `hangar`, 80, `graveyard`, 56, `breach`, 16 and `highway`, 88); our world table starts the world in slice set 0 (`ps4/fixtures/56578/scripts/activities.txt`, activity 458: `start=0`, a stand-in) and the script starts in `hangar`. Each encounter bundle is served in one slice set only. The world table is not changed in this change; with no capture, which slice set a party really starts in is not known.

## Layout

| Path | What it is |
|---|---|
| `es/mission_memory/mission_memory.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/mission_memory/mission_memory/mission_memory_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/mission_memory/mission_memory/bundle_*.es` | one file per encounter bundle (four), named for its group id (no name found for any) |
| `es/mission_memory/*.esu` | small classes for rows that come in groups (the objective classes) |

## The binder is written from the rows

The world's own group (`0x4786c0e0`, 21 rows: the lifetime, its timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`; its name was not found among the names tried) is
not in this folder. The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle 0x4786c0e0`. No restored file is needed to load this folder.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **inferred** = a reading of ours from the row names, the bundle structure and the slice sets the bundles are served in, with the way to confirm it (a lab run);
**ours** = an arrangement we chose; **open value** = a number that no row or source gives, a placeholder of ours (each is marked `# open value: ours` in the script).
Nothing is labelled capture: there is none.

**The phases** are the five type-60 rows (`phase_hinthangar`, `phase_hintgraveyard`, `phase_hintbreach`, `phase_combatbreach`, `phase_hinthighway`); the order is ours, inferred from the names and the mission's story order (hangar, graveyard, breach, combat, highway); it is not the export's row order, which is hintgraveyard, combatbreach, hinthangar, hinthighway, hintbreach. `phase_combatbreach` is placed in `breach` (inferred from its rows). There is no end phase row: the last phase completes the activity (ours). **The objectives** are `pobj_hinthangar`; `pobj_gotograveyard`, `pobj_chasecaptain`; `pobj_goto_breach`, `pobj_hintbreach`; `pobj_combatbreach`, `pobj_stashbreach`; `pobj_gotorail` and `pobj_storm_ketch` (each with an incoming and a completion line and no trigger of its own). The export lists the highway's two as storm_ketch and gotorail; their order here (gotorail first) is read from their names and is ours.

**The squads** are the four encounter bundles' (one per region, each served in its own slice set only): `0x82e0ce44` (the hangar: five squads), `0xdc87362c` (the graveyard: ten squads), `0xd04b35d2` (the breach: 25 squads written) and `0x3d46de1e` (the highway: 17 squads and two player triggers with volumes). Which squad belongs to which step is inferred from the names; the phases' own triggers (`pt_breach_*`, `pt_rail`) and the highway bundle's (`pt_dropship`, `pt_gangplank`) are waited on for the steps that carry their names. The order of the groups is ours.

The squad and object rows the scripts place are rows of the 56578 export, in bundles served in the world's own slice sets; the bundles the world shares with other worlds or serves publicly are not mission content and are not written.

**No community source was consulted.** Every flow below is read from row names and is labelled ours or inferred.

## Bundle names

Every group id of the export is the FNV-1 of a file name. The phase bundle is the world's own name (`mission_memory`: the FNV-1 of that name is the bundle's group id); no name was found for the four encounter bundles, so each is a file named for its group id. The regions `hangar`, `graveyard`, `breach` and `highway` are the FNV-1 names of the region hashes.

| Bundle | Group id | What it holds |
|---|---|---|
| `mission_memory` | `0xd1a3a8d1` | the phase rows (type 60), the ten objectives, the objects, the sequences, the triggers and volumes (94 rows) |
| (`0xf0e87875`) | `0xf0e87875` | the music (1 row); not written |
| `bundle_82e0ce44` | `0x82e0ce44` | slice set 80: the hangar, 5 squads (29 rows) |
| `bundle_dc87362c` | `0xdc87362c` | slice set 56: the graveyard, 10 squads (69 rows) |
| `bundle_d04b35d2` | `0xd04b35d2` | slice set 16: the breach, the squads, the dropships and their path points (157 rows) |
| `bundle_3d46de1e` | `0x3d46de1e` | slice set 88: the highway and the ketch, 17 squads, two triggers (94 rows) |

The regions `hangar` (slice set 80), `graveyard` (56), `breach` (16) and `highway` (88) equal the region hashes of those slice sets.

## Phases and objectives

Order is inferred (above): the phase names, the objectives' names and the mission's story order (not the export's row order). The objectives of a phase are listed in the order of the phase files.

| # | Phase row | Region (slice set) | Objectives (row group) | Encounter | The phase |
|---|---|---|---|---|---|
| 1 | `phase_hinthangar` | `hangar` (80, the start) | `pobj_hinthangar` | `bundle_82e0ce44` | ready; the five hangar squads one after the other; the Ghost's pulse and the beacon (ours) |
| 2 | `phase_hintgraveyard` | `graveyard` (56) | `pobj_gotograveyard`, `pobj_chasecaptain` | `bundle_dc87362c` | the ruins, the street and the captain in groups (ours) |
| 3 | `phase_hintbreach` | `breach` (16) | `pobj_goto_breach`, `pobj_hintbreach` | `bundle_d04b35d2` | the room trigger; the blood and boss triggers (inferred); the fake boss and the servitors |
| 4 | `phase_combatbreach` | `breach` | `pobj_combatbreach`, `pobj_stashbreach` | `bundle_d04b35d2` | the ambush in four waves and the captain; the stash and its trigger (inferred) |
| 5 | `phase_hinthighway` | `highway` (88) | `pobj_gotorail`, `pobj_storm_ketch` | `bundle_3d46de1e` | the way to the rail and the rail trigger (inferred); the reinforcements and the ketch on their triggers (inferred); a 3 s wait (open value, ours); `set_activity_complete()` and the lifetime's `end_game(30)` |

Regions: the world has 26 slice sets; the phases use four of them.

## Offline replay against the content export (synthetic, the offline replay's assist release (20 s, ours, a test value); script seconds)

`phase_hintgraveyard` begins at 106 s, `phase_hintbreach` 198, `phase_combatbreach` 265, `phase_hinthighway` 390, `activity_complete` at about 600 s with 30 assist releases in that replay (the placeholder assist's own output; the first phase begins at 0 s). Most of it is assist waits where a player would be the real wait. This is a unit test on the content export, not a play.
The test also checks that every declared member (105 of them) is a row of its bundle with the row type of its native type, that the phases begin once each in the order above, that the start region holds the start slice, that every squad and object the encounter scripts and the phase files declare is placed (its rows change in the replay; every element of an array and every member of a class instance), and that the objectives are announced in the order of the phase files.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective*.esu`). Open value, placeholder of ours.
- 30 s: how long a boss's `is_alive()` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
- 3 s: the pause before the end. Open value, ours.
- The order of the squad groups and of the highway's two objectives, which trigger each step waits for, that the stash and the Siva scan follow the steps written, are ours.

## Not observable (open)

Sequences, music and cinematic playback, trigger conditions, what causes a transition, counters, the objectives (there is no capture), failure and retry, checkpoints and rewards are in the rows only as names.
Open: everything about the order and the slices (the way to confirm it is a lab run); what the breach's three triggers, the stash trigger and the rail trigger do; the conditions of every trigger and monitor.
Everything the scripts do about them is ours and labelled so above. Where a section waits on a trigger or a monitor whose condition is inferred, it would stall in game if the trigger never fires.

## Not written

- The music bundle, the sequences of every phase (the Ghost's lines, the rail lean, the boss warnings), the objectives' own incoming and completion lines beyond waiting on them, the monitors and the nav points.
- The interactable objects of the hangar, the graveyard, the Siva scan and the rail, the highway barrier, the eleven Siva areas of denial, the enemy objectives, the captain's boss actor, the escape timer, the ketch door device, the nanite swarm hop-on, the pilots and the dropship path points, the two test squads and the two trickle respawn squads.
- The firing areas and influencer sets, the squad groups (the rows list no children) and the globals.
- Checkpoints and rewards: not in the rows.

## Running it

```sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch14.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
```

The compile tests need only BullShcript; the replays skip, saying so, without `D1_BUNDLES_DIR`.

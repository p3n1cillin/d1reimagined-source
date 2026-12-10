<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# mission_microwave: the project's own Fear's Embrace script (build 56578)

BullShcript source for the quest Fear's Embrace (world `mission_microwave`; activities 250, 251 and 252, which share the world). It is **ours**: written for this
project from the rows of the content export. It is not Bungie's script: the repo holds no script for this world; the restored sets were not read for this folder.
The activity host starts it with its own start-only stub otherwise. It is the mission's own folder: load it with `D1_SCRIPTS_DIR_FOR=mission_microwave=<this folder>`. It is
written the way the strikes were (#506, `tools/script-host/tools/strike-gen`) and the way the other story missions were (#515, #519, #530); the generator is
`tools/script-host/tools/story-gen` (`microwave.mjs`).

Offline results only: the replay below is a unit test (`tools/script-host/test/story_batch11.test.mjs`) on the content export, with no emulator, no
client and no player. Nothing here says the mission works in game.

## What the live capture backs, and what it does not

One complete run of the live capture (Xbox 360, build 51539) of this world exists (696.6 s). Its first slice is region 8 (slice set 8, `base`), and the first slice's key list matches this world's phase bundle 36 of 36.

**No objective timeline was extracted from it.** The order of the phases and objectives, the squad assignments and every wait below are inferred from the row names (the way #530
did for King of the Mountain, The Plaguelands and The Iron Tomb), and the way to confirm them is a lab run. The capture backs the world's identity and its start slice, nothing else.

**Known difference, left as it is:** our world table starts this world in slice set 0 (`airfield`; `ps4/fixtures/56578/scripts/activities.txt`, activities 250 to 252: `start=0`) and the script starts there too (`@start_slice("airfield", "airfield_phase")`). The live capture starts in slice set 8 (`base`). The world tables are not changed in this change; if the table is corrected, the root's `@start_slice` and the first phase's region follow it.

## Layout

| Path | What it is |
|---|---|
| `es/mission_microwave/mission_microwave.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/mission_microwave/mission_microwave/mission_microwave_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/mission_microwave/mission_microwave/bundle_*.es` | one file per encounter bundle (two), named for its group id (no name found for any) |
| `es/mission_microwave/*.esu` | small classes for rows that come in groups (the objective class and the polyp class) |

## The binder is written from the rows

The world's own group (`0x4786c0e0`, 21 rows: the lifetime, its timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`; its name was not found among the names tried) is
not in this folder. The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle 0x4786c0e0`. No restored file is needed to load this folder.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **capture** = the live capture (Xbox 360, build 51539) of this same world, for the world's identity and start slice only;
**inferred** = a reading of ours from the row names, the bundle structure and the slice sets the bundles are served in, with the way to confirm it (a lab run); **ours** = an arrangement we chose;
**open value** = a number that no row or source gives, a placeholder of ours (each is marked `# open value: ours` in the script).

**The start slice differs from the table:** the capture shows slice set 8; our table and this script use slice set 0 (see above).

**The phases** are the three type-60 rows (`airfield_phase`, `base_entrance_phase`, `base_boss_phase`); the order is inferred from their names (airfield, then the base entrance, then the base boss). **The objectives** (`track_shade_objective`, `kill_taken_objective`, `kill_shade_objective`) are rows of the phase bundle that carry no phase prefix, so they belong to no phase by name: which phase announces which is ours (inferred from the names: tracking the shade first, killing the Taken at the base, killing the shade at the end).

**The squads** are the two encounter bundles': `0xd46e0aaa` (served in slice set 0 only: encounters a and b and the Taken effect object) is played in the airfield phase, `0x6bb0c6e1` (served in slice set 8 only: encounters c and d, the polyps, the boss, the mines, vents, darkness pools and shade spawner) in the base phases. Which squad belongs to which step, and the order inside an encounter, are ours (inferred from the names).

The squad and object rows the scripts place are rows of the 56578 export, in bundles served in the world's own slice sets; the bundles the world shares with other worlds or serves publicly are not mission content and are not written.

**No community source was consulted.** Every flow below is read from row names and is labelled ours or inferred.

## Bundle names

Every group id of the export is the FNV-1 of a file name. The phase bundle is the world's own name (`mission_microwave`: the FNV-1 of that name is the bundle's group id); no name was found for the two encounter bundles, so each is a file named for its group id.

| Bundle | Group id | What it holds |
|---|---|---|
| `mission_microwave` | `0x0eaa3407` | the phase rows (type 60), the three objectives, triggers, doors and sequences (36 rows) |
| `bundle_d46e0aaa` | `0xd46e0aaa` | slice set 0: encounters a and b (nine squads), the Taken effect object, triggers, firing areas (55 rows) |
| `bundle_6bb0c6e1` | `0x6bb0c6e1` | slice set 8: encounters c and d, the boss and its waves, the polyps, mines, vents, firing areas (196 rows) |

The regions `airfield` (slice set 0), `base` (8) and `impactsite` (16) each equal the region hash of that slice set; slice set 24's name was not found and no phase is placed there.

## Phases and objectives

Order is inferred (above): the phase names. The objectives of a phase are listed in the order of the phase files.

| # | Phase row | Region (slice set) | Objectives (row group) | Encounter | The phase |
|---|---|---|---|---|---|
| 1 | `airfield_phase` | `airfield` (0, the start) | `track_shade_objective` | `bundle_d46e0aaa` | ready; encounters a then b; the phase's trigger bound to its location `base` (inferred) |
| 2 | `base_entrance_phase` | `base` (8) | `kill_taken_objective` | `bundle_6bb0c6e1` | the arena trigger (inferred); encounter c and its polyps, then encounter d (ours) |
| 3 | `base_boss_phase` | `base` (8) | `kill_shade_objective` | `bundle_6bb0c6e1` | the lure object and trigger (inferred); the boss, its minions and the three waves (ours); `set_activity_complete()` and the lifetime's `end_game(30)` |

Regions: a phase's region is the slice set whose bundle holds its squads (inferred): the airfield's encounters are served in slice set 0 and the base's in slice set 8.

## Offline replay against the content export (synthetic, the offline replay's assist release (20 s, ours, a test value); script seconds)

`base_entrance_phase` begins at 170 s, `base_boss_phase` 318, `activity_complete` at about 421 s with 20 assist releases in that replay (the placeholder assist's own output; the first phase begins at 0 s). Most of it is assist waits where a player would be the real wait. This is a unit test on the content export, not a play.
The test also checks that every declared member (103 of them) is a row of its bundle with the row type of its native type, that the phases begin once each in the order above, that the start region holds the start slice (and that the capture's start slice is one of the world's), that every squad and object the encounter scripts and the phase files declare is placed (its rows change in the replay; every element of an array and every member of a class instance, including the elements of an array of class instances), and that the objectives are announced in the order of the phase files.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective*.esu`, `*_goto*.esu`). Open value, placeholder of ours.
- 30 s: how long a boss's `is_alive()` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
- Which phase announces which objective, the order of the encounters and the grouping of the squads are ours.
- 15 s: the incoming and completion lines of each objective. Open value, ours.

## Not observable (open)

Sequences, music and cinematic playback, trigger conditions, what causes a transition, counters, the objectives (the capture gives no timeline), failure and retry, checkpoints and rewards are in neither the rows nor the capture as it is used here.
Open: everything about the order and the slices (the way to confirm it is a lab run); what the three objectives count; the conditions of every trigger; what the base door devices gate; the start slice (see above).
Everything the scripts do about them is ours and labelled so above. Where a section waits on a trigger or a monitor whose condition is inferred, it would stall in game if the trigger never fires.

## Not written

- The dialogue and music sequences, the objectives' own incoming and completion lines beyond waiting on them, and the three door devices.
- The track-shade navigation point and volume, the dialogue volumes and the quarantine, lure and dummy volumes beyond the lure trigger.
- The firing areas and influencer sets, the squad groups (the rows list no children), the psion utility rows and the boss's teleport points, performance, floor toggles, hop-on and filter.
- Checkpoints and rewards: not in the rows.

## Running it

```sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch11.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
```

The compile tests need only BullShcript; the replays skip, saying so, without `D1_BUNDLES_DIR`.

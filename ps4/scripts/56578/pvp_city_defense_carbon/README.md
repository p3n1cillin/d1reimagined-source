<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# pvp_city_defense_carbon: the project's own Shadows at Twilight script (build 56578)

BullShcript source for the quest Shadows at Twilight (world `pvp_city_defense_carbon`; activity 226). It is **ours**: written for this
project from the rows of the content export. It is not Bungie's script: the repo holds no script for this world; the restored sets were not read for this folder.
The activity host starts it with its own start-only stub otherwise. It is the mission's own folder: load it with `D1_SCRIPTS_DIR_FOR=pvp_city_defense_carbon=<this folder>`. It is
written the way the strikes were (#506, `tools/script-host/tools/strike-gen`) and the way the other story missions were (#515, #519, #530); the generator is
`tools/script-host/tools/story-gen` (`carbon.mjs`).

Offline results only: the replay below is a unit test (`tools/script-host/test/story_batch11.test.mjs`) on the content export, with no emulator, no
client and no player. Nothing here says the mission works in game.

## What the live capture backs, and what it does not

One complete solo run of the live capture (Xbox 360, build 51539) of this world exists (291.8 s), on a host of its own; the 43 keys it serves match this world's exactly.

**No objective timeline was extracted from it.** The order of the phases and objectives, the squad assignments and every wait below are inferred from the row names (the way #530
did for King of the Mountain, The Plaguelands and The Iron Tomb), and the way to confirm them is a lab run. The capture backs the world's identity and its start slice, nothing else.

The world has one slice set (0); the capture's start is that slice. There is no known difference.

## Layout

| Path | What it is |
|---|---|
| `es/pvp_city_defense_carbon/pvp_city_defense_carbon.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/pvp_city_defense_carbon/pvp_city_defense_carbon/pvp_city_defense_carbon_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/pvp_city_defense_carbon/pvp_city_defense_carbon/bundle_*.es` | one file per encounter bundle (one), named for its group id (no name found for any) |
| `es/pvp_city_defense_carbon/*.esu` | small classes for rows that come in groups (the well class and the darkness class) |

## The binder is written from the rows

The world's own group (`0x4786c0e0`, 21 rows: the lifetime, its timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`; its name was not found among the names tried) is
not in this folder. The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle 0x4786c0e0`. No restored file is needed to load this folder.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **capture** = the live capture (Xbox 360, build 51539) of this same world, for the world's identity and start slice only;
**inferred** = a reading of ours from the row names, the bundle structure and the slice sets the bundles are served in, with the way to confirm it (a lab run); **ours** = an arrangement we chose;
**open value** = a number that no row or source gives, a placeholder of ours (each is marked `# open value: ours` in the script).

**The world is one phase, one objective and one slice set** (rows: `carbon_phase00`, `carbon_phase00.carbon_generic_objective`). The mission's bundle (`0x542fad1e`, slice set 0, no name found) holds eight wells of light (`quest_well_of_light00` to `07`, each an object, a volume and a monitor), the darkness objective (a chest and a hop-on) and kill volumes: the world has no squads. The wells' order is inferred from their numbers, and that the darkness objective's chest follows them is ours.

The squad and object rows the scripts place are rows of the 56578 export, in bundles served in the world's own slice sets; the bundles the world shares with other worlds or serves publicly are not mission content and are not written.

**No community source was consulted.** Every flow below is read from row names and is labelled ours or inferred.

## Bundle names

Every group id of the export is the FNV-1 of a file name. The phase bundle's name was not found (`0x1b5f889f`), so the root names it by its group id; no name was found for the mission's one other bundle, so it is a file named for its group id. The region `pvp_city_defense` is the FNV-1 name of the region hash.

| Bundle | Group id | What it holds |
|---|---|---|
| (`0x1b5f889f`) | `0x1b5f889f` | the phase row (type 60) and its objective (5 rows) |
| `bundle_542fad1e` | `0x542fad1e` | slice set 0: eight wells of light, the darkness objective, kill volumes, the Taken effect device (42 rows) |

The region `pvp_city_defense` equals the region hash of slice set 0.

## Phases and objectives

Order is inferred (above): one phase, so no order is needed; the order of the wells is the numbers in their names. The objectives of a phase are listed in the order of the phase files.

| # | Phase row | Region (slice set) | Objectives (row group) | Encounter | The phase |
|---|---|---|---|---|---|
| 1 | `carbon_phase00` | `pvp_city_defense` (0, the start) | `carbon_generic_objective` | `bundle_542fad1e` | ready; the eight wells one after the other, each reached when a player is in its volume (inferred); the chest; `set_activity_complete()` and the lifetime's `end_game(30)` |

Regions: the world has one slice set.

## Offline replay against the content export (synthetic, the offline replay's assist release (20 s, ours, a test value); script seconds)

the one phase begins at 0 s, `activity_complete` at about 169 s with 8 assist releases in that replay (the placeholder assist's own output). Most of it is assist waits where a player would be the real wait. This is a unit test on the content export, not a play.
The test also checks that every declared member (28 of them) is a row of its bundle with the row type of its native type, that the phases begin once each in the order above, that the start region holds the start slice (and that the capture's start slice is one of the world's), that every squad and object the encounter scripts and the phase files declare is placed (its rows change in the replay; every element of an array and every member of a class instance, including the elements of an array of class instances), and that the objectives are announced in the order of the phase files.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective*.esu`, `*_goto*.esu`). Open value, placeholder of ours.
- 30 s: how long a boss's `is_alive()` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
- The order of the wells (their numbers) and that the chest follows them are ours.
- 15 s: the objective's incoming and completion lines. Open value, ours.

## Not observable (open)

Sequences, music and cinematic playback, trigger conditions, what causes a transition, counters, the objectives (the capture gives no timeline), failure and retry, checkpoints and rewards are in neither the rows nor the capture as it is used here.
Open: whether the wells come in the order of their numbers; what the darkness objective is and what the marked-void hop-on does; the conditions of the monitors.
Everything the scripts do about them is ours and labelled so above. Where a section waits on a trigger or a monitor whose condition is inferred, it would stall in game if the trigger never fires.

## Not written

- The dialogue and music sequences, the objective's own incoming and completion lines beyond waiting on them.
- The kill volumes (`kv_death_fall` and the others), the soft-collision volumes, the marked-void hop-on and the Taken effect device.
- Checkpoints and rewards: not in the rows.

## Running it

```sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch11.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
```

The compile tests need only BullShcript; the replays skip, saying so, without `D1_BUNDLES_DIR`.

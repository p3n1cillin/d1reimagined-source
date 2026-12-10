<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# mission_fireworks: the project's own Beauty in Delivery script (build 56578)

BullShcript source for the quest Beauty in Delivery (world `mission_fireworks`; activity 460). It is **ours**: written for this
project from the rows of the content export. It is not Bungie's script: the repo holds no script for this world; the restored sets were not read for this folder.
The activity host starts it with its own start-only stub otherwise. It is the mission's own folder: load it with `D1_SCRIPTS_DIR_FOR=mission_fireworks=<this folder>`. It is
written the way the strikes were (#506, `tools/script-host/tools/strike-gen`) and the way the other story missions were (#515, #519, #530); the generator is
`tools/script-host/tools/story-gen` (`fireworks.mjs`).

Offline results only: the replay below is a unit test (`tools/script-host/test/story_batch12.test.mjs`) on the content export, with no emulator, no
client and no player. Nothing here says the mission works in game.

## There is no capture behind this script

**No live capture of this world exists** (no run of the live capture, Xbox 360, build 51539, covers it). So nothing is taken from one: the order of the phases and objectives,
the start slice, the squad assignments and every wait below are inferred from the row names, the bundle structure and the slice sets (the way #530 did for King of the Mountain,
The Plaguelands and The Iron Tomb), and the way to confirm them is a lab run.

The world has one slice set (0) and one region, `pvp_cosmobattle`; the script starts there, as our world table does (`activities.txt`, activity 460: `start=0`). There is no known difference, and with no capture no unknown one either.

## Layout

| Path | What it is |
|---|---|
| `es/mission_fireworks/mission_fireworks.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/mission_fireworks/mission_fireworks/mission_fireworks_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/mission_fireworks/mission_fireworks/bundle_*.es` | one file per encounter bundle (one), named for its group id (no name found for any) |
| `es/mission_fireworks/*.esu` | small classes for rows that come in groups (the objective class) |

## The binder is written from the rows

The world's own group (`0x4786c0e0`, 21 rows: the lifetime, its timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`; its name was not found among the names tried) is
not in this folder. The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle 0x4786c0e0`. No restored file is needed to load this folder.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **inferred** = a reading of ours from the row names, the bundle structure and the slice sets the bundles are served in, with the way to confirm it (a lab run);
**ours** = an arrangement we chose; **open value** = a number that no row or source gives, a placeholder of ours (each is marked `# open value: ours` in the script).
Nothing is labelled capture: there is none.

**The phases** are the three type-60 rows (`phase_approach`, `phase_defend`, `phase_finale`); the order is inferred from the names. **The objectives** are the five `pobj_*` rows (approach; locate and defend; Gjallarhorn and finale), in the order of the export's rows (inferred).

**The squads and objects** are the one encounter bundle's (`0x5a332d63`, 73 squads): the scouts, snipers, pikes and guards with the approach phase, the right, centre, centre melee and left waves (the export's four defend enemy objectives, in that order: ours) with the defend phase, and the spider tanks, pikes, tank-dropping skiffs and the tower's squads with the finale. The grouping is inferred from the names. The Ghost's forge and the Gjallarhorn are interactions (an object with an interactable bound to it, done once used: ours).

The squad and object rows the scripts place are rows of the 56578 export, in bundles served in the world's own slice sets; the bundles the world shares with other worlds or serves publicly are not mission content and are not written.

**No community source was consulted.** Every flow below is read from row names and is labelled ours or inferred.

## Bundle names

Every group id of the export is the FNV-1 of a file name. The phase bundle is the world's own name (`mission_fireworks`: the FNV-1 of that name is the bundle's group id); no name was found for the encounter bundle, so it is a file named for its group id. The region `pvp_cosmobattle` is the FNV-1 name of the region hash.

| Bundle | Group id | What it holds |
|---|---|---|
| `mission_fireworks` | `0x8dfd8722` | the phase rows (type 60), five objectives, two triggers and their volumes, the objects and sequences (45 rows) |
| (`0x331a99c2`) | `0x331a99c2` | the music (1 row); not written |
| `bundle_5a332d63` | `0x5a332d63` | the world's one slice set: 73 squads, the heavy ammunition and prop objects, path points and firing areas (297 rows) |

The region `pvp_cosmobattle` equals the region hash of the world's one slice set (0).

## Phases and objectives

Order is inferred (above): the phase names and the order of the export's rows. The objectives of a phase are listed in the order of the phase files.

| # | Phase row | Region (slice set) | Objectives (row group) | Encounter | The phase |
|---|---|---|---|---|---|
| 1 | `phase_approach` | `pvp_cosmobattle` (0, the start) | `pobj_approach` | `bundle_5a332d63` | ready; the approach squads in three groups; the approach trigger (inferred) |
| 2 | `phase_defend` | `pvp_cosmobattle` | `pobj_locate`, `pobj_defend` | `bundle_5a332d63` | the locate trigger (inferred); the Ghost's forge used (ours); the hill objects, the heavy ammunition and four waves |
| 3 | `phase_finale` | `pvp_cosmobattle` | `pobj_gjallarhorn`, `pobj_finale` | `bundle_5a332d63` | the Gjallarhorn used (ours); the tanks, pikes and tower squads; a 3 s wait (open value, ours); `set_activity_complete()` and the lifetime's `end_game(30)` |

Regions: the world has one slice set.

## Offline replay against the content export (synthetic, the offline replay's assist release (20 s, ours, a test value); script seconds)

`phase_defend` begins at 64 s, `phase_finale` 195, `activity_complete` at about 286 s with 14 assist releases in that replay (the placeholder assist's own output; the first phase begins at 0 s). Most of it is assist waits where a player would be the real wait. This is a unit test on the content export, not a play.
The test also checks that every declared member (105 of them) is a row of its bundle with the row type of its native type, that the phases begin once each in the order above, that the start region holds the start slice, that every squad and object the encounter scripts and the phase files declare is placed (its rows change in the replay; every element of an array and every member of a class instance), and that the objectives are announced in the order of the phase files.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective*.esu`). Open value, placeholder of ours.
- 30 s: how long a boss's `is_alive()` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
- 3 s: the pause before the end. Open value, ours.
- The order of the four defend waves, that the defend starts on the Ghost's forge being used, which squads belong to the approach, defend and finale, are ours.

## Not observable (open)

Sequences, music and cinematic playback, trigger conditions, what causes a transition, counters, the objectives (there is no capture), failure and retry, checkpoints and rewards are in the rows only as names.
Open: everything about the order (the way to confirm it is a lab run); what the countdown hill and the circle do; the defend's progress and warning sequences; the conditions of the two triggers.
Everything the scripts do about them is ours and labelled so above. Where a section waits on a trigger or a monitor whose condition is inferred, it would stall in game if the trigger never fires.

## Not written

- The dialogue and music sequences, the objectives' own incoming and completion lines beyond waiting on them, the three nav points and the zone volume.
- The six enemy objectives, the squad members (the skiffs' pilots and the spider tanks) and the two skiff passengers, the path points of the skiffs.
- The firing areas and influencer sets, the four squad groups (the rows list no children).
- Checkpoints and rewards: not in the rows.

## Running it

```sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch12.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
```

The compile tests need only BullShcript; the replays skip, saying so, without `D1_BUNDLES_DIR`.

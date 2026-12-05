<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# mission_omen: the project's own Enemy of My Enemy script (build 56578)

BullShcript source for the story mission Enemy of My Enemy (world `mission_omen`; activity 254 and the activities that name the same world). It is **ours**: written for this
project from the rows of the content export, with its start slice, phase and objective order and slice sequence taken from one run of the live capture (Xbox 360, build 51539) of this
same world. It is not Bungie's script: the repo holds no script for this world; the restored sets were not read for this folder. The activity host starts it with its own start-only
stub otherwise. It is the mission's own folder: load it with `D1_SCRIPTS_DIR_FOR=mission_omen=<this folder>`. It is written the way the strikes were (#506,
`tools/script-host/tools/strike-gen`) and the way the other story missions were (#515, #519); the generator is `tools/script-host/tools/story-gen` (`omen.mjs`).

Offline results only: the replay below is a unit test (`tools/script-host/test/story_batch6.test.mjs`) on the content export, with no emulator, no
client and no player. Nothing here says the mission works in game.

## Layout

| Path | What it is |
|---|---|
| `es/mission_omen/mission_omen.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/mission_omen/mission_omen/mission_omen_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/mission_omen/mission_omen/bundle_*.es` | one file per encounter bundle, named for its group id (no name found for any) |
| `es/mission_omen/*.esu` | small classes for rows that come in groups (the phase objective and its variants, no other class) |

## The binder is written from the rows

The world's own group (`0x4786c0e0`, 21 rows: the lifetime, its timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`; its name was not found among the names tried) is
not in this folder. The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle 0x4786c0e0`. No restored file is needed to load this folder.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **capture** = one run of the live capture (Xbox 360, build 51539) of this same world:
its values are test targets, not constants, and no timing is taken from it (phase membership comes from row-name prefixes; type-60 phase rows, trigger firing and cinematic state are never on its wire);
**ours** = an arrangement we chose; **inferred** = a reading of ours with the way to confirm it; **open value** = a number that no row or source gives, a placeholder of ours (each is marked
`# open value: ours` in the script).

**The start slice is `capture`: slice set 8**, which matches the fixture. It is a slice whose region name was not found, so the script writes its region hash `0x2C0A62EE`.

**The slice sequence is `capture`:** one run of the live capture shows 8, 96, 152 (`hold` is 96, `wall` 152). The objective order in that run is `capture`: weaken the Cabal and enter the ship in 8; use the computer in 8 and then 96; the goto to the Wall in 96 and then 152; scout the wall, scout the rupture, scan the first statue and scan the other statues in 152; approach, contain and enter the rupture in 152; defeat the gatekeeper in 152; then the activity completes. The activate-rupture phase's own approach, contain and enter objectives never activate in that run and are not scripted. The type-60 order of the phase rows in that run is `capture`.

**The squads are the ones one run of the live capture shows change; which phase and objective each belongs to is ours.** The Cabal ship's squads in the order that run shows them (the initial Cabal and Hive squads, the thralls, the drop troops, the dropship, the reinforcements, then the miniboss and advance fodder); the hold's squads, served on the entry to 96; the Wall's squads, served on the entry to 152, in the order that run shows them, split by us over the four objective groups. The boss fodder squads are read as the six `_sq_hive_boss_fodder_*` squads that do not name a Taken thrall (open).

**No community source was consulted.** Every flow below is read from row names and is labelled ours or inferred.

## Bundle names

Every group id of the export is the FNV-1 of a file name. The phase bundle is the world's own name; no name was found for the three encounter bundles of the visited slices, so each is a file named for its group id. `0x9368148a` holds the mission's dialogue and music sequences (26 rows) and is not written; the bundles of the slices the party never visits (`0x9e35e180`, `0x92fe2532`, `0x7be54fcf`, `0x307f4d66`, `0xf5e6b957`, `0xe617722b`, `0xe57d6be6` and the ones beside them) are not used, and `0x3fb99687`, served in 152, holds six rows that no script needs.

| Bundle | Group id | What it holds |
|---|---|---|
| `mission_omen` | `0xc4a08a41` | the six phase rows (type 60), their objectives, triggers and volumes (128 rows) |
| `bundle_66bd8c9f` | `0x66bd8c9f` | the Cabal ship: the Cabal and Hive squads, the dropship, the hop-ons (94 rows) |
| `bundle_1c988963` | `0x1c988963` | the hold: the front, mid and final room squads, the terminal (80 rows) |
| `bundle_14d44d70` | `0x14d44d70` | the Wall: the Rocksteady, the Hive squads, the statues, the echo boss, the gateway (298 rows) |

The regions `hold` 96 and `wall` 152 each equal the region hash of that slice set, and `0x2C0A62EE` is that of slice set 8 (a slice whose name was not found).

## Phases and objectives

Order is `capture`. The objectives of a phase are listed in the order one run of the live capture shows them.

| # | Phase row | Region (slice set) | Objectives (row group) | Encounter | The phase |
|---|---|---|---|---|---|
| 1 | `goto_hold_phase` | `0x2C0A62EE` (8, the start) | weaken the Cabal, enter the ship | `bundle_66bd8c9f` | ready; the ship fight, then the miniboss; the start-next-phase trigger |
| 2 | `use_hold_computer_phase` | `0x2C0A62EE` (8, then 96) | use the computer | `bundle_1c988963` | the hold's squads, done once they are dead (ours) |
| 3 | `goto_wall_phase` | `hold` (96, then 152) | goto the wall | none | the wall monitor's count; three triggers declared |
| 4 | `activate_rupture_phase` | `wall` (152) | scout the wall, scout the rupture, scan the first statue, scan the other statues | `bundle_14d44d70` | the wall squads; the entry and retreat triggers; the statue trigger; a wait (open value, ours) |
| 5 | `contain_rupture_phase` | `wall` (152) | approach, contain, enter the rupture | `bundle_14d44d70` | the gate trigger; the portal thralls, done once dead (ours); the enter trigger |
| 6 | `kill_gatekeeper_phase` | `wall` (152) | defeat the gatekeeper | `bundle_14d44d70` | the echo and the boss fodder, done once the echo is dead (ours); `set_activity_complete()` and the lifetime's `end_game(30)` |

Regions: a phase's region is the slice its first objective is served in in that run.

## Offline replay against the content export (synthetic, the lab assist's 20 s release; script seconds)

`use_hold_computer_phase` begins at 46 s, `goto_wall_phase` 70, `activate_rupture_phase` 93, `contain_rupture_phase` 175, `kill_gatekeeper_phase` 246, `activity_complete` at about 272 s with 11 assists (the first phase begins at 0 s). Most of it is assist waits where a player would be the real wait. This is a unit test on the content export, not a play.
The test also checks that every declared member (119 of them) is a row of its bundle with the row type of its native type, that the phases begin once each in the order above, that the start region holds the start slice, and that the objectives are announced in the order one run of the live capture shows.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective*.esu`, `*_goto*.esu`). Open value, placeholder of ours.
- 30 s: how long a boss's `is_alive()` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
- 10 s: what completes the scan of the other statues. Nothing in the rows or the live capture says. Open value, placeholder of ours.
- 3 s: the wait before the activity completes. Open value, ours.
- Which squads each objective counts, which trigger ends which objective (read from the row names) and that the echo is the gatekeeper are ours.

## Not observable (open)

Sequences, music and cinematic playback, trigger conditions, what causes a transition, counters, the objectives one run of the live capture never shows, failure and retry, checkpoints and rewards are in neither the rows nor the capture.
Open: what weakens the Cabal; what using the computer is; the three never-active objectives of the activate-rupture phase; the wall trigger and the Rocksteady's death trigger (no volume row); the open-breech-door trigger and the phase's other rows with no phase prefix; the conditions of every trigger.
Everything the scripts do about them is ours and labelled so above.

## Not written

- The dialogue and music sequences (`0x9368148a`) and the objectives' own incoming and completion lines beyond waiting on them.
- The doors and their devices, the hold's wall door, the taken lure object and device, the music score, the nav points and action points, the open-breech-door trigger and volume (no phase prefix).
- The ship's second-tier squads (`_t2`), the rearguard phalanx, the invulnerability and half-damage hop-ons and filters, the dropship's command scripts.
- The hold's front-room psions and nook fodder, the mid room's catwalk anchor, the terminal object and ghost link, the room triggers.
- The Wall's statue objects and ghost links, the gateway prefab, the blight objects, the explosive thrall and the other Taken thralls, the cheese punish squads other than the one under the portal, the boss knights, the second-tier squads, the wall trigger, the Rocksteady's death trigger, the thrall trackers, the boss performance and the portal anchors' spawn information.
- The squad groups (the rows list no children).
- Checkpoints and rewards: not in the rows.

## Running it

```sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch6.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
```

The compile tests need only BullShcript; the replays skip, saying so, without `D1_BUNDLES_DIR`.

<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# act_venus_m01_engineering: the project's own A Stranger's Call script (build 56578)

BullShcript source for the story mission A Stranger's Call (world `act_venus_m01_engineering`; activity 184 and the activities that name the same world). It is **ours**: written for this
project from the rows of the content export, with its start slice, phase and objective order and slice sequence taken from one run of the live capture (Xbox 360, build 51539) of this
same world. It is not Bungie's script: the repo holds no script for this world; the restored sets were not read for this folder. The activity host starts it with its own start-only
stub otherwise. It is the mission's own folder: load it with `D1_SCRIPTS_DIR_FOR=act_venus_m01_engineering=<this folder>`. It is written the way the strikes were (#506,
`tools/script-host/tools/strike-gen`) and the way the other story missions were (#515, #519); the generator is `tools/script-host/tools/story-gen` (`venus_m01.mjs`).

Offline results only: the replay below is a unit test (`tools/script-host/test/story_batch4.test.mjs`) on the content export, with no emulator, no
client and no player. Nothing here says the mission works in game.

## Layout

| Path | What it is |
|---|---|
| `es/act_venus_m01_engineering/act_venus_m01_engineering.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/act_venus_m01_engineering/act_venus_m01_engineering/act_venus_m01_engineering_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/act_venus_m01_engineering/act_venus_m01_engineering/enc_entrance_m01.es` | the entrance encounter, named for its bundle |
| `es/act_venus_m01_engineering/*.esu` | small classes for rows that come in groups (the phase objective and its variants, the cutscene, the Vex block interaction) |

## The binder is written from the rows

The world's own group (`0x4786c0e0`, 21 rows: the lifetime, its timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`; its name was not found among the names tried) is
not in this folder. The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle 0x4786c0e0`. No restored file is needed to load this folder.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **capture** = one run of the live capture (Xbox 360, build 51539) of this same world:
its values are test targets, not constants, and no timing is taken from it (phase membership comes from row-name prefixes; type-60 phase rows, trigger firing and cinematic state are never on its wire);
**ours** = an arrangement we chose; **inferred** = a reading of ours with the way to confirm it; **open value** = a number that no row or source gives, a placeholder of ours (each is marked
`# open value: ours` in the script).

**The start slice is `capture`: slice set 161** (the intro cinematic; `shattered_coast` is the region hash of 160 and 161), which matches the fixture.

**The slice sequence is `capture`:** one run of the live capture shows 161, 24, 160, 64, 65 (`shattered_coast`, a slice with no name found, `shattered_coast`, `entrance`, `entrance`; 65 is the outro). The objective order in that run is `capture`: the first sensor in 24; the second sensor in 160; the academy goto in 160 and 64; the Vex block, kill the Vex and resist the Vex in 64, the last two overlapping (resist turns on as kill winds down and they end together); then slice 65 and the activity completes.

**The first and last phases are inferred.** `phase_shattered_coast_intro` (the intro cinematic row, `pf_112_vnr`) is placed first because that run starts in the intro cinematic's slice, and `phase_engineering_outro` (the outro cinematic row, `pf_113_str`) last because it is the slice the run ends in. The type-60 order of the others is `capture`. The root-level trigger `pt_in_baby_shat` and its location `baby_shat` belong to no phase and are not written.

**The squads are the ones one run of the live capture shows activate; which objective each belongs to is ours.** The entrance bundle's waves in the order that run shows (the target dummies; the first cloud with the three marching squads, with the Vex block; the middle snipers and goblins and the fifth cloud; the anchor, the centre squad and the second cloud; the defensive centre squads, right ledge, left ledge and defensive anchors with their clouds) and its three monitors. Which waves belong to which objective is ours: the first group to the Vex block, the next two to kill the Vex, the rest to resist the Vex.

**One community source:** the sensor waits and the conflux interaction (54 s and 40 s, and the conflux completing its objective when used) follow Blam Network's restored 56578 mission scripts (Fukugen Daihon, read from a local checkout; see THIRD_PARTY.md), as values and order in our own words. Every other flow below is read from row names and is labelled ours or inferred.

## Bundle names

Every group id of the export is the FNV-1 of a file name. The phase bundle is the world's own name; the entrance encounter matched a name (`enc_entrance_m01`); the other bundles of the world hold no name found. `29cbd99a` holds loot candy objects (not written) and `38ec3ea6` monitors and dig site squads only (not written).

| Bundle | Group id | What it holds |
|---|---|---|
| `act_venus_m01_engineering` | `0x7b7ae5f8` | the six phase rows (type 60), their objectives, triggers, volumes and the two cinematics (51 rows) |
| `enc_entrance_m01` | `0x288128f1` | the entrance: the marchers, the clouds, the defensive waves, the Vex block (151 rows) |

The regions `shattered_coast` (160 and 161) and `entrance` (64 and 65) each equal the region hash of those slice sets (one hash for both), and `0x8E80D8BE` is that of slice set 24, which is the check that a match is not a hash coincidence.

## Phases and objectives

Order is `capture` except the first and last phases, which are inferred (above). The objectives of a phase are listed in the order one run of the live capture shows them.

| # | Phase row | Region (slice set) | Objectives (row group) | Encounter | The phase |
|---|---|---|---|---|---|
| 1 | `phase_shattered_coast_intro` | `shattered_coast` (161, the start) | none | none | ready, then the intro cinematic until it is done (inferred first) |
| 2 | `phase_shattered_coast_sensors` | `0x8E80D8BE` (24) | sensor 1, sensor 2 | none | a wait each, 54 s and 40 s (the 56578 reference timing), each followed by the objective's completion line |
| 3 | `phase_entrance_goto` | `shattered_coast` (160) | enter the academy | none | the phase's trigger (`pt_entrance`) |
| 4 | `phase_entrance_vex_conflux` | `entrance` (64) | Vex block, kill the Vex | `enc_entrance_m01` | the block is done when a player uses the conflux (interaction, as in the reference; the activity-flag filter form is ours); the dummies and the marchers are placed with it; the middle and centre waves (ours) |
| 5 | `phase_entrance_resist_vex` | `entrance` (64) | resist the Vex | `enc_entrance_m01` | the defensive waves, done once they are dead (ours) |
| 6 | `phase_engineering_outro` | `entrance` (65) | none (inferred) | none | the outro cinematic, a 3 s wait (open value, ours), then `set_activity_complete()` and the lifetime's `end_game(30)` |

Regions: a phase's region is the slice its first objective is served in in that run (the intro and outro: the slices of their cinematics).

## Offline replay against the content export (synthetic, the lab assist's 20 s release; script seconds)

`phase_shattered_coast_intro` begins at 0 s, `phase_shattered_coast_sensors` 21, `phase_entrance_goto` 120, `phase_entrance_vex_conflux` 143, `phase_entrance_resist_vex` 191, `phase_engineering_outro` 215, `activity_complete` at about 239 s with 7 assists (one of them the player's use of the conflux; without that assist the replay stops at the Vex block). Most of it is assist waits where a player would be the real wait. This is a unit test on the content export, not a play.
The test also checks that every declared member (48 of them) is a row of its bundle with the row type of its native type, that the phases begin once each in the order above, that the start region holds the start slice, and that the objectives are announced in the order one run of the live capture shows.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective*.esu`, `*_goto*.esu`). Open value, placeholder of ours.
- 30 s: how long a boss's `is_alive()` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
- 54 s and 40 s: how long the first and the second sensor objective wait: the 56578 reference script's timing (one reference; whether a player can shorten a scan is not observed); each wait starts after the objective's incoming line has finished (up to 15 s), so completion is a little later than in the reference. An optional reminder line before the second sensor and a closing line are not rows of this bundle and are not written.
- The Vex block is done by a player using the conflux (the reference completes it on the block's interactable); the marching squads no longer end it. Ours: the interaction is the activity-flag filter form (an object, a filter and an interactable).
- 3 s: the wait before the activity completes. Open value, ours.
- That the Vex block and the waves belong to the objectives above, and that kill and resist end separately, are ours (that run shows kill and resist overlapping and ending together).

## Not observable (open)

Sequences, music and cinematic playback, trigger conditions, what causes a transition, counters, the objectives one run of the live capture never shows, failure and retry, checkpoints and rewards are in neither the rows nor the capture.
Here kill the Vex (phase 4) and resist the Vex (phase 5) run one after the other, not overlapping as in that run. Open: what a sensor needs beyond the wait; what using the conflux does in the world; the objectives' own overlap; the squads that run does not show change.
Everything the scripts do about them is ours and labelled so above.

## Not written

- The mission's dialogue and music sequences and the objectives' own incoming and completion lines beyond waiting on them.
- The sensors' encounter binding rows, the phase's globals, the nav points and action points, the kill and resist volumes, `pt_in_baby_shat` and its location `baby_shat`.
- The Vex block network object (`o_vex_block_network_a`), the door hack prefab, the minotaur, the tier 2 anchors, the squad members, the marchers' control point paths, the spawn volumes and action point, the candy objects and the dig-site bundle.
- The squad groups (the rows list no children).
- Checkpoints and rewards: not in the rows.

## Running it

```sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch4.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
```

The compile tests need only BullShcript; the replays skip, saying so, without `D1_BUNDLES_DIR`.

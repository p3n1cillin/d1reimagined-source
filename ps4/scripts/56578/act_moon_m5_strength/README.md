<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# act_moon_m5_strength: the project's own Chamber of Night script (build 56578)

BullShcript source for the story mission Chamber of Night (world `act_moon_m5_strength`; activity 180 and the activities that name the same world). It is **ours**: written for this
project from the rows of the content export, with its start slice, phase and objective order and slice sequence taken from one run of the live capture (Xbox 360, build 51539) of this
same world. It is not Bungie's script: the repo holds no script for this world; the restored sets were not read for this folder. The activity host starts it with its own start-only
stub otherwise. It is the mission's own folder: load it with `D1_SCRIPTS_DIR_FOR=act_moon_m5_strength=<this folder>`. It is written the way the strikes were (#506,
`tools/script-host/tools/strike-gen`) and the way the other story missions were (#515, #519); the generator is `tools/script-host/tools/story-gen` (`moon_m5.mjs`).

Offline results only: the replay below is a unit test (`tools/script-host/test/story_batch4.test.mjs`) on the content export, with no emulator, no
client and no player. Nothing here says the mission works in game.

## Layout

| Path | What it is |
|---|---|
| `es/act_moon_m5_strength/act_moon_m5_strength.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/act_moon_m5_strength/act_moon_m5_strength/act_moon_m5_strength_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/act_moon_m5_strength/act_moon_m5_strength/*.es` | one file per encounter bundle (`enc_strength_m5.es` by its name, the two unnamed ones `bundle_<group id>.es`) |
| `es/act_moon_m5_strength/*.esu` | small classes for rows that come in groups (the phase objective and its variants, the cutscene, the button interaction, the ritual's anomaly) |

## The binder is written from the rows

The world's own group (`0x4786c0e0`, 21 rows: the lifetime, its timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`; its name was not found among the names tried) is
not in this folder. The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle 0x4786c0e0`. No restored file is needed to load this folder.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **capture** = one run of the live capture (Xbox 360, build 51539) of this same world:
its values are test targets, not constants, and no timing is taken from it (phase membership comes from row-name prefixes; type-60 phase rows, trigger firing and cinematic state are never on its wire);
**ours** = an arrangement we chose; **inferred** = a reading of ours with the way to confirm it; **open value** = a number that no row or source gives, a placeholder of ours (each is marked
`# open value: ours` in the script).

**The start slice is `capture`: slice set 16** (`hellmouth`), which matches the fixture.

**The slice sequence is `capture`:** one run of the live capture shows 16, 48, 24, 25, 24, 88 (`hellmouth`, `moonbase`, `launchtubes` for 24 and 25, `strength`). The objective order in that run is `capture`: the Hellmouth interaction in 16; the launch tubes goto in 16, 48 and 24; the cinematic trigger in 24; the Strength goto in 24; the ritual trigger, then the kill, with the jammer appearing while the kill is still counting (the two overlap), then the button, in 88; then the activity completes.

**The cinematic phase is inferred:** slice 25 is the cinematic; the phase row `phase_cinematic` (the door device and the cinematic, no objective) is placed there, between the launch tubes and the Strength goto. The type-60 order phase_2_hellmouth, phase_goto_launchtubes, phase_3_launchtubes, phase_goto_strength, phase_strength_start, phase_4_strength, phase_strength_complete is `capture`.

**The squads are the ones one run of the live capture shows activate; which objective each belongs to is ours.** The launch tubes squads served in slice 24 during the Strength goto, in the order that run shows (the court, tube and end squads); the cave ledge and hall squads on the entry to 88 and the Strength thralls later; and the ritual bundle's rows in the order that run shows (the rush gate, the dark ritual squad, the anomaly, the intro and selection gates, the exploder, knight and trooper waves, the Void hop-on, the swords gate). The Lower Citadel and Wisdom bundles (`651ac41f`, `61b7ee6b`) are not served in that run and are not placed.

**No community source was consulted.** Every flow below is read from row names and is labelled ours or inferred.

## Bundle names

Every group id of the export is the FNV-1 of a file name. The phase bundle is the world's own name; one encounter matched a name (`enc_strength_m5`); the launch tubes (`0x43f9e8c3`) and the ritual (`0xd53aaa20`) hold no name found, so each is a file named for its group id. `f385d0ca` holds the mission's sequences (37 rows) and is not written.

| Bundle | Group id | What it holds |
|---|---|---|
| `act_moon_m5_strength` | `0x916e81ae` | the eight phase rows (type 60), their objectives, triggers and volumes (75 rows) |
| `bundle_43f9e8c3` | `0x43f9e8c3` | the launch tubes: the court, hold-point, gate, tube and end squads (167 rows; no name found) |
| `enc_strength_m5` | `0x7da1d57e` | Strength: the cave, the annex, the thralls, the gate objects (74 rows) |
| `bundle_d53aaa20` | `0xd53aaa20` | the ritual: the dark ritual, the waves, the gates, the anomaly (114 rows; no name found) |

The regions `hellmouth` 16, `launchtubes` 24 and 25 (one region hash for both) and `strength` 88 each equal the region hash of that slice set, which is the check that a match is not a hash coincidence.

## Phases and objectives

Order is `capture` except the cinematic phase, which is inferred (above). The objectives of a phase are listed in the order one run of the live capture shows them.

| # | Phase row | Region (slice set) | Objectives (row group) | Encounter | The phase |
|---|---|---|---|---|---|
| 1 | `phase_2_hellmouth` | `hellmouth` (16, the start) | multiple interaction | none | ready, then a wait (open value, ours) |
| 2 | `phase_goto_launchtubes` | `hellmouth` (16) | goto the launch tubes | none | the goto |
| 3 | `phase_3_launchtubes` | `launchtubes` (24) | cinematic trigger | none | the trigger |
| 4 | `phase_cinematic` | `launchtubes` (25) | none (inferred) | none | the cinematic, until it is done |
| 5 | `phase_goto_strength` | `launchtubes` (24) | goto Strength | `bundle_43f9e8c3` | the eleven squads, then the goto |
| 6 | `phase_strength_start` | `strength` (88) | ritual trigger | `enc_strength_m5` | the two entry squads, then the trigger |
| 7 | `phase_4_strength` | `strength` (88) | kill, jammer | `bundle_d53aaa20`, `enc_strength_m5` | the ritual's waves; the jammer after the first wave; both done once the squads are dead (ours) |
| 8 | `phase_strength_complete` | `strength` (88) | button | none | the button placement, used once; a 3 s wait (open value, ours), then `set_activity_complete()` and the lifetime's `end_game(30)` |

Regions: a phase's region is the slice its first objective is served in in that run.

## Offline replay against the content export (synthetic, the lab assist's 20 s release; script seconds)

`phase_2_hellmouth` begins at 0 s, `phase_goto_launchtubes` 13, `phase_3_launchtubes` 36, `phase_cinematic` 58, `phase_goto_strength` 79, `phase_strength_start` 102, `phase_4_strength` 125, `phase_strength_complete` 234, `activity_complete` at about 260 s with 12 assists. Most of it is assist waits where a player would be the real wait. This is a unit test on the content export, not a play.
The test also checks that every declared member (76 of them) is a row of its bundle with the row type of its native type, that the phases begin once each in the order above, that the start region holds the start slice, and that the objectives are announced in the order one run of the live capture shows.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective*.esu`, `*_goto*.esu`). Open value, placeholder of ours.
- 30 s: how long a boss's `is_alive()` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
- 10 s: how long the Hellmouth interaction objective waits: nothing in the rows or the capture says what the four interactions are. Open value, placeholder of ours.
- 3 s: the wait before the activity completes. Open value, ours.
- Which squads each objective counts, where and when each is placed, how the kill and the jammer end and what the ritual trigger is for are ours.

## Not observable (open)

Sequences, music and cinematic playback, trigger conditions, what causes a transition, counters, the objectives one run of the live capture never shows, failure and retry, checkpoints and rewards are in neither the rows nor the capture.
Open: the Hellmouth interactions; what the door device does in the cinematic; the ritual's hop-ons; the squads that run does not show change.
Everything the scripts do about them is ours and labelled so above.

## Not written

- The mission's dialogue and music sequences (the sequence bundle `f385d0ca`) and the objectives' own incoming and completion lines beyond waiting on them.
- The Hellmouth interaction's four binding rows, the kill's squad binding, the jammer's and the button's bindings, the climax trigger group and its volume, the damage action point and every nav point.
- The Void hop-on (`ho_void_t01`) and the anomaly's wizard-cast hop-on and filter, the ritual's lasers, ghosts and damage void, the hazard filter and the wave announcement sequences.
- The squads that run does not show change: in the launch tubes bundle the other court, hold-point, gate and end squads; in the Strength bundle the cave thrall, the annex ogre and the cutter; in the ritual bundle `sq_thrall`, `sq_thrall_intro`, `sq_thrall_exploders_a2` and `_b3` and `sq_minibosses_tier2`; the Lower Citadel and Wisdom bundles (not served in that run).
- The gate objects beyond those placed, the triggers and monitors of the three bundles, the firing areas and the squad groups (the rows list no children).
- Checkpoints and rewards: not in the rows.

## Running it

```sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch4.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
```

The compile tests need only BullShcript; the replays skip, saying so, without `D1_BUNDLES_DIR`.

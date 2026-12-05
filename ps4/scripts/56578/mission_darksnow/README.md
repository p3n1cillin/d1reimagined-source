<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# mission_darksnow: the project's own The Coming War script (build 56578)

BullShcript source for the story mission The Coming War (world `mission_darksnow`; activity 235 and the activities that name the same world). It is **ours**: written for this
project from the rows of the content export, with its start slice, phase and objective order and slice sequence taken from one run of the live capture (Xbox 360, build 51539) of this
same world. It is not Bungie's script: the repo holds no script for this world; the restored sets were not read for this folder. The activity host starts it with its own start-only
stub otherwise. It is the mission's own folder: load it with `D1_SCRIPTS_DIR_FOR=mission_darksnow=<this folder>`. It is written the way the strikes were (#506,
`tools/script-host/tools/strike-gen`) and the way the other story missions were (#515, #519); the generator is `tools/script-host/tools/story-gen` (`darksnow.mjs`).

Offline results only: the replay below is a unit test (`tools/script-host/test/story_batch6.test.mjs`) on the content export, with no emulator, no
client and no player. Nothing here says the mission works in game.

## Layout

| Path | What it is |
|---|---|
| `es/mission_darksnow/mission_darksnow.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/mission_darksnow/mission_darksnow/mission_darksnow_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/mission_darksnow/mission_darksnow/bundle_*.es` | one file per encounter bundle, named for its group id (no name found for any) |
| `es/mission_darksnow/*.esu` | small classes for rows that come in groups (the phase objective and its variants, the cutscene) |

## The binder is written from the rows

The world's own group (`0x4786c0e0`, 21 rows: the lifetime, its timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`; its name was not found among the names tried) is
not in this folder. The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle 0x4786c0e0`. No restored file is needed to load this folder.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **capture** = one run of the live capture (Xbox 360, build 51539) of this same world:
its values are test targets, not constants, and no timing is taken from it (phase membership comes from row-name prefixes; type-60 phase rows, trigger firing and cinematic state are never on its wire);
**ours** = an arrangement we chose; **inferred** = a reading of ours with the way to confirm it; **open value** = a number that no row or source gives, a placeholder of ours (each is marked
`# open value: ours` in the script).

**The start slice is `capture`: slice set 25** (`stronghold`), which matches the fixture.

**The slice sequence is `capture`:** one run of the live capture shows 25, 24, 8, 0 and, once the activity is complete, 1 (`stronghold` is slice sets 24 and 25, `base` 8, `airfield` 0 and 1). The objective order in that run is `capture`: the enter-base objective in 24; the investigate-base objective in 24 and then 8; the kill-the-Taken objective in 8 (the reveal trigger crossing just before it); the airfield goto in 8 and then 0; the exfil in 0; then the activity completes. One cinematic plays in slice 25 before the first objective and one after completion; which cinematic each is is not observed.

**The phase order is `capture` where objectives show it, and the type-60 order of the phase rows (intro, stronghold, enter base, reveal, airfield goto, exfil) agrees with it.** The outro phase (`outro_cine_airfield_phase`) is **inferred**: that run shows the activity complete before the outro cinematic, so the script completes the activity as the outro starts and plays the cinematic after (the cinematic's identity is inferred from the phase's name). The opening cinematic's phase (`intro_cine_stronghold_phase`) is likewise inferred from its name and its place in the type-60 order.

**The squads are the ones one run of the live capture shows change; which phase and objective each belongs to is ours.** The stronghold's two squads (the back anchor, the running Cabal) in slice 24; the base's squads in the order that run shows them after slice 8 is entered (the visage and psion squads, the Taken knight, the door phalanx, hall and playfight squads, the hall phalanxes and anchors), split by us into three groups; the airfield's squads after slice 0 is entered, in four groups in that order. The trip-mine objective never activates in that run and is not scripted.

**No community source was consulted.** Every flow below is read from row names and is labelled ours or inferred.

## Bundle names

Every group id of the export is the FNV-1 of a file name. The world's group id (`0x36d8d7e5` in the world table) is not a bundle of this export; no name was found for any of the mission's bundles, so the root names the phase bundle by its group id and each encounter is a file named for its group id. `0x1702136e` holds the dialogue and music sequences (34 rows) and is not written.

| Bundle | Group id | What it holds |
|---|---|---|
| `0xc07cc82c` | `0xc07cc82c` | the seven phase rows (type 60), their objectives, triggers and volumes (60 rows; no name found) |
| `bundle_b38f4748` | `0xb38f4748` | the stronghold: its squads, the crashed-ship objects and sequences (109 rows) |
| `bundle_0e747941` | `0x0e747941` | the base: the psion, knight, hall and playfight squads, the lures, the portals (198 rows) |
| `bundle_15823806` | `0x15823806` | the airfield: the elevator, bridge and playfight squads, the carrier prefab (145 rows) |

The regions `airfield` (0 and 1, one hash for both), `base` 8 and `stronghold` (24 and 25, one hash for both) each equal the region hash of those slice sets.

## Phases and objectives

Order is `capture` except the two cinematic phases, which are inferred (above). The objectives of a phase are listed in the order one run of the live capture shows them.

| # | Phase row | Region (slice set) | Objectives (row group) | Encounter | The phase |
|---|---|---|---|---|---|
| 1 | `intro_cine_stronghold_phase` | `stronghold` (25, the start) | none | none | ready; the opening cinematic (inferred) |
| 2 | `kill_cabal_stronghold_phase` | `stronghold` (24) | enter the base (goto) | `bundle_b38f4748` | the two stronghold squads, then the trigger |
| 3 | `enter_base_phase` | `stronghold` (24, then 8) | investigate the base (goto) | `bundle_0e747941` | the visage and first psion squads, then the trigger |
| 4 | `taken_reveal_base_phase` | `base` (8) | kill the Taken | `bundle_0e747941` | the reveal trigger, then the knight and hall squads, done once the knight is dead (ours) |
| 5 | `goto_airfield_phase` | `base` (8, then 0) | goto the airfield | `bundle_0e747941` | the hall phalanxes and anchors, then the trigger |
| 6 | `exfil_airfield_phase` | `airfield` (0) | exfil (goto) | `bundle_15823806` | the four airfield groups; the fly-in trigger, then the exfil trigger |
| 7 | `outro_cine_airfield_phase` | `airfield` (0 and 1) | none | none | `set_activity_complete()`, the fade-out sequence, the outro cinematic (inferred), the lifetime's `end_game(30)` |

Regions: a phase's region is the slice its first objective is served in in that run (the cinematic phases take the slice they play in).

## Offline replay against the content export (synthetic, the lab assist's 20 s release; script seconds)

`kill_cabal_stronghold_phase` begins at 21 s, `enter_base_phase` 44, `taken_reveal_base_phase` 66, `goto_airfield_phase` 110, `exfil_airfield_phase` 133, `outro_cine_airfield_phase` 178, `activity_complete` at 178 s with 9 assists (the first phase begins at 0 s). Most of it is assist waits where a player would be the real wait. This is a unit test on the content export, not a play.
The test also checks that every declared member (61 of them) is a row of its bundle with the row type of its native type, that the phases begin once each in the order above, that the start region holds the start slice, and that the objectives are announced in the order one run of the live capture shows.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective*.esu`, `*_goto*.esu`). Open value, placeholder of ours.
- 30 s: how long a boss's `is_alive()` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
- 15 s: how long the outro's fade-out sequence may hold the cinematic. Open value, placeholder of ours.
- Which squads each objective counts, and that the knight squad is what the kill objective counts, are ours.

## Not observable (open)

Sequences, music and cinematic playback, trigger conditions, what causes a transition, counters, the objectives one run of the live capture never shows, failure and retry, checkpoints and rewards are in neither the rows nor the capture.
Open: which cinematic each of the two is; the trip-mine objective (never activates in that run); the conditions of the triggers; the ship's fly-in and its wipe-players hop-on (never used).
Everything the scripts do about them is ours and labelled so above.

## Not written

- The dialogue and music sequences (`0x1702136e`) and the objectives' own incoming and completion lines beyond waiting on them.
- The phase bundle's two ghost links, the cinematic `ci_154a_sto`, `ci_159_sep_entry`, the trip-mine objective and its mine object and nav point, the wipe-players hop-on, the return-to-orbit overrides, the nav points.
- The stronghold's other squads (mid, anchor, ledge, below-ledge, dropship, scare tactics, crawlers), its objects, sequences, triggers, command scripts and firing areas.
- The base's ambush, back-hall, portal and casualty squads, its lures and strobes and its doors; the airfield's interior and second bridge psion squads, its blight and carrier prefabs and its doors.
- The squad groups (the rows list no children).
- Checkpoints and rewards: not in the rows.

## Running it

```sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch6.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
```

The compile tests need only BullShcript; the replays skip, saying so, without `D1_BUNDLES_DIR`.

<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# mission_mutt: the project's own The Iron Tomb script (build 56578)

BullShcript source for the story mission The Iron Tomb (world `mission_mutt`; activity 395 and 396 and the activities that name the same world). It is **ours**: written for this
project from the rows of the content export, with no live capture behind it: its phase and objective order and its slices are inferred from the row names. It is not Bungie's script: the repo holds no script for this world; the restored sets were not read for this folder. The activity host starts it with its own start-only
stub otherwise. It is the mission's own folder: load it with `D1_SCRIPTS_DIR_FOR=mission_mutt=<this folder>`. It is written the way the strikes were (#506,
`tools/script-host/tools/strike-gen`) and the way the other story missions were (#515, #519); the generator is `tools/script-host/tools/story-gen` (`mutt.mjs`).

Offline results only: the replay below is a unit test (`tools/script-host/test/story_batch10.test.mjs`) on the content export, with no emulator, no
client and no player. Nothing here says the mission works in game.

## Layout

| Path | What it is |
|---|---|
| `es/mission_mutt/mission_mutt.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/mission_mutt/mission_mutt/mission_mutt_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/mission_mutt/mission_mutt/bundle_*.es` | one file per encounter bundle (six), named for its group id (no name found for any) |
| `es/mission_mutt/*.esu` | small classes for rows that come in groups (the phase objective and its variants, none beyond the objective classes) |

## The binder is written from the rows

The world's own group (`0x4786c0e0`, 21 rows: the lifetime, its timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`; its name was not found among the names tried) is
not in this folder. The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle 0x4786c0e0`. No restored file is needed to load this folder.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **inferred** = a reading of ours from the row names, the bundle structure and the slice sets the bundles are served in, with the way to confirm it (a lab run; there is no live capture of this world); **ours** = an arrangement we chose; **open value** = a number that no row or source gives, a placeholder of ours (each is marked
`# open value: ours` in the script).

**There is no live capture of this world. No run of the live capture (Xbox 360, build 51539) exists for it, so the order is inferred from the row names: each phase's name says where it is and what it asks (the tanker, the fortress, then the tomb: find the elevator, enter the elevator, enter the chamber, the boss, the escape, the end), the squads' names say the same (coast, exterior, halls, engines, outside, thunderdome, pit, hvac, elevator, chamber, tomb, escape), and the mission's own bundles are served in one slice set each; the way to confirm it is a lab run.** Every start slice, phase order, objective order and squad assignment below is ours or inferred, and the replay below shows only that the scripts compile and run offline on the export.

**The start slice is inferred:** slice set 40 (the coast, no region name found: `0x93f6c89d`). The pit (64) and the thunderdome interior (144) have no phase of their own: their squads are placed by the fortress phase (ours). The bundles served in several worlds are not mission content.

The squad and object rows the scripts place are rows of the 56578 export, in bundles served in one slice set of the world; the bundles the world shares with other worlds or serves publicly are not mission content and are not written.

**No community source was consulted.** Every flow below is read from row names and is labelled ours or inferred.

## Bundle names

Every group id of the export is the FNV-1 of a file name. The phase bundle is the world's own name; no name was found for the six encounter bundles, so each is a file named for its group id. The other slice bundles are shared with the other Plaguelands worlds or public and are not written.

| Bundle | Group id | What it holds |
|---|---|---|
| `mission_mutt` | `0xde5cc722` | the phase rows (type 60), their objectives, triggers and monitors (115 rows) |
| `bundle_71eb65ee` | `0x71eb65ee` | slice 40: the coast's two squads (8 rows) |
| `bundle_5ea85051` | `0x5ea85051` | slice 136: the ship's 16 squads and the tanker objects (97 rows) |
| `bundle_87934d52` | `0x87934d52` | slice 48: the fortress's 12 squads (68 rows) |
| `bundle_e1dfab35` | `0xe1dfab35` | slice 64: the pit's four squads (23 rows) |
| `bundle_d13d9c8f` | `0xd13d9c8f` | slice 144: the thunderdome interior's four squads (26 rows) |
| `bundle_eff29b22` | `0xeff29b22` | slice 152: the tomb's 46 squads and the axe objects (354 rows) |

The regions `fortress` (slice set 48) and `tomb` (152) each equal the region hash of that slice set; slice sets 40 and 136 are named by their hashes (`0x93f6c89d`, `0xb1ccc4a0`).

## Phases and objectives

Order is inferred (above): the phase names. The objectives of a phase are listed in the order of the phase files.

| # | Phase row | Region (slice set) | Objectives (row group) | Encounter | The phase |
|---|---|---|---|---|---|
| 1 | `mission_mutt_tanker_goto_phase` | `0x93f6c89d` (40, the start) | `mutt_tanker_goto_generic_objective` | `bundle_71eb65ee` | ready; the coast squads; the phase's trigger (inferred) |
| 2 | `mission_mutt_tanker_interact_phase` | `0xb1ccc4a0` (136) | `mutt_tanker_destroy_generic_objective` | `bundle_5ea85051` | the tanker objects; the ship squads in three steps (ours) |
| 3 | `mission_mutt_fortress_goto_phase` | `fortress` (48) | `mutt_fortress_goto_generic_objective` | `bundle_87934d52`, `bundle_e1dfab35`, `bundle_d13d9c8f` | the fortress, pit and thunderdome squads on their own threads (ours); the phase's trigger bound to its location (inferred) |
| 4 | `mission_mutt_tomb_find_elevator_phase` | `tomb` (152) | `mutt_tomb_goto_generic_objective`, `mutt_tomb_find_elev_interact_objective` | `bundle_eff29b22` | the duct squads, done once dead (ours); a 10 s wait (open value, ours) |
| 5 | `mission_mutt_tomb_enter_elevator_phase` | `tomb` (152) | `mutt_tomb_enter_elevator_trigger_objective` | `bundle_eff29b22` | the elevator squads; the objective's trigger (inferred) |
| 6 | `mission_mutt_tomb_enter_chamber_phase` | `tomb` (152) | `mutt_tomb_enter_chamber_trigger_objective`, `mutt_tomb_find_button_objective` | `bundle_eff29b22` | the chamber squads; the objective's trigger (inferred); done once dead (ours) |
| 7 | `mission_mutt_tomb_boss_phase` | `tomb` (152) | `mutt_tomb_press_button_objective`, `mutt_tomb_pick_up_axe_objective`, `mutt_tomb_boss_generic_objective` | `bundle_eff29b22` | 10 s waits (open values, ours); the axe objects; the three Iron Lords and three waves in steps (ours) |
| 8 | `mission_mutt_tomb_escape_phase` | `tomb` (152) | `mutt_tomb_start_destruct_objective`, `mutt_tomb_escape_objective` | `bundle_eff29b22` | a 10 s wait (open value, ours); the escape squads (ours) |
| 9 | `mission_mutt_tomb_end_phase` | `tomb` (152) | none (inferred) | none | `set_activity_complete()`, the cinematic `black_screen_cinematic`, the lifetime's `end_game(30)` |

Regions: a phase's region is the slice set the bundle of its objectives is served in (inferred).

## Offline replay against the content export (synthetic, the offline replay's assist release (20 s, ours, a test value); script seconds)

`mission_mutt_tanker_interact_phase` begins at 23 s, `mission_mutt_fortress_goto_phase` 88, `mission_mutt_tomb_find_elevator_phase` 111, `mission_mutt_tomb_enter_elevator_phase` 148, `mission_mutt_tomb_enter_chamber_phase` 171, `mission_mutt_tomb_boss_phase` 218, `mission_mutt_tomb_escape_phase` 326, `mission_mutt_tomb_end_phase` 382, `activity_complete` at about 382 s with 16 assist releases in that replay (the placeholder assist's own output; the first phase begins at 0 s). Most of it is assist waits where a player would be the real wait. This is a unit test on the content export, not a play.
The test also checks that every declared member (138 of them) is a row of its bundle with the row type of its native type, that the phases begin once each in the order above, that the start region holds the start slice, that every squad and object the encounter scripts and the phase files declare is placed (its rows change in the replay; every element of an array and every member of a class instance), and that the objectives are announced in the order of the phase files.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective*.esu`, `*_goto*.esu`). Open value, placeholder of ours.
- 30 s: how long a boss's `is_alive()` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
- 10 s (four times): what completes the elevator interaction, the button, the pick-up of the axe and the start of the destruct. Open value, placeholder of ours.
- 3 s: the wait before the activity completes. Open value, ours.
- Which phase and objective each squad belongs to, that the pit and thunderdome squads belong to the fortress phase and the grouping and the steps are ours.

## Not observable (open)

Sequences, music and cinematic playback, trigger conditions, what causes a transition, counters, the objectives (nothing shows any of them), failure and retry, checkpoints and rewards are in neither the rows nor any capture.
Open: everything about the order and the slices (the way to confirm it is a lab run); what completes the interaction, button, axe and destruct objectives; the conditions of every trigger; the bundles' own triggers; the region names of two slice sets.
Everything the scripts do about them is ours and labelled so above. Where a section waits on a trigger whose condition is inferred, it would stall in game if the trigger never fires.

## Not written

- The dialogue and music sequences, the objectives' own incoming and completion lines beyond waiting on them.
- The phases' ghost links and monitors and volumes (the tanker destroy volume, the find-button and escape monitors).
- The ship's doors, terminals' holder, carry, receptacle and interact objects, the cable object; the fortress's cable object and three triggers; the tomb's doors, flare, urns, Siva objects, lights, console screen, escape audio, seven triggers and six objectives; the pit's alert trigger; the thunderdome's two spawn triggers.
- The squad groups (the rows list no children).
- Checkpoints and rewards: not in the rows.

## Running it

```sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch10.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
```

The compile tests need only BullShcript; the replays skip, saying so, without `D1_BUNDLES_DIR`.

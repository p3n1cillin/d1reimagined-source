<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# act_moon_m1_launchtubes: the project's own The Dark Beyond script (build 56578)

BullShcript source for the story mission The Dark Beyond (world `act_moon_m1_launchtubes`; activity 174 and the activities that name the same world). It is **ours**: written for this
project from the rows of the content export, with its start slice, phase and objective order and slice sequence taken from one run of the live capture (Xbox 360, build 51539) of this
same world. It is not Bungie's script: the repo holds no script for this world; the restored sets were not read for this folder. The activity host starts it with its own start-only
stub otherwise. It is the mission's own folder: load it with `D1_SCRIPTS_DIR_FOR=act_moon_m1_launchtubes=<this folder>`. It is written the way the strikes were (#506,
`tools/script-host/tools/strike-gen`) and the way the earlier story missions were (#515, #519, #520); the generator is `tools/script-host/tools/story-gen` (`dark_beyond.mjs`).

Offline results only: the replay below is a unit test (`tools/script-host/test/story_batch3.test.mjs`) on the content export, with no emulator, no
client and no player. Nothing here says the mission works in game.

## Layout

| Path | What it is |
|---|---|
| `es/act_moon_m1_launchtubes/act_moon_m1_launchtubes.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/act_moon_m1_launchtubes/act_moon_m1_launchtubes/act_moon_m1_launchtubes_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/act_moon_m1_launchtubes/act_moon_m1_launchtubes/bundle_*.es` | one file per encounter bundle, named for its group id (no name found) |
| `es/act_moon_m1_launchtubes/*.esu` | small classes for rows that come in groups (the phase objective and its variants, the cutscene, the button interactions) |

## The binder is written from the rows

The world's own group (`0x4786c0e0`, 21 rows: the lifetime, its timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`; its name was not found among the names tried) is
not in this folder. The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle 0x4786c0e0`. No restored file is needed to load this folder.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **capture** = one run of the live capture (Xbox 360, build 51539) of this same world:
its values are test targets, not constants, and no timing is taken from it (phase membership comes from row-name prefixes; type-60 phase rows, trigger firing and cinematic state are never on its wire); **ours** =
an arrangement we chose; **inferred** = a reading of ours with the way to confirm it; **open value** = a number that no row or source gives, a placeholder of ours.

**The start slice is `capture`: slice 9** (`accelerator`; slices 8 and 9 share one region hash), which matches the activity table's start; the private start, 8, is seen afterwards.

**The slice sequence is `capture`:** one run of the live capture shows 9, 8, 48, 24, 25, 24 (`accelerator`, `accelerator`, `moonbase`, `launchtubes`, `launchtubes`, `launchtubes`). All 11 objectives are seen, in this order: `pf_gen_obj_explore`, `pf_objective_button_a`, `pf_gen_obj_defend`, `pf_obj_moonbase_m1_terminal` (slice 8 until 48), `pf_objective_goto`, `pf_gen_obj_find_guardian`, `pf_objective_button_false`, `pf_gen_obj_kill_all`, `pf_trigger_ghost`, `pf_objective_kill`, `pf_objective_button_ghost`, then the activity completes. Phase membership (row-name prefixes) gives the phase order `phase_1_accelerator`, `phase_moonbase`, `phase_goto_launchtubes`, `phase_3_launchtubes`, `phase_door_launchtubes`, `phase_5_launchtubes`, `phase_launchtubes_complete`.

**Two phases are inferred.** `phase_intro_cin` (the cinematic `pf_cine_109_mnr`) is placed first and `phase_4_launchtubes` (the cinematic `pf_cine_110_mst`) between the door and the fifth phase: neither has an objective and cinematic playback is never on the wire.

**The squads are the ones one run of the live capture serves.** The accelerator bundle (`0x2495f541`) is active in slice 8; the launch tubes bundle (`0x43f9e8c0`) wakes on entering 25, its gate squads around `pf_gen_obj_kill_all` and its court squads later. Which objective the rest belong to is ours. The sequence and audio bundles are not written.

**No community source was consulted.** Every flow below is read from row names and is labelled ours or inferred.

## Bundle names

Every group id of the export is the FNV-1 of a file name. The phase bundle is the world's own name (`act_moon_m1_launchtubes`); the two encounters hold no name found (the candidates tried did not hit), so each is a file named for its group id.

| Bundle | Group id | What it holds |
|---|---|---|
| `act_moon_m1_launchtubes` | `0x7029bd3d` | the nine phase rows (type 60), their objectives, triggers, volumes and the two cinematics (106 rows) |
| `bundle_2495f541` | `0x2495f541` | the accelerator: interior, drop, north, east and pike squads, two placements (202 rows; no name found) |
| `bundle_43f9e8c0` | `0x43f9e8c0` | the launch tubes: helipad, gate, court, tube and end squads, the gate objects (194 rows; no name found) |

The regions `accelerator` (8 and 9), `launchtubes` (24 and 25) and `moonbase` 48 each equal the region hash of that slice set.

## Phases and objectives

Order is `capture` except the two cinematic phases, which are inferred (above). The objectives of a phase are listed in the order one run of the live capture shows them.

| # | Phase row | Region (slice set) | Objectives (row group) | Encounter | The phase |
|---|---|---|---|---|---|
| 1 | `phase_intro_cin` | `accelerator` (9, the start) | none (inferred) | none | ready, then the introduction cinematic until it is done |
| 2 | `phase_1_accelerator` | `accelerator` | explore, button_a, defend | `bundle_2495f541` | the interior squads; the button used; the drop, north, east and pike squads, each done once dead or used (ours) |
| 3 | `phase_moonbase` | `accelerator` | moonbase terminal | none | a 10 s wait (open value: ours) |
| 4 | `phase_goto_launchtubes` | `moonbase` (48) | goto | none | the goto at its trigger bound to the `launchtubes` location |
| 5 | `phase_3_launchtubes` | `launchtubes` | find_guardian, button_false | `bundle_43f9e8c0` | the helipad squads, `pt_guardian_down` (inferred), then the button used |
| 6 | `phase_door_launchtubes` | `launchtubes` | kill_all | `bundle_43f9e8c0` | the gate objects and squads, done once the squads are dead (ours) |
| 7 | `phase_4_launchtubes` | `launchtubes` | none (inferred) | none | the cinematic until it is done |
| 8 | `phase_5_launchtubes` | `launchtubes` | trigger_ghost, kill | `bundle_43f9e8c0` | the ghost trigger (inferred), then the court, tube and end squads dead (ours) |
| 9 | `phase_launchtubes_complete` | `launchtubes` | button_ghost | none | the button used, a 3 s wait (open value: ours), `set_activity_complete()` and the lifetime's `end_game(30)` |

Regions: a phase's region is the slice its first objective is active in (the terminal objective is active in 8 until 48 is entered); the introduction, accelerator and terminal phases are in `accelerator`, the walk in `moonbase`, the rest in `launchtubes`.

## Offline replay against the content export (synthetic, the lab assist's 20 s release; script seconds)

`phase_intro_cin` begins at 0 s, `phase_1_accelerator` 21, `phase_moonbase` 133, `phase_goto_launchtubes` 145, `phase_3_launchtubes` 169, `phase_door_launchtubes` 215, `phase_4_launchtubes` 239, `phase_5_launchtubes` 260, `phase_launchtubes_complete` 345, `activity_complete` at about 370 s with 17 assists. Most of it is assist waits where a player would be the real wait; the figures are the replay's own, not the mission's.
The test also checks that every declared member (102 of them) is a row of its bundle with the row type of its native type, and that the objectives are announced in the order one run of the live capture shows.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective*.esu`, `*_goto*.esu`). Open value, placeholder of ours.
- 30 s: how long a boss's `is_alive()` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
- 10 s: how long the moonbase terminal objective waits (`phase_moonbase`): nothing in the rows or the capture says what completes it. Open value, placeholder of ours.
- 3 s: the wait before the activity completes (`phase_launchtubes_complete`). Open value, ours.
- Which squads each objective counts, and where and when each is placed, are ours (one run of the live capture serves them and says no more).

## Not observable (open)

Dialogue, music and cinematics (playback and state), trigger conditions and firing, counters, failure and retry, checkpoints and rewards are in neither the rows nor the capture.
Open: the two cinematic phases' places; what completes the terminal objective and each button; what `pt_guardian_down`, `pt_wizard` and the trigger groups gate; the wizard spawn; the sequences.
Everything the scripts do about them is ours and labelled so above.

## Not written

- The mission's dialogue and music sequences, the cinematics' contents and the objectives' own incoming and completion lines beyond waiting on them.
- The phases' trigger groups and volumes (`tg_m1_accel_combat`, `tg_moon_m1_door_so`, `tg_moon_m1_climax_so` and their volumes), the music triggers, `tv_obj_defend`, `tv_loot`, the wizard trigger's use, the action points and the objectives' phase-side objects and squads.
- The other drop squads, dropships, patrol objectives, audio sequences and kill volumes of the accelerator bundle; the exit gates, the spawn performance and prefabs, the friendly objective and the triggers of the launch tubes bundle.
- The other slice bundles (patrols, chests, events, ambient squads of the world).
- Checkpoints and rewards: not in the rows.

## Running it

```sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch3.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
```

The compile tests need only BullShcript; the replays skip, saying so, without `D1_BUNDLES_DIR`.

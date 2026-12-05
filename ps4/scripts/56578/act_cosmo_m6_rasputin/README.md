<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# act_cosmo_m6_rasputin: the project's own Siege of the Warmind script (build 56578)

BullShcript source for the story mission Siege of the Warmind (world `act_cosmo_m6_rasputin`; activity 209 and the activities that name the same world). It is **ours**: written for this
project from the rows of the content export, with its start slice, phase and objective order and slice sequence taken from one run of the live capture (Xbox 360, build 51539) of this
same world. It is not Bungie's script: the repo holds no script for this world; the restored sets were not read for this folder. The activity host starts it with its own start-only
stub otherwise. It is the mission's own folder: load it with `D1_SCRIPTS_DIR_FOR=act_cosmo_m6_rasputin=<this folder>`. It is written the way the strikes were (#506,
`tools/script-host/tools/strike-gen`) and the way Shrine of Oryx and The Archive were (#515); the generator is `tools/script-host/tools/story-gen` (`siege.mjs`).

Offline results only: the replay below is a unit test (`tools/script-host/test/story_batch2.test.mjs`) on the content export, with no emulator, no
client and no player. Nothing here says the mission works in game.

## Layout

| Path | What it is |
|---|---|
| `es/act_cosmo_m6_rasputin/act_cosmo_m6_rasputin.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/act_cosmo_m6_rasputin/act_cosmo_m6_rasputin/act_cosmo_m6_rasputin_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/act_cosmo_m6_rasputin/act_cosmo_m6_rasputin/*.es` | one file per encounter bundle (the two named ones by their name, the two unnamed ones `bundle_<group id>.es`) |
| `es/act_cosmo_m6_rasputin/*.esu` | small classes for rows that come in groups (the phase objective and its variants) |

## The binder is written from the rows

The world's own group (`0x4786c0e0`, 21 rows: the lifetime, its timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`; its name was not found among the names tried) is
not in this folder. The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle 0x4786c0e0`. No restored file is needed to load this folder.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **capture** = the live capture (Xbox 360, build 51539) of this same world, one run
each: its values are test targets, not constants, and no timing is taken from it (phase membership comes from row-name prefixes; type-60 phase rows and trigger firing are never on its wire); **ours** =
an arrangement we chose; **inferred** = a reading of ours with the way to confirm it; **open value** = a number that no row or source gives, a placeholder of ours.

**The start slice is `capture`: slice set 48**, which matches the activity table's start. It is a public slice whose region name was not found, so the script writes its region hash `0x6AA103C6`.

**The slice sequence is `capture`:** one run of the live capture shows 48, 88, 144, 136. The objective order in that run is `capture`: the vendor goto (`phase_rasputin_vendor_main`) is active from 48 and completes around the entry to 144; the intro's terminal goto (`phase_rasputin_intro`) is active in 144 and then 136; the boss kill (`phase_rasputin_boss`, sparse frames) is served in 136. The phase order vendor_main, intro, boss is `capture`.

**The fourth phase is inferred.** The bundle has a fourth phase row, `phase_rasputin_final` (a goto to the end, trigger `pt_end`), whose objective the capture NEVER shows: in that run the activity completes after the boss phase. The script keeps the phase last, announces no objective in it and completes the activity after a short wait (ours). Ending at the boss phase would be equally consistent with the capture; the final objective is listed open.

**The squads are the ones one run of the live capture serves.** The two hall troopers (`enc_rasputin_m6_hall`), the two boss wizards `sq_omnigul` and `sq_omnigul_watch` (`enc_rasputin_m6`) and, until slice 136 loads, the tank, the dropship tank, the Fallen road squad and the Hive road squad of the two road bundles. Where and when each is placed is ours.

**No community source was consulted.** Every flow below is read from row names and is labelled ours or inferred.

## Bundle names

Every group id of the export is the FNV-1 of a file name. The phase bundle is the world's own name; two encounters matched a name (`enc_<region>_m6`); the two road bundles and the others hold no name found, so their scripts are files named for their group id.

| Bundle | Group id | What it holds |
|---|---|---|
| `act_cosmo_m6_rasputin` | `0xa303830e` | the four phase rows (type 60), their objectives, triggers and volumes (37 rows) |
| `enc_rasputin_m6_hall` | `0x698062d6` | the hall: troopers, knights, thralls, the control room squads, the core door (75 rows) |
| `enc_rasputin_m6` | `0x60aa1f18` | the boss: the two wizards, the minion waves, the enforcers (451 rows) |
| `bundle_51f665ba` | `0x51f665ba` | the road's tank and dropship tank, ambient squads (85 rows; no name found) |
| `bundle_6071a5f0` | `0x6071a5f0` | the road's Fallen and Hive squads, the Hive sea squads (62 rows; no name found) |

The one region whose name was found, `rasputin`, is slice set 136 (the FNV-1 of the name equals the region hash of that set, which is the check that a match is not a hash coincidence); the hall and boss bundles are in it.

## Phases and objectives

Order is `capture` except the last phase, which is inferred (above). The objectives of a phase are listed in the order one run of the live capture shows them.

| # | Phase row | Region (slice set) | Objectives (row group) | Encounter | The phase |
|---|---|---|---|---|---|
| 1 | `phase_rasputin_vendor_main` | start slice (48) | goto | road bundles | ready, then the goto to the vendor; the road squads are placed |
| 2 | `phase_rasputin_intro` | slice 144 | goto the terminal | `enc_rasputin_m6_hall` | the hall troopers are placed, then the terminal goto |
| 3 | `phase_rasputin_boss` | `rasputin` (136) | kill | `enc_rasputin_m6` | the two boss wizards; the kill is done once both are dead |
| 4 | `phase_rasputin_final` | `rasputin` (136) | none (inferred) | none | a 3 s wait (ours), then `set_activity_complete()` and the lifetime's `end_game(30)` |

Regions: the first phase plays in the start slice (48), the intro in 144 (a public slice with no name found, written by its region hash `0xB909C7B2`), the boss and the last phase in `rasputin` (136). Slice 88 is passed through and has no phase of its own.

## Replay

Against the content export, with the lab assist (20 s) releasing the player-only waits: `phase_rasputin_vendor_main` begins at 0 s, `phase_rasputin_intro` 23, `phase_rasputin_boss` 46, `phase_rasputin_final` 69, `activity_complete` at about 72 s with 3 assists. Most of it is assist waits where a player would be the real wait.
The test also checks that every declared member (27 of them) is a row of its bundle with the row type of its native type, and that the objectives are announced in the order one run of the live capture shows.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective*.esu`, `*_goto*.esu`). Open value, placeholder of ours.
- 30 s: how long a boss's `is_alive()` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
- 3 s: the wait before the activity completes (`phase_rasputin_final`). Ours.
- Which of the hall and road squads must die, and where each is placed, are ours (one run of the live capture serves them and says no more).

## Not observable (open)

Dialogue, music and cinematics, trigger conditions, what causes a transition, counters, failure and retry, checkpoints and rewards are in neither the rows nor the capture.
Open: the fourth phase's objective (`sp_objective_goto_terminal`, trigger `pt_end`), which one run of the live capture never shows; the minion waves and enforcers of the boss; when the invulnerability hop-on turns off.
Everything the scripts do about them is ours and labelled so above.

## Not written

- The mission's dialogue and music sequences (the audio bundle) and the objectives' own incoming and completion lines beyond waiting on them.
- The final phase's objective and trigger (`phase_rasputin_final.sp_objective_goto_terminal`, `pt_end`), the boss phase's volume and nav point (`tv_core`, `np_core`) and its location row's use beyond a declaration.
- The rest of the hall bundle (knights, thralls, control room squads, the core door and its monitor, the hall triggers), the boss bundle's minions, enforcers, spawn objects, invulnerability hop-on and filter and vestige prefab, and the road bundles' ambient content.
- The other slice bundles (patrols, chests, thorium, events, ambient squads of the world).
- Checkpoints and rewards: not in the rows.

## Running it

```sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch2.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
```

The compile tests need only BullShcript; the replays skip, saying so, without `D1_BUNDLES_DIR`.

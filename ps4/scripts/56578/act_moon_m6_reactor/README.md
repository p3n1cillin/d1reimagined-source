<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# act_moon_m6_reactor: the project's own Shrine of Oryx script (build 56578)

BullShcript source for the story mission Shrine of Oryx (world `act_moon_m6_reactor`; activity 182 and the activities that name the same world). It is **ours**: written for this
project from the rows of the content export, with its start slice, objective order and slice sequence taken from the live capture (Xbox 360, build 51539) of this same world. It is not
Bungie's script and nothing here is copied from the restored scripts (the restored sets hold only a start-only stub for this world; they were not read for this folder). The activity
host starts it with its own start-only stub otherwise. It is the mission's own folder: load it with `D1_SCRIPTS_DIR_FOR=act_moon_m6_reactor=<this folder>`. It is written the way the strikes were (#506, `tools/script-host/tools/strike-gen`); the generator is `tools/script-host/tools/story-gen`.

Offline results only: the replay below is a unit test (`tools/script-host/test/story_oryx_archive.test.mjs`) on the content export, with no emulator, no
client and no player. Nothing here says the mission works in game.

## Layout

| Path | What it is |
|---|---|
| `es/act_moon_m6_reactor/act_moon_m6_reactor.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/act_moon_m6_reactor/act_moon_m6_reactor/act_moon_m6_reactor_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/act_moon_m6_reactor/act_moon_m6_reactor/enc_*.es` | one file per encounter bundle, named for its bundle (squads, triggers, the encounter's flow) |
| `es/act_moon_m6_reactor/*.esu` | small classes for rows that come in groups (the phase objective and its variants, the interaction, the reactor prefab) |

## The binder is written from the rows

The world's own group (`0x4786c0e0`, 21 rows: the lifetime, its timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`; its name was not found among the names tried) is
not in this folder. The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle 0x4786c0e0`. No restored file is needed to load this folder.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **capture** = the live capture (Xbox 360, build 51539) of this same world, one run
: its values are test targets, not constants, and no timing is taken from it; **ours** = an arrangement we chose; **inferred** = a reading of ours with the way to confirm it;
**open value** = a number that no row or source gives, a placeholder of ours.

**The start slice is `capture`: slice set 16 (`hellmouth`).** The activity table's `private_start` for this world is 24; one run of the live capture never shows it and starts in slice 16 (the table's public start agrees); the fixture is not edited and the script starts in `hellmouth`.

**The slice sequence is `capture`:** one run of the live capture shows 16, 96, 40, 104, 72 (`hellmouth`, `uppercitadel`, `lowercitadel`, `wisdom`, `reactor`). The objective order in that run is `capture`: the first goto is active in 16 and is done after the party enters 96; the wisdom goto is active in 40 and then 104; the reactor goto is served on 72. The trigger rows served on each entry agree with the phases they belong to. The group `fea07b4b` (`sq_slope_dreg_*`) is served only during the stretch from Wisdom to the reactor; the script places the slope's dregs after the exit objective for that reason (inferred). In the boss fight the knight ultra's intro (`per_knight_ultra_intro`) turns on at the start of the boss and `ho_invincible_boss` shortly after (`capture`): neither is written (no verb for them is known here).

**The first phase is inferred.** `phase_hellmouth` carries no objective row; its dialogue rows (`seq_dialog_hellmouth_intro`, `seq_dialog_hellmouth_uppercitadel_transition`) and the transition volume `tv_hellmouth_uppercitadel_transition` suggest the intro, so it is placed first. The five other phases are in the capture's order. The bundle lists the phases in no order.

**No community source was consulted.** Every flow below is read from row names and is labelled ours or inferred.

## Bundle names

Every group id of the export is the FNV-1 of a file name. Candidate names were hashed against the export's bundle hashes (the phase bundle, the audio bundle, three encounters and the ambient, loot and materials bundles of the slice sets matched; 15 of the world's 28 bundles have a name in all, the rest are empty, public or object bundles that hold no phase row or squad of this mission):

| Bundle | Group id | What it holds |
|---|---|---|
| `act_moon_m6_reactor` | `0x32f2a74a` | the six phase rows (type 60), their objectives, triggers and volumes (72 rows) |
| `enc_uppercitadel_m6` | `0x502ef694` | the Upper Citadel (slice set 96): entry, hall, ledge and temple squads, two dropships (133 rows) |
| `enc_wisdom_m6` | `0xfea07b4b` | the Hall of Wisdom (slice set 104): hub, ledge, bridge, neck, slope and reactor-approach squads (80 rows) |
| `enc_reactor_m6` | `0x879f48fa` | the reactor (slice set 72): entry, foyer, storage, minions, chamber, the knight ultra, the button and the reactor prefab (154 rows) |
| `seq_act_moon_m6_reactor` | `0x917e8c7e` | music and dialogue sequences (25 rows, not scripted) |

The phase bundle is the world's own name; the audio bundle is `seq_<world suffix>`; the encounters are `enc_<region>_<mission suffix>`. Each encounter bundle sits in the slice set of the region its name carries
(uppercitadel 96, wisdom 104, reactor 72; hellmouth is 16 and lowercitadel 40), which is the check that a match is not a hash coincidence.

## Phases and objectives

Order is `capture` except the first phase, which is inferred (above). The objectives of a phase are listed in the order the capture shows them; which squads belong to which objective is ours.

| # | Phase row | Region (slice set) | Objectives (row group) | Encounter | The phase |
|---|---|---|---|---|---|
| 1 | `phase_hellmouth` | `hellmouth` (16) | none | none | the start: ready, then the lifetime goes live; ends at once (open) |
| 2 | `phase_uppercitadel` | `uppercitadel` (96) | goto, kill | `enc_uppercitadel_m6` | goto (volume), then the entry, hall, ledge, dropship and temple squads |
| 3 | `phase_wisdom` | `wisdom` (104) | goto, exit | `enc_wisdom_m6` | goto (bound to the phase's location row), then the way's squads, the exit volume, then the slope's and the reactor's squads |
| 4 | `phase_reactor` | `reactor` (72) | goto, kill, button | `enc_reactor_m6` | goto (volume), the entry, foyer and storage squads, the button (an interaction) |
| 5 | `phase_reactor_darkness` | `reactor` (72) | boss | `enc_reactor_m6` | the chamber's troopers, the minions and the knight ultra |
| 6 | `phase_reactor_final` | `reactor` (72) | destroy | `enc_reactor_m6` | the reactor prefab placed, a 10 s wait (open value), then `set_activity_complete()` and the lifetime's `end_game(30)` |

Regions: a phase's `@phase` region is the slice its name carries, `hellmouth` for the first phase (the start, slice 16) and `reactor` for the three reactor phases. A goto objective plays one slice before its destination in the capture (the first goto is active in 16, the wisdom goto in 40); the script does not model that, the phase's region is where the phase's main part plays.

## Replay

Against the content export, with the lab assist (20 s) releasing the player-only waits: `phase_hellmouth` begins at 0 s, `phase_uppercitadel` 1, `phase_wisdom` 275, `phase_reactor` 481, `phase_reactor_darkness` 649, `phase_reactor_final` 753, `activity_complete` at about 768 s with 36 assists. Most of it is assist waits where a player would be the real wait.
The test also checks that every declared member (145 of them) is a row of its bundle with the row type of its native type, and that the objectives are announced in the capture's order.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective*.esu`, `*_goto*.esu`). Open value, placeholder of ours.
- 30 s: how long a boss's `is_alive()` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
- 10 s: how long the destroy objective waits before it is done (`phase_reactor_final`): nothing in the rows or the capture says what destroys the reactor's core. Open value, placeholder of ours.
- The order of the squads inside an encounter and the volume each comes at are ours (the rows list neither); the minions come with the boss.

## Not observable (open)

Dialogue and music sequences, any in-mission cinematic, what `phase_hellmouth` does do, completion conditions (counts, kills, interactions), squad spawn triggers and positions, checkpoints and rewards are not in the rows or the capture.
Everything the scripts do about them is ours and labelled so above.

## Not written

- The mission's dialogue and music sequences (the audio bundle's `seq_dialog_*` and `seq_music_*` rows) and the phase objectives' own incoming and completion lines beyond waiting on them.
- The knight ultra's intro performance (`per_knight_ultra_intro`) and the invincible hop-ons and filters (`ho_invincible_boss`, `sp_specops_reactor.ho_invincible`, `ofi_invincible`); the reactor core's destruction object and what destroys the core; the capacitors and the doors (objects); the boss and clear object filters.
- The squad groups (the rows list no children), the three minion attack objectives, the firing areas, the kill volumes, the action points and nav points of the phases, the phase-side object of the button (row type 61) and the fallen trigger of Wisdom (`pt_wisdom_fallen`, a row outside any phase).
- The ambient, loot and materials bundles of the slice sets and the public-event bundles.
- Checkpoints and rewards: not in the rows.

## Running it

```sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_oryx_archive.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its sibling, byte for byte
```

The compile tests need only BullShcript; the replays skip, saying so, without `D1_BUNDLES_DIR`. The sibling mission is `act_venus_m05_vault` (The Archive).

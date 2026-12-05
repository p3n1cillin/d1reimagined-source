<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# act_moon_m4_uppercitadel: the project's own The Sword of Crota script (build 56578)

BullShcript source for the story mission The Sword of Crota (world `act_moon_m4_uppercitadel`; activity 178 and the activities that name the same world). It is **ours**: written for this
project from the rows of the content export, with its start slice, objective order and slice sequence taken from the live capture (Xbox 360, build 51539) of this same world. It is not
Bungie's script and nothing here is copied from the restored scripts (the repo holds no script for this world; the restored sets were not read for this folder). The activity
host starts it with its own start-only stub otherwise. It is the mission's own folder: load it with `D1_SCRIPTS_DIR_FOR=act_moon_m4_uppercitadel=<this folder>`. It is written the way the strikes were (#506, `tools/script-host/tools/strike-gen`); the generator is `tools/script-host/tools/story-gen`.

Offline results only: the replay below is a unit test (`tools/script-host/test/story_batch1.test.mjs`) on the content export, with no emulator, no
client and no player. Nothing here says the mission works in game.

## Layout

| Path | What it is |
|---|---|
| `es/act_moon_m4_uppercitadel/act_moon_m4_uppercitadel.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/act_moon_m4_uppercitadel/act_moon_m4_uppercitadel/act_moon_m4_uppercitadel_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/act_moon_m4_uppercitadel/act_moon_m4_uppercitadel/enc_*.es` | one file per encounter bundle, named for its bundle (squads, triggers, the encounter's flow) |
| `es/act_moon_m4_uppercitadel/*.esu` | small classes for rows that come in groups (the phase objective and its variants, the interaction, the sword prefab) |

## The binder is written from the rows

The world's own group (`0x4786c0e0`, 21 rows: the lifetime, its timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`; its name was not found among the names tried) is
not in this folder. The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle 0x4786c0e0`. No restored file is needed to load this folder.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **capture** = the live capture (Xbox 360, build 51539) of this same world, one run
: its values are test targets, not constants, and no timing is taken from it; **ours** = an arrangement we chose; **inferred** = a reading of ours with the way to confirm it;
**open value** = a number that no row or source gives, a placeholder of ours.

**The start slice is `capture`: slice set 8 (`accelerator`).** The activity table's `private_start` for this world is 24; one run of the live capture shows the party start in slice 8 and never shows 24. The fixture is not edited; the script starts in `accelerator` (the region hash of slice set 8 is the FNV-1 of that name).

**The slice sequence is `capture`:** one run of the live capture shows 8, 16, 96 (`accelerator`, `hellmouth`, `uppercitadel`). The objectives in that run are, in order: the Hellmouth goto (active in 8), the henge goto and the henge kill (16), the Upper Citadel goto (16, completed on entering 96), then trigger, clear and relic (96; the relic prefab's rows `pf_sword_relic.o_sword` and `.of_relic` change with the relic objective) and the darkness kill (96). Which phase an objective belongs to is read from the row-name prefixes. The encounter group `502ef696` (`sq_overlook_*`, `sq_chainroom_*`) changes on entering 96; the audio group `861cc3e2` holds the intro and climax sequences (not written).

**The last phase is inferred.** `phase_m4_uppercitadel_close` carries no objective row and the capture never shows it (no type-60 row is ever seen); it is placed last from its name. The first phase's order is the capture's.

**What the capture does not show is open:** what the henge kill is made of (the only encounter group the capture serves is the Upper Citadel's, so the kill is a 10 s wait of ours), what completes the relic objective (also a 10 s wait of ours), the squad assignment (the overlook's squads for the clear objective, the chain room's for the darkness kill, ours), trigger conditions, counters, failure and retry, checkpoints and rewards.

**No restored script was read for this folder.** Every flow below is read from row names and is labelled ours or inferred.

## Bundle names

Every group id of the export is the FNV-1 of a file name. Candidate names were hashed against the export's bundle hashes (the phase bundle, the audio bundle and the one encounter matched; 3 of the world's 27 bundles have a name in all (the other encounter-sized bundles of the Moon's public slices were not matched by the names tried)):

| Bundle | Group id | What it holds |
|---|---|---|
| `act_moon_m4_uppercitadel` | `0xbd2ad5ae` | the six phase rows (type 60), their objectives, triggers and volumes (60 rows) |
| `enc_uppercitadel_m4` | `0x502ef696` | the Upper Citadel (slice set 96): the overlook and chain room squads, the sword prefab, gate locks, relic container (223 rows) |
| `seq_act_moon_m4_uppercitadel` | `0x861cc3e2` | dialogue and music sequences with their volumes (26 rows, not scripted) |

The phase bundle is the world's own name; the audio bundle is `seq_` plus the world's name (with or without its `act_` prefix); the encounters are `enc_<region>_<mission suffix>`. Each encounter bundle sits in the slice set of the region its name carries
(accelerator 8, hellmouth 16, uppercitadel 96), which is the check that a match is not a hash coincidence.

## Phases and objectives

Order is `capture` except the last phase, which is inferred (above). The objectives of a phase are listed in the order the capture shows them; which squads belong to which objective is ours.

| # | Phase row | Region (slice set) | Objectives (row group) | Encounter | The phase |
|---|---|---|---|---|---|
| 1 | `phase_m4_hellmouth_goto` | `accelerator` (8) | goto the Hellmouth | none | ready, then the goto bound to the phase's location row (`hellmouth`) |
| 2 | `phase_m4_hellmouth` | `hellmouth` (16) | henge goto, henge kill | none | the henge goto (volume), then a 10 s wait (open value) |
| 3 | `phase_m4_uppercitadel_goto` | `uppercitadel` (96) | goto the Upper Citadel | none | the goto bound to the phase's location row (`uppercitadel`) |
| 4 | `phase_m4_uppercitadel` | `uppercitadel` (96) | trigger, clear, relic | `enc_uppercitadel_m4` | the trigger (volume), the overlook's squads, the sword placed and a 10 s wait (open value) |
| 5 | `phase_m4_uppercitadel_darkness` | `uppercitadel` (96) | kill | `enc_uppercitadel_m4` | the chain room's squads and four waves |
| 6 | `phase_m4_uppercitadel_close` | `uppercitadel` (96) | none | none | `set_activity_complete()`; the lifetime's `end_game(30)` |

Regions: a phase's `@phase` region is the slice its name carries, `accelerator` for the first phase (the start, slice 8). A goto objective is active in the slice before its destination in the capture (the Upper Citadel goto in 16); the script does not model that.

## Replay

Offline replay against the content export (synthetic, the lab assist's 20 s release; script seconds): `phase_m4_hellmouth_goto` begins at 0 s, `phase_m4_hellmouth` 23, `phase_m4_uppercitadel_goto` 58, `phase_m4_uppercitadel` 80, `phase_m4_uppercitadel_darkness` 140, `phase_m4_uppercitadel_close` 289, `activity_complete` at about 292 s with 12 assists. Most of it is assist waits where a player would be the real wait.
The test also checks that every declared member (74 of them) is a row of its bundle with the row type of its native type, and that the objectives are announced in the capture's order.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective*.esu`, `*_goto*.esu`). Open value, placeholder of ours.
- 30 s: how long a boss's `is_alive()` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
- 10 s, twice: how long the henge kill and the relic objective wait before they are done (`phase_m4_hellmouth`, `phase_m4_uppercitadel`): nothing in the rows or the capture says what completes them. Open values, placeholders of ours.
- The order of the squads inside the encounter and the volume each comes at are ours (the rows list neither).

## Not observable (open)

Dialogue and music sequences, any in-mission cinematic, what `phase_m4_uppercitadel_close` does do, completion conditions (counts, kills, interactions), squad spawn triggers and positions, checkpoints and rewards are not in the rows or the capture.
Everything the scripts do about them is ours and labelled so above.

## Not written

- The mission's dialogue and music sequences (the audio bundle's `seq_d_*` and `seq_m_*` rows) and the phase objectives' own incoming and completion lines beyond waiting on them.
- The doors and gate locks (objects), the relic container (`om_relic_container`, `tv_up_relic_container`), the sword prefab's shatter hop-on (`pf_sword_relic.ho_shatter_artifact`) and what picking the sword up does, the chain room wizard's spawn performance, the object filter `of_relic` of the encounter.
- The squad groups (the rows list no children), the kill volumes and the `sp_shared_uppercitadel_simple` prefab, the nav points and action points of the phases, the phase-side squad of the darkness kill (row type 61), the overlook exit volume (`pt_overlook_exit`), the henge volume (`tv_hive_henge_near_m4`) and the chain room volume of the phase (`tv_up_chainroom_whole`).
- The Moon's public bundles of slices 8 and 16, which hold public events (the henge's among them, by row names); nothing ties them to a phase here.
- Checkpoints and rewards: not in the rows.

## Running it

```sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch1.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its five siblings, byte for byte
```

The compile tests need only BullShcript; the replays skip, saying so, without `D1_BUNDLES_DIR`. The sibling missions are `act_moon_m6_reactor` (Shrine of Oryx), `act_venus_m05_vault` (The Archive) and the other three of this batch.

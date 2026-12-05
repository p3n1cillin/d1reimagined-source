<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# act_venus_m07_northern_tides: the project's own Eye of a Gate Lord script (build 56578)

BullShcript source for the story mission Eye of a Gate Lord (world `act_venus_m07_northern_tides`; activity 193 and the activities that name the same world). It is **ours**: written for this
project from the rows of the content export, with its start slice, phase and objective order and slice sequence taken from one run of the live capture (Xbox 360, build 51539) of this
same world. It is not Bungie's script: the repo holds no script for this world; the restored sets were not read for this folder. The activity host starts it with its own start-only
stub otherwise. It is the mission's own folder: load it with `D1_SCRIPTS_DIR_FOR=act_venus_m07_northern_tides=<this folder>`. It is written the way the strikes were (#506,
`tools/script-host/tools/strike-gen`) and the way the other story missions were (#515, #519); the generator is `tools/script-host/tools/story-gen` (`venus_m07.mjs`).

Offline results only: the replay below is a unit test (`tools/script-host/test/story_batch4.test.mjs`) on the content export, with no emulator, no
client and no player. Nothing here says the mission works in game.

## Layout

| Path | What it is |
|---|---|
| `es/act_venus_m07_northern_tides/act_venus_m07_northern_tides.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/act_venus_m07_northern_tides/act_venus_m07_northern_tides/act_venus_m07_northern_tides_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/act_venus_m07_northern_tides/act_venus_m07_northern_tides/enc_*.es` | one file per encounter bundle, named for its bundle |
| `es/act_venus_m07_northern_tides/*.esu` | small classes for rows that come in groups (the phase objective and its variants, the mega warpgate, the boss pillar's altar) |

## The binder is written from the rows

The world's own group (`0x4786c0e0`, 21 rows: the lifetime, its timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`; its name was not found among the names tried) is
not in this folder. The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle 0x4786c0e0`. No restored file is needed to load this folder.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **capture** = one run of the live capture (Xbox 360, build 51539) of this same world:
its values are test targets, not constants, and no timing is taken from it (phase membership comes from row-name prefixes; type-60 phase rows, trigger firing and cinematic state are never on its wire);
**ours** = an arrangement we chose; **inferred** = a reading of ours with the way to confirm it; **open value** = a number that no row or source gives, a placeholder of ours (each is marked
`# open value: ours` in the script).

**The start slice is `capture`: slice set 24**, which matches the fixture. It is a slice whose region name was not found, so the script writes its region hash `0x8E80D8BE`.

**The slice sequence is `capture`:** one run of the live capture shows 24, 72, 32, 224, 168, 104 (`complex` is 32, `southern_tides` 168, `northern_tides` 104; 24, 72 and 224 have no name found). The objective order in that run is `capture`: the Vex node scan in 24, 72 and 32; the goto to the Northern Tides in 32, 224 and 168; the ascent of the steps in 168 and 104; the summon of the Gatekeeper and its kill in 104; then the activity completes (the mega warpgate object changes just before).

**The last phase is inferred.** `phase_northern_tides_outro` has no objective and no other row; it is placed after the boss. The type-60 order of the others is `capture`.

**The squads are the ones one run of the live capture shows activate; which objective each belongs to is ours.** The vex-gate pocket's squads in the order that run shows, served on the entry to 168 during the goto; and the boss bundle's in slice 104 in order (the first transition squad as the ascent starts, the hills, the boss with its invincible hop-on near the kill, the adds, the hobgoblins). Which trigger starts which group is read from the names (ours). The harpies and snipers of the boss and hill groups, the fourth boss goblin squad, the back transition squad and the bottom hill squad did not change in that run and are not placed.

**No community source was consulted.** Every flow below is read from row names and is labelled ours or inferred.

## Bundle names

Every group id of the export is the FNV-1 of a file name. The phase bundle is the world's own name; both encounters matched a name (`enc_south_tides_m07` and `enc_north_tides_m07`); the other bundles of the world hold no name found. `3854b365` holds the mission's sequences (37 rows) and is not written.

| Bundle | Group id | What it holds |
|---|---|---|
| `act_venus_m07_northern_tides` | `0xd6817c89` | the five phase rows (type 60), their objectives, triggers and volumes (50 rows) |
| `enc_south_tides_m07` | `0x0b2207ec` | the vex-gate pocket: the pocket and gate squads, the warp gates (135 rows) |
| `enc_north_tides_m07` | `0xe2e79d8e` | the boss group: the transition, the hills, the boss, the adds, the hobgoblins, the mega warpgate (152 rows) |

The regions `complex` 32, `southern_tides` 168 and `northern_tides` 104 each equal the region hash of that slice set, and `0x8E80D8BE` is that of slice set 24, which is the check that a match is not a hash coincidence.

## Phases and objectives

Order is `capture` except the last phase, which is inferred (above). The objectives of a phase are listed in the order one run of the live capture shows them.

| # | Phase row | Region (slice set) | Objectives (row group) | Encounter | The phase |
|---|---|---|---|---|---|
| 1 | `phase_complex_scan_node` | `0x8E80D8BE` (24, the start) | Vex node scan | none | ready, then a wait (open value, ours) |
| 2 | `phase_southern_tides_goto` | `complex` (32) | goto the Northern Tides | `enc_south_tides_m07` | the pocket squads behind their triggers, then the goto |
| 3 | `phase_northern_tides_ascend_steps` | `southern_tides` (168) | ascend the steps | `enc_north_tides_m07` | the transition squad and the hills; the phase's trigger (`pt_top_stairs`) |
| 4 | `phase_northern_tides_boss` | `northern_tides` (104) | summon, kill the Gatekeeper | `enc_north_tides_m07` | the altar and a wait (open value, ours); the boss, adds and hobgoblins, done once the boss is dead (ours); the warpgate |
| 5 | `phase_northern_tides_outro` | `northern_tides` (104) | none (inferred) | none | a 3 s wait (open value, ours), then `set_activity_complete()` and the lifetime's `end_game(30)` |

Regions: a phase's region is the slice its first objective is served in in that run.

## Offline replay against the content export (synthetic, the lab assist's 20 s release; script seconds)

`phase_complex_scan_node` begins at 0 s, `phase_southern_tides_goto` 13, `phase_northern_tides_ascend_steps` 36, `phase_northern_tides_boss` 58, `phase_northern_tides_outro` 95, `activity_complete` at about 98 s with 9 assists. Most of it is assist waits where a player would be the real wait. This is a unit test on the content export, not a play.
The test also checks that every declared member (73 of them) is a row of its bundle with the row type of its native type, that the phases begin once each in the order above, that the start region holds the start slice, and that the objectives are announced in the order one run of the live capture shows.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective*.esu`, `*_goto*.esu`). Open value, placeholder of ours.
- 30 s: how long a boss's `is_alive()` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
- 10 s (twice): the Vex node scan and the summon of the Gatekeeper: nothing in the rows or the capture says what completes them. Open value, placeholder of ours.
- 3 s: the wait before the activity completes. Open value, ours.
- Which squads each objective counts, which trigger starts which group, and what kills the Gatekeeper are ours.

## Not observable (open)

Sequences, music and cinematic playback, trigger conditions, what causes a transition, counters, the objectives one run of the live capture never shows, failure and retry, checkpoints and rewards are in neither the rows nor the capture.
Open: what a scan needs; what summons the Gatekeeper; the invincible hop-on; the squads that run does not show change.
Everything the scripts do about them is ours and labelled so above.

## Not written

- The mission's dialogue and music sequences (the sequence bundle `3854b365`), the roar sequence and the objectives' own incoming and completion lines beyond waiting on them.
- The Vex node's encounter binding, the boss pillar's AI objective, volume, firing area and monitor, the bubble and pillar monitors, the respawn trigger group and its volume, the nav points and action points.
- The invincible hop-on (`ho_invincible`) and the boss and clear filters, the warpgate's squad and its member, the minotaur roar object, the kill volumes, the candy objects.
- The squads that run does not show change: the pocket and gate snipers and reinforcements, the north tides snipers and hydra and the warp gate prefabs; the boss and hill harpies and snipers, the fourth boss goblin squad, the back transition squad and the bottom hill squad.
- The squad groups (the rows list no children).
- Checkpoints and rewards: not in the rows.

## Running it

```sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch4.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
```

The compile tests need only BullShcript; the replays skip, saying so, without `D1_BUNDLES_DIR`.

<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# act_moon_m3_lowercitadel: the project's own The World's Grave script (build 56578)

BullShcript source for the story mission The World's Grave (world `act_moon_m3_lowercitadel`; activity 176 and the activities that name the same world). It is **ours**: written for this
project from the rows of the content export, with its start slice, phase and objective order and slice sequence taken from one run of the live capture (Xbox 360, build 51539) of this
same world. It is not Bungie's script: the repo holds no script for this world; the restored sets were not read for this folder. The activity host starts it with its own start-only
stub otherwise. It is the mission's own folder: load it with `D1_SCRIPTS_DIR_FOR=act_moon_m3_lowercitadel=<this folder>`. It is written the way the strikes were (#506,
`tools/script-host/tools/strike-gen`) and the way the other story missions were (#515, #519); the generator is `tools/script-host/tools/story-gen` (`moon_m3.mjs`).

Offline results only: the replay below is a unit test (`tools/script-host/test/story_batch4.test.mjs`) on the content export, with no emulator, no
client and no player. Nothing here says the mission works in game.

## Layout

| Path | What it is |
|---|---|
| `es/act_moon_m3_lowercitadel/act_moon_m3_lowercitadel.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/act_moon_m3_lowercitadel/act_moon_m3_lowercitadel/act_moon_m3_lowercitadel_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/act_moon_m3_lowercitadel/act_moon_m3_lowercitadel/enc_*.es` | one file per encounter bundle, named for its bundle |
| `es/act_moon_m3_lowercitadel/*.esu` | small classes for rows that come in groups (the phase objective and its variants, the Strength interaction) |

## The binder is written from the rows

The world's own group (`0x4786c0e0`, 21 rows: the lifetime, its timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`; its name was not found among the names tried) is
not in this folder. The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle 0x4786c0e0`. No restored file is needed to load this folder.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **capture** = one run of the live capture (Xbox 360, build 51539) of this same world:
its values are test targets, not constants, and no timing is taken from it (phase membership comes from row-name prefixes; type-60 phase rows, trigger firing and cinematic state are never on its wire);
**ours** = an arrangement we chose; **inferred** = a reading of ours with the way to confirm it; **open value** = a number that no row or source gives, a placeholder of ours (each is marked
`# open value: ours` in the script).

**The start slice is `capture`: slice set 8** (`accelerator`), which matches the fixture. The activity table's private start (24) is never seen in that run.

**The slice sequence is `capture`:** one run of the live capture shows 8, 104, 40, 88 (`accelerator`, `wisdom`, `lowercitadel`, `strength`). The objective order in that run is `capture`: the Wisdom goto is served in 8 and 104 and again in 40; the ultra trigger and the loot in 40; the Strength goto in 40 and again in 88; the kill, the interaction and the defence in 88; then the activity completes. Phase membership comes from the row-name prefixes. The type-60 phase order phase_wisdom, phase_lowercitadel, phase_strength, phase_strength_b is `capture`.

**The last phase is inferred.** `phase_strength_complete` has no objective and no other row; it is placed after the defence.

**The squads are the ones one run of the live capture shows activate; which objective each belongs to is ours.** The bridge's thrall, then wizard, squads (slice 104); the Lower Citadel's eight steps in the order that run shows (the Wisdom drop's cutter with its pilot, the Strength transport, the Wisdom drop, the Strength drop, the arena with its minions, the Wisdom transport, the second arena minions, the second Strength wave; slice 40); and the Strength bundle's squads on the entry to 88 (the cave, guards, stairs, pushes and the first two exploders), with its four objects and `sq_m3_rear` during the interaction and the defence. Where and when each is placed, and what must die, is ours.

**No community source was consulted.** Every flow below is read from row names and is labelled ours or inferred.

## Bundle names

Every group id of the export is the FNV-1 of a file name. The phase bundle is the world's own name; the three encounters matched a name (`enc_strength_m3`, and `enc_wisdom_amb1` and `enc_lowercitadel_amb1`, the ambient bundles of the two regions); the other bundles of the world hold no name found. `e2388efa` holds the mission's sequences (31 rows) and is not written.

| Bundle | Group id | What it holds |
|---|---|---|
| `act_moon_m3_lowercitadel` | `0x952f313e` | the five phase rows (type 60), their objectives, triggers and volumes (64 rows) |
| `enc_wisdom_amb1` | `0x61b7ee6b` | the Wisdom landing, hub, reactor and bridge squads (82 rows) |
| `enc_lowercitadel_amb1` | `0x651ac41f` | the Lower Citadel: the arena, the drops, the transports and waves (103 rows) |
| `enc_strength_m3` | `0x7da1d578` | Strength: the cave, the guards, the pushes, the exploders, the gate objects (141 rows) |

The regions `accelerator` 8, `lowercitadel` 40, `strength` 88 and `wisdom` 104 each equal the region hash of that slice set, which is the check that a match is not a hash coincidence.

## Phases and objectives

Order is `capture` except the last phase, which is inferred (above). The objectives of a phase are listed in the order one run of the live capture shows them.

| # | Phase row | Region (slice set) | Objectives (row group) | Encounter | The phase |
|---|---|---|---|---|---|
| 1 | `phase_wisdom` | `accelerator` (8, the start) | goto the Lower Citadel | `enc_wisdom_amb1` | ready, the bridge squads, then the goto |
| 2 | `phase_lowercitadel` | `lowercitadel` (40) | ultra trigger, loot | `enc_lowercitadel_amb1` | the trigger, then the loot once the eight steps are dead (ours) |
| 3 | `phase_strength` | `lowercitadel` (40) | goto Strength, kill | `enc_strength_m3` | the goto, then the kill once the squads are dead (ours); two music triggers declared |
| 4 | `phase_strength_b` | `strength` (88) | interact, defend | `enc_strength_m3` | the placement object, used once; then the rear squad (ours) |
| 5 | `phase_strength_complete` | `strength` (88) | none (inferred) | none | a 3 s wait (open value, ours), then `set_activity_complete()` and the lifetime's `end_game(30)` |

Regions: a phase's region is the slice its first objective is served in in that run.

## Offline replay against the content export (synthetic, the lab assist's 20 s release; script seconds)

`phase_wisdom` begins at 0 s, `phase_lowercitadel` 23, `phase_strength` 69, `phase_strength_b` 116, `phase_strength_complete` 143, `activity_complete` at about 146 s with 7 assists. Most of it is assist waits where a player would be the real wait. This is a unit test on the content export, not a play.
The test also checks that every declared member (65 of them) is a row of its bundle with the row type of its native type, that the phases begin once each in the order above, that the start region holds the start slice, and that the objectives are announced in the order one run of the live capture shows.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective*.esu`, `*_goto*.esu`). Open value, placeholder of ours.
- 30 s: how long a boss's `is_alive()` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
- 3 s: the wait before the activity completes. Open value, ours.
- Which squads each objective counts, and where and when each is placed, are ours (one run of the live capture shows them activate and says no more).

## Not observable (open)

Sequences, music and cinematic playback, trigger conditions, what causes a transition, counters, the objectives one run of the live capture never shows, failure and retry, checkpoints and rewards are in neither the rows nor the capture.
Open: what completes the loot objective (its loot row and binding are not written); what the interaction's console does; the squads that run does not show change; the music and the wave announcements.
Everything the scripts do about them is ours and labelled so above.

## Not written

- The mission's dialogue and music sequences (the sequence bundle `e2388efa`, the music triggers' effect) and the objectives' own incoming and completion lines beyond waiting on them.
- The loot objective's loot row and its squad binding, the interaction's encounter binding, the climax trigger group and its volume, the wave announcement sequence and every nav point.
- The squads that run does not show change: the landing, hub and reactor squads, the rest of the bridge, the cutter, the wormway, the halls and first waves, the cave ledge, hall, annex, tower and bridge squads, the exploders 3 and 4, the shrieker and the remaining pushes.
- The gate and door objects beyond the four placed, the spawn and despawn triggers and monitors, the firing areas and the squad groups (the rows list no children).
- Checkpoints and rewards: not in the rows.

## Running it

```sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch4.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
```

The compile tests need only BullShcript; the replays skip, saying so, without `D1_BUNDLES_DIR`.

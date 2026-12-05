<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# mission_destroyer: the project's own Summoner's Circle script (build 56578)

BullShcript source for the story mission Summoner's Circle (world `mission_destroyer`; activity 240 and the activities that name the same world). It is **ours**: written for this
project from the rows of the content export, with its start slice, phase and objective order and slice sequence taken from one run of the live capture (Xbox 360, build 51539) of this
same world. It is not Bungie's script: the repo holds no script for this world; the restored sets were not read for this folder. The activity host starts it with its own start-only
stub otherwise. It is the mission's own folder: load it with `D1_SCRIPTS_DIR_FOR=mission_destroyer=<this folder>`. It is written the way the strikes were (#506,
`tools/script-host/tools/strike-gen`) and the way the other story missions were (#515, #519); the generator is `tools/script-host/tools/story-gen` (`destroyer.mjs`).

Offline results only: the replay below is a unit test (`tools/script-host/test/story_batch8.test.mjs`) on the content export, with no emulator, no
client and no player. Nothing here says the mission works in game.

## Layout

| Path | What it is |
|---|---|
| `es/mission_destroyer/mission_destroyer.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/mission_destroyer/mission_destroyer/mission_destroyer_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/mission_destroyer/mission_destroyer/bundle_*.es` | one file per encounter bundle, named for its group id (no name found for either) |
| `es/mission_destroyer/*.esu` | small classes for rows that come in groups (the phase objective and its variants, the objective class and its goto and area variants) |

## The binder is written from the rows

The world's own group (`0x4786c0e0`, 21 rows: the lifetime, its timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`; its name was not found among the names tried) is
not in this folder. The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle 0x4786c0e0`. No restored file is needed to load this folder.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **capture** = one run of the live capture (Xbox 360, build 51539) of this same world:
its values are test targets, not constants, and no timing is taken from it (phase membership comes from row-name prefixes; type-60 phase rows, trigger firing and cinematic state are never on its wire);
**ours** = an arrangement we chose; **inferred** = a reading of ours with the way to confirm it; **open value** = a number that no row or source gives, a placeholder of ours (each is marked
`# open value: ours` in the script).

**The start slice is `capture`: slice set 8** (`breech`), which matches the fixture.

**The slice sequence is `capture`:** 8, 152, 0 (`breech` is slice set 8, `block` 0; 152 is passed through and has no phase of its own). The objective order in that run is `capture`: go to the block (the bubble objective: 8, 152 and then 0); collect the loot (0; its count goes up, which is not observable); go to the carry, get the key, place the key; kill the Kraken; then the activity completes. The block-volume objective (`goto_volume_block`) never activates in that run and is not scripted (open).

**The phase order is `capture`;** the outro phase (`phase_destroyer_outro`) is **inferred** last and completes the activity by our choice.

**The squads are the ones one run of the live capture shows change; which phase and objective each belongs to is ours.** The block's squads in the order that run shows them after slice 0 is entered (the summoners, mezzanine squads and shadows, the sentries and hounds, the Kraken, the swarm squads one after another, the Kraken's adds), split by us into three groups; the bubbling tar object changes during the Kraken fight. The 20 object rows the export holds in `0x50e92c05` are served on the entry to 0. The squads are placed one step at a time, each once the one before is dead (ours).

**No community source was consulted.** Every flow below is read from row names and is labelled ours or inferred.

## Bundle names

Every group id of the export is the FNV-1 of a file name. The phase bundle is the world's own name; no name was found for the two encounter bundles of the visited slices, so each is a file named for its group id. The tower-door and catacomb-gate bundle (`0x92fe2532`), the dialogue bundle (`0xeb839ccf`) and the other slices' bundles are not written.

| Bundle | Group id | What it holds |
|---|---|---|
| `mission_destroyer` | `0x8f0f5cdf` | the phase rows (type 60), their objectives, triggers and volumes (52 rows) |
| `bundle_b3cdc348` | `0xb3cdc348` | the block: the summoners, shadows, sentries, hounds, the Kraken, the swarms and adds (371 rows) |
| `bundle_50e92c05` | `0x50e92c05` | the dynamic and explosive objects (20 rows) |

The regions `breech` 8 and `block` 0 each equal the region hash of that slice set.

## Phases and objectives

Order is `capture` except the outro phase, which is inferred (above). The objectives of a phase are listed in the order one run of the live capture shows them.

| # | Phase row | Region (slice set) | Objectives (row group) | Encounter | The phase |
|---|---|---|---|---|---|
| 1 | `goto_block_phase` | `breech` (8, the start) | go to the block (the bubble objective) | none | ready; the objective's trigger, bound to the phase's block location (ours) |
| 2 | `recon_core_phase` | `block` (0) | collect the loot | `bundle_b3cdc348`, `bundle_50e92c05` | the objects; the five recon steps one at a time (ours); a 10 s wait (open value, ours) |
| 3 | `contain_block_phase` | `block` (0) | go to the carry, get the key, place the key | `bundle_b3cdc348` | the hound and sentry steps; the carry volume; two 10 s waits (open values, ours) |
| 4 | `kraken_block_phase` | `block` (0) | kill the Kraken | `bundle_b3cdc348` | the bubbling tar; the Kraken, the swarms one at a time and the adds; done once the Kraken is dead (ours) |
| 5 | `phase_destroyer_outro` | `block` (0) | none (inferred) | none | a 3 s wait (open value, ours), then `set_activity_complete()` and the lifetime's `end_game(30)` |

Regions: a phase's region is the slice its first objective is served in in that run.

## Offline replay against the content export (synthetic, the the offline replay's assist release (20 s, ours, a test value); script seconds)

`recon_core_phase` begins at 23 s, `contain_block_phase` 140, `kraken_block_phase` 187, `phase_destroyer_outro` 654, `activity_complete` at about 657 s with 34 assists (the first phase begins at 0 s). Most of it is assist waits where a player would be the real wait. This is a unit test on the content export, not a play.
The test also checks that every declared member (89 of them) is a row of its bundle with the row type of its native type, that the phases begin once each in the order above, that the start region holds the start slice, that every squad and object the encounter scripts declare is placed (its rows change in the replay), and that the objectives are announced in the order one run of the live capture shows.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective*.esu`, `*_goto*.esu`). Open value, placeholder of ours.
- 30 s: how long a boss's `is_alive()` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
- 10 s (three times): what completes the loot count, the key pick-up and the key placing. Nothing in the rows or the live capture says. Open value, placeholder of ours.
- 3 s: the wait before the activity completes. Open value, ours.
- That the squad steps are sequential, which objective each squad belongs to and that the Kraken's squad is what the kill objective counts are ours.
- The objects are placed with one line per element: in the offline host a loop over an array of its 20 object rows also took in same-named rows of other bundles.

## Not observable (open)

Sequences, music and cinematic playback, trigger conditions, what causes a transition, counters, the objectives one run of the live capture never shows, failure and retry, checkpoints and rewards are in neither the rows nor the capture.
Open: the block-volume objective; what completes the loot, key and key-placing objectives; what the bubbling tar does; the conditions of every trigger; the carry prefab; the cinematics.
Everything the scripts do about them is ours and labelled so above.

## Not written

- The dialogue and music sequences, the objectives' own incoming and completion lines beyond waiting on them.
- The loot and squad rows of the recon phase, the block trigger, the nav points and the phase's point rows.
- The block's first two hounds, seventh and eighth hounds, fourth sentry, carry prefab and filter, stun and immune hop-ons and filters, monitors, triggers, sentry alert tasks, objectives and ultra ogre performance.
- The tower-door and catacomb-gate devices (`0x92fe2532`).
- The squad groups (the rows list no children).
- Checkpoints and rewards: not in the rows.

## Running it

```sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch8.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
```

The compile tests need only BullShcript; the replays skip, saying so, without `D1_BUNDLES_DIR`.

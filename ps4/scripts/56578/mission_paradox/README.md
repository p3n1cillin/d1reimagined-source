<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# mission_paradox: the project's own Paradox script (build 56578)

BullShcript source for the story mission Paradox (world `mission_paradox`; activity 259 and the activities that name the same world). It is **ours**: written for this
project from the rows of the content export, with its start slice, phase and objective order and slice sequence taken from one run of the live capture (Xbox 360, build 51539) of this
same world. It is not Bungie's script: the repo holds no script for this world; the restored sets were not read for this folder. The activity host starts it with its own start-only
stub otherwise. It is the mission's own folder: load it with `D1_SCRIPTS_DIR_FOR=mission_paradox=<this folder>`. It is written the way the strikes were (#506,
`tools/script-host/tools/strike-gen`) and the way the other story missions were (#515, #519); the generator is `tools/script-host/tools/story-gen` (`paradox.mjs`).

Offline results only: the replay below is a unit test (`tools/script-host/test/story_batch6.test.mjs`) on the content export, with no emulator, no
client and no player. Nothing here says the mission works in game.

## Layout

| Path | What it is |
|---|---|
| `es/mission_paradox/mission_paradox.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/mission_paradox/mission_paradox/mission_paradox_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/mission_paradox/mission_paradox/bundle_*.es` | one file per encounter bundle, named for its group id (no name found for either) |
| `es/mission_paradox/*.esu` | small classes for rows that come in groups (the phase objective and its variants, the objective class for rows with no phase prefix) |

## The binder is written from the rows

The world's own group (`0x4786c0e0`, 21 rows: the lifetime, its timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`; its name was not found among the names tried) is
not in this folder. The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle 0x4786c0e0`. No restored file is needed to load this folder.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **capture** = one run of the live capture (Xbox 360, build 51539) of this same world:
its values are test targets, not constants, and no timing is taken from it (phase membership comes from row-name prefixes; type-60 phase rows, trigger firing and cinematic state are never on its wire);
**ours** = an arrangement we chose; **inferred** = a reading of ours with the way to confirm it; **open value** = a number that no row or source gives, a placeholder of ours (each is marked
`# open value: ours` in the script).

**The start slice is `capture`: slice set 224**, which matches the fixture. It is a slice whose region name was not found, so the script writes its region hash `0x4623E38F`. The world is shared by activity 259 and its secret variant, activity 260; this script is the 259 path.

**The slice sequence is `capture`:** one run of the live capture shows 224, 16, 128, 136 (`baby_ruins` is 16, `raid_bridge` 128, `raid_pit` 136). The objective order in that run is `capture`: open the vault, then explore the vault (224, the second until 128); destroy the Taken (128); kill the boss and scan the remains (136); then the activity completes. The phase triggers show the phase order: the baby ruins trigger on entering 16, the destination trigger, the bridge's gate trigger, the pit trigger on entering 136. The secret objective and the secret chest objective are reached only in the secret variant (slice 144) and are not scripted (open, with that evidence).

**Phases without an observable objective are inferred.** The chase (`pit_chase_phase`), boss (`pit_boss_phase`), scan (`pit_scan_phase`) and buffer phases are placed from the type-60 order and their names (the chase from the wave-4 chase trigger, the boss and scan from their objectives); the buffer phase has nothing observable and ends the activity by our choice. The two throne phases are the secret variant's and are not scripted.

**The five story objectives' rows carry no phase prefix** (`open_vault_objective._player_objective`, not `<phase>.open_vault_objective...`): they belong to no phase by name. The script declares each in a phase file (the vault objectives in the first phase, the others in the phase their names say) and the host binds a phase member under the phase's name and then bare; the placement is ours.

**The squads are the ones one run of the live capture shows change; which phase and objective each belongs to is ours.** The bridge's six steps in the order that run shows them, placed one step at a time; the pit's squads in the order that run shows them. The squads of the vault's and the baby ruins' bundles never change in that run and are not placed.

**No community source was consulted.** Every flow below is read from row names and is labelled ours or inferred.

## Bundle names

Every group id of the export is the FNV-1 of a file name. The phase bundle is the world's own name; no name was found for the two encounter bundles of the visited slices, so each is a file named for its group id. The secret variant's bundle (`0xed748528`, slice 144) and the bundles of the other slices are not used.

| Bundle | Group id | What it holds |
|---|---|---|
| `mission_paradox` | `0x36f21793` | the phase rows (type 60), their objectives, triggers and volumes, the dialogue rows (96 rows) |
| `bundle_f93d2241` | `0xf93d2241` | the bridge: the three waves and the blight spawners (178 rows) |
| `bundle_f9440ab9` | `0xf9440ab9` | the pit: the boss, the four waves, the shield generators (129 rows) |

The regions `baby_ruins` 16, `raid_bridge` 128 and `raid_pit` 136 each equal the region hash of that slice set, and `0x4623E38F` is that of slice set 224 (a slice whose name was not found).

## Phases and objectives

Order is `capture` for the first four phases, inferred for the rest (above). The objectives of a phase are listed in the order one run of the live capture shows them.

| # | Phase row | Region (slice set) | Objectives (row group) | Encounter | The phase |
|---|---|---|---|---|---|
| 1 | `goto_baby_ruins_phase` | `0x4623E38F` (224, the start) | open the vault, explore the vault | none | ready; a wait (open value, ours), then the baby ruins trigger |
| 2 | `goto_bridge_phase` | `baby_ruins` (16) | none | none | the destination trigger |
| 3 | `bridge_phase` | `raid_bridge` (128) | destroy the Taken | `bundle_f93d2241` | the six wave steps one at a time (ours); the gate trigger |
| 4 | `goto_pit_phase` | `raid_bridge` (128) | none | none | the pit trigger |
| 5 | `pit_chase_phase` | `raid_pit` (136) | none (inferred) | `bundle_f9440ab9` | the waves 1 to 3 one at a time (ours); the chase trigger; wave 4 |
| 6 | `pit_boss_phase` | `raid_pit` (136) | kill the boss (inferred place) | `bundle_f9440ab9` | done once the boss squad is dead (ours) |
| 7 | `pit_scan_phase` | `raid_pit` (136) | scan the remains (inferred place) | none | a wait (open value, ours) |
| 8 | `buffer_phase` | `raid_pit` (136) | none (inferred) | none | a 3 s wait (open value, ours), then `set_activity_complete()` and the lifetime's `end_game(30)` |

Regions: a phase's region is the slice the phase is entered in in that run.

## Offline replay against the content export (synthetic, the lab assist's 20 s release; script seconds)

`goto_bridge_phase` begins at 36 s, `bridge_phase` 56, `goto_pit_phase` 205, `pit_chase_phase` 226, `pit_boss_phase` 369, `pit_scan_phase` 391, `buffer_phase` 403, `activity_complete` at about 406 s with 18 assists (the first phase begins at 0 s). Most of it is assist waits where a player would be the real wait. This is a unit test on the content export, not a play.
The test also checks that every declared member (73 of them) is a row of its bundle with the row type of its native type, that the phases begin once each in the order above, that the start region holds the start slice, and that the objectives are announced in the order one run of the live capture shows.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective*.esu`, `*_goto*.esu`). Open value, placeholder of ours.
- 30 s: how long a boss's `is_alive()` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
- 10 s (twice): what completes the vault opening and the scan of the remains. Nothing in the rows or the live capture says. Open value, placeholder of ours.
- 3 s: the wait before the activity completes. Open value, ours.
- That the bridge's waves and the pit's waves are sequential, which phase holds each wave, and that the boss squad is what the kill objective counts are ours.

## Not observable (open)

Sequences, music and cinematic playback, trigger conditions, what causes a transition, counters, the objectives one run of the live capture never shows, failure and retry, checkpoints and rewards are in neither the rows nor the capture.
Open: what opens the vault; the secret path (the secret objective, the secret chest objective, the two throne phases, slice 144); the pit floor trigger (no phase prefix); the conditions of every trigger; the cinematics; the buffer phase.
Everything the scripts do about them is ours and labelled so above.

## Not written

- The dialogue and music sequences, the memory objects and sequences, the objectives' own incoming and completion lines beyond waiting on them.
- The secret objective and secret chest objective, the throne phases, the throne chest door, the pit floor trigger.
- The bridge's blight spawners and spawn points, the wall, blocker and blight objects, the bridge door and the Taken area device, the monitor, the volumes and the AI objective; the vault's door and gate trigger (`0x795379bc`) and the baby ruins' squad (`0xa83a643e`).
- The pit's wave 2 to 4 boss and spawn squads, the shield generators and detain applicator, the shield hop-ons and filter, the blight spawners, the boss performance, look trigger and teleport and chase points, the AI objective.
- The squad groups (the rows list no children).
- Checkpoints and rewards: not in the rows.

## Running it

```sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch6.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
```

The compile tests need only BullShcript; the replays skip, saying so, without `D1_BUNDLES_DIR`.

<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# mission_souvenir: the project's own Last Rites script (build 56578)

BullShcript source for the story mission Last Rites (world `mission_souvenir`; activity 268 and the activities that name the same world). It is **ours**: written for this
project from the rows of the content export, with its start slice, phase and objective order and slice sequence taken from one run of the live capture (Xbox 360, build 51539) of this
same world. It is not Bungie's script: the repo holds no script for this world; the restored sets were not read for this folder. The activity host starts it with its own start-only
stub otherwise. It is the mission's own folder: load it with `D1_SCRIPTS_DIR_FOR=mission_souvenir=<this folder>`. It is written the way the strikes were (#506,
`tools/script-host/tools/strike-gen`) and the way the other story missions were (#515, #519); the generator is `tools/script-host/tools/story-gen` (`souvenir.mjs`).

Offline results only: the replay below is a unit test (`tools/script-host/test/story_batch8.test.mjs`) on the content export, with no emulator, no
client and no player. Nothing here says the mission works in game.

## Layout

| Path | What it is |
|---|---|
| `es/mission_souvenir/mission_souvenir.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/mission_souvenir/mission_souvenir/mission_souvenir_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/mission_souvenir/mission_souvenir/bundle_*.es` | one file per encounter bundle, named for its group id (no name found for any) |
| `es/mission_souvenir/*.esu` | small classes for rows that come in groups (the phase objective and its variants, the objective class for rows with no phase prefix, the carry prefab, the blight and the Taken effect) |

## The binder is written from the rows

The world's own group (`0x4786c0e0`, 21 rows: the lifetime, its timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`; its name was not found among the names tried) is
not in this folder. The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle 0x4786c0e0`. No restored file is needed to load this folder.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **capture** = one run of the live capture (Xbox 360, build 51539) of this same world:
its values are test targets, not constants, and no timing is taken from it (phase membership comes from row-name prefixes; type-60 phase rows, trigger firing and cinematic state are never on its wire);
**ours** = an arrangement we chose; **inferred** = a reading of ours with the way to confirm it; **open value** = a number that no row or source gives, a placeholder of ours (each is marked
`# open value: ours` in the script).

**The start slice is `capture`: slice set 32** (`lens`), which matches the fixture. In that run the client reports slice 0 first (`abyss`; the first objective goes active there and a slice-0-only group, `0x23064a8e` with `eris_squad`, is served) and then 32. The script starts at 32 (the fixture's) and does not start in slice 0: that the approach may start in slice set 0 is **open**.

**The slice sequence is `capture`:** slice 0, then 32 (`lens` is slice set 32, `abyss` 0; the region name of slice set 16 was not found). The objective order in that run is `capture`: the go-to-the-lens objective (shown active); the get-the-key and summon-the-bridge objectives (each announced, never shown active: scripted as reached, labelled so); the go-to-the-funeral objective; the coffin ghost link objective; the survive-the-Taken objective of the bomb phase (announced only: scripted as reached, labelled so); then the activity completes. Never activated in that run: the hellmouth Eris, go-to-the-abyss, abyss maze, abyss Eris and plant-bomb objectives; they are not scripted (open).

**The phase order is `capture`:** the type-60 rows are the bridge, hallway, funeral, bomb and outro phases and the abyss phase. The bridge, funeral and bomb phases follow the objectives; the hallway phase's boundary with the bridge phase is **inferred** (the go-to-the-funeral objective is its only row group), and the outro phase's place (completion, the teleport objects) is read from the capture's last object changes. The abyss phase (`abyss_phase`) is never observed in that run and is not scripted (open); nothing needs it as a start, so the first scripted phase is the bridge phase.

**The squads are the ones one run of the live capture shows change; which phase and objective each belongs to is ours.** The sentry group's ten squads (the six patrols, the three door patrols and the wizard, together) on the entry to 32; the funeral's wizard, catwalk, tower and pit patrols; the bomb's Taken squads in steps and the ultra ogre and centurion. The oryx, knight, worshipper, bouncer and failure squads and the anchors never change in that run and are not placed.

**The five story objectives' rows (all but the bomb phase's) carry no phase prefix** (`goto_lens_objective._player_objective`): they belong to no phase by name. The script declares each in a phase file and the host binds a phase member under the phase's name and then bare; the placement is ours.

**The objects** one run of the live capture shows served are placed where the phase's name suggests (ours): the carry prefab (`carry_hive`) in the bridge phase, the sarcophagus and the four deathsinger chants in the funeral phase, the Taken effect object, the five blights and the ring controller in the bomb phase, the four teleport points in the outro. The two hop-ons (tomb activated, teleport) are not written (no verb).

**No community source was consulted.** Every flow below is read from row names and is labelled ours or inferred.

## Bundle names

Every group id of the export is the FNV-1 of a file name. The phase bundle is the world's own name; no name was found for the three encounter bundles of the visited slices, so each is a file named for its group id. The slice-0 bundles (`0x23064a8e`, `0x8962f2a4`) and the dialogue and music bundle (`0x2879c98c`) are not written.

| Bundle | Group id | What it holds |
|---|---|---|
| `mission_souvenir` | `0x6828d1a7` | the phase rows (type 60), their objectives, the carry prefab and the sarcophagus (78 rows) |
| `bundle_b6cb0732` | `0xb6cb0732` | the sentry group: the sentries, the patrols, the wizard, the bridge and door devices (51 rows) |
| `bundle_04c4619a` | `0x04c4619a` | the funeral and the bomb: the patrols, the Taken waves, the blights, the teleport points (189 rows) |
| `bundle_7cfedd66` | `0x7cfedd66` | the ring controller and the failure rows (8 rows) |

The regions `lens` (slice set 32) and `abyss` (slice set 0) each equal the region hash of that slice set; only `lens` is used by a phase.

## Phases and objectives

Order is `capture` except the hallway phase's boundary and the outro's place, which are inferred (above). The objectives of a phase are listed in the order one run of the live capture shows them.

| # | Phase row | Region (slice set) | Objectives (row group) | Encounter | The phase |
|---|---|---|---|---|---|
| 1 | `lens_bridge_phase` | `lens` (32, the start) | go to the lens, get the key, summon the bridge (the last two announced only) | `bundle_b6cb0732` | ready; the sentry group's ten squads; the interior trigger; the carry prefab used; the bridge trigger; the end trigger |
| 2 | `lens_hallway_phase` | `lens` (32) | go to the funeral | none | the phase's end trigger |
| 3 | `lens_funeral_phase` | `lens` (32) | the coffin ghost link | `bundle_04c4619a` | the sarcophagus and chants; the funeral's squads (ours: done once they are dead) |
| 4 | `lens_bomb_phase` | `lens` (32) | survive the Taken (announced only) | `bundle_04c4619a`, `bundle_7cfedd66` | the Taken effect object, blights and ring controller; the Taken steps one at a time (ours) |
| 5 | `lens_outro_phase` | `lens` (32) | none | `bundle_04c4619a` | the four teleport points, a 3 s wait (open value, ours), then `set_activity_complete()` and the lifetime's `end_game(30)` |

Regions: all five phases play in `lens` (32), the slice the run stays in after the first report.

## Offline replay against the content export (synthetic, the the offline replay's assist release (20 s, ours, a test value); script seconds)

`lens_hallway_phase` begins at 88 s, `lens_funeral_phase` 112, `lens_bomb_phase` 136, `lens_outro_phase` 264, `activity_complete` at about 267 s with 12 assists (the first phase begins at 0 s). Most of it is assist waits where a player would be the real wait. This is a unit test on the content export, not a play.
The test also checks that every declared member (80 of them) is a row of its bundle with the row type of its native type, that the phases begin once each in the order above, that the start region holds the start slice, that every squad and object the encounter scripts declare is placed (its rows change in the replay), and that the objectives are announced in the order one run of the live capture shows.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective*.esu`, `*_goto*.esu`). Open value, placeholder of ours.
- 30 s: how long a boss's `is_alive()` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
- 3 s: the wait before the activity completes. Open value, ours.
- Which squads each objective counts, that the funeral and bomb squads are waited on in steps, and where each object is placed are ours.

## Not observable (open)

Sequences, music and cinematic playback, trigger conditions, what causes a transition, counters, the objectives one run of the live capture never shows, failure and retry, checkpoints and rewards are in neither the rows nor the capture.
Open: whether the approach starts in slice set 0 (the first objective is active there); the abyss phase and the five objectives that never activate (hellmouth Eris, go to the abyss, abyss maze, abyss Eris, plant bomb); what completes the coffin objective (the Crota ghost link is not written); the conditions of every trigger; the hop-ons; the cinematics.
Everything the scripts do about them is ours and labelled so above.

## Not written

- The abyss phase and its exit trigger, volume and nav point; the five objectives that never activate.
- The dialogue and music sequences (`0x2879c98c`), the objectives' own incoming and completion lines beyond waiting on them.
- The slice-0-only bundles (`0x23064a8e`, with `eris_squad`, its checkpoints, bridge and door devices; `0x8962f2a4`).
- The bridge phase's door and bridge devices and triggers and the bundle's bridge objective, the wizard performance and the patrol sequences.
- The funeral's Oryx and knight squads, the worshippers, the bouncer, the failure squads, the anchors, the performances, the battleship device, the tomb sequence and the two hop-ons; the ring controller's failure rows; the Crota ghost link and the teleport success monitor and volume.
- The squad groups (the rows list no children).
- Checkpoints and rewards: not in the rows.

## Running it

```sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch8.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
```

The compile tests need only BullShcript; the replays skip, saying so, without `D1_BUNDLES_DIR`.

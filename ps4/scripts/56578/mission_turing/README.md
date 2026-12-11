<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# mission_turing: the project's own The Promethean Code script (build 56578)

BullShcript source for the story mission The Promethean Code (world `mission_turing`; activity 277 and the activities that name the same world). It is **ours**: written for this
project from the rows of the content export, with its start slice, phase and objective order and slice sequence taken from one run of the live capture (Xbox 360, build 51539) of this
same world. It is not Bungie's script: the repo holds no script for this world; the restored sets were not read for this folder. The activity host starts it with its own start-only
stub otherwise. It is the mission's own folder: load it with `D1_SCRIPTS_DIR_FOR=mission_turing=<this folder>`. It is written the way the strikes were (#506,
`tools/script-host/tools/strike-gen`) and the way Shrine of Oryx and The Archive were (#515); the generator is `tools/script-host/tools/story-gen` (`promethean.mjs`).

Offline results only: the replay below is a unit test (`tools/script-host/test/story_batch2.test.mjs`) on the content export, with no emulator, no
client and no player. Nothing here says the mission works in game.

## Layout

| Path | What it is |
|---|---|
| `es/mission_turing/mission_turing.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/mission_turing/mission_turing/mission_turing_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/mission_turing/mission_turing/bundle_*.es` | one file per encounter bundle, named for its group id (no name found) |
| `es/mission_turing/*.esu` | small classes for rows that come in groups (the phase objective and its variants) |

## The binder is written from the rows

The world's own group (`0x4786c0e0`, 21 rows: the lifetime, its timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`; its name was not found among the names tried) is
not in this folder. The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle 0x4786c0e0`. No restored file is needed to load this folder.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **capture** = the live capture (Xbox 360, build 51539) of this same world, one run
each: its values are test targets, not constants, and no timing is taken from it (phase membership comes from row-name prefixes; type-60 phase rows and trigger firing are never on its wire); **ours** =
an arrangement we chose; **inferred** = a reading of ours with the way to confirm it; **open value** = a number that no row or source gives, a placeholder of ours.

**The start slice is `capture`: slice set 88**, which matches the activity table's start. It is a public slice whose region name was not found, so the script writes its region hash `0xE9D33EDC`.

**The slice sequence is `capture`:** one run of the live capture shows 88, 144, 136, 40, 128 (`rasputin` is 136, `crypt` is 40, `mind_a` is 128; 88 and 144 have no name found). The phase and objective order in that run is `capture`: `goto_rasputin_vendor`, `goto_mind_a` (slice 128 is entered during it), `goto_checkpoint`, `goto_door_charge`, `clear_taken`, `goto_elevator`; then the activity completes. All six phase rows are played, in that order.

**Two objectives of the last phase are not scripted.** `goto_door` and `malice_objective` of `open_door_mind_a_phase` are NEVER seen in that run (open); the script announces `goto_elevator` and completes after it.

**The squads are the ones one run of the live capture serves.** The vendor and the repairing Fallen are placed when slice 144 is loaded (`capture`: first served 0.4 s after that load, never in slice 88). The capture never spawns them, but the runtime only places a squad (it cannot place without spawning), so placing them spawns them: ours. The Rasputin hall's squads are placed when slice 136 is loaded (`capture`: first served 0.5 s after that load, during the first phase): the mid, stairs and back snipers, the mid and back anchors and the first thrall squad about 7 s after the load, then the second and third thrall squads after the gaps that run shows (26 s and 21 s). The three waits are open values of ours from one run, test targets and not constants, and the runtime places each squad at the moment the capture spawns it (ours). The front sniper is served and never spawned in that run, so it is not placed. Each is the bundle's own startup thread, which runs once the bundle is active (the client has loaded its slice). The crypt's centurion and psion, and the entry's upper and lower snipers, are placed by the phase as it goes (ours: the moment; the capture serves the crypt at the load of slice 40 and the entry at the load of slice 128); `clear_taken` is done once the entry's two snipers are dead (ours).

**No community source was consulted.** Every flow below is read from row names and is labelled ours or inferred.

## Bundle names

Every group id of the export is the FNV-1 of a file name. The phase bundle is the world's own name (`mission_turing`); the four encounters hold no name found (the candidates tried did not hit), so each script is a file named for its group id.

| Bundle | Group id | What it holds |
|---|---|---|
| `mission_turing` | `0xd60c346f` | the six phase rows (type 60), their objectives, triggers and volumes (64 rows) |
| `bundle_a21381dc` | `0xa21381dc` | the vendor and the repairing Fallen (10 rows; no name found) |
| `bundle_d6312be4` | `0xd6312be4` | Rasputin's hall: snipers, anchors, thralls (82 rows; no name found) |
| `bundle_8c776dc2` | `0x8c776dc2` | the crypt: the centurion and the psion (29 rows; no name found) |
| `bundle_5e50029c` | `0x5e50029c` | the mind: entry, hall, elevator, depths, malice squads (136 rows; no name found) |

The regions `rasputin` 136 and `mind_a` 128 each equal the region hash of that slice set, and `0xE9D33EDC` is that of slice set 88.

## Phases and objectives

Order is `capture`. The objectives of a phase are listed in the order one run of the live capture shows them.

| # | Phase row | Region (slice set) | Objectives (row group) | Encounter | The phase |
|---|---|---|---|---|---|
| 1 | `goto_rasputin_phase` | start slice (88) | goto the vendor | none | ready, then the goto (the vendor's squads are placed by their bundle when slice 144 is loaded) |
| 2 | `goto_mind_a_phase` | `mind_a` (128) | goto the mind | `bundle_8c776dc2`, `bundle_5e50029c` | the crypt's pair, the goto, then the entry snipers (the hall's squads are placed by their bundle when slice 136 is loaded) |
| 3 | `chase_echo_mind_a_phase` | `mind_a` (128) | goto the checkpoint | none | the goto |
| 4 | `chase_echo_checkpoint_mind_a_phase` | `mind_a` (128) | goto the door charge | none | the goto |
| 5 | `clear_taken_mind_a_phase` | `mind_a` (128) | clear the Taken | `bundle_5e50029c` | done once the entry snipers are dead (ours) |
| 6 | `open_door_mind_a_phase` | `mind_a` (128) | goto the elevator | none | the goto, a 3 s wait (ours), then `set_activity_complete()` and the lifetime's `end_game(30)` |

Regions: the first phase plays in the start slice (its goto is done around the entry to 136); the others in `mind_a` (128), the slice the mission ends in.

## Replay

Against the content export, with the lab assist (20 s) releasing the player-only waits: `goto_rasputin_phase` begins at 0 s, `goto_mind_a_phase` 23, `chase_echo_mind_a_phase` 46, `chase_echo_checkpoint_mind_a_phase` 68, `clear_taken_mind_a_phase` 91, `open_door_mind_a_phase` 115, `activity_complete` at about 141 s with 6 assists. Most of it is assist waits where a player would be the real wait.
The test also checks that every declared member (37 of them) is a row of its bundle with the row type of its native type, and that the objectives are announced in the order one run of the live capture shows.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective*.esu`, `*_goto*.esu`). Open value, placeholder of ours.
- 30 s: how long a boss's `is_alive()` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
- 3 s: the wait before the activity completes. Ours.
- Which squads each phase counts, and where and when each is placed, are ours (one run of the live capture serves them and says no more).

## Not observable (open)

Dialogue, music and cinematics, trigger conditions, what causes a transition, counters, failure and retry, checkpoints and rewards are in neither the rows nor the capture.
Open: the last phase's `goto_door` and `malice_objective` (never seen); what `clear_taken` counts; the echo and the checkpoint; the rest of the mind bundle.
Everything the scripts do about them is ours and labelled so above.

## Not written

- The mission's dialogue sequences (`cdm_tur_*`) and the objectives' own incoming and completion lines beyond waiting on them.
- The last phase's `goto_door` and `malice_objective`, its vault trigger, ghost links and door device; the clear-taken volume and every nav point.
- The rest of the four encounter bundles (the hall's back snipers, anchors and thralls, the mind's hall, elevator, depths and malice squads, the doors' devices and every spawn trigger) and the other slice bundles.
- Checkpoints and rewards: not in the rows.

## Running it

```sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch2.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
```

The compile tests need only BullShcript; the replays skip, saying so, without `D1_BUNDLES_DIR`.

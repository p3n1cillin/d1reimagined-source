<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# quest_infidel: the project's own The Silent Fang script (build 56578)

BullShcript source for the story mission The Silent Fang (world `quest_infidel`; activity 220 and the activities that name the same world). It is **ours**: written for this
project from the rows of the content export, with its start slice, phase and objective order and slice sequence taken from one run of the live capture (Xbox 360, build 51539) of this
same world. It is not Bungie's script: the repo holds no script for this world; the restored sets were not read for this folder. The activity host starts it with its own start-only
stub otherwise. It is the mission's own folder: load it with `D1_SCRIPTS_DIR_FOR=quest_infidel=<this folder>`. It is written the way the strikes were (#506,
`tools/script-host/tools/strike-gen`) and the way the other story missions were (#515, #519); the generator is `tools/script-host/tools/story-gen` (`infidel.mjs`).

Offline results only: the replay below is a unit test (`tools/script-host/test/story_batch9.test.mjs`) on the content export, with no emulator, no
client and no player. Nothing here says the mission works in game.

## Layout

| Path | What it is |
|---|---|
| `es/quest_infidel/quest_infidel.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/quest_infidel/quest_infidel/quest_infidel_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/quest_infidel/quest_infidel/bundle_*.es` | one file per encounter bundle, named for its group id (no name found for any) |
| `es/quest_infidel/*.esu` | small classes for rows that come in groups (the phase objective and its variants, the prefab classes of the highway's drops) |

## The binder is written from the rows

The world's own group (`0x4786c0e0`, 21 rows: the lifetime, its timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`; its name was not found among the names tried) is
not in this folder. The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle 0x4786c0e0`. No restored file is needed to load this folder.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **capture** = one run of the live capture (Xbox 360, build 51539) of this same world:
its values are test targets, not constants, and no timing is taken from it (every row it serves exists in the export; type-60 phase rows and trigger state are never on its wire);
**ours** = an arrangement we chose; **inferred** = a reading of ours with the way to confirm it; **open value** = a number that no row or source gives, a placeholder of ours (each is marked
`# open value: ours` in the script).

**One run of the live capture (Xbox 360, build 51539) shows slice set 96 as the start** (`graveyard`, public), which matches the fixture. The slice-96 content is the public instance's, not ours.

**One run of the live capture (Xbox 360, build 51539) shows the slice sequence:** 96, 24, 112 (`graveyard` is slice set 96, `breach` 24, `highway` 112). The objective order in that run is `capture`: the breach phase's cliff objective (active in 96 and shown again later: re-armed); the highway phase's cliff objective; the kill-captain objective (112); the final wave (112; announced only); then the activity completes.

**The phase order is `capture` for the middle two phases; the first and the last are inferred.** The type-60 rows are the graveyard phase (placed first, inferred: it has no objective and ends at once), the breach phase, the highway phase and the end phase (placed last, inferred).

**The squads are the ones one run of the live capture shows change on the mission host; which objective each belongs to is ours.** The landing squad of `0xbf1d6e1a` (slice 24); the skiffs and the intro A, drop A, bounce, drop B and drop C prefabs' squads of `0xbd3354e6` (slice 112). The kill-captain objective counts the squads up to the bounce drop and the final wave the drop B and C squads (ours; the captain's own squad is never shown to change). The final wave is announced only in that run and is scripted as announced and then done (ours; whether it went active is open). The breach trigger `pt_bubble` of the shared bundle `0x4e11ec55` (served on the entry to 24) has no volume row of its own there and is not written (open).

The squad and object rows the scripts place are rows of the 56578 export; every one of them is served in that run by the mission host unless a row below says a public instance served it.

**No community source was consulted.** Every flow below is read from row names and is labelled ours or inferred.

## Bundle names

Every group id of the export is the FNV-1 of a file name. The phase bundle is the world's own name; no name was found for the two encounter bundles, so each is a file named for its group id. The shared breach bundle (`0x4e11ec55`) and the other slice bundles are not written.

| Bundle | Group id | What it holds |
|---|---|---|
| `quest_infidel` | `0xa1506a45` | the phase rows (type 60), their objectives and triggers (46 rows) |
| `bundle_bf1d6e1a` | `0xbf1d6e1a` | slice 24: the landing squad and the bridge and corridor squads (49 rows) |
| `bundle_bd3354e6` | `0xbd3354e6` | slice 112: the skiffs and the five drop prefabs (151 rows) |

The regions `graveyard` (slice set 96), `breach` (24) and `highway` (112) each equal the region hash of that slice set; only `graveyard` and `highway` are used by a phase.

## Phases and objectives

Order is `capture` except the first and last phases' places, which are inferred (above). The objectives of a phase are listed in the order one run of the live capture shows them.

| # | Phase row | Region (slice set) | Objectives (row group) | Encounter | The phase |
|---|---|---|---|---|---|
| 1 | `phase_graveyard` | `graveyard` (96, the start) | none (inferred) | none | ready; ends at once |
| 2 | `phase_breach` | `graveyard` (96) | `cliff_trigger_volume_objective` | none | the objective's trigger (inferred) |
| 3 | `phase_highway` | `highway` (112) | `cliff_trigger_volume_objective`, `kill_captain_generic_objective`, `final_wave` | `bundle_bf1d6e1a`, `bundle_bd3354e6` | the landing squad; the cliff trigger (inferred); the skiffs and drops one after the other, each once the one before is dead (ours) |
| 4 | `phase_highway_end` | `highway` (112) | none (inferred) | none | a 3 s wait (open value, ours), then `set_activity_complete()` and the lifetime's `end_game(30)` |

Regions: a phase's region is the slice its first objective is served in in that run; the slice of the highway phase's cliff objective is not stated, so the phase is in the slice its later objectives are served in (open).

## Offline replay against the content export (synthetic, the offline replay's assist release (20 s, ours, a test value); script seconds)

`phase_breach` begins at 1 s, `phase_highway` 24, `phase_highway_end` 156, `activity_complete` at about 159 s with 7 assist releases in that replay (the placeholder assist's own output) (the first phase begins at 0 s). Most of it is assist waits where a player would be the real wait. This is a unit test on the content export, not a play.
The test also checks that every declared member (38 of them) is a row of its bundle with the row type of its native type, that the phases begin once each in the order above, that the start region holds the start slice, that every squad and object the encounter scripts declare is placed (its rows change in the replay; every element of an array and every member of a prefab instance), and that the objectives are announced in the order one run of the live capture shows.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective*.esu`, `*_goto*.esu`). Open value, placeholder of ours.
- 30 s: how long a boss's `is_alive()` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
- 3 s: the wait before the activity completes. Open value, ours.
- Which objective each squad belongs to, that the drop prefabs are placed one after the other and that the objectives are done once their squads are dead are ours.

## Not observable (open)

Sequences, music and cinematic playback, trigger conditions, what causes a transition, counters, the objectives one run of the live capture never shows, failure and retry, checkpoints and rewards are in neither the rows nor the capture.
Open: the slice of the highway phase's cliff objective; what the captain's own squad does; whether the final wave goes active; the breach trigger; the conditions of every trigger; the cinematics.
Everything the scripts do about them is ours and labelled so above. Where a section waits on a trigger whose condition is inferred, it would stall in game if the trigger never fires.

## Not written

- The dialogue and music sequences, the graveyard exit, traps, escape and highway-enter volumes, the objectives' own incoming and completion lines beyond waiting on them.
- The landing bundle's bridge, corridor, sniper and rear-landing squads, main squad and objective; the highway bundle's other intro squads, captain squad, dreg squads, skiff pilots' paths and placement trigger, the prefabs' objectives, monitors and volumes and the kill volumes.
- The shared breach bundle (`0x4e11ec55`: the breach control and gating lights, the Fallen squad, `pt_bubble` and the kill volumes).
- The squad groups (the rows list no children).
- Checkpoints and rewards: not in the rows.

## Running it

```sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch9.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
```

The compile tests need only BullShcript; the replays skip, saying so, without `D1_BUNDLES_DIR`.

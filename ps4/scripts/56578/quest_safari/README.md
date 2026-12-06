<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# quest_safari: the project's own Wolves' Gambit script (build 56578)

BullShcript source for the story mission Wolves' Gambit (world `quest_safari`; activity 223 and the activities that name the same world). It is **ours**: written for this
project from the rows of the content export, with its start slice, phase and objective order and slice sequence taken from one run of the live capture (Xbox 360, build 51539) of this
same world. It is not Bungie's script: the repo holds no script for this world; the restored sets were not read for this folder. The activity host starts it with its own start-only
stub otherwise. It is the mission's own folder: load it with `D1_SCRIPTS_DIR_FOR=quest_safari=<this folder>`. It is written the way the strikes were (#506,
`tools/script-host/tools/strike-gen`) and the way the other story missions were (#515, #519); the generator is `tools/script-host/tools/story-gen` (`safari.mjs`).

Offline results only: the replay below is a unit test (`tools/script-host/test/story_batch9.test.mjs`) on the content export, with no emulator, no
client and no player. Nothing here says the mission works in game.

## Layout

| Path | What it is |
|---|---|
| `es/quest_safari/quest_safari.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/quest_safari/quest_safari/quest_safari_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/quest_safari/quest_safari/bundle_*.es` | one file per encounter bundle, named for its group id (no name found for any) |
| `es/quest_safari/*.esu` | small classes for rows that come in groups (the phase objective and its variants, the intro prefab classes) |

## The binder is written from the rows

The world's own group (`0x4786c0e0`, 21 rows: the lifetime, its timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`; its name was not found among the names tried) is
not in this folder. The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle 0x4786c0e0`. No restored file is needed to load this folder.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **capture** = one run of the live capture (Xbox 360, build 51539) of this same world:
its values are test targets, not constants, and no timing is taken from it (every row it serves exists in the export; type-60 phase rows and trigger state are never on its wire);
**ours** = an arrangement we chose; **inferred** = a reading of ours with the way to confirm it; **open value** = a number that no row or source gives, a placeholder of ours (each is marked
`# open value: ours` in the script).

**One run of the live capture (Xbox 360, build 51539) shows slice set 80 as the start** (`headlands`, public), which matches the fixture. The slice-80 content came from another player's public instance in that run, not ours.

**One run of the live capture (Xbox 360, build 51539) shows the slice sequence:** 80, 224, 16, 128 (`headlands` is slice set 80, `warp_ruins` 224, `baby_ruins` 16, `raid_bridge` 128). The objective order in that run is `capture`: the baby ruins' trough objective; the bridge phase's vault objective, trough objective and kill-captain objective (the vault objective is shown before the trough objective although its row index is higher); the boss phase's kill-all objective; then the activity completes. The overlapping objectives of the bridge phase are scripted one after the other (ours).

**The phase order is `capture` for the middle three phases; the first and the last are inferred.** The type-60 rows are the headlands phase (placed first, inferred: it has no objective and ends at once), the baby ruins, bridge and boss phases and the end phase (placed last, inferred).

**The squads are the ones one run of the live capture shows change on the mission host in slice 128; which objective each belongs to is ours.** The intro wave and snipe prefabs and the Fallen guards of the four outposts (the vault objective); the spear captain and the three captains' add squads (the trough objective); the left, right and intro captains with their rush squads (the kill-captain objective, done once the three captains' squads are dead); the second squads of the intro, left and right captains (the kill-all objective). The group `0x726e51de` is not used: its squads never change in that run and it holds rows the 56578 export lacks.

The squad and object rows the scripts place are rows of the 56578 export; every one of them is served in that run by the mission host unless a row below says a public instance served it.

**No community source was consulted.** Every flow below is read from row names and is labelled ours or inferred.

## Bundle names

Every group id of the export is the FNV-1 of a file name. The phase bundle is the world's own name; no name was found for the bridge bundle, so it is a file named for its group id. The other slice bundles are not written.

| Bundle | Group id | What it holds |
|---|---|---|
| `quest_safari` | `0x38ad3280` | the phase rows (type 60), their objectives and triggers (66 rows) |
| `bundle_f300fb1f` | `0xf300fb1f` | slice 128: the intro prefabs, the outpost guards, the captains and their adds, the vex security prefabs (235 rows) |

The regions `headlands` (slice set 80), `warp_ruins` (224), `baby_ruins` (16) and `raid_bridge` (128) each equal the region hash of that slice set; `warp_ruins` is passed through and used by no phase.

## Phases and objectives

Order is `capture` except the first and last phases' places, which are inferred (above). The objectives of a phase are listed in the order one run of the live capture shows them.

| # | Phase row | Region (slice set) | Objectives (row group) | Encounter | The phase |
|---|---|---|---|---|---|
| 1 | `phase_headlands` | `headlands` (80, the start) | none (inferred) | none | ready; ends at once |
| 2 | `phase_baby_ruins` | `baby_ruins` (16) | `trough_trigger_volume_objective` | none | the objective's trigger (inferred) |
| 3 | `phase_raid_bridge` | `raid_bridge` (128) | `vault_trigger_volume_objective`, `trough_trigger_volume_objective`, `kill_captain_generic_objective` | `bundle_f300fb1f` | the approach squads; the vault and trough triggers (inferred); the spear and captain squads; done once the captains' squads are dead (ours) |
| 4 | `phase_raid_bridge_boss` | `raid_bridge` (128) | `kill_all_generic_objective` | `bundle_f300fb1f` | the last three squads; done once they are dead (ours) |
| 5 | `phase_raid_bridge_end` | `raid_bridge` (128) | none (inferred) | none | a 3 s wait (open value, ours), then `set_activity_complete()` and the lifetime's `end_game(30)` |

Regions: a phase's region is the slice set named like its phase; slice 224 (`warp_ruins`) has no phase of its own.

## Offline replay against the content export (synthetic, the offline replay's assist release (20 s, ours, a test value); script seconds)

`phase_baby_ruins` begins at 1 s, `phase_raid_bridge` 24, `phase_raid_bridge_boss` 92, `phase_raid_bridge_end` 117, `activity_complete` at about 120 s with 5 assist releases in that replay (the placeholder assist's own output) (the first phase begins at 0 s). Most of it is assist waits where a player would be the real wait. This is a unit test on the content export, not a play.
The test also checks that every declared member (55 of them) is a row of its bundle with the row type of its native type, that the phases begin once each in the order above, that the start region holds the start slice, that every squad and object the encounter scripts declare is placed (its rows change in the replay; every element of an array and every member of a prefab instance), and that the objectives are announced in the order one run of the live capture shows.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective*.esu`, `*_goto*.esu`). Open value, placeholder of ours.
- 30 s: how long a boss's `is_alive()` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
- 3 s: the wait before the activity completes. Open value, ours.
- Which objective each squad belongs to and which squads an objective counts are ours.

## Not observable (open)

Sequences, music and cinematic playback, trigger conditions, what causes a transition, counters, the objectives one run of the live capture never shows, failure and retry, checkpoints and rewards are in neither the rows nor the capture.
Open: the slice each objective is first served in outside slice 128; what the spear captain's squad is; the conditions of every trigger; the squads no run of the capture shows change; the cinematics.
Everything the scripts do about them is ours and labelled so above. Where a section waits on a trigger whose condition is inferred, it would stall in game if the trigger never fires.

## Not written

- The dialogue and music sequences, the objectives' own incoming and completion lines beyond waiting on them, the headlands and warp ruins volumes.
- The bridge bundle's dreg squads and captain squad, the finale objective, the six vex security prefabs (destruct objects, sounds, hop-ons and filters), the damage hop-on, the two filters, the main trigger and volume and the kill volumes.
- The Oracle navigation points and the fallback monitor and volume of the bridge phase.
- The squad groups (the rows list no children).
- Checkpoints and rewards: not in the rows.

## Running it

```sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch9.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
```

The compile tests need only BullShcript; the replays skip, saying so, without `D1_BUNDLES_DIR`.

<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# act_mars_m07_lowergarden: the project's own The Black Garden script (build 56578)

BullShcript source for the story mission The Black Garden (world `act_mars_m07_lowergarden`; activity 204 and the activities that name the same world). It is **ours**: written for this
project from the rows of the content export, with its start slice, phase and objective order and slice sequence taken from one run of the live capture (Xbox 360, build 51539) of this
same world. It is not Bungie's script: the repo holds no script for this world; the restored sets were not read for this folder. The activity host starts it with its own start-only
stub otherwise. It is the mission's own folder: load it with `D1_SCRIPTS_DIR_FOR=act_mars_m07_lowergarden=<this folder>`. It is written the way the strikes were (#506,
`tools/script-host/tools/strike-gen`) and the way the other story missions were (#515, #519, #522); the generator is `tools/script-host/tools/story-gen` (`mars_m07.mjs`).

Offline results only: the replay below is a unit test (`tools/script-host/test/story_batch5.test.mjs`) on the content export, with no emulator, no
client and no player. Nothing here says the mission works in game.

## Layout

| Path | What it is |
|---|---|
| `es/act_mars_m07_lowergarden/act_mars_m07_lowergarden.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/act_mars_m07_lowergarden/act_mars_m07_lowergarden/act_mars_m07_lowergarden_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/act_mars_m07_lowergarden/act_mars_m07_lowergarden/enc_*.es` | one file per encounter bundle, named for its bundle |
| `es/act_mars_m07_lowergarden/*.esu` | small classes for rows that come in groups (the phase objective and its variants, the cutscene, the kiosk placement, the heart prefab) |

## The binder is written from the rows

The world's own group (`0x4786c0e0`, 21 rows: the lifetime, its timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`; its name was not found among the names tried) is
not in this folder. The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle 0x4786c0e0`. No restored file is needed to load this folder.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **capture** = one run of the live capture (Xbox 360, build 51539) of this same world:
its values are test targets, not constants, and no timing is taken from it (phase membership comes from row-name prefixes; type-60 phase rows, trigger firing and cinematic state are never on its wire);
**ours** = an arrangement we chose; **inferred** = a reading of ours with the way to confirm it; **open value** = a number that no row or source gives, a placeholder of ours (each is marked
`# open value: ours` in the script).

**The start slice is `capture`: slice set 144** (`plains`).

**The slice sequence is `capture`:** one run of the live capture shows 144, 8, 24, 208, 32, 200, 104, 105 and back to 104 (`plains`, `battleground`, `cabal_checkpoint`, `valley`, `catacombs`, `uppergarden`, `lowergarden`; 105 shares the lower garden's region hash and is the detour of the cinematic). The objective order in that run is `capture`: the valley goto (144 to 208), the kill and the gate (208), the catacombs goto (208 to 32), the pit (32 to 200), the upper garden kill (200), the lower garden goto (200 to 104), the glyphs, the kiosk and the heart goto (104). The three final kills (hopdown, darkness, climax) appear in that run and never show active. Phase membership comes from the row-name prefixes. The type-60 order valley, catacombs, uppergarden, lowergarden, then hopdown, darkness and climax is `capture`.

**Three phases are inferred.** `phase_plains` (no objective, slice 144) is placed first; `phase_lowergarden_cinematic` (the 105 detour) is placed after the lower garden; `phase_lowergarden_final` is placed last. **The activation of the three final kills is inferred**: they are scripted in the order hopdown, darkness, climax (ours).

**The squads are the ones one run of the live capture shows activate; which objective each belongs to is ours.** The checkpoint ambush's two psions (served on the entry to 24); the catacombs' hall, pit and foyer squads (served on the entry to 32); the upper garden's squads, the boss among them (served on the entry to 200); and the lower garden's foyer, glyph, centre and nexus squads (served on the entry to 104), its five minion waves (served in 105) and the three heart minotaurs of the heart prefab, which also appears in the phase bundle under the cinematic phase. Which trigger starts which group is read from the names (ours). The follow-on cinematic, A Hero's Return (activity 206), is a separate activity and is not part of this script.

**One community source:** the upper garden's door to the lower garden (device position 1, 1 s after the boss is dead) and the lower garden's devices (the two controls and ghost cages, the spire's scaffolding, eye and tower, the block, the kiosk's positions, the key and its lasers and the door to the heart, 27 s after the lasers appear; ours: the glyph and kiosk steps wait for the party reaching the glyph and the kiosk placement's use, where the reference waits for objects we do not write) follow Blam Network's restored 56578 mission scripts (Fukugen Daihon, read from a local checkout; see THIRD_PARTY.md), as values, order and timing in our own words. Every other flow below is read from row names and is labelled ours or inferred.

## Bundle names

Every group id of the export is the FNV-1 of a file name. The phase bundle is the world's own name; all four encounters matched a name (`enc_checkpoint_amb1`, `enc_catacombs_m07`, `enc_uppergarden_m07` and `enc_lowergarden_m07`); the other bundles of the world hold no name found. `0xe44359c7` holds the mission's music sequences (46 rows) and is not written.

| Bundle | Group id | What it holds |
|---|---|---|
| `act_mars_m07_lowergarden` | `0xf937a69b` | the ten phase rows (type 60), their objectives, triggers, the cutscene and the heart prefab (116 rows) |
| `enc_checkpoint_amb1` | `0xdfdd0e7e` | the checkpoint ambush: the road, bunker and psion squads (51 rows) |
| `enc_catacombs_m07` | `0xc1c8a8ac` | the catacombs: the hall, pit and foyer squads and triggers (75 rows) |
| `enc_uppergarden_m07` | `0x975aff36` | the upper garden: the overlook, gulch, pit, stair and bottom squads, the boss (121 rows) |
| `enc_lowergarden_m07` | `0x369a44dd` | the lower garden: the foyer, glyph, centre, nexus and minion squads, the kiosk and glyph placements, the heart prefab (225 rows) |

The regions `plains` 144, `cabal_checkpoint` 24, `valley` 208, `catacombs` 32, `uppergarden` 200 and `lowergarden` 104 and 105 (one hash for both) each equal the region hash of that slice set, which is the check that a match is not a hash coincidence.

## Phases and objectives

Order is `capture` except the three phases marked inferred (above). The objectives of a phase are listed in the order one run of the live capture shows them.

| # | Phase row | Region (slice set) | Objectives (row group) | Encounter | The phase |
|---|---|---|---|---|---|
| 1 | `phase_plains` | `plains` (144, the start) | none (inferred) | none | ready, then a wait (open value, ours) |
| 2 | `phase_valley` | `plains` (144, then 208) | goto, kill, gate | `enc_checkpoint_amb1` | the psions as the goto starts; the kill once they are dead (ours); the gate trigger |
| 3 | `phase_catacombs` | `valley` (208, then 32) | goto the catacombs | none | the goto |
| 4 | `phase_uppergarden` | `catacombs` (32, then 200) | pit, kill | `enc_catacombs_m07`, `enc_uppergarden_m07` | the start trigger; the catacombs' squads behind their triggers and the pit; the upper garden's squads, dead (ours) |
| 5 | `phase_lowergarden` | `uppergarden` (200, then 104) | goto, glyphs, kiosk, heart goto | `enc_lowergarden_m07` | the goto; the foyer and glyph squads behind their triggers; the kiosk placement, used once; the heart goto |
| 6 | `phase_lowergarden_cinematic` | `lowergarden` (105, inferred) | none (inferred) | `enc_lowergarden_m07` | the cutscene, the five minion waves one after the other (ours), then the phase's heart squads |
| 7 | `phase_lowergarden_hopdown` | `lowergarden` (104) | kill (inferred activation) | `enc_lowergarden_m07` | the waves dead, then the first heart minotaur dead (ours) |
| 8 | `phase_lowergarden_darkness` | `lowergarden` (104) | kill (inferred activation) | `enc_lowergarden_m07` | the boss trigger, then the second heart minotaur dead (ours) |
| 9 | `phase_lowergarden_climax` | `lowergarden` (104) | kill (inferred activation) | `enc_lowergarden_m07` | the third heart minotaur dead (ours) |
| 10 | `phase_lowergarden_final` | `lowergarden` (104) | none (inferred) | none | a 3 s wait (open value, ours), then `set_activity_complete()` and the lifetime's `end_game(30)` |

Regions: a phase's region is the slice its first objective is served in in that run; the three final kills never show active there, so their region is the lower garden's by inference.

## Offline replay against the content export (synthetic, the lab assist's 20 s release; script seconds)

`phase_plains` begins at 0 s, `phase_valley` 4, `phase_catacombs` 53, `phase_uppergarden` 76, `phase_lowergarden` 228, `phase_lowergarden_cinematic` 379, `phase_lowergarden_hopdown` 399, `phase_lowergarden_darkness` 500, `phase_lowergarden_climax` 542, `phase_lowergarden_final` 564, `activity_complete` at about 567 s with 33 assists. Most of it is assist waits where a player would be the real wait. This is a unit test on the content export, not a play.
The test also checks that every declared member (168 of them) is a row of its bundle with the row type of its native type, that the phases begin once each in the order above, that the start region holds the start slice, and that the objectives are announced in the order one run of the live capture shows.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective*.esu`, `*_goto*.esu`). Open value, placeholder of ours.
- 30 s: how long a boss's `is_alive()` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
- 3 s (twice): the first phase's wait and the wait before the activity completes. Open value, ours.
- Which squads each objective counts, which trigger starts which group, which wave and heart squad belongs to which final kill, and how the phase's heart squads relate to the bundle's are ours.

## Not observable (open)

Sequences, music and cinematic playback, trigger conditions, what causes a transition, counters, the objectives one run of the live capture never shows, failure and retry, checkpoints and rewards are in neither the rows nor the capture.
Open: what the glyph placements and the heart do in the world; when the three final kills activate; the squads that run does not show change.
Everything the scripts do about them is ours and labelled so above.

## Not written

- The mission's music sequences (the bundle `0xe44359c7`), the vex announcement sequences and the objectives' own incoming and completion lines beyond waiting on them.
- The glyph placements' object and filter arrays, the objective bindings of the glyphs and the kiosk, the monitors (`pm_valley`, `pm_catacombs`, `pm_ledge`, `pm_cabal_checkpoint`), the kill volumes, the nav points and the minion objectives.
- The heart prefab's objects (spectacle, heart, statues, minotaur stim, dumpling controls, collar light) and the three heart minotaurs' ultra members, the door prefab (tower, scaffolding, eye, door, key), the glyph, door and ghost-cage objects and devices, the boss row of type 62.
- The squads that run does not show change: the checkpoint's road and bunker legionaries and phalanx, the catacombs' pit minotaur and first foyer goblin, the upper garden's gulch minotaur and pit hobgoblins.
- The follow-on cinematic, A Hero's Return (activity 206), which is a separate activity.
- Checkpoints and rewards: not in the rows.

## Running it

```sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch5.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
```

The compile tests need only BullShcript; the replays skip, saying so, without `D1_BUNDLES_DIR`.

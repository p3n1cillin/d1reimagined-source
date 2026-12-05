<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# act_mars_m06_subway: the project's own A Rising Tide script (build 56578)

BullShcript source for the story mission A Rising Tide (world `act_mars_m06_subway`; activity 202 and the activities that name the same world). It is **ours**: written for this
project from the rows of the content export, with its start slice, phase and objective order and slice sequence taken from one run of the live capture (Xbox 360, build 51539) of this
same world. It is not Bungie's script: the repo holds no script for this world; the restored sets were not read for this folder. The activity host starts it with its own start-only
stub otherwise. It is the mission's own folder: load it with `D1_SCRIPTS_DIR_FOR=act_mars_m06_subway=<this folder>`. It is written the way the strikes were (#506,
`tools/script-host/tools/strike-gen`) and the way the other story missions were (#515, #519, #522); the generator is `tools/script-host/tools/story-gen` (`mars_m06.mjs`).

Offline results only: the replay below is a unit test (`tools/script-host/test/story_batch5.test.mjs`) on the content export, with no emulator, no
client and no player. Nothing here says the mission works in game.

## Layout

| Path | What it is |
|---|---|
| `es/act_mars_m06_subway/act_mars_m06_subway.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/act_mars_m06_subway/act_mars_m06_subway/act_mars_m06_subway_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/act_mars_m06_subway/act_mars_m06_subway/enc_*.es` | one file per encounter bundle, named for its bundle |
| `es/act_mars_m06_subway/*.esu` | small classes for rows that come in groups (the phase objective and its variants, the closing placement) |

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

**The slice sequence is `capture`:** one run of the live capture shows 144, 8, 16, 192, 96, 176 (`plains`, `battleground`, `bg_ruin`, `transit`, `lobby`, `subway`; 16 and 192 are passed through). The objective order in that run is `capture`: the battleground goto, the battleground interaction, the lobby goto, the south and the north lobby triggers, the subway goto, the warp gate kill, the generic clear and the subway interaction; then the activity completes. **The south and north lobby objectives are active at once in that run; the script runs them one after the other, south first (ours).** Phase membership comes from the row-name prefixes. The type-60 phase order is `capture`.

**No phase is inferred.** Every phase has an objective.

**The squads are the ones one run of the live capture shows activate; which objective each belongs to is ours.** The lobby bundle's south and north squads (served on the entry to 96) and the subway bundle's platform and warp gate squads (served on the entry to 176), in order. Which trigger starts which group is read from the names (ours). The warp gate prefabs' own squads (`pf_warp_gate1` to 5) never changed in that run and are not written; the kill waits on the gate squads one run of the live capture shows (ours).

**No community source was consulted.** Every flow below is read from row names and is labelled ours or inferred.

## Bundle names

Every group id of the export is the FNV-1 of a file name. The phase bundle is `act_mars_m06_subway` hashed as written (its group id is `0x0c4fdbf5`); the three encounters matched a name (`enc_lobby_m06`, `enc_subway_m06` and `enc_gatehouse_amb1`); the other bundles of the world hold no name found. `0x04e6ac69` holds the mission's sequences (24 rows) and is not written.

| Bundle | Group id | What it holds |
|---|---|---|
| `act_mars_m06_subway` | `0x0c4fdbf5` | the eight phase rows (type 60), their objectives, triggers and volumes (75 rows) |
| `enc_lobby_m06` | `0xf2d4113c` | the lobby: the south and north squads and their triggers (147 rows) |
| `enc_subway_m06` | `0xc38f3243` | the subway: the platform and warp gate squads, the gate prefabs, the triggers (229 rows) |
| `enc_gatehouse_amb1` | `0x0f0dd50d` | the gatehouse ambush: only its lights trigger is written (71 rows) |

The regions `plains` 144, `battleground` 8, `lobby` 96 and `subway` 176 each equal the region hash of that slice set (as do `bg_ruin` 16 and `transit` 192, which are no phase's region), which is the check that a match is not a hash coincidence.

## Phases and objectives

Order is `capture`. The objectives of a phase are listed in the order one run of the live capture shows them.

| # | Phase row | Region (slice set) | Objectives (row group) | Encounter | The phase |
|---|---|---|---|---|---|
| 1 | `phase_m06_battleground_goto` | `plains` (144, the start) | goto the battleground | none | ready, then the goto |
| 2 | `phase_m06_battleground` | `battleground` (8) | the battleground interaction | none | a wait (open value, ours) |
| 3 | `phase_m06_lobby_goto` | `battleground` (8, then 96) | goto the lobby | `enc_gatehouse_amb1` | the goto; the lights trigger declared |
| 4 | `phase_m06_lobby_s` | `lobby` (96) | the south trigger | `enc_lobby_m06` | the south squads behind their triggers, the objective's own trigger |
| 5 | `phase_m06_lobby_n` | `lobby` (96) | the north trigger | `enc_lobby_m06` | the north squads behind their triggers, the objective's own trigger (after the south one: ours) |
| 6 | `phase_m06_subway_goto` | `lobby` (96, then 176) | goto the subway | none | the goto; the bubble monitor declared |
| 7 | `phase_m06_subway` | `subway` (176) | kill the warp gates, clear | `enc_subway_m06` | the platform and gate squads behind their triggers, dead (ours); the last squad of the run, dead (ours) |
| 8 | `phase_m06_subway_close` | `subway` (176) | the subway interaction | none | the placement, used once; then a 3 s wait (open value, ours), `set_activity_complete()` and the lifetime's `end_game(30)` |

Regions: a phase's region is the slice its first objective is served in in that run.

## Offline replay against the content export (synthetic, the lab assist's 20 s release; script seconds)

`phase_m06_battleground_goto` begins at 0 s, `phase_m06_battleground` 23, `phase_m06_lobby_goto` 36, `phase_m06_lobby_s` 58, `phase_m06_lobby_n` 80, `phase_m06_subway_goto` 104, `phase_m06_subway` 127, `phase_m06_subway_close` 279, `activity_complete` at about 304 s with 17 assists. Most of it is assist waits where a player would be the real wait. This is a unit test on the content export, not a play.
The test also checks that every declared member (109 of them) is a row of its bundle with the row type of its native type, that the phases begin once each in the order above, that the start region holds the start slice, and that the objectives are announced in the order one run of the live capture shows.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective*.esu`, `*_goto*.esu`). Open value, placeholder of ours.
- 30 s: how long a boss's `is_alive()` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
- 10 s: the battleground interaction (it has no placement row of its own): nothing in the rows or the capture says what completes it. Open value, placeholder of ours.
- 3 s: the wait before the activity completes. Open value, ours.
- Which squads each objective counts, which trigger starts which group, and what completes the warp gate kill are ours.

## Not observable (open)

Sequences, music and cinematic playback, trigger conditions, what causes a transition, counters, the objectives one run of the live capture never shows, failure and retry, checkpoints and rewards are in neither the rows nor the capture.
Open: what completes the battleground interaction; the warp gates' own squads and the warp gate hop-on; what the closing interaction does in the world; the squads that run does not show change.
Everything the scripts do about them is ours and labelled so above.

## Not written

- The mission's sequences (the bundle `0x04e6ac69`) and the objectives' own incoming and completion lines beyond waiting on them.
- `pt_bubble` (no volume of its own name in the gatehouse ambush bundle), the gatehouse ambush's squads, doors, lights device and dynamics, the lobby objectives' encounter rows and every nav point and action point.
- The warp gate prefabs (`pf_warp_gate1` to 5 with their squads and members), the warp gate hop-on (`ho_warpgate_invincible`) and filter, the destroy and clear volumes, the ghost pulse and Vex block objects, the squad groups, the clouds' members and the firing areas.
- The squads that run does not show change (`sq_s_cloud3` and its support, `sq_n_cloud2_support1` and `_support2`, the first gate's second and infinite supports, the infinite supports of gates 2 to 4 and the anchors of gates 3 and 5).
- Checkpoints and rewards: not in the rows.

## Running it

```sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch5.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
```

The compile tests need only BullShcript; the replays skip, saying so, without `D1_BUNDLES_DIR`.

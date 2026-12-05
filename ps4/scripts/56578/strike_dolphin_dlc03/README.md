<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# strike_dolphin_dlc03: the project's own The Will of Crota script (build 56578)

BullShcript source for the strike The Will of Crota (world `strike_dolphin_dlc03`; activity 561 and the weekly, nightfall and playlist strike activities that name the same world). It is **ours**: written for this
project from the rows of the content export (the live capture, Xbox 360, build 51539, of the original world of this strike, `cosmo_portal_2`, is applied by analogy, see below). It is not
Bungie's script and nothing here is copied from the restored scripts. There is no restored script for this world: the
activity host starts it with its own start-only stub (the 'start-only stub; the scripts do not drive the lifetime' path in `tools/script-host`). It is the strike's own folder: load it
with `D1_SCRIPTS_DIR_FOR=strike_dolphin_dlc03=<this folder>`.

Offline results only: the replay below is a unit test on the content export, with no emulator, no
client and no player. Nothing here says the strike works in game.

## Layout

| Path | What it is |
|---|---|
| `es/strike_dolphin_dlc03/strike_dolphin_dlc03.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/strike_dolphin_dlc03/strike_dolphin_dlc03/strike_dolphin_dlc03_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/strike_dolphin_dlc03/strike_dolphin_dlc03/enc_*.es`, `strike_*.es` | one file per encounter bundle, named for its bundle (squads, objects, the encounter's flow) |
| `es/strike_dolphin_dlc03/*.esu` | small classes for rows that come in groups (the phase objective and its variants) |

## The binder is written from the rows

The world's own group (`0xf29221f5` (a group of 20 rows; its name was not found among the names tried)) holds the lifetime, the lifetime
timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`. No script of this folder is its script.
The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle
0xf29221f5`. Nothing about the binder is stored in this repository, and no restored file is needed to
load this folder (the shared binders of `D1_SCRIPTS_DIR` are not required, but harmless when set).

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **capture** = a live capture:
the live capture (Xbox 360, build 51539) of the **original** world of this strike, `cosmo_portal_2`, is applied here by analogy and is labelled _capture of the original world, applied by analogy_ (the Taken King rework may differ). Nothing is captured of this reworked world itself; **ours** = an arrangement we
chose; **inferred** = a reading of ours with the way to confirm it; **open value** = a number that no row
or source gives, a placeholder of ours.

**The order is the number in the phase rows' names; the original world's capture agrees with it where it has a counterpart (analogy only).** The nine phase rows are `phase00` to `phase07` and `phase03_trans`; the order is the number in their names, and what each holds agrees with the project's own `cosmo_portal_2` script (the same objective names `obj_r1_s2_strike2_phase0N_mM`, dome C's central console, the scan codes, the dialogue volumes, the awakening volume), which is read as an analogy and never as a capture of this world; the live capture of the original world (`cosmo_portal_2`) is the same kind of analogy. `phase03_trans` has no number to place it by: it holds a player trigger with no volume row (`pt_array`) and a location row `array`, so it is read as the transition at the array and placed **after `phase03`**, whose second objective goes to the same location. Placing it before `phase03` is not excluded by the rows, and the original world has no counterpart of it in its capture, so its place is still unconfirmed. The title is the activity table's ("The Will of Crota", the same title as `cosmo_portal_2`'s), not ours.

**No community source was consulted.** The brief for this script named no mechanic from the community and no page was read, so no mechanic or number is cited to the community. Every flow
below is read from row names and is labelled ours or inferred. A reviewer with the
D1 pages can compare the flows with the strike as it was played; where they differ, the pages win.

## Bundle names

Every group id of the export is the FNV-1 of a file name. Candidate names were hashed against the
export's 49 bundle hashes; 28 match a name (the patterns tried and the hit rate are below), and the rest (ambient, public-event and object bundles, the empty ones and one audio bundle at most) hold neither a phase row nor an encounter of the strike. Six are the strike's own:

| Bundle | Group id | What it holds |
|---|---|---|
| `strike_dolphin_dlc03` | `0xb70dc6f3` | the nine phase rows (type 60), their objectives, triggers and volumes (110 rows) |
| `enc_dolphin_dome_c_dlc03` | `0x7c0c3adf` | dome C: the Fallen ground floor, the majors, the dropships and drop squads, the Hive of the array, the trash and the basement's Hive (395 rows) |
| `enc_dolphin_dome_hive_dlc03` | `0xf4ebf7bc` | the Hive dome: the ground, the hillside, the Fallen of the hill, the witch with five doppelgangers, the adds' waves and the last boss (569 rows) |
| `enc_dolphin_array_dlc03` | `0x40852929` | the array (slice set 0): two Fallen overwatch squads, two Hive brawl squads and the Hive interior (21 rows) |
| `strike_dolphin_boss_chest` | `0x78f5fe34` | the boss chest: one object row (not scripted) |
| `strike_dolphin_audio` | `0x617e690d` | dialogue and audio sequences (12 rows, not scripted) |

The encounters are named `enc_dolphin_<region>_dlc03` (the strike's short name, then the region, then the DLC tag: the pattern of the Taken King strikes of #511 with the short name first), the phase bundle is the world's own name `strike_dolphin_dlc03`, the audio bundle `strike_dolphin_audio` (short name only) and the chest `strike_dolphin_boss_chest`. The #506 scripts' `<world>_activity` pattern hit none. Hit rate for the strike's own bundles: 6 of 6 once the pattern was found (the standard patterns missed the encounters because of the infix); 28 of the 49 bundles have a name in all. Each encounter bundle sits in the slice set of the region its name carries (array 0, dome C 72, Hive dome 80: `dome_c` and `dome_hive` are the FNV-1 of the names whose hashes the export gives as the regions of slice sets 72 and 80, as in `cosmo_portal_2`), which is the check that the match is not a hash coincidence. the other bundles of the export are the public-space and ambient bundles of the slice sets this world shares with other strikes (their `enc_<region>_amb1`, `_loot` and `_materials` bundles and the unnamed encounters of regions this strike's phases never name); that reading is not checked bundle by bundle.

## Phase to encounter mapping

Order is the number in the phase rows' names, the transition phase excepted (above); the live capture of the original world (`cosmo_portal_2`, Xbox 360, build 51539) agrees with the order by analogy only. Which squads belong to which phase of dome C is ours, set by analogy with `cosmo_portal_2` (the encounter of this world has other squads, so the assignment is not copied).

| # | Phase row | Region (slice set) | Encounter bundle | The phase |
|---|---|---|---|---|
| 1 | `phase00` | `dry_sea` (88) | none | goto dome C (volume) |
| 2 | `phase01` | `dome_c` (72) | `enc_dolphin_dome_c_dlc03` | the ground floor's Fallen in four rounds, then the party upstairs and at the central console |
| 3 | `phase02` | `dome_c` (72) | `enc_dolphin_dome_c_dlc03` | the scan codes, the door, the phase-two squads, then the two majors |
| 4 | `phase03` | `dome_c` (72) | `enc_dolphin_dome_c_dlc03` | the three Fallen dropships' drop squads, the Hive of the array at its volume, then a goto bound to the `array` location |
| 5 | `phase03_trans` | `array` (0) | `enc_dolphin_array_dlc03` | the array's squads at the spawn volume; the player trigger bound to the `array` location |
| 6 | `phase04` | `dome_c` (72) | `enc_dolphin_dome_c_dlc03` | the last squad, the Hive and Fallen trash at the two trash volumes, the basement's Hive, then the way to the dome |
| 7 | `phase05` | `dome_hive` (80) | `enc_dolphin_dome_hive_dlc03` | the ground Hive, the Fallen of the hill and the hillside at their volumes |
| 8 | `phase06` | `dome_hive` (80) | `enc_dolphin_dome_hive_dlc03` | the witch, five doppelganger rounds with the adds' waves, the last boss |
| 9 | `phase07` | `dome_hive` (80) | none | `set_activity_complete()`; the lifetime's `end_game(30)` |

Regions: the start is `dry_sea` (slice set 88), a reading of ours by the analogy of `cosmo_portal_2` (whose capture put the party there): `phase00`'s objective goes to dome C. The activity table's own start for this world is a stand-in (the first private slice set, `array`, 0), which is the region of `phase03_trans` here; the start here replaces it and has not been checked. `phase03_trans` plays in the array because its location row is the array (inferred); `phase04` plays in dome C (inferred: its trash volumes are in dome C's bundle), so a run that follows the order here leaves dome C for the array and comes back: whether `phase03_trans` really sits between `phase03` and `phase04` is **open**. A second open point from the capture of the original world (analogy only): there `phase04`'s objective is active in the array (slice set 0) and the party then goes to the Hive dome (80), not back to dome C (72), so `phase04` here playing in dome C is **open**, and is likely to be the array or a transit to 80.

Replay (script seconds, from the test): `phase00` begins at 0 s, `phase01` 23, `phase02` 192, `phase03` 298, `phase03_trans` 463, `phase04` 505, `phase05` 690, `phase06` 974, `phase07` 1254, `activity_complete` at about 1257 s with 65 assists; nearly all
of it assist waits (20 s each) where a player would be the real wait.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective*.esu`, `*_goto*.esu`). Open value, placeholder of ours.
- 30 s: how long a boss's `is_alive()` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
- 3 s: the pause before the last phase completes the activity. Ours.
- `end_game(30)`: follows the restored scripts' usage, unverified (the label of the #506 scripts, e.g. cosmo_portal_2, which this folder follows; the restored scripts were not read for this folder).
- Test budgets (assist 20 s, 7200 s limit) are ours.
- The order of the squads within a phase and which squads belong to which phase: ours (the rows say neither).
- No hard wipe is armed (`@hard_wipe()` appears nowhere): retail's flags for this strike are unknown, and a
  phase without the decorator is never wiped.
- Which of the Hive and Fallen sets stands where in dome C is ours (the rows say neither): the basement's Hive is placed with `phase04`, the array's Hive with `phase03`.
- The witch's rounds: which squads come with which doppelganger, and the three waves of adds with the rounds (round 1, 3 and 5) and the thralls with round 4, are ours.

## Not written (open items)

- The Fallen dropships' flight (pilots, enter and exit control-point sets) and the Hive ship's commands; the lasers' and blocking grids' behaviour and nutblocks; the shrieker spawn objects; the pheromone and tendril clouds; the ammo drops.
- The squad groups (the rows list no children), the AI objectives (`obj_*` rows of type objective, the witch intro, battle and doppelganger ones among them), the firing areas, the kill volumes, the Ghost prefabs (`pf_strike_ghost01`, `pf_strike_ghost02`) and the scan the first objective of `phase01` points at (an object import and a nav point).
- The phases' action points and nav points, the dialogue prefab of `phase04` (`pf_md_020_30`) and the dialogue triggers of the audio bundle, the flame sequences, the boss's invincibility and debuff-removal hop-ons, the Hive lock and arena door controller objects, the reinforcement timer, the skiff's four commands, the teleport.
- The boss chest bundle; the countdown-like encounter bindings and objective imports (row type 61) of `phase01` and `phase04`.
- Whether `phase03_trans` sits where it does and where `phase04` plays (above), and whether the strike starts in the dry sea.

## Run it

```sh
node --test test/strikes_last3.test.mjs     # in tools/script-host; the replay needs D1_BUNDLES_DIR
```

`D1_BUNDLES_DIR` is the content export folder holding `strike_dolphin_dlc03.json`. The test compiles the folder (no
errors), checks that every declared member is a row of its bundle with the row's type (334 members), then
replays from phase 0 with an assist of 20 s and expects the 9 phases once each, in order,
`activity_complete` and `ended`, no failed thread, no "is not a row" log line (0 in this replay) and every assist logged (65 in this replay). The same test file runs the other
other two strikes of the batch (`strike_oyster`, `strike_lobster`).

In the lab, the sidecar knob `D1_SCRIPTS_DIR_FOR=strike_dolphin_dlc03=<this folder>` (one world per run, set in the profile's `[sidecar]` section; the lab's extra-settings list is itself split on `;`, so pass one entry) and
`D1_AH_SCRIPTS_ASSIST=15` run the strike's own scripts for activity 561, the same way King's Fall and the Vault of
Glass are loaded; no profile knob names it. Whether it runs in game has not been tried.

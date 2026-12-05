<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# strike_starfish: the project's own Sepiks Perfected script (build 56578)

BullShcript source for the strike Sepiks Perfected (world `strike_starfish`; activity 91 and the weekly, nightfall and playlist strike activities that name the same world). It is **ours**: written for this
project from the rows of the content export, with no live capture of this strike behind it (there is none). It is not
Bungie's script and nothing here is copied from the restored scripts. There is no restored script for this world: the
activity host starts it with its own start-only stub (the 'start-only stub; the scripts do not drive the lifetime' path in `tools/script-host`). It is the strike's own folder: load it
with `D1_SCRIPTS_DIR_FOR=strike_starfish=<this folder>`.

Offline results only: the replay below is a unit test on the content export, with no emulator, no
client and no player. Nothing here says the strike works in game.

## Layout

| Path | What it is |
|---|---|
| `es/strike_starfish/strike_starfish.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/strike_starfish/strike_starfish/strike_starfish_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/strike_starfish/strike_starfish/enc_*.es`, `strike_*.es` | one file per encounter bundle, named for its bundle (squads, objects, the encounter's flow) |
| `es/strike_starfish/*.esu` | small classes for rows that come in groups (the phase objective and its variants) |

## The binder is written from the rows

The world's own group (`0xf29221f5` (a group of 20 rows; its name was not found among the names tried)) holds the lifetime, the lifetime
timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`. No script of this folder is its script.
The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle
0xf29221f5`. Nothing about the binder is stored in this repository, and no restored file is needed to
load this folder (the shared binders of `D1_SCRIPTS_DIR` are not required, but harmless when set).

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **capture** = a live capture:
**none of this folder's content is labelled capture, because there is no live capture of this world**; **ours** = an arrangement we
chose; **inferred** = a reading of ours with the way to confirm it; **open value** = a number that no row
or source gives, a placeholder of ours.

**The order is from row names only.** The eight phase rows are `phase00` to `phase07` and the order is their number. What each holds fixes its place: `phase00` goes from the rocket yard to the blast furnace (its volume is `tv_rocketyard_to_blast01`), `phase01` and `phase02` hold the refinery's triggers and an alarm, `phase04` has the ship-entry volume `tv_d9_ship_entry`, `phase05` the hangar door and the guards, `phase06` the boss kill objective and `phase07` only an objective. Which region and encounter each plays in (below) is read from those names and is **inferred**.

**No community source was consulted.** The brief for this script named no mechanic from the community and no page was read, so no mechanic or number is cited to the community. Every flow
below is read from row names and is labelled ours or inferred. A reviewer with the
D1 pages can compare the flows with the strike as it was played; where they differ, the pages win.

## Bundle names

Every group id of the export is the FNV-1 of a file name. Candidate names were hashed against the
export's 52 bundle hashes; 11 match a name (the patterns tried and the hit rate are below), and the rest (ambient, public-event and object bundles, the empty ones and one audio bundle at most) hold neither a phase row nor an encounter of the strike. Five are the strike's own:

| Bundle | Group id | What it holds |
|---|---|---|
| `strike_starfish` | `0xaf096108` | the eight phase rows (type 60), their objectives, triggers and volumes (110 rows) |
| `enc_refinery_starfish` | `0xb7d71df3` | the refinery: the playfight, the trash and the objective's rounds, with their Hive variants (696 rows) |
| `enc_blast_starfish` | `0xe7a4c0c5` | the blast furnace: the ground Fallen, the shanks and the tank, with their Hive variants (366 rows) |
| `enc_ship_starfish` | `0x7e83354d` | the ship: the guards and the servitor boss fight with the three cannons (176 rows) |
| `strike_starfish_audio` | `0x85ecd423` | dialogue and audio sequences (44 rows, not scripted) |

The encounters are named `enc_<region>_<strike suffix>` (`enc_refinery_starfish`), the pattern of the first #506 strikes without the number, and the phase and audio bundles are `strike_<suffix>` and `strike_<suffix>_audio`. Hit rate for the strike's own bundles: 5 of 5 (the #506 scripts' `<world>_activity` pattern hit none); all names tried hit 11 of 52 bundles (the rest are the public-space bundles of the slice sets this world shares with its group, with names not found). Each encounter bundle sits in the slice set of the region its name carries (refinery 104, blast 0, ship 120), which is the check that the match is not a hash coincidence.

## Phase to encounter mapping

Order is the number in the phase rows' names (there is no capture to check it against). The region and encounter of each phase is inferred from what its rows are named.

| # | Phase row | Region (slice set) | Encounter bundle | The phase |
|---|---|---|---|---|
| 1 | `phase00` | `rocketyard` (112) | none | goto the blast furnace (`rocketyard_to_blast`) |
| 2 | `phase01` | `refinery` (104) | `enc_refinery_starfish` | goto the refinery, then the trash and the playfight, to the central volume |
| 3 | `phase02` | `refinery` (104) | `enc_refinery_starfish` | the alarm: three Fallen rounds with the captain major, then the Hive and the suppressors |
| 4 | `phase03` | `blast` (0) | none | goto the blast furnace (its volume) |
| 5 | `phase04` | `blast` (0) | `enc_blast_starfish` | eliminate the Fallen (ground, shanks, tank) with the door object, to the ship entry volume |
| 6 | `phase05` | `ship` (120) | `enc_ship_starfish` | goto the ship, kill the guards at the hangar door |
| 7 | `phase06` | `ship` (120) | `enc_ship_starfish` | the servitor boss fight and the three cannons |
| 8 | `phase07` | `ship` (120) | none | the closing objective; `set_activity_complete()`; the lifetime's `end_game(30)` |

Regions: the start is `rocketyard`, a reading of ours: the compiler wants the start slice to be the slice of the first phase, and `phase00` goes from the rocket yard to the blast furnace. The activity table's own start for this world is a stand-in (the first private slice set, `blast`), which is the region of `phase03` and `phase04` here; the start here replaces it and has not been checked. That the refinery's phases (`phase01`, `phase02`) come before the blast furnace's (`phase03`, `phase04`) although `phase00` goes to the blast furnace is the order of the numbers and is **inferred**: the alternative reading (the refinery's triggers are the later phases) is not excluded by the rows.

Replay (script seconds, from the test): `phase00` begins at 0 s, `phase01` 23, `phase02` 132, `phase03` 241, `phase04` 263, `phase05` 368, `phase06` 413, `phase07` 497, `activity_complete` at about 502 s with 25 assists; nearly all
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
- Which variant of each fight a run gets: the refinery's and the blast furnace's squads exist twice (`_althive` for the Hive standing in), with no rule picking one. The plain set is placed, ours.

## Not written (open items)

- The `_althive` variants of the refinery and the blast furnace (including three ogres and their dropships at the blast furnace) and their objective rows (`obj_*_althive`).
- The laser webs, the ghost scan cage, the Hive objects (95 in the refinery, 80 at the blast furnace), bone traps, tendril clouds, the seven seraph turrets and the interact turret, the ammo drops.
- The doors (devices) of the refinery and the hangar, the cheese-test monitors and volumes, the servitor's shield and invulnerability hop-ons, the soul effects, the boss teleport points, the kill volumes.
- The squad groups (the rows list no children), the AI objectives, the firing areas, the phase's `ap_*` action points, the phase's dialogue triggers (`pt_play_s01_*`, `pt_s01_xx40`) and the dialogue lines `m02_x20` to `m02_x60`.
- The countdown's encounter binding of `phase02` (row type 61).
- Which region the refinery and blast phases play in (above).

## Run it

```sh
node --test test/strikes_ttk_b.test.mjs     # in tools/script-host; the replay needs D1_BUNDLES_DIR
```

`D1_BUNDLES_DIR` is the content export folder holding `strike_starfish.json`. The test compiles the folder (no
errors), checks that every declared member is a row of its bundle with the row's type (131 members), then
replays from phase 0 with an assist of 20 s and expects the 8 phases once each, in order,
`activity_complete` and `ended`, no failed thread, no "is not a row" log line (0 in this replay) and every assist logged (25 in this replay). The same test file runs the other
three strikes of the batch (`strike_tracker`, `strike_oath`, `strike_turtle_dlc03`).

In the lab, the sidecar knob `D1_SCRIPTS_DIR_FOR=strike_starfish=<this folder>` (one world per run, set in the profile's `[sidecar]` section; the lab's extra-settings list is itself split on `;`, so pass one entry) and
`D1_AH_SCRIPTS_ASSIST=15` run the strike's own scripts for activity 91, the same way King's Fall and the Vault of
Glass are loaded; no profile knob names it. Whether it runs in game has not been tried.

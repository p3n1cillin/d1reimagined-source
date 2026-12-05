<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# strike_pandora: the project's own The Sunless Cell script (build 56578)

BullShcript source for the strike The Sunless Cell (world `strike_pandora`; activity 73 and the weekly and
nightfall strike activities that name the same world). It is **ours**: written for this project from the rows
of the content export. It is not Bungie's script and nothing here is copied from the restored scripts (their
`strike_pandora` is a start-only stub that names the world and its start slice and nothing else). It is the
strike's own folder: load it with `D1_SCRIPTS_DIR_FOR=strike_pandora=<this folder>`. It is written the way
the four strikes of `cosmo_portal_2`, `mars_portal_1`, `mars_portal_2` and `venus_portal_2` were (see
`cosmo_portal_2/README.md` for the method).

Offline results only: the replay below is a unit test on the content export, with no emulator, no client and
no player. Nothing here says the strike works in game.

**The phase order, the start slice and the slice of each phase are from a live capture** (Xbox 360, build 51539) of
this same world, label `capture`; it is one run, so it gives an order and the slices the party moved through, not
timings or constants. Everything else (the flow inside a phase, which squads belong to which phase) is read from row
names and is labelled **ours** or **inferred**. An earlier version of this folder had the order from row names only;
where the capture disagreed, the capture won.

## Layout

| Path | What it is |
|---|---|
| `es/strike_pandora/strike_pandora.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/strike_pandora/strike_pandora/strike_pandora_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/strike_pandora/strike_pandora/enc_*_pandora.es` | one file per encounter bundle (squads, the encounter's flow) |
| `es/strike_pandora/*.esu` | small classes for rows that come in groups (the phase objective and its variants, the two-part interaction) |

## The binder is written from the rows

The world's own group (`0xf29221f5`, shared by the three Dreadnaught strikes) holds the lifetime, the
lifetime timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`. No script of this folder is its
script. The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle
0xf29221f5`. No restored file is needed to load this folder.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, a count); **capture** = the live capture
(Xbox 360, build 51539) of this same world, one run: it is used for the phase order, the start slice and the
slice of each phase, and for nothing else (no timing is taken from it); **ours** = an arrangement we chose; **inferred**
= a reading of ours with the way to confirm it; **open value** = a number that no row or source gives, a
placeholder of ours.

**No community source was consulted.** Every flow below is read from row names and labelled ours or
inferred. A reviewer with the D1 pages can compare the flows with the strike as it was played; where they
differ, the pages win.

## Bundle names

Every group id of the export is the FNV-1 of a file name. Candidate names were hashed against the export's
40 bundle hashes: 15 match a name (`strike_pandora`, `strike_pandora_audio`, `public_common` and the ambient
`enc_<region>_amb` layers of six regions, three of them with their `_loot` and `_materials` bundles). The pattern of the
Moon strike (`strike_<name>_<region>`) does **not** match here, nor do `enc_<region>_<name>`,
`<region>_<name>` or any three- or four-token `enc_`/`strike_` combination of the words of the rows (a search of some
millions of candidates found only three hits, which at this list size are coincidences and are not used). The strike's own encounter bundles are therefore written
by their group id, and their file names are ours:

| Bundle | Group id | Slice set (region) | What it holds |
|---|---|---|---|
| `strike_pandora` | `0x458998cb` | all | the eight phase rows (type 60), their objectives, triggers and locations |
| `enc_block_pandora` (name not found) | `0x62f33e56` | 0 (`block`) | the start: Hive thrall, trooper and wizard squads, four volumes (127 rows) |
| `enc_tower_pandora` (name not found) | `0x36befb56` | 136 (`tower`) | the tower: fodder, shriekers, cutters, wizards, the door guards, the after-door squads (261 rows) |
| `enc_cell_pandora` (name not found) | `0xc6b5b997` | 24 (`cell`) | the cell: guards, shriekers, the bridge, the blademasters, the boss and its adds (164 rows) |
| `strike_pandora_audio` | `0x822c64ec` | all | dialogue and audio sequences (not scripted) |

The regions are the FNV-1 of `block`, `tower` and `cell`, the names of the phase bundle's location rows and
of slice sets 0, 136 and 24. The remaining bundles are the ambient layers shared by the three Dreadnaught
strikes (the ring-of-blood and blight encounters of slice set 72, the breach and
wall layers, the hold, deck and shroud layers), the world binder and object bundles; they are the public or
ambient layers other scripts own and are not scripted here.

## Phase order

The bundle lists the phases in no order and their names carry no numbers. The order is `capture` (Xbox 360, build 51539, this same
world): the party starts in the public slice set 152 (its region name was not found, so the script writes its region
hash `0x7DB16DB9`) and moves 152, 0 (`block`), 136 (`tower`), 24 (`cell`). The objectives seen going active, in order, are
`pf_objective_block` (in 152, done on entering 0), the tower goto, `pf_obj_open_door` then `pf_obj_cleanup`,
`pf_obj_crypt_keepers`, the cell goto, the cell intro, the boss objective and then `pf_generic_kill_watcher`. So
`pandora_tower_open_cell_phase` comes **before** `pandora_tower_defeat_taken_phase` (the earlier version of this folder had
them the other way round, from row names). A goto objective is active in the slice before its destination and is done by a trigger volume in the destination, so a goto phase plays in the slice it leaves.

| # | Phase row | Region (slice set) | Encounter bundle | The phase |
|---|---|---|---|---|
| 1 | `pandora_block_goto_phase` | `0x7DB16DB9` (152, public) | `enc_block_pandora` | the Hive at the start; a goto bound to the `block` location, done on entering slice 0 |
| 2 | `pandora_tower_goto_phase` | `block` (0) | none | a goto bound to the `tower` location |
| 3 | `pandora_tower_open_cell_phase` | `tower` (136) | `enc_tower_pandora` | the two-part interaction, the door guards, the after-door squads and the sweepers |
| 4 | `pandora_tower_defeat_taken_phase` | `tower` (136) | `enc_tower_pandora` | the tower's fodder, shriekers, balconies, wizards and terrace |
| 5 | `pandora_cell_goto_phase` | `tower` (136) | none | a goto bound to the `cell` location |
| 6 | `pandora_cell_intro_phase` | `cell` (24) | `enc_cell_pandora` | the guards in three rounds, the bridge and the blademasters |
| 7 | `pandora_cell_boss_phase` | `cell` (24) | `enc_cell_pandora` | the descent into the pit, the boss and its adds |
| 8 | `pandora_cell_post_boss_phase` | `cell` (24) | none | `set_activity_complete()`; the lifetime's `end_game(30)` |

Regions: the order and the slice sequence are `capture`; the slice of each goto phase (152, 0, 136) follows from the goto
rule above and is **inferred** where the capture does not show it directly. Open: the start squads of
`enc_block_pandora` (a bundle of slice set 0) are fought here while the first phase is still in 152.

Replay (script seconds, from the test): `pandora_tower_goto_phase` begins at 211 s,
`pandora_tower_open_cell_phase` 234, `pandora_tower_defeat_taken_phase` 321, `pandora_cell_goto_phase` 444,
`pandora_cell_intro_phase` 467, `pandora_cell_boss_phase` 711, `pandora_cell_post_boss_phase` 796,
`activity_complete` at about 799 s with 39 assists; nearly all of it assist waits (20 s each) where a player
would be the real wait. 174 declared members, every one a row of its bundle with the row's type; no member
is "not a row".

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective.esu`, `*_goto.esu`,
  `*_goto_area.esu`). Open value, placeholder of ours.
- 30 s: how long a boss's `is_alive()` is waited on before its death is. Ours (the cell's boss has no actor
  row and is waited on as a squad).
- 3 s: the pause before the last phase completes the activity. Ours.
- `end_game(30)`: follows the restored scripts' usage, unverified (the label of the #506 scripts, e.g.
  `cosmo_portal_2`, which this folder follows; the restored scripts were not read for this folder).
- Test budgets (assist 20 s, 7200 s limit) are ours.
- The squads of each round and their order, which squad answers which volume, and which of the Hive and
  `_taken` variants the strike plays (the Hive ones are placed): ours (the rows say none of it).
- No hard wipe is armed (`@hard_wipe()` appears nowhere): retail's flags for this strike are unknown.

## Not written (open items)

- The `_taken` variants of the squads, the blight and polyp prefabs, the Taken mines and fx objects, the
  transmat countdown prefabs, the thrall spawn machines, the ammo crates.
- The squad groups (`sg_*`: the rows list no children), the firing areas and their sets, the kill volumes.
- The tower's scanners (`scan_left`, `scan_right`, their devices) and cutters; the two-part interaction uses
  the phase bundle's own two objects (`pf_multi_interact_tower._objects`) and leaves its four object filters
  declared and unused.
- `pandora_tower_open_cell_phase`'s objectives `pf_obj_open_door` and `pf_obj_cleanup` are announced and
  finished around the flows described above; what they ask beyond that is our reading.
- The cell's `pf_generic_kill_watcher` is read as the boss itself; the Watcher is not identified.
- `sv_spawn_override_*` volumes, the navigation row, the HUD (`css.hud`) and the audio bundle.

## Run it

```sh
node --test test/strikes_ttk_a.test.mjs     # in tools/script-host; the replay needs D1_BUNDLES_DIR
```

`D1_BUNDLES_DIR` is the content export folder holding `strike_pandora.json`. The test compiles the folder (no
errors), checks that every declared member is a row of its bundle with the row's type, then replays from
phase 0 with an assist of 20 s and expects the eight phases once each, in order, `activity_complete` and
`ended`, no failed thread and every assist logged. The same test file runs the other three strikes
(`strike_reliquary`, `strike_overlord`, `strike_kingpin`).

In the lab, the sidecar knob `D1_SCRIPTS_DIR_FOR=strike_pandora=<this folder>` (one world per run, set in the
profile's `[sidecar]` section) and `D1_AH_SCRIPTS_ASSIST=15` run the strike's own scripts for activity 73.

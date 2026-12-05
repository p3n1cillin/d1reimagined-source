<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# strike_kingpin: the project's own Blighted Chalice script (build 56578)

BullShcript source for the strike Blighted Chalice (world `strike_kingpin`; activity 87 and the strike
activities that name the same world). It is **ours**: written for this project from the rows of the content
export. It is not Bungie's script and nothing here is copied from the restored scripts (their
`strike_kingpin` is a start-only stub that names the world and its start slice and nothing else). It is the
strike's own folder: load it with `D1_SCRIPTS_DIR_FOR=strike_kingpin=<this folder>`. It is written the way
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
| `es/strike_kingpin/strike_kingpin.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/strike_kingpin/strike_kingpin/strike_kingpin_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/strike_kingpin/strike_kingpin/strike_kingpin_<region>.es` | one file per encounter bundle (squads, the encounter's flow) |
| `es/strike_kingpin/*.esu` | small classes for rows that come in groups (the phase objective and its variants, the beacon) |

## The binder is written from the rows

The world's own group (`0x4786c0e0`, the FNV-1 of `story_common`) holds the lifetime, the lifetime timer,
the scoreboard, `players[0..15]` and `hard_wipe_globals`. No script of this folder is its script. The script
host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle
0x4786c0e0`. No restored file is needed to load this folder.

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
31 bundle hashes: 19 match a name. This world follows the pattern `strike_<name>_<region>` for its own
encounter bundles, and each sits in the slice set of the region its name carries, which is the check that
the match is not a hash coincidence (a hit on a list this size can be one):

| Bundle | Group id | Slice set (region) | What it holds |
|---|---|---|---|
| `strike_kingpin` | `0xb7311968` | all | the eight phase rows (type 60), their objectives, triggers and locations |
| `strike_kingpin_lowercitadel` | `0x6795a4ee` | 40 (`lowercitadel`) | Taken and Hive squads, two Fallen dropship prefabs, five blight prefabs (83 rows) |
| `strike_kingpin_wisdom` | `0xfd4a8ee2` | 104 (`wisdom`) | the Hall of Wisdom: Taken and Hive squads, twenty-four blight polyp prefabs (208 rows) |
| `strike_kingpin_wormway` | `0xa773c623` | 112 (`wormway`) | thralls, the Cabal, the goliath, the harvesters, the knight boss, turret and lock prefabs (329 rows) |
| `strike_kingpin_reactor` | `0x41a5545b` | 72 (`reactor`) | the outer squads, the boss and his skivers, the miasma prefab (255 rows) |
| `strike_kingpin_audio` | `0x0234f6c3` | all | dialogue and audio sequences (not scripted) |

The other matches are `public_common`, `story_common` (the world group) and the ambient
`enc_<region>_amb1` layers with the `_loot` and `_materials` bundles of the moon base, accelerator,
hellmouth, strength and upper citadel regions, which other scripts own. The regions are the FNV-1 of
`launchtubes` (the activity table's start slice, 24), `lowercitadel`, `wisdom`, `wormway` and `reactor`, the
names of the phase bundle's location rows and of the slice sets' region hashes. Twelve bundles
are unnamed: eight hold no rows or one row, three are the shared public-event layers of the accelerator, the
Hellmouth and the Moon base (`pf_event_*`, 304 to 376 rows), and one is the launch tubes' own bundle
(`0x43f9e8c3`, 167 rows, slice set 24), which no phase names; none is scripted.

## Phase order

The bundle lists the phases in no order and their names carry no numbers. The order and the slices are `capture`
(Xbox 360, build 51539, this same world) except the order of the two wormway phases: the party starts in the wormway, slice set
112 (a private slice set with no public host) and moves 112, 40 (`lowercitadel`), 104 (`wisdom`), 72 (`reactor`); slice set
24, the launch tubes, is not visited. The earlier version of this folder started in the launch tubes with the wormway in
the middle, from row names. In the wormway the only objective seen going active is `pf_obj_goto_wormway_exit`
(`locked_wormway_phase`, first), so `scan_wormway_phase` is placed second: that order of the two is **inferred**, the
capture does not settle it. Then `goto_lowercitadel` with `pf_obj_fight_taken` in 40, `goto_wisdom` with
`pf_obj_fight_taken` in 104, `goto_reactor` and `pf_obj_goto_boss` in 72, and `pf_destroy_blight` then `pf_kill_boss`.

| # | Phase row | Region (slice set) | Encounter bundle | The phase |
|---|---|---|---|---|
| 1 | `locked_wormway_phase` | `wormway` (112) | `strike_kingpin_wormway` | the knight boss, then a goto ending in its volume |
| 2 | `scan_wormway_phase` | `wormway` (112) | `strike_kingpin_wormway` | the beacon, the scan, the Cabal, the goliath |
| 3 | `goto_lowercitadel_phase` | `lowercitadel` (40) | `strike_kingpin_lowercitadel` | a goto bound to the `lowercitadel` location, then the fight with the Taken, ending in its volume |
| 4 | `goto_wisdom_phase` | `wisdom` (104) | `strike_kingpin_wisdom` | a goto bound to the `wisdom` location, then the fight (three volumes), ending in its volume |
| 5 | `goto_reactor_phase` | `reactor` (72) | none | a goto bound to the `reactor` location |
| 6 | `outer_reactor_phase` | `reactor` (72) | `strike_kingpin_reactor` | the outer beasts, rings and trolls; a goto ending in its volume |
| 7 | `boss_reactor_phase` | `reactor` (72) | `strike_kingpin_reactor` | the worshipers (destroy the blight), then the boss and his skivers |
| 8 | `end_reactor_phase` | `reactor` (72) | none | `set_activity_complete()`; the lifetime's `end_game(30)` |

Regions: the start (`wormway`, 112) and the slice sequence are `capture`. Open: which fights of the wormway belong to
which of its two phases. With the exit phase first, the knight boss (which the earlier reading put in the exit phase
because the boss belongs near the exit) is now fought before the beacon, scan, Cabal and goliath of the other phase; that
arrangement is ours and nothing confirms it.

Replay (script seconds, from the test): `scan_wormway_phase` begins at 65 s, `goto_lowercitadel_phase` 307,
`goto_wisdom_phase` 432, `goto_reactor_phase` 597, `outer_reactor_phase` 620, `boss_reactor_phase` 723,
`end_reactor_phase` 790, `activity_complete` at about 793 s with 38 assists; nearly all of it assist waits
(20 s each) where a player would be the real wait. 162 declared members, every one a row of its bundle with
the row's type; no member is "not a row".

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective.esu`, `*_goto.esu`,
  `*_goto_area.esu`). Open value, placeholder of ours.
- 30 s: how long a boss's `is_alive()` is waited on before its death is. Ours.
- 3 s: the pause before the last phase completes the activity. Ours.
- `end_game(30)`: follows the restored scripts' usage, unverified (the label of the #506 scripts, e.g.
  `cosmo_portal_2`, which this folder follows; the restored scripts were not read for this folder).
- Test budgets (assist 20 s, 7200 s limit) are ours.
- The squads of each wave and their order, which squads answer which objective, and that the Taken squads
  are the ones placed (the Hive twins `sq_hive*` are not): ours (the rows say none of it).
- That the wormway's boss (`sq_boss`, a knight, volume `pt_boss_intro`) belongs to the locked-wormway phase,
  and that the beacon's interaction is with the interact zone object: inferred from names.
- No hard wipe is armed (`@hard_wipe()` appears nowhere): retail's flags for this strike are unknown.

## Not written (open items)

- The Hive twins of the lower citadel's, the Hall of Wisdom's and the reactor's squads and their objectives
  (`obj_hive_*`); the blight and polyp prefabs, the Fallen dropship prefabs and their pilots, the miasma
  prefab, the six capacitors, the cabal turret and transmat prefabs, the locks and keys.
- `pt_outer_goop` of the reactor bundle (a player trigger with no volume row).
- The squad groups, the firing areas and their sets, the spawn machines of the floor and ceiling thralls, the
  cheese guards of the wormway (read as protection against skipping the fight), the kill volumes and the
  Taken effect objects.
- The objectives' own nav points, the HUD and the audio bundle.

## Run it

```sh
node --test test/strikes_ttk_a.test.mjs     # in tools/script-host; the replay needs D1_BUNDLES_DIR
```

`D1_BUNDLES_DIR` is the content export folder holding `strike_kingpin.json`. The test compiles the folder
(no errors), checks that every declared member is a row of its bundle with the row's type, then replays from
phase 0 with an assist of 20 s and expects the eight phases once each, in order, `activity_complete` and
`ended`, no failed thread and every assist logged. The same test file runs the other three strikes
(`strike_pandora`, `strike_reliquary`, `strike_overlord`).

In the lab, the sidecar knob `D1_SCRIPTS_DIR_FOR=strike_kingpin=<this folder>` (one world per run, set in the
profile's `[sidecar]` section) and `D1_AH_SCRIPTS_ASSIST=15` run the strike's own scripts for activity 87.

<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# strike_tracker: the project's own Echo Chamber script (build 56578)

BullShcript source for the strike Echo Chamber (world `strike_tracker`; activity 89 and the weekly, nightfall and playlist strike activities that name the same world). It is **ours**: written for this
project from the rows of the content export, with its phase order, start slice and phase slices taken from the live capture (Xbox 360, build 51539) of this same world. It is not
Bungie's script and nothing here is copied from the restored scripts. There is no restored script for this world: the
activity host starts it with its own start-only stub (the 'start-only stub; the scripts do not drive the lifetime' path in `tools/script-host`). It is the strike's own folder: load it
with `D1_SCRIPTS_DIR_FOR=strike_tracker=<this folder>`.

Offline results only: the replay below is a unit test on the content export, with no emulator, no
client and no player. Nothing here says the strike works in game.

## Layout

| Path | What it is |
|---|---|
| `es/strike_tracker/strike_tracker.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/strike_tracker/strike_tracker/strike_tracker_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/strike_tracker/strike_tracker/enc_*.es`, `strike_*.es` | one file per encounter bundle, named for its bundle (squads, objects, the encounter's flow) |
| `es/strike_tracker/*.esu` | small classes for rows that come in groups (the phase objective and its variants) |

## The binder is written from the rows

The world's own group (`0x4786c0e0`, the FNV-1 of `story_common`) holds the lifetime, the lifetime
timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`. No script of this folder is its script.
The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle
0x4786c0e0`. Nothing about the binder is stored in this repository, and no restored file is needed to
load this folder (the shared binders of `D1_SCRIPTS_DIR` are not required, but harmless when set).

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **capture** = a live capture:
the phase order, the start slice (the public slice 224) and the slice of each phase come from the live capture (Xbox 360, build 51539) of this same world, the same strike (activity 297 there); everything else (the flow inside a phase, the squads of each phase) is read from the rows and is not captured; **ours** = an arrangement we
chose; **inferred** = a reading of ours with the way to confirm it; **open value** = a number that no row
or source gives, a placeholder of ours.

**The order and the start are `capture`.** The six phase rows are named for what they hold (`goto_southerntides_phase`, `gates_southerntides_phase`, `fallen_northerntides_phase`, `goto_tracker_phase`, `boss_tracker_phase`, `end_tracker_phase`). The live capture (Xbox 360, build 51539) of this same world shows them in that order: the Southern Tides first, then the Northern Tides, then the Tracker, with the end phase last. The earlier reading of this folder, the Northern Tides first, was an inference from the names and the capture contradicts it. The objectives seen going active, in order, are `pf_obj_goto_southerntides`, `pf_find_charge`, `pf_obj_goto_northerntides`, `pf_tracker_door_obj`, `pf_obj_goto_tracker`, `pf_obj_enter_tracker` and `pf_obj_disrupt_power`; the flow between them and inside each phase is ours.

**No community source was consulted.** The brief for this script named no mechanic from the community and no page was read, so no mechanic or number is cited to the community. Every flow
below is read from row names and is labelled ours or inferred. A reviewer with the
D1 pages can compare the flows with the strike as it was played; where they differ, the pages win.

## Bundle names

Every group id of the export is the FNV-1 of a file name. Candidate names were hashed against the
export's 57 bundle hashes; 30 (and 27 hold nothing the strike needs) match a name (the patterns tried and the hit rate are below), and the rest (ambient, public-event and object bundles, the empty ones and one audio bundle at most) hold neither a phase row nor an encounter of the strike. Five are the strike's own:

| Bundle | Group id | What it holds |
|---|---|---|
| `strike_tracker` | `0x14d36b1a` | the six phase rows (type 60), their objectives, triggers and volumes (76 rows) |
| `strike_tracker_northerntides` | `0xebdaafc6` | the Northern Tides: Vex, cyclopes, Taken, skiffs, the spider tank, the cave, the carry prefab and the Blight prefabs (246 rows) |
| `strike_tracker_southerntides` | `0x8e24a7e8` | the Southern Tides: the campus, the charge zone, the timotaurs and three carry prefabs (494 rows) |
| `strike_tracker_tracker` | `0x9a907e17` | the Tracker: the harpies, the adds, the six relay carries and the boss (299 rows) |
| `strike_tracker_audio` | `0xde6a20d5` | dialogue and audio sequences (12 rows, not scripted) |

The names follow the pattern `strike_<world suffix>` for the phase bundle (the world's own name), `strike_<suffix>_audio` and `strike_<suffix>_<region without underscores>` for the encounters (`northern_tides` becomes `northerntides`): the #506 scripts' `<world>_activity` and `enc_<region>_<name>` patterns, tried first, hit none of the strike's own bundles here. The other 25 matches are ambient and shared bundles that follow `enc_<region>_amb1`, `<region>_loot` and `<region>_materials`, and the region names (25 of the 27 slice sets' region hashes) were cracked from words of the row names. Each encounter bundle sits in the slice set of the region its name carries, which is the check that the match is not a hash coincidence (a hit on a name list this size can be one). Hit rate for the strike's own bundles: 5 of 5 (the phase bundle, the audio bundle and three encounters); the #506 scripts' `<world>_activity` pattern was tried and hit none; 30 of 57 bundles in all.

## Phase to encounter mapping

Order is `capture` (Xbox 360, build 51539, the same world; one run, so no timing is taken from it).

| # | Phase row | Region (slice set) | Encounter bundle | The phase |
|---|---|---|---|---|
| 1 | `goto_southerntides_phase` | `warp_ruins` (224) | none | goto the Southern Tides (bound to its location row); the party starts in the public slice (224) |
| 2 | `gates_southerntides_phase` | `southern_tides` (168) | `strike_tracker_southerntides` | find, get and bring the charge: the campus, the charge zone, the carries, the timotaurs |
| 3 | `fallen_northerntides_phase` | `northern_tides` (104) | `strike_tracker_northerntides` | goto the Northern Tides, the Vex, cyclopes, Taken and the cave, the tracker door (the gate volume) |
| 4 | `goto_tracker_phase` | `northern_tides` (104) | none | goto the Tracker (bound to its location row) |
| 5 | `boss_tracker_phase` | `tracker` (200) | `strike_tracker_tracker` | enter (the reveal volume), disrupt the power (six relay carries and the adds), kill the ultra harpy |
| 6 | `end_tracker_phase` | `tracker` (200) | none | `set_activity_complete()`; the lifetime's `end_game(30)` |

Regions (`capture`, Xbox 360, build 51539, the same world): the start is `warp_ruins`, the public slice set 224, and the party then moves 224, 168, 104, 200. A goto objective is active in the slice before its destination and is done by a trigger volume in the destination, so `goto_southerntides_phase` plays in 224 and `goto_tracker_phase` in 104 (the slice the party leaves for the Tracker); `goto_tracker_phase` placed in 104 is read from that rule and not seen as such. The other phases play in the slice their names carry. The encounter bundles each sit in their own region's slice set.

Replay (script seconds, from the test): `goto_southerntides_phase` begins at 0 s, `gates_southerntides_phase` 23, `fallen_northerntides_phase` 111, `goto_tracker_phase` 322, `boss_tracker_phase` 344, `end_tracker_phase` 475, `activity_complete` at about 478 s with 29 assists; nearly all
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
- The carry prefabs (`strike_tracker_carry.esu`): the objects are placed and the party is assumed to use the interact object once; how a carried object is held, moved and delivered to a receptacle is not written (the rows list the objects and a holder filter and nothing about the rules).
- Which of the three faction variants of the campus and the charge zone a run gets (Fallen: no suffix or `_fallen`; `_vex`; `_taken`): the Fallen set is placed, ours.

## Not written (open items)

- The Vex clouds, the warpgates, the Blight prefabs (the Taken, polyps and tendril clouds), the seven intro skiffs' flight, the Taken area effect, the turrets and the boss pillar's altar and monitor: the squads they own are not placed.
- The doors of the Southern Tides and the Tracker (devices), the wall and centre-avoidance objects, the beam and the pit floor, the boss's invulnerability hop-on, the 29 kill-volume triggers.
- The squad groups (`sg_*`: the rows list no children), the AI objectives (`obj_*` rows of type objective), the firing areas and the influencers.
- `po_left_behind` (a bare player objective with no lines), the shenanigans monitors and volumes, the ammo drops.
- The audio bundle (dialogue sequences and its trigger); the phase's `ap_*` action points.
- The two other faction variants of the Southern Tides' campus and charge zone; the Northern Tides' own carry prefab (the tracker door is read as the walk to the gate).
- Whether the strike starts in the Northern Tides or in the warp ruins (above).

## Run it

```sh
node --test test/strikes_ttk_b.test.mjs     # in tools/script-host; the replay needs D1_BUNDLES_DIR
```

`D1_BUNDLES_DIR` is the content export folder holding `strike_tracker.json`. The test compiles the folder (no
errors), checks that every declared member is a row of its bundle with the row's type (243 members), then
replays from phase 0 with an assist of 20 s and expects the 6 phases once each, in order,
`activity_complete` and `ended`, no failed thread, no "is not a row" log line (0 in this replay) and every assist logged (29 in this replay). The same test file runs the other
three strikes of the batch (`strike_oath`, `strike_starfish`, `strike_turtle_dlc03`).

In the lab, the sidecar knob `D1_SCRIPTS_DIR_FOR=strike_tracker=<this folder>` (one world per run, set in the profile's `[sidecar]` section; the lab's extra-settings list is itself split on `;`, so pass one entry) and
`D1_AH_SCRIPTS_ASSIST=15` run the strike's own scripts for activity 89, the same way King's Fall and the Vault of
Glass are loaded; no profile knob names it. Whether it runs in game has not been tried.

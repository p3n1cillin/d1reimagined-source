<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# strike_tracker: the project's own Echo Chamber script (build 56578)

BullShcript source for the strike Echo Chamber (world `strike_tracker`; activity 89 and the weekly, nightfall and playlist strike activities that name the same world). It is **ours**: written for this
project from the rows of the content export, with no live capture of this strike behind it (there is none). It is not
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
**none of this folder's content is labelled capture, because there is no live capture of this world**; **ours** = an arrangement we
chose; **inferred** = a reading of ours with the way to confirm it; **open value** = a number that no row
or source gives, a placeholder of ours.

**The order is from row names only.** The six phase rows are named for what they hold (`fallen_northerntides_phase`, `goto_southerntides_phase`, `gates_southerntides_phase`, `goto_tracker_phase`, `boss_tracker_phase`, `end_tracker_phase`), and the order follows the places: the Northern Tides, then the Southern Tides, then the Tracker, with the end phase last. Nothing orders the first two phases but their names (the "goto southern tides" phase is read as coming after the Fallen's Northern Tides phase), so the order of the middle phases is **inferred**; the end phase being last and the boss phase before it is a reading of the names too.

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

Order is read from the names of the phase rows (there is no capture to check it against).

| # | Phase row | Region (slice set) | Encounter bundle | The phase |
|---|---|---|---|---|
| 1 | `fallen_northerntides_phase` | `northern_tides` (104) | `strike_tracker_northerntides` | goto the Northern Tides, the Vex, cyclopes, Taken and the cave, the tracker door (the gate volume) |
| 2 | `goto_southerntides_phase` | `southern_tides` (168) | none | goto the Southern Tides (bound to its location row) |
| 3 | `gates_southerntides_phase` | `southern_tides` (168) | `strike_tracker_southerntides` | find, get and bring the charge: the campus, the charge zone, the carries, the timotaurs |
| 4 | `goto_tracker_phase` | `tracker` (200) | none | goto the Tracker (bound to its location row) |
| 5 | `boss_tracker_phase` | `tracker` (200) | `strike_tracker_tracker` | enter (the reveal volume), disrupt the power (six relay carries and the adds), kill the ultra harpy |
| 6 | `end_tracker_phase` | `tracker` (200) | none | `set_activity_complete()`; the lifetime's `end_game(30)` |

Regions: each phase's `@phase` region is the region its name carries (the encounter of that region holds its squads). The start is `northern_tides`, a reading of ours: the compiler wants the start slice to be the slice of the first phase, and the first phase goes to and fights in the Northern Tides. The activity table's own start for this world is `warp_ruins` (slice set 224), which this script does not use; whether the strike should start in the Northern Tides or walk there from the warp ruins is **open** (starting there skips the walk).

Replay (script seconds, from the test): `fallen_northerntides_phase` begins at 0 s, `goto_southerntides_phase` 213, `gates_southerntides_phase` 236, `goto_tracker_phase` 322, `boss_tracker_phase` 344, `end_tracker_phase` 475, `activity_complete` at about 478 s with 29 assists; nearly all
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

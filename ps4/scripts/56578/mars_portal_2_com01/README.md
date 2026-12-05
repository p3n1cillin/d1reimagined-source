<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# mars_portal_2_com01: the project's own Cerberus Vae III script, Taken King rework (build 56578)

BullShcript source for the reworked Cerberus Vae III (world `mars_portal_2_com01`; activity 76 and the playlist and
Nightfall activities that name the same world). It is **ours**, written for this project the way the folders
beside it were (read `../cosmo_portal_2/README.md` for the method). It is not Bungie's script and nothing here is
copied from the restored scripts (there is no restored script for `mars_portal_2_com01`; the activity host starts it with its own start-only stub, the "start-only stub; the scripts do not drive the lifetime" path in tools/script-host; the restored scripts were not read for this folder). Load it with
`D1_SCRIPTS_DIR_FOR=mars_portal_2_com01=<this folder>`.

Offline results only: the replay below is a unit test on the content export, with no emulator, no client and no
player. Nothing here says the strike works in game.

## Provenance

Labels: **row** = a row of the 56578 content export; **ours** = an arrangement we chose; **inferred** = a reading
of ours with the way to confirm it; **open value** = a number no row gives, a placeholder of ours. **There is no
live capture for this world**: the order of phases comes from the phase rows' own names (the number at the front)
and every flow below is **ours** or **inferred** from row names. No capture is cited and no community source was
consulted.

## Reuse of our own base script

The reworked world renames its phase rows with a `_com01` suffix (`phase00_mesa_garage_com01`..
`phase06_postgame_wrapup_com01`); apart from that suffix (and a few new rows), every row of the base
world's phase bundle is here with the same name and type, and every row of the base encounter bundles too (the
rework only adds). So the root, the seven phases, the classes and the three encounters' structure and flow are
`../mars_portal_2/`'s, renamed (reuse of our own script). The rework's additions are written on top:

| What the rows add | Where it is written |
|---|---|
| `phase02_..._com01.pf_obj_taken_outpost_kill_majors` (objective, nav point, `_squad`) | `mars_portal_2_com01_mission3.esp` runs it after the push; the outpost's Taken squads (garage, tower, platform, two waves with their majors, snipers) are its fight |
| `phase03_..._com01.pf_obj_gatehouse_arena_scan` and `pf_obj_gatehouse_arena_boss`, nav point `np_obj_lure_first` | `mars_portal_2_com01_mission4.esp` runs scan then boss after the arena kill objective; the scan waits on the three lure triggers (`pt_lure_gatehouse_arena_1..3`) with a Taken stage after each (stage1..3), the boss is the Taken gate lord (`sq_taken_gatehouse_arena_boss`, actor member); reading of the names, inferred |
| the Taken cave squads of `enc_gatehouse_portal2_com01` (top-level ones; not the blight prefabs' own) | played after the base's Cabal cave squads, in five fights (entrance and snipers, the pit, the platform, the back and beast, the exit with its two Vex squads) |
| the tank's Taken squads in `enc_tank_portal2_com01` (and a Cabal boss-room defenders squad) | the staging and repair fights, ending with the boss room's squads before the commander is waited on |

Both the Cabal squads of the base and the Taken ones are rows; which of the base's the rework dropped is not
known, so both are played (open: the lab should show whether the rework replaced them).

## Bundle names

The rework appends `_com01` to the base world's bundle names (found by hashing; each encounter sits in the slice
set of the region its name carries):

| Bundle | Group id | What it holds |
|---|---|---|
| `mars_portal2_activity_com01` | `0x081b2662` | the seven phase rows (type 60), their objectives, triggers and volumes |
| `enc_gatehouse_portal2_com01` | `0xe27c54a3` | the cave of the first phase (also the Taken cave) |
| `enc_gatehouse_outer_portal2_com01` | `0x0d4148af` | the outpost, the arena |
| `enc_tank_portal2_com01` | `0x5abf636c` | the tank: staging and repair bay |
| `mars_portal2_audio_com01` | `0x78ea7633` | dialogue and audio (not scripted) |

Regions are the base world's: `mesa` (slice set 112), `gatehouse_outer` (80), `tank` (184).

## Phases (row names; order by the number in the name)

| # | Phase row | Region |
|---|---|---|
| 1 | `phase00_mesa_garage_com01` | `mesa` |
| 2 | `phase01_gatehouse_outer_goto_com01` | `gatehouse_outer` |
| 3 | `phase02_gatehouse_outer_outpost_com01` | `gatehouse_outer` |
| 4 | `phase03_gatehouse_outer_tank_com01` | `gatehouse_outer` |
| 5 | `phase04_tank_goto_com01` | `tank` |
| 6 | `phase05_tank_commander_com01` | `tank` |
| 7 | `phase06_postgame_wrapup_com01` | `tank` (sets `set_activity_complete()`; `end_game(30)`) |

Region per phase: the base world's reading, inferred. The start is `mesa`; the client's activity table gives this
world a stand-in start (slice set 0), so the script's `@start_slice` is the base world's, inferred.

Replay (script seconds, from the test): `phase01` begins at 231, `phase02` 255, `phase03` 577, `phase04` 808,
`phase05` 831, `phase06` 1102, `activity_complete` at about 1103 s with 52 assists. 191 declared members all bind
to a row of their bundle with the row's type; "is not a row" count: 0.

## Values that are not content rows

- 15 s: how long an objective's lines may hold it (open value, placeholder of ours); 30 s: how long a boss's
  `is_alive()` is waited on before its death is (ours); `end_game(30)` follows the restored scripts' usage, unverified (the label of the #506 scripts, e.g. cosmo_portal_2, which this folder follows; the restored scripts were not read for this folder).
- Test budgets (assist 20 s, 7200 s limit) are ours.
- The order of squads within a phase and which squads go with which objective: ours (the rows say neither). That the
  scan's three lure triggers each bring one stage is inferred from the names.
- No hard wipe is armed (`@hard_wipe()` appears nowhere): retail's flags are unknown.

## Not written (open items)

- The Taken blight, polyp and turret prefabs, the vex clouds, the mines and ammo props, the lure objects, the cliff
  volumes' use, the AI objectives (`obj_*_taken`), the squad groups (the rows list no children), the kill volumes.
- Everything the base README lists as not written (the repair bay's hop-ons, the anti-camp squad, dialogue).

## Run it

```sh
node --test test/strikes_redux_com01.test.mjs     # in tools/script-host; the replay needs D1_BUNDLES_DIR
```

`D1_BUNDLES_DIR` is the content export folder holding `mars_portal_2_com01.json`. In the lab,
`D1_SCRIPTS_DIR_FOR=mars_portal_2_com01=<this folder>` (one world per run, in the profile's `[sidecar]` section) and
`D1_AH_SCRIPTS_ASSIST=15` run the strike's own scripts for activity 76.

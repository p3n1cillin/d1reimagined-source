<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# venus_portal_2_redux: the project's own Winter's Run script, Taken King rework (build 56578)

BullShcript source for the reworked Winter's Run (world `venus_portal_2_redux`; activity 88 and the playlist and
Nightfall activities that name the same world). It is **ours**, written for this project the way the folders
beside it were (read `../cosmo_portal_2/README.md` for the method). It is not Bungie's script and nothing here is
copied from the restored scripts (there is no restored script for `venus_portal_2_redux`; the activity host starts it with its own start-only stub, the "start-only stub; the scripts do not drive the lifetime" path in tools/script-host; the restored scripts were not read for this folder). Load it with
`D1_SCRIPTS_DIR_FOR=venus_portal_2_redux=<this folder>`.

Offline results only: the replay below is a unit test on the content export, with no emulator, no client and no
player. Nothing here says the strike works in game.

## Provenance

Labels: **row** = a row of the 56578 content export; **ours** = an arrangement we chose; **inferred** = a reading
of ours with the way to confirm it; **open value** = a number no row gives, a placeholder of ours. **There is no
live capture for this world**: the order of phases comes from the phase rows' own names and every flow below is
**ours** or **inferred** from row names. No capture is cited and no community source was consulted.

## Reuse of our own base script, and where the rows differ

The structure (root, eight phases, objective, door and coffin classes, four encounters) is `../venus_portal_2/`'s,
renamed (reuse of our own script). The reworked world's rows differ from the base's in ways the scripts follow:

- Phase rows carry a `_redux` suffix, and two are renamed: `phase_dock_objective01` is `phase_dock_objective1_redux`
  and `phase_technogod_objective02` is `phase_technogod_objective_redux`. The phase bundle is the world's own group
  `venus_portal_2_redux` (the base's was `portal_2_activity`).
- Each room's squads exist in three faction variants (`_fallen`, `_vex`, `_taken`). The base's plain squads in the
  Thieves' Den, the back of the dock and the Technogod are gone (`sq_bottom01`, `sq_snipers`, `sq_bottom_hydra`,
  `sq_ledge_*` hydra and cloud, `sq_center`, `sq_ledge01..03`, `sq_lower01`, `sq_drop01/02`, the tier-two servitor and
  captains, `tv_bottom_hydra`, `pt_bottom_hydra`): the three encounter files that named them are rewritten on the
  new rows. The dock encounter only gained rows, so its base fights stand and the new squads are added.
- The phase rows name only Fallen and Taken objectives, so the **Fallen and the Taken variants are played and the Vex
  variants are not written** (open: whether the variant is chosen per run, or the Vex are a third wave).
- New objectives: `phase_technogod_objective_redux.pf_kill_taken` (after `pf_kill_fallen`) and
  `phase_technogod_boss_redux.pf_summon_taken_boss` and `pf_kill_taken_boss` (after `pf_kill_archon`; the Taken boss
  is `sq_boss_taken` with its ultra captain member; the rows have one soul coffin, so the same volume answers; inferred).
  New triggers `pt_big_bottom` and `pt_spawn_hall` gate the Thieves' Den. Six hover bikes (`sq_pike[0..5]`) are placed
  with the back of the dock.

## Bundle names

The rework appends `_redux` to the base world's encounter names (found by hashing; each encounter sits in the slice
set of the region its name carries):

| Bundle | Group id | What it holds |
|---|---|---|
| `venus_portal_2_redux` | `0xcdf2d9b1` | the eight phase rows (type 60), their objectives, triggers and volumes |
| `enc_thieves_den_portal2_redux` | `0x303a4fc4` | the Thieves' Den |
| `enc_fallen_dock_portal2_redux` | `0xbe11abb8` | the dock: clear, door terminal, defend |
| `enc_baby_dock_portal2_redux` | `0xbf405526` | the back of the dock |
| `enc_technogod_portal2_redux` | `0xd2503051` | the Technogod: first fight, the coffin, the Archon |

Regions are the base world's: `baby_shat` (slice set 24), `dock` (48), `technogod` (176).

## Phases (row names; order by the base world's reading of the same names)

| # | Phase row | Region |
|---|---|---|
| 1 | `phase_thieves_den_goto_redux` | `baby_shat` |
| 2 | `phase_dock_goto_redux` | `dock` |
| 3 | `phase_dock_objective1_redux` | `dock` |
| 4 | `phase_dock_defend_redux` | `dock` |
| 5 | `phase_technogod_goto_redux` | `technogod` |
| 6 | `phase_technogod_objective_redux` | `technogod` |
| 7 | `phase_technogod_boss_redux` | `technogod` |
| 8 | `phase_technogod_outro_redux` | `technogod` (`set_activity_complete()`; `end_game(30)`) |

Region per phase: the base world's reading, inferred. The start is `baby_shat`; the client's activity table gives this
world a stand-in start (slice set 0), so the script's `@start_slice` is the base world's, inferred.

Replay (script seconds, from the test): `phase_dock_goto_redux` begins at 23, `phase_dock_objective1_redux` 214,
`phase_dock_defend_redux` 299, `phase_technogod_goto_redux` 544, `phase_technogod_objective_redux` 648,
`phase_technogod_boss_redux` 854, `phase_technogod_outro_redux` 1026, `activity_complete` at about 1029 s with
49 assists. 189 declared members all bind to a row of their bundle with the row's type; "is not a row" count: 0.

## Values that are not content rows

- 15 s: how long an objective's lines may hold it (open value, placeholder of ours); 30 s: how long a boss's
  `is_alive()` is waited on before its death is (ours); `end_game(30)` follows the restored scripts' usage, unverified (the label of the #506 scripts, e.g. cosmo_portal_2, which this folder follows; the restored scripts were not read for this folder).
- Test budgets (assist 20 s, 7200 s limit) are ours.
- The order of squads within a phase and which squads go with which objective: ours (the rows say neither).
- No hard wipe is armed (`@hard_wipe()` appears nowhere): retail's flags are unknown.

## Not written (open items)

- The Vex variants of every room, the Vex tokens, the skiffs' flight and the cheese-skiff volume, the AI objectives,
  the squad groups (the rows list no children), the props (mines, polyps, stains, candy objects), the kill volumes.
- Everything the base README lists as not written.

## Run it

```sh
node --test test/strikes_redux_com01.test.mjs     # in tools/script-host; the replay needs D1_BUNDLES_DIR
```

`D1_BUNDLES_DIR` is the content export folder holding `venus_portal_2_redux.json`. In the lab,
`D1_SCRIPTS_DIR_FOR=venus_portal_2_redux=<this folder>` (one world per run, in the profile's `[sidecar]` section) and
`D1_AH_SCRIPTS_ASSIST=15` run the strike's own scripts for activity 88.

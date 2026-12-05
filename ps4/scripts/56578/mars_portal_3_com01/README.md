<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# mars_portal_3_com01: the project's own The Undying Mind script, Taken King rework (build 56578)

BullShcript source for the reworked The Undying Mind (world `mars_portal_3_com01`; activity 77 and the playlist
and Nightfall activities that name the same world). It is **ours**, written for this project from the rows of the
content export alone, the way the folders beside it were (read `../cosmo_portal_2/README.md` for the method). It
is not Bungie's script and nothing here is copied from the restored scripts (there is no restored script for `mars_portal_3_com01`; the activity host starts it with its own start-only stub, the "start-only stub; the scripts do not drive the lifetime" path in tools/script-host; the restored scripts were not read for this folder). **This world has no authored base script of ours to reuse** (`mars_portal_3` is
not a folder here), so this is the first one for its encounters. Load it with
`D1_SCRIPTS_DIR_FOR=mars_portal_3_com01=<this folder>`.

Offline results only: the replay below is a unit test on the content export, with no emulator, no client and no
player. Nothing here says the strike works in game.

## Provenance

Labels: **row** = a row of the 56578 content export; **ours** = an arrangement we chose; **inferred** = a reading
of ours with the way to confirm it; **open value** = a number no row gives, a placeholder of ours. **There is no
live capture for this world.** The order of the phases comes from the phase rows' names and members alone, and is
**inferred**: the rows say `phase_hypogeum`, `phase_lowergarden`, `phase_uppergarden`, `phase_upper_uppergarden`,
`phase_boss` and `phase_end` in no order, and the order of this README is the one the names and members suggest
(the lower garden's last objective goes to the upper garden, the upper garden's `upper_uppergarden` phase follows
it, the boss phase holds a location `hypogeum`, `phase_end` has no rows). If the lab shows another order, the
`@phase` lines of the root are the only thing to change. No capture is cited and no community source was consulted.

## Bundle names

Every group id of the export is the FNV-1 of a file name. The rework's names are the pattern of its neighbours
(`mars_portal3_activity_com01`, `enc_<region>_portal3_com01`; found by hashing; each encounter sits in the slice set of
the region its name carries). The world's own group is `0xf29221f5`, not `story_common`'s.

| Bundle | Group id | What it holds |
|---|---|---|
| `mars_portal3_activity_com01` | `0x0423ef61` | the six phase rows (type 60), their objectives, triggers and volumes |
| `enc_hypogeum_portal3_com01` | `0xd50aa1c1` | the Hypogeum: entry, the Vex and Taken at the gate, the boss and its polyp groups (250 rows) |
| `enc_lowergarden_portal3_com01` | `0x0a9e846d` | the lower garden: Vex, harpies, Taken, polyps, blight bosses (506 rows) |
| `enc_uppergarden_portal3_com01` | `0xf61961aa` | the upper garden: the climb, the exterior, the cyclops, the interior and the necromancer (515 rows) |
| `mars_portal3_audio_com01` | `0x9c8b7f92` | dialogue and audio (not scripted) |

Not scripted: the penthouse and atrium ambient layers (`0x9c231daf`, `0x01b383f2`) and the shared ones. Regions:
`hypogeum` (slice set 88), `lowergarden` (104), `uppergarden` (200). `phase_upper_uppergarden` has no region of its own
in the export (its name did not match a slice set's region in our name search); it is placed in `uppergarden` (inferred).

## Phases

| # | Phase row | Region | Objectives (rows) and flow |
|---|---|---|---|
| 1 | `phase_hypogeum` | `hypogeum` | `pf_objective_gate` (goto, own volume); the entry squads ride with the walk (ours) |
| 2 | `phase_lowergarden` | `lowergarden` | `pf_objective_lower`, `_lower_gate`, `_lower_taken_kill`, `_lower_taken_polyps`, `_lower_taken_boss`, then `_upper` (a trigger bound to the phase's location `uppergarden`) |
| 3 | `phase_uppergarden` | `uppergarden` | `pf_objective_gate` (goto, own volume); the climb's squads ride with the walk (ours) |
| 4 | `phase_upper_uppergarden` | `uppergarden` | `pf_objective_kill` (the exterior), `_cyclops`, `_taken_int` (goto, own volume), `_taken_necro` (the interior) |
| 5 | `phase_boss` | `hypogeum` | `pf_objective_kill_a`: the boss intro, the polyp groups, then the boss (`sq_boss`, hydra member) |
| 6 | `phase_end` | `hypogeum` | no rows: `set_activity_complete()`; `end_game(30)` |

Which squads go with which objective, the order inside a phase, and that the encounter's volumes (`pt_*`) gate the
fights in the order of their names are **ours** (the rows give none). The Vex and Taken variants of each room are
both played (the phase's objectives name the Taken ones, `*_taken_*`; the rest are plain). Start: the first phase's
region, `hypogeum`; the client's activity table gives this world a stand-in start (slice set 0), so the start is
inferred.

Replay (script seconds, from the test): `phase_lowergarden` begins at 127, `phase_uppergarden` 529,
`phase_upper_uppergarden` 672, `phase_boss` 1005, `phase_end` 1239, `activity_complete` at about 1239 s with 59
assists. 250 declared members all bind to a row of their bundle with the row's type; "is not a row" count: 0.

## Values that are not content rows

- 15 s: how long an objective's lines may hold it (open value, placeholder of ours); 30 s: how long a boss's
  `is_alive()` is waited on before its death is (ours); `end_game(30)` follows the restored scripts' usage, unverified (the label of the #506 scripts, e.g. cosmo_portal_2, which this folder follows; the restored scripts were not read for this folder).
- Test budgets (assist 20 s, 7200 s limit) are ours.
- No hard wipe is armed (`@hard_wipe()` appears nowhere): retail's flags are unknown.

## Not written (open items)

- The doors (devices `d_*`, objects `o_*door*`, the phase bundle's `lower_garden_door` row), the Vex clouds, warp
  gate, titan spawn-in and hop-ons of the Hypogeum, the blight and polyp prefabs, the turrets' prefabs, the
  containment wall, the boss chest (`o_boss_chest`), the nightfall controller, the AI objectives, the squad groups
  (the rows list no children), the kill volumes, the mines and ammo props, the dialogue triggers of the audio bundle.
- The phase bundle's location `phase_boss.hypogeum` and the nav points are declared or ignored, not used.
- Whether the Hypogeum is the first phase's region (the order above is inferred; see Provenance).

## Run it

```sh
node --test test/strikes_redux_com01.test.mjs     # in tools/script-host; the replay needs D1_BUNDLES_DIR
```

`D1_BUNDLES_DIR` is the content export folder holding `mars_portal_3_com01.json`. In the lab,
`D1_SCRIPTS_DIR_FOR=mars_portal_3_com01=<this folder>` (one world per run, in the profile's `[sidecar]` section) and
`D1_AH_SCRIPTS_ASSIST=15` run the strike's own scripts for activity 77.

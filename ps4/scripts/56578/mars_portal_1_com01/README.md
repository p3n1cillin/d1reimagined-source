<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# mars_portal_1_com01: the project's own Dust Palace script, Taken King rework (build 56578)

BullShcript source for the reworked Dust Palace (world `mars_portal_1_com01`; activity 75 and the playlist and
Nightfall activities that name the same world). It is **ours**, written for this project the way the folders
beside it were (`cosmo_portal_2`, `mars_portal_1`, `mars_portal_2`, `venus_portal_2`; read
`../cosmo_portal_2/README.md` for the method). It is not Bungie's script and nothing here is copied from the
restored scripts (there is no restored script for `mars_portal_1_com01`; the activity host starts it with its own start-only stub, the "start-only stub; the scripts do not drive the lifetime" path in tools/script-host; the restored scripts were not read for this folder). Load it with
`D1_SCRIPTS_DIR_FOR=mars_portal_1_com01=<this folder>`.

Offline results only: the replay below is a unit test on the content export, with no emulator, no client and no
player. Nothing here says the strike works in game.

## Provenance

Labels: **row** = a row of the 56578 content export; **ours** = an arrangement we chose; **inferred** = a reading
of ours with the way to confirm it; **open value** = a number no row gives, a placeholder of ours. **There is no
live capture for this world**: the order of phases comes from the phase rows' own names alone and every flow below
is **ours** or **inferred** from row names. No capture is cited and no community source was consulted.

## Reuse of our own base script

The reworked world's phase bundle holds the same nine phase rows (`phase00`..`phase08`) as `mars_portal_1`, and
every row of the base world's phase and encounter bundles is also a row here (the rework only adds; the diff is
by row name and type). So the root, the nine phases, the objective, goto and door classes and the three
encounters' structure and flow are `../mars_portal_1/`'s, renamed (reuse of our own script). What the rework adds
is written on top of that:

| What the rows add | Where it is written |
|---|---|
| `phase03.pf_atrium_kill_vex_turrets` (objective, nav point, `_squad`) | `mars_portal_1_com01_mission4.esp` runs it after the second kill objective; the encounter's `sq_atrium_turret_vex` (inferred from the name) is its fight |
| `phase05.pf_kill_taken_penthouse`, `phase05.pf_kill_vex_penthouse` | `mars_portal_1_com01_mission6.esp`: the Taken squads of the foyer and third gate, then the Vex squads of the foyer and the reactor room (the split is inferred from the squad and AI objective names, `obj_foyer_taken`, `obj_gate_taken`, `obj_foyer_vex`, `obj_reactor_vex`) |
| the Taken squads of the atrium, penthouse and courtyard encounters (their top-level squads; not the blight prefabs' own) | played in the fights of the existing objectives, next to the base's Cabal squads (both sets are rows; which of the base's squads the rework dropped is not known: open) |

## Bundle names

Every group id of the export is the FNV-1 of a file name. The rework appends `_com01` to the base world's names
(found by hashing; each encounter sits in the slice set of the region its name carries, which is the check that the
match is not a coincidence):

| Bundle | Group id | What it holds |
|---|---|---|
| `mars_portal1_activity_com01` | `0x2096f353` | the nine phase rows (type 60), their objectives, triggers and volumes |
| `enc_atrium_portal1_com01` | `0x1fc59631` | the atrium (office, two gates, upper and lower atrium) |
| `enc_penthouse_portal1_com01` | `0xb3175896` | the penthouse |
| `enc_courtyard_portal1_com01` | `0xe577a382` | the courtyard and the last gate |
| `mars_portal1_audio_com01` | `0x66ee139c` | dialogue and audio (not scripted) |

Regions are the base world's: `downtown` (slice set 48), `penthouse` (136), `courtyard` (40).

## Phases (row names; order by the number in the name)

`phase00`, `phase01`, `phase02`, `phase03` in `downtown`; `phase04`, `phase05` in `penthouse`; `phase06`, `phase07`,
`phase08` in `courtyard` (region per phase: the base world's reading, inferred). The start is `downtown`; the
client's activity table gives this world a stand-in start (slice set 0), so the script's `@start_slice` is the
base world's, inferred, and the lab should show it.

Replay (script seconds, from the test): `phase01` begins at 84, `phase02` 257, `phase03` 277, `phase04` 505,
`phase05` 588, `phase06` 857, `phase07` 1002, `phase08` 1067, `activity_complete` at about 1173 s with 56 assists
(nearly all assist waits of 20 s where a player would be the real wait). 200 declared members all bind to a row of
their bundle with the row's type; "is not a row" count: 0.

## Values that are not content rows

- 15 s: how long an objective's lines may hold it (open value, placeholder of ours).
- `end_game(30)`: follows the restored scripts' usage, unverified (the label of the #506 scripts, e.g. cosmo_portal_2, which this folder follows; the restored scripts were not read for this folder).
- Test budgets (assist 20 s, 7200 s limit) are ours.
- The order of squads within a phase and which squads go with which objective: ours (the rows say neither).
- No hard wipe is armed (`@hard_wipe()` appears nowhere): retail's flags are unknown.

## Not written (open items)

- Taken blight and polyp prefabs, the Vex cloud squads (`pf_*_vex_cloud`), the Taken turret prefab, the mines and
  ammo props, the AI objectives (`obj_*`, new: `*_taken` and `*_vex` variants), the squad groups (the rows list
  no children), the firing areas, the new triggers and volumes (`pt_office_start_faction_fight`,
  `pt_atrium_door_ambush`, `pt_atrium_taken_fallback`, `pt_atrium_vex_door_ambushers`), the kill volumes.
- Of the Vex squads only `sq_atrium_turret_vex` and the penthouse and reactor ones are played; the rest (the
  office and atrium Vex) are not, and whether the Taken and Vex are variants chosen per run or a second wave is open.
- Everything the base README lists as not written (the Cabal drop path, the psion AI's destruction, dialogue).
- The atrium bundle sits in slice set 0 (region `atrium`), not in 48 (`downtown`), where the phases that use it
  begin: offline this does not matter; in game the lab should show whether the atrium's squads are served in 48.

## Run it

```sh
node --test test/strikes_redux_com01.test.mjs     # in tools/script-host; the replay needs D1_BUNDLES_DIR
```

`D1_BUNDLES_DIR` is the content export folder holding `mars_portal_1_com01.json`. The test compiles the folder (no
errors), checks that every declared member is a row of its bundle with the row's type, then replays from phase 0
with an assist of 20 s and expects the nine phases once each, in order, `activity_complete` and `ended`, no failed
thread and every assist logged. The same file runs the other three worlds of this batch.

In the lab, `D1_SCRIPTS_DIR_FOR=mars_portal_1_com01=<this folder>` (one world per run, in the profile's
`[sidecar]` section) and `D1_AH_SCRIPTS_ASSIST=15` run the strike's own scripts for activity 75.

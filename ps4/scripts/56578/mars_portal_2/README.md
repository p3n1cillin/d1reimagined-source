<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# mars_portal_2: the project's own Cerberus Vae III script (build 56578)

BullShcript source for the strike Cerberus Vae III (world `mars_portal_2`; activity 81 and the weekly strike activities that name the same world). It is **ours**: written for this
project from the rows of the content export and the order of the triggers in a live capture. It is not
Bungie's script and nothing here is copied from the restored scripts (their `mars_portal_2` is a start-only
stub that names the world and its start slice and nothing else). It is the strike's own folder: load it
with `D1_SCRIPTS_DIR_FOR=mars_portal_2=<this folder>`.

Offline results only: the replay below is a unit test on the content export, with no emulator, no
client and no player. Nothing here says the strike works in game.

## Layout

| Path | What it is |
|---|---|
| `es/mars_portal_2/mars_portal_2.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/mars_portal_2/mars_portal_2/mars_portal_2_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/mars_portal_2/mars_portal_2/enc_*_portal*.es` | one file per encounter bundle (squads, objects, the encounter's flow) |
| `es/mars_portal_2/*.esu` | small classes for rows that come in groups (the phase objective and its variants) |

## The binder is written from the rows

The world's own group (`0x4786c0e0`, the FNV-1 of `story_common`) holds the lifetime, the lifetime
timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`. No script of this folder is its script.
The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle
0x4786c0e0`. Nothing about the binder is stored in this repository, and no restored file is needed to
load this folder (the shared binders of `D1_SCRIPTS_DIR` are not required, but harmless when set).

## Provenance of each thing

Labels: **row** = a row of the 56578 content export; **capture** = the Xbox 360 (51539) live capture as
already decoded in `ps4/fixtures/56578/activities/sequences/strike-cerberus-vae-iii.json` (times, slice sets and trigger
group/type/index only, never an incident id: those do not decode in 56578); **ours** = an arrangement we
chose; **inferred** = a reading of ours with the way to confirm it; **open value** = a number that no row
or source gives, a placeholder of ours.

**No community source was consulted.** The brief for this script named Destinypedia for the mechanics; the
session that wrote it had no way to read it, so no mechanic or number is cited to the community. Every flow
below is read from row names and capture triggers and is labelled ours or inferred. A reviewer with the
D1 pages can compare the flows with the strike as it was played; where they differ, the pages win.

**Capture trigger indices decode here.** Each trigger marker in the capture is `group/type/index`. For this
strike all 11 trigger markers land, by `index` into the 56578 export's group, on a row of type 29
(a player trigger) whose name fits the order of events (for example an arrival volume right after a slice
change, a boss volume late in the run). That is strong enough to use the triggers' names and times as the
order; it is still a decoding by index of a different build's capture, so each use below says `capture`.

## Bundle names

Every group id of the export is the FNV-1 of a file name. Candidate names were hashed against the
export's 60 bundle hashes; 32 match a name, and the rest (ambient, public-event and object bundles, the empty ones and one audio bundle at most) hold neither a phase row nor an encounter of the strike. Five are the strike's own:

| Bundle | Group id | What it holds |
|---|---|---|
| `mars_portal2_activity` | `0x3637bb69` | the seven phase rows (type 60), their objectives, triggers and volumes |
| `enc_gatehouse_portal2` | `0x8f0e5f60` | the gatehouse cave: fifteen Cabal squads in six areas, the Mesa gatehouse door |
| `enc_gatehouse_outer_portal2` | `0x70def2b4` | the outer gatehouse: garage, outpost, drop and push squads, the placement object, the arena (26 squads) |
| `enc_tank_portal2` | `0xa27c9787` | the tank: staging, the repair bay, the ultra gladiator and the danger zones (136 rows) |
| `mars_portal2_audio` | `0x83f52850` | dialogue and audio sequences and their triggers (not scripted) |

The names follow the restored scripts' own pattern (`mars_portal3_activity` / `_audio`, `enc_<region>_portal3`):
the number is the strike's portal number, and the region is the name the export's slice sets carry
(`gatehouse`, `gatehouse_outer`, `tank`, `mesa` are the FNV-1 of the names whose hashes the export gives as
regions of slice sets 72, 80, 184 and 112). Each encounter bundle sits in the slice set of the region its name
carries, which is the check that the match is not a hash coincidence (a hit on a name list this size can be
one). The remaining bundles are the ambient `enc_<region>_amb1` layers and their `_loot` and `_materials`
bundles, shared object bundles and the world binder (the world `mars_portal_1` has most of the same ambient
bundles); they are not scripted here.

## Phase to encounter mapping

Order is the number in the phase rows' names (the bundle lists them in no order), checked against the capture:
the phase rows' own triggers fire in this order (`phase01..._goto._player_trigger` 414 s,
`phase02...pt_phalanx_objective` 493 s, `pt_cabal_outpost` 571 s, `phase04..._goto._player_trigger` 1117 s).

| # | Phase row | Region (slice set) | Encounter bundle | The phase |
|---|---|---|---|---|
| 1 | `phase00_mesa_garage` | `mesa` (112) | `enc_gatehouse_portal2` | the Mesa garage objective, the cave's six areas, the door |
| 2 | `phase01_gatehouse_outer_goto` | `gatehouse_outer` (80) | `enc_gatehouse_outer_portal2` | the garage squads, a goto bound to the `gatehouse_outer` location |
| 3 | `phase02_gatehouse_outer_outpost` | `gatehouse_outer` (80) | `enc_gatehouse_outer_portal2` | interact (the outpost's placement), loot (a pickup), kill the phalanx squad |
| 4 | `phase03_gatehouse_outer_tank` | `gatehouse_outer` (80) | `enc_gatehouse_outer_portal2` | the arena: drop ship, anchor, supports, the major |
| 5 | `phase04_tank_goto` | `tank` (184) | none | a goto bound to the `tank` location |
| 6 | `phase05_tank_commander` | `tank` (184) | `enc_tank_portal2` | staging, then (at `pt_staging_repair_trans`) the repair bay and the ultra gladiator |
| 7 | `phase06_postgame_wrapup` | `tank` (184) | none | the last objective, `set_activity_complete()`; `end_game(30)` |

Regions: the first phase plays in the start slice (`mesa`, slice set 112, as the activity table and the capture
say); each later phase in the slice set where the capture first shows its own trigger (for the two goto
phases, the place they go to: the capture's stages are 112 from 25 s, 72 from 207 s, 80 from 413 s, 208 from
1006 s, 184 from 1116 s). Slice sets 72 (the cave) and 208 (the valley) hold no phase trigger, so no phase
names them: that the cave belongs to `phase00` and not to `phase01` is **inferred** (the capture shows only
dialogue triggers between the slice change to the cave and the outer gatehouse's arrival volume).

Replay (script seconds, from the test): `phase01` begins at 127 s, `phase02` 150, `phase03` 394, `phase04` 458,
`phase05` 481, `phase06` 668, `activity_complete` at about 669 s with 31 assists; nearly all of it assist waits
(20 s each) where a player would be the real wait.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective.esu`,
  `*_goto_area.esu`, `*_loot_objective.esu`, `*_objective_short.esu`). Open value, placeholder of ours.
- 1: the pickup count that ends the loot objective (`mars_portal_2_loot_objective.esu`). Open value: the rows
  have a loot row and no count.
- 30 s: how long a boss's `is_alive()` is waited on before its death is. Ours.
- `end_game(30)`: follows the restored scripts' usage, unverified.
- Test budgets (assist 20 s, 7200 s limit) are ours.
- The order of the squads within a phase and which outpost squads go with which objective: ours (the rows say
  neither); the phalanx members (`sq_outpost_push_anchor2__major_phalanx` is waited on) are named in the rows.
- No hard wipe is armed (`@hard_wipe()` appears nowhere): retail's flags for this strike are unknown, and a
  phase without the decorator is never wiped.

## Not written (open items)

- The objectives' encounter-binding rows (type 61: `pf_obj_mesa_garage._object` and the like) and nav points, the cave's
  two reinforcement volumes (`tv_cave_center_reinf`, `tv_cave_exit_reinf`: volumes with no trigger or monitor
  row) and `phase03`'s volume (`tv_tank_objective`, the same).
- The outer gatehouse's three vehicles, the interceptor squads, the drop ship's flight (the harvester passenger
  and the enter and exit paths), the tank's sixteen danger-zone objects with their hop-ons, filters and
  volumes, the stim and the smoke, the anti-camp squads, the squad groups (`sqg_*`: the rows list no
  children) and the AI objectives (`obj_*` rows).
- The two goto triggers (`phase01`, `phase04`) have no volume row; each is bound to the phase's location row
  from the phase's `user_import` (our reading; the Nexus's restored script binds a monitor to a location the
  same way).
- The phalanx filter (`of_phalanx`) and the outpost placement's filter.

## Run it

```sh
node --test test/four_strikes.test.mjs     # in tools/script-host; the replay needs D1_BUNDLES_DIR
```

`D1_BUNDLES_DIR` is the content export folder holding `mars_portal_2.json`. The test compiles the folder (no
errors), checks that every declared member is a row of its bundle with the row's type (105 members),
then replays from phase 0 with an assist of 20 s and expects the 7 phases once each, in order,
`activity_complete` and `ended`, no failed thread and every assist logged. The same test file runs the other
three strikes (`cosmo_portal_2`, `mars_portal_1`, `venus_portal_2`).

In the lab, the sidecar knob `D1_SCRIPTS_DIR_FOR=mars_portal_2=<this folder>` (one world per run, set in the profile's `[sidecar]` section; the lab's extra-settings list is itself split on `;`, so pass one entry) and
`D1_AH_SCRIPTS_ASSIST=15` run the strike's own scripts, the same way King's Fall and the Vault of Glass are
loaded; no profile knob names it.

<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# raid_promise: the project's own Wrath of the Machine script (build 56578)

BullShcript source for the Wrath of the Machine raid (world `raid_promise`; activities 380, 381, 622
and 626). It is **ours**: written for this project from the rows of the content export and the
community's description of the raid (Destinypedia: Wrath of the Machine and Aksis pages, read 4 Dec 2026;
D1 parts only; the Aksis page's timers are uncited). It is not Bungie's script and nothing here is copied
from the restored scripts (there is none for this world; where the scripting API allows one shape, such as
an objective's incoming, active and complete, or the mission skeleton, the code has that shape in our own
order). It is the raid's own folder: load it with `D1_SCRIPTS_DIR_FOR=raid_promise=<this folder>`.

Offline results only: the replay below is a unit test on the content export, with no emulator, no
client and no player, and there is **no live capture of this raid** (it post-dates every capture we
hold). Nothing here says the raid works in game.

## Layout

| Path | What it is |
|---|---|
| `es/raid_promise/raid_promise.es` | the root: the ten phases in order, their regions, the lifetime start |
| `es/raid_promise/raid_promise/raid_promise_missionN.esp` | one file per phase (objective, triggers, the flow of the phase) |
| `es/raid_promise/raid_promise/raid_promise_<name>.es` | one file per encounter bundle (squads, objects, the encounter's flow) |
| `es/raid_promise/*.esu` | small classes for rows that come in groups (objective, chest, jump scare, cutscene, monitors, safe houses, turret, cannon captains, Servitors, pillars, the boss group) |

## The binder is written from the rows

The world's own group (`0x24c67333`, the FNV-1 of `raid_common`) holds the lifetime, the lifetime timer,
the scoreboard, `players[0..15]` and `hard_wipe_globals`. No script of this folder is its script. The
script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); nothing about the binder is stored in this repository.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (local only); **community** = Destinypedia, D1
parts, unverified; **restored** = follows the restored scripts' usage, unverified; **ours** = an
arrangement we chose; **inferred** = a reading of ours with the way to confirm it; **open value** = a
number nothing gives us.

| What | Source |
|---|---|
| Bundle names `raid_promise`, `raid_promise_foundry`, `_nest_boss`, `_horizon`, `_guard`, `_guard_boss`, `raid_common` | row: each is the FNV-1 whose hash is the bundle's group id (checked in the test) |
| Region names `z_foundry` (slice set 168), `z_nest` (192), `z_horizon` (184), `z_guard` (176) | row: FNV-1 of the names equals the slice sets' region hashes (checked in the test) |
| Slice set 72 (region hash `0x7abd9857`, name not cracked), where both Guard encounter bundles load | row; the two Guard phases that need those bundles are written in the hash literal |
| The ten phase rows, their objectives, completion triggers and monitors, member names | row |
| The three chains' inner order (nest, nest boss, nest exit; horizon cinematic, horizon, trench; guard caves, guard, guard boss) | the rows' names |
| **The order between the chains: Foundry, Nest, Horizon, Guard** | community (the raid's boss order); **ours** here: the data does not give it and no capture exists |
| Start slice `z_foundry` | **ours**: the first phase's own region; the export's start slice is a stand-in (slice 0) |
| Which encounter bundle belongs to which phase | inferred by name (`raid_promise_foundry` with `foundry_phase`, and so on); the horizon cutscene row is in the horizon bundle, so the cutscene phase plays it |
| Guard caves written in `z_guard` and run until the third air lock's volume | ours: the phase has no complete trigger of its own |
| Boss of the Foundry and the Den is Vosik, of the war rig the Siege Engine, of the last fight Aksis | community: no row names any of them (`sq_machine`, `boss`) |
| Voltage charges, SIVA charges, cannon colours, safe rooms, Critical SIVA Density, pillars | community; only the pieces that have rows are written |
| Four rounds in the Foundry (four beacon sets, four grunt waves a lane) | inferred from the counts |
| Three rounds of add waves in the Den (five of the fifteen monitors each) and the `_p2` squads at half health | ours from the counts and names; the half is community, unverified |
| The first stage of the war rig stepped through the seven progress triggers | ours: the trigger order is the rows' index order |
| Aksis: three rounds, one pillar after each, the fourth pillar at about five percent health | ours; the 5 percent is community, uncited |
| Safe-house force fields stand until the monitors light | inferred from the names |
| Hard wipe armed in the boss phases (foundry, nest boss, horizon, guard boss) | ours: retail's flag is unknown |
| `end_game(30)` | restored: follows the restored scripts' usage, unverified |
| the 15 s limit on each objective line (`raid_promise_objective.esu`) | open value: a placeholder of ours |

## Phase to encounter mapping

| # | Phase row | Region | Encounter bundle (group) | Completes on |
|---|---|---|---|---|
| 1 | `foundry_phase` | z_foundry | `raid_promise_foundry` (0x9248431d) | `pt_complete_phase` after the boss falls |
| 2 | `nest_phase` | z_nest | none (jump scares in the root) | `pm_complete_phase` |
| 3 | `nest_boss_phase` | z_nest | `raid_promise_nest_boss` (0x9d51e118) | `pt_complete_phase` after the boss falls and the chest stands |
| 4 | `nest_exit_phase` | z_nest | none (hallway squads and jump scares in the root) | `pt_complete_phase` |
| 5 | `horizon_cinematic_phase` | z_horizon | `raid_promise_horizon` (0x89ee93a7), the cutscene only | the cutscene is done |
| 6 | `horizon_phase` | z_horizon | `raid_promise_horizon` | `pt_encounter_complete`, then `pm_spawn_loot` and the chest |
| 7 | `horizon_trench_phase` | z_horizon | none | `pt_complete_phase` |
| 8 | `guard_caves_phase` | z_guard | none (maze squads and puzzle in the root) | the third air lock's monitor (ours) |
| 9 | `guard_phase` | 0x7abd9857 | `raid_promise_guard` (0xc51f1499) | `pt_boss_start` after the turrets and the lanes |
| 10 | `guard_boss_phase` | 0x7abd9857 | `raid_promise_guard_boss` (0x3b251237) | the boss falls: `set_activity_complete()` |

## Run it

```sh
node --test test/raid_promise.test.mjs      # in tools/script-host; the replay needs D1_BUNDLES_DIR
```

`D1_BUNDLES_DIR` is the content export folder holding `raid_promise.json`. The test compiles the
folder (no errors), checks the region and bundle hashes against the export's slice sets, then replays
from phase 0 with the lab assist at 20 s (`squad`, `trigger`, `interactable`, `cinematic`, `ready`; not
`destructible`) and expects the ten phases once each, in order, `activity_complete` and `ended`, with
every member bound to a row, no failed thread and every assist logged. `D1_REPLAY_TIMES=1` prints the
time each phase began and the assists. The last offline replay completed at about 1100 script seconds,
all of it assist waits (a player would be the real wait).

## Not written (open items)

- Rows left unused: the root's phase-less rows (`o_*_monitor`, `d_*`, `ho_*falling`, sidewalk damage,
  rig danger volumes, kill volumes); every `d_*` device (doors, lights, grenade dispensers, exhaust
  vents); every `ho_*` hook and `of_*` filter; the object monitors (`om_*`); the squad groups (`sqg_*`),
  firing areas, performances and action points; the audio bundle `raid_promise_audio`; the
  resurrection prototype; the type-56 skiff flight paths; and the Guard bundle's cannon and exhaust-vent
  rows.
- The hard-mode rows (Den hard monitors and blockers, war rig hard squads and carry objects) and the
  phases' `o_normal_chest` / `o_hard_chest`: nothing in the script can read the difficulty.
- What the war rig's repair and record timers (`at_war_rig_repair_time`, `at_record_time`), the
  carry-object monitors and the Foundry's voltage do: no length or rule in the rows, and the object
  monitors have no script type here.
- The war rig's seven progress triggers are declared without their volumes (the rows pair them by
  index; an array member cannot be bound), as are the Server Farm's four puzzle monitors.
- The Guard bundle's slice set 72 name and where the party actually is during the Guard phases: both
  Guard encounter bundles load only there while `z_guard` (176) is the region the state names point at.
  Confirm in the lab which slice set the client reports; the phase regions may need to change.
- Whether the checkpoints, the start slice and the order between chains are right: there are no checkpoint
  rows in the export and no capture.

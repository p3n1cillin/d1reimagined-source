<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# mars_portal_1: the project's own Dust Palace script (build 56578)

BullShcript source for the strike Dust Palace (world `mars_portal_1`; activity 80 and the weekly strike activities that name the same world). It is **ours**: written for this
project from the rows of the content export and the order of the triggers in a live capture. It is not
Bungie's script and nothing here is copied from the restored scripts (their `mars_portal_1` is a start-only
stub that names the world and its start slice and nothing else). It is the strike's own folder: load it
with `D1_SCRIPTS_DIR_FOR=mars_portal_1=<this folder>`.

Offline results only: the replay below is a unit test on the content export, with no emulator, no
client and no player. Nothing here says the strike works in game.

## Layout

| Path | What it is |
|---|---|
| `es/mars_portal_1/mars_portal_1.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/mars_portal_1/mars_portal_1/mars_portal_1_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/mars_portal_1/mars_portal_1/enc_*_portal*.es` | one file per encounter bundle (squads, objects, the encounter's flow) |
| `es/mars_portal_1/*.esu` | small classes for rows that come in groups (the phase objective and its variants) |

## The binder is written from the rows

The world's own group (`0x4786c0e0`, the FNV-1 of `story_common`) holds the lifetime, the lifetime
timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`. No script of this folder is its script.
The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle
0x4786c0e0`. Nothing about the binder is stored in this repository, and no restored file is needed to
load this folder (the shared binders of `D1_SCRIPTS_DIR` are not required, but harmless when set).

## Provenance of each thing

Labels: **row** = a row of the 56578 content export; **capture** = the Xbox 360 (51539) live capture as
already decoded in `ps4/fixtures/56578/activities/sequences/strike-dust-palace.json` (times, slice sets and trigger
group/type/index only, never an incident id: those do not decode in 56578); **ours** = an arrangement we
chose; **inferred** = a reading of ours with the way to confirm it; **open value** = a number that no row
or source gives, a placeholder of ours.

**No community source was consulted.** The brief for this script named Destinypedia for the mechanics; the
session that wrote it had no way to read it, so no mechanic or number is cited to the community. Every flow
below is read from row names and capture triggers and is labelled ours or inferred. A reviewer with the
D1 pages can compare the flows with the strike as it was played; where they differ, the pages win.

**Capture trigger indices decode here.** Each trigger marker in the capture is `group/type/index`. For this
strike all 24 trigger markers land, by `index` into the 56578 export's group, on a row of type 29
(a player trigger) whose name fits the order of events (for example an arrival volume right after a slice
change, a boss volume late in the run). That is strong enough to use the triggers' names and times as the
order; it is still a decoding by index of a different build's capture, so each use below says `capture`.

## Bundle names

Every group id of the export is the FNV-1 of a file name. Candidate names were hashed against the
export's 59 bundle hashes; 32 match a name, and the rest (ambient, public-event and object bundles, the empty ones and one audio bundle at most) hold neither a phase row nor an encounter of the strike. Five are the strike's own:

| Bundle | Group id | What it holds |
|---|---|---|
| `mars_portal1_activity` | `0xb1750ab0` | the nine phase rows (type 60), their objectives, triggers and volumes |
| `enc_atrium_portal1` | `0xaa6b799a` | the atrium: office, two gates with mini-bosses, lower and upper squads, two doors (163 rows) |
| `enc_penthouse_portal1` | `0xb9bf56f5` | the penthouse: foyer, third gate with a mini-boss, a door (72 rows) |
| `enc_courtyard_portal1` | `0x156b66c9` | the courtyard: Cabal, the fourth gate, bosses and three flayers, the psion AI, a door (172 rows) |
| `mars_portal1_audio` | `0xedfb1e57` | dialogue and audio sequences and their triggers (not scripted) |

The names follow the restored scripts' own pattern (`mars_portal3_activity` / `_audio`, `enc_<region>_portal3`):
the number is the strike's portal number, and the region is the name the export's slice sets carry
(`downtown`, `penthouse`, `courtyard`, `atrium` are the FNV-1 of the names whose hashes the export gives as
regions). Each encounter bundle sits in the slice set of the region its name carries, which is the check that
the match is not a hash coincidence (a hit on a name list this size can be one). The remaining bundles are
the ambient `enc_<region>_amb1` layers and their `_loot` and `_materials` bundles, shared object bundles and
the world binder (the world `mars_portal_2` has most of the same ambient bundles); they are not scripted here.

## Phase to encounter mapping

Order is the number in the phase rows' names (the bundle lists them in no order), checked against the capture:
the phase rows' own triggers fire in this order (`phase00.pt_atrium_initialize01` 128 s,
`pt_atrium_door_hack01` 170 s, `phase03.pt_mars_portal1_dialogue07` 228 s, `phase04.pt_penthouse_entrance01`
501 s, `pt_mars_portal1_dialogue11` 573 s, `phase06.pt_courtyard_entrance01` 715 s).

| # | Phase row | Region (slice set) | Encounter bundle | The phase |
|---|---|---|---|---|
| 1 | `phase00` | `downtown` (48) | none | the arrival volumes, the entrance objective (`pf_tv_entrance`), the first door's volume |
| 2 | `phase01` | `downtown` (48) | `enc_atrium_portal1` | the voice line, the first kill objective (office, first gate and mini-boss, first lower squads), the first door |
| 3 | `phase02` | `downtown` (48) | none | the second door's volume (the phase has no objective) |
| 4 | `phase03` | `downtown` (48) | `enc_atrium_portal1` | the second kill objective (lower and upper atrium, second gate and mini-boss), the second door |
| 5 | `phase04` | `penthouse` (136) | `enc_penthouse_portal1` | the penthouse entrance, the third door, the dialogue volume |
| 6 | `phase05` | `penthouse` (136) | `enc_penthouse_portal1` | the penthouse kill objective (foyer, third gate and mini-boss) |
| 7 | `phase06` | `courtyard` (40) | `enc_courtyard_portal1` | the courtyard entrance, the kill objective (first Cabal, fourth gate's first squads), the fourth door |
| 8 | `phase07` | `courtyard` (40) | `enc_courtyard_portal1` | the courtyard kill objective (psions, drop-ship Cabal, reinforcements) |
| 9 | `phase08` | `courtyard` (40) | `enc_courtyard_portal1` | the bosses and three flayers, the psion AI placed, `set_activity_complete()`; `end_game(30)` |

Regions: each phase's `@phase` region is the region name of the slice set the capture shows the party in when
the phase's own triggers fire (stages 48 from 25 s, 136 from 500 s, 40 from 714 s). The start is `downtown`
(slice set 48), as the activity table and the capture say. Which of `phase01..phase03` hold which fights is our
reading of the objective rows (`pf_killsquads_atrium1/2`, `pf_io_door1/2`).

Replay (script seconds, from the test): `phase01` begins at 84 s, `phase02` 215, `phase03` 236, `phase04` 362,
`phase05` 445, `phase06` 528, `phase07` 633, `phase08` 696, `activity_complete` at about 797 s with 38 assists;
nearly all of it assist waits (20 s each) where a player would be the real wait.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective.esu`, `*_goto.esu`).
  Open value, placeholder of ours.
- `end_game(30)`: follows the restored scripts' usage, unverified.
- Test budgets (assist 20 s, 7200 s limit) are ours.
- The order of the squads within a phase and which squads belong to which kill objective: ours (the rows say
  neither). That each door (`pf_io_doorN`) is used by a player once is our reading of the name (`io` for
  interact object).
- No hard wipe is armed (`@hard_wipe()` appears nowhere). The phase bundle has four rows of type 26
  (`phase01.hw_phase02`, `phase03.hw_phase04`, `phase05.hw_phase06`, `phase07.hw_phase08`) that look like hard
  wipe rows of the next phase; type 26 is not a row type BullShcript's table names, and the sidecar's hard wipe is the phase decorator, so
  they are not used. Retail's flags are unknown.

## Not written (open items)

- The atrium bundle's slice set. The 56578 table puts `enc_atrium_portal1` in slice set 0 (region `atrium`), not in
  48, yet the capture has its trigger `pt_atrium` fire at 124 s while the client is in 48 and has all three
  encounter bundles served during the first stage. Offline this does not matter; in game the lab should show
  whether the host serves the atrium's squads in 48.
- The objectives' objects and squads (encounter-binding rows, type 61, `_object` and `_squad`) and nav points, the Cabal drop path (`cps`), the squad groups
  (`sqg_*`: the rows list no children), the AI objectives (`obj_*` rows), the firing areas, the kill volumes and
  the scenery doors (`o_dummy_*`).
- The psion AI (`pf_destroy_psionai`) is only placed: its destruction is not waited on (the lab assist answers
  no destructible by default, and nothing in the rows says the strike waits for it). The phase-in devices
  stand with the boss squads.
- The audio bundle's dialogue triggers (`mss01_*`), the anti-camp squad and monitor, the music sequences.
- The courtyard's fourth gate has more squads than the objectives need (flayer minions come with each flayer
  in turn); which belong with the bosses and which with the courtyard objective is ours.

## Run it

```sh
node --test test/four_strikes.test.mjs     # in tools/script-host; the replay needs D1_BUNDLES_DIR
```

`D1_BUNDLES_DIR` is the content export folder holding `mars_portal_1.json`. The test compiles the folder (no
errors), checks that every declared member is a row of its bundle with the row's type (132 members),
then replays from phase 0 with an assist of 20 s and expects the 9 phases once each, in order,
`activity_complete` and `ended`, no failed thread and every assist logged. The same test file runs the other
three strikes (`cosmo_portal_2`, `mars_portal_2`, `venus_portal_2`).

In the lab, the sidecar knob `D1_SCRIPTS_DIR_FOR=mars_portal_1=<this folder>` (one world per run, set in the profile's `[sidecar]` section; the lab's extra-settings list is itself split on `;`, so pass one entry) and
`D1_AH_SCRIPTS_ASSIST=15` run the strike's own scripts, the same way King's Fall and the Vault of Glass are
loaded; no profile knob names it.

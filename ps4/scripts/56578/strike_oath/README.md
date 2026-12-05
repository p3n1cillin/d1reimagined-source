<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# strike_oath: the project's own The Wretched Eye script (build 56578)

BullShcript source for the strike The Wretched Eye (world `strike_oath`; activity 90 and the weekly, nightfall and playlist strike activities that name the same world). It is **ours**: written for this
project from the rows of the content export, with no live capture of this strike behind it (there is none). It is not
Bungie's script and nothing here is copied from the restored scripts. There is no restored script for this world: the
activity host starts it with its own start-only stub (the 'start-only stub; the scripts do not drive the lifetime' path in `tools/script-host`). It is the strike's own folder: load it
with `D1_SCRIPTS_DIR_FOR=strike_oath=<this folder>`.

Offline results only: the replay below is a unit test on the content export, with no emulator, no
client and no player. Nothing here says the strike works in game.

## Layout

| Path | What it is |
|---|---|
| `es/strike_oath/strike_oath.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/strike_oath/strike_oath/strike_oath_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/strike_oath/strike_oath/enc_*.es`, `strike_*.es` | one file per encounter bundle, named for its bundle (squads, objects, the encounter's flow) |
| `es/strike_oath/*.esu` | small classes for rows that come in groups (the phase objective and its variants) |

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

**The order is from row names only.** The eight phase rows are named for what they hold: `phase_gotobunker`, `phase_hubbunker`, `phase_gotosilo`, `phase_hubsilo`, `phase_gotoboss`, `phase_boss`, `phase_midboss`, `phase_outro`. The names fix the pairs (a goto phase before its hub, the boss after the boss door, the outro last). Where the mid-boss goes is **inferred**: the bunker hub's second objective is `pobj_gotomidboss`, so the mid-boss follows the bunker and comes before the silo; the silo hub's lock is `pt_oath_locked_boss`, so the boss follows the silo.

**No community source was consulted.** The brief for this script named no mechanic from the community and no page was read, so no mechanic or number is cited to the community. Every flow
below is read from row names and is labelled ours or inferred. A reviewer with the
D1 pages can compare the flows with the strike as it was played; where they differ, the pages win.

## Bundle names

Every group id of the export is the FNV-1 of a file name. Candidate names were hashed against the
export's 50 bundle hashes; 10 match a name (the patterns tried and the hit rate are below), and the rest (ambient, public-event and object bundles, the empty ones and one audio bundle at most) hold neither a phase row nor an encounter of the strike. Four are the strike's own:

| Bundle | Group id | What it holds |
|---|---|---|
| `strike_oath` | `0xf58ad78e` | the eight phase rows (type 60), their objectives, triggers and volumes (44 rows) |
| `enc_oath_bridge` | `0xf5babc9e` | the bridge: the Fallen set and the Hive set (`sq_oath_h_*`) (72 rows) |
| `enc_oath_bunker` | `0xf71dac2a` | the bunker: outside, inside, the halls, the mid-boss and the Hive set (`_b`) of all of them (303 rows) |
| `enc_oath_silo` | `0xfa12681a` | the silo: four stages and their rooms, the boss (Korvik and the blind ogre), adds and the scan object (299 rows) |
| `strike_oath_audio` | `0x128a5b29` | dialogue and audio sequences (24 rows, not scripted) |

Here the encounters are named `enc_<strike suffix>_<region>` (`enc_oath_bridge`), not `<region>_<strike>` and not with a `_portalN` suffix, and the phase and audio bundles are `strike_<suffix>` and `strike_<suffix>_audio` (hit rate for the strike's own bundles: 5 of 5; the #506 scripts' `<world>_activity` pattern hit none). Candidate patterns tried: `<prefix><region>_<suffix><tail>`, `<prefix><suffix>_<region><tail>`, `<prefix><region><suffix>`, with prefix in {none, `enc_`, `strike_`, `act_`, `amb_`, `encounter_`} and tail in {none, `_activity`, `_audio`, `_amb1`, `_loot`, `_materials`, ...}; only the strike's own five, the world binder `story_common` and the shared names (a graveyard loot and materials bundle, `enc_foundry_amb1`, `public_common`) hit, 10 of 50 in all. The other 40 hold no phase row and no squad of the strike's three regions as far as the slice sets show (the strike's own regions bridge, bunker and silo each list one encounter bundle, all found), and are read as the public-space bundles of the slice sets this world shares with other strikes; that reading is not checked bundle by bundle. Each encounter bundle sits in the slice set of the region its name carries, which is the check that the match is not a hash coincidence.

## Phase to encounter mapping

Order is read from the names of the phase rows (there is no capture to check it against).

| # | Phase row | Region (slice set) | Encounter bundle | The phase |
|---|---|---|---|---|
| 1 | `phase_gotobunker` | `bridge` (24) | `enc_oath_bridge` | the Fallen hold the bridge, the reinforcement drop at its volume, to the bunker's dialogue trigger |
| 2 | `phase_hubbunker` | `bunker` (32) | `enc_oath_bunker` | outside, inside and the two halls' ambushes; then the way to the mid-boss (the inner door) |
| 3 | `phase_midboss` | `bunker` (32) | `enc_oath_bunker` | the mid-boss captain and his adds (the Fallen variant) |
| 4 | `phase_gotosilo` | `silo` (128) | none | goto the silo (the silo monitor) |
| 5 | `phase_hubsilo` | `silo` (128) | `enc_oath_silo` | four silo stages and their rooms, to the boss door's lock |
| 6 | `phase_gotoboss` | `silo` (128) | none | goto the boss room (the boss door's trigger) |
| 7 | `phase_boss` | `silo` (128) | `enc_oath_silo` | scan the ogre, kill Korvik and the blind ogre |
| 8 | `phase_outro` | `silo` (128) | none | `set_activity_complete()`; the lifetime's `end_game(30)` |

Regions: each phase's `@phase` region is the region of the encounter it fights in (the goto phases of the silo and the boss play in the silo's slice, where their destination is). The start is `bridge`, a reading of ours: the compiler wants the start slice to be the slice of the first phase, and the first phase's fight is the bridge (the first encounter). The activity table's own start for this world is a stand-in (the first private slice set, `blast`), which has no encounter of the strike; the start here replaces it and has not been checked.

Replay (script seconds, from the test): `phase_gotobunker` begins at 0 s, `phase_hubbunker` 83, `phase_midboss` 232, `phase_gotosilo` 275, `phase_hubsilo` 295, `phase_gotoboss` 457, `phase_boss` 477, `phase_outro` 560, `activity_complete` at about 563 s with 27 assists; nearly all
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
- Which of the two variants of each fight a run gets: every encounter of the world has a Fallen set and a Hive set (`_b` or `_h_` squads; `pobj_midboss_fallen` and `_hive`, `pobj_gotosilo_fallen` and `_hive`). The rows carry both and no rule picking one. The Fallen set is placed, ours.
- The scan (`pobj_scanogre`): the scan object is placed with an interactable bound to it and the phase waits for one use; the scan's own rules are not in the rows.

## Not written (open items)

- The Hive variants of every fight (the `_b` squads, `sq_oath_h_*`), their objective rows (`pobj_midboss_hive`, `pobj_gotosilo_hive`) and the Hive mid-boss's wizard.
- The tripwires, bone traps, nanite colonies, pheromone clouds, the three seraph turrets with their destruction hop-ons, the punisher and the blocker, the ammo drops.
- The bunker doors and the silo's seventeen doors (devices), the final panel, the chains, the ogre's invulnerability hop-on, the boss's four action points, the quarantine volume.
- The squad groups (the rows list no children), the AI objectives, the phase's lock triggers (`pt_oath_locked_outer`, `pt_oath_locked_inner`), the getting-hivey trigger, the fake door's action point.
- The audio bundle; the first phase's player monitor (`pm_bunker`) and location row (`bunker`), the boss room's volume and monitor.
- Whether the strike starts on the bridge (above).

## Run it

```sh
node --test test/strikes_ttk_b.test.mjs     # in tools/script-host; the replay needs D1_BUNDLES_DIR
```

`D1_BUNDLES_DIR` is the content export folder holding `strike_oath.json`. The test compiles the folder (no
errors), checks that every declared member is a row of its bundle with the row's type (120 members), then
replays from phase 0 with an assist of 20 s and expects the 8 phases once each, in order,
`activity_complete` and `ended`, no failed thread, no "is not a row" log line (0 in this replay) and every assist logged (27 in this replay). The same test file runs the other
three strikes of the batch (`strike_tracker`, `strike_starfish`, `strike_turtle_dlc03`).

In the lab, the sidecar knob `D1_SCRIPTS_DIR_FOR=strike_oath=<this folder>` (one world per run, set in the profile's `[sidecar]` section; the lab's extra-settings list is itself split on `;`, so pass one entry) and
`D1_AH_SCRIPTS_ASSIST=15` run the strike's own scripts for activity 90, the same way King's Fall and the Vault of
Glass are loaded; no profile knob names it. Whether it runs in game has not been tried.

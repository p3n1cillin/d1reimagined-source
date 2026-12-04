<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# moon_raid_1: the project's own Crota's End script (build 56578)

BullShcript source for the Crota's End raid (world `moon_raid_1`; activities 15, 16, 620 and 624). It
is **ours**: written for this project from the rows of the content export, the order of the
encounters in a live capture and the community's description of the raid. It is not Bungie's script
and nothing here is copied from the restored scripts (there is none for this world). It is the
raid's own folder: load it with `D1_SCRIPTS_DIR_FOR=moon_raid_1=<this folder>`.

Offline results only: the replay below is a unit test on the content export, with no emulator, no
client and no player. Nothing here says the raid works in game.

## Layout

| Path | What it is |
|---|---|
| `es/moon_raid_1/moon_raid_1.es` | the root: the six phases in order, their slice regions, the lifetime start |
| `es/moon_raid_1/moon_raid_1/moon_raid_1_missionN.esp` | one file per phase (objective, triggers, the flow of the phase) |
| `es/moon_raid_1/moon_raid_1/raid1_*.es` | one file per encounter bundle (squads, objects, the encounter's flow) |
| `es/moon_raid_1/*.esu` | small classes for rows that come in groups (objective, bridge segments, sigils, sentinels) |

## The binder is written from the rows

The world's own group (`0x24c67333`, the FNV-1 of `raid_common`; the same group is in the raid_promise
world) holds the lifetime, the lifetime timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`.
No script of this folder is its script, and there is none to restore. The script host writes the
binder in memory from the rows (`synthesiseLifetimeBinders` in `tools/script-host/src/scripts.mjs`):
a bundle whose only script-relevant rows are `lifetime` and `lifetime_timer`, with no loaded script
for its group, gets a class named after its hex id (`c_encounter__b24c67333`) with members named
after the two rows, and the sidecar logs `synthesised a lifetime binder for bundle 0x...`. Nothing
about the binder is stored in this repository.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export; **capture** = the Xbox 360 (51539) live capture
as already decoded in `ps4/fixtures/56578/activities/sequences/raid-crotas-end.json` (times, slice
sets, group hashes and trigger names only); **community** = D1 community knowledge, unverified;
**ours** = an arrangement we chose; **inferred** = a reading of ours with the way to confirm it.

| What | Source |
|---|---|
| Bundle names `moon_raid_1`, `raid1_abyss_maze`, `raid1_lens_bridge`, `raid1_lens_hall`, `raid1_lens_council`, `raid1_lens_finale`, `raid_common` | row: each is the FNV-1 whose hash is the bundle's group id (checked in the test) |
| Region names `abyss` (slice set 0), `hellmouth_raid` (16), `lens` (32) | row: FNV-1 of the names equals the slice sets' region hashes |
| The six phase rows, their objectives, completion triggers, member names | row |
| Run order hellmouth_descent, abyss_maze, lens_bridge, lens_hall, lens_council, lens_finale | the bundle lists them alphabetically; order is inferred from the capture's trigger order (hellmouth start 63 s, bridge complete 113 s, bridge phase complete 1555 s, hall 1555-1571 s) and the bundle names |
| Which encounter bundle belongs to which phase | inferred by name (raid1_lens_hall_phase with raid1_lens_hall, ...) |
| The Abyss runs between 113 s and 419 s | capture (no trigger reported there); inferred |
| Hall trigger order enc_start, door, enc_end | capture (1555.0, 1568.5, 1570.2 s) |
| Everything inside an encounter: which squad comes when, what each object does | ours, from the row names; the squads, objects and triggers themselves are rows |
| Council boss (`sq_boss`) is Ir Yut, the Deathsinger | inferred from contents (wizards and kneeling knights around a boss squad); no row names her |
| Finale boss (`sq_ultra_knight__boss`) is Crota | inferred from contents (ultra knight, enrage timer, ogres, health chalice) |
| Abyss darkness and bridge, Bridge sword bearer and Gatekeeper, Ir Yut's death song, Crota's chalice, shield and Oversoul | community, unverified; only the pieces that have rows are written |
| Hard wipe armed in the council and finale phases | ours: retail's flag is unknown; the capture wiped once in the finale hall |
| Enrage length 600 s (`enrage_seconds` in `raid1_lens_finale.es`) | stand-in: no row has it, and no source is known. Not Bungie's value |
| `end_game(30)` | follows the restored scripts' usage, unverified |
| the 15 s limit on each objective line (`moon_raid_1_objective.esu`) | open value: a placeholder of ours |

## Phase to encounter mapping

| # | Phase row | Slice region | Encounter bundle (group) | Completes on |
|---|---|---|---|---|
| 1 | `raid1_hellmouth_descent_phase` | hellmouth_raid | none (bridge segments in the root) | `pt_bridge_complete` |
| 2 | `raid1_abyss_maze_phase` | abyss | `raid1_abyss_maze` (0xf72adf7f) | `pt_phase_complete` |
| 3 | `raid1_lens_bridge_phase` | lens | `raid1_lens_bridge` (0x94b164df) | `pt_raid1_lens_bridge_complete` |
| 4 | `raid1_lens_hall_phase` | lens | `raid1_lens_hall` (0xd60047f1) | `pt_raid1_lens_hall_complete` |
| 5 | `raid1_lens_council_phase` | lens | `raid1_lens_council` (0x51d22aa9) | `pt_raid1_lens_council_complete` |
| 6 | `raid1_lens_finale_phase` | lens | `raid1_lens_finale` (0xcbf226c5) | the boss falls: `set_activity_complete()` |

## Run it

```sh
node --test test/moon_raid_1.test.mjs          # in tools/script-host; the replay needs D1_BUNDLES_DIR
```

`D1_BUNDLES_DIR` is the content export folder holding `moon_raid_1.json`. The test compiles the
folder (no errors), then replays from phase 0 with `D1_AH_SCRIPTS_ASSIST` equivalent 20 s and expects
the six phases once each, in order, `activity_complete` and `ended`, with every member bound to a row,
no failed thread and every assist logged. The last offline replay completed at about 1200 script
seconds, nearly all of it assist waits (a player would be the real wait).

## Not written (open items)

- Rows left unused: the root's `dark_lens.*` (throne, skybox, `sq_crota`, `sq_crota__boss`),
  `crystal`, `barriers`, `o_ghost_hall_door`, `pt_chest_door`, the `tv_no_rezzing_*` and kill volumes
  (a root member is reachable only from the root, and no phase says when they stand); the audio bundle
  `moon_raid_1_audio` (`0x446cbbee`, the FNV-1 of that name: cue and fall sequences and three volumes with
  no player trigger to test); type-24 hostile objects, type-40 machines, squad groups, firing areas.
- The Abyss phase is written in region `abyss` (the bundle only loads in slice set 0), but the live
  client never reported slice set 0 (it reported 16, then 32). If the host follows the client's
  reports the Abyss bundle never becomes active; decide in the lab, or write the phase in
  `hellmouth_raid`.
- The grid and thrall triggers (arrays and `pt_grid_level_N`) are declared without a volume: the rows do
  not say which volume belongs to which trigger.
- Which of the capture's unresolved triggers (`0x94b164df/29/89`, `/90`, `0x51d22aa9/29/58`, `/60`)
  is what, in the 56578 bundle layout. The fixtures no longer read `0x94b164df/29/86` and
  `0x51d22aa9/29/58` as the starts of Ir Yut and Crota: they start on the hall-complete trigger and
  the finale group's first trigger.
- The host's array of a name can run past this bundle's rows when another bundle has more rows of that
  name (`sq_thrall` has 4 rows in the Abyss, 5 in the finale, 6 in the hall); the Abyss script lists
  its four by index for that reason.

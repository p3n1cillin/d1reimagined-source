<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# strike_turtle_dlc03: the project's own The Abomination Heist script (build 56578)

BullShcript source for the strike The Abomination Heist (world `strike_turtle_dlc03`; activity 92 and the weekly, nightfall and playlist strike activities that name the same world). It is **ours**: written for this
project from the rows of the content export, with no live capture of this strike behind it (there is none). It is not
Bungie's script and nothing here is copied from the restored scripts. There is no restored script for this world: the
activity host starts it with its own start-only stub (the 'start-only stub; the scripts do not drive the lifetime' path in `tools/script-host`). It is the strike's own folder: load it
with `D1_SCRIPTS_DIR_FOR=strike_turtle_dlc03=<this folder>`.

Offline results only: the replay below is a unit test on the content export, with no emulator, no
client and no player. Nothing here says the strike works in game.

## Layout

| Path | What it is |
|---|---|
| `es/strike_turtle_dlc03/strike_turtle_dlc03.es` | the root: the phases in order, their slice regions, the lifetime start |
| `es/strike_turtle_dlc03/strike_turtle_dlc03/strike_turtle_dlc03_missionN.esp` | one file per phase (objectives, triggers, the flow of the phase) |
| `es/strike_turtle_dlc03/strike_turtle_dlc03/enc_*.es`, `strike_*.es` | one file per encounter bundle, named for its bundle (squads, objects, the encounter's flow) |
| `es/strike_turtle_dlc03/*.esu` | small classes for rows that come in groups (the phase objective and its variants) |

## The binder is written from the rows

The world's own group (`0xf29221f5` (a group of 20 rows; its name was not found among the names tried)) holds the lifetime, the lifetime
timer, the scoreboard, `players[0..15]` and `hard_wipe_globals`. No script of this folder is its script.
The script host writes the binder in memory from the rows (`synthesiseLifetimeBinders` in
`tools/script-host/src/scripts.mjs`); the sidecar logs `synthesised a lifetime binder for bundle
0xf29221f5`. Nothing about the binder is stored in this repository, and no restored file is needed to
load this folder (the shared binders of `D1_SCRIPTS_DIR` are not required, but harmless when set).

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **capture** = a live capture:
**none of this folder's content is labelled capture, because there is no live capture of this world**; **ours** = an arrangement we
chose; **inferred** = a reading of ours with the way to confirm it; **open value** = a number that no row
or source gives, a placeholder of ours.

**The order is from row names only.** The bundle holds seven phase rows: `phase00_dark`, `phase00`, `phase01` to `phase05`. Six are played here, in the order of their numbers; what each holds agrees (the upper citadel's entrance in `phase00`, the lower citadel in `phase02`, the wormway in `phase03` and `phase04`, a location row and nothing else in `phase05`). `phase00_dark` is a second copy of `phase00`'s rows (the same objectives, triggers and volumes under its own name) and is **not played**: nothing in the rows says when a run would start in it (a darkness modifier is the obvious reading and is not evidence), so the host's phase list leaves it out and a run that wants it needs a rule this folder cannot write.

**No community source was consulted.** The brief for this script named no mechanic from the community and no page was read, so no mechanic or number is cited to the community. Every flow
below is read from row names and is labelled ours or inferred. A reviewer with the
D1 pages can compare the flows with the strike as it was played; where they differ, the pages win.

## Bundle names

Every group id of the export is the FNV-1 of a file name. Candidate names were hashed against the
export's 29 bundle hashes; 16 match a name (the patterns tried and the hit rate are below), and the rest (ambient, public-event and object bundles, the empty ones and one audio bundle at most) hold neither a phase row nor an encounter of the strike, except the launch tubes' bundle `0x43f9e8c3` (167 rows), which holds its own squads and triggers, shares no name with the patterns tried and is not scripted. Four are the strike's own:

| Bundle | Group id | What it holds |
|---|---|---|
| `strike_turtle_dlc03` | `0xe42df8e1` | the seven phase rows (type 60), their objectives, triggers and volumes (163 rows) |
| `enc_turtle_uppercitadel_dlc03` | `0xa576c04e` | the upper citadel: the overlook, the lower hall, three wave rounds and the wave boss, with a Fallen set (450 rows) |
| `enc_turtle_lowercitadel_dlc03` | `0x256fec07` | the lower citadel: the hall, the floor, the balcony, the skiff ambush, the agitators (287 rows) |
| `enc_turtle_wormway_dlc03` | `0xf6337af2` | the wormway: the Fallen start and reinforcements and the ogre boss fight (234 rows) |
| `strike_turtle_audio` | `0x8fe8b05f` | dialogue and audio sequences (42 rows, not scripted; note `turtle`, not `turtle_dlc03`) |

The encounters are named `enc_turtle_<region>_dlc03` (the strike's short name, then the region, then the DLC tag), the phase bundle is the world's own name `strike_turtle_dlc03` and the audio bundle is `strike_turtle_audio` (short name only). The #506 scripts' `<world>_activity` pattern hit none. Hit rate: 3 encounters found by a search over joins of the pieces `enc`, `turtle`, the region names and `dlc03` (the standard pattern list missed them because of the infix); the launch tubes' bundle was not found by the same search (spellings of launch tubes, tunnel, gate and bay were tried); all names tried hit 16 of 29 bundles. Each encounter bundle sits in the slice set of the region its name carries (upper citadel 96, lower citadel 40, wormway 112), which is the check that the match is not a hash coincidence.

## Phase to encounter mapping

Order is the number in the phase rows' names (there is no capture to check it against). Regions are inferred from what each phase's rows are named; `phase00` plays in the launch tubes (where this world's activity table puts its start, a stand-in) although its objectives go to the upper citadel.

| # | Phase row | Region (slice set) | Encounter bundle | The phase |
|---|---|---|---|---|
| 1 | `phase00` | `launchtubes` (24) | none (the launch tubes' bundle is not scripted) | goto the upper citadel's entrance, the objective's entrance, use the door |
| 2 | `phase01` | `uppercitadel` (96) | `enc_turtle_uppercitadel_dlc03` | the overlook and the lower hall, three survive rounds with announce lines, kill the reinforcements and the wave boss |
| 3 | `phase02` | `lowercitadel` (40) | `enc_turtle_lowercitadel_dlc03` | goto the lower citadel's entrance while the hall, floor, balcony, skiffs and blockers fight |
| 4 | `phase03` | `wormway` (112) | `enc_turtle_wormway_dlc03` | three goto objectives (entrance, follow, push through the hall) with the Fallen of the wormway |
| 5 | `phase04` | `wormway` (112) | `enc_turtle_wormway_dlc03` | go to the ogre: the boss fight and its reinforcement waves |
| 6 | `phase05` | `wormway` (112) | none | `set_activity_complete()`; the lifetime's `end_game(30)` |

Regions: the start is `launchtubes` (slice set 24), which is the activity table's own start for this world (a stand-in: the first private slice set) and the compiler wants the start slice to be the slice of the first phase. Whether a run really starts there is **open**.

Replay (script seconds, from the test): `phase00` begins at 0 s, `phase01` 88, `phase02` 305, `phase03` 508, `phase04` 633, `phase05` 798, `activity_complete` at about 801 s with 40 assists; nearly all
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
- `phase00_dark`: not played (above).
- Which of the Hive set and the Fallen set (`_fallen` squads) of the upper citadel a run gets: the Hive set is placed, ours. The lower citadel's rows hold both factions with no suffix to tell them apart; all are placed.
- The countdown (`pf_countdown_survive`): the rows give three rounds of squads, three announce lines and a countdown encounter binding (a timer); how long the countdown runs is not in the rows, so the phase runs the three rounds and waits for them to be dead.

## Not written (open items)

- `phase00_dark` (above), the launch tubes' encounter bundle (`0x43f9e8c3`: gate, court, tube and end squads and sixteen triggers; name not found) and the phase-00 dialogue triggers, the Hive door panel and the respiration points.
- The Fallen variant of the upper citadel (`_fallen` squads and the two `hive_fallen` mixes) and its objective rows.
- The seraph turrets with their destruction hop-ons, the bone traps, the tendril clouds, the ogre-roar, fly-by and room-b volumes, the cutter-platform objects and monitor, the grounded hop-on, the no-spawn and spawn-override volumes, the kill volumes, the ammo drops.
- The wormway's anti-camp squads and monitors, the stealth test squad, the damage hop-on and volumes, the phogoth proximity trigger, the boss room's quarantine volume, the dropship's enter and exit points.
- The squad groups (the rows list no children), the AI objectives, the firing areas, the wave-announce and ogre-roar lines' use beyond starting the announce lines.
- The countdown's encounter binding of `phase01` (row type 61).

## Run it

```sh
node --test test/strikes_ttk_b.test.mjs     # in tools/script-host; the replay needs D1_BUNDLES_DIR
```

`D1_BUNDLES_DIR` is the content export folder holding `strike_turtle_dlc03.json`. The test compiles the folder (no
errors), checks that every declared member is a row of its bundle with the row's type (159 members), then
replays from phase 0 with an assist of 20 s and expects the 6 phases once each, in order,
`activity_complete` and `ended`, no failed thread, no "is not a row" log line (0 in this replay) and every assist logged (40 in this replay). The same test file runs the other
three strikes of the batch (`strike_tracker`, `strike_oath`, `strike_starfish`).

In the lab, the sidecar knob `D1_SCRIPTS_DIR_FOR=strike_turtle_dlc03=<this folder>` (one world per run, set in the profile's `[sidecar]` section; the lab's extra-settings list is itself split on `;`, so pass one entry) and
`D1_AH_SCRIPTS_ASSIST=15` run the strike's own scripts for activity 92, the same way King's Fall and the Vault of
Glass are loaded; no profile knob names it. Whether it runs in game has not been tried.

<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# script-host: the mission-script sidecar

This is a Node 22 process that runs Destiny 1 build 56578's mission and activity scripts on Blam
Network's MIT [BullShcript](https://github.com/Blam-Network/tiger/tree/main/packages/bullshcript)
compiler and VM. `d1-activity-host` starts one per activity instance and talks to it over JSON
lines. [PROTOCOL.md](PROTOCOL.md) is the contract. The design and the current coverage are in
[notes/ps4-56578-script-sidecar-2026-11-05.md](../../notes/ps4-56578-script-sidecar-2026-11-05.md).

## Inputs, none of them in this repository

| Variable | What it points at |
|---|---|
| `D1_TIGER_DIR` or `D1_BULLSHCRIPT_DIR` | a built tiger checkout (`npm install && npm run build -w @blamnetwork/bullshcript`), or its `packages/bullshcript` folder. If neither is set, the sidecar looks for `third-party/Blam-Network_tiger` one or two folders above the repository. |
| `D1_SCRIPTS_DIR` | the 56578 script folder: Fukugen Daihon `destiny1/v56578_17_04_12_1251_evil`. These scripts are unlicensed: read them in place, and never copy them, quote them, or commit anything derived from them ([licensing](../../ps4/design/licensing.md), rule 2). |

## Use

```sh
node --test                              # unit tests; the 56578 ones skip without D1_SCRIPTS_DIR
node tools/coverage.mjs --seconds 600    # compile/run coverage for every activity (Markdown)
node src/sidecar.mjs                     # the sidecar itself: JSON lines on stdin and stdout
```

CI's `script-host` job builds BullShcript from the public tiger repository at a pinned commit and
runs `node --test`. It does not check out Fukugen Daihon, so the tests that need the 56578 scripts
skip there.

## Lab assist (synthetic)

`D1_AH_SCRIPTS_ASSIST=SECONDS` (empty = off; never in a profile) lets a mission's scripts run from
phase 0 to completion with no player. A script thread that has waited longer than SECONDS in a
`sleep_until` on a condition that needs a player has the condition treated as met, and the sidecar
logs `⚠ ASSIST (lab, synthetic): <thread>:<line> <condition> after Ns`. `D1_AH_SCRIPTS_ASSIST_KINDS`
limits what may be assisted (default `squad,trigger,interactable,cinematic,ready`; `destructible` is only on when named):

| Kind | Reads that are overridden |
|---|---|
| `squad` | `alive_count()`, `current_in_combat_count()`, a kill listener's `get_count()`, a named squad member's `is_alive()` and `get_health_fraction()` (a fraction: tried as 0, 0.25, 0.5, 0.75, 1) |
| `trigger` | `is_triggered()`, `test_any_inside()`, `any_objects_are_inside()`, a player monitor's `get_count()`; and a wait on a script variable whose only writer thread is held back by `active_bundles` (see below) |
| `interactable` | `is_active()` on an interactable's object, and `get_count()` of an `interactable_incident_listener` bound by `import_only_bind` (an `interactable_objective`'s `is_complete()`) |
| `cinematic` | `is_done()` on a cinematic |
| `destructible` | Opt-in, not in the default set: `is_alive()` on a world object the player destroys (a Vex node, a chest), released as false. Name it in `D1_AH_SCRIPTS_ASSIST_KINDS` with the others. A fuse on the object in the script (`sleep_until_timeout`), shorter than the assist delay, wins over the assist |
| `ready` | `c_player_script_utilities.all_players_are_ready()` (the host's own ready signal is real; this covers a client that never sends it) |

A `trigger_volume_objective`'s `is_complete()` is a script method over its player trigger's `is_triggered()`, so it is the `trigger` kind; generic and server-completed objectives are never assisted. A gate that stays blocked is said once with the calls its condition made (`reads: ...`), including a condition that reads nothing assistable.

The condition is arbitrary script code, so once the wait is over SECONDS and the real condition is
still false it is run again with the assisted reads overridden: booleans true with counts 0, 1, 2,
3 ... 64, then booleans false with 0. The first override that makes the whole condition true
releases the wait, so `alive_count() > 0` is released by a count of 1 (the squad "spawned") and the
next `alive_count() == 0` by 0, each after its own SECONDS. A condition no single override
satisfies stays blocked and is said so once. Timers and sleeps, `Sequence.is_done()` (a duration),
objectives and completion are never touched. Heuristics to know: a `sleep_until_timeout` is
assisted like a `sleep_until`; two squads wanting opposite counts in one condition are not
released; the line number is the condition's own `lineDefined` in the compiled script, `?` if the
script carries none. When the release forced a squad count of 0 (or a named member not alive), the
sidecar's own squad state takes it too, through the same report path a client's would (alive count,
tally loss, 0 alive; a member's spent edge), for the squads the condition read: the line ends
`(sidecar state: <squads> reported dead)` and a plain `if` after the wait agrees. Placing the squad
again drops that report. A count above 0 stays a read override for the waiting condition only.
`src/assist.mjs`, tests in `test/assist.test.mjs` and `test/assist_listeners.test.mjs`.

A wait that reads only script variables (`sleep_until(summit_clear)`) is released by the thread that
sets them, so the "reads nothing assistable" line also names the scripts that assign each variable
and what their threads are doing (`waits on <condition>`, `no live thread`, or `held back, bundle X
is not in active_bundles`). A held-back writer is the case where the host's `active_bundles`
follows the client's own slice-set reports and the client never walked to the writer's region: its
`@startup` threads never start. The assist then makes that bundle active (the `trigger` kind, the
region entry a player would make), logs `[trigger=bundle X active: ...]` (once per blocked wait), and
keeps it active across later `active_bundles` until the host stops that bundle. `not is_alive()` on a squad member is released by
the final "false" mode, and `is_alive()` by "true", each after its own SECONDS, so a wait for the
boss to stand comes before the wait for it to fall; a world object's `is_alive()` (a chest, a
node) is not assisted.

## Layout

| Path | What it does |
|---|---|
| `src/sidecar.mjs` | the process: reads lines, handles `hello` and `end`, and hands everything else to the session |
| `src/session.mjs` | one activity instance: the runtime, the inputs, and the outputs as protocol messages |
| `src/assist.mjs` | the lab assist (`D1_AH_SCRIPTS_ASSIST`, synthetic): releases waits only a player would |
| `src/scripts.mjs` | the compiled script set, the script source the runtime reads, stand-in bundles, and area-bundle guesses |
| `src/types56578.mjs` | 56578's row type ids, the lifetime wire mapping, and the native type → row type table |
| `src/natives56578.mjs` | the 56578 native stubs (each one logs when called) and the missing-native checks |
| `src/incidents.mjs` | incident id ↔ name hash, from Codex's catalogue (`ps4/fixtures/56578/incidents-56578.tsv`) |
| `src/bullshcript.mjs` | finds and loads the BullShcript checkout |
| `tools/coverage.mjs` | the coverage report |
| `tools/strike-gen/` | the generator behind `ps4/scripts/56578/strike_{tracker,oath,starfish,turtle_dlc03}` (below) |
| `tools/strike-gen/ttk-a/gen.mjs` | regenerates the script folders of `strike_pandora`, `strike_reliquary`, `strike_overlord` and `strike_kingpin` from the content export (`D1_BUNDLES_DIR` or `--bundles`) |
| `test/` | Node tests on synthetic scripts we wrote (`test/synthetic.mjs`) |

## Strike script generator

`tools/strike-gen/` wrote the four strikes of `ps4/scripts/56578/strike_*` from the content export: the
objective classes, the phase files, the encounter files and the READMEs. Each of `tracker.mjs`, `oath.mjs`,
`starfish.mjs` and `turtle.mjs` holds one world's spec (phase order, regions, flows, comments) and
`readme.mjs` writes the four READMEs. The export folder (`tools/export-bundles.mjs`) is the first argument
or `D1_BUNDLES_DIR`; only row names go into the output, and the files land in `ps4/scripts/56578`.

```sh
D1_BUNDLES_DIR=<export> node tools/strike-gen/gen.mjs      # all four worlds, then the four READMEs
D1_BUNDLES_DIR=<export> node tools/strike-gen/oath.mjs    # one world (its scripts only; readme.mjs writes the READMEs)
```

Running it on the committed export reproduces the committed files byte for byte (checked for all four worlds
and the READMEs). A hand edit to a generated file is lost on the next run: change the spec instead.

Objective nav points, rows paired as `<phase>.<objective>._nav_point` with the objective's `._player_objective`, are now
written: the generated `*_nav` objective classes bind the row, activate it before `set_active()` and clear it in
`finish()`. Standalone `np_*` rows and phase-level nav points are not written, and the per-world READMEs' "not written"
lists that mention nav points predate this. `test/objective_nav.test.mjs` replays every changed world on the export.

`readme.mjs` does not compute its numbers: the bundle counts, hit rates, phase start times, assist counts and
member counts in it are literals copied from the export and the test output when the specs were written. After
a change to a spec or the export, rerun `gen.mjs`, run `node --test test/strikes_ttk_b.test.mjs` (it prints
each world's phase times, assists and member count) and update the literals in `readme.mjs` by hand.

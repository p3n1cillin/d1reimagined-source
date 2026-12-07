# PlayStation 4 preparation helpers

The active Rust runtime source now ships under [ps4/](../../ps4/README.md).
Use explicit paths to that tree; its source fixes are already applied.

`d1-byte-scan.rs` provides nine bounded planning/scanning controls and three
unit tests. `Export-D1RepackSlack.ps1` reuses the separately installed licensed
PFS reader to export logical nonpayload ranges. All outputs stay private;
neither tool accepts a native executable. `d1-synthetic-gate.rs` generates
the public gate fixture through the existing tracer encoder, with two
positive/rejection controls and no native input. These Rust sources also
ship in their matching crates in `ps4/`.

Original Windows/WSL preparation helpers and scoped patches for the preservation
runtime. External tool installations, console inputs and game data are not
vendored here. Select your own installation with `D1_ROOT` (or the per-user
`paths.json`) and each helper's path parameters; `python d1paths.py` shows what
the defaults resolve to. See "Local paths" in [ps4/README.md](../../ps4/README.md).

The helpers support exact-input checks, content-only validation, planning and bounded server-only checks. Those results do not prove executable availability, native game boot, console isolation, Windows guest transport or gameplay. Never substitute a different executable to satisfy an identity gate, weaken containment, or label an incomplete readiness check as passed.

The package-owner and canonical-preparation patches must be applied only to their expected source revisions. Preserve unrelated changes and retain existing upstream licences. External reader modifications require their corresponding source and notices when distributed; this repository supplies no reader executable. See THIRD_PARTY_NOTICES.md.

## The full-game test

`d1-full-game.ps1` starts the served lab session with every new subsystem switched on: the store,
social services, rewards, multiplayer, the activity framework, generated worlds, public instances,
native RSAT, the udt 5 stamp, the script bridge and sidecar, and the fork's draw-cost and PC-client
knobs. Its profiles are in `ps4/profiles` (`full-game.env`, and `baseline.env` with all of them off).
It checks every input, builds stale servers, and writes a run folder with a manifest of the knobs in
effect. `-DryRun` prints all of it and starts nothing. See [docs/full-game-test.md](../../docs/full-game-test.md).

## Hosted servers on the emulator's contained network

With hosted servers (`D1_SERVERS=hosted` in the launcher's `launcher.env`; without that line, hosted in tester mode and local in the
lab) `Start-D1ContainedBoot.ps1 -Hosted` starts `d1-relay client` instead of the servers. When the emulator exe carries its own
contained network (the ASCII string `D1_NET_CONTAINED` is in the exe, read once in 4 MB blocks) the boot checks no lab adapter,
firewall block or hosts entry. It sets `D1_NET_CONTAINED=127.77.0.2`, `D1_NET_HOSTS=<tools/ps4_setup/d1-hosts.txt>` and the guest
address `D1_GUEST_IP=10.77.0.2`, gives the relay `--lab-addr 127.77.0.2`, accepts relay listeners on `127.77.0.2` and `127.0.0.1` only,
and waits up to 30 s for the emulator's log line `D1 contained network: 10.77.0.2 -> 127.77.0.2`: without it the emulator is stopped by
its process id and the start fails (the emulator never runs with neither the firewall block nor that line). An older emulator, and every
local run, keep the lab network gates and addresses.

The relay's address reaches the boot in the environment variable `D1_LAUNCHER_RELAY_URL` (set by the launcher for
`tools/launcher/Start-D1Session.ps1` only) and is on no argument, profile, receipt, log or error text; only `d1-relay.exe`'s own
command line (`--url`) carries it, and the boot removes it from the environment before the emulator starts. Dry runs show `(hidden)`.
`Start-D1Session.ps1` ends with 75 when the relay answered exactly `refused: server full` and 76 for `refused: unknown key` (the boot
reports them through a status file named in `D1_LAUNCHER_STATUS_FILE`); any other failure keeps its code and text.
`d1-tester-setup.ps1 -Json` starts with `{"servers":"hosted"|"local"}`; the hosted checks are pwsh, game, eboot_pin, param_sfo,
packages, emulator, emulator_config and relay (plus network with an older emulator).
A `sku_config` row (ok false, a warning that never blocks a start) is added after `packages` only when the dump's `sku_config.txt`
(the update folder's if it has one) is 64 KB or less, has at least one LF byte and every LF byte follows a CR: the mark of a
text-mode FTP copy. A missing, good or large file adds no row.

## The whole mission, unattended

`lab/tower-route/ending-run.ps1 -Name <unique-name>` plays A Guardian Rises from boot to Tower North
with nobody at the pad, using only this repository's scripts and `ps4/fixtures/56578`. It runs:
- the launcher and replay below;
- the fight through the Divide, the gate, Dock 13 and the hangar;
- the post-game screens;
- CONTINUE.

Its defaults recreate run sense73, vendors included. See [lab/tower-route/README.md](../../lab/tower-route/README.md).
To play the mission yourself instead, run `d1-agr-run.ps1` alone and take the pad once it reports
`in gameplay (112)`.

For a person at the controls the whole way, two pieces replace the unattended ones:
- `-Steps ps4/fixtures/56578/mission/agr-steps-hand-played.txt` serves the same schedule as
  `agr-steps-divide-waves.txt`, except that the dark room's waits are shorter and its lights trigger, and
  the three trigger steps from the Divide's gate to Dock 13, go ahead by themselves (6 s and 120 s) when the
  player has passed the trigger volume. The file's header lists the changes.
- `d1-agr-postgame-watch.ps1 -Name <the same name>` makes `postgame5.sh`'s pushes from the host log (the
  Divide, Dock 13, the outro), so the post-game screens fill and CONTINUE leaves for the Tower.

## 56578 tutorial replay to the Divide

`d1-agr-replay.py` replaces the session-only replay copies. It uses the existing
held-key pad, verified read-only position tracker and source walker. Run only one
movement driver. The boot launcher owns cinematic input; the replay waits for
`in gameplay (112)` in that run's `boot.log`, for up to 900 seconds by default.
Every run needs its own directory, current contained-host log and fresh tracking.
The idle guard must remain active; stick movement is required for inactivity.

Before leaving the title screen, the launcher waits for port 4110 to be listening
under the contained activity-host executable started by this run. A stale listener
or an unrelated process cannot satisfy that check. This avoids starting the client
activity while the cold host is still constructing its codecs.

The launcher waits up to `-WorldTimeoutSeconds 900` for the native `activity:in_world`
milestone before sending revival skips. It exits with code 2 on that timeout or
on missing completed teleportation. A timeout does not stop the contained lab;
inspect its owned processes and native log before recovering. Raise the replay's
`--boot-timeout` too if the combined boot and world loading need more time.

The verified full schedule is in the repository:
`ps4/fixtures/56578/mission/agr-steps-divide.txt`, with every step's sensor list
beside it. The launcher serves it by default, together with the tutorial characters
in `ps4/fixtures/56578/characters` (see that folder's README). To test a new
candidate, promote a **previously native-verified** schedule and its final Divide
list. The list must already be the final `%96|900` step:

```text
python -I tools/ps4_setup/d1-agr-steps.py --promote-steps <verified-run>/steps.txt --divide-list <verified-run>/divide-gen2-objective17.txt --out-dir <staging>
```

This preserves all earlier timings, triggers and incident payloads and writes
stable `agr-steps-divide.txt` and `agr-divide-objective17.txt`. Different existing
outputs are refused. This is promotion, not a new native test. Build the objective
list with the existing Rust `d1-oracle sensor objective` command before testing it;
the promoter treats its contents as opaque. Pass `-Steps` to use the promoted
schedule, and once it is verified, update the repository's copy.

Launch `d1-agr-run.ps1 -Name <unique-name>` through the existing contained lab
workflow, redirecting its output to `<run>/boot.log`. Then, with that run's host
log path (its parent ends in `-<unique-name>`), run:

```text
python -u -I tools/ps4_setup/d1-agr-replay.py --run-dir <run> --host-log <contained-run>/activity-host.log --garage-clients <private-prop-3-only-list>
```

The replay stops on incomplete routes. At the rifle it uses tolerance 1.0 and
allows one retry, but continues only after the host reports trigger
`0x992bb471/0x1d/35`. A route ending near the rifle is insufficient. The garage
control uses exclusive creation and requires host acceptance; the route still
needs native inspection. The final Divide handover comes from the scheduled
slice-96 step, not a manual Divide publish.

`--resume-after-rifle` is an explicit supervised recovery from that checkpoint;
verify position, tracking and standing stance first. It refuses a run without
the rifle event. A failed crouched leg stops crouched; inspect before resuming.
Logs get new attempt names, and an exclusive `replay.lock` prevents two copies of
this replay. On abnormal termination, check owned processes before removing a
stale lock. Other input tools and the launcher do not share this lock.

The underlying route chain reached the Divide in run 17. The consolidated script
and its new failure gates have portable tests; a fresh end-to-end native replay
is still required. Reaching the Divide does not establish its crossing, combat,
correct ammunition, health, clock or staged flyover.

## Optional 56578 current-unit tracking

After the rifle movement control, `d1-agr-replay.py` now switches its remaining
walks to this mode automatically if the fresh retrack retains fewer than 30
copies. This covers the observed 11-copy chest stall. At 30 or more it keeps the
heuristic tracker. Native mode validates position and facing before route input;
failure stops the replay without retrying the sparse heuristic set. This fallback
has portable controls; a fresh lab replay is still required for acceptance.

`d1-walk.py --native-unit` reads the local player's current unit through the
guarded native player/object tables. It verifies the object's self handle and
agreement of three transform copies, and resolves the link again on each sample.
It raises an error on unavailable/inconsistent data or a changed unit handle.
Inspect the scene and start a new route after a death/respawn; there is no stale
position fallback. This does not detect every death before the unit link changes.

```text
python -u -I tools/ps4_setup/d1-walk.py --native-unit --memory-facing --route <private-route.json> --turn-sign 1 --turn-rate 2.26 --max-seconds 120
```

No scanned `--tracked` file is required. `--scan` and `--retrack` are refused in
this mode. With `--memory-facing`, heading comes from two agreeing native unit
forward vectors, rather than vectors adjacent to heuristic position copies.
The existing pad driver still sends all movement; the new reader does not attach
a debugger, call guest functions or write guest memory. The existing mode remains
the default.

The 28 October native controls verified that a forward/backward pulse moved all
three transform copies together, and right/left look input changed both forward
vectors together. Six synthetic tests cover object identity, pointer arithmetic,
unit-link races, invalid geometry, invalid transforms and heading disagreement.
These controls establish the reader, not a complete mission replay or route
geometry. Rendering/camera copies and unit transforms may differ; validate the
chosen route and tolerances before promoting this mode to an unattended replay.

The Rust `d1-oracle character weapon-stats` command can now populate a peer's
weapon investment table from its equipped owned definition. See
[56578 weapon stats](../../docs/PS4_WEAPON_STATS.md) for the native magazine result,
controlled candidate workflow and remaining limits.

## Run report

`d1-run-report.py RUN_DIR` reads a finished or still-running lab run folder and writes
`RUN_DIR/report/report.md`, `timeline.json` and `contact-sheet.png`: identity and knobs, a
timeline (phases, cutscenes, triggers, join grant), stalls, emulator and server warning counts,
and per-frame brightness with the black spans. It only reads; it never touches the emulator or
servers.

```sh
python tools/ps4_setup/d1-run-report.py <run-folder>
```

## Mission object table

`d1-mission-objects.py WORLD` builds the per-mission object table for build 56578 from the user's own bundle
export (`D1_BUNDLES_DIR`) and packages (unpacked with the same recipe and `D1_TIGER_UNPACK`, `D1_OODLE_DIR`,
`D1_NAV_PACKAGES` as `d1-navmesh.py`): each row's name, kind and index, plus the trigger-volume boxes, nav-point
positions and trigger-to-volume bindings read from the content tags. It writes `tables/<world>__<group>.tsv` and
`objectives/<world>.json` under `D1_OBJECTS_OUT` (default `<D1_ROOT>/private/mission-objects`); the output is
game-derived, so it stays out of the repository. `lab/tower-route/goal.py --objectives` reads the JSON. Tests use
synthetic inputs only (`tests/test_mission_objects.py`).

```sh
python tools/ps4_setup/d1-mission-objects.py <world>
```

## Tower list for all three areas

`d1-tower-npcs.py --out LIST [--world-table OUT]` extends the hand list of Tower North
(`sensor-clients-city_tower_default1-squads.txt`, 15 squads) with the records of the plaza and underwatch
(bundle `0x80c7a31a`, 18 squads) and the hangar (bundle `0x80c7a2ee`, 16 squads) from `worlds/bundles.tsv`, so the
Gunsmith, Cryptarch, Postmaster, Vanguard and the other characters can be placed. `--world-table OUT` also writes a
copy of `world-table-tower.txt` whose Tower rows name the new list (keep both files in one folder, and serve with
`D1_AH_SENSOR_AUTHORITY=3,1,0` in the Tower sessions). It reads the repo's fixtures and writes only where you say.

This is a **diagnostic stand-in, not the original servers' values**: every new squad gets the record the Tower North
squads have (one member wanted in the first two variants, generation 2, no encounter), and which variant of a vendor
stands where is a guess. The real values should come from a live Tower capture (the private live captures include
Tower sessions); replace the stand-in when they are read. Ported from xpbeats00-sudo's `New-TowerNpcList.ps1`
(Platinum Banner), with their approval. Tests use synthetic inputs (`tests/test_tower_npcs.py`).

```sh
python tools/ps4_setup/d1-tower-npcs.py --out <dir>/sensor-clients-city_tower_all-areas.txt --world-table <dir>/world-table-tower.txt
```

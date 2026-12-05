# The unattended Tower route (56578)

One command plays A Guardian Rises from boot to the Tower with nobody at the pad. It boots, replays
the opening, fights through the Divide, the gate, Dock 13 and the hangar, then publishes the
post-game screens. It records the post-game tour, holds CONTINUE and lands in Tower North, where
the vendors sell.

    pwsh lab/tower-route/ending-run.ps1 -Name sense74

This is how the lab's runs are made. The defaults recreate run sense73 (31 October 2026).

## What it needs

- The lab set up as in `tools/ps4_setup/README.md`:
  - the project's emulator build (`tools/ps4_setup/shadps4-0.19.0-*.patch`);
  - your own 56578 copy;
  - the servers built from `ps4/d1-server` in the workspace's `d1-server/target/release`;
  - `D1_ROOT` (or the other `D1_*` locations) set.
- The served fixtures in `ps4/fixtures/56578`.
- The probes that read the executable statically (`static56578.py`) need your own decrypted
  `eboot.elf` (`D1_EBOOT`).
- Python with `numpy`, `Pillow` and `capstone` (`requirements.txt`), Git Bash, and the emulator window
  kept in front: input only reaches the focused window.

## The pieces

| Script | Role |
|---|---|
| `ending-run.ps1` | Starts `tools/ps4_setup/d1-agr-run.ps1` with the route's server settings, then the jobs below. `-BreachFallen` also serves the Breach Fallen after the rifle and has the replay fight them along its route (run sense97). `-Waves` serves the Breach by its own triggers instead (`agr-steps-divide-waves.txt`); the replay then fights stretch by stretch, re-arms the waves after a death and restarts from the nearest leg after a respawn. `-Steps <schedule>` serves another schedule. |
| `resume-waves.sh` | A supervised resume of a `-Waves` run after the rifle: stops the stuck replay, releases the pad, resumes from the leg nearest the Guardian, then runs `chain2.sh` if it reaches the Divide. |
| `agr-scripts-drive.sh` | A Guardian Rises under the script bridge (`tools/ps4_setup/d1-full-game.ps1`): from the spawn through the Wall, the Breach's light-up and the rifle to phase 3, by pad input (runs agr4–agr20, 6 November). |
| `agr-scripts-resume.sh` | After `agr-scripts-drive.sh`: the replay's legs from the rifle (`--resume-after-rifle --waves`, fighting the scripts' squads) to the Divide, then `chain2.sh` (run agr24, 7 November). |
| `chain2.sh` | After the replay reaches the Divide: walks (`nav.py`) and fights (`combat2.py`) through the gate, Dock 13 and the hangar until the mission's last squad is down. |
| `postgame5.sh` | Pushes the profile at the right moments (XP, completion, the Arcadia), then the scoreboard and phase 7, which bring up the post-game screens. |
| `capture51.sh` | Records from Dock 13 through the post-game tour. |
| `fight-moments.py` | Picks the best fight windows of a run (damage dealt and kills, from the combat logs) as offsets into a recording, for clips. |
| `continue-hold.sh` | Checks the recall gate, then holds CONTINUE and watches the departure to the Tower. |
| `combat2.py`, `fight.py`, `plates.py`, `health.py`, `read_vitals.py` | Find live enemies (nameplates, squad memory), aim and fire. |
| `combat_tactics.py` | The fighter's decisions as pure functions (super, grenade, line of sight, turrets); `combat2.py --tactics` wires them in (see below). |
| `bot/` | The walker that steers like a player (see below): `keys.py`, `steer.py`, `sim.py`, `walk.py`. |
| `nav.py`, `run.py`, `follow.py`, `seek.py`, `target.py`, `marker.py`, `release.py` | Walk the Guardian over positions it has walked before. |
| `where.py`, `squad-templates-readonly.py`, `find-bytes-readonly.py` | Read-only: the Guardian's position; each live squad's template variants, spawn points and node list; a byte search of the client's memory. |
| `alive.py` | Reads live squad counts from the activity host log. |
| `gamefocus.py` | Keeps the emulator window in front for input. |
| `abilities-check.py`, `tower-head-check.py` | Screen checks of a running lab: the ability icons (#134), and the Guardian's head in the Tower in the normal view and the wave emote (#128). |
| `probe-*.py`, `monitor-recall-departure-readonly.py`, `attach-readonly.py`, `static56578.py` | Read-only probes of the running client (and of the executable). Output goes to `STAGING/probes`. |
| `routepaths.py` | Where all of the above find the repository, the fixtures and the staging folder. |

### Walker recovery and the nav-point graph

`run.py`, `nav.py` and `seek.py` recover when stuck before they report it. **This is on by default in posted
mode only** (`D1_KEYS_POST=1` / `--post`); pass `--recover` / `--no-recover` to force it. Without it, and in
unposted mode, command lines and output are as before. Each stuck spell escalates, one stage per retry, and
logs every stage as a `recover:` line:

1. back off (S, 500 ms) and retry;
2. strafe 600 ms, left then right on alternate spells;
3. when standing 1.2 m or more above the lowest height seen in the last 90 s, step off: strafe the other
   way for 800 ms, then forward 800 ms;
4. jump forward (W + jump 900 ms, then W 1500 ms: the by-hand `d1-walk` timing);
5. `nav.py` only: exclude the leg the walker stuck on and re-plan from the nearest node (up to 2 times).

Only then does it report `stuck`. The timings and thresholds are lab tuning (`navgraph.py`, marked LAB).

`navgraph.py` builds a route graph from the game's own nav points, so new areas need no hand-placed nodes:

    python lab/tower-route/navgraph.py dump --out <STAGING>/navpoints.json      # needs the running emulator
    python lab/tower-route/nav.py ship --post --graph <STAGING>/navpoints.json [--graph-only] [--route walked.json]

`dump` runs `d1-world-probe.py navpoints --json --near 120` (`--radius` sets the 120). The dump holds positions
read from the game: keep it in the staging folder, not in the repository. Points within 6 m (ground plane) and
1.0 m of height share an edge; `--route` drops edges that a recorded route passes over at another height.
By default the graph is merged with the hand nodes (a hand name still works as a target); `--graph-only` uses
the game's points alone. `navgraph.py path --graph FILE X,Y X,Y` prints a route offline.

### Routes over the game's own nav mesh (`navmesh.py`, `nav.py --navmesh`)

The game's enemies path on a polygon mesh stored as tag class 0x8080059d in the `*_destination_*` packages
(one tag per world cell). `tools/ps4_setup/d1-navmesh.py` decodes it (the layout is in its docstring) and
`navmesh.py` plans over it, so a new area needs no hand-placed nodes. The mesh is read from your own packages
into a cache folder that is never in the repository:

    python tools/ps4_setup/d1-navmesh.py extract --family cosmo [--cache DIR]   # unpack_tag from the tiger build
    python tools/ps4_setup/d1-navmesh.py info                                   # tiles, polygons, portals
    python tools/ps4_setup/d1-navmesh.py path 123.9,-573.9,5.5 85,-560 [--compare route.json]
    python lab/tower-route/nav.py ship --navmesh <CACHE> --steer smooth --post

Locations come from `d1paths.py` (`D1_NAVMESH_CACHE`, default `<D1_ROOT>/private/navmesh-cache`;
`D1_NAV_PACKAGES`, `D1_TIGER_UNPACK`, `D1_OODLE_DIR` override the packages folder, the unpacker and the folder
with `oo2core_3_win64.dll`). (One local extraction of the cosmodrome family gave 22 tiles, about 8 MB; other builds or families will differ.)

`navmesh.py` joins polygons that share an edge (vertex indices) within a tile, polygons whose edges lie on one
line across tiles (seams, T-junctions), and overlapping polygons of neighbouring tiles. Plans with A* over
polygons (edge-midpoint costs), pulls the corridor tight with the simple stupid funnel (corners kept 0.3 m
off), gives z from the polygon planes and hands `bot/walk.py` `x,y,z,jump` points.
Floors are told apart by height (|dz| of 2 m), so start with the current z; a goal given as x,y takes the
cheapest floor. Two things the static mesh does not hold, both marked LAB:

- the tile's own links (decoded from its link table: an edge of one polygon to an edge of another, always
  the same kind in the tiles read, behaving like jump or drop points) are taken one way only, source to
  destination, cost 8 m extra, and the point they leave from carries the walker's jump flag;
- doors and thresholds cut the floor into islands (the hangar floor is one, the garage another), so islands
  within 4 m of each other at the same height are bridged both ways (`--navmesh-bridge M`, 0 = off).

Layer 0 is taken to be the on-foot player size; layers 1 and 2 are smaller, and `--navmesh-layer` selects one.
`nav.py --navmesh` loads only the tiles within 150 m of both ends and does not exclude a leg after a stuck report.
`tests/test_navmesh.py` uses synthetic meshes only; checks against real tiles are local and need the cache.

### Walking to a floor, and opening interactables

`nav.py` takes `x,y` (arrival is decided in x,y, as always) or `x,y,z`: the planner picks the floor at z and the
smooth walker (`--steer smooth`, `bot/walk.py --goal-z`) reports `done` only when the player is also within
`steer.ARRIVE_DZ` (2.5 m, LAB) of z. The Tower plaza stacks floors (seen in lab runs tc6/tc7, build 56578: a garden terrace near z 6 above the plaza floor near z -4 to -6.5), so a goal given as x,y,z
no longer reports done on the terrace above it. (`run.py` ignores z.)

`approach.py` visits the client's interactables to open a vendor unattended:

    python lab/tower-route/approach.py --navmesh <CACHE> [--n 3] [--near 40] [--min-radius 1.5] [--hold-ms 4000]
        [--out DIR] [--screenshots DIR] [--interactables FILE] [--dry-run]

It reads `d1-world-probe.py interactables --near N --json` (or a recorded file), keeps those with a radius of at
least `--min-radius`, nearest first, and for the first `--n`: snaps each onto the mesh on its own floor (the mesh
point nearest it, polygon centres and pulled-in corners, within 6 m), walks there with `nav.py x,y,z --post`,
turns in place to face the interactable (`bot/walk.py --face=X,Y --post`: only the right stick, until the facing is within
12 degrees or 4 s pass, LAB; a character vendor's Approach prompt shows only while the player looks at them; a failed
turn is logged and the hold still happens), saves an emulator frame (posted F12, copied from `--screenshots` or `$D1_SHADPS4/user/screenshots`), holds
Square (`d1-pad.ps1 -Post Hold:NumPad4:<ms>`), saves another frame and presses Circle twice. `approach.log`
records the distance of each stop (and skips an interactable when the walk did not end `done` and stopped farther than radius + 1 m, LAB) to the interactable and whether it is inside the radius. `--dry-run` lists
and plans without keys or walking. Tested offline only (`tests/test_approach.py`).

### The smooth walker (`bot/`, `nav.py --steer smooth`)

`run.py` stops, turns by a timed key press, then walks on. `bot/walk.py` steers like a player instead. About
15 times a second it reads position and facing, and `bot/steer.py` (pure functions, no I/O) returns the keys:

- pure pursuit on the route, corner-cut (Chaikin, two passes) except at jump points and segments flagged
  narrow; the look-ahead grows with speed (2.5 to 5 m);
- W held throughout; the right stick (J/L) is pulsed for a fraction of the tick in proportion to the heading
  error, so no tick sleeps longer than the tick; above 70 degrees of error it releases W and turns in place;
- sprint (L3 tap, re-tapped every 1.5 s as `run.py` does) when the next 8 m are straight within 15 degrees,
  and a one-tick W release before a bend over 60 degrees inside 3 m (this assumes lifting the stick ends the
  sprint);
- jumps at route points flagged `[x, y, z, 1]` (d1-walk's format) and at points at least 0.6 m higher than the
  current z within 3 m of path, holding NumPad2 for 300 ms;
- stuck (progress along the path under 1 m/s for 1 s): the `navgraph.py` stages above, played as tick-sized key
  sets, then `stuck`.

`bot/keys.py` diffs the wanted key set against the held keys each tick and releases everything on exit, in
posted and focused mode alike (it reuses `follow.key`). `bot/sim.py` is a 2D kinematic simulator (5 m/s walk,
7 m/s sprint, 2.76 rad/s turn, box obstacles, jump arc) with a fake clock; `tests/test_bot_steer.py` and
`tests/test_bot_keys.py` run the real loop on it. Those results are offline: the speeds and turn response are
working numbers, and every constant in `bot/steer.py` marked LAB is tuning to confirm in game.

    python lab/tower-route/nav.py fightroom --post --steer smooth --sprint       # default stays --steer run
    python lab/tower-route/bot/walk.py "x,y;x,y,z,1;x,y" --post [--walk] [--route-file route.json]

It prints `path <m> m in <s> s, average <m/s>` and the same last line as `run.py` (`done|stuck|timeout`).

Every loop that drives the game also moves a stick: an idle Guardian is sent back to orbit.
`tools/ps4_setup/d1-idle-guard.sh` covers the waits.

## Fighter tactics (`combat2.py --tactics {auto,on,off}`)

`--tactics` is **off by default, in posted mode too** (`auto` = off): in its first lab run (hr4, a single
run) it did worse than without; hangar fights vary a lot between runs, so this is one observation, not a measurement. Only `--tactics on` enables it; with it off the fighter behaves exactly as before.
`chain2.sh` passes neither today.

Fire first: a lock nearer than 5 m is always fired at (windows and glass read as no hit evidence), and under
damage (marker showing, or health down more than 0.3 in 2 s) a stationary target is shot, not backed away
from. A fast fall retreats below 0.8 health unless the target is within 5 m. Every tactic action is capped at
about a second, and a pass over 3 s logs `slow pass`.

- **Super** (hold Q + U 200 ms) when charged and: two or more live enemies within 15 m, or the target is a
  turret/heavy (stationary, or native health sum above 1.2) within 25 m, or health below 0.5 with an enemy
  within 12 m. "Charged" is the bottom "Super Charged" notice, read as its full-width cyan line (lab tuning
  from two runs' frames: y 893-895 of the 1936x1119 emulator frame), latched until used; after a use the cue is ignored for 120 s, since the
  notice may stay up. The notice is generic (any tutorial notice looks the same), so a different notice can
  fire the super early. Grenade (tap Q) at 8-25 m, at most once per 20 s. Melee (tap U) within reach as before.
  The round ends with `abilities super N grenade N melee N`.
- **Line of sight:** three aimed passes at a lock with no hit evidence (no native vital drop, no plate near the
  reticle, no hit in the last 3 s) mark it occluded: the fighter sidesteps (A/D alternating, 400-600 ms), skips
  that lock for 6 s and takes another target, preferring one that showed hits recently.
- **Stationary targets** (memory position within 0.3 m for 10 s): backs off (up to four times in a row) until
  15 m or more, never standing still nearer; after each burst steps behind `--cover` (else back and aside)
  for 1.5 s. Retreat starts at 0.65 health against stationary or heavy targets and waits (up to 8 s) for the
  bar to refill.

All thresholds are lab tuning from build 56578 runs, not game data.

## Walking to the current objective (`goal.py`)

`goal.py --status FILE --navmesh CACHE [--routes DIR] [--objectives FILE] [--post] [--max-s N] [--once] [--dry-run]` reads the
activity host's status file (run the host with `D1_AH_STATUS_FILE=FILE`). Each pass it does one of these:
- **Skip a cutscene.** While the last incident is `cinematic_started` or a cinematic row plays, it presses
  the game's Skip (nudge, cross, circle), at most `SKIP_MAX` times per cutscene, so a stale incident cannot
  hold it.
- **Walk to the objective.** It takes the first `active` objective with a nav ref (else the first
  `incoming`), looks up the nav point's position (`tools/ps4_setup/d1-world-probe.py navpoints --json`) and
  walks there with `nav.py x,y --navmesh CACHE --steer smooth`, stopping within 3 m (lab tuning).
- **Walk the phase's recorded route.** When the server names no position (A Guardian Rises' tutorial
  objectives are client-owned), it walks `DIR/<phase name>.json` with the smooth walker. It waits until the
  probe can read the Guardian, dismisses a notice first, and retries a failed route `ROUTE_TRIES` times
  `ROUTE_RETRY_S` apart.
- **Walk to the objective's own volume.** With `--objectives FILE` (the table `tools/ps4_setup/d1-mission-objects.py`
  writes; keys `0xGROUP/row`, matched to the status row without regard to case), an objective that has no nav
  ref from the server walks to the centre of its own trigger volume, else to its nav point, over `nav.py
  --navmesh`. It has arrived inside the volume (x/y within the half extents, z within the half extent or 2 m) or
  within 3 m of the nav point, using the Guardian position from `d1-world-probe.py player`. If `nav.py` finds no
  route (off the mesh, as inside the Wall) and `--routes` has the phase's recording, that route is walked
  instead. Without the table nothing changes.

It logs one line per pass. `--dry-run` only prints the decisions. Offline tests: `tests/test_goal_loop.py`.

In game (build 56578, runs gc4 and gc5, A Guardian Rises from the start):
- the loop skipped both opening cutscenes;
- the highway route (229 m in 32-34 s, gc4 and gc5) fired Enter the Wall;
- the loop walked the Breach route itself to the investigate-the-wall and weapon triggers (phase 3).
The routes are recordings kept outside the repository.

## Walking into a raid phase's region (`region_aim.py`)

`region_aim.py WORLD --phase N [--from X,Y[,Z] | --from phase:M] [--out DIR] [--navmesh CACHE] [--tables DIR]` plans, offline, the
walk the lab player takes into phase N's region instead of the forced teleport (which crashes the client). It prints:
- the region: the slice set. The world script's own `@phase("name", "region")` line gives the region name, and its
  FNV-1 is the region hash of the world's slice sets in `ps4/fixtures/56578/worlds/slice-sets.tsv`. The phase index is
  the position in the script (venus_raid_1: 4 is `bridge_phase03` in 128, 5 is `pit_phase01` in 136). `--regions P:R`
  overrides, as the activity table's `regions=` does;
- an aim point: a mesh floor point inside the phase's own trigger volume (`<phase>.tv_*` rows of the
  `d1-mission-objects.py` table; `tv_start`, else an `encounter` volume, else the first; quarantine, temp, container
  and kill volumes are skipped; a phase with no volume of its own takes another phase's of the same region and says so).
  This is a lab stand-in, not game data;
- the nav tiles and the island of the aim point. Tiles are matched by geometry (at least `--min-hits` polygon
  centres inside the script phases' volumes), because the nav index has no world column and no tag names a raid's
  tiles; `--tiles` names them by hand. Give the cache of one destination only
  (`d1-navmesh.py extract --family venus_destination --cache DIR`), since other destinations' tiles overlap in world
  coordinates;
- a route over those tiles, planned with no unchecked crossings first, then with 2 m ones (`--bridge 0,2.0`), written
  to `DIR/<phase name>.json` in the list-of-`[x, y, z, jump]` format `goal.py --routes DIR` reads.

Tables come from `d1-mission-objects.py WORLD --out DIR` (the tool uses `DIR/tables`). Everything it reads and writes
is derived from game data and stays outside the repository. Offline only: no walk of these routes is claimed.
Tests: `tests/test_region_aim.py`.

`follow_light.py` steers toward the Ghost's blue glow in the emulator's own frame (F12 screenshots, HUD
masked). Its glow test is lab tuning from gc4 frames.

Unproven:
- the mapping from a status ref `0xHASH/0x2C/N` to the probe's navpoints item `i == N` (in `resolve_nav()`);
- the probe's trigger-volume boxes, which are known to pair refs with the wrong boxes.
Next: a player walk mesh where the AI nav mesh has none (inside the Wall), objectives that need an
interaction, and combat.

# SPDX-License-Identifier: GPL-2.0-or-later
"""Walk toward the mission's current objective, read from the activity host's live status file.

    goal.py --status FILE --navmesh CACHE [--routes DIR] [--objectives FILE] [--post] [--max-s N] [--once] [--dry-run]
FILE is what the host writes when D1_AH_STATUS_FILE=<path> is set (status_file.rs, schema 1).
Each pass: probe the objective nav points (d1-world-probe.py navpoints --json), read the status, pick
the objective (first "active" with a nav ref, else first "incoming"), resolve its nav ref to a world
position and, if the Guardian is not there yet, run `nav.py x,y --navmesh CACHE --steer smooth`.
Presses the game's Skip while a cutscene plays (at most SKIP_MAX times per cutscene). When the server
names no objective position, walks the phase's recorded route (--routes DIR/<phase>.json) once the
Guardian is readable, with retries, dismissing a notice first. With --objectives FILE (the JSON that
tools/ps4_setup/d1-mission-objects.py writes) an objective without a server nav ref walks to its own
trigger volume's centre, else its nav point; nav.py finding no route falls back to the phase route. Not proven in game: the nav ref -> position mapping in
resolve_nav() is a hypothesis for a lab run to confirm or replace.
Exit code 0 when the run ends (--once, --dry-run pass, --max-s); argparse's 2 on bad usage.
"""
import argparse
import json
import re
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
PROBE = REPO / 'tools' / 'ps4_setup' / 'd1-world-probe.py'
NAV = HERE / 'nav.py'
PAD = REPO / 'tools' / 'ps4_setup' / 'd1-pad.ps1'
SKIP_KEYS = ('Hold:A:80,Hold:D:80', 'NumPad2', 'NumPad6')   # d1-agr-run.ps1's Skip: nudge, cross, circle
SKIP_EVERY_S = 6.0       # lab tuning: seconds between Skip presses while a cutscene plays

NAV_KIND = 0x2C          # build 56578: content kind of objective nav points (d1-world-probe.py NAV_KIND)
ARRIVE_M = 3.0           # lab tuning: planar distance at which an objective counts as reached
PASS_SLEEP_S = 1.0       # lab tuning: pause between passes while waiting
WALK_TIMEOUT_S = 120      # lab tuning: one nav.py leg
ROUTE_TIMEOUT_S = 240     # lab tuning: one recorded phase route
ROUTE_RETRY_S = 10.0      # lab tuning: seconds between tries of a failed route
ROUTE_TRIES = 3           # lab tuning: a route that fails (e.g. started before the Guardian exists) is retried
READY_RECHECK_S = 5.0     # lab tuning: seconds between Guardian-readiness probes while a route waits
SKIP_MAX = 8              # lab tuning: Skip presses for one cinematic_started before it counts as stale
PROBE_TIMEOUT_S = 30
SCHEMA = 1
REF_RE = re.compile(r'^0x([0-9A-Fa-f]{1,8})/0x([0-9A-Fa-f]+)/(\d+)$')


def load_status(path):
    """The status dict, or None for a missing, unreadable, partly written or wrong-schema file."""
    try:
        data = json.loads(Path(path).read_text(encoding='utf-8'))
    except (OSError, ValueError):
        return None
    if not isinstance(data, dict) or data.get('schema') != SCHEMA:
        return None
    return data


def parse_ref(s):
    """'0x80A1B2C3/0x2C/3' -> (0x80A1B2C3, 0x2C, 3), or None if it is not that shape."""
    if not isinstance(s, str):
        return None
    m = REF_RE.match(s.strip())
    return None if not m else (int(m.group(1), 16), int(m.group(2), 16), int(m.group(3)))


def load_objectives(path):
    """The mission-objects table (d1-mission-objects.py output) as {'0xgroup/row' lowercase: entry}, or None
    for a missing, unreadable or malformed file."""
    try:
        data = json.loads(Path(path).read_text(encoding='utf-8'))
    except (OSError, ValueError):
        return None
    if not isinstance(data, dict):
        return None
    return {str(k).lower(): v for k, v in data.items() if isinstance(v, dict)}


def table_entry(table, row):
    """The table entry for a status objective row ('0xGROUP/0x20/14' -> '0xgroup/14'), or None."""
    p = parse_ref(row)
    if not table or not p:
        return None
    return table.get('0x%08x/%d' % (p[0], p[2]))


def _vec3(v):
    if isinstance(v, (list, tuple)) and len(v) >= 3 and all(isinstance(x, (int, float)) for x in v[:3]):
        return tuple(float(x) for x in v[:3])
    return None


def table_target(entry):
    """(box, nav_pos) of a table entry: box is (centre, half) of the first volume that has one, or None."""
    box = None
    for b in (entry or {}).get('volume_boxes') or []:
        if isinstance(b, (list, tuple)) and len(b) == 2 and _vec3(b[0]) and _vec3(b[1]):
            box = (_vec3(b[0]), _vec3(b[1]))
            break
    return box, _vec3((entry or {}).get('nav_pos'))


def in_box(here, box, z_min_half=2.0):
    """Inside the volume: x/y within the half extents; z within the half extent or z_min_half metres,
    whichever is larger (z is ignored when here has none)."""
    c, h = box
    if abs(here[0] - c[0]) > h[0] or abs(here[1] - c[1]) > h[1]:
        return False
    return len(here) < 3 or abs(here[2] - c[2]) <= max(h[2], z_min_half)


def current_objective(status, table=None):
    """The first 'active' objective with a nav ref (or, with a table, a table position), else the first
    'incoming' one, else None (list order)."""
    def usable(o):
        if not isinstance(o, dict):
            return False
        if o.get('nav'):
            return True
        return table is not None and any(table_target(table_entry(table, o.get('row'))))
    objs = [o for o in (status or {}).get('objectives') or [] if usable(o)]
    for stage in ('active', 'incoming'):
        staged = [o for o in objs if o.get('stage') == stage]
        for o in staged:              # a position the server named wins over the table's
            if o.get('nav'):
                return o
        if staged:
            return staged[0]
    return None


def resolve_nav(ref, navpoints):
    """HYPOTHESIS (unverified): a status nav ref with type id 0x2C and type index N is the item with
    i == N in d1-world-probe's `navpoints` list (kind 0x2C of the current content bundle); the bundle
    hash is ignored. Returns (x, y, z) or None if the type id differs or no item matches. A lab run
    must confirm or replace this mapping.
    """
    p = parse_ref(ref)
    if not p or p[1] != NAV_KIND:
        return None
    for it in navpoints or []:
        if not isinstance(it, dict) or it.get('i') != p[2]:
            continue
        pos = it.get('position')
        if isinstance(pos, (list, tuple)) and len(pos) >= 3 and all(isinstance(v, (int, float)) for v in pos[:3]):
            return tuple(float(v) for v in pos[:3])
        return None
    return None


def decide(status, navpoints, here=None, table=None):
    """One action: ('wait', reason) | ('walk', (x,y,z), row[, 'table']) | ('arrived', row) | ('unresolved', ref).
    here is the Guardian's (x, y[, z]); without it the probe's own d2d (planar distance) is used.
    An objective with no server nav ref takes its position from the table: its volume's centre, else its
    nav point; arrival is inside the box, else within ARRIVE_M of the nav point (never without here)."""
    if not status:
        return ('wait', 'no status')
    last = status.get('last_incident') or {}
    if isinstance(last, dict) and last.get('name') == 'cinematic_started':
        return ('skip', 'cutscene playing (last incident cinematic_started)')
    if any(isinstance(c, dict) and c.get('state') == 'playing' for c in status.get('cinematics') or []):
        return ('skip', 'cinematic row playing')
    obj = current_objective(status, table)
    if obj is None:
        return ('wait', 'no objective')
    if not obj.get('nav'):
        box, npos = table_target(table_entry(table, obj.get('row')))
        if here is not None:
            if box and in_box(here, box):
                return ('arrived', obj.get('row'))
            if npos and ((npos[0] - here[0]) ** 2 + (npos[1] - here[1]) ** 2) ** 0.5 <= ARRIVE_M:
                return ('arrived', obj.get('row'))
        return ('walk', box[0] if box else npos, obj.get('row'), 'table')
    pos = resolve_nav(obj['nav'], navpoints)
    if pos is None:
        return ('unresolved', obj['nav'])
    if here is not None:
        d = ((pos[0] - here[0]) ** 2 + (pos[1] - here[1]) ** 2) ** 0.5
    else:
        idx = parse_ref(obj['nav'])[2]
        d = next((it.get('d2d') for it in navpoints if isinstance(it, dict) and it.get('i') == idx), None)
    if isinstance(d, (int, float)) and d <= ARRIVE_M:
        return ('arrived', obj.get('row'))
    return ('walk', pos, obj.get('row'))


def run_probe():
    """The probe's navpoints list, or [] when it fails."""
    try:
        r = subprocess.run([sys.executable, str(PROBE), 'navpoints', '--json'], capture_output=True, text=True,
                           timeout=PROBE_TIMEOUT_S)
        items = json.loads(r.stdout).get('navpoints')
        if not items:
            log(f'probe: no nav points (exit {r.returncode}): {(r.stderr or r.stdout).strip()[-200:]}')
        return items or []
    except (OSError, ValueError, subprocess.SubprocessError, AttributeError) as e:
        log(f'probe failed: {e}')
        return []


def run_here():
    """The Guardian's (x, y, z) from the probe, or None when it is unreadable."""
    try:
        r = subprocess.run([sys.executable, str(PROBE), 'player', '--json'], capture_output=True, text=True,
                           timeout=PROBE_TIMEOUT_S)
        return _vec3(((json.loads(r.stdout) or {}).get('player') or {}).get('position'))
    except (OSError, ValueError, subprocess.SubprocessError, AttributeError):
        return None


def run_walk(pos, navmesh, post):
    """Run nav.py to (x, y) over the mesh; returns its exit code (124 on timeout)."""
    cmd = [sys.executable, str(NAV), '--navmesh', str(navmesh), '--steer', 'smooth']
    if post:
        cmd.append('--post')
    cmd += ['--', f'{pos[0]:.2f},{pos[1]:.2f}']      # '--': a negative x is a target, not an option
    try:
        return subprocess.run(cmd, timeout=WALK_TIMEOUT_S).returncode
    except subprocess.TimeoutExpired:
        return 124


def press_skip(post):
    """Press the game's Skip (the same keys as d1-agr-run.ps1). Returns True when every press ran."""
    ok = True
    for keys in SKIP_KEYS:
        cmd = ['powershell', '-NoProfile', '-File', str(PAD)] + (['-Post'] if post else []) + [keys]
        try:
            ok &= subprocess.run(cmd, capture_output=True, timeout=20).returncode == 0
        except (OSError, subprocess.SubprocessError):
            ok = False
        time.sleep(0.5)
    return ok


def dismiss_notice(post):
    """Circle, which dismisses an on-screen notice (gc2/gc4: 'Super Charged' held the Guardian still)."""
    cmd = ['powershell', '-NoProfile', '-File', str(PAD)] + (['-Post'] if post else []) + ['NumPad6']
    try:
        subprocess.run(cmd, capture_output=True, timeout=20)
    except (OSError, subprocess.SubprocessError):
        pass


def guardian_ready():
    """True when the probe can read the local Guardian (no route is started before it exists: gc4, gc5)."""
    try:
        r = subprocess.run([sys.executable, str(PROBE), 'player'], capture_output=True, text=True, timeout=PROBE_TIMEOUT_S)
        return 'position=(' in r.stdout
    except (OSError, subprocess.SubprocessError):
        return False


def run_route(path, post):
    """Walk a recorded route ([x, y, z(, jump)] points) with the smooth walker; returns its exit code.
    A notice is dismissed first."""
    dismiss_notice(post)
    cmd = [sys.executable, str(HERE / 'bot' / 'walk.py'), '--route-file', str(path), '--max-s', str(ROUTE_TIMEOUT_S - 10)]
    if post:
        cmd.append('--post')
    try:
        return subprocess.run(cmd, timeout=ROUTE_TIMEOUT_S).returncode
    except subprocess.TimeoutExpired:
        return 124


def phase_route(routes, phase, walked):
    """The recorded route for this phase (<routes>/<phase name>.json), if there is one not yet walked."""
    if not routes or not phase or walked.get(phase) == 'done' or walked.get(phase, 0) >= ROUTE_TRIES:
        return None
    p = Path(routes) / f'{phase}.json'
    return p if p.is_file() else None


def log(msg):
    print(time.strftime('%H:%M:%S'), msg, flush=True)


def route_ready(a, phase, ready):
    """Dry runs are always ready; otherwise ask ready(), and when the Guardian is not readable yet wait
    READY_RECHECK_S before asking again (one probe process per check)."""
    if a.dry_run:
        return True
    if ready():
        return True
    a.route_retry_at[phase] = time.time() + READY_RECHECK_S
    return False


def unstale(a, st):
    """A cinematic_started that has had SKIP_MAX presses without any newer incident is stale (the cutscene
    ended without a later incident): drop it, so the loop goes back to objectives and routes."""
    last = (st or {}).get('last_incident') or {}
    if isinstance(last, dict) and last.get('name') == 'cinematic_started':
        key = last.get('t_ms')
        if a.skip_counts.get(key, 0) >= SKIP_MAX:
            return dict(st, last_incident=None)
    return st


def walk_route(a, ph, rp, desc, route):
    """Walk the phase's recorded route (or just log it in a dry run); updates the retry bookkeeping."""
    if a.dry_run:
        a.walked_phases[ph] = 'done'
        log(f'{desc} route {rp.name} [dry-run]')
    else:
        code = route(rp, a.post)
        a.walked_phases[ph] = 'done' if code == 0 else a.walked_phases.get(ph, 0) + 1
        a.route_retry_at[ph] = time.time() + ROUTE_RETRY_S
        log(f'{desc} route {rp.name} exit={code}')


def _cutscene(st):
    last = (st or {}).get('last_incident') or {}
    return (isinstance(last, dict) and last.get('name') == 'cinematic_started') or any(
        isinstance(c, dict) and c.get('state') == 'playing' for c in (st or {}).get('cinematics') or [])


def one_pass(a, probe=run_probe, walk=run_walk, skip=press_skip, route=run_route, ready=guardian_ready, here=run_here):
    """One decision pass; returns the action."""
    nav = probe()
    st = unstale(a, load_status(a.status))
    table = getattr(a, 'table', None)
    # Only a table walk needs the Guardian's position (arrival in the box); probe it only then.
    cur = current_objective(st, table) if table else None
    needs_here = cur is not None and not cur.get('nav') and not _cutscene(st)
    act = decide(st, nav, here() if needs_here else None, table)
    ph = ((st or {}).get('phase') or {}).get('name')
    obj = current_objective(st, table) or {}
    desc = f'phase={ph} objective={obj.get("row")}/{obj.get("stage")} ref={obj.get("nav")}'
    if act[0] == 'walk':
        x, y, z = act[1]
        if a.dry_run:
            log(f'{desc} walk to ({x:.1f}, {y:.1f}, {z:.1f}) [dry-run]')
        else:
            code = walk(act[1], a.navmesh, a.post)
            log(f'{desc} walk to ({x:.1f}, {y:.1f}, {z:.1f}) exit={code}')
            if code != 0 and len(act) > 3 and (rp := phase_route(a.routes, ph, a.walked_phases)) is not None \
                    and time.time() >= a.route_retry_at.get(ph, 0.0) and route_ready(a, ph, ready):
                log(f'{desc} no route over the nav mesh: falling back to the phase route')   # off-mesh (inside the Wall)
                walk_route(a, ph, rp, desc, route)
                act = ('route', str(rp))
    elif act[0] == 'skip':
        if a.dry_run:
            log(f'{desc} skip: {act[1]} [dry-run]')
        else:
            key = ((st or {}).get('last_incident') or {}).get('t_ms')
            a.skip_counts[key] = a.skip_counts.get(key, 0) + 1
            log(f'{desc} skip: {act[1]} pressed={skip(a.post)}')
    elif act[0] == 'wait' and (rp := phase_route(a.routes, ph, a.walked_phases)) is not None \
            and time.time() >= a.route_retry_at.get(ph, 0.0) and route_ready(a, ph, ready):
        # The server named no position (e.g. a client-owned tutorial objective): walk this phase's recorded route.
        walk_route(a, ph, rp, desc, route)
        act = ('route', str(rp))
    elif act[0] == 'wait':
        log(f'{desc} wait: {act[1]}')
    elif act[0] == 'arrived':
        log(f'{desc} arrived')
    else:
        log(f'{desc} unresolved')
    return act


def main(argv=None, probe=run_probe, walk=run_walk, sleep=time.sleep, skip=press_skip, route=run_route, ready=lambda: True,
         here=run_here):
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--status', required=True, help='the host status JSON (D1_AH_STATUS_FILE)')
    ap.add_argument('--navmesh', required=True, metavar='CACHE', help='nav mesh tag cache for nav.py')
    ap.add_argument('--post', action='store_true', help='post keys to the emulator window (desktop locked)')
    ap.add_argument('--max-s', type=float, default=600, help='stop after this many seconds')
    ap.add_argument('--once', action='store_true', help='a single pass')
    ap.add_argument('--dry-run', action='store_true', help='print decisions without walking')
    ap.add_argument('--routes', metavar='DIR', help='recorded routes by phase name (<phase>.json), walked once each when '
                                                    'the server names no objective position')
    ap.add_argument('--objectives', metavar='FILE', help='mission-objects table (tools/ps4_setup/d1-mission-objects.py): '
                                                         "walk to an objective's own volume or nav point")
    a = ap.parse_args(argv)
    a.table = load_objectives(a.objectives) if a.objectives else None
    if a.objectives and a.table is None:
        ap.error(f'--objectives: cannot read a table from {a.objectives}')
    a.walked_phases = {}      # phase -> failed tries, or 'done'
    a.route_retry_at = {}     # phase -> earliest time for the next try
    a.skip_counts = {}        # cinematic_started t_ms -> Skip presses so far
    if not a.max_s > 0:           # also rejects nan
        ap.error('--max-s must be a positive number of seconds')
    end = time.time() + a.max_s
    while True:
        act = one_pass(a, probe, walk, skip, route, ready, here)
        if a.once or time.time() >= end:
            return 0
        sleep(SKIP_EVERY_S if act[0] == 'skip' else PASS_SLEEP_S)   # every pass: a failing walk cannot spin the loop


if __name__ == '__main__':
    sys.exit(main(ready=guardian_ready))

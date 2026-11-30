# SPDX-License-Identifier: GPL-2.0-or-later
"""Walk toward the mission's current objective, read from the activity host's live status file.

    goal.py --status FILE --navmesh CACHE [--routes DIR] [--post] [--max-s N] [--once] [--dry-run]
FILE is what the host writes when D1_AH_STATUS_FILE=<path> is set (status_file.rs, schema 1).
Each pass: probe the objective nav points (d1-world-probe.py navpoints --json), read the status, pick
the objective (first "active" with a nav ref, else first "incoming"), resolve its nav ref to a world
position and, if the Guardian is not there yet, run `nav.py x,y --navmesh CACHE --steer smooth`.
Presses the game's Skip while a cutscene plays (at most SKIP_MAX times per cutscene). When the server
names no objective position, walks the phase's recorded route (--routes DIR/<phase>.json) once the
Guardian is readable, with retries, dismissing a notice first. Not proven in game: the nav ref -> position mapping in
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


def current_objective(status):
    """The first 'active' objective with a nav ref, else the first 'incoming' one, else None (list order)."""
    objs = [o for o in (status or {}).get('objectives') or [] if isinstance(o, dict) and o.get('nav')]
    for stage in ('active', 'incoming'):
        for o in objs:
            if o.get('stage') == stage:
                return o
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


def decide(status, navpoints, here=None):
    """One action: ('wait', reason) | ('walk', (x,y,z), row) | ('arrived', row) | ('unresolved', ref).
    here is the Guardian's (x, y[, z]); without it the probe's own d2d (planar distance) is used."""
    if not status:
        return ('wait', 'no status')
    last = status.get('last_incident') or {}
    if isinstance(last, dict) and last.get('name') == 'cinematic_started':
        return ('skip', 'cutscene playing (last incident cinematic_started)')
    if any(isinstance(c, dict) and c.get('state') == 'playing' for c in status.get('cinematics') or []):
        return ('skip', 'cinematic row playing')
    obj = current_objective(status)
    if obj is None:
        return ('wait', 'no objective')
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


def one_pass(a, probe=run_probe, walk=run_walk, skip=press_skip, route=run_route, ready=guardian_ready):
    """One decision pass; returns the action."""
    nav = probe()
    st = unstale(a, load_status(a.status))
    act = decide(st, nav)
    ph = ((st or {}).get('phase') or {}).get('name')
    obj = current_objective(st) or {}
    desc = f'phase={ph} objective={obj.get("row")}/{obj.get("stage")} ref={obj.get("nav")}'
    if act[0] == 'walk':
        x, y, z = act[1]
        if a.dry_run:
            log(f'{desc} walk to ({x:.1f}, {y:.1f}, {z:.1f}) [dry-run]')
        else:
            code = walk(act[1], a.navmesh, a.post)
            log(f'{desc} walk to ({x:.1f}, {y:.1f}, {z:.1f}) exit={code}')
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
        if a.dry_run:
            a.walked_phases[ph] = 'done'
            log(f'{desc} route {rp.name} [dry-run]')
        else:
            code = route(rp, a.post)
            a.walked_phases[ph] = 'done' if code == 0 else a.walked_phases.get(ph, 0) + 1
            a.route_retry_at[ph] = time.time() + ROUTE_RETRY_S
            log(f'{desc} route {rp.name} exit={code}')
        act = ('route', str(rp))
    elif act[0] == 'wait':
        log(f'{desc} wait: {act[1]}')
    elif act[0] == 'arrived':
        log(f'{desc} arrived')
    else:
        log(f'{desc} unresolved')
    return act


def main(argv=None, probe=run_probe, walk=run_walk, sleep=time.sleep, skip=press_skip, route=run_route, ready=lambda: True):
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--status', required=True, help='the host status JSON (D1_AH_STATUS_FILE)')
    ap.add_argument('--navmesh', required=True, metavar='CACHE', help='nav mesh tag cache for nav.py')
    ap.add_argument('--post', action='store_true', help='post keys to the emulator window (desktop locked)')
    ap.add_argument('--max-s', type=float, default=600, help='stop after this many seconds')
    ap.add_argument('--once', action='store_true', help='a single pass')
    ap.add_argument('--dry-run', action='store_true', help='print decisions without walking')
    ap.add_argument('--routes', metavar='DIR', help='recorded routes by phase name (<phase>.json), walked once each when '
                                                    'the server names no objective position')
    a = ap.parse_args(argv)
    a.walked_phases = {}      # phase -> failed tries, or 'done'
    a.route_retry_at = {}     # phase -> earliest time for the next try
    a.skip_counts = {}        # cinematic_started t_ms -> Skip presses so far
    if not a.max_s > 0:           # also rejects nan
        ap.error('--max-s must be a positive number of seconds')
    end = time.time() + a.max_s
    while True:
        act = one_pass(a, probe, walk, skip, route, ready)
        if a.once or time.time() >= end:
            return 0
        sleep(SKIP_EVERY_S if act[0] == 'skip' else PASS_SLEEP_S)   # every pass: a failing walk cannot spin the loop


if __name__ == '__main__':
    sys.exit(main(ready=guardian_ready))

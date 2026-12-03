# SPDX-License-Identifier: GPL-2.0-or-later
"""Visit the client's interactables and hold Square at each (build 56578), e.g. to open a Tower vendor.

    approach.py --navmesh CACHE [--n 3] [--near 40] [--min-radius 1.5] [--hold-ms 4000] [--out DIR]
                [--screenshots DIR] [--interactables FILE] [--dry-run]
Lists the interactables (d1-world-probe.py interactables --near N --json, or --interactables FILE), keeps
those with a radius of at least --min-radius, nearest first, and for the first --n of them: finds the mesh
point on the interactable's own floor (|dz| < FLOOR_DZ) nearest to it, walks there (`nav.py x,y,z --navmesh
CACHE --steer smooth --post`, which reports done only on that floor),
turns the Guardian in place to face the interactable (`bot/walk.py --face=X,Y --post`; a character vendor's
Approach prompt shows only while the player looks at them), then saves an emulator frame (posted F12), holds
Square, saves another frame and presses Circle twice. A face that times out is logged and the hold still happens.
--dry-run lists and plans only: no keys, no walking. --out (default: a new folder under the system temp dir, printed) receives interactables.json, approach.log and
shot-approach<i>-before/after.png. Frames are copied from --screenshots, default $D1_SHADPS4/user/screenshots;
without either they are skipped. The log reports each stop's distance to the interactable and whether it is
inside its radius.
Every constant marked LAB is tuning from one lab session, not a game value.
"""
import argparse
import json
import math
import os
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
PROBE = REPO / 'tools' / 'ps4_setup' / 'd1-world-probe.py'
PAD = REPO / 'tools' / 'ps4_setup' / 'd1-pad.ps1'
sys.path.insert(0, str(HERE))

# LAB: tuning.
FLOOR_DZ = 2.5          # m: a mesh polygon is on the interactable's floor within this height
SNAP_MAX = 6.0          # m: no mesh point this close (in xy) on its floor = skip the interactable
EDGE_PULL = 0.25        # a polygon corner is pulled this far toward its centre (the walker keeps off edges)
WALK_MAX_S = 60
PROBE_TIMEOUT_S = 60
SHOT_WAIT_S = 2.0
SHOT_STABLE_S, SHOT_STABLE_MAX_S = 0.3, 3.0   # a frame file is copied once its size holds across two checks
IMAGE_EXT = ('.png', '.jpg', '.jpeg', '.bmp')
INTERACT_SLACK = 1.0    # LAB: a walk that did not end done still interacts within radius + this many m
FACE_MAX_S = 4.0        # LAB: seconds the face step may turn before the hold starts anyway
HOLD_MS = 4000          # LAB: posted Square hold. Runs tc8-tc11 (build 56578): 1.8 s opened a kiosk but no character
                        # vendor's Approach; 4.0 s opened Eva Levante's screen (tc11).


def usable(items, min_radius):
    """Interactables with a position, a distance and a radius of at least min_radius, nearest first."""
    out = [i for i in items if i.get('position') and len(i['position']) >= 3 and i.get('distance') is not None
           and i.get('radius') is not None and i['radius'] >= min_radius]
    return sorted(out, key=lambda i: i['distance'])


def snap(mesh, pos, floor_dz=FLOOR_DZ, max_xy=SNAP_MAX):
    """(x, y, z, distance in xy to pos) of the mesh point on pos's own floor nearest to pos, or None.
    Candidates are each polygon's centre, its corners and edge midpoints pulled toward the centre, so the stop can lie
    inside the interactable's radius when the floor reaches it."""
    x, y, z = pos[:3]
    best = None
    for p, c in enumerate(mesh.cent):
        if abs(c[2] - z) >= floor_dz:
            continue
        poly = mesh.polys[p]
        edge = [tuple((a[i] + b[i]) / 2 for i in range(3)) for a, b in zip(poly, poly[1:] + poly[:1])]
        cands = [c] + [tuple(c[i] + (v[i] - c[i]) * (1 - EDGE_PULL) for i in range(3)) for v in poly + edge]
        for q in cands:
            d = math.hypot(q[0] - x, q[1] - y)
            if best is None or d < best[3]:
                best = (q[0], q[1], q[2], d)
    if best is None or best[3] > max_xy:
        return None
    return best


def goal_arg(pt):
    return f'{pt[0]:.1f},{pt[1]:.1f},{pt[2]:.1f}'


def parse_done(line):
    """(x, y, z) from a walker end line such as 'done (1.0, 2.0, 3.0) after 12.0 s' (synthetic), else None."""
    if '(' not in line or ')' not in line:
        return None
    try:
        v = [float(t) for t in line[line.index('(') + 1:line.index(')')].split(',')]
    except ValueError:
        return None
    return tuple(v) if len(v) == 3 else None


def parse_status(line):
    """The walker's end status (done, stuck, timeout) from its last line, else None."""
    w = line.split(None, 1)[0] if line.split() else ''
    return w if w in ('done', 'stuck', 'timeout') else None


def face_arg(pos):
    return f'--face={pos[0]:.2f},{pos[1]:.2f}'


def parse_face_line(line):
    """(faced, yaw_err in degrees or None) from walk.py --face's last line, e.g. 'faced (1.0, 2.0, 3.0) yaw_err=4.2
    after 0.6 s' or 'face timeout (...) yaw_err=-40.0 after 4.0 s' (synthetic); (False, None) for anything else."""
    faced = line.startswith('faced')
    err = None
    if 'yaw_err=' in line:
        try:
            err = float(line.split('yaw_err=', 1)[1].split()[0])
        except (ValueError, IndexError):
            err = None
    return (faced, err) if faced or line.startswith('face timeout') else (False, None)


def may_interact(status, end, pos, radius, floor_dz=FLOOR_DZ, slack=INTERACT_SLACK):
    """(ok, why): interact after a walk that ended done, or whose final position is within radius + slack
    of the interactable and within floor_dz in z."""
    if status == 'done':
        return True, 'done'
    if end is None:
        return False, f'walk ended {status or "unknown"}, no final position'
    d = math.dist(end[:2], pos[:2])
    if d <= radius + slack and abs(end[2] - pos[2]) <= floor_dz:
        return True, f'{status or "unknown"} but {d:.1f} m away, inside radius + {slack:g} m'
    return False, f'walk ended {status or "unknown"} at ({end[0]:.1f}, {end[1]:.1f}, {end[2]:.1f}), {d:.1f} m away'


class NoWindow(Exception):
    pass


def parse_interactables(text):
    """The interactables list from the probe's output (JSON, possibly after log lines); raises ValueError
    with the probe's error text, or if the list is not allocated (client not in a world yet)."""
    d = json.loads(text[text.index('{'):])
    if d.get('error'):
        raise ValueError(f'probe error: {d["error"]}')
    if d.get('interactables') is None:
        raise ValueError('client not in a world yet (interactable list not allocated)')
    return d['interactables']


class Run:
    def __init__(self, a):
        self.a = a
        self.out = Path(a.out or tempfile.mkdtemp(prefix='approach-'))
        print(f'output folder: {self.out}', flush=True)
        self.out.mkdir(parents=True, exist_ok=True)
        self.log = open(self.out / 'approach.log', 'a', encoding='utf-8')
        sh = a.screenshots or (os.environ.get('D1_SHADPS4') and str(Path(os.environ['D1_SHADPS4']) / 'user' / 'screenshots'))
        self.shots = Path(sh) if sh else None

    def note(self, s):
        line = time.strftime('%H:%M:%S ') + s
        print(line, flush=True)
        self.log.write(line + '\n')
        self.log.flush()

    def pad(self, keys):
        r = subprocess.run(['powershell', '-NoProfile', '-File', str(PAD), '-Post', keys], capture_output=True,
                           text=True)
        if r.returncode:
            err = ((r.stderr or r.stdout).strip().splitlines() or ['?'])[-1]
            self.note(f'pad {keys}: exit {r.returncode}: {err}')
            if 'No shadPS4 window' in (r.stderr + r.stdout):
                raise NoWindow('no shadPS4 window: is the emulator running?')

    def shot(self, tag):
        if self.shots is None:
            self.note(f'shot {tag}: skipped (no --screenshots and no D1_SHADPS4)')
            return
        t = time.time()
        self.pad('F12')
        time.sleep(SHOT_WAIT_S)
        new = [f for f in self.shots.glob('*') if f.is_file() and f.suffix.lower() in IMAGE_EXT
               and f.stat().st_mtime >= t - 1]
        if new:
            f = max(new, key=lambda f: f.stat().st_mtime)
            waited, size = 0.0, -1
            while waited < SHOT_STABLE_MAX_S:
                now = f.stat().st_size
                if now == size:
                    break
                size = now
                time.sleep(SHOT_STABLE_S)
                waited += SHOT_STABLE_S
            shutil.copy(f, self.out / f'shot-{tag}{f.suffix.lower()}')
            self.note(f'shot {tag}')
        else:
            self.note(f'shot {tag}: no file')

    def face(self, tag, pos):
        """Turn toward the interactable's x,y; log the walker's last line. The hold happens either way."""
        res = subprocess.run([sys.executable, str(HERE / 'bot' / 'walk.py'), face_arg(pos), '--post',
                              '--max-s', str(FACE_MAX_S)], cwd=HERE, capture_output=True, text=True)
        last = (res.stdout.strip().splitlines() or ['?'])[-1]
        faced, err = parse_face_line(last)
        self.note(f'{tag}: {last}' + ('' if faced else '; not facing it, holding anyway'))
        return faced

    def interactables(self):
        a = self.a
        if a.interactables:
            text = Path(a.interactables).read_text(encoding='utf-8')
        else:
            r = subprocess.run([sys.executable, str(PROBE), 'interactables', '--near', str(a.near), '--json'],
                               capture_output=True, text=True, timeout=PROBE_TIMEOUT_S)
            text = r.stdout
            (self.out / 'interactables.json').write_text(text, encoding='utf-8')
        try:
            return parse_interactables(text)
        except ValueError as e:
            self.note(str(e) if 'probe error' in str(e) or 'not in a world' in str(e)
                      else 'no interactables json: ' + text[-300:])
            return None

    def go(self):
        try:
            return self.visit()
        except NoWindow as e:
            self.note(str(e))
            return 2

    def visit(self):
        a = self.a
        items = self.interactables()
        if items is None:
            return 1
        items = sorted([i for i in items if i.get('position') and i.get('distance') is not None],
                       key=lambda i: i['distance'])
        self.note(f'{len(items)} interactables within {a.near} m; nearest: ' + '; '.join(
            f"{i['position']} r={i.get('radius')} d={i['distance']} ref={i.get('ref')}" for i in items[:8]))
        import navmesh
        mesh = navmesh.load_cache(a.navmesh, 0, bridge=0, built_dir=os.path.join(a.navmesh, 'built'))
        for i in items:
            if i.get('radius') is None:
                self.note(f'skipped {i["position"]} ref={i.get("ref")}: radius unknown')
        for k, it in enumerate(usable(items, a.min_radius)[:a.n], 1):
            pos, r = it['position'], it['radius']
            sp = snap(mesh, pos)
            if sp is None:
                self.note(f'#{k} {pos}: no mesh within {SNAP_MAX:g} m on its floor')
                continue
            goal = goal_arg(sp)
            tag = f'#{k} interactable {pos} ref={it.get("ref")} r={r}'
            if a.dry_run:
                self.note(f'{tag}: would walk to {goal} ({sp[3]:.1f} m from it, '
                          f'{"inside" if sp[3] <= r else "outside"} its radius)')
                continue
            res = subprocess.run([sys.executable, str(HERE / 'nav.py'), goal, '--navmesh', a.navmesh, '--steer',
                                  'smooth', '--post', '--max-s', str(WALK_MAX_S), '--navmesh-bridge', '0'],
                                 cwd=HERE, capture_output=True, text=True)
            last = (res.stdout.strip().splitlines() or ['?'])[-1]
            end = parse_done(last)
            where = ''
            if end:
                d = math.dist(end, pos)
                where = f'; stopped {d:.1f} m from it ({"inside" if d <= r else "outside"} its radius)'
            self.note(f'{tag}: walked to {goal}: {last}{where}')
            ok, why = may_interact(parse_status(last), end, pos, r)
            if not ok:
                self.note(f'{tag}: skipped: {why}')
                continue
            self.face(tag, pos)
            self.shot(f'approach{k}-before')
            self.pad(f'Hold:NumPad4:{a.hold_ms}')
            time.sleep(a.hold_ms / 1000 + 1.5)
            self.shot(f'approach{k}-after')
            self.pad('NumPad6')
            time.sleep(1.5)
            self.pad('NumPad6')
            time.sleep(2)
        self.note('done')
        return 0


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument('--navmesh', required=True, help='the nav mesh cache folder (nav.py --navmesh)')
    ap.add_argument('--n', type=int, default=3)
    ap.add_argument('--near', type=float, default=40)
    ap.add_argument('--min-radius', type=float, default=1.5)
    ap.add_argument('--hold-ms', type=int, default=HOLD_MS,
                    help='how long Square is held (posted keys); see HOLD_MS')
    ap.add_argument('--out', default=None, help='default: a new folder under the system temp dir')
    ap.add_argument('--screenshots', default=None)
    ap.add_argument('--interactables', default=None, help='a recorded probe JSON instead of running the probe')
    ap.add_argument('--dry-run', action='store_true', help='list and plan only: no keys, no walking')
    return Run(ap.parse_args(argv)).go()


if __name__ == '__main__':
    sys.exit(main())

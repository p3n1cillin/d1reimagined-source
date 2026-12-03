# SPDX-License-Identifier: GPL-2.0-or-later
"""The fixed-rate walking loop (56578): every tick read position and yaw, ask bot/steer.py what to do and
apply the keys through bot/keys.py. Walks the same point lists as run.py and prints the same last line.

    walk.py "x,y;x,y[,z[,jump]];..." [--tol 1.5] [--max-s 60] [--walk] [--post] [--route-file FILE]
    walk.py --face=X,Y [--post] [--max-s 4] [--tol-deg 12]      (turn in place toward X,Y; no movement keys)
Points are x,y or x,y,z,jump (d1-walk's route format; z may be empty). Exit 3 on a unit change (death).
The loop never sleeps longer than one tick: a partial right-stick pulse is the turn duty inside the tick.
"""
import argparse, math, os, sys, time

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
from bot import keys as keymod, steer  # noqa: E402

PULSE_FULL = 0.95        # LAB: a turn duty above this holds the stick the whole tick
PULSE_MIN_S = 0.012      # LAB: shorter key presses are not sent
FACE_TOL_DEG = 12.0      # LAB: facing within this of the bearing counts as facing (a vendor prompt needs a look, not an aim)
FACE_MAX_S = 4.0         # LAB: give up turning after this long
MAX_READ_GAPS = 25       # transient unavailable reads ridden out (run.py's limit)


def walk(points, io, send, tol=1.5, max_s=60.0, sprint=True, recover=True, dt=steer.TICK, log=print, goal_z=None):
    """Walk `points` with io (clock/sleep/read) and send(name, down). Returns a result dict:
    end done|stuck|timeout, x y z, path_length, time, avg_speed, ticks, max_tick_s."""
    st = steer.Steerer(points, tol=tol, sprint=sprint, recover=recover, dt=dt, goal_z=goal_z)
    kl = keymod.KeyLayer(send)
    t_start = io.clock()
    deadline, gaps, ticks, max_tick, prev_tick = t_start, 0, 0, 0.0, None
    end, pos = 'timeout', (None, None, None)
    try:
        while True:
            now = io.clock()
            if now - t_start >= max_s:
                break
            try:
                x, y, z, yaw = io.read()
            except RuntimeError as e:
                if 'changed' in str(e) or gaps >= MAX_READ_GAPS:
                    raise
                gaps += 1
                io.sleep(dt)
                continue
            gaps = 0
            now = io.clock()
            if prev_tick is not None:
                max_tick = max(max_tick, now - prev_tick)
            prev_tick = now
            ticks += 1
            pos = (x, y, z)
            cmd = st.step(now, x, y, z, yaw)
            for n in cmd.notes:
                log(n)
            if cmd.status != 'run':
                end = cmd.status
                break
            want = set(cmd.keys)
            pulse = 0.0
            if abs(cmd.turn) * dt >= PULSE_MIN_S:
                tk = 'J' if cmd.turn > 0 else 'L'
                want.add(tk)
                if abs(cmd.turn) < PULSE_FULL:
                    pulse = abs(cmd.turn) * dt
            kl.apply(want)
            if pulse:
                io.sleep(pulse)
                kl.apply(want - {'J', 'L'})
            deadline += dt
            rest = deadline - io.clock()
            if rest > 0:
                io.sleep(rest)
            else:
                deadline = io.clock()          # late: do not try to catch up with a burst of ticks
    finally:
        kl.release_all()
    rep = st.report(io.clock())
    res = {'end': end, 'x': pos[0], 'y': pos[1], 'z': pos[2], 'ticks': ticks, 'max_tick_s': max_tick, **rep}
    return res


def face_step(x, y, yaw, target, tol_deg=FACE_TOL_DEG, dt=steer.TICK):
    """One control step of turning in place toward target (x, y): (turn, err_deg). turn is a right-stick duty in
    [-1, 1] (positive = left, J), 0.0 when within tol_deg or inside steer.DEADBAND. err_deg is the signed yaw
    error in degrees (positive = the target is to the left). Pure: no I/O, no clock."""
    err = steer.wrap(math.atan2(target[1] - y, target[0] - x) - yaw)
    deg = math.degrees(err)
    if abs(deg) <= tol_deg or abs(err) < steer.DEADBAND:
        return 0.0, deg
    return max(-1.0, min(1.0, steer.KP * err / (steer.YAW_RATE * dt))), deg


def face(target, io, send, tol_deg=FACE_TOL_DEG, max_s=FACE_MAX_S, dt=steer.TICK):
    """Turn in place toward target (x, y) with only the right stick (J/L) until face_step reports within tol_deg
    or max_s passes. Returns {'end': 'faced'|'timeout', x, y, z, yaw_err_deg, time, ticks}. A read that stays
    unavailable (or a unit change, which raises) propagates like walk()."""
    kl = keymod.KeyLayer(send)
    t_start = io.clock()
    deadline, gaps, ticks = t_start, 0, 0
    end, pos, err = 'timeout', (None, None, None), None
    try:
        while io.clock() - t_start < max_s:
            try:
                x, y, z, yaw = io.read()
            except RuntimeError as e:
                if 'changed' in str(e) or gaps >= MAX_READ_GAPS:
                    raise
                gaps += 1
                io.sleep(dt)
                continue
            gaps = 0
            ticks += 1
            pos = (x, y, z)
            turn, err = face_step(x, y, yaw, target, tol_deg, dt)
            if abs(err) <= tol_deg:
                end = 'faced'
                break
            want, pulse = set(), 0.0
            if abs(turn) * dt >= PULSE_MIN_S:
                want.add('J' if turn > 0 else 'L')
                if abs(turn) < PULSE_FULL:
                    pulse = abs(turn) * dt
            kl.apply(want)
            if pulse:
                io.sleep(pulse)
                kl.apply(set())
            deadline += dt
            rest = deadline - io.clock()
            if rest > 0:
                io.sleep(rest)
            else:
                deadline = io.clock()
    finally:
        kl.release_all()
    return {'end': end, 'x': pos[0], 'y': pos[1], 'z': pos[2], 'yaw_err_deg': err, 'time': io.clock() - t_start,
            'ticks': ticks}


def parse_face(spec):
    f = spec.split(',')
    if len(f) != 2:
        raise ValueError(f'bad --face {spec!r}: want X,Y')
    return float(f[0]), float(f[1])


def parse_points(spec):
    pts = []
    for item in spec.split(';'):
        f = item.strip().split(',')
        if len(f) < 2:
            raise ValueError(f'bad point {item!r}')
        z = float(f[2]) if len(f) > 2 and f[2].strip() else None
        flag = lambda k: len(f) > k and f[k].strip() not in ('', '0')
        pts.append(steer.Wp(float(f[0]), float(f[1]), z, flag(3), flag(4)))   # x,y[,z[,jump[,narrow]]]
    return pts


def load_route_file(path):
    import json
    with open(path) as f:
        return [steer.Wp(float(p[0]), float(p[1]), float(p[2]) if len(p) > 2 and p[2] is not None else None,
                         bool(p[3]) if len(p) > 3 else False, False) for p in json.load(f)]


class LiveIO:
    def __init__(self):
        import importlib.util, routepaths
        s = importlib.util.spec_from_file_location('w', routepaths.WALK)
        self.w = importlib.util.module_from_spec(s)
        s.loader.exec_module(self.w)
        self.c = self.w.Client()
        self.c.native_unit = True

    clock = staticmethod(time.monotonic)
    sleep = staticmethod(time.sleep)

    def read(self):
        x, y, z = self.w.position(self.c, None)
        return x, y, z, self.w.facing(self.c, None)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument('--face', default=None, metavar='X,Y',
                    help='turn in place toward X,Y instead of walking (write --face=X,Y for a negative X)')
    ap.add_argument('--tol-deg', type=float, default=FACE_TOL_DEG, help='--face: done within this many degrees')
    ap.add_argument('points', nargs='?', help='"x,y;x,y;..."; or use --route-file')
    ap.add_argument('--route-file', help='a d1-walk route JSON ([x, y, z, jump] per point)')
    ap.add_argument('--tol', type=float, default=1.5)
    ap.add_argument('--max-s', type=float, default=None, help='default 60 (4 with --face)')
    ap.add_argument('--goal-z', type=float, default=None,
                    help='done only when also within steer.ARRIVE_DZ of this z (the goal floor)')
    ap.add_argument('--walk', action='store_true', help='no sprint (L3) taps')
    ap.add_argument('--post', action='store_true', help='post keys to the emulator window (D1_KEYS_POST=1)')
    ap.add_argument('--recover', action=argparse.BooleanOptionalAction, default=None,
                    help='stuck recovery stages (default: on in posted mode only)')
    a = ap.parse_args(argv)
    if not a.points and not a.route_file and not a.face:
        ap.error('give points, --route-file or --face')
    if a.post:
        os.environ['D1_KEYS_POST'] = '1'
    if a.face:
        try:
            target = parse_face(a.face)
        except ValueError as e:
            ap.error(str(e))
        import routepaths  # noqa: F401
        send, focus = keymod.live_backend()
        io = LiveIO()
        focus()
        try:
            r = face(target, io, send, tol_deg=a.tol_deg, max_s=FACE_MAX_S if a.max_s is None else a.max_s)
        except RuntimeError as e:
            print('stopped:', e)
            return 3
        word = 'faced' if r['end'] == 'faced' else 'face timeout'
        e = r['yaw_err_deg']
        print(f'{word} ({r["x"]:.1f}, {r["y"]:.1f}, {r["z"]:.1f}) yaw_err={"?" if e is None else format(e, ".1f")} '
              f'after {r["time"]:.1f} s' if r['x'] is not None else f'{word} (no position read) after {r["time"]:.1f} s',
              flush=True)
        return 0
    if a.max_s is None:
        a.max_s = 60
    import routepaths  # noqa: F401
    import d1_keys
    recover = a.recover if a.recover is not None else d1_keys.post_mode()
    pts = load_route_file(a.route_file) if a.route_file else parse_points(a.points)
    send, focus = keymod.live_backend()
    io = LiveIO()
    focus()
    try:
        r = walk(pts, io, send, tol=a.tol, max_s=a.max_s, sprint=not a.walk, recover=recover, goal_z=a.goal_z,
                 log=lambda s: print(s, flush=True))
    except RuntimeError as e:
        print('stopped:', e)
        return 3
    print(f'path {r["path_length"]:.1f} m in {r["time"]:.1f} s, average {r["avg_speed"]:.2f} m/s, '
          f'longest tick {r["max_tick_s"] * 1000:.0f} ms', flush=True)
    print(f'{r["end"]} ({r["x"]:.1f}, {r["y"]:.1f}, {r["z"]:.1f}) after {r["time"]:.1f} s', flush=True)
    return 0


if __name__ == '__main__':
    sys.exit(main())

# SPDX-License-Identifier: GPL-2.0-or-later
"""The fixed-rate walking loop (56578): every tick read position and yaw, ask bot/steer.py what to do and
apply the keys through bot/keys.py. Walks the same point lists as run.py and prints the same last line.

    walk.py "x,y;x,y[,z[,jump]];..." [--tol 1.5] [--max-s 60] [--walk] [--post] [--route-file FILE]
Points are x,y or x,y,z,jump (d1-walk's route format; z may be empty). Exit 3 on a unit change (death).
The loop never sleeps longer than one tick: a partial right-stick pulse is the turn duty inside the tick.
"""
import argparse, os, sys, time

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
from bot import keys as keymod, steer  # noqa: E402

PULSE_FULL = 0.95        # LAB: a turn duty above this holds the stick the whole tick
PULSE_MIN_S = 0.012      # LAB: shorter key presses are not sent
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
    ap.add_argument('points', nargs='?', help='"x,y;x,y;..."; or use --route-file')
    ap.add_argument('--route-file', help='a d1-walk route JSON ([x, y, z, jump] per point)')
    ap.add_argument('--tol', type=float, default=1.5)
    ap.add_argument('--max-s', type=float, default=60)
    ap.add_argument('--goal-z', type=float, default=None,
                    help='done only when also within steer.ARRIVE_DZ of this z (the goal floor)')
    ap.add_argument('--walk', action='store_true', help='no sprint (L3) taps')
    ap.add_argument('--post', action='store_true', help='post keys to the emulator window (D1_KEYS_POST=1)')
    ap.add_argument('--recover', action=argparse.BooleanOptionalAction, default=None,
                    help='stuck recovery stages (default: on in posted mode only)')
    a = ap.parse_args(argv)
    if not a.points and not a.route_file:
        ap.error('give points or --route-file')
    if a.post:
        os.environ['D1_KEYS_POST'] = '1'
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

# SPDX-License-Identifier: GPL-2.0-or-later
"""Pure pursuit controller for the lab walker (56578). No I/O, no clock: step() takes the time and the
read position and facing and returns the keys to hold this tick plus a right-stick turn duty.

Holds W the whole way, steers continuously toward a look-ahead point on the (corner-cut) path, sprints on
straights, turns in place only when the heading error is large, jumps flagged waypoints, and runs
navgraph's recovery stages as tick-sized key sets when the progress along the path stalls.
Yaw is radians counter-clockwise (atan2 convention, as d1-walk's facing()); a positive error turns left (J).
Every constant marked LAB is tuning from reasoning or one lab session, not a game value.
"""
import math
from collections import deque, namedtuple

import navgraph

# LAB: tuning.
TICK = 1 / 15           # s, the loop's period
YAW_RATE = 2.76         # rad/s at full right stick (combat2.YAW_RATE is 2.76e-3 rad/ms)
KP = 0.7                # fraction of the heading error one tick's turn tries to remove (read latency)
DEADBAND = math.radians(2)
PIVOT_ENTER = math.radians(70)   # turn in place (no W) above this heading error ...
PIVOT_EXIT = math.radians(40)    # ... until it falls below this
LA_MIN, LA_MAX, LA_GAIN = 2.5, 5.0, 0.5   # look-ahead m = clamp(LA_MIN + LA_GAIN * speed)
LA_NARROW = 2.5                  # look-ahead cap on narrow segments
SPRINT_AHEAD = 8.0               # m of path that must be straight ...
SPRINT_STRAIGHT = math.radians(15)   # ... within this to start sprinting
SPRINT_ERR = math.radians(20)    # and the heading error this small
SPRINT_RETAP = 1.5               # s between L3 taps while sprinting is wanted (run.py)
SPRINT_BRAKE_AHEAD = 3.0         # m: a bend sharper than SPRINT_BRAKE inside this drops the sprint
SPRINT_BRAKE = math.radians(60)
END_NO_SPRINT = 4.0              # m from the end: no new sprint
CHAIKIN_ITERS, CHAIKIN_RATIO, MIN_CUT_SEG = 2, 0.25, 0.8
JUMP_HOLD_S = 0.3                # a flagged jump holds the key this long (nav.py's pocket escape)
JUMP_LEAD_S, JUMP_LEAD_MIN = 0.1, 0.4   # fire this many seconds / metres before the flagged point
JUMP_RISE, JUMP_RISE_RUN = 0.6, 3.0     # a waypoint this much higher within this much path is a step to jump
STUCK_S, STUCK_SPEED = 1.0, 1.0  # progress along the path under this speed for this long = stuck
STUCK_GIVE_UP_S = 30.0  # LAB: with recovery off, slow progress for this long ends the walk (run.py --give-up)
RESET_PROGRESS = 3.0             # m of progress after a recovery stage resets the stage count
ARRIVE_DZ = 2.5                  # LAB: tuning. With a goal z, "done" also needs the player this close in z (m)
SEARCH_BACK, SEARCH_AHEAD = 2.0, 20.0   # m of path searched around the last progress

Wp = namedtuple('Wp', 'x y z jump narrow', defaults=(None, False, False))
Command = namedtuple('Command', 'keys turn status notes')   # status: run | done | stuck


def wrap(a):
    return (a + math.pi) % (2 * math.pi) - math.pi


def as_wp(p):
    if isinstance(p, Wp):
        return p
    p = tuple(p)
    z = p[2] if len(p) > 2 else None
    return Wp(float(p[0]), float(p[1]), None if z is None else float(z), bool(p[3]) if len(p) > 3 else False,
              bool(p[4]) if len(p) > 4 else False)


def _lerp(a, b, t):
    return Wp(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t,
              None if a.z is None or b.z is None else a.z + (b.z - a.z) * t, False, False)


def smooth(wps, iterations=CHAIKIN_ITERS, ratio=CHAIKIN_RATIO):
    """Corner-cutting (Chaikin). Kept as they are: the ends, jump points, and any vertex touching a narrow
    segment (Wp.narrow marks the segment that ENDS at that waypoint)."""
    pts = [as_wp(p) for p in wps]
    for _ in range(iterations):
        out = [pts[0]]
        for i in range(1, len(pts) - 1):
            a, p, b = pts[i - 1], pts[i], pts[i + 1]
            short = min(math.dist((a.x, a.y), (p.x, p.y)), math.dist((p.x, p.y), (b.x, b.y))) < MIN_CUT_SEG
            if p.jump or p.narrow or b.narrow or short:
                out.append(p)
            else:
                out += [_lerp(p, a, ratio), _lerp(p, b, ratio)]
        out.append(pts[-1])
        pts = out
    return pts


class Path:
    def __init__(self, wps):
        self.p = [as_wp(w) for w in wps]
        self.cum = [0.0]
        for a, b in zip(self.p, self.p[1:]):
            self.cum.append(self.cum[-1] + math.dist((a.x, a.y), (b.x, b.y)))
        self.length = self.cum[-1]

    def _seg(self, s):
        s = min(max(s, 0.0), self.length)
        i = 0
        while i < len(self.p) - 2 and self.cum[i + 1] < s:
            i += 1
        return i, s

    def point_at(self, s):
        if len(self.p) == 1:
            return self.p[0].x, self.p[0].y
        i, s = self._seg(s)
        L = self.cum[i + 1] - self.cum[i]
        t = 0.0 if L <= 0 else (s - self.cum[i]) / L
        a, b = self.p[i], self.p[i + 1]
        return a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t

    def heading_at(self, s):
        if len(self.p) == 1:
            return 0.0
        i, _ = self._seg(s)
        while i < len(self.p) - 2 and self.cum[i + 1] - self.cum[i] <= 1e-9:
            i += 1
        a, b = self.p[i], self.p[i + 1]
        return math.atan2(b.y - a.y, b.x - a.x)

    def narrow_at(self, s, span=0.0):
        """True when the segment at s, or any up to span metres on, is narrow."""
        if len(self.p) == 1:
            return False
        j, s = self._seg(s)
        while True:
            if self.p[j + 1].narrow:
                return True
            if j + 1 >= len(self.p) - 1 or self.cum[j + 1] > s + span:
                return False
            j += 1

    def project(self, x, y, hint=0.0, back=SEARCH_BACK, ahead=SEARCH_AHEAD):
        """Arc length of the closest path point to (x, y) among segments within [hint-back, hint+ahead]."""
        best, bs = math.inf, hint
        for i in range(len(self.p) - 1):
            if self.cum[i + 1] < hint - back or self.cum[i] > hint + ahead:
                continue
            a, b = self.p[i], self.p[i + 1]
            dx, dy = b.x - a.x, b.y - a.y
            L2 = dx * dx + dy * dy
            t = 0.0 if L2 <= 0 else max(0.0, min(1.0, ((x - a.x) * dx + (y - a.y) * dy) / L2))
            d = math.hypot(x - (a.x + t * dx), y - (a.y + t * dy))
            if d < best - 1e-9:
                best, bs = d, self.cum[i] + t * math.sqrt(L2)
        return bs

    def max_bend(self, s, dist):
        """Largest heading change from the heading at s over the next `dist` metres of path."""
        h0, worst, d = self.heading_at(s), 0.0, 0.0
        while d <= dist and s + d <= self.length:
            worst = max(worst, abs(wrap(self.heading_at(s + d) - h0)))
            d += 0.5
        return worst

    def jump_points(self):
        return [(self.cum[i], i) for i, w in enumerate(self.p) if w.jump]


class Steerer:
    def __init__(self, wps, tol=1.5, sprint=True, recover=True, smooth_path=True, dt=TICK, goal_z=None,
                 arrive_dz=ARRIVE_DZ):
        raw = [as_wp(w) for w in wps]
        if not raw:
            raise ValueError('empty route')
        self.raw, self.tol, self.sprint_on, self.recover, self.dt = raw, tol, sprint, recover, dt
        self.path = Path(smooth(raw) if smooth_path else raw)
        self.end = (raw[-1].x, raw[-1].y)
        self.goal_z, self.arrive_dz = goal_z, arrive_dz   # goal_z None: arrival is decided in x,y only
        self.s = self.s_max = 0.0
        self.t0 = self.start = self.last = None
        self.speed = 0.0
        self.pivot = False
        self.sprinting, self.last_tap, self.w_ticks = False, -math.inf, 0
        self.jump_ticks, self.fired = 0, set()
        self.hist = deque()
        self.queue = deque()
        self.attempt, self.flip, self.s_stage = 0, 0, 0.0
        self.floor = navgraph.FloorTracker()
        self.route_len = 0.0
        self.status = 'run'

    def report(self, t):
        """Path length (start to the end through the given points), seconds, average speed m/s."""
        dur = max(0.0, t - (self.t0 if self.t0 is not None else t))
        return {'path_length': self.route_len, 'time': dur, 'avg_speed': self.route_len / dur if dur > 0 else 0.0}

    def _la(self, s):
        la = min(LA_MAX, max(LA_MIN, LA_MIN + LA_GAIN * self.speed))
        return min(la, LA_NARROW) if self.path.narrow_at(s, la) else la

    def _jump(self, z, s):
        """True when a flagged or step-up waypoint is due this tick (fires once per waypoint)."""
        lead = max(JUMP_LEAD_MIN, self.speed * JUMP_LEAD_S)
        for sj, i in self.path.jump_points():
            if i not in self.fired and 0.0 <= sj - s <= lead:
                self.fired.add(i)
                return True
        if z is not None:
            for i, w in enumerate(self.path.p):
                ahead = self.path.cum[i] - s
                run = self.path.cum[i] - self.path.cum[max(0, i - 1)]
                if (i not in self.fired and w.z is not None and 0.0 <= ahead <= lead
                        and w.z - z >= JUMP_RISE and run <= JUMP_RISE_RUN):
                    self.fired.add(i)
                    return True
        return False

    def step(self, t, x, y, z, yaw):
        notes = []
        self.floor.add(t, z)
        if self.start is None:
            self.t0, self.start = t, (x, y)
            self.route_len = math.dist(self.start, (self.raw[0].x, self.raw[0].y)) + Path(self.raw).length
        if self.last is not None and t > self.last[0]:
            inst = math.dist((x, y), self.last[1:]) / (t - self.last[0])
            self.speed = 0.5 * self.speed + 0.5 * inst
        self.last = (t, x, y)
        if math.dist((x, y), self.end) <= self.tol and (self.goal_z is None or abs(z - self.goal_z) <= self.arrive_dz):
            self.status = 'done'
            return Command(frozenset(), 0.0, 'done', ())
        if self.queue:                       # a recovery stage is playing out
            return Command(self.queue.popleft(), 0.0, 'run', ())
        s = self.s = self.path.project(x, y, self.s)
        self.s_max = max(self.s_max, s)
        tx, ty = self.path.point_at(min(s + self._la(s), self.path.length))
        err = wrap(math.atan2(ty - y, tx - x) - yaw)
        if abs(err) > PIVOT_ENTER:
            self.pivot = True
        elif abs(err) < PIVOT_EXIT:
            self.pivot = False
        if self.pivot:                       # stop and turn on the spot
            self.sprinting, self.w_ticks = False, 0
            self.hist.clear()
            return Command(frozenset(), math.copysign(1.0, err), 'run', ())
        turn = 0.0 if abs(err) < DEADBAND else max(-1.0, min(1.0, KP * err / (YAW_RATE * self.dt)))
        keys = {'W'}
        self.w_ticks += 1
        straight = self.path.max_bend(s, SPRINT_AHEAD) <= SPRINT_STRAIGHT
        if (self.sprint_on and straight and abs(err) <= SPRINT_ERR
                and math.dist((x, y), self.end) > END_NO_SPRINT):
            if self.w_ticks >= 2 and t - self.last_tap >= SPRINT_RETAP:
                keys.add('SPRINT')
                self.last_tap, self.sprinting = t, True
        elif self.sprinting and (self.path.max_bend(s, SPRINT_BRAKE_AHEAD) > SPRINT_BRAKE or abs(err) > PIVOT_EXIT):
            keys.discard('W')                # lift the stick one tick: that ends the sprint
            self.sprinting, self.last_tap, self.w_ticks = False, -math.inf, 0
        if self.jump_ticks > 0:
            self.jump_ticks -= 1
            keys.add('JUMP')
        elif self._jump(z, s):
            self.jump_ticks = max(0, math.ceil(JUMP_HOLD_S / self.dt) - 1)
            keys.add('JUMP')
        # progress and stuck
        if self.s_max - self.s_stage >= RESET_PROGRESS:
            self.attempt = 0
        self.hist.append((t, s))
        # Without recovery a slow second is not the end (a door opening, a hitch, a slow start after a pivot):
        # give up only after STUCK_GIVE_UP_S, like run.py's --give-up.
        window = STUCK_S if self.recover else STUCK_GIVE_UP_S
        while len(self.hist) > 1 and t - self.hist[1][0] >= window:
            self.hist.popleft()
        t0, s0 = self.hist[0]
        if t - t0 >= window - 0.5 * self.dt and (s - s0) / (t - t0) < STUCK_SPEED:
            stage, self.attempt = navgraph.next_stage(self.attempt, navgraph.above_floor(z, self.floor.floor()))
            self.hist.clear()
            if not self.recover or stage is None or stage == 'replan':
                self.status = 'stuck'
                notes.append(f'recover: {stage or "nothing left"} at {x:.1f},{y:.1f} z {z:.1f} (floor {self.floor.floor():.1f})')
                return Command(frozenset(), 0.0, 'stuck', tuple(notes))
            notes.append(f'recover: {stage} at {x:.1f},{y:.1f} z {z:.1f} (floor {self.floor.floor():.1f})')
            for ks, ms in navgraph.stage_actions(stage, self.flip):
                self.queue.extend([frozenset(ks)] * max(1, round(ms / 1000 / self.dt)))
            if stage == 'strafe':
                self.flip += 1
            self.s_stage, self.sprinting, self.w_ticks = self.s_max, False, 0
            return Command(self.queue.popleft(), 0.0, 'run', tuple(notes))
        return Command(frozenset(keys), turn, 'run', tuple(notes))

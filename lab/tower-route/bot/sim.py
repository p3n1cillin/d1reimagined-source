# SPDX-License-Identifier: GPL-2.0-or-later
"""A 2D kinematic stand-in for the Guardian, for offline tests of the walker. Not the game: the speeds,
turn rate, jump arc and sprint rule are the lab's working numbers (LAB), and obstacles are plain boxes.

The sim is driven through the same interfaces the live walker uses: send(name, down) for keys, read() for
(x, y, z, yaw), and a fake clock whose sleep() advances the world. SimIO bundles them for bot/walk.py.
"""
import math

# LAB: working numbers.
WALK, SPRINT, BACK, STRAFE = 5.0, 7.0, 2.5, 4.0   # m/s
YAW_RATE = 2.76                                   # rad/s at full right stick
ACCEL = 30.0                                      # m/s^2
JUMP_AIR_S, JUMP_PEAK = 0.7, 1.2                  # a jump's airtime and height
RADIUS = 0.3


class Box:
    """An axis-aligned obstacle of height h (m); it blocks the ground unless the jump arc is above it."""
    def __init__(self, x0, y0, x1, y1, h=5.0):
        self.x0, self.y0, self.x1, self.y1, self.h = min(x0, x1), min(y0, y1), max(x0, x1), max(y0, y1), h

    def blocks(self, x, y, z):
        return (self.x0 - RADIUS < x < self.x1 + RADIUS and self.y0 - RADIUS < y < self.y1 + RADIUS
                and z < self.h - 0.05)


class Sim:
    def __init__(self, x=0.0, y=0.0, yaw=0.0, obstacles=(), latency_s=0.0):
        self.x, self.y, self.yaw, self.z = x, y, yaw, 0.0
        self.obstacles, self.latency = list(obstacles), latency_s
        self.t, self.keys = 0.0, set()
        self.vf = self.vl = 0.0
        self.sprinting = False
        self.air_t = None           # seconds since takeoff, None on the ground
        self.log = []               # (t, x, y, z, yaw, speed) per advance
        self.blocked_s = 0.0        # seconds spent pressed against something

    def send(self, name, down):
        if down:
            if name in self.keys:
                return
            self.keys.add(name)
            if name == 'SPRINT' and 'W' in self.keys:
                self.sprinting = True
            if name == 'JUMP' and self.air_t is None:
                self.air_t = 0.0
        else:
            self.keys.discard(name)
            if name == 'W':
                self.sprinting = False

    def _free(self, x, y):
        return not any(o.blocks(x, y, self.z) for o in self.obstacles)

    def advance(self, dt):
        end = self.t + dt
        while self.t < end - 1e-12:
            h = min(0.01, end - self.t)
            self._tick(h)
            self.t += h
            self.log.append((self.t, self.x, self.y, self.z, self.yaw, math.hypot(self.vf, self.vl)))

    def _tick(self, h):
        turn = ('J' in self.keys) - ('L' in self.keys)
        self.yaw = (self.yaw + turn * YAW_RATE * h + math.pi) % (2 * math.pi) - math.pi
        tf = (SPRINT if self.sprinting else WALK) * ('W' in self.keys) - BACK * ('S' in self.keys)
        tl = STRAFE * (('A' in self.keys) - ('D' in self.keys))
        self.vf += max(-ACCEL * h, min(ACCEL * h, tf - self.vf))
        self.vl += max(-ACCEL * h, min(ACCEL * h, tl - self.vl))
        if self.air_t is not None:
            self.air_t += h
            if self.air_t >= JUMP_AIR_S:
                self.air_t, self.z = None, 0.0
            else:
                self.z = JUMP_PEAK * math.sin(math.pi * self.air_t / JUMP_AIR_S)
        c, s = math.cos(self.yaw), math.sin(self.yaw)
        dx = (c * self.vf - s * self.vl) * h
        dy = (s * self.vf + c * self.vl) * h
        nx, ny = self.x + dx, self.y + dy
        if self._free(nx, ny):
            self.x, self.y = nx, ny
        elif self._free(nx, self.y):
            self.x = nx
        elif self._free(self.x, ny):
            self.y = ny
        else:
            if abs(self.vf) + abs(self.vl) > 0.5:
                self.blocked_s += h
            self.vf = self.vl = 0.0

    def state(self, back_s=0.0):
        if back_s <= 0 or not self.log:
            return self.x, self.y, self.z, self.yaw
        want = self.t - back_s
        for t, x, y, z, yaw, _ in reversed(self.log):
            if t <= want:
                return x, y, z, yaw
        return self.log[0][1:5]


class SimIO:
    """The walker's io over a Sim with a fake clock. call_cost: seconds each read or key send takes."""
    def __init__(self, sim, call_cost=0.002):
        self.sim, self.cost = sim, call_cost
        self.reads = []             # clock at each read
        self.sleeps = []
        self.sent = []              # (t, name, down)

    def clock(self):
        return self.sim.t

    def sleep(self, s):
        self.sleeps.append(s)
        self.sim.advance(max(0.0, s))

    def read(self):
        self.sim.advance(self.cost)
        self.reads.append(self.sim.t)
        return self.sim.state(self.sim.latency)

    def send(self, name, down):
        self.sim.advance(self.cost)
        self.sent.append((self.sim.t, name, down))
        self.sim.send(name, down)

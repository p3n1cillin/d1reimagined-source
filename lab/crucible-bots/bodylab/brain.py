# SPDX-License-Identifier: GPL-2.0-or-later
# ADDRESS PROVENANCE: every eboot address, offset and code site in this file is for build 56578 (the 01.33 eboot).
# Source: unverified. The PR (Broadcastsage #809) names no Ghidra export or capture; the author reports reading
# them from the client's code in one live lab session. Re-derive before trusting them (see README.md).
"""Guardian brain (crucible-bots): drives bot players' bodies through the game's own player actions.

Each bot is a player record the game simulates like any other (phantom.add_bot). Every sim tick the game applies
each valid player's ACTION (actions.py). The brains write each bot's action fields at ~15 Hz:
  +0x08 yaw, +0x0C pitch (radians; the facing the body turns to)
  +0x20 forward/back, +0x24 strafe left/right (both [-1, 1]), +0x70 stick magnitude [0, 1] (must be > 0)
  (measured 00:30: +0x20 = 1 moved him along his yaw; +0x24 = 1 moved him ~90 deg to the left of it)
Teams: player 0 (you) and even bots = team A, odd bots = team B. Each bot hunts the nearest player of the other team.
Human-like: reaction delay on a new target, aim error that settles, a turn-rate limit, strafes on a random clock,
always moving (no target: wander headings), short look-arounds.
Learning: every bot keeps per-situation stats (distance band x strafe style -> how fast the gap closed / how long it
kept the target in front) and prefers what worked (epsilon-greedy), saved to bodylab/brain-memory.json.
"""
import json, math, os, random, struct, time
import actions

HERE = os.path.dirname(os.path.abspath(__file__))
MEM = os.path.join(HERE, 'brain-memory.json')
STYLES = ['wide-strafe', 'tight-strafe', 'push', 'circle']
JUMP = 0x10
# 15:50 (your inputs recorded at 60 Hz, p0actions.py): reload = +4 bit 0x20000000 (after a 0.1 s 0x800000),
# grenade = 0x80000000, crouch = 0x1, jump = 0x10 (+0x20 with it), melee = +0x78 pulse 3 -> 1 -> 0,
# weapon switch = +0x80 1 -> 0.
RELOAD, GRENADE, CROUCH, JUMP2 = 0x20000000, 0x80000000, 0x1, 0x20
MELEE_FIELD = 0x78
FIRE = 0x00800000    # action +4 flag: fire (12:47 UTC: R2 pad replay on you -> your action carries +4 bit 0x800000
                     # and +0x70 = 1.0 exactly while control 1 (fire) is held). +0x70 stays 1.0 in every bot action.
FOCUS = None          # a player index every enemy of it hunts (tests: 0 = you)
WEAPON_SLOT = 0       # action +0x80: 0 primary, 1 special, 2 heavy
FIRE_FILE = os.path.join(HERE, 'fire.json')      # optional {"off": true} to disable firing


def fire_flag():
    try:
        return 0 if json.load(open(FIRE_FILE)).get('off') else FIRE
    except (OSError, ValueError, TypeError, AttributeError):
        return FIRE


def wrap(a):
    return (a + math.pi) % (2 * math.pi) - math.pi


def team_of(i):
    return i % 2          # 0: team A (player 0 and even bots), 1: team B


class Brain:
    def __init__(self, game, index, act, memory):
        self.g, self.i, self.act, self.mem = game, index, act, memory
        self.team = team_of(index)
        self.yaw = random.uniform(-math.pi, math.pi)
        self.pitch = 0.0
        self.strafe, self.strafe_until = 0.0, 0.0
        self.react_at, self.target = 0.0, None
        self.aim_err = 0.0
        self.wander_yaw = self.yaw
        self.style, self.style_until, self.style_start = 'circle', 0.0, None
        self.errors = {}
        self.fire = fire_flag()
        self.trail = []                 # (time, xy) for stuck detection
        self.unstick_until, self.unstick_yaw = 0.0, 0.0
        self.jump_until = 0.0
        self.burst_until, self.burst_pause = 0.0, 0.0
        self.shots = 0
        self.k = dict(KNOBS)
        self.aim_off, self.last_shot = 0.0, None
        self.pulls = 0
        self.dry = {}                  # target -> trigger pulls since the last hit on it
        self.blocked = {}              # target -> time until which it is treated as behind cover
        self.aim_err_log = []          # (dist, yaw error, pitch error) of the REAL look direction at each trigger pull
        self.fired_at = {}
        self.slot, self.slot_trigger = 0, 0.0
        self.known_guns, self.slot_since = set(), 0.0
        self.heavy_at, self.heavy_until = time.time() + random.uniform(20, 40), 0.0               # player -> last time this bot fired at him (kill credit)            # aim / fight knobs; the learner sets them per life
        self.trigger_time = 0.0          # seconds of trigger since the last reload
        self.reload_until = 0.0
        self.melee_at, self.melee_step = 0.0, 0
        self.grenade_at, self.grenade_until = 0.0, 0.0
        self.crouch_until = 0.0
        self.last_step = 0.0
        self.tgt_hist = []               # (t, xyz) of the current target, for lead

    def band(self, d):
        return 'far' if d > 20 else 'mid' if d > 8 else 'near'

    def choose_style(self, d, now):
        key = self.band(d)
        stats = self.mem.setdefault(key, {s: [0.0, 0] for s in STYLES})
        if random.random() < 0.2 or not any(n for _, n in stats.values()):
            self.style = random.choice(STYLES)
        else:
            self.style = max(STYLES, key=lambda s: stats[s][0] / stats[s][1] if stats[s][1] else -1)
        self.style_until = now + random.uniform(3, 6)
        self.style_start = (key, d, now)

    def score_style(self, d, facing_err):
        if not self.style_start:
            return
        key, d0, _ = self.style_start
        good = (d0 - d) * (1 if key == 'far' else 0.3) + (1.0 - min(abs(facing_err), 1.0))
        s = self.mem.setdefault(key, {x: [0.0, 0] for x in STYLES})[self.style]
        s[0] += good
        s[1] += 1

    def on_hit(self, victim):
        self.dry[victim] = 0
        self.blocked.pop(victim, None)

    def measure_aim(self, tgt, me, aim_pt, dist):
        """19:40: where the bot really looks (unit +0x150 = look direction, measured 18:46) against the exact direction
        from its eye to the target's crit spot, at the moment it pulls the trigger."""
        try:
            _, uh = actions.unit_record(self.g, self.i)
            import goto as _goto
            uo = _goto._object(self.g.p, self.g.base, uh)
            lx, ly, lz = struct.unpack('<3f', self.g.p.read(uo + 0x150, 12))
        except (OSError, struct.error):
            return
        ex, ey, ez = me[0], me[1], me[2] + EYE_Z
        tx, ty, tz = tgt[1][0], tgt[1][1], tgt[1][2] + self.k['HEAD_Z']
        want_yaw = math.atan2(ty - ey, tx - ex)
        want_pitch = math.atan2(tz - ez, math.hypot(tx - ex, ty - ey))
        got_yaw = math.atan2(ly, lx)
        got_pitch = math.atan2(lz, math.hypot(lx, ly))
        self.aim_err_log.append((round(dist, 1), round(wrap(got_yaw - want_yaw), 4), round(got_pitch - want_pitch, 4)))
        del self.aim_err_log[:-400]

    def targets(self, me):
        if FOCUS is not None and team_of(FOCUS) != self.team and FOCUS != self.i:
            try:
                pz = actions.pose(self.g, FOCUS)
                if pz:
                    return (FOCUS, pz[0]), math.dist(me[:2], pz[0][:2])
            except OSError:
                pass
        best, bd = None, 1e9
        for j in range(12):
            if j == self.i or team_of(j) == self.team:
                continue
            if time.time() < self.blocked.get(j, 0):
                continue
            try:
                pz = actions.pose(self.g, j)
            except OSError as exc:
                self.errors[j] = str(exc)
                continue
            if not pz:
                continue
            d = math.dist(me[:2], pz[0][:2])
            if d < bd:
                best, bd = (j, pz[0]), d
        return best, bd

    def step(self, now):
        mine = actions.pose(self.g, self.i)
        if not mine:
            return None
        me = mine[0]
        tgt, dist = self.targets(me)
        if tgt and (self.target is None or self.target[0] != tgt[0]):
            self.react_at = now + random.uniform(0.2, 0.55)
            self.aim_err = random.uniform(-0.3, 0.3) * self.k['AIM_START']
            self.tgt_hist = []
        self.target = tgt
        dt = min(0.2, now - self.last_step) if self.last_step else 0.07
        self.last_step = now
        if tgt:
            self.tgt_hist = [(t, xyz) for t, xyz in self.tgt_hist if now - t < 0.5]
            self.tgt_hist.append((now, tgt[1]))
        if tgt and now >= self.react_at:
            # crit: the head (~1.65 m above the feet), from our eye (1.5 m), led by ~0.12 s of the target's motion
            aim = list(tgt[1])
            if len(self.tgt_hist) >= 2 and self.tgt_hist[-1][0] - self.tgt_hist[0][0] > 0.1:
                (t0_, p0_), (t1_, p1_) = self.tgt_hist[0], self.tgt_hist[-1]
                for k_ in range(3):
                    aim[k_] += (p1_[k_] - p0_[k_]) / (t1_ - t0_) * self.k['LEAD']
            dx, dy = aim[0] - me[0], aim[1] - me[1]
            want = math.atan2(dy, dx) + self.aim_err
            self.aim_err *= self.k['AIM_SETTLE']
            # 16:47 (look test): pitch -0.6 made the bot look UP, so the game's pitch is positive = down
            self.pitch = -math.atan2((aim[2] + self.k['HEAD_Z']) - (me[2] + EYE_Z), max(math.hypot(dx, dy), 0.5)) \
                + random.gauss(0, self.k['AIM_JITTER']) + self.aim_off
        else:
            if random.random() < 0.03:
                self.wander_yaw = wrap(self.yaw + random.uniform(-2.0, 2.0))
            want = self.wander_yaw
            self.pitch *= 0.9
        # stuck: commanded to move but went < 0.4 m in 2 s -> turn away and hop for a moment
        self.trail = [(t, xy) for t, xy in self.trail if now - t < 2.0] + [(now, me[:2])]
        if now >= self.unstick_until and len(self.trail) > 4 and now - self.trail[0][0] > 1.8 \
                and math.dist(self.trail[0][1], me[:2]) < 0.4:
            self.unstick_until = now + random.uniform(0.8, 1.5)
            self.unstick_yaw = wrap(self.yaw + random.choice([-1, 1]) * random.uniform(1.6, 3.1))
            self.jump_until = now + 0.3
            self.trail = []
            self.errors['stuck'] = self.errors.get('stuck', 0) + 1
        if now < self.unstick_until:
            want = self.unstick_yaw
        err = wrap(want - self.yaw)
        self.yaw = wrap(self.yaw + max(-0.3, min(0.3, err)) + random.gauss(0, 0.004))
        if tgt and now >= self.style_until:
            self.score_style(dist, err)
            self.choose_style(dist, now)
        if now >= self.strafe_until:
            amp = {'wide-strafe': 1.0, 'tight-strafe': 0.5, 'push': 0.3, 'circle': 0.9}[self.style]
            self.strafe = random.choice([-1, 1]) * amp * random.uniform(0.7, 1.0)
            self.strafe_until = now + (random.uniform(0.4, 1.0) if self.style == 'tight-strafe' else random.uniform(0.8, 2.2))
        if not tgt:
            fwd, strafe = 1.0, self.strafe * 0.3
        else:
            push = {'wide-strafe': 0.4, 'tight-strafe': 0.6, 'push': 1.0, 'circle': 0.2}[self.style]
            fwd = push if dist > self.k['ENGAGE_M'] else (0.2 if dist > self.k['ENGAGE_M'] / 2 else -0.5)
            strafe = self.strafe
            if dist < self.k['RUSH_M']:          # close enough to finish with a melee: close in, like a person
                fwd, strafe = 1.0, strafe * 0.3
        if now < self.unstick_until:
            fwd, strafe = 1.0, 0.0
        flags = 0
        if now < self.jump_until or random.random() < 0.004:      # unstick hop, or the odd human hop
            flags |= JUMP
            if now >= self.jump_until:
                self.jump_until = now + 0.25
        firing = False
        # fire only when the miss at the target is under ~0.35 m (head-sized), as a person waits for the crosshair
        gate = max(0.02, math.atan2(self.k['GATE_M'], max(dist, 1.0)))
        if self.fire and tgt and now >= self.react_at and abs(err) < gate and dist < 40 and now >= self.reload_until:
            if now < self.burst_until:
                firing = True
            elif now >= self.burst_pause:      # human trigger: bursts of 0.3-0.9 s, pauses of 0.15-0.5 s
                self.burst_until = now + random.uniform(0.3, 0.9)
                self.aim_off = AIMCAL.pick(dist)
                self.burst_pause = self.burst_until + random.uniform(0.15, 0.5)
                firing = True
        over = [(0x08, self.yaw), (0x0C, self.pitch), (0x20, fwd), (0x24, strafe), (0x70, 1.0)]
        # +0x80 is the weapon slot the player wants (yours reads 1 = your special, the scoped rifle). Bots copied
        # it and emptied their specials in ~1 min (11:01 user: special ammo is scarce, primaries are not):
        # hold the primary (slot 0).
        # weapons (16:31: you saw them switch to heavy, so +0x80 does switch): a person changes guns when one stops
        # shooting. After SWITCH_AFTER s of trigger on one gun, go to the next (primary <-> special); heavy for a
        # few seconds about once a minute when an enemy is within 30 m; slot 3 while a super gun may be out.
        if self.slot_trigger > self.k['SWITCH_AFTER']:
            self.slot = 1 if self.slot == 0 else 0
            self.slot_trigger = 0.0
            self.slot_since = now
        if tgt and dist < 30 and now >= self.heavy_at:
            self.heavy_at, self.heavy_until = now + random.uniform(45, 75), now + random.uniform(4, 7)
        slot = self.slot
        if now < self.heavy_until:
            slot = 2
        # super weapons (Golden Gun): the held weapon becomes one we never saw on slots 0-2 -> keep slot 3 so our
        # weapon override does not put it away
        try:
            import firetest
            hh = firetest.held_handle(self.g, self.i)
            if SUPER_SLOT and now < getattr(self, 'super_try_until', 0) and hh not in self.known_guns and self.known_guns:
                self.super_slot_until = now + 12
                self.supers = getattr(self, 'supers', 0) + 1
            elif (now >= getattr(self, 'super_slot_until', 0) and now >= getattr(self, 'super_try_until', 0)
                  and now - getattr(self, 'slot_since', 0) > 1.5):
                self.known_guns.add(hh)
        except OSError:
            pass
        if now < getattr(self, 'super_slot_until', 0):
            slot = 3
        over.append((0x80, slot))
        # +0xA0..+0xAC is the aim origin (player 0's own action carries his camera position: 1.5 m up, ~0.5 m
        # ahead of his feet). Bots used to inherit HIS camera, so they aimed from his head; give each its own eye.
        over += [(0xA0, me[0] + 0.5 * math.cos(self.yaw)), (0xA4, me[1] + 0.5 * math.sin(self.yaw)),
                 (0xA8, me[2] + 1.5), (0xAC, 1.0)]
        if firing:
            # 17:08: a held trigger fires a semi-automatic (your hand cannon) once; pull it again and again like a
            # person does (auto weapons keep firing either way)
            self.pull = not getattr(self, 'pull', False)
            if self.pull:
                flags |= self.fire
                AIMCAL.shot(dist, self.aim_off)
                self.pulls += 1
                self.dry[tgt[0]] = self.dry.get(tgt[0], 0) + 1
                # 19:57 (you: they shoot at walls with a person behind): many pulls at one target and the game
                # reports no hit -> it is behind something; leave it for a few seconds and look for another
                if self.dry[tgt[0]] >= BLOCK_PULLS and dist > 4:
                    self.blocked[tgt[0]] = now + random.uniform(3, 6)
                    self.dry[tgt[0]] = 0
                self.measure_aim(tgt, me, aim if 'aim' in dir() else tgt[1], dist)
                self.last_shot = (now, tgt[0], dist, self.aim_off)
            self.shots += 1
            self.fired_at[tgt[0]] = now
            self.trigger_time += dt
            self.slot_trigger += dt
        # 16:09 (all your input fields, one action at a time): reload = +0x78 3 -> 1 -> 0, melee = +0x34 = 1
        # (R1, ~0.2 s), grenade = +0x38 = 1 (L1), super = both (L1 + R1); a Golden Gun then shows weapon slot 3.
        # reload like a person: after ~2.5 s of trigger, or in a lull with a part-used magazine
        reload = 0
        if now >= self.reload_until and (self.trigger_time > self.k['RELOAD_AFTER'] or
                                          (not tgt and self.trigger_time > 0.6)):
            self.reload_until = now + 2.2
            self.trigger_time = 0.0
            self.reload_hold = now + 0.5
        # 17:12 (reloadcheck.py): +0x78 = 1 HELD for 0.5 s reloads (mag 1 -> 9, reserve 141 -> 133); 3 -> 1 does not
        if now < getattr(self, 'reload_hold', 0):
            reload = 1
        r1 = l1 = 0
        # melee up close, at most every 1.0 s
        if tgt and dist < self.k['MELEE_M'] and now >= self.melee_at:
            self.melee_at, self.melee_until = now + 1.0, now + 0.4
        if now < getattr(self, 'melee_until', 0):
            r1 = 1
        # grenade at mid range every 10-20 s (nothing happens while it recharges)
        if tgt and 6 < dist < 25 and now >= self.grenade_at and abs(err) < 0.3:
            self.grenade_at, self.grenade_until = now + random.uniform(10, 20), now + 0.25
        if now < self.grenade_until:
            l1 = 1
        # super when an enemy is close-ish, tried every 20 s (does nothing until charged)
        if tgt and dist < 25 and now >= getattr(self, 'super_at', 0) and abs(err) < 0.3:
            self.super_at, self.super_until = now + 20, now + 0.6
            self.super_try_until = now + 2.0
        sup = 1 if now < getattr(self, 'super_until', 0) else 0
        # 17:35 (padpoke.py: your input record pressed control by control; meleetest.py: bot 5 next to you killed you
        # in 3.2 s): these are BYTES. Melee = byte +0x35, grenade = byte +0x38, super = byte +0x3A.
        over += [(0x34, r1 << 8), (0x38, l1 | (sup << 16))]
        # crouch now and then behind a fight, like a person peeking
        if tgt and dist > 15 and random.random() < 0.002:
            self.crouch_until = now + random.uniform(0.6, 1.5)
        if now < self.crouch_until:
            flags |= CROUCH
        over.append((MELEE_FIELD, reload))
        # always write +4 ourselves: the slot starts as YOUR action, so without this a bot fires/jumps when you do
        import struct
        try:
            base_flags = struct.unpack('<I', self.act.action(0)[4:8])[0] & ~(JUMP | JUMP2 | FIRE | RELOAD | GRENADE | CROUCH)
        except OSError:
            base_flags = 0
        over.append((0x04, base_flags | flags))
        self.act.set(self.i, over)
        return {'t': round(now, 2), 'bot': self.i, 'team': self.team, 'pos': [round(v, 2) for v in me],
                'yaw': round(self.yaw, 2), 'target': tgt and tgt[0], 'dist': round(dist, 1), 'style': self.style,
                'fwd': round(fwd, 2), 'strafe': round(strafe, 2), 'fire': firing, 'flags': flags}


USE_DEAD_FLAG = False
BLOCK_PULLS = 10       # trigger pulls at one target without a hit before it counts as behind cover
SPREAD_AT_START = True # kill every bot once at the start so each one respawns at a spawn point (not all in one spot)
SUPER_SLOT = False   # 18:55: the 'new gun = super' test fired 14-34 times in 90 s (false), so slot 3 is not forced
KNOBS = {'LEAD': 0.12, 'AIM_SETTLE': 0.85, 'AIM_JITTER': 0.006, 'GATE_M': 0.35, 'RELOAD_AFTER': 2.5,
         'MELEE_M': 2.8, 'AIM_START': 1.0, 'ENGAGE_M': 10.0, 'SWITCH_AFTER': 3.0, 'HEAD_Z': 1.65, 'RUSH_M': 4.0}
KNOB_RANGE = {'LEAD': (0.0, 0.3), 'AIM_SETTLE': (0.6, 0.95), 'AIM_JITTER': (0.0, 0.02), 'GATE_M': (0.15, 0.8),
              'RELOAD_AFTER': (1.0, 5.0), 'MELEE_M': (1.5, 4.0), 'AIM_START': (0.3, 1.5), 'ENGAGE_M': (4.0, 20.0), 'SWITCH_AFTER': (1.5, 8.0),
              'HEAD_Z': (1.0, 1.95), 'RUSH_M': (0.0, 8.0)}   # aim height above the feet: the learner finds where hits kill fastest (crits)


class AimCal:
    """Self-calibrating aim (19:10). Every shot uses a pitch offset from a grid; the game's damage events say which shots
    hit; offsets that hit more get used more (per distance band), so the bots find their own aim error and fix it.
    Kept in brain-memory.json '_aim'."""
    GRID = [-0.12, -0.05, 0.0, 0.025, 0.05, 0.08, 0.12, 0.16, 0.20, 0.25, 0.30]   # 19:20: +0.16 (lower) won close up: grid widened

    def __init__(self):
        self.m = {}

    def bind(self, memory):
        self.m = memory.setdefault('_aim', {})

    def band(self, d):
        return 'near' if d < 10 else 'mid' if d < 25 else 'far'

    def stats(self, d):
        b = self.m.setdefault(self.band(d), {})
        return {o: b.setdefault(f'{o:+.3f}', [0, 0]) for o in self.GRID}

    def pick(self, d):
        st = self.stats(d)
        if random.random() < 0.25:
            return random.choice(self.GRID)
        return max(self.GRID, key=lambda o: (st[o][1] + 1) / (st[o][0] + 3) + random.uniform(0, 0.01))

    def shot(self, d, off):
        self.stats(d)[off][0] += 1

    def hit(self, d, off):
        self.stats(d)[off][1] += 1

    def best(self):
        out = {}
        for band, b in self.m.items():
            if b:
                k = max(b, key=lambda o: (b[o][1] + 1) / (b[o][0] + 3))
                out[band] = (k, b[k])
        return out


AIMCAL = AimCal()


class Learner:
    """What works, kept across sessions (brain-memory.json '_learn'): every bot life is a trial of the team's best
    knobs plus a small random change. Score of a life = 3 per kill (an enemy that lost its body while this bot was
    firing at it in the last 2 s, you included) - 2 per death + 0.02 per second alive, per minute of life.
    A trial that beats the running best average moves the best toward it (a simple evolution strategy)."""

    def __init__(self, memory):
        self.m = memory.setdefault('_learn', {})
        self.m.setdefault('best', dict(KNOBS))
        for k_, v_ in KNOBS.items():
            self.m['best'].setdefault(k_, v_)
        self.m.setdefault('best_score', 0.0)
        self.m.setdefault('lives', 0)
        self.m.setdefault('history', [])
        self.trial = {}

    def start(self, b, now):
        k = dict(self.m['best'])
        if self.m.get('crit_n', 0) >= 5:          # learned crit spot height (precision hits) replaces the guess
            k['HEAD_Z'] = self.m['crit_z']
        for name, (lo, hi) in KNOB_RANGE.items():
            if random.random() < 0.5:
                k[name] = min(hi, max(lo, k[name] + random.gauss(0, (hi - lo) * 0.12)))
        b.k = k
        self.trial[b.i] = {'t0': now, 'kills': 0, 'deaths': 0, 'hits': 0, 'crits': 0, 'shots0': b.shots}

    def hit(self, i, crit):
        if i in self.trial:
            self.trial[i]['hits'] += 1
            self.trial[i]['crits'] += int(crit)

    def crit_height(self, z):
        """A precision hit (anyone's, yours included) landed z m above the victim's feet: that is where crits are."""
        n = self.m.get('crit_n', 0)
        self.m['crit_z'] = (self.m.get('crit_z', 1.65) * n + z) / (n + 1) if n < 200 else self.m['crit_z'] * 0.995 + z * 0.005
        self.m['crit_n'] = n + 1

    def kill(self, i):
        if i in self.trial:
            self.trial[i]['kills'] += 1

    def end(self, b, now, died, say):
        tr = self.trial.pop(b.i, None)
        if not tr:
            return
        life = max(now - tr['t0'], 5.0)
        shots = max(1, b.shots - tr['shots0'])
        acc = tr['hits'] / shots
        # 19:05: hits come from the game's own damage events now (dmghook): accuracy and crits count, kills most
        score = (3 * tr['kills'] + 0.4 * tr['hits'] + 0.6 * tr['crits'] - 2 * (1 if died else 0) + 0.02 * life) / (life / 60.0) \
            + 4 * acc
        self.m['lives'] += 1
        n = self.m['lives']
        rate = 0.3 if score > self.m['best_score'] else 0.05
        for name in KNOBS:
            self.m['best'][name] += rate * (b.k[name] - self.m['best'][name])
        self.m['best_score'] += (score - self.m['best_score']) / min(n, 20)
        self.m['history'] = (self.m['history'] + [[round(now), b.i, tr['kills'], int(died), round(life), round(score, 2)]])[-500:]
        say(f'brains: learn: bot {b.i} life {life:.0f} s, kills {tr["kills"]}, hits {tr["hits"]}/{shots} shots, crits {tr["crits"]}, died {died} -> score {score:.2f} '
            f'(team best avg {self.m["best_score"]:.2f} over {n} lives)')
# aim knobs (the learner tunes these per bot)
EYE_Z, HEAD_Z = 1.5, 1.65
LEAD = 0.12
GATE_M = 0.35
AIM_SETTLE = 0.85
AIM_JITTER = 0.006
AIM_START = 1.0
RELOAD_AFTER = 2.5
MELEE_M = 2.8
GAME_TEAM = {0: 0, 1: 1}   # brain team -> game team byte (you are 0: team A)


def is_local(game, i):
    """Bot i carries your identity (firetest.localize): the game treats it as a local player."""
    try:
        import phantom
        r0 = phantom.player0(game)
        return game.p.read(r0 + i * phantom.STRIDE + 0x620, 8) == game.p.read(r0 + 0x620, 8)
    except OSError:
        return False
DEAD_FLAG = 0xA30     # unit object offset: 0 alive, 0x101 dead (13:17 deathwatch)


def dead_flag(game, i):
    try:
        import goto, struct
        _, uh = actions.unit_record(game, i)
        return struct.unpack('<I', game.p.read(goto._object(game.p, game.base, uh) + DEAD_FLAG, 4))[0]
    except OSError:
        return 0


def run_team(game, bots, say, secs=60, hz=15, shot_every=0, shot_dir=None, shot_fn=None, watch=None):
    try:
        memory = json.load(open(MEM))
    except (OSError, ValueError):
        memory = {}
    act = actions.Actions(game, bots)
    brains = [Brain(game, i, act, memory.setdefault(str(i), {})) for i in bots]
    for b in brains:
        act.set(b.i, [(0x70, 0.0)])
    act.install()
    act.p.write(act.data, b'\x01')
    log, t0, last_shot, k = [], time.time(), time.time(), 0
    dead_since, respawns = {}, {}
    # game teams (14:45): the disposition test 0x1D9CE0 reads a team byte per player; you are 0, bots start at
    # -1 (no team). Bots get the game team that matches team_of, so the game itself sorts friend from foe.
    game_teams = not os.path.exists(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'teams.off'))

    team_writes = {}

    def apply_teams():
        if not game_teams:
            return
        for b_ in brains:
            try:
                t_ = GAME_TEAM.get(team_of(b_.i), team_of(b_.i))
                if firetest.set_body_team(game, b_.i, t_):
                    team_writes[b_.i] = team_writes.get(b_.i, 0) + 1
                    if team_writes[b_.i] <= 3:
                        say(f'brains: bot {b_.i} body on game team {t_}')
            except OSError:
                pass
    last_rebuild, relocal = [0.0], {}
    import spawnmap
    smap = spawnmap.SpawnMap()
    learner = Learner(memory)
    AIMCAL.bind(memory)
    by_index = {b_.i: b_ for b_ in brains}
    tap = None
    try:
        import dmghook
        tap = dmghook.DamageTap(game); tap.install()
        say('brains: damage tap in (the game reports every hit: attacker, victim, where, precision)')
    except Exception as exc:  # noqa: BLE001
        say(f'brains: damage tap failed: {exc}')
        tap = None
    hit_stats, pending, biped_of = {}, None, {}
    last_biped = [0.0]
    for b_ in brains:
        learner.start(b_, time.time())
    alive_prev = {}
    import firetest
    if SPREAD_AT_START and len(smap.spawns) >= 4:
        say(f'brains: spreading the bots over {len(smap.spawns)} spawn points (each is dropped once and respawns at one)')
        for b_ in brains:
            try:
                firetest.drop(game, b_.i)
            except Exception:  # noqa: BLE001
                pass
    kills_by = {}
    you_fired = [0.0]
    p0_state = [None]
    act_seen = {}
    ammo_log = []
    p0_log = open(os.path.join(HERE, 'p0flags.log'), 'a')
    poses = {}
    flag_seen = {}
    say(f'brains: death flags at start (+{DEAD_FLAG:#x}): ' + str({i: hex(dead_flag(game, i)) for i in [0] + list(bots)}))
    ammo_cache, last_refill = {}, 0.0      # bot -> (unit handle, ammo slots); refilled every 3 s (08:59: they ran dry)
    import firetest
    ctl = os.path.join(HERE, 'brain-control.txt')     # write 'stop' into it to end a run early
    open(ctl, 'w').write('run')
    try:
        while time.time() - t0 < secs:
            now = time.time()
            try:
                if open(ctl).read().strip().lower() == 'stop':
                    say('brains: stop requested (brain-control.txt)')
                    open(ctl, 'w').write('run')
                    break
            except OSError:
                pass
            if watch is not None:
                try:
                    watch.tick(now)
                except Exception:  # noqa: BLE001
                    pass
            if now - last_refill > 1.0:
                apply_teams()            # ammo: bots run dry (this activity only refills yours)
                last_refill = now
                if int(now - t0) % 10 == 0:
                    ammo_row = {}
                    for b_ in brains:
                        try:
                            w_ = firetest.held_weapon(game, b_.i)
                            ammo_row[b_.i] = (game.p.u(w_ + firetest.RESERVE, 'i'), game.p.u(w_ + firetest.MAGAZINE, 'i'))
                        except OSError:
                            ammo_row[b_.i] = None
                    ammo_log.append((round(now - t0), ammo_row))
                for b in brains:
                    try:
                        firetest.refill(game, b.i, heavy=(now < b.heavy_until))
                    except Exception:  # noqa: BLE001  (dead / no body right now)
                        pass
            # dead bots: after 6 s without a body, build a new one (the hook site is shared, so the actions hook
            # comes out for the call and goes back in after)
            try:
                fl0 = game.p.u(game.base + actions.UPDATE + 0x20 + 4, 'I')
                if fl0 & FIRE:
                    you_fired[0] = now
                a0 = game.p.read(game.base + actions.UPDATE + 0x20, 0xE0)
                old0 = p0_state[0]
                p0_state[0] = a0
                if old0 is not None:         # your inputs, always recorded: every small-int field that changed
                    ch = []
                    for off_ in range(0, 0xE0, 4):
                        if off_ in (8, 0xC, 0x20, 0x24, 0x70, 0xA0, 0xA4, 0xA8, 0xAC):
                            continue
                        v0_, v1_ = struct.unpack_from('<I', old0, off_)[0], struct.unpack_from('<I', a0, off_)[0]
                        if v0_ != v1_ and (off_ == 4 or (v0_ < 0x10000 or v0_ == 0xFFFFFFFF) and (v1_ < 0x10000 or v1_ == 0xFFFFFFFF)):
                            ch.append(f'+{off_:#x}:{v0_:#x}->{v1_:#x}')
                    if ch:
                        p0_log.write(f'{time.strftime("%H:%M:%S")} {now % 1000:.2f} ' + ' '.join(ch) + '\n'); p0_log.flush()
            except OSError:
                pass
            # who is alive; deaths -> kill credit; floor and native spawns -> the spawn map
            poses = {}
            for j in range(0, max(bots) + 1):
                try:
                    pz_ = actions.pose(game, j)
                    poses[j] = pz_[0] if pz_ else None
                except OSError:
                    poses[j] = None
            try:
                yaw0_ = struct.unpack('<f', game.p.read(game.base + actions.UPDATE + 0x20 + 8, 4))[0]
            except OSError:
                yaw0_ = None
            smap.observe(now, poses, yaw0_, team_of)
            for j, xyz in poses.items():
                was = alive_prev.get(j)
                alive_prev[j] = xyz is not None
                if was and xyz is None:
                    for b_ in brains:
                        if team_of(b_.i) != team_of(j) and now - b_.fired_at.get(j, 0) < 2.0:
                            learner.kill(b_.i)
                            kills_by[b_.i] = kills_by.get(b_.i, 0) + 1
                            say(f'brains: player {j} down; credit bot {b_.i}')
                    for b_ in brains:
                        if b_.i == j:
                            learner.end(b_, now, True, say)
            for b_ in brains:                 # what the game really holds in each bot's action (diagnostic)
                try:
                    a_ = game.p.read(game.base + actions.UPDATE + 0x20 + b_.i * 0xE0, 0xE0)
                    key_ = (f'{struct.unpack_from("<I", a_, 4)[0]:#x}', struct.unpack_from('<I', a_, 0x34)[0],
                            struct.unpack_from('<I', a_, 0x38)[0], struct.unpack_from('<I', a_, 0x78)[0],
                            struct.unpack_from('<I', a_, 0x80)[0])
                    act_seen.setdefault(b_.i, {}).setdefault(str(key_), 0)
                    act_seen[b_.i][str(key_)] += 1
                except OSError:
                    pass
            if tap is not None:
                if now - last_biped[0] > 1.0:
                    last_biped[0] = now
                    biped_of.clear()
                    for j in range(0, max(bots) + 1):
                        try:
                            biped_of[game.p.u(firetest._team_obj(game, j) + 0x54, 'I')] = j
                        except OSError:
                            pass
                try:
                    events = tap.poll()
                except OSError:
                    events = []
                for tag, idx, e in events:
                    u_ = struct.unpack('<64I', e); f_ = struct.unpack('<64f', e)
                    if tag == 1:
                        pending = (biped_of.get(u_[0x78 // 4]), f_[4:7], f_[0x48 // 4] > 1.5)
                    elif tag == 2 and pending:
                        victim, hpos, crit = pending
                        attacker = biped_of.get(u_[0x7C // 4])
                        pending = None
                        if attacker is None or victim is None or attacker == victim:
                            continue
                        st_ = hit_stats.setdefault(attacker, [0, 0]); st_[0] += 1; st_[1] += int(crit)
                        learner.hit(attacker, crit)
                        bb = by_index.get(attacker)
                        if bb:
                            bb.on_hit(victim)
                        if bb and bb.last_shot and now - bb.last_shot[0] < 0.6 and bb.last_shot[1] == victim:
                            AIMCAL.hit(bb.last_shot[2], bb.last_shot[3])
                        vp = poses.get(victim)
                        if crit and vp is not None:
                            learner.crit_height(hpos[2] - vp[2])
            for i, t in list(relocal.items()):
                if now >= t:
                    relocal.pop(i)
                    try:
                        firetest.localize(game, i, say)
                    except OSError as exc:
                        say(f'brains: relocalize {i} failed: {exc}')
            for b in brains:
                try:
                    alive = actions.pose(game, b.i)
                except OSError:
                    alive = None
                # killed in a fight, the body stays as a corpse with a valid handle; the unit's +0xA30 flag goes
                # 0 -> 0x101 (13:17 run: you went down to team B at 392 s). Drop the corpse under the map so the
                # rebuild below brings the bot back.
                fv = dead_flag(game, b.i) if alive else None
                if fv is not None:
                    flag_seen.setdefault(b.i, {}).setdefault(hex(fv), 0)
                    flag_seen[b.i][hex(fv)] += 1
                if alive and fv == 0x101 and USE_DEAD_FLAG:   # 13:35: 0x101 also seen on living bots -> off
                    if b.i not in dead_since:
                        say(f'brains: bot {b.i} died (flag {dead_flag(game, b.i):#x}); clearing the corpse')
                        try:
                            firetest.drop(game, b.i)
                        except Exception:  # noqa: BLE001
                            pass
                    dead_since.setdefault(b.i, now)
                    continue
                if alive:
                    if b.i in dead_since:
                        say(f'brains: bot {b.i} has a body again after {now - dead_since[b.i]:.1f} s')
                    dead_since.pop(b.i, None)
                    continue
                if b.i not in dead_since:
                    ago = f'; you last fired {now - you_fired[0]:.1f} s ago' if you_fired[0] else '; you have not fired'
                    say(f'brains: bot {b.i} lost its body' + (' (local)' if is_local(game, b.i) else '') + ago)
                dead_since.setdefault(b.i, now)
                # 14:11: rebuilding a local bot crashed the game (0x65B7F2), twice right after another rebuild;
                # 14:22: the game never revives local bots itself. So: one rebuild at a time, 10 s apart, with
                # the bot's own identity back for the rebuild; it gets yours again 3 s later.
                if now - last_rebuild[0] < 10:
                    continue
                if now - dead_since[b.i] > 6 and respawns.get(b.i, 0) < 50:
                    last_rebuild[0] = now
                    try:
                        import phantom
                        if firetest.unlocalize(game, b.i):
                            relocal[b.i] = now + 3
                        act.off(); act.uninstall()
                        off = random.choice(phantom.RESPAWN_OFFSETS)
                        living = {j: xyz for j, xyz in poses.items() if xyz is not None}
                        spot = smap.choose(team_of(b.i), living, team_of)
                        phantom.spawn_body(game, b.i, say, offset=off, at=spot)
                        respawns[b.i] = respawns.get(b.i, 0) + 1
                        learner.start(b, time.time())
                        say(f'brains: bot {b.i} respawned (#{respawns[b.i]}) ' +
                            (f'at spawn spot {spot} (team {team_of(b.i)})' if spot else f'at {off} from player 0'))

                    except Exception as exc:  # noqa: BLE001
                        say(f'brains: bot {b.i} respawn failed: {exc}')
                        respawns[b.i] = respawns.get(b.i, 0) + 1
                    finally:
                        dead_since[b.i] = time.time()
                        act.install(); act.p.write(act.data, b'\x01')
            for b in brains:
                try:
                    st = b.step(now)
                except OSError as exc:
                    st = {'bot': b.i, 'error': str(exc)}
                if st and int((now - t0) * 2) != int((now - t0 - 1.0 / hz) * 2):
                    log.append(st)
            if shot_every and shot_fn and now - last_shot > shot_every:
                k += 1
                last_shot = now
                try:
                    shot_fn(os.path.join(shot_dir, f'shot-brains-{(k - 1) % 12 + 1}.bmp'))   # 12 kept, cycled
                except OSError:
                    pass
            if int(now - t0) // 60 != int(now - t0 - 1.0 / hz) // 60:     # learning saved every minute
                try:
                    json.dump(memory, open(MEM, 'w'), indent=1)
                    smap.save()
                except OSError:
                    pass
            time.sleep(1.0 / hz)
    finally:
        act.off()
        act.uninstall()
        if tap is not None:
            tap.uninstall()
        json.dump(memory, open(MEM, 'w'), indent=1)
    moved = {}
    for b in bots:
        ps = [s['pos'] for s in log if s.get('bot') == b and 'pos' in s]
        if len(ps) > 1:
            moved[b] = round(sum(math.dist(ps[n][:2], ps[n + 1][:2]) for n in range(len(ps) - 1)), 1)
    say(f'brains: game-team writes per bot {team_writes}')
    for b_ in brains:
        learner.end(b_, time.time(), False, say)
    try:
        json.dump(memory, open(MEM, 'w'), indent=1)
        smap.save()
    except OSError:
        pass
    say(f'brains: hits (all, precision) per player from the game: {hit_stats}; crit height learned '
        f'{learner.m.get("crit_z", 0):.2f} m over {learner.m.get("crit_n", 0)} precision hits')
    errs = [e for b_ in brains for e in b_.aim_err_log]
    if errs:
        import statistics as _st
        for lo, hi in ((0, 10), (10, 25), (25, 200)):
            sel = [e for e in errs if lo <= e[0] < hi]
            if sel:
                ye = [e[1] for e in sel]; pe = [e[2] for e in sel]
                say(f'brains: REAL look error at trigger pulls, {lo}-{hi} m ({len(sel)} pulls): yaw mean {_st.mean(ye):+.3f} '
                    f'abs {_st.mean(abs(x) for x in ye):.3f} rad; pitch mean {_st.mean(pe):+.3f} abs {_st.mean(abs(x) for x in pe):.3f} rad '
                    f'(miss at range ~ {_st.mean(abs(x) for x in ye) * (lo + hi) / 2 if hi < 200 else 0:.2f} m sideways)')
        json.dump(errs, open(os.path.join(HERE, 'aim-errors.json'), 'w'))
    say(f'brains: trigger pulls per bot {dict((b_.i, b_.pulls) for b_ in brains)}')
    say(f'brains: aim calibration (best pitch offset per range: offset, [shots, hits]): {AIMCAL.best()}')
    say(f'brains: kills credited {kills_by}; spawn map: {len(smap.spawns)} native spawns, {len(smap.floor)} floor cells; '
        f'learned knobs {dict((k_, round(v_, 3)) for k_, v_ in learner.m["best"].items())}')
    say(f'brains: path length per bot {moved}; respawns {respawns}; ticks {act.ticks()}')
    say(f'brains: held weapon (reserve, magazine) every 10 s: {ammo_log[-12:]}')
    say(f'brains: bot actions as the game held them (flags, +0x34, +0x38, +0x78, +0x80): {act_seen}')
    say('brains: supers used per bot ' + str({b_.i: getattr(b_, 'supers', 0) for b_ in brains}))
    say('brains: firing share per bot ' + str({b_.i: f'{100.0 * sum(1 for s_ in log if s_.get("bot") == b_.i and s_.get("fire")) / max(1, sum(1 for s_ in log if s_.get("bot") == b_.i and s_.get("target") is not None)):.0f}% of samples with a target, shots {b_.shots}' for b_ in brains}))
    say(f'brains: +{DEAD_FLAG:#x} values seen per bot (loop counts): {flag_seen}')
    if watch is not None:
        watch.report(say)
    return log


class Single:
    """The old single-bot API (bodylab 'brain'): one bot, wandering / chasing anyone."""
    def __init__(self, game, index, say):
        self.g, self.i, self.say = game, index, say

    def run(self, secs=60, hz=15):
        return run_team(self.g, [self.i], self.say, secs, hz)


Brain_ = Brain

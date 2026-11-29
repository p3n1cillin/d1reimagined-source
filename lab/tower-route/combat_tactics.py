# SPDX-License-Identifier: GPL-2.0-or-later
"""Decisions for combat2 (--tactics): when to use the super, grenade and melee, when a target is
behind cover, how to treat a stationary turret. Pure functions over plain inputs, so they run offline.

Every number here is lab tuning from build 56578 runs, not game data.
"""
import math

import numpy as np

# --- the "Super Charged" notice ---------------------------------------------------------------
# The game raises a notice at the bottom of the screen when the super is charged: a full-width cyan
# line (0, 224, 255) three rows thick at y 893-895 of the emulator's 1936x1119 frame, over a dark band
# with a cyan "?" ring. Measured on posted-mode frames of two lab runs (hangar, 29 Nov). The notice is
# a generic tutorial notice (it has no text we read), so a charge is a latch (see SuperState).
NOTICE_ROWS = (892, 897)
NOTICE_X = (20, 1900)
NOTICE_MIN_FRAC = 0.6       # share of the columns that must be cyan on a row (tuning)


def super_notice(img):
    """Whether the bottom notice's cyan line is on this frame (posted-mode emulator frame, RGB)."""
    if img is None or img.shape[0] < NOTICE_ROWS[1] + 100 or img.shape[1] < NOTICE_X[1]:
        return False
    a = img[NOTICE_ROWS[0]:NOTICE_ROWS[1], NOTICE_X[0]:NOTICE_X[1]].astype(int)
    cyan = (a[..., 0] < 80) & (a[..., 1] > 150) & (a[..., 2] > 180)
    rows = cyan.mean(axis=1)
    # at least two of the rows are the line, and the band under it is not (not a cyan wall)
    if int((rows >= NOTICE_MIN_FRAC).sum()) < 2:
        return False
    below = img[NOTICE_ROWS[1] + 20:NOTICE_ROWS[1] + 80, NOTICE_X[0]:NOTICE_X[1]].astype(int)
    below_cyan = ((below[..., 0] < 80) & (below[..., 1] > 150) & (below[..., 2] > 180)).mean()
    return below_cyan < 0.2


class SuperState:
    """Charged = the notice was seen since the last use. The notice may stay up after the super is
    spent (or be dismissed while it is still charged), so a use blocks the cue for RECHARGE_S."""
    RECHARGE_S = 120.0      # lab tuning: ignore the notice for this long after a use

    def __init__(self):
        self.charged, self.used_at = False, -1e9

    def see(self, img, now):
        if now - self.used_at >= self.RECHARGE_S and super_notice(img):
            self.charged = True
        return self.charged

    def used(self, now):
        self.charged, self.used_at = False, now


# --- abilities ---------------------------------------------------------------------------------
SUPER_RANGE = 25.0          # lab tuning: a target this near is worth the super
SUPER_CROWD, SUPER_CROWD_R = 2, 15.0
SUPER_HURT_H, SUPER_HURT_R = 0.5, 12.0
GREN_MIN, GREN_MAX, GREN_EVERY = 8.0, 25.0, 20.0
MELEE_MAX = 2.5
HEAVY_VITAL = 1.2           # a Dreg's health sum is about 1, a Captain's 3 (the melee rule in combat2)


def count_near(me, positions, radius, merge=1.2):
    """Distinct enemies within `radius` of `me` (xy). Positions of one enemy from two readers
    (squad member, body object) closer than `merge` count once."""
    seen = []
    for p in positions:
        if math.dist(me[:2], p[:2]) > radius:
            continue
        if all(math.dist(p[:2], q[:2]) >= merge for q in seen):
            seen.append(p)
    return len(seen)


def should_super(charged, near15, target_heavy, target_dist, health, nearest):
    """Hold L1+R1: charged and (a) >= 2 live enemies within 15 m, (b) the target is a turret/heavy
    within super range, or (c) health below 0.5 with an enemy within 12 m."""
    if not charged:
        return False
    if near15 >= SUPER_CROWD:
        return True
    if target_heavy and target_dist is not None and target_dist <= SUPER_RANGE:
        return True
    return health is not None and health < SUPER_HURT_H and nearest is not None and nearest <= SUPER_HURT_R


def should_grenade(d, now, last):
    return d is not None and GREN_MIN <= d <= GREN_MAX and now - last >= GREN_EVERY


def should_melee(d):
    return d is not None and d <= MELEE_MAX


class Uses:
    """Ability counts for the log."""
    def __init__(self):
        self.n = {'super': 0, 'grenade': 0, 'melee': 0}

    def add(self, what):
        self.n[what] += 1

    def text(self):
        return 'super %d grenade %d melee %d' % (self.n['super'], self.n['grenade'], self.n['melee'])


# --- line of sight -------------------------------------------------------------------------------
OCCLUDED_PASSES = 3         # lab tuning: aimed passes with no hit evidence before the lock counts as behind cover
STRAFE_MS = (400, 600)      # lab tuning: the sidestep that re-checks the view


def hit_evidence(vital_drop, plate_near_reticle, recent_hit):
    """A pass shows the target is seen when its native vital dropped, a plate sits near the reticle,
    or a hit was confirmed a moment ago. vital_drop is None when the vital cannot be read."""
    return bool(vital_drop) or bool(plate_near_reticle) or bool(recent_hit)


class LineOfSight:
    """Counts aimed passes per lock with no hit evidence; a lock past OCCLUDED_PASSES is occluded."""
    def __init__(self, passes=OCCLUDED_PASSES):
        self.passes, self.miss, self.evidence_at = passes, {}, {}

    def note(self, lock, evidence, now):
        if evidence:
            self.miss[lock] = 0
            self.evidence_at[lock] = now
        else:
            self.miss[lock] = self.miss.get(lock, 0) + 1
        return self.occluded(lock)

    def occluded(self, lock):
        return self.miss.get(lock, 0) >= self.passes

    def clear(self, lock):
        self.miss[lock] = 0


def strafe_ms(n):
    """Alternating A/D sidestep: returns (key, ms) for the n-th re-check."""
    return ('A' if n % 2 == 0 else 'D'), STRAFE_MS[0] + (n * 100) % (STRAFE_MS[1] - STRAFE_MS[0] + 1)


def pick_target(cands, blocked, evidence_at, now, slack=15.0, fresh_s=10.0):
    """cands: [(dist, key, ...)]. The nearest not blocked, but one with hit evidence in the last
    fresh_s seconds wins if it is within `slack` m of the nearest. None if all are blocked."""
    ok = [c for c in cands if blocked.get(c[1], 0) <= now]
    if not ok:
        return None
    best = min(ok, key=lambda c: c[0])
    seen = [c for c in ok if now - evidence_at.get(c[1], -1e9) < fresh_s and c[0] <= best[0] + slack]
    return min(seen, key=lambda c: c[0]) if seen else best


# --- stationary targets (turrets) ------------------------------------------------------------------
STATIONARY_S, STATIONARY_TOL = 10.0, 0.3     # moved less than 0.3 m in 10 s
STAT_MIN_RANGE = 15.0       # lab tuning: never stand still nearer than this to a stationary target
STAT_WANT_RANGE = 20.0      # lab tuning: where to fire from when the floor allows
STAT_MAX_WITHDRAWS = 4      # step-backs in a row before firing anyway (a wall behind us)
FAST_RETREAT_AT = 0.8       # lab tuning: back off below this when health is falling fast
HEAVY_RETREAT_AT = 0.65     # lab tuning: back off earlier against stationary/heavy targets


class StationaryTracker:
    def __init__(self, window=STATIONARY_S, tol=STATIONARY_TOL):
        self.window, self.tol, self.anchor = window, tol, {}

    def update(self, key, pos, now):
        a = self.anchor.get(key)
        if a is None or math.dist(a[0], pos) > self.tol:
            self.anchor[key] = (pos, now)

    def stationary(self, key, now):
        a = self.anchor.get(key)
        return a is not None and now - a[1] >= self.window


NEAR_FIRE = 5.0             # lab tuning: nearer than this, firing at the lock always comes first
FAST_DROP, FAST_DROP_S = 0.3, 2.0   # lab tuning: health fell this much in this many seconds


def stationary_action(d, just_fired, withdraws):
    """'hide' after a burst (peek, then step behind cover), 'withdraw' while nearer than
    STAT_MIN_RANGE, else 'fire'."""
    if just_fired:
        return 'hide'
    if d < STAT_MIN_RANGE and withdraws < STAT_MAX_WITHDRAWS:
        return 'withdraw'
    return 'fire'


def health_drop(history, now):
    """Health lost over the last FAST_DROP_S seconds. history: [(t, h)] oldest first."""
    recent = [h for t, h in history if now - t <= FAST_DROP_S]
    return max(0.0, max(recent) - recent[-1]) if len(recent) >= 2 else 0.0


def fast_drop(history, now):
    return health_drop(history, now) > FAST_DROP


def decide(d, stationary, under_fire, occluded, just_fired, withdraws):
    """One action for a pass at an aimed lock: 'fire', 'withdraw', 'hide' or 'sidestep'.
    A lock nearer than NEAR_FIRE is always fired at: windows and glass read as no hit evidence,
    and the enemy is right there. Under damage a stationary target is fired at, not backed away
    from (backing off in its sight only lost health); the burst is then followed by 'hide'."""
    if d < NEAR_FIRE:
        return 'fire'
    if stationary:
        if just_fired:
            return 'hide'
        if d < STAT_MIN_RANGE and withdraws < STAT_MAX_WITHDRAWS and not under_fire:
            return 'withdraw'
    if occluded:
        return 'sidestep'
    return 'fire'


def retreat_threshold(base, heavy, fast=False):
    """Retreat sooner against heavy targets, and (fast=True) when health is falling fast."""
    t = max(base, HEAVY_RETREAT_AT) if heavy else base
    return max(t, FAST_RETREAT_AT) if fast else t


def recovered(h):
    """The shield is back: no bar (a full one hides on desktop frames) or nearly full."""
    return h is None or h >= 0.9

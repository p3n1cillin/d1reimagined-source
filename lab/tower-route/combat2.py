"""Combat controller v2 (56578): vision confirms a live enemy (nameplate), memory gives its position,
native yaw/pitch aim locks on and tracks it. In-process keys only (no PowerShell per action).

    combat2.py --seconds 120 [--shots DIR] [--log FILE]
Stops (exit 3) when the Guardian's unit changes (death). Every loop moves a stick.
"""
import argparse, ctypes, importlib.util, json, math, os, shutil, struct, sys, time
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); import routepaths  # noqa: E402
SENSE = str(routepaths.SETUP)   # d1-winguest.py, d1_unit_tracking.py and d1_squad_tracking.py
sys.path.insert(0, SENSE)
def L(n, p=None):
    s = importlib.util.spec_from_file_location(n, p or os.path.join(HERE, n + '.py')); m = importlib.util.module_from_spec(s); s.loader.exec_module(m); return m
g = L('g', os.path.join(SENSE, 'd1-winguest.py')); pl = L('plates'); hp = L('health'); fight = L('fight'); ct = L('combat_tactics')
import d1_unit_tracking as ut
from d1_squad_tracking import SquadReader, Unavailable   # PR #68: live squad members' native body positions
VITALS = L('native_vitals', os.path.join(HERE, 'read_vitals.py'))  # read-only

u32 = ctypes.WinDLL('user32')
_s = importlib.util.spec_from_file_location('gamefocus', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'gamefocus.py')); _gf = importlib.util.module_from_spec(_s); _s.loader.exec_module(_gf)
VK = {'W': 0x57, 'A': 0x41, 'S': 0x53, 'D': 0x44, 'I': 0x49, 'J': 0x4A, 'K': 0x4B, 'L': 0x4C,
      'FIRE': 0x4F, 'ADS': 0x45, 'GREN': 0x51, 'MELEE': 0x55, 'RELOAD': 0x64, 'JUMP': 0x62}
_stamped = 0
_post_hwnd = None
def _d1_keys():
    import d1_keys
    return d1_keys
def _posted_key(k, down):
    """Posted mode (D1_KEYS_POST=1): WM_KEYDOWN/WM_KEYUP to the emulator window, so keys reach it with
    the desktop locked. No focus, no keybd_event. The window is found once; re-found if a post fails."""
    global _post_hwnd
    import d1_keys
    vk = VK[k]
    lp = d1_keys.post_lparam(vk, u32.MapVirtualKeyW(vk, 0), down)
    for _ in range(2):
        if not _post_hwnd:
            _post_hwnd = d1_keys._window()
        if _post_hwnd and u32.PostMessageW(_post_hwnd, 0x100 if down else 0x101, vk, lp):
            return
        _post_hwnd = None
    raise RuntimeError('posted key %s (%s) did not reach the emulator window' % (k, 'down' if down else 'up'))
def key(k, down):
    global _stamped
    import d1_keys
    posted = d1_keys.post_mode()
    if down:
        if not posted:
            _gf.ensure()
        if time.time() - _stamped > 30:
            # The idle guard (d1-idle-guard.sh) presses keys after 300 s without this stamp, which
            # d1-pad.ps1 and d1_keys write; a long fight pressing keys directly never did.
            _stamped = time.time()
            try:
                with open(os.path.join(HERE, '..', '..', 'tools', 'ps4_setup', 'd1-pad-last.txt'), 'w') as f:
                    f.write(str(int(_stamped)))
            except OSError:
                pass
    if posted:
        _posted_key(k, down)
        return
    u32.keybd_event(VK[k], u32.MapVirtualKeyW(VK[k], 0), 0 if down else 2, None)
def tap(k, ms=60): key(k, True); time.sleep(ms / 1000); key(k, False)
def hold(k, ms): key(k, True); time.sleep(max(0, ms) / 1000); key(k, False)
def release_all():
    failed = []
    for k in VK:
        try: key(k, False)
        except RuntimeError as e: failed.append(str(e))
    if failed:
        raise RuntimeError('; '.join(failed))

YAW_RATE, PITCH_RATE = 2.76e-3, 1.2e-3          # rad per ms of right-stick hold
HFOV, VFOV = math.radians(78), math.radians(48)   # hip view, 1936x1119 capture
CX, CY, HALF_W, HALF_H = 968, 652, 960, 540       # reticle and half extents


# After a burst, wait for the muzzle-flash bloom to clear before the next frame is read. The emulator's
# own frames (posted mode) show it; desktop grabs are unchanged.
def settle():
    # Read per call: `--post` sets D1_KEYS_POST in main(), after this module is imported.
    return 0.12 if os.environ.get('D1_KEYS_POST') == '1' else 0.0


def damage_dir(img):
    """The bearing of the damage marker, radians clockwise from straight ahead (pi/2 = from the
    right), or None. The game draws a saturated orange-red chevron on a ring about 175 px around
    the reticle, pointing at whoever is hitting the Guardian. sense118's recording at junction-west:
    shot from the right while the bot swept left, facing a wall, until it died."""
    a = img[CY - 260:CY + 260, CX - 260:CX + 260].astype(int)
    yy, xx = np.mgrid[-260:260, -260:260]
    r = np.hypot(xx, yy)
    # A weapon muzzle flash blooms across the damage-marker ring on the emulator's own frames; ignore
    # frames with a bright flash core there (posted mode only). The thresholds were measured on build
    # 56578 emulator frames from one lab run (tuning, not game data). A bright scene can also trip it
    # and hide a hit marker; accepted, since the next pass reads again.
    if os.environ.get('D1_KEYS_POST') == '1' and ((a[:, :, 0] > 230) & (a[:, :, 1] > 200) & (a[:, :, 2] > 150) & (r < 160)).sum() > 2000:
        return None
    m = (a[:, :, 0] > 200) & (a[:, :, 1] < 120) & (a[:, :, 2] < 70) & (a[:, :, 0] - a[:, :, 1] > 120) & (r > 140) & (r < 230)
    if m.sum() < 150:
        return None
    return math.atan2(xx[m].mean(), -yy[m].mean())
FEET = (b'\xf6\xce\x9d\x80', b'\xe5\xcc\x9d\x80')     # body root at floor height (Dreg/Vandal, Captain)
TORSO = (b'\x37\xe1\x9d\x80', b'\x8b\xdc\x9d\x80')    # ~1.3 m above its root while upright; floor height as a corpse
ENEMY_HDR = FEET + TORSO
# Melee reach (R1 lunges): sense115 died twice to Fallen at 2.4-2.6 m, shooting and then turning its
# back on them to reach cover. A Titan's melee kills a Dreg outright.
MELEE_RANGE = 3.0
# An object of an enemy's type within this of the Guardian is its own, not an enemy: newguardian-keep1
# locked 0x37fe96290 at 0.2-0.4 m in fights minutes and metres apart at junction-west, and each pass
# on it spent 5-6 s turning at its own feet and meleeing the air while squads 72 and 74 shot it.
# Such locks took 7% of all fight time in sense100-133, newguardian-keep1 (270 s) and level1-run1 (151 s).
SELF_R = 0.8
def wrap(a): return (a + math.pi) % (2 * math.pi) - math.pi


class World:
    def __init__(self):
        self.p, self.base = g.open_client(); self.cands, self.scanned = [], 0; self.handle = None
        self.first, self.moved = {}, {}          # unit -> first position seen, unit -> last time it had moved
        self.squads = SquadReader(self.p, self.base); self.tmap = {}
    def vital(self, key):
        """Sum of the member's native region fractions (drops when hits land), or None if unavailable."""
        t = self.tmap.get(key)
        if t is None: return None
        try: rows = VITALS.read_vitals(self.squads, t)
        except (OSError, RuntimeError, AssertionError, ValueError): return None
        return sum(r['fraction'] for row in rows for r in row['regions']) if rows else None
    def members(self, me, radius=60):
        """Native squad members (any group) with a body position: [(dist, key, pos)]. Body origin; aim adds an offset."""
        try: snap = self.squads.snapshot()
        except (OSError, Unavailable): return []
        out = []
        for t in snap['targets']:
            for part in t['parts']:
                pos = tuple(part['position'])
                if all(math.isfinite(v) for v in pos) and math.dist(pos, me) < radius:
                    key = ('sq', t['group'], t['squad'], t['member_handle']); self.tmap[key] = t
                    out.append((math.dist(pos, me), key, pos, part['role']))
                    break
        return sorted(out)
    def me(self):
        u = ut.read_unit_position(self.p, self.base)
        if u is None: return None
        if self.handle is None: self.handle = u.handle
        if u.handle != self.handle: raise RuntimeError('unit changed (death)')
        x, y, z = struct.unpack('<3f', self.p.read(u.address + ut.FORWARD_VECTORS[1], 12))
        return u.position, math.atan2(y, x), math.asin(max(-1, min(1, z)))
    def scan(self, me, radius=60):
        if time.time() - self.scanned < 2.0: return
        table = self.base + ut.OBJECT_TABLE
        entries = self.p.u(table + 8, 'Q'); stride = self.p.u(table + 0x10, 'I'); mask = self.p.u(table + 0x28, 'i') & ut.U64_MASK
        raw = self.p.read(entries, 8192 * stride); out = []
        for slot in range(8192):
            e8 = struct.unpack_from('<Q', raw, slot * stride + 8)[0]
            if not e8: continue
            unit = (entries + slot * stride - (mask & e8)) & ut.U64_MASK
            try:
                if self.p.u(unit + 0x24, 'I') & 0x1FFF != slot: continue
                hdr = self.p.read(unit, 4)
                if hdr not in ENEMY_HDR: continue
                pos = struct.unpack('<3f', self.p.read(unit + 0x1A0, 12))
            except OSError:
                continue
            if all(math.isfinite(v) for v in pos) and math.dist(pos, me) < radius:
                out.append((unit, hdr in TORSO))
        self.cands, self.scanned = out, time.time()
    def positions(self):
        out, now = [], time.time()
        for unit, torso in self.cands:
            if not torso: continue
            try: pos = struct.unpack('<3f', self.p.read(unit + 0x1A0, 12))
            except OSError: continue
            f = self.first.setdefault(unit, pos)
            if math.dist(f, pos) > 0.3:
                self.moved[unit] = now; self.first[unit] = pos
            out.append((unit, pos))
        return out
    def feet(self):
        out = []
        for unit, torso in self.cands:
            if torso: continue
            try: out.append(struct.unpack('<3f', self.p.read(unit + 0x1A0, 12)))
            except OSError: pass
        return out
    def upright(self, pos, feet):
        near = [f for f in feet if math.dist(f[:2], pos[:2]) < 1.5]
        return bool(near) and max(pos[2] - f[2] for f in near) > 0.8
    def live(self, objs, me, window=8.0):
        """Objects that moved in the last `window` s (corpses do not), nearest first."""
        now = time.time()
        feet = self.feet()
        return sorted(((math.dist(me, pos), unit, pos) for unit, pos in objs
                       if math.dist(me[:2], pos[:2]) >= SELF_R
                       and (now - self.moved.get(unit, 0) < window or self.upright(pos, feet))))


def bearing(me, yaw, pitch, t, eye=0.35):   # unit z sits ~1.3 m above the floor; the camera ~0.35 m above that
    dx, dy, dz = t[0] - me[0], t[1] - me[1], t[2] - (me[2] + eye)
    return wrap(math.atan2(dy, dx) - yaw), math.atan2(dz, math.hypot(dx, dy)) - pitch, math.hypot(dx, dy)


def aim(world, t, tries=4):
    """Native yaw/pitch onto world point t. Tolerance is the target's half-width at its distance
    (about 0.35 m), so close targets need far less settling. Returns (on_target, distance)."""
    d = 1.0
    for _ in range(tries):
        s = world.me()
        if s is None: return False, d
        ey, ep, d = bearing(*s, t)
        tol = max(0.03, math.atan2(0.35, max(d, 0.5)))
        if abs(ey) < tol and abs(ep) < tol * 1.5: return True, d
        if abs(ey) >= tol: hold('L' if ey < 0 else 'J', max(25, abs(ey) / YAW_RATE))
        if abs(ep) >= tol * 1.5: hold('I' if ep > 0 else 'K', max(25, abs(ep) / PITCH_RATE))
    s = world.me()
    if s is None: return False, d
    ey, ep, d = bearing(*s, t)
    return math.hypot(ey, ep) < math.atan2(0.6, max(d, 0.5)), d


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--seconds', type=float, default=120)
    ap.add_argument('--shots'); ap.add_argument('--log')
    ap.add_argument('--squads', help='only these squad numbers, e.g. 8,11')
    # The 2014 reference player takes hits as big as ours and survives by breaking line of sight while
    # the shield comes back (notes, 28 Oct). Backing off only below 0.35 for 3.5 s kept the Guardian
    # dying in the Breach's waves (sense105-108).
    ap.add_argument('--retreat-at', type=float, default=0.55, help='back off below this health fraction')
    ap.add_argument('--recover-s', type=float, default=5.0, help='seconds to wait out of sight for the shield')
    ap.add_argument('--cover', help='x,y to retreat to: the route behind the Guardian (the replay passes it)')
    ap.add_argument('--idle-passes', type=int, default=8,
                    help='end the fight after this many passes in a row with nothing to shoot at (0: never)')
    ap.add_argument('--post', action='store_true',
                    help='post keys and read emulator frames, so it works with the desktop locked (D1_KEYS_POST=1)')
    ap.add_argument('--tactics', choices=('auto', 'on', 'off'), default='auto',
                    help='super, grenade, line-of-sight and turret tactics (combat_tactics.py); default off; on enables it')
    a = ap.parse_args()
    tactics = a.tactics == 'on'      # auto is off until the lab shows the tactics help (hr4 was worse)
    if a.post:
        os.environ['D1_KEYS_POST'] = '1'
    cover = tuple(float(v) for v in a.cover.split(',')) if a.cover else None
    only = {int(x) for x in a.squads.split(',')} if a.squads else None
    # Focus the window without a key: NumPad4 is Square (reload), and every fight began with a
    # reload under fire.
    W = World()
    if not _d1_keys().post_mode():
        L('gamefocus').ensure()
    log = open(a.log, 'a') if a.log else None
    t_end, k, lock, lock_seen, strafe, last_gren, bursts = time.time() + a.seconds, 0, None, 0, 1, 0, 0
    sight = time.time()                                   # last time a plate sat near the reticle
    misses, hit_at = 0, 0                                 # aimed bursts with no native pool drop; last confirmed hit
    swings = 0                                            # melees in a row that did nothing
    # Line of sight: an enemy's nameplate shows only when it is in view under the reticle. A target
    # aimed at with no plate near the reticle is behind a wall: do not fire at it (sense108 emptied
    # magazines into walls at members it could locate but not see). Peek once, then skip it a while.
    blind, blocked = 0, {}                                # blind aims at this lock; lock -> blocked until
    idle = 0                                              # passes in a row with no target
    seen_h, seen_at, kept = None, 0, 0                    # last health read, when, frames kept
    last_retreat_h, worse, stand_until = None, 0, 0       # health at the last back-off; back-offs it fell
    fired, quiet = 0, 0                                   # bursts and melee at a target in view; passes since one
    super_st, uses, los, stat = ct.SuperState(), ct.Uses(), ct.LineOfSight(), ct.StationaryTracker()
    hist, tac_t = [], 0.0                                 # (time, health) for the fall rate; seconds the tactics took this pass
    withdraws, side_n = 0, 0                              # step-backs from a stationary target in a row; sidesteps made
    try:
        while time.time() < t_end:
            k += 1; vit = ''; t_pass = time.time(); tac_t = 0.0
            s = W.me()
            if s is None: time.sleep(0.15); continue
            me, yaw, pitch = s
            W.scan(me)
            img_path = os.path.join(a.shots, f'c-{k:03d}.png') if a.shots else str(routepaths.probes() / 'c2.png')
            img = fight.grab(img_path)
            h = hp.health(img); plates = pl.plates(img)
            if hp.critical(img):
                h = 0.0                                    # the red screen: critical whatever the bar says
            if h is not None:
                seen_h, seen_at = h, time.time(); hist = [x for x in hist if time.time() - x[0] < 4] + [(time.time(), h)]
            elif seen_h is not None and seen_h < 0.9 and time.time() - seen_at < 1.5:
                # A hurt bar that vanishes mid-fight is not a full one (the shield takes longer to
                # refill): it is one the reader lost, as at critical health. sense108 died that way
                # at 0.78 -> None. Assume the worst, and keep the frame to calibrate the reader.
                # Within 1.5 s of fighting only: the shield refills in a few seconds out of fire
                # (the first frames kept this way show a full, hidden bar), and a back-off resets it.
                if kept < 3 and a.log:
                    kept += 1
                    try: shutil.copy(img_path, f'{a.log}.lost-health-{kept}.png')
                    except OSError: pass
                h = 0.0
            objs = W.positions()
            # 1. Match each visible plate to the enemy object along its bearing.
            livemap = {unit: pos for _, unit, pos in W.live(objs, me)}
            for cx, cy, wd, ht in plates:
                py = -(cx - CX) / HALF_W * HFOV / 2          # screen right = clockwise = negative yaw offset
                pp = -(cy + 40 - CY) / HALF_H * VFOV / 2      # the torso sits just below its plate
                best = None
                for unit, pos in livemap.items():
                    ey, ep, d = bearing(me, yaw, pitch, pos)
                    err = math.hypot(wrap(ey - py), ep - pp)
                    if unit == lock: err *= 0.5               # hysteresis: keep the current lock
                    if err < 0.15 and (best is None or err < best[0]): best = (err, unit)
                if best:
                    lock, lock_seen = best[1], time.time(); break
            if lock in livemap: lock_seen = max(lock_seen, time.time() - 2)   # a live lock survives a blink without its plate
            target = next((pos for unit, pos in objs if unit == lock), None) if lock and time.time() - lock_seen < 4 else None
            now = time.time()
            members = [m for m in W.members(me) if (only is None or m[1][2] in only) and blocked.get(m[1], 0) < now]
            if members:
                pick = next((m for m in members if m[1] == lock), None)         # keep the current member lock
                if pick is None:
                    pick = ct.pick_target(members, blocked, los.evidence_at, now) if tactics else members[0]
                if pick[1] != lock:
                    blind = 0
                lock, target = pick[1], pick[2]
                torso = [pos for _, pos in objs if math.dist(pos[:2], target[:2]) < 1.2 and 0.6 < pos[2] - target[2] < 2.2]
                if torso:                                 # the member's own upright torso object (taller for Captains)
                    target = min(torso, key=lambda q: math.dist(q[:2], target[:2]))
                else:
                    target = (target[0], target[1], target[2] + (1.1 if pick[3] == 'body' else 0.0) - 0.2)  # body origin -> chest (aim adds +0.2)
            if target is None:
                lv = [x for x in W.live(objs, me) if x[0] < 35]
                if tactics: lv = [x for x in lv if blocked.get(x[1], 0) <= now]
                if lv:
                    lock, target = lv[0][1], lv[0][2]
            else:
                # A live enemy much nearer than the wave member chosen is the threat: the fight's
                # squad list is the wave's, and the junction's squad 64 is not in it. sense118 locked
                # a member 50 m off at the junction while something near killed it, and the
                # recording shows fire from the side the Guardian never turned to.
                lv = [x for x in W.live(objs, me) if x[0] < 25]
                if tactics: lv = [x for x in lv if blocked.get(x[1], 0) <= now]
                if lv and lv[0][0] + 10 < math.dist(me, target):
                    lock, target = lv[0][1], lv[0][2]
            # 1b. Tactics (combat_tactics.py): the super, and what kind of target this is.
            tac_heavy = tac_stat = under_fire = fast = False
            if tactics:
                now = time.time(); t_tac = now
                fast = ct.fast_drop(hist, now)
                under_fire = fast or damage_dir(img) is not None
                super_st.see(img, now)
                if target is not None and lock is not None:
                    stat.update(lock, target, now)
                    tac_stat = stat.stationary(lock, now)
                    v = W.vital(lock) if isinstance(lock, tuple) else None
                    tac_heavy = tac_stat or (v is not None and v > ct.HEAVY_VITAL)
                crowd = [m[2] for m in members] + [pos for _, _, pos in W.live(objs, me)]
                near_d = min((math.dist(me[:2], p[:2]) for p in crowd), default=None)
                t_d = math.dist(me[:2], target[:2]) if target is not None else None
                if ct.should_super(super_st.charged, ct.count_near(me, crowd, ct.SUPER_CROWD_R), tac_heavy, t_d, h, near_d):
                    key('GREN', True); key('MELEE', True); time.sleep(0.2); key('GREN', False); key('MELEE', False)
                    super_st.used(now); uses.add('super'); time.sleep(0.2)
                    print(k, f'super used (target {t_d if t_d is None else round(t_d, 1)} m, heavy {tac_heavy}, health {h}); {uses.text()}', flush=True)
                tac_t += time.time() - t_tac
            # 2. Hurt: break line of sight and recover.
            # Backing straight off and waiting in the open did not break line of sight: sense108 backed
            # off five times at the junction while health fell 0.56 -> 0.10, and died. Go back along
            # the route instead (--cover, where the Guardian came from), and if health still falls
            # over two back-offs, stand and return fire for a while: waiting under fire only loses.
            # Not with a weak enemy in melee reach: walking off turns the Guardian's back on it, and a
            # melee kills it. A Captain (health 3.0; a Dreg's is about 1) is another matter: sense116
            # stood and meleed one at critical health in the hangar and died. Back off from those.
            # Level with the Guardian: a target a floor above or below (through a catwalk's grating)
            # is not in reach, and not in view just for being close. sense124 stared down through
            # the junction-west catwalk at a Fallen below while another walked up and meleed it.
            level = target is not None and abs(target[2] - me[2]) < 2.5
            near = level and math.dist(me[:2], target[:2]) < MELEE_RANGE
            if near and isinstance(lock, tuple):
                v = W.vital(lock)
                near = v is None or v <= 1.2
            # Fighting back is for health still worth spending: at critical health it ends, and the
            # Guardian backs off anyway. Three of sense116's four hangar deaths were inside that 8 s
            # window, at 0.0-0.3 health against squads 27-38 m away.
            if h is not None and h <= 0.15:
                stand_until = 0
            retreat_at = ct.retreat_threshold(a.retreat_at, tac_heavy, fast and (target is None or math.dist(me[:2], target[:2]) >= ct.NEAR_FIRE)) if tactics else a.retreat_at
            if h is not None and h < retreat_at and time.time() >= stand_until and not near:
                worse = worse + 1 if last_retreat_h is not None and h < last_retreat_h - 0.03 else 0
                last_retreat_h = h
                if worse >= 2 and h > 0.15:
                    stand_until, worse, last_retreat_h = time.time() + 8, 0, None
                    print(k, f'health {h:.2f}: still falling after backing off; fighting back', flush=True)
                else:
                    release_all()
                    dd = damage_dir(img)
                    if dd is not None:
                        # Away from whoever is hitting it, not back along the route: sense124 backed off
                        # to its route cover at junction-west, under the same fire, three times.
                        away = 'S' if abs(dd) < 0.8 else 'W' if abs(dd) > 2.35 else 'A' if dd > 0 else 'D'
                        hold(away, 1500); hold('S', 500)
                        where_to = f'away from the hit at {math.degrees(dd):.0f} deg'
                    elif cover and math.dist(me[:2], cover) > 2.5:
                        aim(W, (cover[0], cover[1], me[2] + 0.35), tries=3)
                        hold('W', int(min(2500, 450 * math.dist(me[:2], cover))))
                        where_to = f'back to cover ({cover[0]:.0f}, {cover[1]:.0f})'
                    else:
                        hold('S', 1300); hold('A' if strafe > 0 else 'D', 600)
                        where_to = 'back off'
                    tap('RELOAD')
                    time.sleep(max(0.0, a.recover_s - 2.5))
                    if tactics and tac_heavy:              # out of sight of a turret: wait for the shield, not a timer
                        t0 = time.time()
                        while time.time() - t0 < 4 and not ct.recovered(hp.health(fight.grab(img_path))): time.sleep(0.5)
                    seen_h = None                          # recovered: no bar now means a full one
                    print(k, f'health {h:.2f}: {where_to} and recover', flush=True); continue
            if target:
                idle = 0
                fired0 = fired
                # In view now? This frame was taken after the previous pass aimed at the same lock.
                in_view = any(abs(px - CX) < 220 and py < CY + 40 for px, py, _, _ in plates)
                aim_pt = (target[0], target[1], target[2] + 0.2)   # torso object sits low in the chest; aim at upper chest
                ey0, ep0, _ = bearing(me, yaw, pitch, aim_pt)     # the lock's bearing in this frame (img's view)
                ok, d = aim(W, aim_pt)
                # Plates are hard to see in the dark hall: a hit confirmed by the target's health in the
                # last 3 s, or a target this close, counts as in view too.
                in_view = in_view or time.time() - hit_at < 3 or (d < 8 and level)
                # Aimed at it and hit from straight ahead: that is the shooter, plate or not. At
                # junction-west squad 74 shot sense124 from 19 m in the dark (no plate showed), was
                # skipped as out of sight, and killed it four times at (450, -714).
                if ok and not in_view:
                    dd = damage_dir(img)
                    in_view = dd is not None and abs(wrap(dd + ey0)) < 0.6
                if in_view: sight, blind = time.time(), 0
                if d < MELEE_RANGE and level:
                    v0 = W.vital(lock) if isinstance(lock, tuple) else None
                    tap('MELEE', 100); time.sleep(0.4)          # in reach: melee (R1)
                    uses.add('melee')
                    v1 = W.vital(lock) if v0 is not None else None
                    # A member under the floor or behind a wall is "in reach" too: sense116 meleed
                    # hangar squad 9, 1.7 m below the corridor, for ten minutes. Three swings with no
                    # damage skip it for 20 s.
                    # Only judged where the target's health can be read. The Breach's squads report
                    # none, and with no plate in the dark corridor every swing counted as a miss:
                    # sense118 skipped a Dreg at 2.6 m as "out of reach" and died to it.
                    landed = v1 < v0 - 1e-4 if v0 is not None and v1 is not None else True
                    swings = 0 if landed else swings + 1
                    if landed:
                        fired += 1; hit_at = time.time()
                    elif tactics and under_fire:
                        # In reach, swinging does nothing and we are being hit (a Vandal behind glass):
                        # fire at it, never skip it. The shots may land where the melee cannot.
                        key('FIRE', True); time.sleep(0.5); key('FIRE', False); time.sleep(settle()); fired += 1
                        print(k, f'melee at {d:.1f} m missed under fire: fired a burst', flush=True)
                    elif swings >= 3:
                        blocked[lock], swings = time.time() + 20, 0
                        print(k, f'lock {lock} in reach at {d:.1f} m but out of it: skipped for 20 s', flush=True)
                elif not in_view and plates:
                    # The lock is out of sight but enemies show on screen: shoot what can be seen, as a
                    # player would. sense125 held a lock on squad 72 at 36 m it could not see while one
                    # to three plates showed off-centre, and died at junction-west three times. The
                    # plates are from the frame before the aim turned to the lock: measure from there.
                    cx, cy, _, _ = min(plates, key=lambda q: math.hypot(q[0] - CX, q[1] - CY))
                    ry = -(cx - CX) / HALF_W * HFOV / 2 - ey0
                    rp = -(cy + 40 - CY) / HALF_H * VFOV / 2 - ep0
                    if abs(ry) > 0.02: hold('L' if ry < 0 else 'J', max(25, abs(ry) / YAW_RATE))
                    if abs(rp) > 0.03: hold('I' if rp > 0 else 'K', max(25, abs(rp) / PITCH_RATE))
                    key('FIRE', True); time.sleep(0.6); key('FIRE', False); time.sleep(settle()); fired += 1
                    blocked[lock], blind = time.time() + 5, 0
                    print(k, f'lock {lock} out of sight; fired at the plate at ({cx}, {cy})', flush=True)
                elif not ok and not in_view and (dd := damage_dir(fight.grab(img_path))) is not None:
                    # The aim never settled on the lock and the Guardian is being hit: turn to the hit
                    # (a fresh frame, since the failed aim turned part way) and fire. agr28 (7 Nov)
                    # locked junction-west squad 74 at 19-30 m with aim() failing every pass (aimed
                    # False, plates 0), fired nothing, and died nine times at (450, -714).
                    hold('L' if dd > 0 else 'J', max(25, abs(dd) / YAW_RATE))
                    key('FIRE', True); time.sleep(0.5); key('FIRE', False); time.sleep(settle()); fired += 1
                    blocked[lock], blind = time.time() + 5, 0
                    print(k, f'aim on lock {lock} failed; hit from {math.degrees(dd):.0f} deg: turned and fired', flush=True)
                elif ok and not in_view and (dd := damage_dir(img)) is not None and abs(wrap(dd + ey0)) > 0.6:
                    # Hit from elsewhere while the lock is out of sight: the shooter isn't the lock.
                    # sense125 aimed at junction-west locks 37-54 m off (bursts 0) while something
                    # else took its health from 0.8 to 0 and killed it. Turn to the hit and fire,
                    # as a player would, and leave the lock for a few seconds.
                    turn = wrap(dd + ey0)                  # from the lock's heading to the marker, clockwise
                    hold('L' if turn > 0 else 'J', max(25, abs(turn) / YAW_RATE))
                    key('FIRE', True); time.sleep(0.5); key('FIRE', False); time.sleep(settle()); fired += 1
                    blocked[lock], blind = time.time() + 5, 0
                    print(k, f'hit from {math.degrees(dd):.0f} deg, not from lock {lock}: turned and fired', flush=True)
                elif ok and not in_view:
                    # Not walking at it: closing in on an unseen target walked the Guardian into walls.
                    blind += 1
                    if tactics: los.note(lock, False, time.time())
                    if blind == 1:
                        # One short probe burst: a hit brings up the enemy's plate and health bar, so a
                        # real target shows itself next frame. Plates are missed in some light (sense108's
                        # corridor: 40 skips and almost no return fire), so never firing at all killed us.
                        key('FIRE', True); time.sleep(0.3); key('FIRE', False); time.sleep(settle())
                    elif blind == 2:
                        if tactics: sk, sms = ct.strafe_ms(side_n); side_n += 1; hold(sk, sms)
                        else: hold('A' if strafe > 0 else 'D', 450)    # peek round the corner once
                    elif blind >= 3:
                        blocked[lock], blind = time.time() + 8, 0   # behind a wall: leave it for 8 s
                        print(k, f'lock {lock} out of sight at {d:.1f} m: skipped for 8 s', flush=True)
                elif ok:
                    if tactics and tac_stat:
                        if d >= ct.STAT_MIN_RANGE: withdraws = 0
                        if ct.decide(d, True, under_fire, False, False, withdraws) == 'withdraw':
                            # never stand still within 15 m of a turret: back off (sideways too) to range
                            withdraws += 1
                            key('S', True); key('A' if strafe > 0 else 'D', True); time.sleep(0.6)
                            key('S', False); key('A', False); key('D', False); strafe = -strafe
                            print(k, f'stationary {lock} at {d:.1f} m: backing off to {ct.STAT_WANT_RANGE:.0f} m ({withdraws})', flush=True)
                            continue
                    if (ct.should_grenade(d, time.time(), last_gren) if tactics else 6 < d < 14 and time.time() - last_gren > 20):
                        tap('GREN', 120); last_gren = time.time(); uses.add('grenade')
                    ads = d > 12
                    v0 = W.vital(lock) if isinstance(lock, tuple) else None
                    if ads: key('ADS', True); time.sleep(0.25)
                    fired += 1
                    key('FIRE', True); key('A' if strafe > 0 else 'D', True); time.sleep(0.7)
                    key('FIRE', False); key('A', False); key('D', False); key('ADS', False); time.sleep(settle())
                    v1 = W.vital(lock) if v0 is not None else None
                    if v0 is not None and v1 is not None:
                        misses = 0 if v1 < v0 - 1e-4 else misses + 1
                        if v1 < v0 - 1e-4: hit_at = time.time()
                        if misses >= 3:                    # aimed and in view, but no damage: cover between us
                            blocked[lock], misses = time.time() + 8, 0
                        vit = f' vit {v0:.3f}->{v1:.3f}'
                    if tactics:
                        drop = v1 < v0 - 1e-4 if v0 is not None and v1 is not None else None
                        plate_view = any(abs(px - CX) < 220 and py < CY + 40 for px, py, _, _ in plates)
                        if ct.hit_evidence(drop, plate_view, time.time() - hit_at < 3):
                            los.note(lock, True, time.time())
                        elif los.note(lock, False, time.time()) and ct.decide(d, tac_stat, under_fire, True, False, withdraws) == 'sidestep':
                            # aimed several times with no sign of a hit: behind cover. Sidestep and
                            # re-check; the next pass picks another target.
                            los.clear(lock); blocked[lock] = time.time() + 6
                            sk, sms = ct.strafe_ms(side_n); side_n += 1; hold(sk, sms)
                            print(k, f'lock {lock} aimed with no hit evidence at {d:.1f} m: occluded; sidestep {sk} {sms} ms and skip 6 s', flush=True)
                        if tac_stat and ct.decide(d, True, under_fire, False, True, withdraws) == 'hide':
                            # peek: one burst, then out of its sight (the route's cover, else back and aside)
                            if cover and math.dist(me[:2], cover) > 2.5:
                                aim(W, (cover[0], cover[1], me[2] + 0.35), tries=3)
                                hold('W', int(min(1000, 450 * math.dist(me[:2], cover))))
                            else:
                                hold('S', 500); hold('A' if strafe > 0 else 'D', 400)
                            time.sleep(0.5)
                            print(k, f'peeked at stationary {lock} from {d:.1f} m: behind cover', flush=True)
                strafe = -strafe; bursts += 1
                if bursts % 8 == 0: tap('RELOAD')
                msg = f'{k}: lock {lock if isinstance(lock, tuple) else hex(lock)} d {d:.1f} aimed {ok} plates {len(plates)} health {h}' + vit
                quiet = 0 if fired > fired0 else quiet + 1
                if a.idle_passes and quiet >= a.idle_passes * 3 // 2:
                    # Targets located but none in view (behind walls, round corners): sense108 aimed
                    # at the garage exit's Fallen 30 m off for whole 30 s rounds. The walk moves on.
                    print(msg, flush=True); print(k, 'nothing in view to shoot: ending early', flush=True)
                    break
            else:
                # No lock: turn toward the radar threat or sweep, nudging forward.
                if abs(pitch) > 0.06: hold('I' if pitch < 0 else 'K', max(25, abs(pitch) / PITCH_RATE))   # level the view
                dd = damage_dir(img)
                if dd is not None:
                    # Hit by something unseen: turn to it and fire, as a player would.
                    hold('L' if dd > 0 else 'J', max(25, abs(dd) / YAW_RATE))
                    key('FIRE', True); time.sleep(0.5); key('FIRE', False); time.sleep(settle()); fired += 1
                    msg = f'{k}: hit from {math.degrees(dd):.0f} deg; turned and fired'
                else:
                    hold('L', 250); hold('W', 200); msg = f'{k}: no live enemy within 35 m; level and sweep'
                if k % 15 == 0: tap('RELOAD')
                idle += 1
                if a.idle_passes and idle >= a.idle_passes:
                    # Sweeping an empty room for the rest of a 30 s round (sense108) only costs time.
                    print(msg, flush=True); print(k, 'nothing to fight: ending early', flush=True)
                    break
            if tactics and time.time() - t_pass > 3: msg += f' [slow pass {time.time() - t_pass:.1f} s, tactics {tac_t:.1f} s]'
            print(msg, flush=True)
            if log: log.write(json.dumps({'t': time.time(), 'k': k, 'msg': msg}) + '\n')
    except RuntimeError as e:
        print('stopped:', e, flush=True); release_all(); sys.exit(3)
    finally:
        release_all()
    # The replay's skirmish counts a round ending `bursts 0` as idle and stops after two: count only
    # shots at a target in view, so a round spent aiming at Fallen behind walls 50 m off (sense108's
    # corridor: six 30 s rounds a stretch) is idle too.
    if tactics: print('abilities', uses.text(), flush=True)
    print('bursts', fired, flush=True)


if __name__ == '__main__':
    main()

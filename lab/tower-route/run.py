"""Continuous sprint through waypoints, steering on the move by native position and facing.
    run.py "x,y;x,y;..." [--tol 2.5]   (W stays held, sprint re-tapped; keys released on exit)"""
import argparse, importlib.util, math, os, sys, time
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); import routepaths  # noqa: E402
import d1_keys  # noqa: E402
import navgraph  # noqa: E402
def L(n, p=None):
    s = importlib.util.spec_from_file_location(n, p or os.path.join(HERE, n + '.py')); m = importlib.util.module_from_spec(s); s.loader.exec_module(m); return m
w = L('w', routepaths.WALK); fo = L('follow')
RATE = 2.76e-3
VK_W, VK_X, VK_J, VK_L = 0x57, 0x58, 0x4A, 0x4C
VKN = {'W': 0x57, 'A': 0x41, 'S': 0x53, 'D': 0x44, 'JUMP': 0x62}   # navgraph's key names
ap = argparse.ArgumentParser(); ap.add_argument('points'); ap.add_argument('--tol', type=float, default=2.5); ap.add_argument('--max-s', type=float, default=60); ap.add_argument('--walk', action='store_true', help='no sprint (L3) taps')
ap.add_argument('--give-up', type=float, default=30, help='stop after this many seconds without a point reached or 0.5 m gained (0: never)')
ap.add_argument('--post', action='store_true', help='post keys to the emulator window, so it works with the desktop locked (D1_KEYS_POST=1)')
ap.add_argument('--recover', action=argparse.BooleanOptionalAction, default=None,
                help='escalate before giving up when stuck (back off, strafe, step off, jump); default: on in posted mode only')
a = ap.parse_args()
if a.post:
    os.environ['D1_KEYS_POST'] = '1'
recover = a.recover if a.recover is not None else d1_keys.post_mode()
pts = [tuple(map(float, p.split(','))) for p in a.points.split(';')]
c = w.Client(); c.native_unit = True
if not d1_keys.post_mode():
    fo.fight.pad('NumPad4')                      # focus the emulator
t0 = time.time(); last_sprint = 0; i = 0; stuck = 0; prev = None
# sense107's chain spent 200 s per attempt against the hangar bay's walls: give up early instead.
progress_at, progress_i, progress_d = t0, 0, None
attempt, flip, floor, spent = 0, 0, navgraph.FloorTracker(), False   # stuck recovery (navgraph.py)


def recover_step(z):
    """Run the next recovery stage; False once every stage is spent (report stuck, nav.py may re-plan)."""
    global attempt, flip, spent
    stage, attempt = navgraph.next_stage(attempt, navgraph.above_floor(z, floor.floor()))
    if stage is None or stage == 'replan':
        spent = True
        print(f'recover: {stage or "nothing left"} at z {z:.1f} (floor {floor.floor()})', flush=True)
        return False
    print(f'recover: {stage} at z {z:.1f} (floor {floor.floor():.1f})', flush=True)
    fo.key(VK_W, False)
    navgraph.execute(navgraph.stage_actions(stage, flip), lambda k, d: fo.key(VKN[k], d), time.sleep)
    if stage == 'strafe':
        flip += 1
    fo.key(VK_W, True)
    return True


try:
    fo.key(VK_W, True)
    while i < len(pts) and time.time() - t0 < a.max_s:
        try:
            x, y, z = w.position(c, None); h = w.facing(c, None); gap = 0
        except RuntimeError as e:
            if 'changed' in str(e): raise          # a different unit: death/respawn
            gap = locals().get('gap', 0) + 1       # transient unavailable read: ride it out
            if gap > 25: raise
            time.sleep(0.12); continue
        floor.add(time.time(), z)
        tx, ty = pts[i]
        dnow = math.dist((x, y), (tx, ty))
        if i > progress_i or progress_d is None or dnow < progress_d - 0.5:
            progress_at, progress_i, progress_d = time.time(), i, dnow
            attempt = 0
        elif a.give_up and time.time() - progress_at > a.give_up:
            if not (recover and not spent and recover_step(z)):
                break
            progress_at = time.time() - a.give_up + 8      # a retry window after each stage
            prev = None
        if dnow < a.tol:
            i += 1; continue
        if not a.walk and time.time() - last_sprint > 1.5:  # L3 tap (re)starts the sprint
            fo.key(VK_X, True); time.sleep(0.06); fo.key(VK_X, False); last_sprint = time.time()
        d = w.wrap(math.atan2(ty - y, tx - x) - h)
        if abs(d) > 0.12:
            k = VK_L if d < 0 else VK_J
            fo.key(k, True); time.sleep(min(0.4, abs(d) / RATE / 1000)); fo.key(k, False)
        if prev and math.dist(prev, (x, y)) < 0.15:
            stuck += 1
            if stuck >= 6 and recover:
                stuck = 0
                if not recover_step(z):
                    break
                prev = None
                if a.give_up: progress_at = min(progress_at, time.time() - a.give_up + 8)
            elif stuck >= 6:                 # sprinting double jump over whatever blocks us
                fo.key(VK_W, False); fo.sprint(900, jump=True); fo.key(VK_W, True); stuck = 0
        else:
            stuck = 0
        prev = (x, y)
        time.sleep(0.12)
    x, y, z = w.position(c, None)
    end = 'done' if i >= len(pts) else ('stuck' if spent or a.give_up and time.time() - progress_at > a.give_up else 'timeout')
    print(f'{end} ({x:.1f}, {y:.1f}, {z:.1f}) after {time.time() - t0:.1f} s', flush=True)
except RuntimeError as e:
    print(f'stopped after {time.time() - t0:.1f} s:', e); sys.exit(3)
finally:
    for k in (VK_W, VK_X, VK_J, VK_L):
        fo.key(k, False)

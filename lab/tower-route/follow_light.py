# SPDX-License-Identifier: GPL-2.0-or-later
"""Follow the Ghost's light through a dark area, the way a player does in the Wall: grab the emulator's own
frame, find the blue-white glow, turn toward it and walk. Lab tool; posted keys (D1_KEYS_POST=1).

    follow_light.py [--max-s 90] [--until-log HOST_LOG --until 'player trigger 0x992bb471/0x1d/35']

The glow test (bright, blue well above red) and the HUD regions it ignores are lab tuning read from
run gc4's frames (build 56578): the radar (top left), the Ghost speaker icon (top right) and the
notices along the bottom.
"""
import argparse, os, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import routepaths  # noqa: F401,E402  (tools/ps4_setup on sys.path)
import d1_keys, d1paths  # noqa: E402
from bot import keys  # noqa: E402
from PIL import Image  # noqa: E402

SHOT_GAP = 0.75          # lab tuning: s between emulator screenshots (D1_SCREENSHOT_TOAST=0)
CENTRE_TOL = 0.06        # lab tuning: glow this close to the centre (fraction of width) counts as ahead
TURN_GAIN = 0.55         # lab tuning: s of right-stick per unit of horizontal error
MIN_PIXELS = 6           # lab tuning: glow pixels (at 192x108) for a sighting


_BASELINE = None   # screenshots that were there before this tool ran: never ours to delete


def _sweep(shots, keep=None):
    """Delete the screenshots this tool caused (anything not in the baseline), except `keep`."""
    for f in os.listdir(shots):
        if f.endswith('.png') and f not in _BASELINE and f != keep:
            try:
                os.remove(os.path.join(shots, f))
            except OSError:
                pass


def grab(timeout=3.0):
    global _BASELINE
    shots = os.path.join(str(d1paths.shadps4()), 'user', 'screenshots')
    os.makedirs(shots, exist_ok=True)
    if _BASELINE is None:
        _BASELINE = set(os.listdir(shots))
    _sweep(shots)                      # late arrivals from earlier timed-out grabs
    before = set(os.listdir(shots))
    d1_keys.press('F12', gap=0)
    end = time.time() + timeout
    while time.time() < end:
        new = sorted(f for f in os.listdir(shots) if f not in before and f.endswith('.png'))
        if new:
            p = os.path.join(shots, new[-1])
            try:
                im = Image.open(p)
                im.load()
            except Exception:
                time.sleep(0.05)
                continue
            im = im.convert('RGB')
            _sweep(shots)
            return im
        time.sleep(0.05)
    return None


def glow(im):
    """(horizontal centre of the glow as a fraction of width, pixel count) or None."""
    w, h = 192, 108
    px = im.resize((w, h)).load()
    xs = []
    for y in range(h):
        for x in range(w):
            if (x > 0.78 * w and y < 0.25 * h) or (x < 0.16 * w and y < 0.27 * h) or y > 0.78 * h:
                continue
            r, g, b = px[x, y]
            if b > 150 and b - r > 60 and g > 90:
                xs.append(x)
    if len(xs) < MIN_PIXELS:
        return None
    return sum(xs) / len(xs) / w, len(xs)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--max-s', type=float, default=90)
    ap.add_argument('--until-log', help='a host log to watch')
    ap.add_argument('--until', help='stop once this text appears in --until-log (after the start)')
    a = ap.parse_args(argv)
    os.environ.setdefault('D1_KEYS_POST', '1')
    start_len = os.path.getsize(a.until_log) if a.until_log else 0
    send, focus = keys.live_backend()
    end = time.time() + a.max_s
    with keys.KeyLayer(send) as kl:
        while time.time() < end:
            if a.until_log and a.until:
                with open(a.until_log, 'rb') as f:
                    f.seek(start_len)
                    if a.until.encode() in f.read():
                        print('reached:', a.until, flush=True)
                        return 0
            t0 = time.time()
            im = grab()
            seen = glow(im) if im is not None else None
            if seen is None:                      # look around for it, standing still
                kl.apply({'L'})
                time.sleep(0.2)
                kl.apply(set())
                print('no glow: scanning right', flush=True)
            else:
                cx, n = seen
                err = cx - 0.5
                if abs(err) <= CENTRE_TOL:
                    kl.apply({'W'})
                    time.sleep(0.7)
                    print(f'glow ahead ({n} px): walk', flush=True)
                else:
                    turn = {'J'} if err < 0 else {'L'}
                    kl.apply(turn | ({'W'} if abs(err) < 0.25 else set()))
                    time.sleep(min(0.35, abs(err) * TURN_GAIN))
                    kl.apply({'W'} if abs(err) < 0.25 else set())
                    time.sleep(0.3 if abs(err) < 0.25 else 0.0)
                    print(f'glow at {cx:.2f} ({n} px): turn {"left" if err < 0 else "right"}', flush=True)
            time.sleep(max(0.0, SHOT_GAP - (time.time() - t0)))
    print('time up', flush=True)
    return 1


if __name__ == '__main__':
    sys.exit(main())

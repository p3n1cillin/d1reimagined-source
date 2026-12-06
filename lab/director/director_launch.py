#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-2.0-or-later
"""Launch an activity through the 56578 Director by pad, the way the client does (no remap).

    director_launch.py --manifest FILE --index N [--dry-run]          plan only (the default)
    director_launch.py --manifest FILE --index N --execute [--stop-after K] [--launch]
    director_launch.py --calibrate --book HASH --hover NODE:SX,SY --hover NODE:SX,SY --manifest FILE

OFFLINE RESULT, UNCALIBRATED. The plan comes from the 2020 world manifest (a SQLite file, read-only; the
path is --manifest or D1_MANIFEST, there is no default), not from our client. Node positions look like a 1920x1080
authoring canvas (a guess); the planet buttons, the map scroll and zoom and the cursor speed are not in
data and are filled into calibration-56578.json in the lab. Read README.md.

Pure core: load_books, resolve, plan, solve_transform, stick_holds. Thin live layer (--execute only):
the pad via tools/ps4_setup/d1-pad.ps1 -Post, frames via lab/tower-route/fight.py grab, the node-state
bytes by a read-only memory attach (the method of lab/tower-route/probe-director-readonly.py).
LAUNCH is never pressed without --launch.
"""
import argparse
import csv
import json
import os
import sqlite3
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
DEFAULT_CALIBRATION = HERE / 'calibration-56578.json'
DEFAULT_ACTIVITIES = REPO / 'ps4' / 'fixtures' / '56578' / 'worlds' / 'activities.tsv'
PAD = REPO / 'tools' / 'ps4_setup' / 'd1-pad.ps1'
UNCAL = 'UNCALIBRATED'

# Node-state bytes at *(eboot + 0x26BC830) + 0x5E8 + row * 0x4C + node (probe-director-readonly.py). Build 56578
# addresses only: not valid for any other build.
STATE_NAMES = {0: 'hidden', 1: 'locked', 2: 'locked', 3: 'available', 4: 'new'}


# ---------------------------------------------------------------- manifest (read-only)

def open_manifest(path):
    """The SQLite file, opened read-only. No default location."""
    path = path or os.environ.get('D1_MANIFEST')
    if not path:
        raise SystemExit('no manifest: pass --manifest FILE or set D1_MANIFEST (the world_en SQLite file)')
    p = Path(path)
    if not p.is_file():
        raise SystemExit(f'manifest not found: {p.name}')
    return sqlite3.connect(p.resolve().as_uri() + '?mode=ro', uri=True)


def _rows(db, table):
    # The json column is declared BLOB and stores text (director-map.py).
    for (j,) in db.execute(f'select json from "{table}"'):
        yield json.loads(j)


def load_books(db):
    """{bookHash: {'name', 'overview', 'nodes': [{index, hash, x, y, bundles, states, ui}]}}"""
    books = {}
    for b in _rows(db, 'DestinyDirectorBookDefinition'):
        nodes = [{'index': i, 'hash': n.get('nodeDefinitionHash'), 'x': n.get('positionX'),
                  'y': n.get('positionY'), 'bundles': list(n.get('activityBundleHashes') or []),
                  'states': [s.get('state') for s in n.get('states') or []], 'ui': n.get('uiModifier')}
                 for i, n in enumerate(b.get('nodes') or [])]
        # The overview book is the one with no bookName; its isOverview flag reads false in the 2020 manifest.
        overview = bool(b.get('isOverview')) or not b.get('bookName')
        books[b['bookHash']] = {'name': b.get('bookName') or 'Solar System overview', 'overview': overview,
                                'nodes': nodes}
    return books


def load_bundles(db):
    return {b['bundleHash']: list(b.get('activityHashes') or []) for b in _rows(db, 'DestinyActivityBundleDefinition')}


def load_activities(db):
    return {a['activityHash']: {'name': a.get('activityName', ''), 'dest': a.get('destinationHash'),
                                'playlist': bool(a.get('isPlaylist'))}
            for a in _rows(db, 'DestinyActivityDefinition')}


def load_index_table(path):
    """{index: (hash int, name)} from activities.tsv."""
    out = {}
    with open(path, newline='', encoding='utf-8') as f:
        rows = (line for line in f if not line.startswith('#'))
        for r in csv.DictReader(rows, delimiter='\t'):
            out[int(r['index'])] = (int(r['hash'], 16), r['name'])
    return out


# ---------------------------------------------------------------- resolve

def placements(books, bundles, activity_hash):
    """Every (book hash, node) whose bundles hold the activity, with the card position on a stacked node."""
    found = []
    for bh, book in books.items():
        for node in book['nodes']:
            cards = []
            for bundle in node['bundles']:
                for h in bundles.get(bundle, []):
                    if h not in cards:
                        cards.append(h)
            if activity_hash in cards:
                found.append({'book': bh, 'book_name': book['name'], 'overview': book['overview'],
                              'node': node, 'cards': cards, 'card': cards.index(activity_hash)})
    return found


def resolve(books, bundles, activities, index_table, index):
    """A dict: kind 'node' (with 'chosen' and 'all'), 'playlist' (via 'via') or 'off-map'."""
    if index not in index_table:
        raise SystemExit(f'index {index} is not in the activity table')
    h, name = index_table[index]
    res = {'index': index, 'hash': h, 'name': name}
    found = placements(books, bundles, h)
    if found:
        # A planet book beats the overview only when the overview does not own the node (Tower, Lighthouse).
        found.sort(key=lambda p: (p['overview'], p['book'], p['node']['index']))
        res.update(kind='node', chosen=found[0], all=found)
        return res
    me = activities.get(h)
    if me:
        for oh, other in activities.items():
            if oh != h and other['playlist'] and other['name'] == me['name'] and other['dest'] == me['dest']:
                via = placements(books, bundles, oh)
                if via:
                    res.update(kind='playlist', via={'hash': oh, 'index': next(
                        (i for i, (x, _) in index_table.items() if x == oh), None), 'placement': via[0]})
                    return res
    res['kind'] = 'off-map'
    return res


# ---------------------------------------------------------------- calibration and cursor maths

def load_calibration(path):
    return json.loads(Path(path).read_text(encoding='utf-8'))


def book_transform(cal, book_hash):
    """(sx, sy, ox, oy) or None when this book is not calibrated."""
    b = cal.get('books', {}).get(str(book_hash)) or {}
    vals = [b.get(k) for k in ('scale_x', 'scale_y', 'offset_x', 'offset_y')]
    return tuple(vals) if all(v is not None for v in vals) else None


def to_screen(tf, x, y):
    """screen = (canvas - offset) * scale"""
    sx, sy, ox, oy = tf
    return ((x - ox) * sx, (y - oy) * sy)


def solve_axis(c1, s1, c2, s2):
    """scale, offset with s = (c - offset) * scale from two hovered nodes on one axis."""
    if c1 == c2:
        raise ValueError('the two nodes share this canvas coordinate: pick nodes that differ on both axes')
    if s1 == s2:
        raise ValueError('the two observed screen positions are equal on this axis')
    scale = (s1 - s2) / (c1 - c2)
    return scale, c1 - s1 / scale


def solve_transform(c1, s1, c2, s2):
    """c and s are (x, y) pairs for two nodes. Returns (sx, sy, ox, oy)."""
    sx, ox = solve_axis(c1[0], s1[0], c2[0], s2[0])
    sy, oy = solve_axis(c1[1], s1[1], c2[1], s2[1])
    return sx, sy, ox, oy


def px_per_ms(cal):
    """(value, uncalibrated flag): the measured speed, else the hint from the 7 November note."""
    c = cal.get('cursor', {})
    if c.get('px_per_ms'):
        return c['px_per_ms'], False
    return c.get('hint_px_per_ms') or 1.0, True


def pan_ratio(cal):
    """How far a destination map pans against the cursor, as a fraction of each cursor move (0 if not measured)."""
    return ((cal.get('cursor') or {}).get('map_pan') or {}).get('ratio') or 0.0


def move_delta(step, cur, cal):
    """The cursor move for a move_to step from cur. On a destination map the map pans against the cursor by
    pan_ratio of the move, so a node D px away is reached by a move of D / (1 + ratio)."""
    dx, dy = step['move_to'][0] - cur[0], step['move_to'][1] - cur[1]
    k = 1.0 + (pan_ratio(cal) if step.get('pans') else 0.0)
    return dx / k, dy / k


def cursor_after(step):
    """Where the cursor is after a move_to step: the target, unless the step records where a map opens it."""
    return step.get('cursor_after') or step['move_to']


def stick_holds(dx, dy, speed, max_hold_ms=300):
    """Pad holds for a cursor move of (dx, dy) px: a list of (keys, ms), each at most max_hold_ms, diagonals joined."""
    ax, ay = abs(dx) / speed, abs(dy) / speed
    kx = 'D' if dx > 0 else 'A'
    ky = 'S' if dy > 0 else 'W'
    out = []
    while ax >= 1 or ay >= 1:
        mx, my = min(ax, max_hold_ms), min(ay, max_hold_ms)
        keys = [k for k, m in ((kx, mx), (ky, my)) if m >= 1]
        # The two axes finish at different times: hold both for the shorter, then the rest alone.
        if len(keys) == 2:
            both = int(min(mx, my))
            out.append(('+'.join(keys), both))
            ax, ay = ax - both, ay - both
        else:
            out.append((keys[0], int(mx if keys[0] == kx else my)))
            if keys[0] == kx:
                ax -= int(mx)
            else:
                ay -= int(my)
    return out


def state_verdict(value):
    """(ok, text) for a live node-state byte."""
    name = STATE_NAMES.get(value, 'available' if value is not None and value >= 3 else 'unknown')
    return (value is not None and value >= 3), f'{value} ({name})'


# ---------------------------------------------------------------- plan

def plan(res, cal, cursor_from=None):
    """A list of step dicts {text, keys?, move_to?, unverified?, uncalibrated?, launch?}."""
    steps = []

    def add(text, **kw):
        steps.append(dict(text=text, **kw))

    if res['kind'] == 'off-map':
        return [dict(text='not on the map: no Director node, no playlist row links it')]
    if res['kind'] == 'playlist':
        via = res['via']
        p = via['placement']
        add(f"no Director node; launched via playlist {via['hash']:#x} (index {via['index']}) on "
            f"{p['book_name']} node {p['node']['index']}")
        res = {'kind': 'node', 'chosen': p}
    p = res['chosen']
    node = p['node']
    speed, speed_hint = px_per_ms(cal)
    cm = cal.get('cursor', {})
    cur = None
    if cursor_from:
        cur = tuple(cursor_from)
    elif cm.get('start', {}).get('x') is not None and cm['start'].get('y') is not None:
        cur = (cm['start']['x'], cm['start']['y'])

    # Select on a node returns to orbit with the cursor back at its start position (run dc166c, twice).
    st = cm.get('start', {})
    cur0 = (st['x'], st['y']) if st.get('x') is not None and st.get('y') is not None else None
    add('Dismiss orbit notices: Cross on each; Circle for the Destiny 2 pre-order panel. Check a frame before every press.',
        keys=['Cross/Circle'], frame=True)
    sd = cal['buttons']['set_destination']
    holds = cal['buttons'].get('set_destination_holds') or []
    add('Open the Director: move to SET DESTINATION (bottom left) and press Cross. From the centre the note records '
        + ', then '.join(' + '.join(f'{k} {v} ms' for k, v in h.items()) for h in holds)
        + (' (hint from one observation)' if holds else '')
        + ('' if sd['x'] is not None else f' [button position {UNCAL}]'),
        move_to=(sd['x'], sd['y']) if sd['x'] is not None else None, keys=['Cross'], frame=True,
        uncalibrated=sd['x'] is None)
    add('Nudge the stick briefly so the cursor shows (the Director opens with it hidden).', keys=['Hold:D:40'])
    if sd['x'] is not None:
        cur = (sd['x'], sd['y'])
    if not p['overview']:
        pl = cal.get('planets', {}).get(str(p['book']), {})
        ok = pl.get('x') is not None
        opened = (cal.get('books', {}).get(str(p['book'])) or {}).get('cursor_on_open') or {}
        after = (opened['x'], opened['y']) if opened.get('x') is not None else None
        add(f"Choose planet '{p['book_name']}' (book {p['book']}): move to its star-map button and press Cross"
            + ('' if ok else f' [planet button position {UNCAL}]')
            + (f'; the map opens with the cursor at {after[0]},{after[1]}' if after else ''),
            move_to=(pl['x'], pl['y']) if ok else None, keys=['Cross'], frame=True, uncalibrated=not ok,
            **({'cursor_after': after} if after else {}))
        if ok:
            cur = (pl['x'], pl['y'])
    else:
        add(f"'{p['book_name']}' is the overview page: the node sits on the Solar System page, no planet to open")

    tf = book_transform(cal, p['book'])
    target = to_screen(tf, node['x'], node['y']) if tf else None
    add(f"Select node {node['index']} (canvas {node['x']},{node['y']}): move the cursor there and press Cross"
        + (f' -> screen {target[0]:.0f},{target[1]:.0f}' if tf else f' [book transform {UNCAL}]'),
        move_to=target, keys=['Cross'], frame=True, uncalibrated=tf is None, node=node['index'],
        pans=not p['overview'], **({'cursor_after': cur0} if cur0 else {}))
    if tf:
        cur = target
    if len(p['cards']) > 1:
        key = cal.get('keys', {}).get('card_cycle')
        add(f"Stacked node: {len(p['cards'])} activities share it; the target is card {p['card']} "
            f"(manifest order). Cycle cards {p['card']} time(s)"
            + ('' if key else f' with a key that is {UNCAL}') + ' [UNVERIFIED]',
            keys=[key or '?'] * p['card'], unverified=True, uncalibrated=not key, frame=True)
    lb = cal['buttons']['launch']
    add('Move to LAUNCH (bottom right) and press Cross; only with --launch'
        + ('' if lb['x'] is not None else f' [button position {UNCAL}]'),
        move_to=(lb['x'], lb['y']) if lb['x'] is not None else None, keys=['Cross'], frame=True,
        launch=True, uncalibrated=lb['x'] is None)
    for s in steps:
        s['speed_hint'] = speed_hint
    return steps


def describe_move(step, cur, cal):
    """The stick holds for a move_to step from cur, as text."""
    mt = step.get('move_to')
    if mt is None or mt[0] is None:
        return f'  holds: {UNCAL} (target screen position unknown)'
    if cur is None:
        return f'  holds: {UNCAL} (cursor start position unknown)'
    speed, hint = px_per_ms(cal)
    holds = stick_holds(*move_delta(step, cur, cal), speed, cal['cursor'].get('max_hold_ms') or 300)
    tag = ' (speed is a hint)' if hint else ''
    return f'  holds{tag}: ' + (', '.join(f'{k} {ms} ms' for k, ms in holds) or 'none')


def print_plan(res, steps, cal, cursor_from=None):
    print(f"index {res['index']}  hash {res['hash']:#x}  {res['name']}")
    if res['kind'] == 'node':
        for i, p in enumerate(res['all']):
            n = p['node']
            tag = 'CHOSEN ' if p is res['chosen'] else '       '
            print(f"  {tag}book {p['book']} '{p['book_name']}'{' (overview)' if p['overview'] else ''}  "
                  f"node {n['index']}  canvas ({n['x']},{n['y']})  manifest states {n['states']}  "
                  f"cards {len(p['cards'])} (this is card {p['card']})")
    elif res['kind'] == 'playlist':
        p = res['via']['placement']
        n = p['node']
        print(f"  no node of its own; playlist {res['via']['hash']:#x} is on book {p['book']} '{p['book_name']}' "
              f"node {n['index']} canvas ({n['x']},{n['y']})")
    else:
        print('  not on the map')
    print(f"calibration: {cal.get('status', UNCAL)}")
    print('plan:')
    cur = tuple(cursor_from) if cursor_from else None
    cs = cal['cursor'].get('start', {})
    if cur is None and cs.get('x') is not None:
        cur = (cs['x'], cs['y'])
    for i, s in enumerate(steps, 1):
        print(f" {i}. {s['text']}")
        if 'move_to' in s:
            print(describe_move(s, cur, cal))
            if s.get('move_to') and s['move_to'][0] is not None:
                cur = cursor_after(s)
            else:
                cur = None
    print('Live gate: before moving to the node the node-state byte is read (0 hidden, 1-2 locked, >=3 available); '
          'locked or hidden nodes are refused.')


# ---------------------------------------------------------------- live layer (--execute only; untested offline)

def pad(keys, post=True):
    cmd = ['powershell', '-NoProfile', '-File', str(PAD), '-Keys', ','.join(keys)]
    if post:
        cmd.append('-Post')
    subprocess.run(cmd, check=True, stdin=subprocess.DEVNULL)


def grab_frame(path):
    sys.path.insert(0, str(REPO / 'lab' / 'tower-route'))
    import fight  # noqa: PLC0415  (lab/tower-route/fight.py: its grab saves the emulator window)
    fight.grab(str(path))


def read_node_state(row, node):
    """The node-state byte, read-only (the probe's method). Needs the emulator's eboot base from its log."""
    import ctypes
    import ctypes.wintypes as wt
    import re
    import struct
    sys.path.insert(0, str(REPO / 'tools' / 'ps4_setup'))
    import d1paths
    listing = subprocess.run(['tasklist', '/FI', 'IMAGENAME eq shadPS4.exe', '/FO', 'CSV', '/NH'],
                             capture_output=True, text=True, stdin=subprocess.DEVNULL).stdout
    ids = [int(line.split('","')[1]) for line in listing.splitlines() if line.startswith('"shadPS4')]
    if len(ids) != 1:
        raise RuntimeError('want exactly one shadPS4.exe')
    log = (d1paths.shadps4() / 'user' / 'log' / 'shad_log.txt').read_bytes()[:2_000_000].decode('utf8', 'replace')
    bases = re.findall(r'Loading module eboot\.bin to (0x[0-9a-f]+)', log)
    if len(bases) != 1:
        raise RuntimeError('eboot base not found once in the log')
    base = int(bases[0], 16)
    k = ctypes.WinDLL('kernel32', use_last_error=True)
    k.OpenProcess.restype = wt.HANDLE
    k.ReadProcessMemory.argtypes = [wt.HANDLE, ctypes.c_void_p, ctypes.c_void_p, ctypes.c_size_t,
                                    ctypes.POINTER(ctypes.c_size_t)]
    handle = k.OpenProcess(0x410, False, ids[0])  # VM_READ | QUERY_INFORMATION only
    if not handle:
        raise RuntimeError('OpenProcess failed')

    def rd(addr, size):
        buf = ctypes.create_string_buffer(size)
        got = ctypes.c_size_t()
        if not k.ReadProcessMemory(handle, ctypes.c_void_p(addr), buf, size, ctypes.byref(got)) or got.value != size:
            raise RuntimeError(f'read failed at {addr:#x}')
        return buf.raw
    obj = struct.unpack('<Q', rd(base + 0x26BC830, 8))[0]
    if not obj:
        raise RuntimeError('translation manager object is null (Director not loaded)')
    return rd(obj + 0x5E8 + row * 0x4C + node, 1)[0]


def execute(res, steps, cal, args):
    frames = Path(args.frames_dir or os.environ.get('D1_DIRECTOR_FRAMES') or '.')
    frames.mkdir(parents=True, exist_ok=True)
    p = res.get('chosen') or res.get('via', {}).get('placement')
    if p is None:
        raise SystemExit('nothing to launch: ' + steps[0]['text'])
    row = (cal.get('books', {}).get(str(p['book'])) or {}).get('state_row')
    if row is None:
        print(f'node-state gate: book state row is {UNCAL}; the gate is SKIPPED (the manifest states are not live)')
    cur = tuple(args.cursor_at) if args.cursor_at else None
    speed, _ = px_per_ms(cal)
    for i, s in enumerate(steps, 1):
        if args.stop_after and i > args.stop_after:
            print(f'stopped after step {args.stop_after}')
            return
        print(f'step {i}: {s["text"]}')
        if s.get('uncalibrated') and not args.force_uncalibrated:
            raise SystemExit(f'step {i} is {UNCAL}: calibrate first (README.md), or pass --force-uncalibrated')
        if s.get('node') is not None and row is not None:
            ok, txt = state_verdict(read_node_state(row, s['node']))
            print(f'  live node state: {txt}')
            if not ok:
                raise SystemExit('refused: the node is hidden or locked in this profile')
        if s.get('move_to') and s['move_to'][0] is not None:
            if cur is None:
                raise SystemExit('cursor start unknown: pass --cursor-at X,Y or fill cursor.start')
            for keys, ms in stick_holds(*move_delta(s, cur, cal), speed, cal['cursor'].get('max_hold_ms') or 300):
                pad([f'Hold:{keys}:{ms}'])
            cur = cursor_after(s)
        if s.get('launch') and not args.launch:
            print('  LAUNCH not pressed (no --launch)')
        elif s.get('keys') and '?' not in s['keys'] and s['keys'] != ['Cross/Circle']:
            pad([cal['keys']['select'] if k == 'Cross' else k for k in s['keys']])
        elif s['keys'] == ['Cross/Circle']:
            print('  notices: press by hand or with d1-pad after checking a frame')
        if s.get('frame'):
            out = frames / f'director-step{i:02d}.png'
            grab_frame(out)
            print(f'  frame saved: {out.name} (check the cursor before the next step)')


# ---------------------------------------------------------------- calibrate

def calibrate(args, books):
    if args.book not in books:
        raise SystemExit(f'book {args.book} not in the manifest')
    if len(args.hover) != 2:
        raise SystemExit('give exactly two --hover NODE:SX,SY')
    pts = []
    for h in args.hover:
        n, xy = h.split(':')
        node = books[args.book]['nodes'][int(n)]
        sx, sy = (float(v) for v in xy.split(','))
        pts.append(((node['x'], node['y']), (sx, sy)))
    tf = solve_transform(pts[0][0], pts[0][1], pts[1][0], pts[1][1])
    print(f'book {args.book}: scale ({tf[0]:.4f}, {tf[1]:.4f})  offset ({tf[2]:.2f}, {tf[3]:.2f})')
    path = Path(args.calibration)
    cal = load_calibration(path)
    entry = cal.setdefault('books', {}).setdefault(str(args.book), {})
    entry.update(scale_x=tf[0], scale_y=tf[1], offset_x=tf[2], offset_y=tf[3])
    if args.write:
        cal['status'] = 'PARTIAL: see per-book values'
        path.write_text(json.dumps(cal, indent=2) + '\n', encoding='utf-8')
        print(f'written to {path.name}')
    else:
        print('not written (add --write)')


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--manifest', help='world_en SQLite file (or D1_MANIFEST)')
    ap.add_argument('--activities', default=str(DEFAULT_ACTIVITIES))
    ap.add_argument('--calibration', default=str(DEFAULT_CALIBRATION))
    ap.add_argument('--index', type=int)
    ap.add_argument('--dry-run', action='store_true', help='plan only (the default)')
    ap.add_argument('--execute', action='store_true', help='drive the pad (a live emulator)')
    ap.add_argument('--launch', action='store_true', help='allow the final LAUNCH press')
    ap.add_argument('--stop-after', type=int, default=0, help='with --execute: stop after this many steps')
    ap.add_argument('--cursor-at', type=lambda s: tuple(float(v) for v in s.split(',')), help='X,Y of the cursor now')
    ap.add_argument('--frames-dir', help='where --execute saves frames (or D1_DIRECTOR_FRAMES)')
    ap.add_argument('--force-uncalibrated', action='store_true')
    ap.add_argument('--calibrate', action='store_true')
    ap.add_argument('--book', type=int)
    ap.add_argument('--hover', action='append', default=[], help='NODE:SX,SY, twice')
    ap.add_argument('--write', action='store_true', help='with --calibrate: write the calibration file')
    args = ap.parse_args(argv)
    db = open_manifest(args.manifest)
    books = load_books(db)
    try:
        bundles, activities = load_bundles(db), load_activities(db)
    finally:
        db.close()
    if args.calibrate:
        if args.book is None:
            raise SystemExit('--calibrate needs --book')
        return calibrate(args, books)
    if args.index is None:
        raise SystemExit('--index N is required')
    res = resolve(books, bundles, activities, load_index_table(args.activities), args.index)
    cal = load_calibration(args.calibration)
    steps = plan(res, cal, args.cursor_at)
    print_plan(res, steps, cal, args.cursor_at)
    if args.execute and not args.dry_run:
        execute(res, steps, cal, args)


if __name__ == '__main__':
    main()

# SPDX-License-Identifier: GPL-2.0-or-later
"""d1-mission-objects - per-mission object table for build 56578, from the user's own exports and packages.

    d1-mission-objects.py WORLD [WORLD ...] [--no-static] [--bundles DIR] [--packages DIR] [--cache DIR] [--out DIR]
    d1-mission-objects.py --all                (every world in the bundles folder; unpacks many tags, one process at a time)

Names, kinds and row indices come from the bundle export <bundles>/<WORLD>.json (a row's index is its
position in the bundle's row table). The content tags (tag class 0x80800861, the entries that follow an
activity bundle tag in the package entry table) are unpacked with the same recipe as d1-navmesh.py (its
D1_TIGER_UNPACK, D1_OODLE_DIR and D1_NAV_PACKAGES locations) and give (group u32, kind u16, index u16) keys
with a relative name pointer. Layout read from the packages (offline; checked against live probe values by hand):
  0x3a trigger volumes carry an axis-aligned box as a corner pair of float4 (w = 1.0) at key + 0xa4;
  0x2c nav points are 48-byte records (x, y, z, 1.0, ...) after the tag's key directory;
  a 0x1d player-trigger tag that holds exactly one 0x1d key and one 0x3a key binds that volume.
Objectives (kind 0x20) are linked to triggers, volumes and nav points by name stem (<stem>._player_trigger,
._trigger_volume, ._nav_point), by the volume bound in the trigger tag, and by tv_/ap_ siblings of the same
local name.

Locations: D1_BUNDLES_DIR (default <D1_ROOT>/private-exports/bundles-56578), D1_OBJECTS_CACHE (unpacked tags,
default <out>/tags), D1_OBJECTS_OUT (default <D1_ROOT>/private/mission-objects).
Writes OUT/tables/<world>__<group>.tsv and OUT/objectives/<world>.json, which lab/tower-route/goal.py
--objectives reads (keys "0xgroup/row"). The output is derived from game data: keep it outside the repository.
"""
import argparse
import glob
import importlib.util
import json
import os
import re
import struct
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import d1paths  # noqa: E402

BUNDLE_CLASS, ROW_CLASS = 0x8080076E, 0x80800861
KIND = {1: 'squad', 2: 'squad_member', 3: 'objective_ambient', 4: 'object', 5: 'sequence', 6: 'cinematic',
        0x1c: 'trigger_marker', 0x1d: 'player_trigger', 0x1e: 'trigger_group', 0x20: 'player_objective',
        0x2c: 'nav_point', 0x37: 'script_object', 0x3a: 'trigger_volume', 0x3b: 'script_phase_object',
        0x3c: 'phase', 0x3d: 'bubble_link'}
BOX_OFFSET = 0xA4
UNPACK_BATCH = 16


def _navmesh():
    """d1-navmesh.py as a module (its file name is not importable): the unpack locations and tag_arg."""
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'd1-navmesh.py')
    spec = importlib.util.spec_from_file_location('d1_navmesh_for_objects', path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


# --- package entry tables --------------------------------------------------------------------------
_tables = {}


def pkg_table(packages, pid):
    """Entry classes of the newest patch of package id pid, or None when there is no such package."""
    key = (str(packages), pid)
    if key in _tables:
        return _tables[key]
    best = None
    for p in glob.glob(os.path.join(str(packages), 'ps4_*_%04x_?.pkg' % pid)):
        n = int(re.search(r'_(\d)\.pkg$', p)[1])
        if best is None or n > best[0]:
            best = (n, p)
    table = None
    if best:
        with open(best[1], 'rb') as f:
            h = f.read(0x110)
            cnt, off = struct.unpack_from('<II', h, 0xB4)
            f.seek(off)
            t = f.read(cnt * 16)
        table = [struct.unpack_from('<I', t, i * 16)[0] for i in range(cnt)]
    _tables[key] = table
    return table


def row_tags_for(table_of, bundle_tag):
    """Content tags after a bundle tag (skipping a run of adjacent bundle tags) up to the next bundle tag.
    table_of(pid) gives the entry classes of a package."""
    pid, i = (bundle_tag - 0x80800000) // 0x2000, (bundle_tag - 0x80800000) % 0x2000
    t = table_of(pid)
    if not t:
        return []
    j = i
    while j < len(t) and t[j] == BUNDLE_CLASS:
        j += 1
    out = []
    while j < len(t) and t[j] != BUNDLE_CLASS:
        if t[j] == ROW_CLASS:
            out.append(0x80800000 + pid * 0x2000 + j)
        j += 1
    return out


def unpack(tags, cache, packages):
    """Unpack the tags missing from the cache with unpack_tag (d1-navmesh's recipe); one process at a time."""
    nav = _navmesh()
    os.makedirs(cache, exist_ok=True)
    have = {int(f[:8], 16) for f in os.listdir(cache) if re.match(r'[0-9A-Fa-f]{8}_', f)}
    todo = sorted(set(tags) - have)
    exe = nav.unpacker()
    if todo and not exe.is_file():
        raise SystemExit(f'd1-mission-objects: unpacker not found: {exe} (set D1_TIGER_UNPACK)')
    for i in range(0, len(todo), UNPACK_BATCH):
        cmd = [str(exe), '-v', 'd1_roi', '-o', os.path.abspath(cache), str(packages)] + \
              [nav.tag_arg(t) for t in todo[i:i + UNPACK_BATCH]]
        r = subprocess.run(cmd, cwd=str(nav.oodle_dir()), capture_output=True, text=True)
        if r.returncode:
            raise SystemExit(f'd1-mission-objects: unpack_tag failed ({r.returncode}): {r.stderr.strip()[-300:]}')
    return len(todo)


def read_tag(cache, tag):
    p = glob.glob(os.path.join(str(cache), '%08X_*' % tag))
    if not p:
        return None
    with open(p[0], 'rb') as f:
        return f.read()


# --- tag body decoding (pure) ----------------------------------------------------------------------
def scan(data, groups):
    """All (group, kind, idx) keys in a tag body: list of (offset, group, kind, idx, name or None)."""
    out = []
    for o in range(8, len(data) - 8, 4):
        g, k, i = struct.unpack_from('<IHH', data, o)
        if g not in groups or not (0x1c <= k <= 0x3d):
            continue
        name = None
        rel = struct.unpack_from('<q', data, o - 8)[0]
        p = o - 8 + rel
        if 0 <= p < len(data) and rel != 0:
            e = data.find(b'\0', p)
            nm = data[p:e].decode('latin1') if e > p else ''
            if 1 < len(nm) < 140 and nm.isprintable() and re.match(r'^[\w.\[\]]+$', nm):
                name = nm
        out.append((o, g, k, i, name))
    return out


def aabb(data, o):
    """([cx, cy, cz], [hx, hy, hz]) of the box whose key is at offset o, or None if it is not a plausible box."""
    if o + BOX_OFFSET + 32 > len(data):
        return None
    a = struct.unpack_from('<4f', data, o + BOX_OFFSET)
    b = struct.unpack_from('<4f', data, o + BOX_OFFSET + 16)
    if a[3] != 1.0 or b[3] != 1.0 or any(not abs(x) < 1e5 for x in a[:3] + b[:3]):
        return None
    lo = [min(x, y) for x, y in zip(a[:3], b[:3])]
    hi = [max(x, y) for x, y in zip(a[:3], b[:3])]
    if all(h == l for h, l in zip(hi, lo)):
        return None
    return [round((x + y) / 2, 2) for x, y in zip(lo, hi)], [round((y - x) / 2, 2) for x, y in zip(lo, hi)]


def nav_positions(data, n, after):
    """First run of n 48-byte records after `after` that start with (x, y, z, 1.0); their positions or None."""
    for o in range(after, len(data) - 48 * n, 8):
        ok = True
        for r in range(n):
            f = struct.unpack_from('<4f', data, o + 48 * r)
            if f[3] != 1.0 or not all(abs(x) < 1e5 for x in f[:3]) or (f[0] == 0 and f[1] == 0):
                ok = False
                break
        if ok:
            return [[round(x, 2) for x in struct.unpack_from('<3f', data, o + 48 * r)] for r in range(n)]
    return None


def collect_keys(tagdata, groups):
    """Static facts per (group, kind, index) from {tag: body}: tag, tag_name, box, nav_pos, bound_volume."""
    keys, tagkeys = {}, {}
    for t in sorted(tagdata):
        d = tagdata[t]
        ks = scan(d, groups)
        tagkeys[t] = [(g, k, i) for _, g, k, i, _ in ks]
        navs = [x for x in ks if x[2] == 0x2c and x[4]]
        if navs:
            pos = nav_positions(d, len(navs), max(x[0] for x in navs) + 8)
            for x, p in zip(navs, pos or [None] * len(navs)):
                keys.setdefault((x[1], x[2], x[3]), {}).update(tag=t, nav_pos=p, tag_name=x[4])
        for o, g, k, i, nm in ks:
            e = keys.setdefault((g, k, i), {})
            if nm:
                e['tag'] = t
                e['tag_name'] = nm
            if k == 0x3a:
                bx = aabb(d, o)
                if bx and 'box' not in e:
                    e['box'] = bx
                    e['box_tag'] = t
    for t, ks in tagkeys.items():     # player trigger -> bound volume
        pts = {x for x in ks if x[1] == 0x1d}
        tvs = {x for x in ks if x[1] == 0x3a}
        if len(pts) == 1 and len(tvs) == 1:
            keys.setdefault(next(iter(pts)), {})['bound_volume'] = next(iter(tvs))[2]
    return keys


# --- tables and objectives (pure) ------------------------------------------------------------------
def rows_by_group_of(export):
    return {b['bundle']: (b['tag'], b['rows']) for b in export['bundles'] if b['rows']}


def make_tables(rows_by_group, keys, static=True):
    """({group: tsv text}, {group hex: {rows, name_mismatch_vs_content_tags}})."""
    tsv, summary = {}, {}
    for g, (bt, rows) in rows_by_group.items():
        lines = ['group\tkind\trow_index_56578\tname\tkind_name\tcontent_tag\tname_check\tbox_centre\tbox_half\tnav_pos\tbound_volume']
        mism = 0
        for i, r in enumerate(rows):
            e = keys.get((g, r['typeId'], i), {})
            chk = ''
            if static and 'tag_name' in e:
                chk = 'ok' if e['tag_name'] == r['name'] else 'MISMATCH'
                mism += chk == 'MISMATCH'
            bx = e.get('box')
            lines.append('\t'.join(str(x) for x in (
                '0x%08x' % g, '0x%02x' % r['typeId'], i, r['name'], KIND.get(r['typeId'], ''),
                '0x%08x' % e['tag'] if 'tag' in e else '', chk,
                bx[0] if bx else '', bx[1] if bx else '', e.get('nav_pos') or '', e.get('bound_volume', ''))))
        tsv[g] = '\n'.join(lines) + '\n'
        summary['0x%08x' % g] = {'rows': len(rows), 'name_mismatch_vs_content_tags': mism}
    return tsv, summary


def make_objectives(rows_by_group, keys):
    """{"0xgroup/row": entry} for every kind-0x20 row: its trigger, volume and nav rows and their static geometry."""
    objectives = {}
    for g, (bt, rows) in rows_by_group.items():
        byname = {r['name']: i for i, r in enumerate(rows)}
        for i, r in enumerate(rows):
            if r['typeId'] != 0x20:
                continue
            stem = r['name'].rsplit('.', 1)[0]
            pre = stem.rsplit('.', 1)[0] if '.' in stem else ''

            def find(suffix, kinds):
                n = byname.get(stem + suffix)
                return [n] if n is not None and rows[n]['typeId'] in kinds else []
            trig, vol, nav = find('._player_trigger', (0x1d,)), find('._trigger_volume', (0x3a,)), find('._nav_point', (0x2c,))
            for t in trig:   # content-bound volume
                bv = keys.get((g, 0x1d, t), {}).get('bound_volume')
                if bv is not None and bv not in vol:
                    vol.append(bv)
            local = stem.rsplit('.', 1)[-1]     # sibling names: tv_/ap_ + local name
            for nm, j in byname.items():
                k = rows[j]['typeId']
                if nm.rsplit('.', 1)[-1] in ('tv_' + local, 'ap_' + local):
                    if k == 0x3a and j not in vol:
                        vol.append(j)
                    if k == 0x2c and j not in nav:
                        nav.append(j)
            pt = []     # other player triggers of the same phase (by name prefix)
            for j, rj in enumerate(rows):
                if rj['typeId'] == 0x1d and pre and rj['name'].startswith(pre + '.') and j not in trig:
                    bv = keys.get((g, 0x1d, j), {}).get('bound_volume')
                    pt.append({'row': j, 'name': rj['name'], 'volume_row': bv,
                               'volume_box': keys.get((g, 0x3a, bv), {}).get('box') if bv is not None else None})
            objectives['0x%08x/%d' % (g, i)] = {
                'group': '0x%08x' % g, 'name': r['name'], 'phase': pre,
                'trigger_rows': trig, 'volume_rows': vol, 'nav_row': nav[0] if nav else None,
                'volume_boxes': [keys.get((g, 0x3a, v), {}).get('box') for v in vol],
                'nav_pos': keys.get((g, 0x2c, nav[0]), {}).get('nav_pos') if nav else None,
                'phase_triggers': pt,
                'trigger_volumes_bound_in_content': {t: keys.get((g, 0x1d, t), {}).get('bound_volume') for t in trig}}
    return objectives


# --- driver ----------------------------------------------------------------------------------------
def bundles_dir(arg=None):
    return arg or os.environ.get('D1_BUNDLES_DIR') or str(d1paths.root() / 'private-exports' / 'bundles-56578')


def out_dir(arg=None):
    return arg or os.environ.get('D1_OBJECTS_OUT') or str(d1paths.root() / 'private' / 'mission-objects')


def cache_dir(arg=None, out=None):
    return arg or os.environ.get('D1_OBJECTS_CACHE') or os.path.join(out or out_dir(), 'tags')


def build_world(world, bundles, out, cache, packages, static=True):
    if not re.fullmatch(r'[A-Za-z0-9_.-]+', world) or world in ('.', '..'):
        raise SystemExit(f'not a world name: {world!r}')
    with open(os.path.join(bundles, world + '.json'), encoding='utf-8') as f:
        export = json.load(f)
    rbg = rows_by_group_of(export)
    keys = {}
    if static:
        todo = set()
        for g, (bt, rows) in rbg.items():
            todo.update(row_tags_for(lambda pid: pkg_table(packages, pid), bt))
        unpack(sorted(todo), cache, packages)
        data = {t: d for t in sorted(todo) if (d := read_tag(cache, t)) is not None}
        keys = collect_keys(data, set(rbg))
    tsv, summary = make_tables(rbg, keys, static)
    os.makedirs(os.path.join(out, 'tables'), exist_ok=True)
    os.makedirs(os.path.join(out, 'objectives'), exist_ok=True)
    for g, text in tsv.items():
        with open(os.path.join(out, 'tables', '%s__0x%08x.tsv' % (world, g)), 'w', encoding='utf-8', newline='\n') as f:
            f.write(text)
    path = os.path.join(out, 'objectives', world + '.json')
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(make_objectives(rbg, keys), f, indent=1)
    return summary, path


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('worlds', nargs='*', help='world names, e.g. the activity script name')
    ap.add_argument('--all', action='store_true', help='every world in the bundles folder')
    ap.add_argument('--no-static', action='store_true', help='names only: no unpacking, no geometry')
    ap.add_argument('--bundles', help='bundle export folder (D1_BUNDLES_DIR)')
    ap.add_argument('--packages', help='packages folder (D1_NAV_PACKAGES)')
    ap.add_argument('--cache', help='unpacked tag cache (D1_OBJECTS_CACHE)')
    ap.add_argument('--out', help='output folder (D1_OBJECTS_OUT)')
    a = ap.parse_args(argv)
    bd = bundles_dir(a.bundles)
    ws = a.worlds or ([os.path.basename(f)[:-5] for f in sorted(glob.glob(os.path.join(bd, '*.json')))
                       if os.path.basename(f) != 'index.json'] if a.all else [])
    if not ws:
        ap.error('give a world name or --all')
    out = out_dir(a.out)
    packages = _navmesh().packages_dir(a.packages)
    for w in ws:
        summary, path = build_world(w, bd, out, cache_dir(a.cache, out), packages, static=not a.no_static)
        print(w, json.dumps(summary), path)
    return 0


if __name__ == '__main__':
    sys.exit(main())

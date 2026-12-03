# SPDX-License-Identifier: GPL-2.0-or-later
"""d1-navmesh - decode Destiny 1's own AI navigation mesh (build 56578) from the user's packages.

    d1-navmesh.py extract [--family cosmo] [--tag HEX ...] [--cache DIR] [--packages DIR] [--list]
    d1-navmesh.py info    [--cache DIR] [--layer 0]
    d1-navmesh.py path    FROM TO [--cache DIR] [--layer 0] [--compare ROUTE.json]      (FROM/TO: x,y[,z])

The nav mesh is tag class 0x8080059d (Tiger type 16), one tag per world cell (about 260 x 230 m in the cosmodrome tiles read; observed, not from a spec) in the
*_destination_* packages. `extract` runs the third-party tiger `unpack_tag` example on the user's own
packages and writes each decompressed tag to the cache folder (never into the repository). Locations come
from d1paths.py (D1_ROOT, D1_THIRD_PARTY, D1_WORKSPACE, D1_STAGING) or these overrides:
D1_NAVMESH_CACHE (default <D1_ROOT>/private/navmesh-cache), D1_NAV_PACKAGES (the packages folder, default
below the workspace's dumps), D1_TIGER_UNPACK (the unpack_tag executable), D1_OODLE_DIR (the folder
holding oo2core_3_win64.dll, which the unpacker loads from its working directory).

Body layout (decoded from the eboot's accessors and checked against the packages; offline):
  u64 total size, then three layer headers H_k at 0x20 + 0xd0*k (layer 0 is taken to be the on-foot
  player size: an assumption, the later layers are smaller). In each H, descriptor j = 0..4 has its
  count at H+0x08+0x10j and a relative pointer at H+0x10+0x10j; the array starts at H+0x20+0x10j+rel.
    j0 0x18-byte items; j1 polygons 0x3c bytes (u32 vtx[12], u8 nverts at +0x30, u32 region ids at
    +0x34 and +0x38; the region id is one connected island: every polygon of a region is reachable
    from the others by shared edges); j2 vertices 6 bytes (u16 x, y, z); j3 undecoded block; j4 links
    0x4c bytes: float3 x4 (source edge a, b, then destination edge a, b; world coordinates, not
    quantised), u32 at +0x30 (1 or 0x201, meaning unknown), u32 index at +0x34, kind byte at +0x38
    (observed always 1 in the one cosmodrome extraction read; its meaning is not known, it behaves like a jump or drop),
    u32 source polygon at +0x40 and destination polygon at +0x48 (+0x3c and +0x44 hold 0x20000000).
    Checked offline: every link's source edge lies inside its source polygon and its destination edge
    inside its destination polygon, in every layer-0 link of one local cosmodrome extraction (591 links; a count, not a constant). Direction (source
    to destination only) is an assumption from the heights (mostly drops) and untested in game.
  origin float3 at H+0x90, max at H+0xa0, scale xy at H+0xb0, scale z at H+0xb4; position = origin + u16 * scale.
The pure functions below (decode_layer, decode_tag, list_tags, tag_arg) need no game files to import.
"""
import argparse
import glob
import json
import os
import re
import struct
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import d1paths  # noqa: E402

NAV_CLASS = 0x8080059D
HDR0, HDR_STRIDE, N_LAYERS = 0x20, 0xD0, 3
POLY_SIZE, VERT_SIZE, LINK_SIZE = 0x3C, 6, 0x4C
TAG_FILE_RE = re.compile(r'^([0-9A-Fa-f]{8})_ref-8080059D_16_0\.bin$')


def _arrays(d, h):
    """(count, absolute offset) of descriptors j0..j4 of the header at offset h."""
    out = []
    for j in range(5):
        cnt, rel = struct.unpack_from('<qq', d, h + 0x08 + 0x10 * j)
        out.append((cnt, h + 0x20 + 0x10 * j + rel))
    return out


def decode_layer(d, k=0):
    """Decode layer k of a nav tag body: dict(origin, max, scale_xy, scale_z, verts, polys, region, bad, npoly).
    verts are (x, y, z) floats; polys are tuples of vertex indices; region the two region id words per poly;
    links the decoded j4 records (src, dst: indices into polys; a, b: the source and destination edge as two (x, y, z) each).
    A polygon with fewer than 3 or more than 12 vertices or an index out of range is skipped and counted in bad.
    Raises ValueError if the layer lies outside the data or is empty."""
    h = HDR0 + HDR_STRIDE * k
    if h + HDR_STRIDE > len(d):
        raise ValueError(f'layer {k} outside the tag body')
    arr = _arrays(d, h)
    (npoly, pa), (nv, va) = arr[1], arr[2]
    if npoly <= 0 or nv <= 0 or nv > 0x100000 or npoly > 0x100000:
        raise ValueError(f'layer {k} is empty')
    if pa < 0 or va < 0 or pa + POLY_SIZE * npoly > len(d) or va + VERT_SIZE * nv > len(d):
        raise ValueError(f'layer {k} arrays lie outside the tag body')
    org = struct.unpack_from('<fff', d, h + 0x90)
    mx = struct.unpack_from('<fff', d, h + 0xA0)
    sxy, sz = struct.unpack_from('<ff', d, h + 0xB0)
    verts = []
    for i in range(nv):
        x, y, z = struct.unpack_from('<HHH', d, va + VERT_SIZE * i)
        verts.append((org[0] + x * sxy, org[1] + y * sxy, org[2] + z * sz))
    polys, region, bad, kept = [], [], 0, {}
    for i in range(npoly):
        o = pa + POLY_SIZE * i
        n = d[o + 0x30]
        idx = struct.unpack_from('<12I', d, o)
        if n < 3 or n > 12 or any(v >= nv for v in idx[:n]):
            bad += 1
            continue
        kept[i] = len(polys)
        polys.append(tuple(idx[:n]))
        region.append(struct.unpack_from('<II', d, o + 0x34))
    links = []
    nl, la = arr[4]
    if 0 < nl <= 0x10000 and 0 <= la and la + LINK_SIZE * nl <= len(d):
        for i in range(nl):
            o = la + LINK_SIZE * i
            f = struct.unpack_from('<12f', d, o)
            src, dst = struct.unpack_from('<I', d, o + 0x40)[0], struct.unpack_from('<I', d, o + 0x48)[0]
            if src in kept and dst in kept:
                links.append(dict(src=kept[src], dst=kept[dst], kind=d[o + 0x38],
                                  a=(f[0:3], f[3:6]), b=(f[6:9], f[9:12])))
    return dict(origin=org, max=mx, scale_xy=sxy, scale_z=sz, verts=verts, polys=polys, region=region,
                links=links, bad=bad, npoly=npoly)


def decode_tag(d):
    """All valid layers of a nav tag body, as a list indexed by layer. Stops at the first invalid layer
    (more than 5 percent bad polygons counts as invalid, as in the survey that found the format)."""
    out = []
    for k in range(N_LAYERS):
        try:
            lay = decode_layer(d, k)
        except (ValueError, struct.error):
            break
        if lay['bad'] > 0.05 * lay['npoly']:
            break
        out.append(lay)
    return out


def tag_arg(tag):
    """The unpack_tag command-line spelling (byte-swapped hex) of a tag hash such as 0x80c98053."""
    return '%02x%02x%02x%02x' % (tag & 255, (tag >> 8) & 255, (tag >> 16) & 255, tag >> 24)


def list_tags(packages, family=None, every=False):
    """Nav-mesh tags in the packages folder: list of (tag, package family, package file). Reads each
    destination package's entry table (every=True: every package, e.g. mission-only areas such as A Guardian
    Rises' highway, which no destination package covers), newest patch of each package only. family filters
    by substring."""
    best = {}
    for p in glob.glob(os.path.join(str(packages), 'ps4_*_????_?.pkg' if every else 'ps4_*destination*_????_?.pkg')):
        m = re.match(r'(ps4_.*)_([0-9a-f]{4})_(\d)\.pkg$', os.path.basename(p))
        if not m or (family and family not in m.group(1)):
            continue
        key, n = (m.group(1), m.group(2)), int(m.group(3))
        if key not in best or n > best[key][0]:
            best[key] = (n, p)
    out = []
    for (name, pid), (n, p) in sorted(best.items()):
        with open(p, 'rb') as f:
            hdr = f.read(0x110)
            cnt, off = struct.unpack_from('<II', hdr, 0xB4)
            f.seek(off)
            table = f.read(cnt * 16)
        for i in range(cnt):
            ref, eb, _ = struct.unpack_from('<IIQ', table, i * 16)
            if (eb & 0xFF) == 16 and ref == NAV_CLASS:
                out.append((0x80800000 + int(pid, 16) * 0x2000 + i, name, p))
    return out


def cached_files(cache):
    """Extracted tag bodies in the cache folder: {tag hash: path}."""
    out = {}
    for p in sorted(glob.glob(os.path.join(str(cache), '*.bin'))):
        m = TAG_FILE_RE.match(os.path.basename(p))
        if m:
            out[int(m.group(1), 16)] = p
    return out


# --- locations -------------------------------------------------------------------------------------
def cache_dir(arg=None):
    if arg:
        return Path(arg)
    return Path(os.environ.get('D1_NAVMESH_CACHE') or d1paths.root() / 'private' / 'navmesh-cache')


def packages_dir(arg=None):
    if arg:
        return Path(arg)
    return Path(os.environ.get('D1_NAV_PACKAGES')
                or d1paths.workspace() / 'dumps' / 'later-56578-CUSA00219' / 'CUSA00219' / 'packages')


def unpacker():
    return Path(os.environ.get('D1_TIGER_UNPACK')
                or d1paths.third_party() / 'target-tiger' / 'release' / 'examples' / 'unpack_tag.exe')


def oodle_dir():
    return Path(os.environ.get('D1_OODLE_DIR') or d1paths.staging() / 'tiger')


def extract(tags, cache, packages, batch=8):
    """Run unpack_tag for the tag hashes not yet in the cache. Returns the number extracted."""
    cache.mkdir(parents=True, exist_ok=True)
    have = cached_files(cache)
    todo = [t for t in tags if t not in have]
    exe = unpacker()
    if todo and not exe.is_file():
        raise SystemExit(f'd1-navmesh: unpacker not found: {exe} (set D1_TIGER_UNPACK)')
    for i in range(0, len(todo), batch):
        chunk = todo[i:i + batch]
        cmd = [str(exe), '-v', 'd1_roi', '-o', str(cache.resolve()), str(packages)] + [tag_arg(t) for t in chunk]
        r = subprocess.run(cmd, cwd=str(oodle_dir()), capture_output=True, text=True)
        if r.returncode != 0:
            raise SystemExit(f'd1-navmesh: unpack_tag failed ({r.returncode}): {r.stderr.strip()[-400:]}')
    missing = [t for t in todo if t not in cached_files(cache)]
    if missing:
        raise SystemExit('d1-navmesh: not extracted: ' + ' '.join('0x%08x' % t for t in missing))
    return len(todo)


# --- commands --------------------------------------------------------------------------------------
def _parse_pt(s):
    f = [float(v) for v in s.split(',') if v.strip()]
    if len(f) not in (2, 3):
        raise SystemExit(f'bad point {s!r}: want x,y or x,y,z')
    return tuple(f)


def _navmesh_module():
    import importlib.util
    path = d1paths.REPO / 'lab' / 'tower-route' / 'navmesh.py'
    spec = importlib.util.spec_from_file_location('navmesh', path)
    mod = importlib.util.module_from_spec(spec)
    sys.modules['navmesh'] = mod
    spec.loader.exec_module(mod)
    return mod


def cmd_extract(a):
    packages, cache = packages_dir(a.packages), cache_dir(a.cache)
    if a.tag:
        tags = [int(t, 16) for t in a.tag]
    else:
        tags = [t for t, _, _ in list_tags(packages, a.family, a.every_package)]
    if a.list:
        for t in tags:
            print('0x%08x' % t)
        return 0
    if not tags:
        raise SystemExit('d1-navmesh: no nav tags found (check --packages / --family)')
    n = extract(tags, cache, packages)
    size = sum(os.path.getsize(p) for p in cached_files(cache).values())
    print(f'extracted {n} of {len(tags)} tag(s) into the cache ({size / 1e6:.1f} MB there in all)')
    return 0


def cmd_info(a):
    nm = _navmesh_module()
    try:
        mesh = nm.load_cache(cache_dir(a.cache), layer=a.layer)
    except nm.NoRoute as e:
        raise SystemExit(f'd1-navmesh: {e}')
    print(f'{len(mesh.tiles)} tile(s), layer {a.layer}: {len(mesh.polys)} polygons, {mesh.n_links} portals')
    for t in mesh.tiles:
        print('  %s  polys %5d verts %5d  x %8.1f..%8.1f  y %8.1f..%8.1f' % (
            t.name, len(t.polys), len(t.verts), t.bounds[0], t.bounds[2], t.bounds[1], t.bounds[3]))
    return 0


def cmd_path(a):
    nm = _navmesh_module()
    try:
        mesh = nm.load_cache(cache_dir(a.cache), layer=a.layer, bridge=a.bridge)
        route = mesh.route(_parse_pt(a.src), _parse_pt(a.dst), margin=a.margin, snap=a.snap)
    except nm.NoRoute as e:
        print(f'no route: {e}')
        return 1
    print(f'length {route.length:.1f} m, {len(route.polys)} polygons, {len(route.points)} points, {len(route.jumps)} links, {mesh.n_islands} islands')
    for p in route.points:
        print('  %.1f,%.1f,%.1f' % p)
    if a.compare:
        pts = [p for p in json.load(open(a.compare)) if isinstance(p, list) and len(p) >= 2]
        dev = nm.deviations(route.dense(1.0), pts)
        print(f'recorded route {len(pts)} points: max distance to the plan {max(dev):.1f} m, '
              f'within 2 m: {sum(1 for d in dev if d <= 2.0)}/{len(dev)}')
    return 0


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    sub = ap.add_subparsers(dest='cmd', required=True)
    e = sub.add_parser('extract', help='unpack nav tags from the packages into the cache folder')
    e.add_argument('--family', help='only packages whose name contains this (e.g. cosmo)')
    e.add_argument('--tag', action='append', help='a tag hash (0x80c98053); repeatable')
    e.add_argument('--every-package', action='store_true', help='scan every package, not only *_destination_* ones')
    e.add_argument('--list', action='store_true', help='list the tags and stop')
    for p in (e, sub.add_parser('info'), sub.add_parser('path')):
        p.add_argument('--cache', help='cache folder (D1_NAVMESH_CACHE; default <D1_ROOT>/private/navmesh-cache)')
    e.add_argument('--packages', help='packages folder (D1_NAV_PACKAGES)')
    e.set_defaults(fn=cmd_extract)
    sub.choices['info'].add_argument('--layer', type=int, default=0)
    sub.choices['info'].set_defaults(fn=cmd_info)
    q = sub.choices['path']
    q.add_argument('src', metavar='FROM'); q.add_argument('dst', metavar='TO')
    q.add_argument('--layer', type=int, default=0)
    q.add_argument('--bridge', type=float, default=4.0, help='step across gaps (doors) of up to this many m between islands; 0 = off')
    q.add_argument('--snap', type=float, default=8.0, help='snap a start or goal off the mesh to the nearest polygon within this many m')
    q.add_argument('--margin', type=float, default=0.3, help='keep this far from polygon corners (m)')
    q.add_argument('--compare', help='a recorded route JSON ([x, y, z, ...] points) to measure against the plan')
    q.set_defaults(fn=cmd_path)
    a = ap.parse_args(argv)
    return a.fn(a)


if __name__ == '__main__':
    sys.exit(main())

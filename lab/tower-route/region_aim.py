# SPDX-License-Identifier: GPL-2.0-or-later
"""Plan a walk into a raid phase's region over the world's own nav mesh (build 56578), offline.

    region_aim.py WORLD --phase N [--from X,Y[,Z] | --from phase:M] [--out DIR] [--navmesh CACHE]
                  [--tables DIR] [--script FILE] [--slice-sets FILE] [--regions P:R,...] [--tiles 0xTAG,...]
                  [--bridge 0] [--allow-crossings] [--spacing 3.0] [--min-hits 20]

The lab player walks into each phase's region instead of being teleported there (the forced teleport
crashes the client). For phase N of WORLD this prints
  - the region: the slice set the phase runs in. The script's own `@phase("name", "region")` lines give the
    region name (the world's script folder, ps4/scripts/56578/WORLD/es/WORLD/WORLD.es); the FNV-1 of the name
    is the region hash of the world's slice sets (ps4/fixtures/56578/worlds/slice-sets.tsv). `--regions P:R`
    names a slice set by hand, as the activity table's `regions=` does and, as in the host, ahead of the script;
  - an aim point inside the region: a mesh floor point inside one of the phase's own trigger volumes;
  - the nav tiles used and the island of the aim point;
  - a walking route from the start over those tiles, written to DIR/<phase name>.json in the format
    goal.py reads for `--routes DIR` (a JSON list of [x, y, z, jump] points, the smooth walker's input).

Aim rule (a lab stand-in, not game data). The trigger volumes come from the table
tools/ps4_setup/d1-mission-objects.py writes (OUT/tables/WORLD__0xGROUP.tsv). A phase's volumes are the rows
named `<phase name>.tv_*`. Volumes whose name has quarantine, temp, container or kill in it are not
destinations and are skipped. Of the rest `tv_start` wins, then a volume with `encounter` in its name, then the
first in table order. A phase with no volume of its own takes the first of the other phases that run in the
same region (script order), and says so. The aim is the floor point (polygon centre) inside that volume's box,
nearest the box centre; if no polygon centre lies inside, the nearest mesh point to the centre within 8 m.

Nav tiles. The nav index has no world column and no raid family, and no tag names the tiles a world uses. A
tile is taken as the world's when at least --min-hits of its polygons have their centre inside one of the
script phases' own (`<phase>.*`, non-kill) trigger volumes, with the floor within 2 m of the box (geometry only: the raid's tiles
sit at heights no other tile of the family reaches). `--tiles` names the tags by hand instead and is labelled
so in the output. Plan over one destination's tiles only: other destinations' tiles overlap in world
coordinates, so give the cache of that destination (`d1-navmesh.py extract --family venus_destination
--cache DIR`).

The route is planned with no unchecked crossings between mesh islands (`--bridge 0`, the default). `--bridge
0,2.0` also tries 2 m crossings, as for the Tower (notes/ps4-56578-tower-areas-2026-12-03.md), but a plan that uses
one is not written unless `--allow-crossings` is given; then the count is in the output line and in the sidecar
DIR/<phase>.json.meta (goal.py reads only the list).
Nothing here says the walk works in game.

Locations: D1_NAVMESH_CACHE (--navmesh), D1_OBJECTS_OUT (the folder whose `tables` holds the volume tables;
--tables names the tables folder itself), D1_FIXTURES. The output is derived from game data: keep it outside
the repository.
"""
import argparse
import importlib.util
import json
import math
import os
import re
import sys
from pathlib import Path

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import routepaths  # noqa: E402  (puts tools/ps4_setup on sys.path)
import navmesh  # noqa: E402

ZTOL = 2.0                 # LAB: m a floor may be above or below a volume's box and still count as inside it (tuned on venus_raid_1 tiles, 4 Dec)
SNAP_R = 8.0               # LAB: m the aim may be snapped to the nearest mesh point when no polygon is inside the box (tuned on venus_raid_1 tiles, 4 Dec)
MIN_HITS = 20              # LAB: polygons inside the phases' volumes for a tile to count as the world's (tuned on venus_raid_1 tiles, 4 Dec: the raid's tiles had 365+, the rest 0)
SKIP_WORDS = ('quarantine', 'temp', 'container', 'kill')
AIM_TRIES = 25             # candidate floor points tried before giving up on a route
SPACING = 3.0              # m between route points (nav.py's walk_points default)


def _load(name, filename):
    spec = importlib.util.spec_from_file_location(name, routepaths.SETUP / filename)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def fnv1(s):
    return _load('d1_world_table_for_aim', 'd1-world-table.py').fnv1(s)


# --- script phases and regions (pure) ---------------------------------------------------------------
PHASE_RE = re.compile(r'^\s*@phase\(\s*"([^"]+)"\s*,\s*"([^"]+)"\s*\)', re.M)


def parse_phases(text):
    """[(phase name, region name)] in the order the script declares them (the phase index is the position)."""
    return PHASE_RE.findall(text)


def parse_regions(text):
    """`P:R,P:R` -> {phase index: slice set}."""
    out = {}
    for pair in filter(None, (text or '').split(',')):
        p, _, r = pair.partition(':')
        if not r:
            raise SystemExit(f'region_aim: bad --regions entry {pair!r}: want PHASE:SLICE_SET')
        out[int(p, 0)] = int(r, 0)
    return out


def slice_sets_of(text, world):
    """{region hash: [(slice set, public), ...]} of the valid slice sets of a world in slice-sets.tsv text."""
    out = {}
    for line in text.splitlines():
        f = line.split('\t')
        if len(f) < 6 or line.startswith('#') or f[0] != world or f[3] != '1':
            continue
        out.setdefault(int(f[5], 16), []).append((int(f[1]), f[4] == '1'))
    return out


def region_of(index, phases, by_hash, hasher, overrides=None):
    """(slice set, region name, source) for phase `index`; source says where the number came from.
    Raises KeyError when the phase or its region is not known."""
    if overrides and index in overrides:
        return overrides[index], None, '--regions'
    if not 0 <= index < len(phases):
        raise KeyError(f'phase {index}: the script declares {len(phases)} phases (0..{len(phases) - 1})')
    name, region = phases[index]
    sets = by_hash.get(hasher(region))
    if not sets:
        raise KeyError(f'phase {index} ({name}): no slice set of the world has region {region!r}')
    private = [n for n, pub in sets if not pub]     # the scripts run in private sets
    pick = min(private) if private else min(n for n, _ in sets)
    kind = 'private' if private else 'public (no private set has this region)'
    return pick, region, f'@phase region name -> slice set region hash; {kind} set of {len(sets)}'


# --- trigger volumes and the aim (pure) -------------------------------------------------------------
def read_volumes(tsv_texts):
    """[(name, centre, half)] of the trigger-volume rows (kind_name trigger_volume, with a box) of the
    d1-mission-objects.py table files, in table order."""
    out = []
    for text in tsv_texts:
        lines = text.splitlines()
        if not lines:
            continue
        head = lines[0].split('\t')
        try:
            ni, ki, ci, hi = (head.index(c) for c in ('name', 'kind_name', 'box_centre', 'box_half'))
        except ValueError:
            continue
        for line in lines[1:]:
            f = line.split('\t')
            if len(f) > max(ni, ki, ci, hi) and f[ki] == 'trigger_volume' and f[ci] and f[hi]:
                out.append((f[ni], json.loads(f[ci]), json.loads(f[hi])))
    return out


def phase_volumes(volumes, phase):
    """The phase's own volumes that can be a destination: `<phase>.tv_*`, minus the skipped names."""
    pre = phase + '.tv_'
    return [v for v in volumes if v[0].startswith(pre) and not any(w in v[0] for w in SKIP_WORDS)]


def pick_volume(volumes, phases, index):
    """(volume, 'own' or 'region fallback: <phase>') by the aim rule, or (None, None)."""
    def best(cands):
        for pred in (lambda n: n.endswith('.tv_start'), lambda n: 'encounter' in n, lambda n: True):
            for v in cands:
                if pred(v[0]):
                    return v
        return None
    v = best(phase_volumes(volumes, phases[index][0]))
    if v:
        return v, 'own'
    region = phases[index][1]
    for name, r in phases:
        if r == region and name != phases[index][0]:
            v = best(phase_volumes(volumes, name))
            if v:
                return v, f'region fallback: {name}'
    return None, None


def in_box(p, box, ztol=ZTOL):
    c, h = box
    return abs(p[0] - c[0]) <= h[0] and abs(p[1] - c[1]) <= h[1] and abs(p[2] - c[2]) <= h[2] + ztol


def floor_points_in_box(points, box):
    """The floor points inside the box, nearest the box centre (xy) first."""
    c = box[0]
    return sorted((p for p in points if in_box(p, box)), key=lambda p: math.dist(p[:2], c[:2]))


# --- nav tiles --------------------------------------------------------------------------------------
def centres(tile):
    """Polygon centres of a navmesh.Tile as (x, y, z)."""
    out = []
    for p in tile.polys:
        vs = [tile.verts[i] for i in p]
        out.append(tuple(sum(v[k] for v in vs) / len(vs) for k in range(3)))
    return out


def tile_hits(tiles, boxes):
    """{tile name: polygons whose centre is inside any box} for the tiles with at least one."""
    out = {}
    for t in tiles:
        n = sum(1 for p in centres(t) if any(in_box(p, b) for b in boxes))
        if n:
            out[t.name] = n
    return out


def world_tiles(tiles, volumes, min_hits=MIN_HITS, named=None, phases=()):
    """(tiles, {name: hits}, label): the tiles named by hand, else those inside the volumes of the script's
    phases (`phases`: their names; all volumes when empty)."""
    hits = tile_hits(tiles, [(c, h) for n, c, h in volumes if 'kill' not in n and (not phases or n.split('.')[0] in phases)])
    if named:
        want = {int(t, 16) for t in named}
        chosen = [t for t in tiles if int(t.name, 16) in want]
        return chosen, {t.name: hits.get(t.name, 0) for t in chosen}, 'configured (--tiles)'
    chosen = [t for t in tiles if hits.get(t.name, 0) >= min_hits]
    return chosen, {t.name: hits[t.name] for t in chosen}, f'matched by geometry (>= {min_hits} polygons inside the phases\' volumes)'


# --- route ------------------------------------------------------------------------------------------
def route_points(mesh, route, spacing=SPACING):
    """The route as goal.py's file: [[x, y, z, jump], ...] without the start, rounded to 2 places."""
    return [[round(p[0], 2), round(p[1], 2), round(p[2], 2), int(bool(p[3]))] for p in mesh.walk_points(route, spacing)[1:]]


def write_route(out_dir, phase_name, points):
    if not re.fullmatch(r'[A-Za-z0-9_.-]+', phase_name) or phase_name in ('.', '..'):
        raise SystemExit(f'region_aim: not a usable phase name: {phase_name!r}')
    os.makedirs(out_dir, exist_ok=True)
    path = os.path.join(out_dir, phase_name + '.json')
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(points, f)
    return path


def plan(tiles, start, goals, bridges=(0.0,), margin=navmesh.MARGIN):
    """First (mesh, route, goal, bridge) that routes from start to one of the candidate goal points, trying
    each bridge limit in turn (fewest unchecked crossings first). Raises navmesh.NoRoute."""
    last = None
    for gap in bridges:
        mesh = navmesh.NavMesh(tiles, gap)
        for g in goals[:AIM_TRIES]:
            try:
                return mesh, mesh.route(tuple(start), tuple(g), margin=margin), g, gap
            except navmesh.NoRoute as e:
                last = e
    raise navmesh.NoRoute(str(last) if last else 'no aim point to route to')


# --- driver -----------------------------------------------------------------------------------------
def default_script(world):
    return routepaths.REPO / 'ps4' / 'scripts' / '56578' / world / 'es' / world / f'{world}.es'


def tables_dir(arg=None):
    if arg:
        return Path(arg)
    return Path(_load('d1_mission_objects_for_aim', 'd1-mission-objects.py').out_dir()) / 'tables'


def _pt(s):
    f = [float(v) for v in s.split(',')]
    if len(f) not in (2, 3):
        raise SystemExit(f'region_aim: bad point {s!r}: want x,y or x,y,z')
    return tuple(f)


def phase_aim(world, index, ctx):
    """(aim candidates, region info, volume, how, phase name) for phase `index` (ctx: the loaded inputs)."""
    phases = ctx['phases']
    slice_set, region, source = region_of(index, phases, ctx['by_hash'], fnv1, ctx['overrides'])
    vol, how = pick_volume(ctx['volumes'], phases, index)
    if vol is None:
        raise SystemExit(f'region_aim: {world} phase {index} ({phases[index][0]}): no trigger volume of its own or of '
                         f'another phase in its region (is the table complete? run d1-mission-objects.py {world})')
    floors = [p for t in ctx['tiles'] for p in centres(t)]
    cands = floor_points_in_box(floors, (vol[1], vol[2]))
    return cands, (slice_set, region, source), vol, how, phases[index][0]


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument('world')
    ap.add_argument('--phase', type=int, required=True, help='mission phase index (0-based, the script order)')
    ap.add_argument('--from', dest='start', help='start x,y[,z], or phase:M for the aim point of phase M '
                    '(default: the previous phase\'s aim)')
    ap.add_argument('--out', metavar='DIR', help='write DIR/<phase name>.json (the format of goal.py --routes DIR)')
    ap.add_argument('--navmesh', help='nav tile cache of the world\'s destination (D1_NAVMESH_CACHE)')
    ap.add_argument('--tables', help='folder with the d1-mission-objects.py tables (D1_OBJECTS_OUT/tables)')
    ap.add_argument('--script', help='the world script root .es (default: the repository\'s ps4/scripts/56578)')
    ap.add_argument('--slice-sets', help='slice-sets.tsv (default: D1_FIXTURES/worlds/slice-sets.tsv)')
    ap.add_argument('--regions', help='PHASE:SLICE_SET,... override, as the activity table\'s regions=')
    ap.add_argument('--tiles', help='nav tile tags to use, comma separated, instead of the geometry match')
    ap.add_argument('--bridge', default='0', help='island-gap limits (m) to try in order (default 0: no crossings; 0,2.0 allows 2 m ones)')
    ap.add_argument('--allow-crossings', action='store_true', help='write a route that steps across island gaps (unchecked: may be a wall)')
    ap.add_argument('--spacing', type=float, default=SPACING)
    ap.add_argument('--min-hits', type=int, default=MIN_HITS)
    a = ap.parse_args(argv)

    script = Path(a.script) if a.script else default_script(a.world)
    if not script.is_file():
        raise SystemExit(f'region_aim: no world script at {script.name} (give --script)')
    phases = parse_phases(script.read_text(encoding='utf-8'))
    if not 0 <= a.phase < len(phases):
        raise SystemExit(f'region_aim: {a.world} declares {len(phases)} phases (0..{len(phases) - 1}), not {a.phase}')
    ss = Path(a.slice_sets) if a.slice_sets else routepaths.fixtures() / 'worlds' / 'slice-sets.tsv'
    by_hash = slice_sets_of(ss.read_text(encoding='utf-8'), a.world)
    tdir = tables_dir(a.tables)
    files = sorted(tdir.glob(f'{a.world}__*.tsv')) if tdir.is_dir() else []
    if not files:
        raise SystemExit(f'region_aim: no tables for {a.world} in {tdir.name} (run tools/ps4_setup/d1-mission-objects.py {a.world})')
    volumes = read_volumes(f.read_text(encoding='utf-8') for f in files)

    cache = navmesh._decoder().cache_dir(a.navmesh)
    dec = navmesh._decoder()
    all_tiles = navmesh._decode_tiles(dec, dec.cached_files(cache), 0)
    if not all_tiles:
        raise SystemExit(f'region_aim: no nav tiles in the cache (d1-navmesh.py extract --family <destination> --cache DIR)')
    tiles, hits, label = world_tiles(all_tiles, volumes, a.min_hits, a.tiles.split(',') if a.tiles else None,
                                   {p for p, _ in phases})
    if not tiles:
        raise SystemExit(f'region_aim: none of the {len(all_tiles)} cached tiles matches {a.world}\'s volumes; '
                         'give --tiles or the cache of the right destination')

    ctx = dict(phases=phases, by_hash=by_hash, overrides=parse_regions(a.regions), volumes=volumes, tiles=tiles)
    cands, (slice_set, region, source), vol, how, name = phase_aim(a.world, a.phase, ctx)
    print(f'world {a.world} phase {a.phase} {name}')
    print(f'region {slice_set}' + (f' ({region})' if region else '') + f'  [{source}]')
    print(f'volume {vol[0]}  centre {vol[1]}  half {vol[2]}  [{how}]')
    print(f'nav tiles {label}: ' + ', '.join(f'{n} ({h} polygons)' for n, h in hits.items()))

    if not cands:                               # no polygon centre inside the box: nearest mesh point to the centre
        mesh0 = navmesh.NavMesh(tiles, 0)
        loc = mesh0.locate(vol[1][0], vol[1][1], vol[1][2], SNAP_R)
        cands = [loc[1]] if loc else []
    if not cands:
        raise SystemExit('region_aim: no mesh floor inside or within 8 m of the volume: no aim point')
    print(f'{len(cands)} floor point(s) in the volume, nearest the centre {cands[0][0]:.2f},{cands[0][1]:.2f},{cands[0][2]:.2f}')

    start = None
    if a.start and a.start.startswith('phase:'):
        m = int(a.start[6:])
        c2, _, v2, _, n2 = phase_aim(a.world, m, ctx)
        start = c2[0] if c2 else None
        print(f'start: aim of phase {m} ({n2})')
    elif a.start:
        start = _pt(a.start)
    elif a.phase > 0:
        c2, _, v2, _, n2 = phase_aim(a.world, a.phase - 1, ctx)
        start = c2[0] if c2 else None
        print(f'start: aim of the previous phase ({n2}); give --from to use another')
    if start is None:
        print(f'aim {cands[0][0]:.2f},{cands[0][1]:.2f},{cands[0][2]:.2f}')
        print('no start given: no route planned')
        return 0
    bridges = [float(b) for b in a.bridge.split(',')]
    try:
        mesh, route, goal, gap = plan(tiles, start, cands, bridges)
    except navmesh.NoRoute as e:
        print(f'no route from {start[0]:.1f},{start[1]:.1f}: {e}')
        return 1
    loc = mesh.locate(goal[0], goal[1], goal[2], 1.0)
    isl = mesh.islands[loc[0]] if loc else -1
    size = sum(1 for i in mesh.islands if i == isl)
    print(f'aim {goal[0]:.2f},{goal[1]:.2f},{goal[2]:.2f}' + ('' if goal == cands[0] else '  (the nearest floor point is not reachable from the start; next one tried)'))
    print(f'nav island {isl} of {mesh.n_islands} ({size} polygons)')
    print(f'route from {start[0]:.1f},{start[1]:.1f}' + (f',{start[2]:.1f}' if len(start) > 2 else '') +
          f': {route.length:.1f} m, {len(route.polys)} polygons, '
          f'{len(route.points)} corners, {len(route.jumps)} link(s), bridge limit {gap:g} m, '
          f'{route.bridges} unchecked crossing(s)')
    pts = route_points(mesh, route, a.spacing)
    if route.bridges and not a.allow_crossings:
        print(f'not written: the plan steps across {route.bridges} island gap(s) (unchecked, may be a wall); '
              'give --allow-crossings to write it')
        return 2
    if a.out:
        path = write_route(a.out, name, pts)
        print('wrote', path, f'({len(pts)} points)')
        if route.bridges:
            with open(path + '.meta', 'w', encoding='utf-8', newline='\n') as f:
                json.dump({'phase': name, 'unchecked_crossings': route.bridges, 'bridge_limit_m': gap}, f)
            print('sidecar', path + '.meta')
    return 0


if __name__ == '__main__':
    sys.exit(main())

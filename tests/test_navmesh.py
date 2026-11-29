# SPDX-License-Identifier: GPL-2.0-or-later
"""The nav-mesh planner (lab/tower-route/navmesh.py) and decoder (tools/ps4_setup/d1-navmesh.py) on
synthetic meshes only: no game data is read."""
import importlib.util
import json
import math
import os
import struct
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    sys.modules[name] = mod
    spec.loader.exec_module(mod)
    return mod


NM = load('navmesh_under_test', ROOT / 'lab/tower-route/navmesh.py')
DEC = load('d1_navmesh_tool', ROOT / 'tools/ps4_setup/d1-navmesh.py')


def grid(nx, ny, holes=(), x0=0.0, y0=0.0, z=0.0, name='g'):
    """Unit-square quads, nx by ny, sharing vertex indices; `holes` are (i, j) cells left out."""
    verts = [(x0 + i, y0 + j, z) for j in range(ny + 1) for i in range(nx + 1)]
    vi = lambda i, j: j * (nx + 1) + i
    polys = [(vi(i, j), vi(i + 1, j), vi(i + 1, j + 1), vi(i, j + 1))
             for j in range(ny) for i in range(nx) if (i, j) not in holes]
    return NM.Tile(name, verts, polys)


def mesh(*tiles, bridge=0):
    return NM.NavMesh(tiles, bridge=bridge)


def inside_hole(p, hole):
    return hole[0] < p[0] < hole[0] + 1 and hole[1] < p[1] < hole[1] + 1


class Funnel(unittest.TestCase):
    def test_straight_corridor_is_a_line(self):
        portals = [((1, 1, 0), (1, -1, 0)), ((2, 1, 0), (2, -1, 0))]   # left = +y
        pts = NM.funnel((0, 0, 0), (3, 0, 0), portals)
        self.assertEqual([p[:2] for p in pts], [(0, 0), (3, 0)])

    def test_one_corner_bends_at_the_inner_vertex(self):
        # an L: east along y in [0, 2], then north along x in [3, 5]; the inner corner is (3, 2)
        portals = [((2, 2, 0), (2, 0, 0)), ((3, 2, 0), (5, 2, 0))]        # (left, right) facing the way we go
        pts = NM.funnel((0, 1, 0), (4, 6, 0), portals)
        self.assertEqual([p[:2] for p in pts], [(0, 1), (3, 2), (4, 6)])

    def test_s_bend_touches_both_corners(self):
        portals = [((2, 2, 0), (2, 0, 0)),          # corridor y in [0, 2] ...
                   ((3, 5, 0), (5, 5, 0)),          # ... then up through y = 5 (x 3..5)
                   ((6, 8, 0), (8, 8, 0))]
        pts = NM.funnel((0, 1, 0), (7, 9, 0), portals)
        self.assertGreaterEqual(len(pts), 3)
        self.assertEqual(pts[0][:2], (0, 1))
        self.assertEqual(pts[-1][:2], (7, 9))

    def test_start_equals_goal(self):
        pts = NM.funnel((1, 1, 0), (1, 1, 0), [])
        self.assertEqual(len(pts), 2)

    def test_no_portals_goes_straight(self):
        pts = NM.funnel((0, 0, 0), (4, 3, 0), [])
        self.assertEqual([p[:2] for p in pts], [(0, 0), (4, 3)])

    def test_right_turn_mirrors_left_turn(self):
        left = NM.funnel((0, 1, 0), (4, 6, 0), [((2, 2, 0), (2, 0, 0)), ((3, 2, 0), (5, 2, 0))])
        right = NM.funnel((0, -1, 0), (4, -6, 0), [((2, 0, 0), (2, -2, 0)), ((5, -2, 0), (3, -2, 0))])
        self.assertEqual(len(left), len(right))
        for a, b in zip(left, right):
            self.assertAlmostEqual(a[0], b[0])
            self.assertAlmostEqual(a[1], -b[1])


class Planning(unittest.TestCase):
    def test_open_grid_is_a_straight_line(self):
        m = mesh(grid(6, 6))
        r = m.route((0.5, 0.5), (5.5, 4.5), margin=0)
        self.assertAlmostEqual(r.length, math.dist((0.5, 0.5), (5.5, 4.5)), places=6)
        self.assertEqual(len(r.points), 2)

    def test_goes_around_a_hole(self):
        m = mesh(grid(5, 5, holes={(2, 2)}))
        r = m.route((0.5, 2.5), (4.5, 2.5), margin=0)
        self.assertGreater(r.length, 4.0)
        self.assertLess(r.length, 4.0 + 2.0)
        for p in r.dense(0.1):
            self.assertFalse(inside_hole(p, (2, 2)), p)

    def test_wall_forces_the_long_way(self):
        holes = {(2, j) for j in range(1, 5)}        # a wall with a gap at the bottom row
        m = mesh(grid(5, 5, holes=holes))
        r = m.route((0.5, 4.5), (4.5, 4.5), margin=0)
        self.assertGreater(r.length, 8.0)
        self.assertTrue(any(p[1] <= 1.0 + 1e-9 for p in r.points[1:-1]))

    def test_l_corridor_cuts_the_inner_corner(self):
        holes = {(i, j) for i in range(2, 6) for j in range(2, 6)}   # 6x6 minus the upper right: an L of width 2
        m = mesh(grid(6, 6, holes=holes))
        r = m.route((5.5, 1.5), (1.5, 5.5), margin=0)
        self.assertEqual(len(r.points), 3)
        self.assertAlmostEqual(r.points[1][0], 2.0)
        self.assertAlmostEqual(r.points[1][1], 2.0)
        self.assertAlmostEqual(r.length, math.dist((5.5, 1.5), (2, 2)) + math.dist((2, 2), (1.5, 5.5)), places=6)

    def test_margin_keeps_away_from_the_corner(self):
        holes = {(i, j) for i in range(2, 6) for j in range(2, 6)}
        m = mesh(grid(6, 6, holes=holes))
        near = m.route((5.5, 0.5), (0.5, 5.5), margin=0).points[1]
        far = m.route((5.5, 0.5), (0.5, 5.5), margin=0.3).points[1]
        self.assertGreater(math.dist(far[:2], (2, 2)), math.dist(near[:2], (2, 2)))

    def test_same_polygon(self):
        m = mesh(grid(2, 2))
        r = m.route((0.2, 0.2), (0.8, 0.7))
        self.assertEqual(len(r.polys), 1)
        self.assertAlmostEqual(r.length, math.dist((0.2, 0.2), (0.8, 0.7)))

    def test_unreachable_island(self):
        m = mesh(grid(2, 2), grid(2, 2, x0=10))
        with self.assertRaises(NM.NoRoute):
            m.route((0.5, 0.5), (10.5, 0.5))

    def test_off_mesh_start_snaps_only_within_range(self):
        m = mesh(grid(2, 2))
        r = m.route((-1.0, 0.5), (1.5, 0.5), snap=2.0)
        self.assertAlmostEqual(r.points[0][0], 0.0)
        with self.assertRaises(NM.NoRoute):
            m.route((-5.0, 0.5), (1.5, 0.5), snap=2.0)

    def test_two_tiles_sharing_an_edge(self):
        a = grid(3, 3, name='a')
        b = grid(3, 3, x0=3, name='b')            # same edge x = 3, its own vertices
        m = mesh(a, b)
        r = m.route((0.5, 1.5), (5.5, 1.5), margin=0)
        self.assertAlmostEqual(r.length, 5.0, places=6)

    def test_tile_seam_with_different_subdivision(self):
        a = grid(2, 1, name='a')                                   # one 1 m edge pair along x = 2
        b = NM.Tile('b', [(2, 0, 0), (4, 0, 0), (4, 1, 0), (2, 1, 0)], [(0, 1, 2, 3)])   # one 1 m tall quad
        m = mesh(a, b)
        r = m.route((0.5, 0.5), (3.5, 0.5), margin=0)
        self.assertAlmostEqual(r.length, 3.0, places=6)

    def test_overlapping_tiles_are_joined(self):
        a = grid(4, 2, name='a')
        b = grid(3, 2, x0=3, y0=0, name='b')                       # covers x 3..6, overlapping a on 3..4
        m = mesh(a, b)
        r = m.route((0.5, 0.5), (5.5, 0.5), margin=0)
        self.assertLess(abs(r.length - 5.0), 1.0)

    def test_floors_are_told_apart_by_height(self):
        m = mesh(grid(3, 3, z=0.0, name='low'), grid(3, 3, z=6.0, name='high'))
        low = m.locate(1.5, 1.5, 0.2)
        high = m.locate(1.5, 1.5, 5.8)
        self.assertNotEqual(low[0], high[0])
        self.assertAlmostEqual(low[1][2], 0.0)
        self.assertAlmostEqual(high[1][2], 6.0)
        self.assertEqual(len(m.locate_all(1.5, 1.5)), 2)
        self.assertIsNone(m.locate(1.5, 1.5, 20.0, snap=1.0))

    def test_unknown_goal_height_picks_the_reachable_floor(self):
        m = mesh(grid(3, 3, z=0.0, name='low'), grid(3, 3, z=6.0, name='high', x0=20))
        r = m.route((0.5, 0.5, 0.0), (1.5, 1.5))
        self.assertAlmostEqual(r.points[-1][2], 0.0)

    def test_z_comes_from_the_polygon_plane(self):
        slope = NM.Tile('s', [(0, 0, 0), (4, 0, 2), (4, 4, 2), (0, 4, 0)], [(0, 1, 2, 3)])
        m = mesh(slope)
        self.assertAlmostEqual(NM.NavMesh.poly_z(m.polys[0], 2.0, 3.0), 1.0)
        r = m.route((0.5, 0.5), (3.5, 3.5))
        pts = m.walk_points(r, spacing=1.0)
        self.assertAlmostEqual(pts[-1][2], 1.75)
        zs = [p[2] for p in pts]
        self.assertEqual(zs, sorted(zs))

    def test_funnel_corners_are_narrow_waypoints(self):
        m = mesh(grid(4, 4, holes=[(1, 1), (2, 1), (1, 2), (2, 2)]))
        r = m.route((0.5, 0.5), (3.5, 3.5))
        pts = m.walk_points(r, spacing=1.0)
        corners = [tuple(c[:2]) for c in r.points[1:-1]]
        self.assertTrue(corners)
        for p in pts:
            near = any(math.dist(p[:2], c) < 0.05 for c in corners)
            self.assertEqual(bool(p[4]), near, p)
        self.assertEqual(NM.walker_spec([(1, 2, 3, 0, 1), (4, 5, 6, 1, 1), (7, 8, 9, 1, 0)]),
                         '1.00,2.00,3.00,0,1;4.00,5.00,6.00,1,1;7.00,8.00,9.00,1')

    def test_walker_spec(self):
        self.assertEqual(NM.walker_spec([(1, 2, 3, 0), (4.5, 5, 6, 1)]), '1.00,2.00,3.00;4.50,5.00,6.00,1')


class Links(unittest.TestCase):
    def two_islands(self, links, bridge=0, z2=0.0, gap=10.0):
        a = grid(2, 2, name='a')
        b = grid(2, 2, x0=gap, z=z2, name='b')
        a.links = links
        return mesh(a, b, bridge=bridge)

    def link(self, src, dst):
        return dict(src=src, dst=dst, kind=1, a=((2.0, 0.4, 0.0), (2.0, 0.6, 0.0)), b=((10.0, 0.4, 0.0), (10.0, 0.6, 0.0)))

    def test_one_way_link_crosses_once(self):
        m = self.two_islands([self.link(1, 4)])    # polygon 1 of a (cell 1,0) to polygon 0 of b is index 4
        r = m.route((0.5, 0.5), (11.5, 0.5))
        self.assertEqual(len(r.jumps), 1)
        i = next(iter(r.jumps))
        self.assertAlmostEqual(r.points[i][0], 2.0)
        self.assertAlmostEqual(r.points[i + 1][0], 10.0)
        self.assertLess(r.length, 4.0)             # the jump leg is not counted as walking
        with self.assertRaises(NM.NoRoute):
            m.route((11.5, 0.5), (0.5, 0.5))

    def test_link_marks_the_walker_point(self):
        m = self.two_islands([self.link(1, 4)])
        r = m.route((0.5, 0.5), (11.5, 0.5))
        pts = m.walk_points(r, spacing=1.0)
        self.assertEqual(sum(1 for p in pts if p[3]), 1)
        flagged = next(p for p in pts if p[3])
        self.assertAlmostEqual(flagged[0], 2.0)
        self.assertIn(',1', NM.walker_spec(pts))

    def test_bridge_joins_a_small_gap_both_ways(self):
        m = self.two_islands([], bridge=4.0, gap=5.0)
        r = m.route((0.5, 0.5), (6.5, 0.5))
        self.assertEqual(len(r.jumps), 0)
        self.assertGreater(r.length, 5.9)
        self.assertEqual(r.bridges, 1)      # reported: a gap step is not checked for walls
        m.route((6.5, 0.5), (0.5, 0.5))
        self.assertEqual(m.route((0.2, 0.2), (0.8, 0.8)).bridges, 0)

    def test_non_finite_points_are_no_route(self):
        m = mesh(grid(3, 3))
        for src, dst in (((float('nan'), 1.0), (2.0, 2.0)), ((1.0, 1.0), (float('inf'), 2.0))):
            with self.assertRaises(NM.NoRoute):
                m.route(src, dst)

    def test_bridge_off_or_too_wide_or_too_high_does_not_join(self):
        for kw in (dict(bridge=0, gap=5.0), dict(bridge=4.0, gap=9.0), dict(bridge=4.0, gap=5.0, z2=3.0)):
            m = self.two_islands([], **kw)
            gap = kw['gap'] + 0.5
            with self.assertRaises(NM.NoRoute, msg=str(kw)):
                m.route((0.5, 0.5, 0.0), (gap + 1.0, 0.5, kw.get('z2', 0.0)))


def encode_layer(origin, scale_xy, scale_z, verts_q, polys, links=(), bad_poly=False):
    """(header bytes, array chunks) pieces for one layer; see d1-navmesh.py for the layout."""
    return dict(origin=origin, sxy=scale_xy, sz=scale_z, verts=verts_q, polys=polys, links=list(links), bad=bad_poly)


def encode_tag(layers):
    """A synthetic tag body: u64 size, then three 0xd0-byte headers, then the arrays."""
    body = bytearray(0x20 + 0xD0 * 3)
    for k, L in enumerate(layers):
        h = 0x20 + 0xD0 * k
        arrays = []
        pa = bytearray()
        for idx in L['polys']:
            n = len(idx)
            pa += struct.pack('<12I', *(list(idx) + [0] * (12 - n))) + bytes([n, 0, 0, 0]) + struct.pack('<II', 7, 7)
        if L['bad']:
            pa += struct.pack('<12I', *([99] + [0] * 11)) + bytes([3, 0, 0, 0]) + struct.pack('<II', 0, 0)
        va = b''.join(struct.pack('<HHH', *v) for v in L['verts'])
        la = bytearray()
        for lk in L['links']:
            la += struct.pack('<12f', *lk['a'][0], *lk['a'][1], *lk['b'][0], *lk['b'][1])
            la += struct.pack('<II', 1, 0) + bytes([1, 0, 0, 0]) + struct.pack('<IIII', 0x20000000, lk['src'], 0x20000000, lk['dst'])
        arrays = [(0, b''), (len(L['polys']) + (1 if L['bad'] else 0), bytes(pa)), (len(L['verts']), va), (0, b''),
                  (len(L['links']), bytes(la))]
        for j, (cnt, data) in enumerate(arrays):
            while len(body) % 4:
                body.append(0)
            off = len(body)
            body += data
            struct.pack_into('<qq', body, h + 0x08 + 0x10 * j, cnt, off - (h + 0x20 + 0x10 * j))
        struct.pack_into('<fff', body, h + 0x90, *L['origin'])
        struct.pack_into('<fff', body, h + 0xA0, 100.0, 100.0, 100.0)
        struct.pack_into('<ff', body, h + 0xB0, L['sxy'], L['sz'])
    struct.pack_into('<Q', body, 0, len(body))
    return bytes(body)


QUAD_VERTS = [(0, 0, 0), (4, 0, 0), (4, 4, 0), (0, 4, 0)]


class Decoder(unittest.TestCase):
    def test_positions_are_origin_plus_u16_times_scale(self):
        L = encode_layer((10.0, -20.0, 5.0), 0.5, 0.25, [(0, 0, 0), (4, 0, 8), (4, 4, 8)], [(0, 1, 2)])
        lay = DEC.decode_layer(encode_tag([L]), 0)
        self.assertEqual(lay['verts'], [(10.0, -20.0, 5.0), (12.0, -20.0, 7.0), (12.0, -18.0, 7.0)])
        self.assertEqual(lay['polys'], [(0, 1, 2)])
        self.assertEqual(lay['bad'], 0)

    def test_bad_polygons_are_counted_and_skipped(self):
        L = encode_layer((0, 0, 0), 0.5, 0.5, QUAD_VERTS, [(0, 1, 2, 3)], bad_poly=True)
        lay = DEC.decode_layer(encode_tag([L]), 0)
        self.assertEqual((len(lay['polys']), lay['bad']), (1, 1))

    def test_links_decode_and_follow_the_kept_polygons(self):
        lk = dict(src=0, dst=1, a=((1, 2, 3), (1, 2.5, 3)), b=((5, 6, 7), (5, 6.5, 7)))
        L = encode_layer((0, 0, 0), 0.5, 0.5, QUAD_VERTS, [(0, 1, 2), (0, 2, 3)], links=[lk])
        lay = DEC.decode_layer(encode_tag([L]), 0)
        self.assertEqual(len(lay['links']), 1)
        got = lay['links'][0]
        self.assertEqual((got['src'], got['dst'], got['kind']), (0, 1, 1))
        self.assertEqual(got['b'][1], (5.0, 6.5, 7.0))

    def test_layers_stop_at_the_first_invalid_one(self):
        big = encode_layer((0, 0, 0), 0.5, 0.5, QUAD_VERTS, [(0, 1, 2, 3)])
        small = encode_layer((0, 0, 0), 0.5, 0.5, [(0, 0, 0), (2, 0, 0), (2, 2, 0)], [(0, 1, 2)])
        self.assertEqual(len(DEC.decode_tag(encode_tag([big, small]))), 2)
        self.assertEqual(len(DEC.decode_tag(encode_tag([big]))), 1)
        self.assertEqual(DEC.decode_tag(b'\0' * 64), [])

    def test_tag_arg_is_byte_swapped_hex(self):
        self.assertEqual(DEC.tag_arg(0x80C98053), '5380c980')

    def test_cache_files_are_found_by_name(self):
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / '80C98053_ref-8080059D_16_0.bin').write_bytes(b'x')
            (Path(d) / 'other.bin').write_bytes(b'x')
            self.assertEqual(list(DEC.cached_files(d)), [0x80C98053])


class Cache(unittest.TestCase):
    def test_layer_selection_and_tile_filter(self):
        big = encode_layer((0, 0, 0), 0.5, 0.5, [(0, 0, 0), (12, 0, 0), (12, 12, 0), (0, 12, 0)], [(0, 1, 2, 3)])
        small = encode_layer((0, 0, 0), 0.5, 0.5, [(2, 2, 0), (10, 2, 0), (10, 10, 0), (2, 10, 0)], [(0, 1, 2, 3)])
        far = encode_layer((500.0, 0, 0), 0.5, 0.5, [(0, 0, 0), (12, 0, 0), (12, 12, 0)], [(0, 1, 2)])
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / '80000001_ref-8080059D_16_0.bin').write_bytes(encode_tag([big, small]))
            (Path(d) / '80000002_ref-8080059D_16_0.bin').write_bytes(encode_tag([far]))
            m0 = NM.load_cache(d, layer=0)
            self.assertEqual(len(m0.tiles), 2)
            m1 = NM.load_cache(d, layer=1)
            self.assertEqual(len(m1.tiles), 1)
            self.assertAlmostEqual(m1.tiles[0].bounds[0], 1.0)
            self.assertEqual(len(NM.load_cache(d, layer=0, bounds=(0, 0, 50, 50)).tiles), 1)
            with self.assertRaises(NM.NoRoute):
                NM.load_cache(d, layer=2)
            with self.assertRaises(NM.NoRoute):
                NM.load_cache(d, layer=-1)
            r = m0.route((1.0, 1.0), (5.0, 5.0))      # the 12 u16 units are 6 m at 0.5 m per unit
            self.assertAlmostEqual(r.length, math.dist((1, 1), (5, 5)), places=5)

    def test_built_meshes_are_kept_and_rebuilt_when_tags_change(self):
        big = encode_layer((0, 0, 0), 0.5, 0.5, [(0, 0, 0), (12, 0, 0), (12, 12, 0), (0, 12, 0)], [(0, 1, 2, 3)])
        with tempfile.TemporaryDirectory() as d:
            tag = Path(d) / '80000001_ref-8080059D_16_0.bin'
            tag.write_bytes(encode_tag([big]))
            built = Path(d) / 'built'
            m1 = NM.load_cache(d, built_dir=str(built))
            names = sorted(p.name.split('-')[0] for p in built.iterdir())
            self.assertEqual(names, ['mesh', 'tiles'])
            m2 = NM.load_cache(d, built_dir=str(built))
            self.assertEqual(len(m2.polys), len(m1.polys))
            self.assertAlmostEqual(m2.route((1, 1), (5, 5)).length, m1.route((1, 1), (5, 5)).length)
            wide = encode_layer((0, 0, 0), 0.5, 0.5, [(0, 0, 0), (24, 0, 0), (24, 12, 0), (0, 12, 0)], [(0, 1, 2, 3)])
            tag.write_bytes(encode_tag([wide]))
            os.utime(tag, ns=(1, 10 ** 18))
            m3 = NM.load_cache(d, built_dir=str(built))
            self.assertAlmostEqual(m3.tiles[0].bounds[2], 12.0)
            (built / next(p.name for p in built.iterdir() if p.name.startswith('mesh'))).write_bytes(b'junk')
            NM.load_cache(d, built_dir=str(built))      # a bad pickle is rebuilt, not fatal

    def test_a_narrow_door_is_crossed_on_its_axis(self):
        # two 4x4 rooms (x 0..4 and 5..9), each three strips, joined by a 1 m door cell at x 4..5, y 1..2
        v = {}
        def vi(x, y):
            return v.setdefault((x, y), len(v))
        quads = [((0, 0), (4, 0), (4, 1), (0, 1)), ((0, 1), (4, 1), (4, 2), (0, 2)), ((0, 2), (4, 2), (4, 4), (0, 4)),
                 ((4, 1), (5, 1), (5, 2), (4, 2)),
                 ((5, 0), (9, 0), (9, 1), (5, 1)), ((5, 1), (9, 1), (9, 2), (5, 2)), ((5, 2), (9, 2), (9, 4), (5, 4))]
        polys = [tuple(vi(*c) for c in q) for q in quads]
        m = mesh(NM.Tile('rooms', [(x, y, 0.0) for (x, y) in v], polys))
        plain = m.route((0.5, 3.5), (8.5, 3.5), margin=0.0)
        doored = m.route((0.5, 3.5), (8.5, 3.5), margin=0.0, door=1.5)
        self.assertTrue(any(abs(p[1] - 1.5) < 1e-6 and abs(p[0] - 4.0) < 1e-6 for p in doored.points), doored.points)
        before = [p for p in doored.points if p[0] < 4.0 - 1e-6][-1]
        after = [p for p in doored.points if p[0] > 5.0 + 1e-6][0]
        self.assertAlmostEqual(before[1], 1.5)          # lined up with the door before it ...
        self.assertAlmostEqual(after[1], 1.5)           # ... and still on its axis after it
        self.assertGreaterEqual(doored.length, plain.length)
        self.assertEqual(m.route((0.5, 3.5), (8.5, 3.5), margin=0.0, door=0.0).points, plain.points)

    def test_the_line_bends_after_a_door_with_an_exit_point(self):
        # verifier's case: rooms A (x 0..4) and B (x 5..8, y 0..3) joined by a door at y 1..1.5; room C (x 7..8, y 3..8)
        # opens off B's top right, so the line must bend at (7, 3) after the door
        v = {}
        def vi(x, y):
            return v.setdefault((x, y), len(v))
        quads = [((0, 0), (4, 0), (4, 1), (0, 1)), ((0, 1), (4, 1), (4, 1.5), (0, 1.5)), ((0, 1.5), (4, 1.5), (4, 3), (0, 3)),
                 ((4, 1), (5, 1), (5, 1.5), (4, 1.5)),
                 ((5, 0), (8, 0), (8, 1), (5, 1)), ((5, 1), (8, 1), (8, 1.5), (5, 1.5)), ((5, 1.5), (7, 1.5), (7, 3), (5, 3)),
                 ((7, 1.5), (8, 1.5), (8, 3), (7, 3)), ((7, 3), (8, 3), (8, 8), (7, 8))]
        polys = [tuple(vi(*c) for c in q) for q in quads]
        m = mesh(NM.Tile('rooms', [(x, y, 0.0) for (x, y) in v], polys))
        r = m.route((0.5, 1.2), (7.8, 6.0), margin=0.0, door=1.0)
        for a, b in zip(r.points, r.points[1:]):           # never crosses y = 3 left of x = 7 (the wall)
            if (a[1] - 3) * (b[1] - 3) < 0:
                x = a[0] + (b[0] - a[0]) * (3 - a[1]) / (b[1] - a[1])
                self.assertGreaterEqual(x, 7.0 - 1e-6, r.points)

    def test_blockers_pull_the_line_away_and_are_remembered(self):
        m = mesh(grid(6, 3))
        r = m.route((0.5, 0.2), (5.5, 0.2), margin=0.0, avoid=[(3.0, 0.0, 1.5)])
        self.assertTrue(all(math.dist(p[:2], (3.0, 0.0)) >= 1.5 - 1e-6 or p[0] in (0.5, 5.5) for p in r.points))
        with tempfile.TemporaryDirectory() as d:
            f = os.path.join(d, 'b.json')
            self.assertEqual(NM.load_blockers(f), [])
            NM.add_blockers(f, [(1.0, 2.0), (1.3, 2.2), (5.0, 5.0)])
            self.assertEqual([b[:2] for b in NM.load_blockers(f)], [(1.0, 2.0)])          # seen twice
            self.assertEqual(len(NM.load_blockers(f, seen=1)), 2)
            NM.add_blockers(os.path.join(d, 'missing-dir', 'b.json'), [(0.0, 0.0)])      # never raises

    def test_empty_cache_says_how_to_fill_it(self):
        with tempfile.TemporaryDirectory() as d:
            with self.assertRaises(NM.NoRoute) as cm:
                NM.load_cache(d)
            self.assertIn('extract', str(cm.exception))


class Deviation(unittest.TestCase):
    def test_distance_to_the_polyline(self):
        path = [(0, 0, 0), (10, 0, 0)]
        self.assertEqual([round(d, 6) for d in NM.deviations(path, [(5, 3), (-4, 0), (10, -1)])], [3.0, 4.0, 1.0])


if __name__ == '__main__':
    unittest.main()

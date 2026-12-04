# SPDX-License-Identifier: GPL-2.0-or-later
"""lab/tower-route/region_aim.py on synthetic phases, volumes and nav tiles only: no game is read."""
import importlib.util
import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('region_aim_under_test', ROOT / 'lab/tower-route/region_aim.py')
R = importlib.util.module_from_spec(spec)
sys.modules['region_aim_under_test'] = R
spec.loader.exec_module(R)

SCRIPT = '''
@activity("w")
@phase("p_a", "r_one")
@phase("p_b", "r_two")   # trailing comment
@phase("p_c", "r_two")
@phase("p_d", "r_three")
'''

SLICES = '''# GENERATED
world\tslice_set\tbubble\tvalid\tpublic\tregion_hash\tdescriptor
w\t0\t0\t1\t0\t0x0000000a\t0x1
w\t8\t1\t1\t0\t0x0000000b\t0x2
w\t16\t2\t1\t0\t0x0000000b\t0x3
w\t24\t3\t0\t0\t0x0000000c\t0x4
other\t32\t4\t1\t0\t0x0000000c\t0x5
'''

HEAD = 'group\tkind\trow_index_56578\tname\tkind_name\tcontent_tag\tname_check\tbox_centre\tbox_half\tnav_pos\tbound_volume'


def vrow(name, centre, half, kind='trigger_volume'):
    return '\t'.join(['0x1', '0x3a', '0', name, kind, '', '', json.dumps(centre), json.dumps(half), '', ''])


def quad(x0, y0, x1, y1, z=0.0):
    return [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)]


def tile(name, rects):
    """A navmesh.Tile of axis-aligned squares; squares that touch share vertices through a dict."""
    verts, polys, index = [], [], {}
    for r in rects:
        poly = []
        for v in quad(*r):
            if v not in index:
                index[v] = len(verts)
                verts.append(v)
            poly.append(index[v])
        polys.append(poly)
    return R.navmesh.Tile(name, verts, polys)


class Phases(unittest.TestCase):
    def test_parse_in_script_order(self):
        self.assertEqual(R.parse_phases(SCRIPT), [('p_a', 'r_one'), ('p_b', 'r_two'), ('p_c', 'r_two'), ('p_d', 'r_three')])

    def test_slice_sets_only_valid_rows_of_the_world(self):
        self.assertEqual(R.slice_sets_of(SLICES, 'w'), {0xa: [(0, False)], 0xb: [(8, False), (16, False)]})

    def test_region_lookup(self):
        phases = R.parse_phases(SCRIPT)
        by_hash = R.slice_sets_of(SLICES, 'w')
        hashes = {'r_one': 0xa, 'r_two': 0xb, 'r_three': 0xc}
        h = hashes.__getitem__
        self.assertEqual(R.region_of(0, phases, by_hash, h)[:2], (0, 'r_one'))
        self.assertEqual(R.region_of(2, phases, by_hash, h)[:2], (8, 'r_two'))     # lowest slice set of the region
        with self.assertRaises(KeyError):                                          # r_three's only set is not valid
            R.region_of(3, phases, by_hash, h)
        with self.assertRaises(KeyError):
            R.region_of(9, phases, by_hash, h)
        self.assertEqual(R.region_of(3, phases, by_hash, h, {3: 77}), (77, None, '--regions'))

    def test_regions_override_text(self):
        self.assertEqual(R.parse_regions('4:128,0x5:136'), {4: 128, 5: 136})
        self.assertEqual(R.parse_regions(None), {})
        with self.assertRaises(SystemExit):
            R.parse_regions('4')

    def test_fnv1_spec_vectors(self):
        # FNV-1 (multiply, then xor), 32 bit, from the algorithm's published test vectors
        self.assertEqual(R.fnv1(''), 0x811c9dc5)
        self.assertEqual(R.fnv1('a'), 0x050c5d7e)

    def test_private_set_preferred_over_public(self):
        text = ('world\tslice_set\tbubble\tvalid\tpublic\tregion_hash\n'
                'w\t8\t1\t1\t1\t0x0000000b\nw\t40\t5\t1\t0\t0x0000000b\nw\t16\t2\t1\t0\t0x0000000b\n'
                'w\t0\t0\t1\t1\t0x0000000a\n')
        by_hash = R.slice_sets_of(text, 'w')
        phases = [('p_b', 'r_two'), ('p_a', 'r_one')]
        h = {'r_one': 0xa, 'r_two': 0xb}.__getitem__
        n, _, src = R.region_of(0, phases, by_hash, h)
        self.assertEqual(n, 16)                       # lowest private set, not the public 8
        self.assertIn('private', src)
        n, _, src = R.region_of(1, phases, by_hash, h)
        self.assertEqual(n, 0)
        self.assertIn('public', src)


class Volumes(unittest.TestCase):
    def setUp(self):
        self.text = '\n'.join([HEAD,
                               vrow('p_a.tv_quarantine', [0, 0, 0], [5, 5, 5]),
                               vrow('p_a.tv_other', [10, 0, 0], [1, 1, 1]),
                               vrow('p_a.tv_the_encounter', [20, 0, 0], [1, 1, 1]),
                               vrow('p_a.tv_start', [30, 0, 0], [1, 1, 1]),
                               vrow('p_b.tv_end', [40, 0, 0], [1, 1, 1]),
                               vrow('p_c.tv_kill_box', [50, 0, 0], [1, 1, 1]),
                               vrow('killvolume', [60, 0, 0], [1, 1, 1]),
                               vrow('p_d.tp_point', [70, 0, 0], [1, 1, 1], kind='nav_point'),
                               ''])
        self.vols = R.read_volumes([self.text, '', 'not\ta\ttable\n1\t2'])
        self.phases = R.parse_phases(SCRIPT)

    def test_only_trigger_volumes_with_a_box(self):
        self.assertEqual(len(self.vols), 7)
        self.assertEqual(self.vols[0], ('p_a.tv_quarantine', [0, 0, 0], [5, 5, 5]))

    def test_skip_words(self):
        names = [v[0] for v in R.phase_volumes(self.vols, 'p_a')]
        self.assertEqual(names, ['p_a.tv_other', 'p_a.tv_the_encounter', 'p_a.tv_start'])
        self.assertEqual(R.phase_volumes(self.vols, 'p_c'), [])

    def test_pick_prefers_start_then_encounter_then_first(self):
        v, how = R.pick_volume(self.vols, self.phases, 0)
        self.assertEqual((v[0], how), ('p_a.tv_start', 'own'))
        v, how = R.pick_volume([x for x in self.vols if not x[0].endswith('tv_start')], self.phases, 0)
        self.assertEqual(v[0], 'p_a.tv_the_encounter')
        v, how = R.pick_volume([x for x in self.vols if 'encounter' not in x[0] and 'start' not in x[0]], self.phases, 0)
        self.assertEqual(v[0], 'p_a.tv_other')

    def test_region_fallback_uses_another_phase_of_the_same_region(self):
        v, how = R.pick_volume(self.vols, self.phases, 2)       # p_c has only a kill volume; p_b shares r_two
        self.assertEqual((v[0], how), ('p_b.tv_end', 'region fallback: p_b'))
        self.assertEqual(R.pick_volume(self.vols, self.phases, 3), (None, None))   # r_three: nothing

    def test_in_box_and_floor_points(self):
        box = ([10.0, 10.0, 0.0], [5.0, 5.0, 1.0])
        self.assertTrue(R.in_box((12, 8, 2.5), box))              # 1 m above plus the 2 m tolerance
        self.assertFalse(R.in_box((12, 8, 3.5), box))
        self.assertFalse(R.in_box((16, 10, 0), box))
        pts = [(14, 10, 0), (10.5, 10, 0), (30, 30, 0), (11, 12, 0.5)]
        self.assertEqual(R.floor_points_in_box(pts, box), [(10.5, 10, 0), (11, 12, 0.5), (14, 10, 0)])


class Tiles(unittest.TestCase):
    def test_tile_choice_by_geometry_and_by_hand(self):
        a = tile('0x00000001', [(0, 0, 10, 10)])
        b = tile('0x00000002', [(100, 0, 110, 10)])
        vols = [('p_a.tv_start', [5, 5, 0], [5, 5, 1]), ('killvolume', [105, 5, 0], [9, 9, 9]),
                ('other_phase.tv_x', [105, 5, 0], [9, 9, 9])]
        got, hits, label = R.world_tiles([a, b], vols, min_hits=1, phases={'p_a'})
        self.assertEqual([t.name for t in got], ['0x00000001'])
        self.assertEqual(hits, {'0x00000001': 1})
        self.assertIn('geometry', label)
        got, hits, label = R.world_tiles([a, b], vols, min_hits=1, named=['0x2'], phases={'p_a'})
        self.assertEqual(([t.name for t in got], hits), (['0x00000002'], {'0x00000002': 0}))
        self.assertIn('configured', label)
        self.assertEqual(R.world_tiles([a, b], vols, min_hits=5, phases={'p_a'})[0], [])


class Route(unittest.TestCase):
    def mesh_tiles(self):
        # three squares in a row (2 m apart is a gap, not a join) plus one square across a 1.5 m gap
        return [tile('0x1', [(0, 0, 10, 10), (10, 0, 20, 10), (20, 0, 30, 10)]),
                tile('0x2', [(31.5, 0, 40, 10)])]

    def test_plan_walks_one_island_with_no_crossings(self):
        mesh, route, goal, gap = R.plan(self.mesh_tiles(), (2, 5, 0), [(28, 5, 0)])
        self.assertEqual(gap, 0.0)
        self.assertEqual(route.bridges, 0)
        self.assertAlmostEqual(route.length, 26.0, delta=1.0)

    def test_plan_falls_back_to_a_crossing_and_to_the_next_goal(self):
        # first goal is off the mesh (no polygon within 8 m): the second is tried; the crossing needs 2.0
        mesh, route, goal, gap = R.plan(self.mesh_tiles(), (2, 5, 0), [(500, 500, 0), (38, 5, 0)], bridges=(0.0, 2.0))
        self.assertEqual((goal, gap), ((38, 5, 0), 2.0))
        self.assertEqual(route.bridges, 1)

    def test_no_route(self):
        with self.assertRaises(R.navmesh.NoRoute):
            R.plan(self.mesh_tiles(), (2, 5, 0), [(38, 5, 0)], bridges=(0.0,))
        with self.assertRaises(R.navmesh.NoRoute):
            R.plan(self.mesh_tiles(), (2, 5, 0), [])

    def test_route_file_is_what_goal_py_reads(self):
        mesh, route, goal, gap = R.plan(self.mesh_tiles(), (2, 5, 0), [(28, 5, 0)])
        pts = R.route_points(mesh, route, 3.0)
        self.assertTrue(pts)
        self.assertTrue(all(len(p) == 4 and p[3] in (0, 1) for p in pts))
        self.assertEqual(pts[-1][:2], [28.0, 5.0])
        with tempfile.TemporaryDirectory() as d:
            path = R.write_route(Path(d) / 'routes', 'p_a', pts)
            self.assertEqual(Path(path).name, 'p_a.json')
            self.assertEqual(json.loads(Path(path).read_text()), pts)
            for bad in ('', '..', 'a/b', 'a b'):
                with self.assertRaises(SystemExit):
                    R.write_route(d, bad, pts)
        # goal.py looks the file up as <routes>/<phase name>.json
        sys.path.insert(0, str(ROOT / 'lab/tower-route'))
        gspec = importlib.util.spec_from_file_location('goal_for_region_aim', ROOT / 'lab/tower-route/goal.py')
        G = importlib.util.module_from_spec(gspec)
        gspec.loader.exec_module(G)
        with tempfile.TemporaryDirectory() as d:
            R.write_route(d, 'p_a', pts)
            self.assertEqual(G.phase_route(d, 'p_a', {}), Path(d) / 'p_a.json')


class Main(unittest.TestCase):
    """main() end to end on synthetic files: script, slice sets, volume table and a nav tile cache."""

    def setUp(self):
        d = tempfile.TemporaryDirectory(); self.addCleanup(d.cleanup)
        self.d = Path(d.name)
        (self.d / 's.es').write_text('@phase("p_a", "r_one")\n@phase("p_b", "r_two")\n', encoding='utf-8')
        hs = {n: R.fnv1(n) for n in ('r_one', 'r_two')}
        (self.d / 'ss.tsv').write_text(
            'world\tslice_set\tbubble\tvalid\tpublic\tregion_hash\n'
            f'w\t0\t0\t1\t0\t0x{hs["r_one"]:08x}\nw\t8\t1\t1\t0\t0x{hs["r_two"]:08x}\n', encoding='utf-8')
        (self.d / 'tables').mkdir()
        (self.d / 'tables' / 'w__0x1.tsv').write_text('\n'.join([
            HEAD, vrow('p_a.tv_start', [5, 5, 0], [4, 4, 1]), vrow('p_b.tv_end', [45, 5, 0], [4, 4, 1]), '']), encoding='utf-8')
        self.tiles = [tile('0x1', [(0, 0, 10, 10)]), tile('0x2', [(40, 0, 50, 10)])]   # 20 m apart: separate islands
        self.orig = (R.navmesh._decoder, R.navmesh._decode_tiles)
        R.navmesh._decode_tiles = lambda dec, files, layer: self.tiles
        self.addCleanup(lambda: setattr(R.navmesh, '_decode_tiles', self.orig[1]))
        self.args = ['w', '--script', str(self.d / 's.es'), '--slice-sets', str(self.d / 'ss.tsv'),
                     '--tables', str(self.d / 'tables'), '--navmesh', str(self.d), '--min-hits', '1']

    def run_main(self, *extra):
        import contextlib, io
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            code = R.main(self.args + list(extra))
        return code, buf.getvalue()

    def test_from_phase_no_route_exits_1_and_writes_nothing(self):
        out = self.d / 'out'
        code, text = self.run_main('--phase', '1', '--from', 'phase:0', '--out', str(out))
        self.assertEqual(code, 1)
        self.assertIn('no route', text)
        self.assertIn('region 8', text)
        self.assertFalse(out.exists())

    def test_from_phase_routes_within_one_island(self):
        out = self.d / 'out'
        self.tiles[:] = [tile('0x1', [(0, 0, 10, 10), (10, 0, 20, 10)]), tile('0x2', [(40, 0, 50, 10)])]
        (self.d / 'tables' / 'w__0x1.tsv').write_text('\n'.join([
            HEAD, vrow('p_a.tv_start', [5, 5, 0], [4, 4, 1]), vrow('p_b.tv_end', [15, 5, 0], [4, 4, 1]), '']), encoding='utf-8')
        code, text = self.run_main('--phase', '1', '--from', 'phase:0', '--out', str(out))
        self.assertEqual(code, 0, text)
        self.assertIn('start: aim of phase 0', text)
        self.assertTrue((out / 'p_b.json').is_file())
        self.assertFalse((out / 'p_b.json.meta').exists())

    def test_crossing_refused_unless_allowed_and_marked_in_sidecar(self):
        out = self.d / 'out'
        self.tiles[:] = [tile('0x1', [(0, 0, 10, 10)]), tile('0x2', [(11.5, 0, 20, 10)])]
        (self.d / 'tables' / 'w__0x1.tsv').write_text('\n'.join([
            HEAD, vrow('p_a.tv_start', [5, 5, 0], [4, 4, 1]), vrow('p_b.tv_end', [16, 5, 0], [4, 4, 1]), '']), encoding='utf-8')
        code, text = self.run_main('--phase', '1', '--from', 'phase:0', '--out', str(out))
        self.assertEqual(code, 1)                       # default --bridge 0: no route at all
        code, text = self.run_main('--phase', '1', '--from', 'phase:0', '--bridge', '0,2.0', '--out', str(out))
        self.assertEqual(code, 2)
        self.assertIn('not written', text)
        self.assertFalse(out.exists())
        code, text = self.run_main('--phase', '1', '--from', 'phase:0', '--bridge', '0,2.0', '--allow-crossings', '--out', str(out))
        self.assertEqual(code, 0, text)
        self.assertIn('1 unchecked crossing', text)
        meta = json.loads((out / 'p_b.json.meta').read_text())
        self.assertEqual(meta['unchecked_crossings'], 1)
        self.assertIsInstance(json.loads((out / 'p_b.json').read_text()), list)


if __name__ == '__main__':
    unittest.main()

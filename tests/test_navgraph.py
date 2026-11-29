# SPDX-License-Identifier: GPL-2.0-or-later
import contextlib
import importlib.util
import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest import mock

LAB = Path(__file__).parents[1] / 'lab/tower-route'
SPEC = importlib.util.spec_from_file_location('navgraph', LAB / 'navgraph.py')
N = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(N)


def pts(*xyz):
    return [{'i': i, 'dx': i, 'position': list(p)} for i, p in enumerate(xyz)]


# Synthetic points only: a corridor along x at z 0.
LINE = pts((0, 0, 0), (5, 0, 0), (10, 0, 0), (15, 0, 0), (20, 0, 0))


class Build(unittest.TestCase):
    def test_edges_by_radius_and_dz(self):
        g = N.build_graph(N.parse_navpoints({'navpoints': LINE + [{'i': 9, 'position': [5, 3, 2.5]}]}))
        self.assertIn('n1', g.adj['n0'])
        self.assertNotIn('n2', g.adj['n0'])           # 10 m apart
        self.assertEqual(g.adj['n9'], {})              # a 2.5 m step is over the dz limit
        g = N.build_graph(N.parse_navpoints([{'i': 0, 'position': [0, 0, 0]}, {'i': 1, 'position': [3, 0, 1.0]}]))
        self.assertIn('n1', g.adj['n0'])               # exactly 1.0 is allowed

    def test_unreadable_points_skipped(self):
        items = [{'i': 0, 'position': None}, {'i': 1, 'position': [1, 2]},
                 {'i': 2, 'position': [1, 2, float('nan')]}, {'i': 3, 'position': [1, 2, 3]}]
        self.assertEqual([p[0] for p in N.parse_navpoints({'navpoints': items})], ['n3'])
        self.assertEqual(N.parse_navpoints({'navpoints': None}), [])

    def test_shortest_path_and_nearest(self):
        g = N.build_graph(N.parse_navpoints(LINE))
        self.assertEqual(g.nearest_node((11, 4)), 'n2')
        self.assertEqual(g.shortest_path((1, 1), (19, -2)), ['n0', 'n1', 'n2', 'n3', 'n4'])

    def test_no_path_across_a_gap(self):
        g = N.build_graph(N.parse_navpoints(pts((0, 0, 0), (5, 0, 0), (30, 0, 0))))
        self.assertIsNone(g.shortest_path((0, 0), (30, 0)))

    def test_banned_edge_forces_detour(self):
        g = N.build_graph(N.parse_navpoints(pts((0, 0, 0), (5, 0, 0), (10, 0, 0), (8, 3, 0))))
        self.assertEqual(g.shortest_path((0, 0), (10, 0)), ['n0', 'n1', 'n2'])
        self.assertEqual(g.shortest_path((0, 0), (10, 0), banned=[('n1', 'n2')]), ['n0', 'n1', 'n3', 'n2'])
        self.assertIsNone(g.shortest_path((0, 0), (10, 0), banned=[('n1', 'n2'), ('n3', 'n2')]))


class Route(unittest.TestCase):
    def test_route_at_another_height_drops_edge(self):
        g = N.build_graph(N.parse_navpoints(LINE))
        route = [(x, 0.0, 4.0) for x in range(0, 21)]            # walked over the top, 4 m above the edges
        self.assertEqual(len(N.drop_contradicted(g, route)), 4)
        self.assertEqual(g.edges(), [])

    def test_route_agreeing_keeps_edges(self):
        g = N.build_graph(N.parse_navpoints(LINE))
        before = g.edges()
        self.assertEqual(N.drop_contradicted(g, [(x, 0.0, 0.0) for x in range(0, 21)]), [])
        self.assertEqual(g.edges(), before)

    def test_route_without_z_or_away_says_nothing(self):
        g = N.build_graph(N.parse_navpoints(LINE))
        self.assertEqual(N.drop_contradicted(g, [(x, 0.0) for x in range(21)]), [])
        self.assertEqual(N.drop_contradicted(g, [(x, 50.0, 9.0) for x in range(21)]), [])

    def test_build_from_files_with_route(self):
        with tempfile.TemporaryDirectory() as d:
            gp, rp = Path(d, 'g.json'), Path(d, 'r.json')
            gp.write_text(json.dumps({'navpoints': LINE}))
            rp.write_text(json.dumps([[0, 0, 0, 1], [5, 0, 0]]))
            self.assertEqual(len(N.build_from_files(str(gp), str(rp)).pos), 5)


class Merge(unittest.TestCase):
    def test_hand_nodes_link_to_nearest_navpoint(self):
        g = N.build_graph(N.parse_navpoints(LINE))
        N.merge_hand(g, {'a': (1.0, 1.0), 'b': (19.0, 1.0), 'far': (100.0, 0.0)}, [])
        self.assertIn('n0', g.adj['a'])
        self.assertIn('n4', g.adj['b'])
        self.assertEqual(g.adj['far'], {})
        self.assertEqual(g.shortest_path((1, 1), (19, 1)), ['a', 'n0', 'n1', 'n2', 'n3', 'n4', 'b'])

    def test_hand_edges_kept(self):
        g = N.build_graph(N.parse_navpoints(LINE))
        N.merge_hand(g, {'p': (0.0, 0.0), 'q': (0.0, 40.0)}, [('p', 'q')])
        self.assertIn('q', g.adj['p'])


class Replan(unittest.TestCase):
    def test_failed_edge_is_nearest_segment(self):
        g = N.build_graph(N.parse_navpoints(LINE))
        self.assertEqual(N.failed_edge(g, ['n0', 'n1', 'n2', 'n3', 'n4'], (12.0, 0.5)), ('n2', 'n3'))
        self.assertIsNone(N.failed_edge(g, ['n0'], (0, 0)))

    def test_replan_avoids_failed_edge(self):
        g = N.build_graph(N.parse_navpoints(pts((0, 0, 0), (5, 0, 0), (10, 0, 0), (8, 3, 0))))
        p = N.replan(g, (4.5, 0.2), (10, 0), {frozenset(('n1', 'n2'))})
        self.assertEqual(p, ['n1', 'n3', 'n2'])
        self.assertNotIn(('n1', 'n2'), list(zip(p, p[1:])))

    def test_replan_none_when_goal_cut_off(self):
        g = N.build_graph(N.parse_navpoints(pts((0, 0, 0), (5, 0, 0), (10, 0, 0))))
        self.assertIsNone(N.replan(g, (0, 0), (10, 0), {frozenset(('n1', 'n2'))}))

    def test_replan_skips_isolated_nearest_start(self):
        g = N.build_graph(N.parse_navpoints(pts((0, 0, 0), (5, 0, 0), (10, 0, 0)) + [{'i': 7, 'position': [10, 20, 0]}]))
        self.assertEqual(N.replan(g, (10, 19), (10, 0), set())[-1], 'n2')


class Cli(unittest.TestCase):
    def test_path_command(self):
        with tempfile.TemporaryDirectory() as d:
            gp = Path(d, 'g.json')
            gp.write_text(json.dumps({'navpoints': LINE}))
            out = io.StringIO()
            with contextlib.redirect_stdout(out):
                self.assertEqual(N.main(['path', '--graph', str(gp), '0,0', '20,0']), 0)
            self.assertIn('n0(0.0,0.0) > n1', out.getvalue())

    def test_dump_reports_probe_failure(self):
        fake = mock.Mock(stdout='{"error": "no shadPS4 process is running"}', stderr='')
        with mock.patch.object(N.subprocess, 'run', return_value=fake), contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(N.dump('unused.json', 120), 1)

    def test_dump_writes_probe_output(self):
        fake = mock.Mock(stdout=json.dumps({'navpoints': LINE}), stderr='')
        with tempfile.TemporaryDirectory() as d, mock.patch.object(N.subprocess, 'run', return_value=fake) as run, \
                contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(N.dump(str(Path(d, 'o.json')), 80), 0)
            self.assertEqual(len(json.loads(Path(d, 'o.json').read_text())['navpoints']), 5)
            cmd = run.call_args[0][0]
            self.assertIn('navpoints', cmd)
            self.assertIn('--json', cmd)
            self.assertEqual(cmd[cmd.index('--near') + 1], '80')


if __name__ == '__main__':
    unittest.main()

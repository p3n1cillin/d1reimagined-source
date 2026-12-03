# SPDX-License-Identifier: GPL-2.0-or-later
"""Arrival on a goal floor (steer.Steerer goal_z) and the interactable approach tool's planning (offline)."""
import importlib.util
import sys
import unittest
from pathlib import Path

LAB = Path(__file__).parents[1] / 'lab/tower-route'
sys.path.insert(0, str(LAB))
from bot import steer  # noqa: E402

spec = importlib.util.spec_from_file_location('approach', LAB / 'approach.py')
approach = importlib.util.module_from_spec(spec)
spec.loader.exec_module(approach)


class Mesh:
    """Two stacked 10 m squares, 12 m apart (a terrace over a plaza), as polys/cent like navmesh.NavMesh."""
    def __init__(self):
        def sq(x0, y0, z):
            return [(x0, y0, z), (x0 + 10, y0, z), (x0 + 10, y0 + 10, z), (x0, y0 + 10, z)]
        self.polys = [sq(0, 0, 6.0), sq(0, 0, -6.0), sq(40, 0, -6.0)]
        self.cent = [(5, 5, 6.0), (5, 5, -6.0), (45, 5, -6.0)]


class Arrival(unittest.TestCase):
    ROUTE = [(0, 0), (10, 0)]

    def done(self, goal_z, z):
        st = steer.Steerer(self.ROUTE, goal_z=goal_z)
        return st.step(0.0, 10.0, 0.0, z, 0.0).status

    def test_xy_only_is_unchanged(self):
        self.assertEqual(self.done(None, 6.0), 'done')

    def test_wrong_floor_is_not_done(self):
        self.assertEqual(self.done(-6.5, 6.0), 'run')

    def test_right_floor_is_done(self):
        self.assertEqual(self.done(-6.5, -4.5), 'done')
        self.assertEqual(self.done(-6.5, -6.5 + steer.ARRIVE_DZ), 'done')
        self.assertEqual(self.done(-6.5, -6.5 + steer.ARRIVE_DZ + 0.1), 'run')


class Snap(unittest.TestCase):
    def test_snaps_on_its_own_floor(self):
        x, y, z, d = approach.snap(Mesh(), (5.0, 12.0, -4.0))
        self.assertEqual(z, -6.0)                      # not the terrace above
        self.assertAlmostEqual(d, 3.25)                # near edge pulled in 1.25 m, not the centre (7 m)

    def test_none_when_no_mesh_near_or_on_floor(self):
        self.assertIsNone(approach.snap(Mesh(), (5.0, 5.0, 30.0)))
        self.assertIsNone(approach.snap(Mesh(), (-30.0, 5.0, 6.0)))

    def test_usable_filters_and_sorts(self):
        items = [{'position': [0, 0, 0], 'radius': 1.0, 'distance': 1},
                 {'position': [0, 0, 0], 'radius': 2.0, 'distance': 9},
                 {'position': [0, 0, 0], 'radius': 1.9, 'distance': 3},
                 {'position': None, 'radius': 3.0, 'distance': 2}]
        self.assertEqual([i['distance'] for i in approach.usable(items, 1.5)], [3, 9])

    def test_parsers(self):
        self.assertEqual(approach.goal_arg((-7.84, 53.76, -6.5)), '-7.8,53.8,-6.5')
        self.assertEqual(approach.parse_done('done (-5.6, 71.0, -4.9) after 12.0 s'), (-5.6, 71.0, -4.9))
        self.assertIsNone(approach.parse_done('stuck'))
        items = approach.parse_interactables('log line\n{"interactables":[{"handle":1}]}')
        self.assertEqual(items, [{'handle': 1}])


if __name__ == '__main__':
    unittest.main()

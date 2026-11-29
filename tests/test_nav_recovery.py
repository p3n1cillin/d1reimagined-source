# SPDX-License-Identifier: GPL-2.0-or-later
import importlib.util
import sys
import unittest
from pathlib import Path

LAB = Path(__file__).parents[1] / 'lab/tower-route'
SPEC = importlib.util.spec_from_file_location('navgraph', LAB / 'navgraph.py')
N = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(N)


def spell(on_something):
    """The stages a stuck spell goes through, in order."""
    out, attempt = [], 0
    while True:
        st, attempt = N.next_stage(attempt, on_something)
        if st is None:
            return out
        out.append(st)


class Stages(unittest.TestCase):
    def test_order_on_the_floor_skips_stepoff(self):
        self.assertEqual(spell(False), ['backoff', 'strafe', 'jump', 'replan'])

    def test_order_on_something_includes_stepoff(self):
        self.assertEqual(spell(True), ['backoff', 'strafe', 'stepoff', 'jump', 'replan'])

    def test_exhausted_returns_none(self):
        self.assertEqual(N.next_stage(5, True), (None, 5))

    def test_skip_lands_on_next_stage(self):
        self.assertEqual(N.next_stage(2, False), ('jump', 4))


class Floor(unittest.TestCase):
    def test_above_floor_threshold(self):
        self.assertTrue(N.above_floor(8.5, 6.7))        # 1.8 m up
        self.assertTrue(N.above_floor(7.9, 6.7))        # 1.2 m counts
        self.assertFalse(N.above_floor(7.8, 6.7))
        self.assertFalse(N.above_floor(8.5, None))

    def test_tracker_window_and_node_z(self):
        f = N.FloorTracker(window=10)
        f.add(0, 6.7)
        f.add(5, 8.4)
        f.add(20, 8.5)                                  # 6.7 and 8.4 are older than the window
        self.assertEqual(f.floor(), 8.5)
        self.assertEqual(f.floor(node_z=6.4), 6.4)
        self.assertIsNone(N.FloorTracker().floor())


class Actions(unittest.TestCase):
    def test_backoff_and_jump_match_the_hand_values(self):
        self.assertEqual(N.stage_actions('backoff', 0), [(('S',), 500)])
        self.assertEqual(N.stage_actions('jump', 0), [(('W', 'JUMP'), 900), (('W',), 1500)])

    def test_strafe_alternates_and_stepoff_is_perpendicular(self):
        self.assertEqual(N.stage_actions('strafe', 0), [(('A',), 600)])
        self.assertEqual(N.stage_actions('strafe', 1), [(('D',), 600)])
        self.assertEqual(N.stage_actions('stepoff', 0), [(('D',), 800), (('W',), 800)])
        self.assertEqual(N.stage_actions('replan', 0), [])

    def test_execute_presses_and_always_releases(self):
        log = []
        N.execute(N.stage_actions('jump', 0), lambda k, d: log.append((k, d)), lambda s: log.append(('sleep', s)))
        self.assertEqual(log, [('W', True), ('JUMP', True), ('sleep', 0.9), ('W', False), ('JUMP', False),
                               ('W', True), ('sleep', 1.5), ('W', False)])

    def test_execute_releases_on_error(self):
        log = []

        def boom(s):
            raise RuntimeError('unit changed')
        with self.assertRaises(RuntimeError):
            N.execute([(('S',), 500)], lambda k, d: log.append((k, d)), boom)
        self.assertEqual(log, [('S', True), ('S', False)])


class NavHand(unittest.TestCase):
    """nav.py's hand graph still plans the same and honours excluded legs."""

    @classmethod
    def setUpClass(cls):
        sys.path.insert(0, str(LAB))
        try:
            spec = importlib.util.spec_from_file_location('nav_mod', LAB / 'nav.py')
            cls.nav = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(cls.nav)
        except Exception as e:      # needs the lab's helpers
            raise unittest.SkipTest(f'nav.py not importable here: {e}')

    def test_plan_unchanged_without_ban(self):
        p = self.nav.plan('fightroom', 'ship')
        self.assertEqual((p[0], p[-1]), ('fightroom', 'ship'))
        self.assertIn('nux', p)

    def test_ban_without_alternative_raises(self):
        with self.assertRaises(KeyError):
            self.nav.plan('fightroom', 'ship', banned=[frozenset(('pass2', 'nux'))])


if __name__ == '__main__':
    unittest.main()

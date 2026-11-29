# SPDX-License-Identifier: GPL-2.0-or-later
"""combat_tactics (lab/tower-route): the fighter's ability, line-of-sight and turret decisions, offline.
Images are synthetic; every constant under test is lab tuning, not game data."""
import importlib.util
from pathlib import Path
import unittest

import numpy as np

LAB = Path(__file__).parents[1] / 'lab' / 'tower-route'
SPEC = importlib.util.spec_from_file_location('combat_tactics', LAB / 'combat_tactics.py')
ct = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(ct)


def frame(notice=False, wall=False):
    img = np.full((1119, 1936, 3), 25, np.uint8)
    if notice:
        img[893:896, 8:1928] = (0, 224, 255)
        img[935:1020, 560:660] = (0, 200, 240)       # the ring
    if wall:                                          # a cyan wall: line and band alike
        img[850:1100, :] = (0, 224, 255)
    return img


class Notice(unittest.TestCase):
    def test_line_is_seen(self):
        self.assertTrue(ct.super_notice(frame(notice=True)))

    def test_plain_and_wall_frames_are_not(self):
        self.assertFalse(ct.super_notice(frame()))
        self.assertFalse(ct.super_notice(frame(wall=True)))

    def test_partial_line_and_small_frame_are_not(self):
        img = frame()
        img[893:896, 8:500] = (0, 224, 255)
        self.assertFalse(ct.super_notice(img))
        self.assertFalse(ct.super_notice(np.zeros((300, 400, 3), np.uint8)))
        self.assertFalse(ct.super_notice(None))

    def test_state_latches_and_waits_out_recharge(self):
        st = ct.SuperState()
        self.assertFalse(st.see(frame(), 0))
        self.assertTrue(st.see(frame(notice=True), 1))
        self.assertTrue(st.see(frame(), 2))              # notice dismissed: still charged
        st.used(3)
        self.assertFalse(st.see(frame(notice=True), 4))  # notice still up after use: ignored
        self.assertTrue(st.see(frame(notice=True), 3 + ct.SuperState.RECHARGE_S))


class Abilities(unittest.TestCase):
    def test_super_rules(self):
        s = ct.should_super
        self.assertFalse(s(False, 5, True, 5, 0.1, 1))                     # not charged
        self.assertTrue(s(True, 2, False, 30, 1.0, 14))                    # crowd
        self.assertFalse(s(True, 1, False, 30, 1.0, 14))
        self.assertTrue(s(True, 1, True, 12.6, 1.0, 12.6))                 # turret in range
        self.assertFalse(s(True, 1, True, 40, 1.0, 40))
        self.assertTrue(s(True, 1, False, 30, 0.4, 11))                    # hurt, enemy close
        self.assertFalse(s(True, 1, False, 30, 0.4, 13))
        self.assertFalse(s(True, 1, False, 30, None, 5))

    def test_count_merges_one_enemy_seen_twice(self):
        me = (0, 0, 0)
        self.assertEqual(ct.count_near(me, [(5, 0, 0), (5.3, 0, 1.3), (-8, 0, 0), (40, 0, 0)], 15), 2)

    def test_grenade_window_and_cooldown(self):
        self.assertTrue(ct.should_grenade(10, 100, 0))
        self.assertFalse(ct.should_grenade(7.9, 100, 0))
        self.assertFalse(ct.should_grenade(25.1, 100, 0))
        self.assertFalse(ct.should_grenade(10, 110, 100))
        self.assertTrue(ct.should_grenade(10, 120, 100))

    def test_melee_and_uses(self):
        self.assertTrue(ct.should_melee(2.5))
        self.assertFalse(ct.should_melee(2.6))
        u = ct.Uses(); u.add('super'); u.add('melee'); u.add('melee')
        self.assertEqual(u.text(), 'super 1 grenade 0 melee 2')


class LineOfSight(unittest.TestCase):
    def test_evidence(self):
        self.assertTrue(ct.hit_evidence(True, False, False))
        self.assertTrue(ct.hit_evidence(None, True, False))
        self.assertTrue(ct.hit_evidence(False, False, True))
        self.assertFalse(ct.hit_evidence(None, False, False))
        self.assertFalse(ct.hit_evidence(False, False, False))

    def test_occluded_after_n_blind_passes_and_reset_by_evidence(self):
        los = ct.LineOfSight(passes=3)
        self.assertFalse(los.note('t', False, 0))
        self.assertFalse(los.note('t', False, 1))
        self.assertFalse(los.note('t', True, 2))
        self.assertFalse(los.note('t', False, 3))
        self.assertFalse(los.note('t', False, 4))
        self.assertTrue(los.note('t', False, 5))
        los.clear('t')
        self.assertFalse(los.occluded('t'))

    def test_strafe_alternates_within_range(self):
        got = [ct.strafe_ms(n) for n in range(6)]
        self.assertEqual([k for k, _ in got], ['A', 'D'] * 3)
        self.assertTrue(all(ct.STRAFE_MS[0] <= ms <= ct.STRAFE_MS[1] for _, ms in got))

    def test_pick_skips_blocked_and_prefers_recent_evidence(self):
        cands = [(5, 'a'), (9, 'b'), (30, 'c')]
        self.assertEqual(ct.pick_target(cands, {'a': 100}, {}, 50)[1], 'b')
        self.assertEqual(ct.pick_target(cands, {}, {'b': 45}, 50)[1], 'b')       # evidence within slack
        self.assertEqual(ct.pick_target(cands, {}, {'c': 45}, 50)[1], 'a')       # too far to prefer
        self.assertEqual(ct.pick_target(cands, {}, {'b': 10}, 50)[1], 'a')       # stale evidence
        self.assertIsNone(ct.pick_target(cands, {'a': 99, 'b': 99, 'c': 99}, {}, 50))


class Stationary(unittest.TestCase):
    def test_stationary_after_ten_seconds_still(self):
        t = ct.StationaryTracker()
        t.update('x', (0, 0, 0), 0)
        t.update('x', (0.2, 0, 0), 9)
        self.assertFalse(t.stationary('x', 9))
        t.update('x', (0.2, 0, 0), 10.5)
        self.assertTrue(t.stationary('x', 10.5))

    def test_movement_resets(self):
        t = ct.StationaryTracker()
        t.update('x', (0, 0, 0), 0)
        t.update('x', (1.0, 0, 0), 8)
        self.assertFalse(t.stationary('x', 12))
        self.assertFalse(t.stationary('unknown', 12))

    def test_actions(self):
        self.assertEqual(ct.stationary_action(12.6, False, 0), 'withdraw')
        self.assertEqual(ct.stationary_action(12.6, False, ct.STAT_MAX_WITHDRAWS), 'fire')
        self.assertEqual(ct.stationary_action(21, False, 0), 'fire')
        self.assertEqual(ct.stationary_action(21, True, 0), 'hide')

    def test_retreat_and_recovery(self):
        self.assertEqual(ct.retreat_threshold(0.55, True), 0.65)
        self.assertEqual(ct.retreat_threshold(0.55, False), 0.55)
        self.assertEqual(ct.retreat_threshold(0.8, True), 0.8)
        self.assertTrue(ct.recovered(None))
        self.assertTrue(ct.recovered(0.95))
        self.assertFalse(ct.recovered(0.4))


class FireFirst(unittest.TestCase):
    def test_point_blank_no_plates_under_damage_fires(self):
        # hr4: a Vandal 0.4 m away behind glass, no plates, health falling. Every state that could
        # make the fighter sidestep, withdraw or hide must still say fire.
        for stationary in (False, True):
            for occluded in (False, True):
                for just_fired in (False, True):
                    for w in (0, ct.STAT_MAX_WITHDRAWS):
                        self.assertEqual(ct.decide(0.4, stationary, True, occluded, just_fired, w), 'fire')
        self.assertEqual(ct.decide(4.9, True, True, True, False, 0), 'fire')

    def test_far_targets_keep_the_other_actions(self):
        self.assertEqual(ct.decide(12, True, False, False, False, 0), 'withdraw')
        self.assertEqual(ct.decide(12, True, True, False, False, 0), 'fire')       # under fire: shoot, not back off
        self.assertEqual(ct.decide(12, True, True, False, True, 0), 'hide')
        self.assertEqual(ct.decide(12, False, False, True, False, 0), 'sidestep')
        self.assertEqual(ct.decide(20, False, False, False, False, 0), 'fire')

    def test_fast_drop_and_retreat(self):
        hist = [(0.0, 1.0), (1.0, 0.8), (1.9, 0.6)]
        self.assertAlmostEqual(ct.health_drop(hist, 2.0), 0.4)
        self.assertTrue(ct.fast_drop(hist, 2.0))
        self.assertFalse(ct.fast_drop([(0.0, 1.0), (1.9, 0.9)], 2.0))
        self.assertFalse(ct.fast_drop([(0.0, 1.0)], 2.0))
        self.assertFalse(ct.fast_drop([(0.0, 1.0), (1.0, 0.5)], 5.0))               # too old
        self.assertEqual(ct.retreat_threshold(0.55, False, True), ct.FAST_RETREAT_AT)
        self.assertEqual(ct.retreat_threshold(0.55, False, False), 0.55)


if __name__ == '__main__':
    unittest.main()

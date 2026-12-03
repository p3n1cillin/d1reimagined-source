# SPDX-License-Identifier: GPL-2.0-or-later
"""The pure pursuit controller and the walking loop against the kinematic simulator (offline)."""
import math
import sys
import unittest
from pathlib import Path

LAB = Path(__file__).parents[1] / 'lab/tower-route'
sys.path.insert(0, str(LAB))
from bot import sim as S  # noqa: E402
from bot import steer, walk  # noqa: E402

SPRINT = S.SPRINT


def run(route, x=0.0, y=0.0, yaw=0.0, obstacles=(), max_s=60, **kw):
    sim = S.Sim(x, y, yaw, obstacles)
    io = S.SimIO(sim)
    res = walk.walk(route, io, io.send, max_s=max_s, **kw)
    return res, sim, io


def slow_seconds(sim, t_from, t_to, v=2.0):
    """Seconds below v m/s between t_from and t_to."""
    return sum(0.01 for t, _, _, _, _, sp in sim.log if t_from <= t <= t_to and sp < v)


def s_curve():
    return [(i * 2.5, 8 * math.sin(i * 2.5 / 12)) for i in range(40)]


class Geometry(unittest.TestCase):
    def test_smooth_cuts_corners_but_keeps_ends_jumps_and_narrow(self):
        raw = [steer.Wp(0, 0), steer.Wp(10, 0), steer.Wp(10, 10), steer.Wp(10, 20, None, True), steer.Wp(0, 20)]
        sm = steer.smooth(raw)
        self.assertEqual((sm[0].x, sm[0].y), (0, 0))
        self.assertEqual((sm[-1].x, sm[-1].y), (0, 20))
        self.assertTrue(any(p.jump and (p.x, p.y) == (10, 20) for p in sm))
        self.assertFalse(any((p.x, p.y) == (10, 0) for p in sm))      # the first corner was cut
        narrow = [steer.Wp(0, 0), steer.Wp(10, 0), steer.Wp(10, 10, None, False, True)]
        self.assertIn((10, 0), [(p.x, p.y) for p in steer.smooth(narrow)])

    def test_project_is_forward_windowed(self):
        p = steer.Path([steer.Wp(0, 0), steer.Wp(30, 0), steer.Wp(30, 1), steer.Wp(0, 1)])
        self.assertAlmostEqual(p.project(5, 0.5, 0.0), 5.0, places=3)
        self.assertGreater(p.project(5, 0.9, 0.0), 4.9)       # not the return leg 56 m on

    def test_bend_ahead(self):
        p = steer.Path([steer.Wp(0, 0), steer.Wp(10, 0), steer.Wp(10, 10)])
        self.assertAlmostEqual(p.max_bend(0, 5), 0, places=3)
        self.assertAlmostEqual(p.max_bend(5, 8), math.pi / 2, places=3)


class Routes(unittest.TestCase):
    def test_s_curve_fast_and_never_stops(self):
        res, sim, io = run(s_curve())
        self.assertEqual(res['end'], 'done', res)
        self.assertLess(res['time'], 1.3 * res['path_length'] / SPRINT, res)
        self.assertEqual(slow_seconds(sim, 1.0, res['time'] - 1.5), 0)

    def test_s_curve_with_one_tick_read_latency(self):
        sim = S.Sim(0, 0, 0, latency_s=steer.TICK)
        io = S.SimIO(sim)
        res = walk.walk(s_curve(), io, io.send)
        self.assertEqual(res['end'], 'done')
        self.assertLess(res['time'], 1.3 * res['path_length'] / SPRINT)

    def test_90_degree_corridor_between_walls(self):
        # a 6 m wide corridor east then north; the corner is flagged narrow so it is not cut
        walls = [S.Box(-5, -3.2, 46.2, -3.1), S.Box(-5, 3.1, 36.9, 3.2), S.Box(36.9, 3.1, 37.0, 60),
                 S.Box(43.1, -3.2, 43.2, 60)]
        route = [steer.Wp(0, 0), steer.Wp(40, 0, None, False, True), steer.Wp(40, 50, None, False, True)]
        res, sim, io = run(route, obstacles=walls)
        self.assertEqual(res['end'], 'done', res)
        self.assertLess(res['time'], 1.3 * res['path_length'] / SPRINT, res)
        self.assertLess(sim.blocked_s, 0.2)
        self.assertEqual(slow_seconds(sim, 1.0, res['time'] - 1.5), 0)

    def test_open_90_degree_corner_is_cut(self):
        res, sim, io = run([steer.Wp(0, 0), steer.Wp(30, 0), steer.Wp(30, 30)])
        self.assertEqual(res['end'], 'done')
        travelled = sum(math.dist(a[1:3], b[1:3]) for a, b in zip(sim.log[::10], sim.log[10::10]))
        self.assertLess(travelled, 60.0)
        self.assertLess(res['time'], 1.3 * 60 / SPRINT)

    def test_180_degree_start_turns_in_place_then_goes(self):
        # starts at x 20 facing -x; the route runs from 0 to 40, so the goal is behind
        res, sim, io = run([(20, 0), (40, 0)], x=20, y=0, yaw=math.pi)
        self.assertEqual(res['end'], 'done')
        self.assertLess(res['time'], math.pi / steer.YAW_RATE + 1.4 * 20 / SPRINT + 1.0)
        self.assertEqual(sim.blocked_s, 0.0)
        self.assertTrue(all(x >= 19.0 for _, x, *_ in sim.log))     # it did not walk away while turning

    def test_180_degree_start_on_a_long_route_is_not_stuck(self):
        res, sim, io = run([(0, 0), (60, 0)], x=30, y=0, yaw=math.pi)
        self.assertEqual(res['end'], 'done', res)

    def test_sprint_on_straights_and_dropped_before_a_sharp_corner(self):
        route = [steer.Wp(0, 0), steer.Wp(50, 0, None, False, True), steer.Wp(50, 50, None, False, True)]
        res, sim, io = run(route)
        self.assertEqual(res['end'], 'done', res)
        self.assertTrue([1 for t, n, d in io.sent if n == 'SPRINT' and d])
        straight = [sp for _, x, y, _, _, sp in sim.log if 30 < x < 40]
        self.assertGreater(max(straight), SPRINT - 0.3)
        corner = [sp for _, x, y, _, _, sp in sim.log if x > 47 and y < 4]
        self.assertTrue(corner and min(corner) < SPRINT - 1.0)

    def test_walk_only_never_taps_sprint(self):
        res, sim, io = run([(0, 0), (30, 0)], sprint=False)
        self.assertEqual(res['end'], 'done')
        self.assertFalse([1 for t, n, d in io.sent if n == 'SPRINT' and d])
        self.assertLess(max(row[5] for row in sim.log), S.WALK + 0.1)

    def test_report(self):
        res, _, _ = run([(0, 0), (30, 0), (30, 40)])
        self.assertAlmostEqual(res['path_length'], 70.0, places=3)
        self.assertGreater(res['avg_speed'], 5.0)


class Obstacles(unittest.TestCase):
    def test_flagged_jump_clears_a_crate(self):
        crate = [S.Box(20, -1, 21, 1, h=0.8)]
        route = [steer.Wp(0, 0), steer.Wp(18.5, 0, None, True), steer.Wp(40, 0)]
        res, sim, io = run(route, obstacles=crate, recover=False)
        self.assertEqual(res['end'], 'done', res)
        self.assertTrue([1 for t, n, d in io.sent if n == 'JUMP' and d])
        self.assertLess(sim.blocked_s, 0.3)

    def test_unflagged_crate_is_cleared_by_the_recovery_jump(self):
        crate = [S.Box(20, -30, 21, 30, h=0.8)]      # too wide to strafe round
        notes = []
        res, sim, io = run([(0, 0), (40, 0)], obstacles=crate, log=notes.append)
        self.assertEqual(res['end'], 'done', res)
        self.assertIn('jump', [n.split()[1].rstrip(':') for n in notes if n.startswith('recover:')])

    def test_stuck_runs_the_stages_in_order_then_reports_stuck(self):
        wall = [S.Box(20, -30, 21, 30, h=5)]
        notes = []
        res, sim, io = run([(0, 0), (40, 0)], obstacles=wall, log=notes.append)
        self.assertEqual(res['end'], 'stuck')
        stages = [n.split()[1].rstrip(':') for n in notes if n.startswith('recover:')]
        self.assertEqual(stages, ['backoff', 'strafe', 'jump', 'replan'])
        self.assertEqual(sim.keys, set())
        self.assertLess(res['time'], 15)

    def test_recovery_off_waits_the_give_up_time_before_stuck(self):
        # Without recovery a slow second is not stuck (a door opening, a hitch): it waits STUCK_GIVE_UP_S.
        wall = [S.Box(20, -30, 21, 30, h=5)]
        res, sim, io = run([(0, 0), (40, 0)], obstacles=wall, recover=False, max_s=90)
        self.assertEqual(res['end'], 'stuck')
        self.assertGreaterEqual(res['time'], steer.STUCK_GIVE_UP_S)
        self.assertLess(res['time'], steer.STUCK_GIVE_UP_S + 15)

    def test_recovery_off_does_not_call_a_short_hold_up_stuck(self):
        wall = [S.Box(20, -30, 21, 30, h=5)]
        res, sim, io = run([(0, 0), (40, 0)], obstacles=wall, recover=False, max_s=8)
        self.assertNotEqual(res['end'], 'stuck')


class Pure(unittest.TestCase):
    def test_step_is_deterministic(self):
        a, b = steer.Steerer([(0, 0), (30, 0)]), steer.Steerer([(0, 0), (30, 0)])
        for t in range(5):
            self.assertEqual(a.step(t * 0.07, 1 + t, 0.5, 0.0, 0.1), b.step(t * 0.07, 1 + t, 0.5, 0.0, 0.1))

    def test_turns_left_for_a_target_on_the_left(self):
        st = steer.Steerer([(0, 0), (0, 30)], smooth_path=False)
        cmd = st.step(0.0, 0, 0, 0, 0.0)       # facing +x, the path goes +y: error +90 deg
        self.assertGreater(cmd.turn, 0)
        self.assertNotIn('W', cmd.keys)        # over 70 deg: turn in place

    def test_small_error_holds_w_with_a_partial_duty(self):
        st = steer.Steerer([(0, 0), (30, 0)])
        cmd = st.step(0.0, 0, 0, 0, math.radians(10))
        self.assertIn('W', cmd.keys)
        self.assertLess(cmd.turn, 0)
        self.assertLess(abs(cmd.turn), 1)

    def test_step_up_by_z_fires_a_jump(self):
        st = steer.Steerer([(0, 0, 0.0), (10, 0, 0.0), (11, 0, 1.0), (30, 0, 1.0)], smooth_path=False)
        for k in range(60):
            x = 8.0 + k * 0.07 * 5
            if 'JUMP' in st.step(k * 0.07, x, 0, 0.0, 0.0).keys:
                self.assertGreater(x, 9.0)
                return
        self.fail('no jump before the step')


class Face(unittest.TestCase):
    def test_step_sign_and_tolerance(self):
        turn, err = walk.face_step(0, 0, 0.0, (0, 10))         # target to the left (CCW)
        self.assertGreater(turn, 0)
        self.assertAlmostEqual(err, 90, places=3)
        self.assertLess(walk.face_step(0, 0, 0.0, (0, -10))[0], 0)
        self.assertEqual(walk.face_step(0, 0, math.radians(85), (0, 10), tol_deg=12)[0], 0.0)
        self.assertEqual(walk.face_step(0, 0, 0.0, (10, 0))[0], 0.0)

    def face(self, yaw, target, **kw):
        sim = S.Sim(0.0, 0.0, yaw)
        io = S.SimIO(sim)
        return walk.face(target, io, io.send, **kw), sim, io

    def test_turns_in_place_to_the_bearing_without_movement_keys(self):
        for yaw in (math.radians(170), math.radians(-120), 0.3):
            r, sim, io = self.face(yaw, (0.0, 10.0))
            self.assertEqual(r['end'], 'faced', r)
            self.assertLessEqual(abs(r['yaw_err_deg']), walk.FACE_TOL_DEG)
            self.assertTrue({n for _, n, down in io.sent if down} <= {'J', 'L'}, io.sent)   # release_all lifts every key
            self.assertAlmostEqual((sim.x, sim.y), (0.0, 0.0), places=6)
            self.assertFalse(sim.keys)                         # every key released

    def test_already_facing_sends_nothing(self):
        r, sim, io = self.face(math.pi / 2, (0.0, 10.0))
        self.assertEqual((r['end'], r['ticks']), ('faced', 1))
        self.assertFalse([1 for _, _, down in io.sent if down], io.sent)

    def test_timeout_reports_the_error_and_releases_keys(self):
        r, sim, io = self.face(math.pi, (10.0, 0.0), max_s=0.1)
        self.assertEqual(r['end'], 'timeout')
        self.assertGreater(abs(r['yaw_err_deg']), walk.FACE_TOL_DEG)
        self.assertFalse(sim.keys)

    def test_parse_face(self):
        self.assertEqual(walk.parse_face('-12.5,3'), (-12.5, 3.0))
        with self.assertRaises(ValueError):
            walk.parse_face('1,2,3')


if __name__ == '__main__':
    unittest.main()

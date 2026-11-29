# SPDX-License-Identifier: GPL-2.0-or-later
import sys
import unittest
from pathlib import Path

LAB = Path(__file__).parents[1] / 'lab/tower-route'
sys.path.insert(0, str(LAB))
from bot import keys as K  # noqa: E402
from bot import sim as S  # noqa: E402
from bot import steer, walk  # noqa: E402


class Recorder:
    def __init__(self):
        self.calls = []

    def __call__(self, name, down):
        self.calls.append((name, down))


class Layer(unittest.TestCase):
    def test_diffs_against_held(self):
        r = Recorder()
        kl = K.KeyLayer(r)
        kl.apply({'W'})
        kl.apply({'W', 'J'})
        kl.apply({'W', 'J'})
        kl.apply({'W'})
        self.assertEqual(r.calls, [('W', True), ('J', True), ('J', False)])

    def test_releases_before_presses(self):
        r = Recorder()
        kl = K.KeyLayer(r)
        kl.apply({'J'})
        r.calls.clear()
        kl.apply({'L'})
        self.assertEqual(r.calls, [('J', False), ('L', True)])

    def test_unknown_key_rejected(self):
        with self.assertRaises(KeyError):
            K.KeyLayer(Recorder()).apply({'Q'})

    def test_release_all_sends_every_key_up(self):
        r = Recorder()
        kl = K.KeyLayer(r)
        kl.apply({'W', 'SPRINT'})
        kl.release_all()
        self.assertEqual({n for n, d in r.calls if not d}, set(K.VK))
        self.assertFalse(kl.held)

    def test_context_manager_releases_on_error(self):
        r = Recorder()
        with self.assertRaises(ValueError):
            with K.KeyLayer(r) as kl:
                kl.apply({'W'})
                raise ValueError('x')
        self.assertIn(('W', False), r.calls)

    def test_failed_press_not_marked_held_but_release_all_still_runs(self):
        r = Recorder()

        def send(name, down):
            if name == 'D' and down:
                raise RuntimeError('did not reach')
            r(name, down)
        kl = K.KeyLayer(send)
        with self.assertRaises(RuntimeError):
            kl.apply({'W', 'D'})
        self.assertEqual(kl.held, {'W'})
        kl.release_all()
        self.assertIn(('W', False), r.calls)


class Loop(unittest.TestCase):
    def test_never_holds_keys_after_exit(self):
        for max_s, end in ((0.5, 'timeout'), (60, 'done')):
            sim = S.Sim(0, 0, 0)
            io = S.SimIO(sim)
            r = walk.walk([(0, 0), (30, 0)], io, io.send, max_s=max_s)
            self.assertEqual(r['end'], end)
            self.assertEqual(sim.keys, set())

    def test_keys_released_when_the_read_fails(self):
        sim = S.Sim(0, 0, 0)
        io = S.SimIO(sim)
        n = [0]
        real = io.read

        def read():
            n[0] += 1
            if n[0] > 10:
                raise RuntimeError('unit changed')
            return real()
        io.read = read
        with self.assertRaises(RuntimeError):
            walk.walk([(0, 0), (60, 0)], io, io.send)
        self.assertEqual(sim.keys, set())

    def test_transient_read_gap_is_ridden_out(self):
        sim = S.Sim(0, 0, 0)
        io = S.SimIO(sim)
        n = [0]
        real = io.read

        def read():
            n[0] += 1
            if 5 <= n[0] < 9:
                raise RuntimeError('unavailable')
            return real()
        io.read = read
        self.assertEqual(walk.walk([(0, 0), (20, 0)], io, io.send)['end'], 'done')

    def test_no_tick_blocks_longer_than_one_and_a_half_ticks(self):
        sim = S.Sim(0, 0, 0)
        io = S.SimIO(sim, call_cost=0.004)
        r = walk.walk([(0, 0), (20, 0), (20, 20), (0, 25)], io, io.send)
        self.assertEqual(r['end'], 'done')
        self.assertLessEqual(r['max_tick_s'], 1.5 * steer.TICK)
        self.assertLessEqual(max(io.sleeps), 1.5 * steer.TICK)


class Parse(unittest.TestCase):
    def test_points(self):
        p = walk.parse_points('1,2;3,4,5,1;6,7,,0')
        self.assertEqual([(w.x, w.y, w.z, w.jump) for w in p],
                         [(1, 2, None, False), (3, 4, 5, True), (6, 7, None, False)])


if __name__ == '__main__':
    unittest.main()

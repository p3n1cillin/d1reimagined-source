# SPDX-License-Identifier: GPL-2.0-or-later
"""lab/tower-route/goal.py on synthetic status files and nav points only: no game is read."""
import importlib.util
import io
import json
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('goal_under_test', ROOT / 'lab/tower-route/goal.py')
G = importlib.util.module_from_spec(spec)
sys.modules['goal_under_test'] = G
spec.loader.exec_module(G)

REF = '0x80A1B2C3/0x2C/%d'
NAVS = [{'i': 0, 'position': [10.0, 20.0, 1.0], 'd2d': 50.0},
        {'i': 1, 'position': [100.0, 200.0, 5.0], 'd2d': 80.0},
        {'i': 2, 'position': [1.0, 2.0, 3.0], 'd2d': 1.5}]


def status(objs, cines=(), phase='p'):
    return {'schema': 1, 'phase': {'index': 0, 'name': phase}, 'objectives': objs,
            'cinematics': [{'row': 1, 'state': s} for s in cines]}


def obj(row, stage, n=1):
    return {'row': row, 'stage': stage, 'nav': None if n is None else REF % n}


class Load(unittest.TestCase):
    def write(self, text):
        d = tempfile.TemporaryDirectory(); self.addCleanup(d.cleanup)
        p = Path(d.name) / 's.json'; p.write_text(text, encoding='utf-8')
        return p

    def test_bad_inputs(self):
        self.assertIsNone(G.load_status(Path(tempfile.gettempdir()) / 'no-such-status.json'))
        self.assertIsNone(G.load_status(self.write('{"schema": 1, "objec')))
        self.assertIsNone(G.load_status(self.write('')))
        self.assertIsNone(G.load_status(self.write('[1]')))
        self.assertIsNone(G.load_status(self.write('{"schema": 2}')))

    def test_good(self):
        self.assertEqual(G.load_status(self.write('{"schema": 1}')), {'schema': 1})


class Ref(unittest.TestCase):
    def test_parse(self):
        self.assertEqual(G.parse_ref('0x80A1B2C3/0x2C/3'), (0x80A1B2C3, 0x2C, 3))
        for bad in (None, 5, '', '80A1B2C3/0x2C/3', '0x1/0x2C', '0x1/0x2C/-1', '0x1/0x2C/x', '0xZZ/0x2C/1',
                    '0x123456789/0x2C/1', '0x1/0x2C/1/2'):
            self.assertIsNone(G.parse_ref(bad), bad)

    def test_resolve(self):
        self.assertEqual(G.resolve_nav(REF % 1, NAVS), (100.0, 200.0, 5.0))
        self.assertIsNone(G.resolve_nav('0x80A1B2C3/0x2D/1', NAVS))
        self.assertIsNone(G.resolve_nav(REF % 9, NAVS))
        self.assertIsNone(G.resolve_nav('junk', NAVS))
        self.assertIsNone(G.resolve_nav(REF % 1, []))
        self.assertIsNone(G.resolve_nav(REF % 1, [{'i': 1, 'position': None}]))


class Choose(unittest.TestCase):
    def test_order(self):
        s = status([obj(1, 'complete'), obj(2, 'incoming', 0), obj(3, 'active', 1), obj(4, 'active', 2)])
        self.assertEqual(G.current_objective(s)['row'], 3)
        s = status([obj(1, 'complete'), obj(2, 'incoming', 0), obj(5, 'incoming', 1)])
        self.assertEqual(G.current_objective(s)['row'], 2)

    def test_skips_no_nav_and_done(self):
        s = status([obj(1, 'active', None), obj(2, 'failed'), obj(3, 'cleared'), obj(4, 'active', 2)])
        self.assertEqual(G.current_objective(s)['row'], 4)
        self.assertIsNone(G.current_objective(status([obj(1, 'complete')])))
        self.assertIsNone(G.current_objective(None))
        self.assertIsNone(G.current_objective({}))


class Decide(unittest.TestCase):
    def test_waits(self):
        self.assertEqual(G.decide(None, NAVS)[0], 'wait')
        self.assertEqual(G.decide(status([obj(1, 'active')], cines=['playing']), NAVS), ('skip', 'cinematic row playing'))
        self.assertEqual(G.decide(status([obj(1, 'complete')]), NAVS), ('wait', 'no objective'))

    def test_idle_cinematic_does_not_wait(self):
        self.assertEqual(G.decide(status([obj(7, 'active')], cines=['idle']), NAVS)[0], 'walk')

    def test_unresolved(self):
        self.assertEqual(G.decide(status([obj(1, 'active', 9)]), NAVS), ('unresolved', REF % 9))

    def test_walk_and_arrived(self):
        s = status([obj(7, 'active', 1)])
        self.assertEqual(G.decide(s, NAVS), ('walk', (100.0, 200.0, 5.0), 7))
        self.assertEqual(G.decide(status([obj(8, 'active', 2)]), NAVS), ('arrived', 8))   # d2d 1.5
        self.assertEqual(G.decide(s, NAVS, here=(100.0, 198.0, 0.0)), ('arrived', 7))
        self.assertEqual(G.decide(s, NAVS, here=(0.0, 0.0, 0.0))[0], 'walk')


class TablePrecedence(unittest.TestCase):
    def test_a_server_nav_ref_wins_over_a_table_only_objective_in_the_same_stage(self):
        table = {'0x11223344/1': {'volume_boxes': [[[1.0, 2.0, 3.0], [1.0, 1.0, 1.0]]], 'nav_pos': None}}
        st = {'objectives': [{'row': '0x11223344/0x20/1', 'stage': 'active', 'nav': None},
                             {'row': '0x11223344/0x20/2', 'stage': 'active', 'nav': '0x11223344/0x2C/5'}]}
        self.assertEqual(G.current_objective(st, table)['row'], '0x11223344/0x20/2')
        st['objectives'].pop()
        self.assertEqual(G.current_objective(st, table)['row'], '0x11223344/0x20/1')


class Cli(unittest.TestCase):
    def run_cli(self, st, extra=()):
        d = tempfile.TemporaryDirectory(); self.addCleanup(d.cleanup)
        p = Path(d.name) / 's.json'; p.write_text(json.dumps(st), encoding='utf-8')
        walks = []
        out = io.StringIO()
        with redirect_stdout(out):
            rc = G.main(['--status', str(p), '--navmesh', 'cache', '--once', *extra],
                        probe=lambda: NAVS, walk=lambda *a: walks.append(a) or 0, sleep=lambda s: None,
                        skip=lambda post: True)
        return rc, out.getvalue(), walks

    def test_dry_run_once(self):
        rc, out, walks = self.run_cli(status([obj(7, 'active', 1)], phase='go'), ['--dry-run'])
        self.assertEqual((rc, walks), (0, []))
        self.assertIn('phase=go objective=7/active ref=0x80A1B2C3/0x2C/1', out)
        self.assertIn('walk to (100.0, 200.0, 5.0) [dry-run]', out)

    def test_walk_once(self):
        rc, out, walks = self.run_cli(status([obj(7, 'active', 1)]), ['--post'])
        self.assertEqual(walks, [((100.0, 200.0, 5.0), 'cache', True)])
        self.assertIn('exit=0', out)

    def test_failing_walk_still_sleeps_between_passes(self):
        d = tempfile.TemporaryDirectory(); self.addCleanup(d.cleanup)
        p = Path(d.name) / 's.json'; p.write_text(json.dumps(status([obj(7, 'active', 1)])), encoding='utf-8')
        sleeps, walks = [], []
        clock = iter(range(0, 1000, 10))
        real = G.time.time
        G.time.time = lambda: float(next(clock))
        try:
            with redirect_stdout(io.StringIO()):
                G.main(['--status', str(p), '--navmesh', 'cache', '--max-s', '25'],
                       probe=lambda: NAVS, walk=lambda *a: walks.append(a) or 2, sleep=sleeps.append)
        finally:
            G.time.time = real
        self.assertGreaterEqual(len(walks), 2)
        self.assertEqual(len(sleeps), len(walks) - 1)

    def test_max_s_must_be_positive(self):
        for bad in ('0', '-1', 'nan'):
            with self.assertRaises(SystemExit), redirect_stdout(io.StringIO()),                     __import__('contextlib').redirect_stderr(io.StringIO()):
                G.main(['--status', 'x', '--navmesh', 'c', '--max-s', bad])

    def test_walk_argv_keeps_a_negative_x_as_the_target(self):
        seen = {}
        real = G.subprocess.run
        G.subprocess.run = lambda cmd, **kw: seen.setdefault('cmd', cmd) and type('R', (), {'returncode': 0})()
        try:
            G.run_walk((-12.5, 3.0, 0.0), 'cache', True)
        finally:
            G.subprocess.run = real
        self.assertEqual(seen['cmd'][-2:], ['--', '-12.50,3.00'])
        self.assertIn('--post', seen['cmd'])

    def test_a_phase_with_no_objective_walks_its_recorded_route_once(self):
        d = tempfile.TemporaryDirectory(); self.addCleanup(d.cleanup)
        routes = Path(d.name) / 'routes'; routes.mkdir()
        (routes / 'go.json').write_text('[[0, 0, 0], [1, 1, 0]]', encoding='utf-8')
        p = Path(d.name) / 's.json'; p.write_text(json.dumps(status([], phase='go')), encoding='utf-8')
        walked, clock = [], iter(range(0, 1000, 10))
        real = G.time.time
        G.time.time = lambda: float(next(clock))
        try:
            with redirect_stdout(io.StringIO()) as out:
                G.main(['--status', str(p), '--navmesh', 'c', '--routes', str(routes), '--max-s', '35'],
                       probe=lambda: NAVS, walk=lambda *a: 0, sleep=lambda s: None, skip=lambda post: True,
                       route=lambda path, post: walked.append(path.name) or 0)
        finally:
            G.time.time = real
        self.assertEqual(walked, ['go.json'])               # once, then it waits
        self.assertIn('route go.json exit=0', out.getvalue())
        self.assertIn('wait: no objective', out.getvalue())

    def test_a_failed_route_is_retried_then_given_up(self):
        d = tempfile.TemporaryDirectory(); self.addCleanup(d.cleanup)
        routes = Path(d.name) / 'routes'; routes.mkdir()
        (routes / 'go.json').write_text('[[0, 0, 0]]', encoding='utf-8')
        p = Path(d.name) / 's.json'; p.write_text(json.dumps(status([], phase='go')), encoding='utf-8')
        walked, clock = [], iter(range(0, 1000, 10))
        real = G.time.time
        G.time.time = lambda: float(next(clock))
        try:
            with redirect_stdout(io.StringIO()):
                G.main(['--status', str(p), '--navmesh', 'c', '--routes', str(routes), '--max-s', '95'],
                       probe=lambda: NAVS, walk=lambda *a: 0, sleep=lambda s: None, skip=lambda post: True,
                       route=lambda path, post: walked.append(1) or 2)
        finally:
            G.time.time = real
        self.assertEqual(len(walked), G.ROUTE_TRIES)

    def test_a_stale_cutscene_start_stops_being_skipped(self):
        d = tempfile.TemporaryDirectory(); self.addCleanup(d.cleanup)
        st = status([], phase='go'); st['last_incident'] = {'index': 2681, 'name': 'cinematic_started', 't_ms': 5}
        p = Path(d.name) / 's.json'; p.write_text(json.dumps(st), encoding='utf-8')
        skips, clock = [], iter(range(0, 10000, 10))
        real = G.time.time
        G.time.time = lambda: float(next(clock))
        try:
            with redirect_stdout(io.StringIO()) as out:
                G.main(['--status', str(p), '--navmesh', 'c', '--max-s', '400'],
                       probe=lambda: NAVS, walk=lambda *a: 0, sleep=lambda s: None,
                       skip=lambda post: skips.append(1) or True, route=lambda path, post: 0)
        finally:
            G.time.time = real
        self.assertEqual(len(skips), G.SKIP_MAX)
        self.assertIn('wait: no objective', out.getvalue())

    def test_wait_and_unresolved(self):
        _, out, walks = self.run_cli(status([obj(7, 'active', 1)], cines=['playing']))
        self.assertIn('skip: cinematic row playing', out); self.assertEqual(walks, [])
        _, out, _ = self.run_cli(status([obj(7, 'active', 9)]))
        self.assertIn('unresolved', out)


TROW = '0x0000ABCD/0x20/%d'
TABLE = {'0x0000abcd/4': {'volume_boxes': [None, [[100.0, 50.0, 10.0], [5.0, 4.0, 1.0]]], 'nav_pos': [90.0, 40.0, 9.0]},
         '0x0000abcd/5': {'volume_boxes': [], 'nav_pos': [7.0, 8.0, 9.0]},
         '0x0000abcd/6': {'volume_boxes': [], 'nav_pos': None}}


def tobj(n, stage='active', nav=None):
    return {'row': TROW % n, 'stage': stage, 'nav': nav}


class Table(unittest.TestCase):
    def test_load(self):
        d = tempfile.TemporaryDirectory(); self.addCleanup(d.cleanup)
        p = Path(d.name) / 't.json'
        p.write_text(json.dumps({'0x0000ABCD/4': {'nav_pos': [1, 2, 3]}, 'x': 5}), encoding='utf-8')
        self.assertEqual(G.load_objectives(p), {'0x0000abcd/4': {'nav_pos': [1, 2, 3]}})   # keys fold to lower case
        self.assertIsNone(G.load_objectives(Path(d.name) / 'none.json'))
        p.write_text('[1]', encoding='utf-8'); self.assertIsNone(G.load_objectives(p))
        p.write_text('{"a', encoding='utf-8'); self.assertIsNone(G.load_objectives(p))

    def test_entry_and_target(self):
        self.assertIs(G.table_entry(TABLE, '0x0000abcd/0x20/4'), TABLE['0x0000abcd/4'])    # case-insensitive
        self.assertIsNone(G.table_entry(TABLE, TROW % 99))
        self.assertIsNone(G.table_entry(TABLE, 7))
        self.assertEqual(G.table_target(TABLE['0x0000abcd/4']), (((100.0, 50.0, 10.0), (5.0, 4.0, 1.0)), (90.0, 40.0, 9.0)))
        self.assertEqual(G.table_target(None), (None, None))

    def test_box_arrival(self):
        box = ((100.0, 50.0, 10.0), (5.0, 4.0, 1.0))
        self.assertTrue(G.in_box((104.0, 53.0, 10.0), box))
        self.assertTrue(G.in_box((104.0, 53.0, 11.9), box))        # z: the 2 m minimum beats the 1 m half extent
        self.assertFalse(G.in_box((104.0, 53.0, 12.5), box))
        self.assertFalse(G.in_box((106.0, 50.0, 10.0), box))
        self.assertFalse(G.in_box((100.0, 55.0, 10.0), box))
        self.assertTrue(G.in_box((100.0, 50.0), box))               # no z: planar only

    def test_choice_needs_a_position_from_server_or_table(self):
        s = status([tobj(6), tobj(4)])
        self.assertEqual(G.current_objective(s, TABLE)['row'], TROW % 4)
        self.assertIsNone(G.current_objective(s))                   # no table: as before
        self.assertIsNone(G.current_objective(status([tobj(6)]), TABLE))

    def test_decide_prefers_volume_then_nav_point(self):
        self.assertEqual(G.decide(status([tobj(4)]), NAVS, table=TABLE), ('walk', (100.0, 50.0, 10.0), TROW % 4, 'table'))
        self.assertEqual(G.decide(status([tobj(5)]), NAVS, table=TABLE), ('walk', (7.0, 8.0, 9.0), TROW % 5, 'table'))

    def test_decide_arrival(self):
        s = status([tobj(4)])
        self.assertEqual(G.decide(s, NAVS, here=(101.0, 51.0, 10.5), table=TABLE), ('arrived', TROW % 4))
        self.assertEqual(G.decide(s, NAVS, here=(90.5, 40.5, 0.0), table=TABLE), ('arrived', TROW % 4))   # at the nav point
        self.assertEqual(G.decide(s, NAVS, here=(0.0, 0.0, 0.0), table=TABLE)[0], 'walk')

    def test_a_server_nav_ref_still_wins(self):
        s = status([dict(tobj(4), nav=REF % 1)])
        self.assertEqual(G.decide(s, NAVS, table=TABLE), ('walk', (100.0, 200.0, 5.0), TROW % 4))


class TableCli(unittest.TestCase):
    def run_cli(self, st, extra=(), walk_code=0, here=(0.0, 0.0, 0.0), routes=None):
        d = tempfile.TemporaryDirectory(); self.addCleanup(d.cleanup)
        p = Path(d.name) / 's.json'; p.write_text(json.dumps(st), encoding='utf-8')
        t = Path(d.name) / 't.json'; t.write_text(json.dumps(TABLE), encoding='utf-8')
        walks, routed = [], []
        out = io.StringIO()
        argv = ['--status', str(p), '--navmesh', 'cache', '--once', '--objectives', str(t), *extra]
        if routes:
            r = Path(d.name) / 'routes'; r.mkdir(); (r / 'go.json').write_text('[[0, 0, 0]]', encoding='utf-8')
            argv += ['--routes', str(r)]
        with redirect_stdout(out):
            G.main(argv, probe=lambda: [], walk=lambda *a: walks.append(a) or walk_code, sleep=lambda s: None,
                   skip=lambda post: True, route=lambda path, post: routed.append(path.name) or 0, here=lambda: here)
        return out.getvalue(), walks, routed

    def test_dry_run_walks_to_the_volume_centre(self):
        out, walks, _ = self.run_cli(status([tobj(4)], phase='go'), ['--dry-run'])
        self.assertEqual(walks, [])
        self.assertIn('walk to (100.0, 50.0, 10.0) [dry-run]', out)

    def test_walk_goes_to_nav_py_and_arrival_stops_it(self):
        _, walks, _ = self.run_cli(status([tobj(4)]))
        self.assertEqual(walks, [((100.0, 50.0, 10.0), 'cache', False)])
        out, walks, _ = self.run_cli(status([tobj(4)]), here=(100.0, 50.0, 10.0))
        self.assertEqual(walks, []); self.assertIn('arrived', out)

    def test_no_route_falls_back_to_the_phase_route(self):
        out, walks, routed = self.run_cli(status([tobj(4)], phase='go'), walk_code=1, routes=True)
        self.assertEqual((len(walks), routed), (1, ['go.json']))
        self.assertIn('falling back to the phase route', out)
        _, walks, routed = self.run_cli(status([tobj(4)], phase='go'), walk_code=1)    # no routes folder: nothing to fall back to
        self.assertEqual((len(walks), routed), (1, []))

    def test_unreadable_table_is_a_usage_error(self):
        with self.assertRaises(SystemExit), __import__('contextlib').redirect_stderr(io.StringIO()):
            G.main(['--status', 'x', '--navmesh', 'c', '--objectives', 'no-such-table.json'])


if __name__ == '__main__':
    unittest.main()

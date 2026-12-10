# SPDX-License-Identifier: GPL-2.0-or-later
"""tools/playtrace on synthetic traces built here (no real trace is ever in the repository)."""
import contextlib
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).parents[1]
sys.path.insert(0, str(ROOT))

from tools.playtrace import analysis, cli, reader   # noqa: E402

HEADER = ['# d1-playtrace 1', '# start_utc 2026-12-10T11:20:23.417Z', '# build 56578.17.04.12.1251',
          '# emulator abc1234', '# rate_hz 30',
          'H t frame ft btn lx ly rx ry l2 r2 act mdx mdy x y z yaw']


def S(t, pos=None, yaw='0.0000', ft='-', btn=0, sticks=(128, 128, 128, 128), act=0, mdx=0, mdy=0):
    x, y, z = ('-', '-', '-') if pos is None else ('%.3f' % v for v in pos)
    if pos is None:
        yaw = '-'
    return 'S %d %d %s %x %d %d %d %d 0 0 %x %d %d %s %s %s %s' % (
        t, t // 33, ft, btn, *sticks, act, mdx, mdy, x, y, z, yaw)


def walk(t0, t1, step_ms=100, x0=0.0, speed=1.0, **kw):
    """Samples walking along +x at `speed` m/s."""
    return [S(t, (x0 + speed * (t - t0) / 1000.0, 0.0, 5.0), **kw) for t in range(t0, t1, step_ms)]


def segmented(durations, speed=1.0):
    """A trace with states s0, s1, ... lasting the given seconds each, then a clean stop."""
    lines, t = list(HEADER), 0
    for i, d in enumerate(durations):
        lines.append('E %d state s%d' % (t, i))
        lines += walk(t, t + int(d * 1000), x0=0.0, speed=speed)
        t += int(d * 1000)
    lines.append('E %d stop clean' % t)
    return lines


class Base(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.n = 0

    def write(self, lines, name=None, end='\n'):
        self.n += 1
        p = Path(self._tmp.name) / (name or 'run%d.txt' % self.n)
        p.write_text('\n'.join(lines) + end, encoding='utf-8', newline='\n')
        return p


class ReaderTests(Base):
    def test_header_and_fields(self):
        p = self.write(HEADER + [S(0, (1.5, -2.25, 3.0), yaw='1.5708', ft='16.7', btn=0x1f, act=0xa, mdx=-3, mdy=4),
                                 'E 5 start', 'E 6 stop clean'])
        info, samples, events = reader.read_trace(p)
        self.assertEqual(info.header['d1-playtrace'], '1')
        self.assertEqual(info.header['build'], '56578.17.04.12.1251')
        self.assertEqual(info.header['emulator'], 'abc1234')
        self.assertEqual(info.header['rate_hz'], '30')
        self.assertEqual(info.columns[0], 't')
        self.assertEqual(len(info.columns), 17)
        s = samples[0]
        self.assertEqual((s.x, s.y, s.z, s.yaw, s.ft), (1.5, -2.25, 3.0, 1.5708, 16.7))
        self.assertEqual((s.btn, s.act, s.mdx, s.mdy), (0x1f, 0xa, -3, 4))
        self.assertEqual([e.kind for e in events], ['start', 'stop'])
        self.assertEqual(events[1].text, 'clean')
        self.assertFalse(info.truncated)

    def test_dash_fields_are_none(self):
        p = self.write(HEADER + [S(0, None)])
        _, samples, _ = reader.read_trace(p)
        s = samples[0]
        self.assertEqual((s.x, s.y, s.z, s.yaw, s.ft), (None, None, None, None, None))

    def test_unknown_lines_ignored(self):
        p = self.write(HEADER + ['# future_key some value', 'E 1 hologram on 7', 'Q 1 2 3', S(2, (0, 0, 0))])
        info, samples, events = reader.read_trace(p)
        self.assertEqual(info.header['future_key'], 'some value')
        self.assertEqual(len(samples), 1)
        self.assertEqual(events[0].kind, 'hologram')    # kept as an event; analysis ignores the kind
        self.assertEqual(info.bad_lines, 0)
        summary = analysis.summarize(p)
        self.assertEqual(summary['samples'], 1)

    def test_truncated_last_line(self):
        full = S(200, (3, 0, 0))
        p = self.write(HEADER + [S(100, (1, 0, 0)), full[:len(full) - 9]], end='')
        info, samples, _ = reader.read_trace(p)
        self.assertTrue(info.truncated)
        self.assertEqual(len(samples), 1)
        s = analysis.summarize(p)
        self.assertTrue(s['truncated'])
        self.assertIn('truncated', s['ended'])

    def test_last_line_without_newline_but_cut_inside_a_field_is_dropped(self):
        # 17 fields present, last one cut short: parses, yet must not be trusted
        p = self.write(HEADER + [S(100, (1, 0, 0)), S(200, (2, 0, 0), yaw='1.2345')[:-2]], end='')
        info, samples, _ = reader.read_trace(p)
        self.assertTrue(info.truncated)
        self.assertEqual(len(samples), 1)

    def test_stop_without_newline_is_kept(self):
        p = self.write(HEADER + [S(100, (1, 0, 0)), 'E 200 stop cap'], end='')
        info, _, events = reader.read_trace(p)
        self.assertFalse(info.truncated)
        self.assertEqual(events[-1].text, 'cap')
        self.assertEqual(analysis.summarize(p)['ended'], 'stop cap')

    def test_bad_middle_line_counted(self):
        p = self.write(HEADER + ['S 1 2 oops', S(100, (1, 0, 0))])
        info, samples, _ = reader.read_trace(p)
        self.assertEqual(info.bad_lines, 1)
        self.assertEqual(len(samples), 1)

    def test_rejects_other_files(self):
        with self.assertRaises(reader.TraceError):
            reader.read_trace(self.write(['hello']))
        with self.assertRaises(reader.TraceError):
            reader.read_trace(self.write(['# d1-playtrace 2']))


class SummaryTests(Base):
    def test_segments_distance_and_end(self):
        s = analysis.summarize(self.write(segmented([10, 20])))
        self.assertEqual([g['name'] for g in s['segments']], ['s0', 's1'])
        self.assertAlmostEqual(s['segments'][0]['time_s'], 10.0)
        self.assertAlmostEqual(s['segments'][1]['time_s'], 20.0)
        self.assertAlmostEqual(s['segments'][0]['distance_m'], 9.9, places=1)
        self.assertEqual(s['ended'], 'stop clean')
        self.assertAlmostEqual(s['effective_rate_hz'], 10.0, places=1)
        self.assertEqual([x['name'] for x in s['states']], ['s0', 's1'])

    def test_no_states_is_one_segment(self):
        s = analysis.summarize(self.write(HEADER + walk(0, 1000)))
        self.assertEqual([g['name'] for g in s['segments']], ['(all)'])
        self.assertEqual(s['ended'], 'no stop record')

    def test_teleport_jump_excluded_and_counted(self):
        lines = HEADER + walk(0, 1000) + [S(1000, (500.0, 0.0, 5.0))] + walk(1100, 2000, x0=500.0)
        s = analysis.summarize(self.write(lines))
        self.assertEqual(s['jumps'], 1)
        self.assertLess(s['distance_m'], 20.0)    # the 500 m step is not walked distance
        # an explicit teleport event is excluded even when the step is small
        lines = HEADER + walk(0, 1000) + ['E 1000 teleport 10 0 5'] + [S(1000, (30.0, 0.0, 5.0))] + \
            walk(1100, 2000, x0=30.0)
        s = analysis.summarize(self.write(lines))
        self.assertEqual(s['teleports'], 1)
        self.assertEqual(s['jumps'], 0)
        self.assertLess(s['distance_m'], 4.0)

    def test_hitches_shaders_crash(self):
        lines = HEADER + [S(0, (0, 0, 0), ft='150.0'), S(100, (0, 0, 0), ft='20.0'),
                          'E 150 gap 800', 'E 160 shader 75 deadbeef', 'E 170 shader 10 cafe',
                          'E 200 crash c0000005 module+0x1000', 'E 201 stop crash']
        s = analysis.summarize(self.write(lines))
        self.assertEqual(s['hitches']['gap_events'], 1)
        self.assertEqual(s['hitches']['gap_ms'], 800)
        self.assertEqual(s['hitches']['ft_over_100_ms'], 1)
        self.assertEqual(s['shaders_over_50_ms']['count'], 1)
        self.assertEqual(s['shaders_over_50_ms']['first'][0]['hash'], 'deadbeef')
        self.assertEqual(s['crash'], ['c0000005 module+0x1000'])
        self.assertEqual(s['ended'], 'stop crash')

    def test_input_mix(self):
        pad = self.write(HEADER + walk(0, 1000, sticks=(128, 200, 128, 128)))
        kbm = self.write(HEADER + walk(0, 1000, act=3, mdx=5))
        mix = self.write(HEADER + walk(0, 1000, sticks=(128, 200, 128, 128)) + walk(1000, 2000, act=3))
        self.assertEqual(analysis.summarize(pad)['input']['class'], 'pad')
        self.assertEqual(analysis.summarize(kbm)['input']['class'], 'kbm')
        self.assertEqual(analysis.summarize(mix)['input']['class'], 'mixed')
        quiet = self.write(HEADER + walk(0, 500, sticks=(140, 128, 128, 128)))   # within 20 of centre
        self.assertEqual(analysis.summarize(quiet)['input']['class'], 'none')


class WaypointTests(Base):
    def test_thinning(self):
        p = self.write(HEADER + walk(0, 10000, speed=1.0))    # 1 m/s, a sample every 0.1 m
        pts = list(analysis.waypoints(p, 2.0))
        self.assertGreaterEqual(len(pts), 4)
        self.assertLessEqual(len(pts), 6)
        for a, b in zip(pts, pts[1:]):
            self.assertGreaterEqual(abs(b['x'] - a['x']), 2.0 - 1e-6)
        self.assertEqual(pts[0]['t_ms'], 0)
        self.assertEqual({q['route'] for q in pts}, {0})

    def test_gap_splits_route(self):
        lines = HEADER + walk(0, 3000) + [S(t, None) for t in range(3000, 4000, 100)] + walk(4000, 7000, x0=3.0)
        pts = list(analysis.waypoints(self.write(lines), 1.0))
        self.assertEqual({q['route'] for q in pts}, {0, 1})
        first_of_second = [q for q in pts if q['route'] == 1][0]
        self.assertEqual(first_of_second['t_ms'], 4000)

    def test_segment_filter(self):
        p = self.write(segmented([5, 5, 5]))
        by_name = list(analysis.waypoints(p, 1.0, 's1'))
        by_index = list(analysis.waypoints(p, 1.0, '1'))
        self.assertEqual(by_name, by_index)
        self.assertTrue(all(5000 <= q['t_ms'] < 10000 for q in by_name))
        with self.assertRaises(ValueError):
            list(analysis.waypoints(p, 1.0, 'nope'))


class CompareTests(Base):
    def test_simple_labels(self):
        a = analysis.summarize(self.write(segmented([10, 10], speed=1), 'a.txt'))
        b = analysis.summarize(self.write(segmented([20, 20]), 'b.txt'))
        c = analysis.summarize(self.write(segmented([10.5, 10.5]), 'c.txt'))
        r = analysis.compare([a, b, c])
        lab = r['segments'][0]['labels']
        self.assertEqual([lab[k] for k in r['runs']], ['best', 'slow', 'fast'])
        self.assertEqual([r['overall']['labels'][k] for k in r['runs']], ['best', 'slow', 'fast'])
        self.assertEqual([r['overall']['rank'][k] for k in r['runs']], [1, 3, 2])

    def test_mixed(self):
        a = analysis.summarize(self.write(segmented([10, 30]), 'a.txt'))     # best s0, slow s1
        b = analysis.summarize(self.write(segmented([20, 10]), 'b.txt'))     # slow s0, best s1
        c = analysis.summarize(self.write(segmented([10.5, 10.5]), 'c.txt'))
        r = analysis.compare([a, b, c])
        ov = r['overall']['labels']
        ra, rb, rc = r['runs']
        self.assertEqual(ov[ra], 'mixed')
        self.assertEqual(ov[rb], 'mixed')
        self.assertEqual(ov[rc], 'best')    # least total time, never best-and-slow
        self.assertEqual(r['segments'][0]['labels'][ra], 'best')
        self.assertEqual(r['segments'][1]['labels'][ra], 'slow')

    def test_only_common_segments(self):
        a = analysis.summarize(self.write(segmented([10, 10, 10]), 'a.txt'))
        b = analysis.summarize(self.write(segmented([12, 12]), 'b.txt'))
        r = analysis.compare([a, b])
        self.assertEqual([x['segment'] for x in r['segments']], ['s0', 's1'])
        self.assertEqual(r['not_common'], ['s2#1'])


class CliTests(Base):
    def run_cli(self, *argv):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = cli.main(list(argv))
        return code, out.getvalue()

    def test_summary_text_and_json(self):
        p = str(self.write(segmented([4, 6])))
        code, out = self.run_cli('summary', p)
        self.assertEqual(code, 0)
        self.assertIn('stop clean', out)
        self.assertIn('s1', out)
        code, out = self.run_cli('summary', p, '--json')
        self.assertEqual(json.loads(out)['samples'], 100)

    def test_waypoints_tsv_and_compare(self):
        p = str(self.write(segmented([4, 6])))
        q = str(self.write(segmented([5, 5])))
        code, out = self.run_cli('waypoints', p, '--min-dist', '1.5')
        self.assertEqual(out.splitlines()[0].split('\t')[:5], ['x', 'y', 'z', 'yaw', 't'])
        code, out = self.run_cli('compare', p, q)
        self.assertEqual(code, 0)
        self.assertIn('OVERALL', out)
        code, out = self.run_cli('compare', p, q, '--json')
        self.assertEqual(len(json.loads(out)['segments']), 2)

    def test_module_entry_point(self):
        p = self.write(segmented([2, 2]))
        r = subprocess.run([sys.executable, '-m', 'tools.playtrace', 'summary', str(p)], cwd=str(ROOT),
                           stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=60)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn('stop clean', r.stdout)

    def test_bad_file_exit_code(self):
        buf = io.StringIO()
        with contextlib.redirect_stderr(buf):
            code, _ = self.run_cli('summary', str(self.write(['nope'])))
        self.assertEqual(code, 2)

def with_states(names_secs):
    """A trace with the given (state, seconds) sequence."""
    lines, t = list(HEADER), 0
    for name, d in names_secs:
        lines.append('E %d state %s' % (t, name))
        lines += walk(t, t + int(d * 1000))
        t += int(d * 1000)
    lines.append('E %d stop clean' % t)
    return lines


class ReviewFixTests(Base):
    def test_overall_uses_in_world_only(self):
        # run a loses 100 s in Orbit but walks faster in the world; b is the other way round
        a = analysis.summarize(self.write(with_states([('setup:orbit', 150), ('activity:in_world', 10)]), 'a.txt'))
        b = analysis.summarize(self.write(with_states([('setup:orbit', 50), ('activity:in_world', 20)]), 'b.txt'))
        r = analysis.compare([a, b])
        ra, rb = r['runs']
        self.assertIn('activity:in_world', r['overall']['scope'])
        self.assertEqual(r['overall']['times_s'][ra], 10.0)
        self.assertEqual(r['overall']['labels'][ra], 'best')
        self.assertEqual(r['overall']['rank'], {ra: 1, rb: 2})
        self.assertEqual(r['segments'][0]['labels'][ra], 'slow')    # per-segment labels unchanged
        self.assertFalse(r['segments'][0]['in_overall'])
        r = analysis.compare([a, b], all_segments=True)
        self.assertEqual(r['overall']['times_s'][ra], 160.0)
        self.assertEqual(r['overall']['rank'], {ra: 2, rb: 1})
        self.assertIn('--all-segments', r['overall']['scope'])

    def test_overall_falls_back_and_says_so(self):
        a = analysis.summarize(self.write(segmented([10, 10]), 'a.txt'))
        b = analysis.summarize(self.write(segmented([20, 20]), 'b.txt'))
        r = analysis.compare([a, b])
        self.assertIn('no common', r['overall']['scope'])
        self.assertEqual(r['overall']['times_s'][r['runs'][0]], 20.0)

    def test_in_world_matched_by_occurrence(self):
        a = analysis.summarize(self.write(with_states(
            [('activity:in_world', 5), ('setup:orbit', 5), ('activity:in_world', 5)]), 'a.txt'))
        b = analysis.summarize(self.write(with_states([('activity:in_world', 7)]), 'b.txt'))
        r = analysis.compare([a, b])
        self.assertEqual([x['segment'] for x in r['segments']], ['activity:in_world'])
        self.assertEqual(r['overall']['times_s'][r['runs'][0]], 5.0)
        self.assertEqual(r['not_common'], ['activity:in_world#2', 'setup:orbit#1'])

    def test_cli_all_segments_flag(self):
        p = str(self.write(with_states([('setup:orbit', 5), ('activity:in_world', 5)])))
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            cli.main(['compare', p, p, '--all-segments', '--json'])
        self.assertIn('--all-segments', json.loads(out.getvalue())['overall']['scope'])

    def test_bom_is_read(self):
        p = Path(self._tmp.name) / 'bom.txt'
        p.write_bytes(b'\xef\xbb\xbf' + '\n'.join(HEADER + [S(0, (1, 2, 3))]).encode() + b'\n')
        info, samples, _ = reader.read_trace(p)
        self.assertEqual(info.header['d1-playtrace'], '1')
        self.assertEqual(len(samples), 1)

    def test_time_going_backwards(self):
        lines = HEADER + walk(0, 5000) + walk(1000, 3000)    # t jumps back 4 s at one line
        s = analysis.summarize(self.write(lines))
        self.assertEqual(s['t_backwards'], 1)
        self.assertEqual(s['t_backwards_first_line'], len(HEADER) + 50 + 1)
        self.assertAlmostEqual(s['duration_s'], 2.9, places=1)   # last t (2.9 s), not the running max
        small = analysis.summarize(self.write(HEADER + [S(2000, (0, 0, 0)), S(1500, (0, 0, 0))]))
        self.assertEqual(small['t_backwards'], 0)    # within 1000 ms is not counted

    def test_equal_totals_share_a_rank(self):
        a = analysis.summarize(self.write(segmented([10, 10]), 'a.txt'))
        b = analysis.summarize(self.write(segmented([10, 10]), 'b.txt'))
        c = analysis.summarize(self.write(segmented([30, 30]), 'c.txt'))
        r = analysis.compare([a, b, c])
        self.assertEqual(sorted(r['overall']['rank'].values()), [1, 1, 3])


if __name__ == '__main__':
    unittest.main()

# SPDX-License-Identifier: GPL-2.0-or-later
"""Command line: python -m tools.playtrace summary|waypoints|compare ..."""
import argparse
import json
import sys

from . import analysis
from .reader import TraceError


def _dump(obj):
    print(json.dumps(obj, indent=2))


def _fmt_s(v):
    return '%.1fs' % v


def cmd_summary(args) -> int:
    s = analysis.summarize(args.file)
    if args.json:
        _dump(s)
        return 0
    h = s['header']
    print('file       %s' % s['file'])
    print('build      %s   emulator %s   start %s' % (h.get('build', '?'), h.get('emulator', '?'),
                                                    h.get('start_utc', '?')))
    print('duration   %s   samples %d   rate %s Hz (header %s)' % (
        _fmt_s(s['duration_s']), s['samples'], s['effective_rate_hz'], h.get('rate_hz', '?')))
    print('ended      %s' % s['ended'])
    if s['bad_lines']:
        print('bad lines  %d  %s' % (s['bad_lines'], '; '.join(s['bad_examples'])))
    if s['crash']:
        for c in s['crash']:
            print('CRASH      %s' % c)
    if s['t_backwards']:
        print('clock      t went backwards %d time(s), first at line %d' % (s['t_backwards'], s['t_backwards_first_line']))
    print('distance   %.1f m   jumps over %d m: %d   teleports: %d   unreadable samples: %d' % (
        s['distance_m'], analysis.JUMP_M, s['jumps'], s['teleports'], s['unreadable_samples']))
    print('segments')
    print('  %3s  %-30s %9s %9s %10s %6s %5s' % ('#', 'state', 'start', 'time', 'distance', 'jumps', 'tele'))
    for g in s['segments']:
        print('  %3d  %-30s %9s %9s %9.1fm %6d %5d' % (
            g['index'], g['name'][:30], _fmt_s(g['start_ms'] / 1000.0), _fmt_s(g['time_s']),
            g['distance_m'], g['jumps'], g['teleports']))
    hi = s['hitches']
    print('hitches    gap events %d (%d ms), frames over %d ms: %d, longest frame %.1f ms' % (
        hi['gap_events'], hi['gap_ms'], analysis.HITCH_FT_MS, hi['ft_over_%d_ms' % analysis.HITCH_FT_MS],
        hi['ft_max_ms']))
    sh = s['shaders_over_%d_ms' % analysis.SHADER_MS]
    print('shaders    %d over %d ms%s' % (sh['count'], analysis.SHADER_MS,
                                         ''.join('\n  t=%s %s ms %s' % (_fmt_s(x['t_ms'] / 1000.0), x['ms'], x['hash'])
                                                 for x in sh['first'])))
    i = s['input']
    print('input      %s   (pad only %.0f%%, pc only %.0f%%, both %.0f%%, idle %.0f%%)' % (
        i['class'], 100 * i['pad_only'], 100 * i['pc_only'], 100 * i['both'], 100 * i['idle']))
    return 0


def cmd_waypoints(args) -> int:
    pts = list(analysis.waypoints(args.file, args.min_dist, args.segment))
    if args.json:
        _dump(pts)
        return 0
    print('x\ty\tz\tyaw\tt\troute')
    for p in pts:
        yaw = '-' if p['yaw'] is None else '%.4f' % p['yaw']
        print('%.3f\t%.3f\t%.3f\t%s\t%d\t%d' % (p['x'], p['y'], p['z'], yaw, p['t_ms'], p['route']))
    return 0


def cmd_compare(args) -> int:
    c = analysis.compare([analysis.summarize(f) for f in args.files], args.all_segments)
    if args.json:
        _dump(c)
        return 0
    runs = c['runs']
    if not c['segments']:
        print('no segments in common (state sequences differ)')
        return 1
    w = max(len(r) for r in runs)
    print('  '.join(['%-28s' % 'segment'] + ['%-*s' % (max(w, 16), r) for r in runs]))
    for row in c['segments']:
        print('  '.join(['%-28s' % row['segment'][:28]] + [
            '%-*s' % (max(w, 16), '%s %s' % (_fmt_s(row['times_s'][r]), row['labels'][r])) for r in runs]))
    o = c['overall']
    print('  '.join(['%-28s' % 'OVERALL'] + [
        '%-*s' % (max(w, 16), '%s %s #%d' % (_fmt_s(o['times_s'][r]), o['labels'].get(r, '?'), o['rank'][r]))
        for r in runs]))
    print('overall scope: %s' % o['scope'])
    if c['not_common']:
        print('not in every run: ' + ', '.join(c['not_common']))
    return 0


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog='playtrace', description='Read d1-playtrace v1 files.')
    sub = p.add_subparsers(dest='cmd', required=True)
    s = sub.add_parser('summary', help='validated summary of one trace')
    s.add_argument('file')
    s.add_argument('--json', action='store_true')
    s.set_defaults(fn=cmd_summary)
    w = sub.add_parser('waypoints', help='thinned route points as TSV (x y z yaw t route)')
    w.add_argument('file')
    w.add_argument('--min-dist', type=float, default=2.0, help='metres between kept points')
    w.add_argument('--segment', help='state name or 0-based segment index')
    w.add_argument('--json', action='store_true')
    w.set_defaults(fn=cmd_waypoints)
    c = sub.add_parser('compare', help='label runs best/slow/fast/mixed per common segment')
    c.add_argument('files', nargs='+')
    c.add_argument('--all-segments', action='store_true',
                   help='overall over every common segment, not only activity:in_world')
    c.add_argument('--json', action='store_true')
    c.set_defaults(fn=cmd_compare)
    return p


def main(argv=None) -> int:
    args = build_parser().parse_args(argv)
    try:
        return args.fn(args)
    except (TraceError, ValueError, OSError) as e:
        print('playtrace: %s' % e, file=sys.stderr)
        return 2

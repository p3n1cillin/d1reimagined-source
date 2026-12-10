# SPDX-License-Identifier: GPL-2.0-or-later
"""Summary, waypoints and run comparison over a d1-playtrace stream."""
import math
import os
from typing import Dict, Iterator, List, NamedTuple, Optional

from .reader import Event, ReadInfo, Sample, iter_records

JUMP_M = 50.0        # one-sample position change above this is a teleport or a load, not walking
HITCH_FT_MS = 100.0
SHADER_MS = 50.0
STICK_DEFLECT = 20   # distance from centre (128) that counts as pad stick input
STICK_CENTRE = 128
FAST_WITHIN = 0.10
SHADER_LIST_CAP = 20
BACKWARDS_MS = 1000     # t going back by more than this is a clock problem
PLAY_STATE = "activity:in_world"


class Motion(NamedTuple):
    sample: Sample
    seg: int
    dist: float      # metres walked since the previous readable position (0 at an anchor)
    split: bool      # first position of a new route: start, after a jump/teleport
    gap: bool        # unreadable samples came between this and the previous position


def _new_seg(name: str, start: int) -> dict:
    return {'name': name, 'start_ms': start, 'end_ms': start, 'samples': 0,
            'distance_m': 0.0, 'jumps': 0, 'teleports': 0}


class Tracker:
    """One pass over the records, in file order. Feed every record; read the totals at the end."""

    def __init__(self):
        self.segments: List[dict] = [_new_seg('(start)', 0)]
        self.states: List[dict] = []
        self.samples = 0
        self.first_t: Optional[int] = None
        self.last_t = 0
        self._prev_t: Optional[int] = None
        self.t_backwards = 0
        self.t_backwards_line = 0
        self.first_sample_t: Optional[int] = None
        self.last_sample_t = 0
        self.stop: Optional[str] = None
        self.crash: List[str] = []
        self.gap_events = 0
        self.gap_ms = 0
        self.ft_hitches = 0
        self.ft_max = 0.0
        self.shader_count = 0
        self.shaders: List[dict] = []
        self.events: Dict[str, int] = {}
        self.pad = self.pc = self.both = self.idle = 0
        self.unreadable = 0
        self._prev = None
        self._gap = False
        self._pending_tp = False

    @property
    def cur(self) -> dict:
        return self.segments[-1]

    def feed(self, rec, line: int = 0) -> Optional[Motion]:
        if self._prev_t is not None and rec.t < self._prev_t - BACKWARDS_MS:
            self.t_backwards += 1
            if not self.t_backwards_line:
                self.t_backwards_line = line
        self._prev_t = rec.t
        self.last_t = rec.t
        if self.first_t is None:
            self.first_t = rec.t
        self.cur['end_ms'] = max(self.cur['end_ms'], rec.t)
        if isinstance(rec, Event):
            self._event(rec)
            return None
        return self._sample(rec)

    def _event(self, e: Event):
        self.events[e.kind] = self.events.get(e.kind, 0) + 1
        a = e.text.split()
        if e.kind == 'state' and e.text:
            self.states.append({'t_ms': e.t, 'name': e.text.strip()})
            if len(self.segments) == 1 and self.cur['samples'] == 0:
                self.segments.clear()
            self.segments.append(_new_seg(e.text.strip(), e.t))
        elif e.kind == 'stop':
            self.stop = a[0] if a else 'unknown'
        elif e.kind == 'teleport':
            self._pending_tp = True
            self.cur['teleports'] += 1
        elif e.kind == 'gap':
            self.gap_events += 1
            try:
                self.gap_ms += int(float(a[0]))
            except (IndexError, ValueError):
                pass
        elif e.kind == 'crash':
            self.crash.append(e.text)
        elif e.kind == 'shader':
            try:
                ms = float(a[0])
            except (IndexError, ValueError):
                return
            if ms > SHADER_MS:
                self.shader_count += 1
                if len(self.shaders) < SHADER_LIST_CAP:
                    self.shaders.append({'t_ms': e.t, 'ms': ms, 'hash': a[1] if len(a) > 1 else ''})

    def _sample(self, s: Sample) -> Optional[Motion]:
        self.samples += 1
        if self.first_sample_t is None:
            self.first_sample_t = s.t
        self.last_sample_t = s.t
        seg = self.cur
        seg['samples'] += 1
        if s.ft is not None:
            self.ft_max = max(self.ft_max, s.ft)
            if s.ft > HITCH_FT_MS:
                self.ft_hitches += 1
        pad = (s.btn != 0
               or any(abs(v - STICK_CENTRE) > STICK_DEFLECT for v in (s.lx, s.ly, s.rx, s.ry))
               or s.l2 > STICK_DEFLECT or s.r2 > STICK_DEFLECT)
        pc = s.act != 0 or s.mdx != 0 or s.mdy != 0
        if pad and pc:
            self.both += 1
        elif pad:
            self.pad += 1
        elif pc:
            self.pc += 1
        else:
            self.idle += 1
        if s.x is None or s.y is None or s.z is None:
            self.unreadable += 1
            self._gap = True
            return None
        pos = (s.x, s.y, s.z)
        dist, split = 0.0, False
        if self._pending_tp or self._prev is None:
            split = True
        else:
            dist = math.dist(self._prev, pos)
            if dist > JUMP_M:
                seg['jumps'] += 1
                dist, split = 0.0, True
        gap = self._gap and self._prev is not None and not split
        if self._pending_tp:
            self._pending_tp = False
        seg['distance_m'] += dist
        self._prev, self._gap = pos, False
        return Motion(s, len(self.segments) - 1, dist, split, gap)

    def finish(self) -> List[dict]:
        end = self.last_t
        for i, seg in enumerate(self.segments):
            seg['end_ms'] = self.segments[i + 1]['start_ms'] if i + 1 < len(self.segments) else end
            seg['time_s'] = round(max(0, seg['end_ms'] - seg['start_ms']) / 1000.0, 3)
            seg['distance_m'] = round(seg['distance_m'], 3)
            seg['index'] = i
        if not self.states:
            self.segments[0]['name'] = '(all)'
        return self.segments


def summarize(path) -> dict:
    info = ReadInfo()
    tr = Tracker()
    for rec in iter_records(path, info):
        tr.feed(rec, info.lines)
    segs = tr.finish()
    dur = (tr.last_t - (tr.first_t or 0)) / 1000.0
    span = (tr.last_sample_t - (tr.first_sample_t or 0)) / 1000.0
    n = tr.samples
    if tr.stop:
        ended = 'stop ' + tr.stop
    elif info.truncated:
        ended = 'truncated (last line cut off)'
    else:
        ended = 'no stop record'
    pad_n, pc_n, both = tr.pad, tr.pc, tr.both
    pad_all, pc_all = pad_n + both, pc_n + both
    if pad_all == 0 and pc_all == 0:
        mix = 'none'
    elif pc_all == 0:
        mix = 'pad'
    elif pad_all == 0:
        mix = 'kbm'
    elif pad_all >= 4 * pc_all:
        mix = 'pad'
    elif pc_all >= 4 * pad_all:
        mix = 'kbm'
    else:
        mix = 'mixed'
    share = (lambda v: round(v / n, 4)) if n else (lambda v: 0.0)
    return {
        'file': os.path.basename(str(path)),
        'header': info.header,
        'duration_s': round(dur, 3),
        'samples': n,
        'effective_rate_hz': round((n - 1) / span, 2) if n > 1 and span > 0 else None,
        'ended': ended,
        'stop': tr.stop,
        'truncated': info.truncated,
        't_backwards': tr.t_backwards,
        't_backwards_first_line': tr.t_backwards_line or None,
        'bad_lines': info.bad_lines,
        'bad_examples': info.bad_examples,
        'states': tr.states,
        'segments': segs,
        'distance_m': round(sum(s['distance_m'] for s in segs), 3),
        'jumps': sum(s['jumps'] for s in segs),
        'teleports': sum(s['teleports'] for s in segs),
        'unreadable_samples': tr.unreadable,
        'hitches': {'gap_events': tr.gap_events, 'gap_ms': tr.gap_ms,
                    'ft_over_%d_ms' % HITCH_FT_MS: tr.ft_hitches, 'ft_max_ms': tr.ft_max},
        'shaders_over_%d_ms' % SHADER_MS: {'count': tr.shader_count, 'first': tr.shaders},
        'crash': tr.crash,
        'input': {'pad_only': share(pad_n), 'pc_only': share(pc_n), 'both': share(both),
                  'idle': share(tr.idle), 'class': mix},
        'event_counts': dict(sorted(tr.events.items())),
    }


def select_segments(path, which: str) -> Optional[set]:
    """Resolve --segment (a state name, or a 0-based index) to segment indexes; None if no match."""
    tr = Tracker()
    for rec in iter_records(path):
        tr.feed(rec)
    segs = tr.finish()
    hit = {s['index'] for s in segs if s['name'] == which}
    if not hit and which.isdigit() and int(which) < len(segs):
        hit = {int(which)}
    return hit or None


def waypoints(path, min_dist: float, segment: Optional[str] = None) -> Iterator[dict]:
    """Thinned route points. A point is kept when it is at least min_dist from the last kept point
    of the same route; a new route starts at the first position, after an unreadable gap, a jump
    over 50 m, or a teleport event."""
    wanted = None
    if segment is not None:
        wanted = select_segments(path, segment)
        if wanted is None:
            raise ValueError('no segment %r' % segment)
    tr = Tracker()
    route, last = -1, None
    for rec in iter_records(path):
        m = tr.feed(rec)
        if m is None or (wanted is not None and m.seg not in wanted):
            continue
        s = m.sample
        if m.split or m.gap or last is None or (wanted is not None and m.seg != last_seg):
            route += 1
            last = None
        pos = (s.x, s.y, s.z)
        if last is None or math.dist(last, pos) >= min_dist:
            last, last_seg = pos, m.seg
            yield {'x': s.x, 'y': s.y, 'z': s.z, 'yaw': s.yaw, 't_ms': s.t, 'route': route}
        else:
            last_seg = m.seg


def label_runs(times: Dict[str, float]) -> Dict[str, str]:
    """best = fastest; fast = within 10% of best; slow = slowest (more than 10% off); else mid."""
    best, worst = min(times.values()), max(times.values())
    out = {}
    for k, v in times.items():
        if v == best:
            out[k] = 'best'
        elif v <= best * (1 + FAST_WITHIN):
            out[k] = 'fast'
        elif v == worst:
            out[k] = 'slow'
        else:
            out[k] = 'mid'
    return out


def _keyed(summary: dict) -> Dict[tuple, dict]:
    seen: Dict[str, int] = {}
    out = {}
    for seg in summary['segments']:
        seen[seg['name']] = seen.get(seg['name'], 0) + 1
        out[(seg['name'], seen[seg['name']])] = seg
    return out


def compare(summaries: List[dict], all_segments: bool = False) -> dict:
    """Per common segment (state name + occurrence number) times and labels. The overall label, rank
    and mixed tally use the common `activity:in_world` segments only (menus and waiting are noise),
    falling back to every common segment when there are none, or with all_segments."""
    runs = [s['file'] if s['file'] else 'run%d' % (i + 1) for i, s in enumerate(summaries)]
    runs = ['%d:%s' % (i + 1, r) for i, r in enumerate(runs)]
    keyed = [_keyed(s) for s in summaries]
    common = [k for k in keyed[0] if all(k in kd for kd in keyed[1:])]
    play = [k for k in common if k[0] == PLAY_STATE]
    if all_segments:
        scope, scoped = 'all segments (--all-segments)', set(common)
    elif play:
        scope, scoped = PLAY_STATE + ' segments only', set(play)
    else:
        scope, scoped = 'all common segments (no common %s segment)' % PLAY_STATE, set(common)
    rows = []
    tally = {r: {'best': 0, 'slow': 0} for r in runs}
    total = {r: 0.0 for r in runs}
    for k in common:
        times = {r: keyed[i][k]['time_s'] for i, r in enumerate(runs)}
        labels = label_runs(times)
        if k in scoped:
            for r in runs:
                total[r] += times[r]
                if labels[r] in tally[r]:
                    tally[r][labels[r]] += 1
        rows.append({'segment': k[0] if k[1] == 1 else '%s#%d' % k, 'times_s': times, 'labels': labels,
                     'in_overall': k in scoped})
    overall_t = {r: round(total[r], 3) for r in runs}
    labels = label_runs(overall_t) if common else {}
    rank = {r: 1 + sum(1 for o in runs if overall_t[o] < overall_t[r]) for r in runs}
    for r in runs:
        if tally[r]['best'] and tally[r]['slow']:
            labels[r] = 'mixed'
    return {'runs': runs, 'segments': rows,
            'overall': {'scope': scope, 'times_s': overall_t, 'labels': labels, 'rank': rank},
            'not_common': sorted({'%s#%d' % k for kd in keyed for k in kd if k not in common})}

# SPDX-License-Identifier: GPL-2.0-or-later
"""Turn a lab run folder (finished or still running) into a diagnostic report.

    d1-run-report.py RUN_DIR [--gap-s 10] [--first-phase-s 90] [--black-mean 8] [--max-tiles 48]

Writes RUN_DIR/report/report.md, timeline.json and contact-sheet.png. It only reads the run folder (logs are
streamed once) and never touches the emulator or the servers, so it works on a run that is still going.

Sources, all optional (a missing file is skipped): manifest.json, boot/receipt.json, boot/launcher.log,
boot/input.log, boot/activity-host.log, boot/responder*.log, boot/shadnet.log and the *.err.log files,
boot/emulator.log (shadPS4 log; usually no timestamps, so its health is counted, not timed),
boot/frame-NNN.png (file mtime = capture time), boot/servers.ready, boot/servers-stopped.txt,
server.env, emulator.env.
"""
import argparse
import collections
import bisect
import datetime as dt
import json
import re
import statistics
import sys
from pathlib import Path

UTC = dt.timezone.utc
TS = re.compile(r'^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?)Z?\s')
INCIDENTS = {1726: 'cinematic_skip', 2681: 'cinematic_started', 891: 'cinematic_finished', 3403: 'player_trigger'}
PHASE = re.compile(r'mission phase (\d+) "([^"]*)"')
START_PHASE = re.compile(r'starts at phase (\d+)')
INCIDENT = re.compile(r'\bincident (\d+) reported')
TRIGGER = re.compile(r'player trigger (\S+) reported')
LIFETIME = re.compile(r'lifetime (\d+) -> (\d+)')
OBJECTIVE = re.compile(r'objective', re.I)
SLOW = re.compile(r'\bslow\b|turn took|took \d+(\.\d+)? ?m?s\b', re.I)
CONN_OPEN = re.compile(r'(AH )?connection from (\S+)|client connected')
CONN_CLOSE = re.compile(r'connection from \S+ ended|client disconnected')
LEVEL = re.compile(r'^\S+\s+(WARN|ERROR)\b')
EMU = re.compile(r'^\[([^\]]+)\] <(\w+)> \(([^)]*)\) (\S+?:\d+ .*)$')
STRONG = re.compile(r'assert|unimplemented|not implemented|unhandled exception|access violation|fatal|panic', re.I)
SCREEN = re.compile(r'contacting destiny|error code[: ]+\w+|\b(weasel|beaver)\b', re.I)
KNOB_DUMP = re.compile(r'D1_\w+\s+=')
PATH = re.compile(r'''(?:[A-Za-z]:[/\\]|/(?:home|Users|mnt)/)[^\s"'|,;]*''')
REFUSED = re.compile(r'NOT READY|^\s*- missing|refus|^\s*error', re.I)
BUILD_FAIL = re.compile(r'^error(\[E\d+\])?:|could not compile|linking with .* failed|LNK\d+', re.I)
DRAWS = re.compile(r'(\d+) draws/s')
NUM = re.compile(r'0x[0-9a-fA-F]+|\d+(?:\.\d+)?')


def parse_ts(s):
    m = re.match(r'(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(\.\d+)?', s or '')
    if not m:
        return None
    frac = (m.group(2) or '.0')[:7]
    return dt.datetime.strptime(m.group(1) + frac, '%Y-%m-%dT%H:%M:%S.%f').replace(tzinfo=UTC)


def san(text):
    return PATH.sub('<path>', text)


def norm(msg):
    return NUM.sub('#', msg).strip()[:200]


def lines(path):
    with open(path, encoding='utf-8', errors='replace') as f:
        for ln in f:
            yield ln.rstrip('\r\n')


def read_json(path):
    try:
        return json.loads(Path(path).read_text(encoding='utf-8-sig'))
    except (OSError, ValueError):
        return {}


def read_env(path):
    out = {}
    if path.is_file():
        for ln in lines(path):
            ln = ln.strip()
            if ln and not ln.startswith('#') and '=' in ln:
                k, v = ln.split('=', 1)
                if k.startswith('D1_'):
                    out[k] = v
    return out


class Report:
    def __init__(self, run, args):
        self.run, self.args = run, args
        self.boot = run / 'boot' if (run / 'boot').is_dir() else run
        self.events = []          # (datetime, source, kind, detail)
        self.gaps = []            # (seconds, source, from_dt, to_dt)
        self.screens = []         # (source, line), bounded
        self.screen_count = 0
        self.frame_list = []
        self.problems = []
        self.server = {}          # name -> {'warn': Counter, 'error': Counter, 'lines': n}
        self.emu = {}
        self.launch = None
        self.stop = None

    def ev(self, t, source, kind, detail):
        if t is not None:
            self.events.append((t, source, kind, detail))

    # identity -------------------------------------------------------------
    def identity(self):
        man = read_json(self.run / 'manifest.json')
        rec = read_json(self.boot / 'receipt.json')
        self.man, self.rec = man, rec
        self.launch = parse_ts(rec.get('startedUtc')) or parse_ts(man.get('createdUtc'))
        self.launcher = []
        for lp in (self.run / 'launcher.log', self.boot / 'launcher.log'):
            if lp.is_file():
                self.launcher = list(lines(lp))[:400]
                break
        m = re.match(r'\S+\s+(\S+) (\S+) \(([^)]*)\), profile (.+)$', self.launcher[0]) if self.launcher else None
        self.run_name = man.get('name') or (m.group(2) if m else self.run.name)
        self.profile_name = Path(str(man.get('profile') or (m.group(4) if m else '?')).replace(chr(92), '/')).name
        if self.launch is None and self.launcher:
            lm = TS.match(self.launcher[0])
            self.launch = parse_ts(lm.group(1)) if lm else None
        self.booted = (self.boot != self.run) or (self.run / 'activity-host.log').is_file()
        sr = self.boot / 'servers-stopped.txt'
        self.clean_stop = sr.is_file()
        if self.clean_stop:
            m = re.search(r'stopped (\d{4}-\S+?Z)', sr.read_text(encoding='utf-8', errors='replace'))
            self.stop = parse_ts(m.group(1)) if m else None
        ready = self.boot / 'servers.ready'
        self.ready = (parse_ts(ready.read_text(errors='replace').strip()) if ready.is_file() else None) or (
            dt.datetime.fromtimestamp(ready.stat().st_mtime, UTC) if ready.is_file() else None)
        self.server_env = read_env(self.run / 'server.env')
        self.emu_env = read_env(self.run / 'emulator.env')

    # activity host and other server logs ----------------------------------
    def server_log(self, name, path, timeline=False):
        s = self.server.setdefault(name, {'warn': collections.Counter(), 'error': collections.Counter(), 'lines': 0})
        prev = None
        first_conn = None
        for ln in lines(path):
            s['lines'] += 1
            m = TS.match(ln)
            t = parse_ts(m.group(1)) if m else None
            body = ln[m.end():] if m else ln
            lv = LEVEL.match(ln) if m else None
            if lv:
                key = lv.group(1).lower()
                s[key][norm(re.sub(r'^(WARN|ERROR)\s+', '', body, count=1))] += 1
            if SCREEN.search(ln) and not KNOB_DUMP.search(ln):
                self.note_screen(name, ln)
            if t is None:
                continue
            if timeline:
                if prev is None:
                    prev = self.launch if self.launch and self.launch < t else t
                if (t - prev).total_seconds() > self.args.gap_s:
                    self.gaps.append(((t - prev).total_seconds(), name, prev, t))
                prev = t
                self.timeline_line(name, t, body, lv)
                if first_conn is None and CONN_OPEN.search(body):
                    first_conn = t
            elif CONN_OPEN.search(body) or CONN_CLOSE.search(body):
                self.ev(t, name, 'connection_close' if CONN_CLOSE.search(body) else 'connection_open', body.strip()[:160])
            if lv and lv.group(1) == 'ERROR':
                self.ev(t, name, 'error', body.strip()[:200])
        s['last'] = prev
        s['first_conn'] = first_conn

    def note_screen(self, name, ln):
        self.screen_count += 1
        if len(self.screens) < 100:
            self.screens.append((name, ln.strip()[:200]))

    def timeline_line(self, src, t, body, lv):
        b = body.strip()
        m = PHASE.search(b)
        if m:
            self.ev(t, src, 'phase', f'phase {m.group(1)} "{m.group(2)}"')
            return
        m = START_PHASE.search(b)
        if m:
            self.ev(t, src, 'start_phase', f'starts at phase {m.group(1)}')
        m = INCIDENT.search(b)
        if m:
            n = int(m.group(1))
            kind = INCIDENTS.get(n, 'incident')
            if kind == 'player_trigger':
                kind = 'incident_trigger'      # the real trigger is the 'player trigger <ref> reported' line
            self.ev(t, src, kind, f'incident {n}')
            return
        m = TRIGGER.search(b)
        if m:
            self.ev(t, src, 'player_trigger', f'player trigger {m.group(1)}')
            return
        if 'the join grant' in b:
            self.ev(t, src, 'join_grant', b[:200])
            return
        m = LIFETIME.search(b)
        if m:
            self.ev(t, src, 'lifetime', f'lifetime {m.group(1)} -> {m.group(2)}')
            return
        if SLOW.search(b):
            self.ev(t, src, 'slow_turn', b[:200])
        elif CONN_OPEN.search(b) and 'CAPTURED' not in b:
            self.ev(t, src, 'connection_open', b[:160])
        elif CONN_CLOSE.search(b):
            self.ev(t, src, 'connection_close', b[:200])
        elif OBJECTIVE.search(b) and not (lv and lv.group(1) == 'WARN') and 'has no 56578 encoding' not in b:
            self.ev(t, src, 'objective', b[:200])

    def err_log(self, name, path):
        s = self.server.setdefault(name.rsplit('.err', 1)[0], {'warn': collections.Counter(), 'error': collections.Counter(), 'lines': 0})
        for ln in lines(path):
            if ln.strip():
                s['error'][norm('stderr: ' + ln)] += 1

    # emulator -------------------------------------------------------------
    def emulator_log(self, path):
        by_class = collections.defaultdict(lambda: collections.Counter())
        msgs = collections.defaultdict(collections.Counter)
        crashes, perf, info = [], [], {}
        total = timed = 0
        prev = None
        for ln in lines(path):
            total += 1
            t = None
            m0 = TS.match(ln)
            if m0:
                t = parse_ts(m0.group(1))
                ln = ln[m0.end():]
            if t is not None:
                timed += 1
                if prev is not None and (t - prev).total_seconds() > self.args.gap_s:
                    self.gaps.append(((t - prev).total_seconds(), 'emulator', prev, t))
                prev = t
            m = EMU.match(ln)
            if not m:
                if STRONG.search(ln) and len(crashes) < 50:
                    crashes.append(ln.strip()[:200])
                continue
            cls, lvl, _thr, rest = m.groups()
            if lvl in ('Warning', 'Error', 'Critical'):
                by_class[cls][lvl] += 1
                msgs[lvl][f'[{cls}] {norm(rest)}'] += 1
                if lvl != 'Warning' and len(crashes) < 50 and (lvl == 'Critical' or STRONG.search(rest)):
                    crashes.append(f'[{cls}] <{lvl}> {rest}'[:200])
                elif lvl == 'Warning' and STRONG.search(rest) and len(crashes) < 50:
                    crashes.append(f'[{cls}] <{lvl}> {rest}'[:200])
            elif STRONG.search(rest) and not rest.split(' ', 1)[0].startswith('d1_draw'):
                if len(crashes) < 50:
                    crashes.append(f'[{cls}] <{lvl}> {rest}'[:200])
            if SCREEN.search(ln) and not KNOB_DUMP.search(ln):
                self.note_screen('emulator', ln)
            if 'Run: Starting shadps4' in rest:
                info['version'] = rest.split('Run:', 1)[1].strip()
            for k in ('Branch', 'Description', 'Revision'):
                if rest.startswith(f'Run: {k} '):
                    info[k.lower()] = rest.split(f'Run: {k}', 1)[1].strip()
            dm = DRAWS.search(rest)
            if dm and 'draw stats' in rest:
                perf.append(int(dm.group(1)))
        self.emu = {'path': path, 'total': total, 'timed': timed, 'by_class': by_class, 'msgs': msgs,
                    'crashes': crashes, 'perf': perf, 'info': info,
                    'mtime': dt.datetime.fromtimestamp(path.stat().st_mtime, UTC)}

    # frames ---------------------------------------------------------------
    TILE_W, TILE_H = 240, 135

    def frames(self):
        """One pass over the PNGs: time, mean brightness and a tiny signature each. Tiles are made later, for the few drawn."""
        from PIL import Image
        out = []
        for p in sorted(self.boot.glob('frame-*.png')):
            t = dt.datetime.fromtimestamp(p.stat().st_mtime, UTC)
            try:
                with Image.open(p) as im:
                    sig = im.convert('L').resize((32, 18)).tobytes()
            except Exception as e:      # a frame still being written, or not an image
                out.append({'name': p.name, 'path': p, 't': t, 'mean': None, 'sig': None, 'err': str(e)[:80]})
                continue
            mean = statistics.fmean(sig)
            out.append({'name': p.name, 'path': p, 't': t, 'mean': mean, 'sig': sig, 'black': mean < self.args.black_mean})
        self.frame_list = out

    def phase_at(self, t):
        i = bisect.bisect_right(self.phase_times, t) - 1
        return self.phase_ids[i] if i >= 0 else None

    def since(self, t):
        return None if self.launch is None or t is None else round((t - self.launch).total_seconds(), 3)

    def ts(self, t):
        s = self.since(t)
        return f't+{s:.0f}s' if s is not None else 't+?'

    def contact_sheet(self, path):
        from PIL import Image, ImageDraw, ImageFont
        fr = [f for f in self.frame_list if f['sig'] is not None]
        if not fr:
            return False
        n = max(1, self.args.max_tiles)
        if len(fr) > n:
            fr = [fr[round(i * (len(fr) - 1) / (n - 1))] for i in range(n)] if n > 1 else fr[:1]
        cols = min(6, len(fr))
        rows = (len(fr) + cols - 1) // cols
        lab = 16
        sheet = Image.new('RGB', (cols * self.TILE_W, rows * (self.TILE_H + lab)), (24, 24, 24))
        d = ImageDraw.Draw(sheet)
        font = ImageFont.load_default()
        for i, f in enumerate(fr):
            x, y = (i % cols) * self.TILE_W, (i // cols) * (self.TILE_H + lab)
            try:
                with Image.open(f['path']) as im:
                    sheet.paste(im.convert('RGB').resize((self.TILE_W, self.TILE_H)), (x, y))
            except Exception:
                pass
            ph = self.phase_at(f['t'])
            text = f"{f['name'][6:9]} {self.ts(f['t'])} ph{ph if ph is not None else '-'}{' BLACK' if f['black'] else ''}"
            d.text((x + 3, y + self.TILE_H + 2), text, fill=(255, 90, 90) if f['black'] else (230, 230, 230), font=font)
        sheet.save(path)
        return True

    # analysis -------------------------------------------------------------
    def black_spans(self):
        spans, cur = [], None
        for f in self.frame_list:
            if f['sig'] is None:
                continue
            if f['black']:
                cur = (cur[0], f) if cur else (f, f)
            elif cur:
                spans.append(cur)
                cur = None
        if cur:
            spans.append(cur)
        return spans

    def frozen_spans(self):
        """Runs of consecutive non-black frames whose downscaled pixels barely differ (a stuck loading screen)."""
        out, run = [], []
        thr = self.args.frozen_diff
        for f in self.frame_list:
            if f['sig'] is None or f['black']:
                same = False
            else:
                same = bool(run) and sum(abs(a - b) for a, b in zip(run[-1]['sig'], f['sig'])) / len(f['sig']) < thr
            if same:
                run.append(f)
                continue
            if len(run) > 1:
                out.append((run[0], run[-1]))
            run = [f] if f['sig'] is not None and not f['black'] else []
        if len(run) > 1:
            out.append((run[0], run[-1]))
        return out

    def analyse(self):
        a = self.args
        P = self.problems
        phases = [(t, d) for t, _s, k, d in self.events if k == 'phase']
        self.phases = phases
        self.black = self.black_spans()
        self.frozen = self.frozen_spans()
        if not self.booted:
            P.append('never booted: ' + self.refusal())
            return
        # (a) slow launch to first phase, or no phase at all
        if phases and self.launch:
            ft = (phases[0][0] - self.launch).total_seconds()
            if ft > a.first_phase_s:
                P.append(f'slow first phase: {ft:.0f} s from launch (limit {a.first_phase_s:.0f} s)')
        elif self.launch and self.end and (self.end - self.launch).total_seconds() > a.first_phase_s:
            P.append(f'no phase reached {(self.end - self.launch).total_seconds():.0f} s after launch (limit {a.first_phase_s:.0f} s)')
        # (b) silence in the activity-host log, counted from launch
        for g, src, f, t in self.gaps:
            if src == 'activity-host' and g > a.stall_s:
                P.append(f'activity-host silent {g:.0f} s ({self.ts(f)} to {self.ts(t)})')
        # (c) frozen screen
        for s, e in self.frozen:
            d = (e['t'] - s['t']).total_seconds()
            if d > a.frozen_s:
                P.append(f"frozen screen {d:.0f} s ({s['name']} to {e['name']}, {self.ts(s['t'])} to {self.ts(e['t'])})")
        # (d) long black spans
        for s, e in self.black:
            d = (e['t'] - s['t']).total_seconds()
            if d > a.black_s:
                P.append(f"black screen {d:.0f} s ({s['name']} to {e['name']}, {self.ts(s['t'])} to {self.ts(e['t'])})")
        # (e) no phase change for a long time while the game runs
        marks = [t for t, _ in phases]
        if marks and self.end:
            marks.append(self.end)
            for x, y in zip(marks, marks[1:]):
                if (y - x).total_seconds() > a.phase_s:
                    P.append(f'no phase change for {(y - x).total_seconds():.0f} s from {self.ts(x)}')

    def refusal(self):
        why = []
        for src in (self.run / 'boot.console', self.run / 'boot.err', self.run / 'launcher.log'):
            if src.is_file():
                why += [ln.strip() for ln in lines(src) if REFUSED.search(ln)]
        for bl in sorted(self.run.glob('build-*.log')):
            bad = [ln.strip() for ln in lines(bl) if BUILD_FAIL.search(ln)]
            if bad:
                why.append(f'{bl.name}: {len(bad)} build failure line(s), first: {bad[0][:120]}')
        if why:
            return '; '.join(why[:6])
        last = next((ln for ln in reversed(self.launcher) if ln.strip()), '')
        return 'no refusal text found; the launcher log ends at: ' + (TS.sub('', last + ' ')[:140].strip() or 'nothing')

    # output ---------------------------------------------------------------
    def run_all(self):
        self.identity()
        b = self.boot
        self.frames()
        if self.launch is None and self.frame_list:
            self.launch = self.frame_list[0]['t']
        if self.launcher:
            lm = TS.match(self.launcher[0])
            self.ev(parse_ts(lm.group(1)) if lm else None, 'launcher', 'launch', 'launcher started')
        if (b / 'input.log').is_file():
            for ln in lines(b / 'input.log'):
                m = TS.match(ln)
                if m:
                    self.ev(parse_ts(m.group(1)), 'input', 'input', ln[m.end():].strip()[:120])
        if self.ready:
            self.ev(self.ready, 'servers', 'servers_ready', 'servers.ready')
        if (b / 'activity-host.log').is_file():
            self.server_log('activity-host', b / 'activity-host.log', timeline=True)
        for name in ('responder', 'responder-loopback', 'shadnet'):
            if (b / f'{name}.log').is_file():
                self.server_log(name, b / f'{name}.log')
        for p in sorted(b.glob('*.err.log')):
            self.err_log(p.name, p)
        if (b / 'emulator.log').is_file():
            self.emulator_log(b / 'emulator.log')
        if self.launch is None and self.events:
            self.launch = min(e[0] for e in self.events)
        for f in self.frame_list:
            self.ev(f['t'], 'frame', 'frame', f"{f['name']} mean={f['mean']:.1f}" if f['mean'] is not None else f"{f['name']} unreadable")
        if self.clean_stop and self.stop is None and (b / 'servers-stopped.txt').is_file():
            self.stop = dt.datetime.fromtimestamp((b / 'servers-stopped.txt').stat().st_mtime, UTC)
        if self.stop:
            self.ev(self.stop, 'servers', 'stop', 'servers-stopped.txt')
        self.events.sort(key=lambda e: e[0])
        pe = [(t, d.split()[1]) for t, _s, k, d in self.events if k == 'phase']
        self.phase_times, self.phase_ids = [t for t, _ in pe], [i for _, i in pe]
        self.end = self.stop or (self.events[-1][0] if self.events else None)
        # activity-host silence from its last line to the end of the run
        ah = self.server.get('activity-host', {})
        if ah.get('last') and self.end and (self.end - ah['last']).total_seconds() > self.args.gap_s:
            self.gaps.append(((self.end - ah['last']).total_seconds(), 'activity-host', ah['last'], self.end))
        # the emulator log has no clock: check the spacing of the frames instead
        ft = [f['t'] for f in self.frame_list]
        for x, y in zip(ft, ft[1:]):
            if (y - x).total_seconds() > max(self.args.gap_s * 6, 60):
                self.gaps.append(((y - x).total_seconds(), 'frames', x, y))
        self.gaps.sort(key=lambda g: -g[0])
        self.analyse()
        out = self.run / 'report'
        out.mkdir(exist_ok=True)
        (out / 'timeline.json').write_text(json.dumps([
            {'t_utc': t.strftime('%Y-%m-%dT%H:%M:%S.%f')[:-3] + 'Z', 't_since_launch_s': self.since(t),
             'source': s, 'kind': k, 'detail': san(d)} for t, s, k, d in self.events], indent=1), encoding='utf-8')
        sheet = self.contact_sheet(out / 'contact-sheet.png')
        md = san(self.markdown(sheet))
        (out / 'report.md').write_text(md, encoding='utf-8')
        return out, md

    def fmt(self, t):
        return t.strftime('%H:%M:%S') if t else '?'

    def top(self, counter, n=10):
        return [f'- {c} x {m}' for m, c in counter.most_common(n)] or ['- none']

    def emulator_identity(self):
        rec, man, e = self.rec, self.man, self.emu.get('info', {})
        exe = rec.get('emulator') or man.get('emulator')
        sha = rec.get('emulatorSha256') or man.get('emulatorSha256')
        if not (exe and sha):
            for ln in self.launcher:
                if re.search(r'shadPS4', ln, re.I):
                    exe = exe or re.search(r'([\w.-]*shadPS4[\w.-]*)', ln, re.I).group(1)
                    sm = re.search(r'sha256[ :=]+([0-9a-f]{12,64})', ln, re.I)
                    sha = sha or (sm.group(1) if sm else None)
        exe = Path(str(exe).replace(chr(92), '/')).name if exe else 'unknown'
        bits = [exe, f'sha256 {str(sha)[:12]}' if sha else 'sha256 unknown']
        if e.get('version'):
            bits.append(e['version'])
        if e.get('branch'):
            bits.append(f"branch {e['branch']}")
        commit = e.get('description') or e.get('revision')
        bits.append(f'commit/description {commit}' if commit else 'commit unknown')
        return '; '.join(bits)

    def markdown(self, sheet):
        a, L = self.args, []
        man, rec = self.man, self.rec
        phases = self.phases
        trig = [e for e in self.events if e[2] == 'player_trigger']
        kinds = collections.Counter(e[2] for e in self.events)
        dur = (self.end - self.launch).total_seconds() if self.end and self.launch else None
        head = 'NEVER BOOTED' if not self.booted else ('PROBLEMS' if self.problems else 'OK')
        L += [f'# Run report: {self.run_name}', '', '_Local run report; do not paste into the repo._', '',
              f'**Headline: {head}**', '']
        L += [f'- {p}' for p in self.problems]
        if self.problems:
            L.append('')
        L += ['## 1. Run identity', '',
              f"- tool: {man.get('tool', '?')}; build: {rec.get('build_label') or rec.get('build', '?')}",
              f"- launch (UTC): {self.launch.isoformat() if self.launch else '?'}",
              f"- end (UTC): {self.end.isoformat() if self.end else '?'}"
              f" ({'servers stopped' if self.clean_stop else 'no servers-stopped.txt: still running or not stopped cleanly'})",
              f"- duration: {dur:.0f} s" if dur is not None else '- duration: unknown',
              f"- profile: {self.profile_name}; chain: " + ', '.join(Path(str(c).replace(chr(92), '/')).name for c in man.get('chain', [])),
              f"- overrides: {len(man.get('overrides', []))}"]
        for o in man.get('overrides', []):
            k, _, v = str(o).partition('=')
            L.append(f'  - `{k}={san(v)[:40]}`')
        L.append(f'- emulator: {self.emulator_identity()}')
        L.append(f"- clean stop (servers-stopped.txt): {'yes' if self.clean_stop else 'NO'}")
        for title, env in (('server knobs', self.server_env), ('emulator knobs', self.emu_env)):
            L.append(f'- {title} ({len(env)} D1_*):')
            L += [f'  - {k}={san(v)[:40]}' for k, v in sorted(env.items())] or ['  - none']

        L += ['', '## 2. Timeline', '', 'Time is seconds since launch. Frames and input taps are in timeline.json; shown here are the milestones.', '']
        show = {'launch', 'servers_ready', 'join_grant', 'start_phase', 'phase', 'cinematic_started', 'cinematic_skip',
                'cinematic_finished', 'player_trigger', 'objective', 'lifetime', 'connection_open', 'connection_close',
                'slow_turn', 'error', 'stop', 'input'}
        for t, s, k, d in self.events:
            if k in show and not (k == 'connection_open' and s != 'activity-host'):
                L.append(f"- {self.ts(t)} {self.fmt(t)} [{s}] {k}: {d[:140]}")
        L += ['', '## 3. Stalls and gaps', '']
        if not self.booted:
            L.append('- never booted: ' + self.refusal())
        elif phases and self.launch:
            ft = (phases[0][0] - self.launch).total_seconds()
            L.append(f"- launch to first phase: {ft:.0f} s" + (f' SLOW (over {a.first_phase_s:.0f} s)' if ft > a.first_phase_s else ''))
        else:
            L.append('- no phase reached yet')
        if self.emu and not self.emu['timed']:
            L.append('- the emulator log has no timestamps, so silences there cannot be timed; its last write was '
                     + self.emu['mtime'].strftime('%H:%M:%S') + ' UTC. Frame spacing is checked instead.')
        L += [f"- {g:.0f} s without a line in {s}: {self.fmt(f)} to {self.fmt(t)} ({self.ts(f)})" for g, s, f, t in self.gaps[:10]] \
            or [f'- no gap over {a.gap_s:.0f} s in the logs']
        if len(self.gaps) > 10:
            L.append(f'- ... and {len(self.gaps) - 10} more')
        L.append(f'- login/error screens ("Contacting Destiny", error codes): {self.screen_count}')
        for s, ln in self.screens[:10]:
            L.append(f'  - [{s}] {ln}')

        L += ['', '## 4. Emulator health', '']
        if not self.emu:
            L.append('- no emulator.log')
        else:
            e = self.emu
            L.append(f"- log lines: {e['total']}; perf lines (draw stats): {len(e['perf'])}")
            if e['perf']:
                L.append(f"- draws/s: min {min(e['perf'])}, median {int(statistics.median(e['perf']))}, max {max(e['perf'])}")
            else:
                L.append('- no perf lines (set D1_DRAW_STATS=1 for them)')
            for cls, c in sorted(e['by_class'].items(), key=lambda kv: -sum(kv[1].values())):
                L.append(f"- [{cls}] " + ', '.join(f'{v} {k}' for k, v in c.items()))
            for lvl in ('Error', 'Critical', 'Warning'):
                if e['msgs'].get(lvl):
                    L += ['', f'Top {lvl} messages:'] + self.top(e['msgs'][lvl])
            L += ['', 'Crash, assert or unimplemented lines: ' + (str(len(e['crashes'])) if e['crashes'] else 'none')]
            L += [f'- `{c}`' for c in e['crashes'][:10]]

        L += ['', '## 5. Server health', '']
        for name, s in self.server.items():
            L.append(f"### {name}: {s['lines']} lines, {sum(s['warn'].values())} warnings, {sum(s['error'].values())} errors")
            if s['error']:
                L += ['Errors:'] + self.top(s['error'])
            if s['warn']:
                L += ['Warnings:'] + self.top(s['warn'])
            L.append('')
        if not self.server:
            L += ['- no server logs', '']

        L += ['## 6. Visual timeline', '']
        fr = self.frame_list
        good = [f for f in fr if f['mean'] is not None]
        L.append(f"- frames: {len(fr)} ({len(fr) - len(good)} unreadable); contact sheet: "
                 + ('contact-sheet.png' if sheet else 'not written (no readable frames)'))
        L.append(f'- mostly-black frames (mean < {a.black_mean}): {sum(1 for f in good if f["black"])}')
        for s, e in self.black:
            L.append(f"  - black {s['name']} to {e['name']}: {self.ts(s['t'])} to {self.ts(e['t'])} ({(e['t'] - s['t']).total_seconds():.0f} s)")
        L.append(f'- near-identical frame runs (mean difference < {a.frozen_diff}): {len(self.frozen)}')
        for s, e in self.frozen:
            L.append(f"  - frozen {s['name']} to {e['name']}: {self.ts(s['t'])} to {self.ts(e['t'])} ({(e['t'] - s['t']).total_seconds():.0f} s)")
        L += ['', 'Per frame (name, time, phase, mean brightness 0-255):']
        for f in fr:
            L.append(f"- {f['name']} {self.ts(f['t'])} ph{self.phase_at(f['t'])} "
                     + (f"{f['mean']:.1f}{' BLACK' if f['black'] else ''}" if f['mean'] is not None else 'unreadable: ' + f['err']))

        stalls = [g for g in self.gaps if g[1] != 'frames']
        L += ['', '## 7. Verdict', '', f'- headline: {head}']
        L += [f'- problem: {p}' for p in self.problems]
        L += [f"- furthest phase reached: {phases[-1][1] if phases else 'none'}",
              f"- triggers fired: {len(trig)} ({len({e[3] for e in trig})} distinct)",
              f"- cutscenes: {kinds['cinematic_started']} started, {kinds['cinematic_skip']} skipped, {kinds['cinematic_finished']} finished",
              f"- join grant: {'yes' if kinds['join_grant'] else 'no'}",
              f"- log silences over {a.gap_s:.0f} s: {len(stalls)}" + (f" (longest {stalls[0][0]:.0f} s in {stalls[0][1]})" if stalls else ''),
              f"- black spans: {len(self.black)}; frozen-screen runs: {len(self.frozen)}",
              f"- login/error screens: {self.screen_count}",
              f"- clean stop: {'yes' if self.clean_stop else 'no'}", '']
        return '\n'.join(L)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('run_dir', type=Path)
    ap.add_argument('--gap-s', type=float, default=10, help='silence in a log that counts as a stall (default 10)')
    ap.add_argument('--first-phase-s', type=float, default=90, help='launch-to-first-phase time flagged as slow')
    ap.add_argument('--black-mean', type=float, default=8, help='mean brightness (0-255) under which a frame is black')
    ap.add_argument('--max-tiles', type=int, default=48)
    ap.add_argument('--stall-s', type=float, default=120, help='activity-host silence reported as a problem (default 120: the title screen and loads are quiet)')
    ap.add_argument('--frozen-s', type=float, default=60, help='near-identical frames over this long are a frozen screen')
    ap.add_argument('--frozen-diff', type=float, default=2.0, help='mean grey difference (0-255) under which frames are the same')
    ap.add_argument('--black-s', type=float, default=150, help='a black span over this long is a problem (default 150: normal loads run 60-100 s)')
    ap.add_argument('--phase-s', type=float, default=300, help='no phase change for this long is a problem')
    args = ap.parse_args(argv)
    if not args.run_dir.is_dir():
        print(f'not a folder: {args.run_dir}', file=sys.stderr)
        return 2
    out, md = Report(args.run_dir, args).run_all()
    print(md.split('## 7. Verdict', 1)[-1].strip())
    print(f'\nwrote {out / "report.md"}')
    return 0


if __name__ == '__main__':
    sys.exit(main())

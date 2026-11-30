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
DRAWS = re.compile(r'(\d+) draws/s')
NUM = re.compile(r'0x[0-9a-fA-F]+|\d+(?:\.\d+)?')


def parse_ts(s):
    m = re.match(r'(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(\.\d+)?', s or '')
    if not m:
        return None
    frac = (m.group(2) or '.0')[:7]
    return dt.datetime.strptime(m.group(1) + frac, '%Y-%m-%dT%H:%M:%S.%f').replace(tzinfo=UTC)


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
        self.screens = []         # (source, line)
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
        sr = self.boot / 'servers-stopped.txt'
        self.clean_stop = sr.is_file()
        if self.clean_stop:
            m = re.search(r'stopped (\S+?):', sr.read_text(encoding='utf-8', errors='replace'))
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
                self.screens.append((name, ln.strip()[:200]))
            if t is None:
                continue
            if timeline:
                if first_conn is not None and prev is not None and (t - prev).total_seconds() > self.args.gap_s:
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
            self.ev(t, src, INCIDENTS.get(n, 'incident'), f'incident {n}')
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
                self.screens.append(('emulator', ln.strip()[:200]))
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
    def frames(self):
        from PIL import Image
        out = []
        for p in sorted(self.boot.glob('frame-*.png')):
            t = dt.datetime.fromtimestamp(p.stat().st_mtime, UTC)
            try:
                with Image.open(p) as im:
                    im = im.convert('RGB')
                    small = im.resize((64, 36))
                    mean = statistics.fmean(small.convert('L').tobytes())
                    tile = im.resize((self.TILE_W, self.TILE_H))
            except Exception as e:      # a frame still being written, or not an image
                out.append({'name': p.name, 't': t, 'mean': None, 'tile': None, 'err': str(e)[:80]})
                continue
            out.append({'name': p.name, 't': t, 'mean': mean, 'tile': tile, 'black': mean < self.args.black_mean})
        self.frame_list = out

    TILE_W, TILE_H = 240, 135

    def phase_at(self, t):
        ph = None
        for et, _s, kind, detail in sorted(self.events, key=lambda e: e[0]):
            if kind == 'phase' and et <= t:
                ph = detail.split()[1]
            elif et > t:
                break
        return ph

    def since(self, t):
        return None if self.launch is None or t is None else round((t - self.launch).total_seconds(), 3)

    def contact_sheet(self, path):
        from PIL import Image, ImageDraw, ImageFont
        fr = [f for f in self.frame_list if f['tile'] is not None]
        if not fr:
            return False
        n = self.args.max_tiles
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
            sheet.paste(f['tile'], (x, y))
            s = self.since(f['t'])
            ph = self.phase_at(f['t'])
            text = f"{f['name'][6:9]} t+{int(s) if s is not None else '?'}s ph{ph if ph is not None else '-'}{' BLACK' if f['black'] else ''}"
            d.text((x + 3, y + self.TILE_H + 2), text, fill=(255, 90, 90) if f['black'] else (230, 230, 230), font=font)
        sheet.save(path)
        return True

    # output ---------------------------------------------------------------
    def run_all(self):
        self.identity()
        b = self.boot
        if (b / 'launcher.log').is_file():
            first = next(lines(b / 'launcher.log'), '')
            m = TS.match(first)
            if m:
                self.ev(parse_ts(m.group(1)), 'launcher', 'launch', 'launcher started')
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
        self.frames()
        if self.launch is None and self.events:
            self.launch = min(e[0] for e in self.events)
        for f in self.frame_list:
            self.ev(f['t'], 'frame', 'frame', f"{f['name']} mean={f['mean']:.1f}" if f['mean'] is not None else f"{f['name']} unreadable")
        if self.clean_stop and self.stop is None:
            self.stop = dt.datetime.fromtimestamp((b / 'servers-stopped.txt').stat().st_mtime, UTC)
        if self.stop:
            self.ev(self.stop, 'servers', 'stop', 'servers-stopped.txt')
        self.events.sort(key=lambda e: e[0])
        self.end = self.stop or (self.events[-1][0] if self.events else None)
        # the first-frame gap check (the emulator log has no clock)
        ft = [f['t'] for f in self.frame_list]
        for a, c in zip(ft, ft[1:]):
            if (c - a).total_seconds() > max(self.args.gap_s * 6, 60):
                self.gaps.append(((c - a).total_seconds(), 'frames', a, c))
        self.gaps.sort(key=lambda g: -g[0])
        out = self.run / 'report'
        out.mkdir(exist_ok=True)
        (out / 'timeline.json').write_text(json.dumps([
            {'t_utc': t.strftime('%Y-%m-%dT%H:%M:%S.%f')[:-3] + 'Z', 't_since_launch_s': self.since(t),
             'source': s, 'kind': k, 'detail': d} for t, s, k, d in self.events], indent=1), encoding='utf-8')
        sheet = self.contact_sheet(out / 'contact-sheet.png')
        md = self.markdown(sheet)
        (out / 'report.md').write_text(md, encoding='utf-8')
        return out, md

    def fmt(self, t):
        return t.strftime('%H:%M:%S') if t else '?'

    def top(self, counter, n=10):
        return [f'- {c} x {m}' for m, c in counter.most_common(n)] or ['- none']

    def markdown(self, sheet):
        a, L = self.args, []
        man, rec = self.man, self.rec
        phases = [(t, d) for t, _s, k, d in self.events if k == 'phase']
        trig = [e for e in self.events if e[2] == 'player_trigger']
        kinds = collections.Counter(e[2] for e in self.events)
        dur = (self.end - self.launch).total_seconds() if self.end and self.launch else None
        L += [f"# Run report: {man.get('name') or self.run.name}", '', '## 1. Run identity', '',
              f"- tool: {man.get('tool', '?')}; build: {rec.get('build_label') or rec.get('build', '?')}",
              f"- launch (UTC): {self.launch.isoformat() if self.launch else '?'}",
              f"- end (UTC): {self.end.isoformat() if self.end else '?'}"
              f" ({'servers stopped' if self.clean_stop else 'no servers-stopped.txt: still running or not stopped cleanly'})",
              f"- duration: {dur:.0f} s" if dur is not None else '- duration: unknown',
              f"- profile: {Path(str(man.get('profile', '?'))).name}; chain: "
              + ', '.join(Path(str(c)).name for c in man.get('chain', [])),
              f"- overrides: {len(man.get('overrides', []))}"]
        for o in man.get('overrides', []):
            L.append(f'  - `{str(o)[:140]}`')
        emu = self.emu.get('info', {})
        L.append(f"- emulator: {Path(str(rec.get('emulator', '?')).replace(chr(92), '/')).name}"
                 f" sha256 {str(rec.get('emulatorSha256', '?'))[:12]}; {emu.get('version', 'version not logged')}"
                 f"; branch {emu.get('branch', '?')}; commit/description {emu.get('description') or emu.get('revision') or 'not logged'}")
        L.append(f"- clean stop (servers-stopped.txt): {'yes' if self.clean_stop else 'NO'}")
        for title, env in (('server knobs', self.server_env), ('emulator knobs', self.emu_env)):
            L.append(f'- {title} ({len(env)} D1_*):')
            L += [f'  - {k}={v[:100]}' for k, v in sorted(env.items())] or ['  - none']

        L += ['', '## 2. Timeline', '', 'Time is seconds since launch. Frames and input taps are in timeline.json; shown here are the milestones.', '']
        show = {'launch', 'servers_ready', 'join_grant', 'start_phase', 'phase', 'cinematic_started', 'cinematic_skip',
                'cinematic_finished', 'player_trigger', 'objective', 'lifetime', 'connection_open', 'connection_close',
                'slow_turn', 'error', 'stop', 'input'}
        for t, s, k, d in self.events:
            if k in show and not (k == 'connection_open' and s != 'activity-host'):
                st = self.since(t)
                L.append(f"- t+{st:.0f}s {self.fmt(t)} [{s}] {k}: {d[:140]}" if st is not None else f'- {self.fmt(t)} [{s}] {k}: {d[:140]}')
        L += ['', '## 3. Stalls and gaps', '']
        first_ph = phases[0][0] if phases else None
        if first_ph and self.launch:
            ft = (first_ph - self.launch).total_seconds()
            L.append(f"- launch to first phase: {ft:.0f} s" + (f' SLOW (over {a.first_phase_s} s)' if ft > a.first_phase_s else ''))
        else:
            L.append('- no phase reached yet')
        if self.emu and not self.emu['timed']:
            L.append('- the emulator log has no timestamps, so silences there cannot be timed; its last write was '
                     + self.emu['mtime'].strftime('%H:%M:%S') + ' UTC. Frame spacing is checked instead.')
        shown = self.gaps[:10]
        L += [f"- {g:.0f} s without a line in {s}: {self.fmt(f)} to {self.fmt(t)} (t+{self.since(f):.0f}s)" for g, s, f, t in shown] or [f'- no gap over {a.gap_s} s in the logs']
        if len(self.gaps) > 10:
            L.append(f'- ... and {len(self.gaps) - 10} more')
        L.append(f'- login/error screens ("Contacting Destiny", error codes): {len(self.screens)}')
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
                    L += [f'', f'Top {lvl} messages:'] + self.top(e['msgs'][lvl])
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

        L += ['## 6. Visual timeline', '']
        fr = self.frame_list
        good = [f for f in fr if f['mean'] is not None]
        L.append(f"- frames: {len(fr)} ({len(fr) - len(good)} unreadable); contact sheet: "
                 + ('contact-sheet.png' if sheet else 'not written (no readable frames)'))
        spans, cur = [], None
        for f in good:
            if f['black']:
                cur = (cur[0], f) if cur else (f, f)
            elif cur:
                spans.append(cur)
                cur = None
        if cur:
            spans.append(cur)
        L.append(f'- mostly-black frames (mean < {a.black_mean}): {sum(1 for f in good if f["black"])}')
        for s, e in spans:
            L.append(f"  - {s['name']} to {e['name']}: t+{self.since(s['t']):.0f}s to t+{self.since(e['t']):.0f}s")
        L += ['', 'Per frame (name, t+s, phase, mean brightness 0-255):']
        for f in fr:
            L.append(f"- {f['name']} t+{self.since(f['t']):.0f}s ph{self.phase_at(f['t'])} "
                     + (f"{f['mean']:.1f}{' BLACK' if f['black'] else ''}" if f['mean'] is not None else 'unreadable: ' + f['err']))

        stalls = [g for g in self.gaps if g[1] != 'frames']
        L += ['', '## 7. Verdict', '',
              f"- furthest phase reached: {phases[-1][1] if phases else 'none'}",
              f"- triggers fired: {len(trig)} ({len({e[3] for e in trig})} distinct)",
              f"- cutscenes: {kinds['cinematic_started']} started, {kinds['cinematic_skip']} skipped, {kinds['cinematic_finished']} finished",
              f"- join grant: {'yes' if kinds['join_grant'] else 'no'}",
              f"- stalls over {a.gap_s} s: {len(stalls)}" + (f" (longest {stalls[0][0]:.0f} s in {stalls[0][1]})" if stalls else ''),
              f"- black spans: {len(spans)}",
              f"- login/error screens: {len(self.screens)}",
              f"- clean stop: {'yes' if self.clean_stop else 'no'}", '']
        return '\n'.join(L)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('run_dir', type=Path)
    ap.add_argument('--gap-s', type=float, default=10, help='silence in a log that counts as a stall (default 10)')
    ap.add_argument('--first-phase-s', type=float, default=90, help='launch-to-first-phase time flagged as slow')
    ap.add_argument('--black-mean', type=float, default=8, help='mean brightness (0-255) under which a frame is black')
    ap.add_argument('--max-tiles', type=int, default=48)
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

# SPDX-License-Identifier: GPL-2.0-or-later
# ADDRESS PROVENANCE: every eboot address, offset and code site in this file is for build 56578 (the 01.33 eboot).
# Source: unverified. The PR (Broadcastsage #809) names no Ghidra export or capture; the author reports reading
# them from the client's code in one live lab session. Re-derive before trusting them (see README.md).
"""Passive frame sampler (crucible-bots): runs inside the director and body lab, nothing to start by hand.

A background thread reads the game's engine clock (tick count at *(eboot+0x26BC880)+0x0C) once a millisecond
(time.sleep(0.001), negligible CPU). At D1_FPS=30 the engine takes one tick per frame (0x594460 paces to a 33.4 ms
deadline and never skips), so every tick's arrival time is a frame time. Every 10 s it appends one line to
perf/frames-log.txt: ticks/s, median/p90/p99/max frame ms, frames over 50 and 200 ms, and the current label (what
the director or body lab is doing). Raw tick times go to perf/frames-<session>.csv. The emulator's own per-second
lines (D1_DRAW_STATS=1, set by content/prepare.py) are in its log for the same session.
"""
import os, threading, time

HERE = os.path.dirname(os.path.abspath(__file__))
CLOCK_PTR = 0x26BC880  # 56578 eboot address, unverified (no source in #809)
_started = None


class FrameSampler(threading.Thread):
    def __init__(self, p, base, label='', window=10.0):
        super().__init__(daemon=True, name='frame-sampler')
        self.p, self.base, self.label, self.window = p, base, label, window
        self.stop_flag = False
        stamp = time.strftime('%Y%m%d-%H%M%S')
        self.csv_path = os.path.join(HERE, f'frames-{stamp}.csv')
        self.log_path = os.path.join(HERE, 'frames-log.txt')

    def set_label(self, label):
        self.label = label

    def _summary(self, times, label, w0, w1):
        gaps = sorted((times[i] - times[i - 1]) * 1000 for i in range(1, len(times)))
        if not gaps:
            return f'{time.strftime("%H:%M:%S")} clock still (loading/menu) [{label}]'
        q = lambda f: gaps[min(len(gaps) - 1, int(f * len(gaps)))]
        rate = (len(times) - 1) / max(times[-1] - times[0], 1e-6)
        return (f'{time.strftime("%H:%M:%S")} {rate:5.1f} ticks/s  frame ms median {q(.5):5.1f} p90 {q(.9):5.1f} '
                f'p99 {q(.99):6.1f} max {gaps[-1]:7.1f}  >50ms {sum(g > 50 for g in gaps):3d}  '
                f'>200ms {sum(g > 200 for g in gaps):2d}  [{label}]')

    def run(self):
        try:
            import ctypes
            ctypes.windll.winmm.timeBeginPeriod(1)  # this process's sleeps only
        except Exception:
            pass
        try:
            clock = self.p.u(self.base + CLOCK_PTR, 'Q')
            last = self.p.u(clock + 0x0C, 'I')
        except Exception:
            return
        t0 = time.perf_counter()
        window_start, times, label = t0, [], self.label
        with open(self.csv_path, 'a', encoding='utf-8') as csv:
            csv.write('t_s,ticks,label\n')
            while not self.stop_flag:
                time.sleep(0.001)
                try:
                    if self.p.u(self.base + CLOCK_PTR, 'Q') != clock:
                        clock = self.p.u(self.base + CLOCK_PTR, 'Q')  # a loading transition rebuilt it
                        last = self.p.u(clock + 0x0C, 'I')
                        continue
                    t = self.p.u(clock + 0x0C, 'I')
                except Exception:
                    break  # the game is gone
                now = time.perf_counter()
                if t != last:
                    if 0 < t - last < 1000:
                        times.append(now)
                        csv.write(f'{now - t0:.4f},{t - last},{self.label}\n')
                    last = t
                if now - window_start >= self.window or self.label != label:
                    if times:
                        line = self._summary(times, label, window_start, now)
                        with open(self.log_path, 'a', encoding='utf-8') as f:
                            f.write(line + '\n')
                    csv.flush()
                    window_start, times, label = now, times[-1:], self.label


def start(game, label=''):
    """Start (once per process) and return the sampler; never raises."""
    global _started
    try:
        if _started is None or not _started.is_alive():
            _started = FrameSampler(game.p, game.base, label)
            _started.start()
        else:
            _started.set_label(label)
    except Exception:
        _started = None
    return _started


def label(text):
    if _started is not None:
        _started.set_label(text)

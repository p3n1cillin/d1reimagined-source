# SPDX-License-Identifier: GPL-2.0-or-later
"""d1-run-report.py on a synthetic run folder: tiny fake logs and three generated frames (one black)."""
import importlib.util
import json
import os
import tempfile
import unittest
from pathlib import Path

TOOL = Path(__file__).parents[1] / 'tools/ps4_setup/d1-run-report.py'
SPEC = importlib.util.spec_from_file_location('run_report', TOOL)
M = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(M)

AH = """\
2026-01-01T00:00:05.000000Z  INFO d1_activity_host: starting
2026-01-01T00:00:10.000000Z  INFO d1_activity_host::listener: AH connection from 10.0.0.2:1000
2026-01-01T00:00:11.000000Z  INFO d1_activity_host::script_bridge: the join grant: blocks 0..22
2026-01-01T00:00:12.000000Z  INFO d1_activity_host::script_bridge: act_x mission phase 0 "intro" (region Some(1))
2026-01-01T00:00:13.000000Z  INFO d1_activity_host::state: incident 2681 reported by the client
2026-01-01T00:00:14.000000Z  INFO d1_activity_host::state: incident 1726 reported by the client
2026-01-01T00:00:15.000000Z  INFO d1_activity_host::state: incident 891 reported by the client
2026-01-01T00:00:16.000000Z  INFO d1_activity_host::script_bridge: lifetime 0 -> 1 (script state 0)
2026-01-01T00:00:17.000000Z  WARN d1_activity_host::rows: udt 5 row 0x1/0x2/42 is not in the list
2026-01-01T00:00:18.000000Z  WARN d1_activity_host::rows: udt 5 row 0x1/0x2/55 is not in the list
2026-01-01T00:00:19.000000Z  INFO d1_activity_host::state: incident 3403 reported by the client
2026-01-01T00:00:19.100000Z  INFO d1_activity_host::state: player trigger 0x992bb471/0x1d/30 reported
2026-01-01T00:00:45.000000Z  INFO d1_activity_host::script_bridge: act_x mission phase 1 "next" (region Some(2))
2026-01-01T00:00:50.000000Z  ERROR d1_activity_host: boom 7
"""
EMU = """\
[Loader] <Info> (shadPS4:Main) emulator.cpp:478 Run: Starting shadps4 emulator v1 WIP
[Loader] <Info> (shadPS4:Main) emulator.cpp:480 Run: Branch test-branch
[Render.Vulkan] <Warning> (shadPS4:Main) vk.cpp:1 f: missing feature 3
[Render.Vulkan] <Warning> (shadPS4:Main) vk.cpp:1 f: missing feature 4
[Lib.Kernel] <Error> (shadPS4:Main) k.cpp:2 g: UNIMPLEMENTED sceFoo
[Lib.VideoOut] <Info> (shadPS4:Gpu) d1_draw_perf.cpp:160 MaybeLog: D1 draw stats: 45 draws/s (0 indirect)
"""


DEFAULT_FRAMES = [((200, 120, 40), 12), ((0, 0, 0), 30), ((90, 90, 200), 50)]
BASE = 1767225600   # 2026-01-01T00:00:00Z


def put_frames(boot, frames):
    from PIL import Image
    for i, (colour, secs) in enumerate(frames, 1):
        p = boot / f'frame-{i:03d}.png'
        Image.new('RGB', (32, 18), colour).save(p)
        os.utime(p, (BASE + secs, BASE + secs))


def make_run(root, stopped=True, frames=DEFAULT_FRAMES):
    run = Path(root) / 'run'
    boot = run / 'boot'
    boot.mkdir(parents=True)
    (run / 'manifest.json').write_text(json.dumps({
        'name': 'syn', 'tool': 'tool.ps1', 'createdUtc': '2026-01-01T00:00:00Z',
        'profile': 'p/full.env', 'chain': ['p/full.env'], 'overrides': ['MINUTES=5']}))
    (run / 'server.env').write_text('# c\nD1_FOO=1\nOTHER=2\n')
    (run / 'emulator.env').write_text('D1_BAR=0\n')
    (boot / 'receipt.json').write_text(json.dumps({'startedUtc': '2026-01-01T00:00:02Z', 'emulator': 'x/shad.exe'}))
    (boot / 'activity-host.log').write_text(AH, encoding='utf-8')
    (boot / 'responder.log').write_text('2026-01-01T00:00:03.000000Z  WARN  store thing 5\n2026-01-01T00:00:04.000000Z  INFO ok\n')
    (boot / 'shadnet.err.log').write_text('bad thing\n')
    (boot / 'emulator.log').write_text(EMU)
    (boot / 'input.log').write_text('2026-01-01T00:00:08.000000Z title tap\n')
    if stopped:
        (boot / 'servers-stopped.txt').write_text('stopped 2026-01-01T00:01:00.0000000Z: 1 2 alive=')
    put_frames(boot, frames)
    return run


class RunReport(unittest.TestCase):
    def go(self, args=(), builder=None, **kw):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        run = (builder or make_run)(self.tmp.name, **kw)
        self.assertEqual(M.main([str(run), *args]), 0)
        out = run / 'report'
        return out, (out / 'report.md').read_text(encoding='utf-8')

    def test_outputs_and_timeline(self):
        out, md = self.go()
        self.assertTrue((out / 'contact-sheet.png').is_file())
        tl = json.loads((out / 'timeline.json').read_text())
        kinds = [e['kind'] for e in tl]
        for k in ('phase', 'cinematic_started', 'cinematic_skip', 'cinematic_finished', 'player_trigger',
                  'join_grant', 'lifetime', 'frame', 'stop', 'input'):
            self.assertIn(k, kinds)
        self.assertEqual(set(tl[0]), {'t_utc', 't_since_launch_s', 'source', 'kind', 'detail'})
        ph = [e for e in tl if e['kind'] == 'phase']
        self.assertEqual([e['t_since_launch_s'] for e in ph], [10.0, 43.0])

    def test_sections_and_counts(self):
        _out, md = self.go()
        self.assertIn('furthest phase reached: phase 1 "next"', md)
        self.assertIn('triggers fired: 1 (1 distinct)', md)   # incident 3403 is not a second trigger
        self.assertIn('cutscenes: 1 started, 1 skipped, 1 finished', md)
        self.assertIn('clean stop: yes', md)
        self.assertIn('D1_FOO=1', md)
        self.assertNotIn('OTHER=2', md)
        self.assertIn('2 x [Render.Vulkan] vk.cpp:# f: missing feature #', md)   # deduplicated with a count
        self.assertIn('UNIMPLEMENTED', md)
        self.assertIn('26 s without a line in activity-host', md)
        self.assertIn('bad thing', md)
        self.assertIn('black spans: 1', md)

    def test_black_frame_flagged(self):
        _out, md = self.go()
        self.assertIn('frame-002.png t+28s ph0 0.0 BLACK', md)
        self.assertNotIn('frame-001.png t+10s ph0 ' + '0.0 BLACK', md)

    def test_running_run(self):
        _out, md = self.go(stopped=False)
        self.assertIn('clean stop: no', md)

    def test_problems_headline(self):
        frames = [((10, 200, 10), 100), ((10, 200, 10), 130), ((11, 200, 10), 160), ((10, 100, 10), 170),
                  ((0, 0, 0), 200), ((0, 0, 0), 260), ((0, 0, 0), 300), ((90, 90, 200), 310)]
        _out, md = self.go(['--first-phase-s', '5', '--frozen-s', '40', '--black-s', '60', '--phase-s', '20', '--stall-s', '20'],
                           frames=frames)
        self.assertIn('**Headline: PROBLEMS**', md)
        self.assertIn('slow first phase: 10 s', md)
        self.assertIn('frozen screen 60 s', md)
        self.assertIn('black screen 100 s', md)
        self.assertIn('no phase change for', md)
        self.assertIn('activity-host silent 26 s', md)

    def test_ok_headline(self):
        _out, md = self.go(['--first-phase-s', '60', '--stall-s', '60', '--phase-s', '600'])
        self.assertIn('**Headline: OK**', md)

    def test_frames_only_without_launch(self):
        def build(root):
            run = Path(root) / 'r'
            (run / 'boot').mkdir(parents=True)
            put_frames(run / 'boot', DEFAULT_FRAMES)
            return run
        _out, md = self.go(builder=build)
        self.assertIn('frame-001.png t+0s', md)
        self.assertIn('no phase reached yet', md)

    def test_never_booted_reports_refusal(self):
        def build(root):
            run = Path(root) / 'r'
            run.mkdir()
            nl = chr(10)
            bs = chr(92)
            (run / 'launcher.log').write_text(
                '2026-01-01T00:00:00.0000000Z d1-full-game nm9 (all), profile C:' + bs + 'x' + bs + 'full-game.env' + nl
                + '2026-01-01T00:00:01.0000000Z NOT READY' + nl + '- missing thing' + nl)
            (run / 'build-1.log').write_text('error[E0432]: unresolved import' + nl)
            return run
        out, md = self.go(builder=build)
        self.assertIn('Headline: NEVER BOOTED', md)
        self.assertIn('NOT READY', md)
        self.assertIn('- missing thing', md)
        self.assertIn('build-1.log: 1 build failure', md)
        self.assertIn('# Run report: nm9', md)
        self.assertIn('profile: full-game.env', md)

    def test_no_local_paths_in_report(self):
        def build(root):
            run = make_run(root)
            man = json.loads((run / 'manifest.json').read_text())
            man['overrides'] = ['server:D1_X=C:/some/where/file.bin|D:' + chr(92) + 'other' + chr(92) + 'f.bin']
            (run / 'manifest.json').write_text(json.dumps(man))
            return run
        out, md = self.go(builder=build)
        self.assertNotIn('some/where', md)
        self.assertNotIn('other', md)
        self.assertIn('<path>', md)
        self.assertIn('do not paste into the repo', md)


if __name__ == '__main__':
    unittest.main()

# SPDX-License-Identifier: GPL-2.0-or-later
"""The launcher's "Missions & strikes" start (offline): tools/launcher/activities.tsv, Start-D1Session.ps1 -Activity, and the
relay client's --activity through Start-D1ContainedBoot.ps1 -RelayActivity.

The session script runs with -DryRun only (nothing starts), against a throwaway lab folder and LOCALAPPDATA. The relay client is a
stand-in: the real d1-relay is never run, so the relay binary's own --activity flag is not needed here.
"""
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import unittest

REPO = Path(__file__).resolve().parents[1]
LAUNCHER = REPO / 'tools' / 'launcher'
SESSION = LAUNCHER / 'Start-D1Session.ps1'
BOOT = REPO / 'tools' / 'ps4_setup' / 'Start-D1ContainedBoot.ps1'
TSV = LAUNCHER / 'activities.tsv'
PWSH = shutil.which('pwsh')
WINDOWS = sys.platform == 'win32'
SECRET = 'TESTER-KEY-DO-NOT-PRINT-0123456789'
HOSTED = 'D1_SERVERS=hosted\nD1_RELAY_URL=wss://relay.example/ws\n'
KINDS = ('story', 'strike', 'raid')
LABS = ('whole-assisted', 'untested', 'untested-stand-in-start')


def rows():
    out = []
    for line in TSV.read_text(encoding='utf-8').splitlines():
        if line.strip() and not line.startswith('#'):
            out.append(line.split('\t'))
    return out


def run_pwsh(args, env=None, timeout=240):
    return subprocess.run([PWSH, '-NoProfile', *args], capture_output=True, text=True, stdin=subprocess.DEVNULL,
                          env={**os.environ, **(env or {})}, timeout=timeout)


class ActivitiesFile(unittest.TestCase):
    def test_header_licence_and_columns(self):
        text = TSV.read_text(encoding='utf-8')
        self.assertTrue(text.startswith('# SPDX-FileCopyrightText:'))
        self.assertIn('# SPDX-License-Identifier: GPL-2.0-or-later', text.split('\n')[1])
        self.assertNotIn('\r', text)
        table = rows()
        self.assertEqual(table[0], ['index', 'kind', 'name', 'identifier', 'unlock', 'lab'])
        for r in table[1:]:
            self.assertEqual(len(r), 6, r)

    def test_rows_are_valid_and_unique(self):
        table = rows()[1:]
        self.assertEqual(len(table), 56)   # 56 is the current table's row count: change it with the table (612 Ritual of Sacrifice dropped: cut content)
        self.assertEqual(len([r for r in table if r[1] == 'story']), 44)   # every story mission players had (45 story worlds minus 612, cut content)
        seen = set()
        for index, kind, name, identifier, unlock, lab in table:
            self.assertTrue(index.isdigit() and 1 <= int(index) <= 65535, index)
            self.assertNotIn(index, seen)
            seen.add(index)
            self.assertIn(kind, KINDS)
            self.assertTrue(name and identifier)
            self.assertTrue(unlock == '-' or re.fullmatch(r'\d+(,\d+)*', unlock), unlock)
            self.assertIn(lab, LABS)
            if lab != 'whole-assisted':
                self.assertEqual((kind, unlock), ('story', '-'), r'only story rows are untested, and their flags are not known yet')
        for kind in KINDS:
            self.assertTrue([r for r in table if r[1] == kind], kind)


@unittest.skipUnless(PWSH and WINDOWS, 'the session script is a Windows script')
class SessionActivity(unittest.TestCase):
    """Start-D1Session.ps1 -Activity: where it is allowed, what it validates, and what it hands on."""

    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.tmp = Path(self._tmp.name)
        self.addCleanup(self._tmp.cleanup)
        self.appdata = self.tmp / 'localappdata'
        (self.appdata / 'd1reimagined').mkdir(parents=True)
        (self.appdata / 'd1reimagined' / 'tester-key.txt').write_text(SECRET + '\n')
        self.lab = self.tmp / 'lab'
        self.lab.mkdir()

    def dry(self, session, activity, settings=HOSTED):
        (self.tmp / 'launcher.env').write_text(settings, encoding='utf-8')
        args = ['-File', str(SESSION), '-Session', session, '-Name', 't-act', '-Settings', str(self.tmp / 'launcher.env'), '-DryRun']
        if activity is not None:
            args[4:4] = ['-Activity', str(activity)]
        return run_pwsh(args, {'D1_ROOT': str(self.lab), 'LOCALAPPDATA': str(self.appdata)}, timeout=300)

    def test_the_activity_reaches_the_relay_args_and_the_discord_status(self):
        r = self.dry('mission1', 168)
        out = r.stdout + r.stderr
        self.assertEqual(r.returncode, 0, out)
        boot_or_agr = next(l for l in out.splitlines() if 'd1-agr-run.ps1 -Name' in l)
        self.assertIn('-RelayActivity 168', boot_or_agr)
        self.assertIn('-RelaySession mission1', boot_or_agr)
        self.assertIn('--session mission1 --activity 168', out)    # the relay client's line in the dry run (the address is hidden)
        self.assertIn('activity 168 (The Dark Within)', out)
        self.assertRegex(out, r'D1_DISCORD_STATE\s+The Dark Within')
        self.assertNotIn('relay.example', out)
        self.assertNotIn(SECRET, out)

    def test_every_listed_activity_is_accepted(self):
        for index, kind, name, *_ in rows()[1:]:
            with self.subTest(index=index):
                r = self.dry('mission1', index)
                self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
                self.assertIn(f'-RelayActivity {index}', r.stdout)
                self.assertRegex(r.stdout, r'D1_DISCORD_STATE\s+' + re.escape(name))

    def test_no_activity_is_the_start_as_it_was(self):
        for activity in (None, 0):
            r = self.dry('mission1', activity)
            out = r.stdout + r.stderr
            self.assertEqual(r.returncode, 0, out)
            self.assertNotIn('RelayActivity', out)
            self.assertNotIn('--activity', out)
            self.assertRegex(out, r'D1_DISCORD_STATE\s+A Guardian Rises')

    def test_an_activity_needs_the_mission1_session(self):
        for session in ('orbit', 'tower'):
            r = self.dry(session, 168)
            self.assertNotEqual(r.returncode, 0, session)
            self.assertIn('-Activity 168 needs -Session mission1', r.stdout + r.stderr)

    def test_an_activity_needs_our_servers(self):
        for settings in ('', 'D1_SERVERS=local\n'):
            r = self.dry('mission1', 168, settings)
            self.assertNotEqual(r.returncode, 0, settings)
            self.assertIn('needs hosted servers', r.stdout + r.stderr)

    def test_an_index_that_is_not_listed_or_not_positive_is_refused(self):
        for index, text in ((9999, 'is not in tools/launcher/activities.tsv'), (-5, 'is not valid')):
            r = self.dry('mission1', index)
            self.assertNotEqual(r.returncode, 0, index)
            self.assertIn(text, r.stdout + r.stderr)


class BootActivity(unittest.TestCase):
    """Start-D1ContainedBoot.ps1: -RelayActivity becomes the relay client's --activity (read as text; the relay's own line is tested in
    test_hosted_session.py against the relay stand-in)."""

    def test_the_param_and_the_relay_arguments(self):
        text = BOOT.read_text(encoding='utf-8')
        self.assertRegex(text, r'\[ValidateRange\(0, 65535\)\]\[int\]\$RelayActivity = 0')
        self.assertIn("if ($Activity -gt 0) { $relayWords += @('--activity', [string]$Activity) }", text)
        self.assertRegex(text, r'\$relayRun = Start-D1Relay [^\n]*\$LowPortOffset \$RelayActivity')
        self.assertIn("-RelayActivity needs -Hosted and -RelaySession mission1", text)

    def test_each_hop_forwards_it_only_when_given(self):
        agr = (REPO / 'tools' / 'ps4_setup' / 'd1-agr-run.ps1').read_text(encoding='utf-8')
        served = (REPO / 'tools' / 'ps4_setup' / 'd1-lab-served.ps1').read_text(encoding='utf-8')
        for text in (agr, served):
            self.assertRegex(text, r'\[ValidateRange\(0, 65535\)\]\[int\]\$RelayActivity = 0')
            self.assertIn("-RelayActivity needs -Hosted and -RelaySession mission1", text)
        self.assertIn("if ($RelayActivity -gt 0) { $served += @('-RelayActivity', \"$RelayActivity\") }", agr)
        self.assertIn('if ($RelayActivity -gt 0) { $relayBoot.RelayActivity = $RelayActivity }', served)

    def test_the_launcher_passes_it_only_for_an_activity(self):
        text = SESSION.read_text(encoding='utf-8')
        self.assertIn("if ($Activity -gt 0) { $agr += @('-RelayActivity', \"$Activity\") }", text)


class LinuxLauncher(unittest.TestCase):
    """linux/d1-launcher.py reads the same table and marks the untested rows (read as text and by running read_activities' rules)."""

    def test_the_marker_words_and_the_lab_check(self):
        text = (REPO / 'linux' / 'd1-launcher.py').read_text(encoding='utf-8')
        self.assertIn('LAB_VALUES = ("whole-assisted", "untested", "untested-stand-in-start")', text)
        self.assertIn('"untested": "(untested)"', text)
        self.assertIn('"untested-stand-in-start": "(untested, placeholder start)"', text)
        self.assertIn('col[5] not in LAB_VALUES', text)

    def test_the_untested_rows_are_in_the_table_with_their_markers(self):
        table = {r[0]: r for r in rows()[1:]}
        self.assertEqual(table['164'][5], 'untested')
        self.assertEqual(table['387'][5], 'untested-stand-in-start')
        self.assertEqual(len([r for r in table.values() if r[5] == 'untested']), 23)
        self.assertEqual(len([r for r in table.values() if r[5] == 'untested-stand-in-start']), 5)
        self.assertNotIn('612', table)   # Ritual of Sacrifice: cut from the game, stand-in start only


class LauncherSource(unittest.TestCase):
    """The launcher's C++, read as text: the flag, the home screen's Play rule, the picker's start and the report words."""

    def test_the_flag_the_tile_and_the_request(self):
        main = (LAUNCHER / 'src' / 'destiny_main.cpp').read_text(encoding='utf-8')
        self.assertIn('L"--activity"', main)
        self.assertIn('start(d1l::Session::Mission1, pick.index)', main)
        home = (LAUNCHER / 'src' / 'home_ui.cpp').read_text(encoding='utf-8')
        # the home screen has Play only (the picker stays for the command line): no shortcut tiles, Play follows the first-playthrough rule
        self.assertNotIn('Jump straight in', home)
        self.assertNotIn('kShowShortcuts', home)
        self.assertIn('d1l::sessionForPlay(', home)
        picker = (LAUNCHER / 'src' / 'activity_picker.cpp').read_text(encoding='utf-8')
        self.assertIn('if ((play || enter) && canPlay)', picker)   # Enter and a double-click are gated like the Play button
        self.assertIn('d1l::labMarker(', picker)                     # an untested row says so beside its name
        self.assertNotIn('_wtoi', main)                              # --activity is parsed by parseActivityIndex (digits only)
        self.assertIn('d1l::parseActivityIndex(', main)
        sess = (LAUNCHER / 'src' / 'session.cpp').read_text(encoding='utf-8')
        self.assertIn('"-Activity"', sess)


if __name__ == '__main__':
    unittest.main()

# SPDX-License-Identifier: GPL-2.0-or-later
"""Update-D1EmulatorUsers (D1Paths.ps1) signs user 1000 in to the local shadNet (offline: temp files only).

Also checks the boot calls it only in tester mode with an emulator, right after Update-D1EmulatorConfig.
"""
import json
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import unittest

REPO = Path(__file__).resolve().parents[1]
SETUP = REPO / 'tools' / 'ps4_setup'
BOOT = SETUP / 'Start-D1ContainedBoot.ps1'
PWSH = shutil.which('pwsh') or shutil.which('powershell')
WANT = {'shadnet_enabled': True, 'shadnet_npid': 'D1Guardian', 'shadnet_password': 'd1-local'}


def run(path):
    code = ". '%s'; Update-D1EmulatorUsers '%s'" % (SETUP / 'D1Paths.ps1', path)
    return subprocess.run([PWSH, '-NoProfile', '-NonInteractive', '-Command', code],
                          capture_output=True, text=True, timeout=120, stdin=subprocess.DEVNULL)


@unittest.skipUnless(PWSH, 'pwsh is not installed')
class UpdateUsers(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.path = Path(self._tmp.name) / 'user' / 'users.json'

    def user(self, uid=1000):
        users = json.loads(self.path.read_text(encoding='utf-8'))['Users']['user']
        return next(u for u in users if u['user_id'] == uid)

    def test_missing_file_is_created_with_defaults_and_user_1000_signed_in(self):
        r = run(self.path)
        self.assertEqual(r.stdout.strip(), 'created', r.stderr)
        data = json.loads(self.path.read_text(encoding='utf-8'))
        self.assertEqual(set(data), {'Users'})
        self.assertEqual(set(data['Users']), {'commit_hash', 'user'})
        self.assertEqual([u['user_id'] for u in data['Users']['user']], [1000, 1001, 1002, 1003])
        for k, v in WANT.items():
            self.assertEqual(self.user()[k], v)
        self.assertFalse(self.user(1001)['shadnet_enabled'])
        self.assertEqual(self.user()['user_name'], 'shadPS4')

    def test_existing_file_keeps_other_users_and_keys(self):
        self.path.parent.mkdir(parents=True)
        doc = {'Users': {'commit_hash': 'abc', 'extra': 7, 'user': [
            {'user_id': 1000, 'user_name': 'Me', 'user_color': 3, 'shadnet_enabled': False, 'custom': 'x'},
            {'user_id': 1001, 'user_name': 'Other', 'shadnet_enabled': False}]}, 'Other': {'a': 1}}
        self.path.write_text(json.dumps(doc), encoding='utf-8')
        r = run(self.path)
        self.assertEqual(r.stdout.strip(), 'updated', r.stderr)
        got = json.loads(self.path.read_text(encoding='utf-8'))
        expect = json.loads(json.dumps(doc))
        expect['Users']['user'][0].update(WANT)
        self.assertEqual(got, expect)

    def test_dates_stay_date_only_strings(self):
        # PowerShell 7.0-7.4 parse "1994-01-01" as a DateTime; the fork wants exactly YYYY-MM-DD back.
        self.path.parent.mkdir(parents=True)
        doc = {'Users': {'commit_hash': '', 'user': [
            {'user_id': 1000, 'np_date_of_birth': '1994-01-01', 'shadnet_enabled': False},
            {'user_id': 1001, 'np_date_of_birth': '2001-12-31', 'shadnet_enabled': False}]}}
        self.path.write_text(json.dumps(doc), encoding='utf-8')
        r = run(self.path)
        self.assertEqual(r.stdout.strip(), 'updated', r.stderr)
        self.assertEqual(self.user()['np_date_of_birth'], '1994-01-01')
        self.assertEqual(self.user(1001)['np_date_of_birth'], '2001-12-31')

    def test_already_correct_file_is_unchanged(self):
        run(self.path)
        before = self.path.read_bytes()
        r = run(self.path)
        self.assertEqual(r.stdout.strip(), 'unchanged', r.stderr)
        self.assertEqual(self.path.read_bytes(), before)

    def test_invalid_json_throws_and_changes_nothing(self):
        self.path.parent.mkdir(parents=True)
        self.path.write_text('{"Users": ', encoding='utf-8')
        r = run(self.path)
        self.assertNotEqual(r.returncode, 0)
        self.assertIn('not valid JSON', r.stderr + r.stdout)
        self.assertEqual(self.path.read_text(encoding='utf-8'), '{"Users": ')


def run_home(user_dir):
    code = ". '%s'; Initialize-D1EmulatorHome '%s'" % (SETUP / 'D1Paths.ps1', user_dir)
    return subprocess.run([PWSH, '-NoProfile', '-NonInteractive', '-Command', code],
                          capture_output=True, text=True, timeout=120, stdin=subprocess.DEVNULL)


@unittest.skipUnless(PWSH, 'pwsh is not installed')
class EmulatorHome(unittest.TestCase):
    """Initialize-D1EmulatorHome: without home\\1000 a fresh emulator stops at a modal Save Migration question."""

    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.user = Path(self._tmp.name) / 'user'

    def test_fresh_folder_gets_the_four_default_homes(self):
        r = run_home(self.user)
        self.assertEqual(r.stdout.strip(), 'created', r.stderr)
        for uid in (1000, 1001, 1002, 1003):
            for sub in ('savedata', 'trophy', 'inputs'):
                self.assertTrue((self.user / 'home' / str(uid) / sub).is_dir(), (uid, sub))

    def test_existing_home_is_left_alone(self):
        save = self.user / 'home' / '1000' / 'savedata' / 'keep.bin'
        save.parent.mkdir(parents=True)
        save.write_bytes(b'x')
        r = run_home(self.user)
        self.assertEqual(r.stdout.strip(), 'unchanged', r.stderr)
        self.assertEqual(save.read_bytes(), b'x')
        self.assertFalse((self.user / 'home' / '1001').exists())


class BootCall(unittest.TestCase):
    def test_home_folders_made_in_tester_mode_after_users(self):
        text = BOOT.read_text(encoding='utf-8')
        self.assertRegex(text, r"\$receipt\.emulatorUsers = Update-D1EmulatorUsers \(Join-Path \$userDir 'users\.json'\)\r?\n(?:\s*(?:#|Write-D1BootProgress )[^\n]*\n)*\s*\$receipt\.emulatorHome = Initialize-D1EmulatorHome \$userDir\r?\n(?:\s*(?:#|Write-D1BootProgress )[^\n]*\n)*\s*\}")
        self.assertEqual(text.count('Initialize-D1EmulatorHome'), 1)

    def test_called_only_in_tester_mode_with_emulator_after_config(self):
        text = BOOT.read_text(encoding='utf-8')
        self.assertRegex(text, r"if \(\$Tester -and -not \$NoEmulator\) \{(?:\s*(?:#|Write-D1BootProgress )[^\n]*\n)*\s*\$receipt\.emulatorConfig = Update-D1EmulatorConfig[^\n]*\n(?:\s*(?:#|Write-D1BootProgress )[^\n]*\n)*\s*\$receipt\.emulatorUsers = Update-D1EmulatorUsers \(Join-Path \$userDir 'users\.json'\)")
        self.assertEqual(text.count('Update-D1EmulatorUsers'), 1)


if __name__ == '__main__':
    unittest.main()

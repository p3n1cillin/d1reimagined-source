# SPDX-License-Identifier: GPL-2.0-or-later
"""Start-D1ContainedBoot.ps1 waits for the activity host before the emulator starts (offline: reads the script text).

A tester pressing X at the title before the host listened got error Currant.
"""
from pathlib import Path
import re
import unittest

REPO = Path(__file__).resolve().parents[1]
SCRIPT = REPO / 'tools' / 'ps4_setup' / 'Start-D1ContainedBoot.ps1'
AGR = REPO / 'tools' / 'ps4_setup' / 'd1-agr-run.ps1'


class ContainedBootReady(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.text = SCRIPT.read_text(encoding='utf-8')
        start = cls.text.index("$deadline = (Get-Date).AddSeconds($(if ($ActivityHost)")
        end = cls.text.index("'ready' | Set-Content")
        cls.wait = cls.text[start:end]

    def test_host_process_is_kept_and_joins_the_server_list(self):
        self.assertIn('$ahProc = Start-Process', self.text)
        self.assertIn('$winServers += $ahProc', self.text)

    def test_ready_requires_the_host_listener_on_the_lab_address(self):
        self.assertRegex(self.wait, r'\$_\.OwningProcess -eq \$ahProc\.Id -and \$_\.LocalAddress -eq \$LabIp -and \$_\.LocalPort -eq 4110')

    def test_deadline_is_600_with_host_and_240_without(self):
        self.assertRegex(self.wait, r'\$\(if \(\$ActivityHost\) \{ 600 \} else \{ 240 \}\)')

    def test_host_exit_fails_at_once_naming_host_and_log(self):
        self.assertRegex(self.wait, r'\$ActivityHost -and \$ahProc\.HasExited\) \{ Stop-WinServers; throw \$ahMessage')
        m = re.search(r'\$ahMessage = "([^"]*)"', self.text)
        self.assertTrue(m)
        self.assertIn('activity host', m.group(1))
        self.assertIn('activity-host.log', m.group(1))

    def test_progress_line(self):
        self.assertIn('waiting for the activity host to finish starting', self.wait)

    def test_listeners_checks_follow_the_wait(self):
        # the local servers' branch (the hosted relay's has its own check, after the relay's ready line)
        start = self.text.index(self.wait)
        self.assertLess(start, self.text.index("'listeners.txt'", start))
        self.assertLess(self.text.index("'listeners.txt'", start), self.text.index("'ready' | Set-Content"))

    def test_wsl_branch_has_no_activity_host(self):
        sh = (REPO / 'tools' / 'ps4_setup' / 'wsl-servers-loopback.sh').read_text(encoding='utf-8')
        self.assertIn('D1_ACTIVITY_HOST=0', sh)

    def test_agr_run_comment_mentions_the_boot_wait(self):
        self.assertIn('now waits for the host too', AGR.read_text(encoding='utf-8'))


if __name__ == '__main__':
    unittest.main()

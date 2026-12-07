# SPDX-License-Identifier: GPL-2.0-or-later
"""d1-agr-run.ps1's WaitFor and WaitForHost return only the answer (offline: the functions are extracted and run with a 1 s limit)."""
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import unittest

REPO = Path(__file__).resolve().parents[1]
AGR = REPO / 'tools' / 'ps4_setup' / 'd1-agr-run.ps1'
PWSH = shutil.which('pwsh')


def function(text, name):
    m = re.search(r'^function ' + re.escape(name) + r'\b.*?^}', text, re.S | re.M)
    assert m, name + ' not found'
    return m.group(0)


@unittest.skipUnless(PWSH, 'pwsh is not on PATH')
class WaitReturnsOnlyTheAnswer(unittest.TestCase):
    """WaitFor and WaitForHost said their timeout through Say, whose text joined the return value: `-not @('TIMEOUT...', $false)` is
    $false, so a local start that timed out went on (to press keys at a window that was not there). Run extracted, with a 1 s limit."""

    @classmethod
    def setUpClass(cls):
        text = AGR.read_text(encoding='utf-8')
        cls.funcs = '\n'.join(function(text, n) for n in ('WaitFor', 'WaitForHost'))

    def run_with(self, tail):
        with tempfile.TemporaryDirectory() as tmp:
            say = Path(tmp) / 'say.log'
            script = ("$runStartedAt = Get-Date; $L = Join-Path $env:H_TMP 'no-such-log.txt'; $hostExe = Join-Path $env:H_TMP 'no-host.exe'\n"
                      "function Stop-IfHostedFailed { }\n"
                      "function Say($m) { $m; Add-Content -LiteralPath $env:H_SAY -Value $m }\n"
                      + self.funcs + "\n" + tail + "\n")
            r = subprocess.run([PWSH, '-NoProfile', '-NonInteractive', '-Command', script], capture_output=True, text=True,
                               stdin=subprocess.DEVNULL, env=dict(os.environ, H_TMP=tmp, H_SAY=str(say)), timeout=120)
            return r, (say.read_text() if say.exists() else '')

    def test_a_timeout_returns_one_false_and_still_says_so(self):
        for call, word in (("WaitFor 'never-in-the-log' 1", 'TIMEOUT waiting for never-in-the-log'), ('WaitForHost 1', 'TIMEOUT waiting for this run')):
            with self.subTest(call=call):
                r, said = self.run_with(f'$r = @({call}); "count=$($r.Count) value=$($r[0])"')
                self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
                self.assertIn('count=1 value=False', r.stdout)
                self.assertIn(word, r.stdout)   # on the console
                self.assertIn(word, said)       # and in launcher.log (Say's own write)

    def test_the_local_caller_exits_2_on_a_timeout(self):
        for call in ("WaitFor 'never-in-the-log' 1", 'WaitForHost 1'):
            with self.subTest(call=call):
                r, _ = self.run_with(f"if (-not ({call})) {{ exit 2 }}\n'went on'")
                self.assertEqual(r.returncode, 2, r.stdout + r.stderr)
                self.assertNotIn('went on', r.stdout)

    def test_every_say_in_a_wait_function_stays_off_the_return_value(self):
        text = AGR.read_text(encoding='utf-8')
        for name in ('WaitFor', 'WaitForHost'):
            for line in function(text, name).splitlines():
                if re.search(r'\bSay\b', line) and not line.lstrip().startswith('function'):
                    self.assertIn('| Out-Host', line, line)




if __name__ == '__main__':
    unittest.main()

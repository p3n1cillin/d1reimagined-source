# SPDX-License-Identifier: GPL-2.0-or-later
"""A lab or release folder with a blank in its path: the mission1 start quotes what it hands to child processes (offline; nothing is launched)."""
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import unittest

REPO = Path(__file__).resolve().parents[1]
PATHS = REPO / 'tools' / 'ps4_setup' / 'D1Paths.ps1'
AGR = REPO / 'tools' / 'ps4_setup' / 'd1-agr-run.ps1'
SESSION = REPO / 'tools' / 'launcher' / 'Start-D1Session.ps1'
BOOT = REPO / 'tools' / 'ps4_setup' / 'Start-D1ContainedBoot.ps1'
PWSH = shutil.which('pwsh')


def function(text, name):
    m = re.search(r'^function ' + re.escape(name) + r'\b.*?^}', text, re.S | re.M)
    assert m, name + ' not found'
    return m.group(0)


def run_pwsh(script, *args, env=None):
    return subprocess.run([PWSH, '-NoProfile', '-NonInteractive', '-File', script, *args], capture_output=True, text=True,
                          stdin=subprocess.DEVNULL, timeout=120, env=env)


@unittest.skipUnless(PWSH, 'pwsh is not on PATH')
class QuotingHelper(unittest.TestCase):
    CASES = ['plain', r'X:\Some folder\D1Reimagined-tester', 'trailing blank\\dir\\', 'a "quoted" word',
             'back\\\\"slash quote', 'tab\there', '', 'x,D1_A=X:\\a b\\c', 'ends with quote"']

    def test_round_trip_through_a_child_process(self):
        with tempfile.TemporaryDirectory() as tmp:
            echo = Path(tmp) / 'echo.ps1'
            echo.write_text('$args | ConvertTo-Json -AsArray -Compress\n', encoding='utf-8')
            driver = Path(tmp) / 'driver.ps1'
            driver.write_text(
                "param($Echo, $CasesJson)\n. $env:H_PATHS\n"
                "$cases = @(ConvertFrom-Json $CasesJson)\n"
                "$line = (@('-NoProfile', '-NonInteractive', '-File', $Echo) + $cases | ForEach-Object { ConvertTo-D1ProcessArg $_ }) -join ' '\n"
                "$psi = [Diagnostics.ProcessStartInfo]::new((Get-Command pwsh).Source, $line)\n"
                "$psi.RedirectStandardOutput = $true; $psi.UseShellExecute = $false\n"
                "$p = [Diagnostics.Process]::Start($psi); $p.StandardOutput.ReadToEnd(); $p.WaitForExit()\n", encoding='utf-8')
            r = run_pwsh(str(driver), str(echo), json.dumps(self.CASES), env=dict(os.environ, H_PATHS=str(PATHS)))
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertEqual(json.loads(r.stdout), self.CASES)

    def test_quoted_only_when_needed(self):
        with tempfile.TemporaryDirectory() as tmp:
            s = Path(tmp) / 't.ps1'
            s.write_text(". '" + str(PATHS).replace("'", "''") + "'\nConvertTo-D1ProcessArg 'X:\\no\\blank'\nConvertTo-D1ProcessArg 'a b\\'\n",
                         encoding='utf-8')
            r = run_pwsh(str(s))
            self.assertEqual(r.stdout.splitlines(), ['X:\\no\\blank', '"a b\\\\"'])


@unittest.skipUnless(PWSH, 'pwsh is not on PATH')
class GetShortPathNeverRefuses(unittest.TestCase):
    def test_blank_path_without_a_short_name_is_returned(self):
        # No such drive or folder: no 8.3 name can be produced (and off Windows there is no COM at all). It used to throw.
        body = function(SESSION.read_text(encoding='utf-8'), 'Get-ShortPath')
        self.assertNotIn('throw', body)
        with tempfile.TemporaryDirectory() as tmp:
            s = Path(tmp) / 't.ps1'
            s.write_text('$DryRun = $false\n' + body + "\n$p = 'Q:\\no such folder\\ps4\\fixtures\\56578'\n(Get-ShortPath $p) -eq $p\n",
                         encoding='utf-8')
            r = run_pwsh(str(s))
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertEqual(r.stdout.strip(), 'True')

    def test_path_without_blank_is_untouched(self):
        body = function(SESSION.read_text(encoding='utf-8'), 'Get-ShortPath')
        with tempfile.TemporaryDirectory() as tmp:
            s = Path(tmp) / 't.ps1'
            s.write_text(body + "\nGet-ShortPath 'X:\\plain\\dir'\n", encoding='utf-8')
            self.assertEqual(run_pwsh(str(s)).stdout.strip(), 'X:\\plain\\dir')


class ChildArgumentsAreQuoted(unittest.TestCase):
    """Static: every Start-Process argument list that can hold a path goes through the helper."""

    def test_agr_run(self):
        text = AGR.read_text(encoding='utf-8')
        self.assertRegex(text, r'Start-Process pwsh [^\n]*-ArgumentList @\(\$served \| ForEach-Object \{ ConvertTo-D1ProcessArg \$_ \}\)')
        self.assertRegex(text, r'Start-Process python -ArgumentList @\(\$a \| ForEach-Object \{ ConvertTo-D1ProcessArg \$_ \}\)')
        self.assertNotRegex(text, r'-ArgumentList \$(served|a)\b')

    def test_session_watch(self):
        text = SESSION.read_text(encoding='utf-8')
        self.assertIn('ConvertTo-D1ProcessArg $_', text)
        self.assertNotIn('no 8.3 short name', text)
        self.assertNotIn('still has a blank', text)

    def test_contained_boot(self):
        # The responder's certificate paths are under the run folder, which can have a blank; the relay's words share the helper.
        text = BOOT.read_text(encoding='utf-8')
        self.assertRegex(text, r"\$cert = @\('--cert', \(ConvertTo-D1ProcessArg \(Join-Path \$out 'tls\.crt'\)\), '--key', \(ConvertTo-D1ProcessArg \(Join-Path \$out 'tls\.key'\)\)\)")
        self.assertIn('function Format-RelayArg([string]$v) { ConvertTo-D1ProcessArg $v }', text)


if __name__ == '__main__':
    unittest.main()

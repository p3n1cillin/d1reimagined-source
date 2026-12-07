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




@unittest.skipUnless(PWSH, 'pwsh is not on PATH')
class StartFlowLimits(unittest.TestCase):
    """The caller side: the section of d1-agr-run.ps1 from the start waits to the prologue, run with stubbed waits (no real waiting: Start-Sleep
    is a no-op, and the limits are injected through the script's own parameters)."""

    @classmethod
    def setUpClass(cls):
        text = AGR.read_text(encoding='utf-8')
        m = re.search(r'^# --- the waits of the start ---\n.*?(?=^\$w = \$null)', text, re.S | re.M)
        assert m, 'the start section was not found'
        cls.region = m.group(0)
        cls.state = function(text, 'Get-D1ClientState')
        cls.text = text

    def run_flow(self, host=900, world=900, no_auto_skip=False, hosted=False, sim_start=0, log_tail="Entering state 'character:prologue'",
                 moves_after_skip=0):
        """sim_start: the seconds the start really takes (the stubbed bootflow wait succeeds when its limit covers it)."""
        with tempfile.TemporaryDirectory() as tmp:
            log = Path(tmp) / 'shad_log.txt'
            log.write_text(f"[x] <Info> state_manager: {log_tail} for reason 'normal_flow'.\n")
            script = (
                f"$HostTimeoutSeconds = {host}; $WorldTimeoutSeconds = {world}; $NoAutoSkip = ${str(no_auto_skip).lower()}; $Hosted = ${str(hosted).lower()}\n"
                f"$L = '{log}'; $script:skips = 0\n"
                "function Start-Sleep { }\n"
                "function Publish-BootFolder { }\n"
                "function Stop-HostedStart($why) { Write-Host \"STOPPED $why\"; exit 2 }\n"
                "function Say($m) { $m }\n"
                "$pad = { }\n"
                "function Skip { $script:skips++; if ($script:skips -eq " + str(moves_after_skip) + ") "
                "{ Add-Content -LiteralPath $L -Value \"[x] Entering state 'activity:in_world' for reason 'normal_flow'.\" } }\n"
                "function WaitFor($p, $s) { Write-Host \"WAITFOR $p|$s\"\n"
                "    if ($p -like '*bootflow:start*') { return ($s -ge " + str(sim_start) + ") }\n"
                "    if ($p -like 'Leaving*') { return $false }\n"
                "    $true }\n"
                "function WaitForHost($s) { Write-Host \"HOST $s\"; $true }\n"
                + self.state + "\n" + self.region +
                "\nWrite-Host \"LIMITS $PrologueWaitSeconds $InWorldWaitSeconds $TeleportWaitSeconds\"\nWrite-Host \"SKIPS $($script:skips)\"\n")
            return subprocess.run([PWSH, '-NoProfile', '-NonInteractive', '-Command', script], capture_output=True, text=True,
                                  stdin=subprocess.DEVNULL, env=dict(os.environ), timeout=120)

    def test_a_local_start_whose_host_takes_longer_than_300_s_is_not_aborted(self):
        # the start really takes 310 s; the host limit is 20 s here, so the limit is 20 + 300 = 320 s
        r = self.run_flow(host=20, sim_start=310)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn("WAITFOR Entering state 'bootflow:start'|320", r.stdout)
        self.assertIn('HOST 20', r.stdout)
        self.assertLess(r.stdout.index('bootflow:start'), r.stdout.index('HOST 20'))   # the order of the waits is unchanged

    def test_a_local_start_that_never_comes_still_ends_with_2(self):
        r = self.run_flow(host=20, sim_start=100000)
        self.assertEqual(r.returncode, 2, r.stdout + r.stderr)
        self.assertNotIn('HOST', r.stdout)

    def test_the_local_start_limit_is_the_host_limit_plus_300(self):
        for host, want in ((900, 1200), (1800, 2100)):   # the default, and what Start-D1Session.ps1 passes
            with self.subTest(host=host):
                r = self.run_flow(host=host)
                self.assertIn(f"bootflow:start'|{want}", r.stdout)
        self.assertIn("'-HostTimeoutSeconds', '1800'", (REPO / 'tools' / 'launcher' / 'Start-D1Session.ps1').read_text(encoding='utf-8'))

    def test_hosted_keeps_its_own_limit_and_never_waits_for_a_local_host(self):
        r = self.run_flow(hosted=True)
        self.assertIn("bootflow:start'|480", r.stdout)
        self.assertNotIn('HOST ', r.stdout)

    def test_the_other_limits(self):
        for world, auto, want in ((900, False, '900 1800 600'), (3000, False, '3000 3000 600'), (900, True, '900 1800 1800')):
            with self.subTest(world=world, no_auto_skip=auto):
                r = self.run_flow(world=world, no_auto_skip=auto)
                self.assertIn('LIMITS ' + want, r.stdout, r.stdout + r.stderr)
        self.assertIn('''WaitFor "Entering state 'activity:in_world'" $InWorldWaitSeconds''', self.text)
        self.assertIn('''WaitFor "transitioning:teleportation' due to completed" $TeleportWaitSeconds''', self.text)

    def test_the_prologue_retry_is_bounded_by_its_four_tries(self):
        r = self.run_flow()   # the newest state stays character:prologue and the client never leaves it
        self.assertIn('SKIPS 4', r.stdout, r.stdout + r.stderr)
        self.assertNotIn('prologue skipped', r.stdout)

    def test_the_prologue_retry_presses_nothing_once_the_state_has_moved_on(self):
        r = self.run_flow(log_tail="Entering state 'activity:in_world'")
        self.assertIn('SKIPS 0', r.stdout, r.stdout + r.stderr)
        self.assertIn('prologue skipped', r.stdout)
        r = self.run_flow(moves_after_skip=2)   # the second press works: no third
        self.assertIn('SKIPS 2', r.stdout, r.stdout + r.stderr)
        self.assertIn('prologue skipped', r.stdout)

    def test_an_unknown_state_presses_nothing(self):
        r = self.run_flow(log_tail='the client says nothing about its state')   # no "Entering state" line: the state is $null
        self.assertIn('SKIPS 0', r.stdout, r.stdout + r.stderr)
        self.assertIn('the client state is not known; no key pressed', r.stdout)

    def test_a_person_watching_the_prologue_gets_no_presses_at_all(self):
        r = self.run_flow(no_auto_skip=True)
        self.assertIn('SKIPS 0', r.stdout, r.stdout + r.stderr)


if __name__ == '__main__':
    unittest.main()

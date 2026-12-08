# SPDX-License-Identifier: GPL-2.0-or-later
"""The boot says why the emulator ended or never opened a window (offline: stand-in emulators and servers, never the real ones).

  * the exit-code table, the two lines of emulator-exit.log and the refusal text, as pure functions extracted from the boot script;
  * the boot against a stand-in emulator that ends before it has a window with a chosen code (hosted and local servers): the exact
    files, the text in boot-refused.txt, the servers stopped by their pids, standard error captured;
  * a window and a normal end (code 0, window=yes), the session stopping the emulator, an emulator that never starts at all, and an
    emulator that is alive without a window (a note, no stop);
  * d1-agr-run.ps1 ending at once on that text for local servers as for hosted ones, and on nothing else for local servers.

Nothing here depends on how fast the machine is: the stand-in's life starts after its window exists, and a code is checked, never a time.
"""
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parent))
import test_hosted_contained as thc

REPO = Path(__file__).resolve().parents[1]
SETUP = REPO / 'tools' / 'ps4_setup'
BOOT = thc.BOOT
AGR = SETUP / 'd1-agr-run.ps1'
PWSH = thc.PWSH
WINPS = shutil.which('powershell')

SERVER_CS = r'''
using System.Threading;
class P { static int Main() { Thread.Sleep(120000); return 0; } }
'''

# (code as the unsigned Windows status, the plain words); the table of the brief.
TABLE = [
    (0xC0000135, 'a DLL is missing'),
    (0xC000007B, 'a damaged or wrong-architecture DLL'),
    (0xC0000142, 'a DLL failed to start'),
    (0xC0000005, 'crashed (access violation)'),
    (0xC000001D, 'the game ended itself after a fatal error, or the processor lacks an instruction the emulator needs'),
    (0xC0000409, 'stopped itself after an internal error'),
    (0xC0000374, 'crashed (heap corruption)'),
    (0x40010004, 'ended by Windows or another program'),
    (0xC000013A, 'closed from the console'),
    (0, 'closed normally'),
    (1, 'ended with an error'),
]


def signed(code):
    return code - (1 << 32) if code >= (1 << 31) else code


def ps(command, exe=None):
    return subprocess.run([exe or PWSH, '-NoProfile', '-NonInteractive', '-Command', command], capture_output=True, text=True,
                          stdin=subprocess.DEVNULL, timeout=120)


def function(text, name):
    m = re.search(r'^function ' + re.escape(name) + r'\b.*?^}', text, re.S | re.M)
    assert m, name + ' not found'
    return m.group(0)


def real_processes():
    r = subprocess.run([PWSH, '-NoProfile', '-NonInteractive', '-Command',
                        'Get-Process shadPS4,d1-relay,d1-responder,d1-activity-host,shadnet-server -ErrorAction SilentlyContinue | ForEach-Object Id'],
                       capture_output=True, text=True, stdin=subprocess.DEVNULL, env=dict(os.environ))
    return r.stdout.split()


@unittest.skipUnless(PWSH, 'pwsh is not on PATH')
class PureFunctions(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        text = BOOT.read_text(encoding='utf-8')
        cls.funcs = '\n'.join(function(text, n) for n in ('Get-D1ExitHex', 'Get-D1EmulatorExitMeaning', 'Format-D1EmulatorExitLine',
                                                         'Get-D1EmulatorEndedText'))

    def run_ps(self, body):
        r = ps(self.funcs + '\n' + body)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        return r.stdout.splitlines()

    def test_the_meaning_table(self):
        codes = ','.join(str(signed(c)) for c, _ in TABLE)
        lines = self.run_ps(f'foreach ($c in @({codes})) {{ "$c|" + (Get-D1EmulatorExitMeaning $c) }}')
        self.assertEqual(lines, [f'{signed(c)}|{m}' for c, m in TABLE])

    def test_any_other_code_has_no_meaning(self):
        other = [2, 3, 255, -1, 0x7FFFFFFF, signed(0xC0000094), signed(0xC0000006), signed(0x80000003), signed(0xC0000136)]
        lines = self.run_ps(f'foreach ($c in @({",".join(map(str, other))})) {{ "$c|" + (Get-D1EmulatorExitMeaning $c) }}')
        self.assertEqual(lines, [f'{c}|-' for c in other])

    def test_the_hex_is_eight_digits_of_the_unsigned_code(self):
        lines = self.run_ps(f'foreach ($c in @(0, 1, {signed(0xC0000135)}, {signed(0x40010004)}, -1)) {{ Get-D1ExitHex $c }}')
        self.assertEqual(lines, ['00000000', '00000001', 'C0000135', '40010004', 'FFFFFFFF'])

    def test_the_exited_line(self):
        t0 = "[DateTime]::SpecifyKind([DateTime]'2026-12-07 10:00:00', 'Utc')"
        t1 = "[DateTime]::SpecifyKind([DateTime]'2026-12-07 10:00:02', 'Utc')"
        lines = self.run_ps(f'Format-D1EmulatorExitLine 4242 ({t0}) ({t1}) {signed(0xC0000135)} $false $false\n'
                            f'Format-D1EmulatorExitLine 77 ({t0}) ({t1}) 0 $true $false\n'
                            f'Format-D1EmulatorExitLine 77 ({t0}) ({t1}) 1 $true $true\n'
                            f'Format-D1EmulatorExitLine 5 ({t0}) ({t0}) 2 $false $false')
        self.assertEqual(lines, [
            'exited 2026-12-07T10:00:02.0000000Z pid=4242 after=2s code=-1073741515 hex=0xC0000135 window=no meaning=a DLL is missing',
            'exited 2026-12-07T10:00:02.0000000Z pid=77 after=2s code=0 hex=0x00000000 window=yes meaning=closed normally',
            'exited 2026-12-07T10:00:02.0000000Z pid=77 after=2s code=1 hex=0x00000001 window=yes meaning=stopped by the session',
            'exited 2026-12-07T10:00:00.0000000Z pid=5 after=0s code=2 hex=0x00000002 window=no meaning=-'])

    def test_an_exit_code_that_cannot_be_read_is_never_0(self):
        lines = self.run_ps(
            "$t0 = [DateTime]::SpecifyKind([DateTime]'2026-12-07 10:00:00', 'Utc'); $t1 = $t0.AddSeconds(3)\n"
            "Format-D1EmulatorExitLine 9 $t0 $t1 $null $false $false\n"
            "Format-D1EmulatorExitLine 9 $t0 $t1 $null $true $true\n"
            "Get-D1EmulatorEndedText 3 $null")
        self.assertEqual(lines, [
            'exited 2026-12-07T10:00:03.0000000Z pid=9 after=3s code=? hex=? window=no meaning=the exit code could not be read',
            'exited 2026-12-07T10:00:03.0000000Z pid=9 after=3s code=? hex=? window=yes meaning=stopped by the session',
            "The game's emulator closed 3 s after it started (its exit code could not be read). It did not open a window."])

    def test_write_exit_with_a_process_whose_exit_code_throws(self):
        text = BOOT.read_text(encoding='utf-8')
        func = function(text, 'Write-D1EmulatorExit')
        with tempfile.TemporaryDirectory() as tmp:
            log = Path(tmp) / 'emulator-exit.log'
            log.write_text('started x pid=7\n')
            body = (f"$emu = [pscustomobject]@{{ Id = 7; HasExited = $true; ExitTime = [DateTime]::UtcNow }}\n"
                    "Add-Member -InputObject $emu -MemberType ScriptProperty -Name ExitCode -Value { throw 'no handle' }\n"
                    f"$script:EmuExitLog = '{log}'; $script:EmuStartedUtc = [DateTime]::UtcNow.AddSeconds(-2)\n"
                    "$script:EmuWindowSeen = $false; $script:EmuStoppedByUs = $false; $script:EmuExitWritten = $false; $script:EmuExitInfo = $null\n"
                    + func + "\nWrite-D1EmulatorExit\n"
                    "'code=' + $(if ($null -eq $script:EmuExitInfo.code) { 'null' } else { $script:EmuExitInfo.code })\n")
            lines = self.run_ps(body)
            self.assertEqual(lines, ['code=null'])
            second = log.read_text().splitlines()[1]
            self.assertRegex(second, r' code=\? hex=\? window=no meaning=the exit code could not be read$')
            self.assertNotIn('closed normally', second)

    def test_the_refusal_text(self):
        lines = self.run_ps(f'Get-D1EmulatorEndedText 2 {signed(0xC0000135)}\nGet-D1EmulatorEndedText 0 0\nGet-D1EmulatorEndedText 31 2')
        self.assertEqual(lines, [
            "The game's emulator closed 2 s after it started (exit code 0xC0000135: a DLL is missing). It did not open a window.",
            "The game's emulator closed 0 s after it started (exit code 0x00000000: closed normally). It did not open a window.",
            "The game's emulator closed 31 s after it started (exit code 0x00000002). It did not open a window."])


class Static(unittest.TestCase):
    def test_the_scripts_parse_in_both_powershells(self):
        for exe in (PWSH, WINPS):
            if not exe:
                continue
            for script in (BOOT, AGR):
                with self.subTest(exe=Path(exe).name, script=script.name):
                    r = ps(f"$e = $null; [void][System.Management.Automation.Language.Parser]::ParseFile('{script}', [ref]$null, [ref]$e); $e.Count", exe)
                    self.assertEqual(r.stdout.strip(), '0', r.stdout + r.stderr)

    def test_the_emulator_is_started_exactly_as_before_and_the_handle_is_kept_apart(self):
        text = BOOT.read_text(encoding='utf-8').replace('\r\n', '\n')
        start = text[text.index('$emuPsi = [Diagnostics.ProcessStartInfo]::new($exe)'):text.index('} catch { $emuStartError')]
        self.assertNotIn('Redirect', start)
        self.assertNotIn('CreateNoWindow', start)
        self.assertNotIn('WindowStyle', start)
        self.assertNotIn('emulator.err', text)
        self.assertIn('$emuPsi.WorkingDirectory = Split-Path $exe', start)
        self.assertIn('$emuPsi.UseShellExecute = $false', start)
        self.assertIn('$emu = [Diagnostics.Process]::Start($emuPsi)', start)
        # the handle is kept after the start, in a try of its own: a failure there is not a failed start
        self.assertIn('if ($emu) { try { $null = $emu.Handle } catch { } }', text)
        self.assertLess(text.index('} catch { $emuStartError'), text.index('try { $null = $emu.Handle }'))
        self.assertIn("$emuPsi.ArgumentList.Add('-p')", start)
        self.assertIn("$emuPsi.ArgumentList.Add((Get-Item -LiteralPath $ClientPatch).FullName)", start)
        self.assertIn("$emuPsi.ArgumentList.Add('-i')", start)
        self.assertIn("$emuPsi.ArgumentList.Add('-g')", start)
        self.assertIn("$emuPsi.ArgumentList.Add($launch)", start)

    def test_no_new_required_parameter(self):
        text = BOOT.read_text(encoding='utf-8')
        self.assertRegex(text, r'\[ValidateRange\(1, 86400\)\]\[int\]\$NoWindowSeconds = 120,')
        self.assertEqual(len(re.findall(r'\[Parameter\(Mandatory\)\]', text)), 1)   # -Name, as before

    def test_every_path_on_which_the_emulator_ends_before_the_script_writes_the_exit_line(self):
        text = BOOT.read_text(encoding='utf-8').replace('\r\n', '\n')
        trap = text[text.index('trap {'):text.index('if ($NoEmulator -and $NoServers)')]
        self.assertLess(trap.index('Stop-Process -Id $emu.Id'), trap.index('Write-D1EmulatorExit'))
        self.assertIn('$script:EmuStoppedByUs = $true', trap)
        gate = text[text.index('$wantLine ='):text.index('$receipt.containedNetworkConfirmed = $true')]
        self.assertIn('Write-D1EmulatorExit', gate)
        self.assertLess(gate.index('$script:EmuStoppedByUs = $true'), gate.index('Write-D1EmulatorExit'))
        tail = text[text.index('$receipt.emulatorExitedByItself = $emu.HasExited'):]
        self.assertIn('$script:EmuStoppedByUs = $true', tail)
        self.assertLess(tail.index('Write-D1EmulatorExit'), tail.index('Stop-WinServers'))

    def test_agr_run_ends_local_runs_only_on_the_emulators_own_text(self):
        text = AGR.read_text(encoding='utf-8')
        self.assertIn('''-like "The game's emulator *"''', text)
        self.assertIn('Stop-IfHostedFailed', function(text, 'WaitFor'))
        self.assertIn('Stop-IfHostedFailed', function(text, 'WaitForHost'))


@unittest.skipUnless(PWSH, 'pwsh is not on PATH')
class AgrRunStopsAtOnce(unittest.TestCase):
    """d1-agr-run.ps1's own functions, run against a staging folder with a boot-refused.txt."""

    @classmethod
    def setUpClass(cls):
        text = AGR.read_text(encoding='utf-8')
        cls.funcs = '\n'.join(function(text, n) for n in ('Publish-BootFolder', 'Stop-HostedStart', 'Stop-IfHostedFailed'))

    FUNCS = ('Publish-BootFolder', 'Stop-HostedStart', 'Get-D1EmulatorExitText', 'Stop-IfHostedFailed')

    def run_with(self, refused, hosted, served_exited=False, exit_line=None):
        funcs = '\n'.join(function(AGR.read_text(encoding='utf-8'), n) for n in self.FUNCS)
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp) / 'contained-boot' / '20261207-100000-t-agr'
            folder.mkdir(parents=True)
            if refused is not None:
                (folder / 'boot-refused.txt').write_bytes((refused + '\r\n').encode())   # bytes: write_text would turn \n of \r\n into \r\r\n
            if exit_line is not None:
                (folder / 'emulator-exit.log').write_text('started 2026-12-07T10:00:00.0000000Z pid=5\n' + exit_line + '\n')
            script = (f"$Name = 't-agr'; $Hosted = {'$true' if hosted else '$false'}; $runStartedAt = (Get-Date).AddSeconds(-30)\n"
                      "function Get-D1Path($a, $b) { if ($b) { Join-Path $env:H_STAGING $b } else { $env:H_STAGING } }\n"
                      "function Say($m) { $m }\n"
                      # a stand-in boot process: HasExited is what the test says, until WaitForExit is called on it (then it has exited)
                      f"$servedProc = [pscustomobject]@{{ Done = ${'true' if served_exited else 'false'}; ExitCode = 3; Id = 0 }}\n"
                      "Add-Member -InputObject $servedProc -MemberType ScriptProperty -Name HasExited -Value { $this.Done }\n"
                      "Add-Member -InputObject $servedProc -MemberType ScriptMethod -Name WaitForExit -Value { param($ms) $this.Done = $true; $true }\n"
                      "$script:BootFolderSaid = $false\n" + funcs + "\nStop-IfHostedFailed\n'continued'\n")
            r = subprocess.run([PWSH, '-NoProfile', '-NonInteractive', '-Command', script], capture_output=True, text=True,
                               stdin=subprocess.DEVNULL, env=dict(os.environ, H_STAGING=tmp), timeout=120)
            f = folder / 'boot-refused.txt'
            r.refused_file = f.read_bytes().decode() if f.exists() else None
            return r

    def test_local_and_hosted_end_at_once_on_the_emulators_text(self):
        why = "The game's emulator closed 2 s after it started (exit code 0xC0000135: a DLL is missing). It did not open a window."
        for hosted in (False, True):
            with self.subTest(hosted=hosted):
                r = self.run_with(why, hosted)
                self.assertEqual(r.returncode, 2, r.stdout + r.stderr)
                self.assertIn('REFUSED: ' + why, r.stdout)
                self.assertNotIn('continued', r.stdout)

    def test_the_emulator_that_never_started_ends_local_runs_too(self):
        why = "The game's emulator did not start (this program cannot be run)."
        r = self.run_with(why, False)
        self.assertEqual(r.returncode, 2, r.stdout + r.stderr)
        self.assertIn('REFUSED: ' + why, r.stdout)

    def test_another_refusal_changes_nothing_while_the_boot_runs_and_still_ends_hosted_ones(self):
        why = 'Refusing launch: all firewall profiles enabled'
        r = self.run_with(why, False)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn('continued', r.stdout)
        self.assertNotIn('REFUSED', r.stdout)
        r = self.run_with(why, True)
        self.assertEqual(r.returncode, 2, r.stdout + r.stderr)
        self.assertIn('REFUSED: ' + why, r.stdout)

    EXITED = 'exited 2026-12-07T10:00:09.0000000Z pid=5 after=9s code=-1073741819 hex=0xC0000005 window=yes meaning=crashed (access violation)'
    EXITED_TEXT = "The game's emulator closed 9 s after it started (exit code 0xC0000005: crashed (access violation)). It had opened a window."

    def test_an_emulator_that_ended_after_its_window_ends_the_wait_too_local_and_hosted(self):
        for hosted in (False, True):
            with self.subTest(hosted=hosted):
                r = self.run_with(None, hosted, exit_line=self.EXITED)
                self.assertEqual(r.returncode, 2, r.stdout + r.stderr)
                self.assertIn('REFUSED: ' + self.EXITED_TEXT, r.stdout)
                self.assertNotIn('continued', r.stdout)
                self.assertEqual(r.refused_file, self.EXITED_TEXT + '\r\n')   # written for the launcher, as there was none

    def test_an_existing_refusal_is_never_overwritten_or_added_to(self):
        why = 'Refusing launch: all firewall profiles enabled'
        r = self.run_with(why, False, exit_line=self.EXITED)
        self.assertEqual(r.returncode, 2, r.stdout + r.stderr)
        self.assertIn('REFUSED: ' + self.EXITED_TEXT, r.stdout)
        self.assertEqual(r.refused_file, why + '\r\n')

    def test_other_exit_lines(self):
        cases = [('exited 2026-12-07T10:00:03.0000000Z pid=5 after=3s code=? hex=? window=yes meaning=the exit code could not be read',
                  "The game's emulator closed 3 s after it started (its exit code could not be read). It had opened a window."),
                 ('exited 2026-12-07T10:00:03.0000000Z pid=5 after=3s code=2 hex=0x00000002 window=no meaning=-',
                  "The game's emulator closed 3 s after it started (exit code 0x00000002). It did not open a window."),
                 ('exited 2026-12-07T10:00:03.0000000Z pid=5 after=3s code=1 hex=0x00000001 window=yes meaning=stopped by the session',
                  "The game's emulator was stopped 3 s after it started (by the session). It had opened a window.")]
        for line, text in cases:
            with self.subTest(line=line):
                r = self.run_with(None, False, exit_line=line)
                self.assertEqual(r.returncode, 2, r.stdout + r.stderr)
                self.assertIn('REFUSED: ' + text, r.stdout)

    def test_normal_close_after_window_stops_wait_cleanly_without_refusal(self):
        line = 'exited 2026-12-08T16:37:49.0000000Z pid=5 after=349s code=0 hex=0x00000000 window=yes meaning=closed normally'
        for hosted in (False, True):
            with self.subTest(hosted=hosted):
                r = self.run_with(None, hosted, exit_line=line)
                self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
                self.assertNotIn('REFUSED:', r.stdout)
                self.assertNotIn('continued', r.stdout)
                self.assertIsNone(r.refused_file)

    def test_only_the_started_line_changes_nothing(self):
        r = self.run_with(None, False)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn('continued', r.stdout)

    def test_a_boot_process_that_has_ended_ends_the_wait(self):
        r = self.run_with(None, False, served_exited=True)
        self.assertEqual(r.returncode, 2, r.stdout + r.stderr)
        self.assertRegex(r.stdout, r"REFUSED: The game's emulator did not run: the start script ended \(exit 3\) before the game started")
        r = self.run_with('Refusing launch: all firewall profiles enabled', False, served_exited=True)
        self.assertEqual(r.returncode, 2, r.stdout + r.stderr)
        self.assertIn('REFUSED: Refusing launch: all firewall profiles enabled', r.stdout)


@unittest.skipUnless(PWSH, 'pwsh is not on PATH')
class WaitEndsWhenTheEmulatorEnds(unittest.TestCase):
    """The real WaitFor and WaitForHost, waiting with a 600 s limit, while a stand-in boot writes the exit line (window=yes) into the run
    folder: they end within a few seconds of it with the text and exit code 2."""

    def run_wait(self, call, shape="if (-not (CALL)) { 'went on' }", torn=False):
        import time
        text = AGR.read_text(encoding='utf-8')
        funcs = '\n'.join(function(text, n) for n in ('Publish-BootFolder', 'Stop-HostedStart', 'Get-D1EmulatorExitText', 'Stop-IfHostedFailed',
                                                      'WaitFor', 'WaitForHost'))
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp) / 'contained-boot' / '20261207-100000-t-agr'
            folder.mkdir(parents=True)
            exit_log = folder / 'emulator-exit.log'
            exit_log.write_text('started 2026-12-07T10:00:00.0000000Z pid=5\n')
            script = ("$Name = 't-agr'; $Hosted = $false; $runStartedAt = (Get-Date).AddSeconds(-30)\n"
                      f"$L = '{Path(tmp) / 'no-log.txt'}'; $hostExe = '{Path(tmp) / 'no-host.exe'}'\n"
                      "function Get-D1Path($a, $b) { if ($b) { Join-Path $env:H_STAGING $b } else { $env:H_STAGING } }\n"
                      "function Say($m) { $m }\n"
                      "$servedProc = [pscustomobject]@{ Done = $false; ExitCode = 0; Id = 0 }\n"
                      "Add-Member -InputObject $servedProc -MemberType ScriptProperty -Name HasExited -Value { $this.Done }\n"
                      "Add-Member -InputObject $servedProc -MemberType ScriptMethod -Name WaitForExit -Value { param($ms) $this.Done = $true; $true }\n"
                      "$script:BootFolderSaid = $false\n" + funcs + '\n' + shape.replace('CALL', call) + "\n'returned'\n")
            p = subprocess.Popen([PWSH, '-NoProfile', '-NonInteractive', '-Command', script], stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                 stdin=subprocess.DEVNULL, text=True, env=dict(os.environ, H_STAGING=tmp))
            started = time.time()
            time.sleep(6)   # the wait is running by now: its first looks found only the started line
            with exit_log.open('a') as f:
                if torn:   # half a line first: it must not be read as a whole one
                    f.write(AgrRunStopsAtOnce.EXITED[:-6])
                    f.flush()
                    time.sleep(8)
                    f.write(AgrRunStopsAtOnce.EXITED[-6:] + '\n')
                else:
                    f.write(AgrRunStopsAtOnce.EXITED + '\n')
            out, err = p.communicate(timeout=120)
            return p.returncode, out, err, time.time() - started

    def test_waits_end_with_the_text_and_exit_2(self):
        for call in ("WaitFor \"Entering state 'bootflow:start'\" 600", "WaitFor \"Entering state 'activity:in_world'\" 600", 'WaitForHost 600'):
            with self.subTest(call=call):
                code, out, err, secs = self.run_wait(call)
                self.assertEqual(code, 2, out + err)
                self.assertIn('REFUSED: ' + AgrRunStopsAtOnce.EXITED_TEXT, out)
                self.assertNotIn('went on', out)
                self.assertNotIn('returned', out)
                self.assertLess(secs, 60, 'it waited out its limit')

    def test_the_text_is_shown_however_the_script_asks(self):
        # `if (WaitFor ...)` and `@(WaitFor ...)[-1]` collect what the wait writes: the reason must reach the window all the same.
        call = "WaitFor \"Entering state 'character:prologue'\" 600"
        for shape in ("if (CALL) { 'went on' }", "if (@(CALL)[-1] -ne $true) { 'went on' }"):
            with self.subTest(shape=shape):
                code, out, err, secs = self.run_wait(call, shape)
                self.assertEqual(code, 2, out + err)
                self.assertIn('REFUSED: ' + AgrRunStopsAtOnce.EXITED_TEXT, out)

    def test_a_half_written_line_waits_for_its_end(self):
        code, out, err, secs = self.run_wait("WaitFor \"Entering state 'bootflow:start'\" 600", torn=True)
        self.assertEqual(code, 2, out + err)
        self.assertIn('REFUSED: ' + AgrRunStopsAtOnce.EXITED_TEXT, out)


class BootExit(thc.BootBase):
    """The real boot script against the stand-in emulator (a window, a code, standard error) and stand-in servers."""

    LINE1 = re.compile(r'^started (\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{7}Z) pid=(\d+)$')
    LINE2 = re.compile(r'^exited (\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{7}Z) pid=(\d+) after=(\d+)s code=(-?\d+) hex=0x([0-9A-F]{8}) '
                       r'window=(yes|no) meaning=(.+)$')

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.server_exe = thc.compile_exe(SERVER_CS, Path(cls._tools.name) / 'server.exe')

    def exit_log(self):
        data = (self.out / 'emulator-exit.log').read_bytes()
        self.assertNotIn(b'\r', data)
        self.assertTrue(data.endswith(b'\n'))
        return data.decode('ascii').split('\n')[:-1]

    def refused_text(self):
        return (self.tmp / 'run' / 'boot-refused.txt').read_text().splitlines()[0]

    def expect_early_exit(self, out, code, meaning, window='no'):
        lines = self.exit_log()
        self.assertEqual(len(lines), 2, lines)
        m1 = self.LINE1.match(lines[0])
        m2 = self.LINE2.match(lines[1])
        self.assertTrue(m1, lines[0])
        self.assertTrue(m2, lines[1])
        pid = int(re.search(r'pid=(\d+)', self.seen.read_text()).group(1))
        self.assertEqual((int(m1.group(2)), int(m2.group(2))), (pid, pid))
        self.assertEqual(self.receipt()['emulatorPid'], pid)
        self.assertEqual((int(m2.group(4)), m2.group(5), m2.group(6), m2.group(7)), (signed(code), f'{code:08X}', window, meaning), lines[1])
        seconds = int(m2.group(3))
        text = (f"The game's emulator closed {seconds} s after it started (exit code 0x{code:08X}"
                + (f': {meaning}' if meaning != '-' else '') + '). It did not open a window.')
        self.assertIn(text, out)
        self.assertEqual(self.refused_text(), text)
        rc = self.receipt()
        self.assertEqual(rc['emulatorExit']['code'], signed(code))
        self.assertEqual(rc['emulatorExit']['hex'], f'0x{code:08X}')
        self.assertFalse(rc['emulatorWindowSeen'])
        self.assertTrue((self.out / 'servers-stopped.txt').exists())

    def test_hosted_an_emulator_that_ends_before_its_window_is_a_refusal_with_the_reason(self):
        for line in ('0', '1'):   # not confirmed yet (the network gate) and confirmed (the main loop)
            for code, meaning in ((0xC0000135, 'a DLL is missing'), (0xC000007B, 'a damaged or wrong-architecture DLL'), (2, '-')):
                with self.subTest(line=line, code=hex(code)):
                    self.setUp()
                    r, out = self.boot(self.emu_capable, line=line, life=0,
                                       extra_env={'FAKE_EMU_WINDOW': '0', 'FAKE_EMU_EXIT': str(signed(code))})
                    self.assertNotEqual(r.returncode, 0, out)
                    self.expect_early_exit(out, code, meaning)
                    self.assertFalse(thc.alive(int((self.out / 'relay.pid').read_text())), 'the relay was left running')
                    self.assertIn('stopped', (self.out / 'servers-stopped.txt').read_text())
                    self.assert_address_only_in_relay_args(out)

    def test_an_older_emulator_on_the_lab_network_ends_the_same_way(self):
        r, out = self.boot(self.emu_plain, life=0, extra_env={'FAKE_EMU_WINDOW': '0', 'FAKE_EMU_EXIT': str(signed(0xC0000142))})
        self.assertNotEqual(r.returncode, 0, out)
        self.expect_early_exit(out, 0xC0000142, 'a DLL failed to start')
        self.assertTrue((self.out / 'receipt.json').exists())

    def test_local_servers_are_stopped_by_their_pids_and_the_reason_is_recorded(self):
        busy = real_processes()
        if busy:
            self.skipTest('a real emulator or server is running (pids %s): the stand-in servers share their names' % ' '.join(busy))
        for name in ('shadnet-server.exe', 'd1-responder.exe'):
            shutil.copy(self.server_exe, self.lay.bin / name)
        r, out = self.boot(self.emu_plain, hosted=False, life=0, extra_env={'FAKE_LISTEN_LOCAL': '1', 'FAKE_EMU_WINDOW': '0',
                                                                            'FAKE_EMU_EXIT': str(signed(0xC0000005))})
        self.assertNotEqual(r.returncode, 0, out)
        self.expect_early_exit(out, 0xC0000005, 'crashed (access violation)')
        stopped = (self.out / 'servers-stopped.txt').read_text()
        pids = [int(p) for p in re.search(r': ([\d ]+) alive=', stopped).group(1).split()]
        self.assertEqual(len(pids), 3, stopped)   # the shadNet server and the two responders
        for pid in pids:
            self.assertFalse(thc.alive(pid), f'server {pid} was left running')
        self.assertEqual(real_processes(), [], 'a stand-in is still running')

    def test_a_window_and_a_normal_end_is_not_a_refusal(self):
        for emu in (self.emu_capable, self.emu_plain):
            with self.subTest(emu=emu.name):
                self.setUp()
                r, out = self.boot(emu)
                self.assertEqual(r.returncode, 0, out)
                lines = self.exit_log()
                self.assertEqual(len(lines), 2, lines)
                self.assertTrue(self.LINE1.match(lines[0]), lines[0])
                m = self.LINE2.match(lines[1])
                self.assertTrue(m, lines[1])
                self.assertEqual((m.group(4), m.group(5), m.group(6), m.group(7)), ('0', '00000000', 'yes', 'closed normally'))
                self.assertFalse((self.tmp / 'run' / 'boot-refused.txt').exists())
                self.assertEqual(self.receipt()['emulatorExit']['windowSeen'], True)
                self.assertFalse(list(self.out.glob('emulator*.err*')))   # no standard error file: the emulator is started as before

    def test_an_emulator_stopped_by_the_session_says_so(self):
        r, out = self.boot(self.emu_capable, line='0', life=60000, line_seconds=3)   # no network line: the boot stops it by its pid
        self.assertNotEqual(r.returncode, 0, out)
        self.assertIn('the emulator did not confirm the contained network', out)   # unchanged
        lines = self.exit_log()
        self.assertEqual(len(lines), 2, lines)
        m = self.LINE2.match(lines[1])
        self.assertTrue(m, lines[1])
        self.assertEqual(m.group(7), 'stopped by the session')
        self.assertNotIn("The game's emulator closed", out)

    def test_an_emulator_that_cannot_be_started_stops_the_servers_and_says_so(self):
        bad = self.tmp / 'bad.exe'
        bad.write_bytes(b'MZ this is not a program\0' + thc.NEEDLE + b'\0')
        r, out = self.boot(bad)
        self.assertNotEqual(r.returncode, 0, out)
        self.assertRegex(self.refused_text(), r"^The game's emulator did not start \(.+\)\.$")
        self.assertFalse((self.out / 'emulator-exit.log').exists())
        self.assertFalse(thc.alive(int((self.out / 'relay.pid').read_text())), 'the relay was left running')
        self.assertTrue((self.out / 'servers-stopped.txt').exists())

    def test_an_emulator_that_is_alive_without_a_window_is_noted_and_left_alone(self):
        r, out = self.boot(self.emu_capable, life=8000, extra_args=['-NoWindowSeconds', '1'], extra_env={'FAKE_EMU_WINDOW': '0'})
        self.assertIn('no window after 1 s, still running', out)
        self.assertIn('no window after 1 s, still running', (self.out / 'launcher.log').read_text())
        self.assertEqual((self.out / 'launcher.log').read_text().count('no window after 1 s'), 1)
        lines = self.exit_log()
        m = self.LINE2.match(lines[1])
        self.assertTrue(m, lines[1])
        self.assertNotEqual(m.group(7), 'stopped by the session')   # it ended on its own, long after the note
        self.assertGreaterEqual(int(m.group(3)), 1)
        self.assertEqual(m.group(6), 'no')


if __name__ == '__main__':
    unittest.main()

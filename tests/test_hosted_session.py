# SPDX-License-Identifier: GPL-2.0-or-later
"""Hosted servers (D1_SERVERS=hosted in launcher.env), offline: a fake d1-relay stands in for the relay.

The session scripts take the mode from the launcher's settings file. Local (missing, empty or `local`) is unchanged;
hosted starts `d1-relay client` instead of the servers (Start-D1ContainedBoot.ps1 -Hosted) and refuses, before the
emulator starts, on a missing relay address, a missing tester key, or a relay that refuses, cannot bind, exits or is
not ready in time. Nothing here starts a server, the emulator or the real relay: the relay's start-up function is cut
out of the script by its syntax tree and run against a .cmd double that prints the relay's contract lines.

The tests that run a session script use a throwaway lab folder (D1_ROOT) and a throwaway LOCALAPPDATA.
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
SESSION = REPO / 'tools' / 'launcher' / 'Start-D1Session.ps1'
BOOT = REPO / 'tools' / 'ps4_setup' / 'Start-D1ContainedBoot.ps1'
FULL_GAME = REPO / 'tools' / 'ps4_setup' / 'd1-full-game.ps1'
RELEASE = REPO / 'tools' / 'release' / 'New-TesterRelease.ps1'
PWSH = shutil.which('pwsh')
WINDOWS = sys.platform == 'win32'
SECRET = 'TESTER-KEY-DO-NOT-PRINT-0123456789'
UUID4 = re.compile(r'^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$')

# Cuts the named functions out of a script by its syntax tree and defines them here (the script itself is not run).
EXTRACT = r'''
$t = $null; $e = $null
$ast = [Management.Automation.Language.Parser]::ParseFile($env:D1_TEST_SRC, [ref]$t, [ref]$e)
if ($e) { $e | ForEach-Object { $_.Message }; exit 9 }
$names = $env:D1_TEST_FUNCS -split ','
$fns = $ast.FindAll({ param($n) $n -is [Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -in $names }, $true)
if ($fns.Count -ne $names.Count) { "functions found: $($fns.Name -join ',')"; exit 8 }
foreach ($f in $fns) { . ([scriptblock]::Create($f.Extent.Text)) }
'''

FAKE_RELAY = r'''@echo off
echo %*> "%FAKE_ARGS%"
if "%FAKE_MODE%"=="ready" (echo d1-relay: ready session=s-4242 slot=3& echo d1-relay: reconnecting& ping -n 60 127.0.0.1 >nul& exit /b 0)
if "%FAKE_MODE%"=="refused" (echo d1-relay: refused: tester key not accepted& exit /b 3)
if "%FAKE_MODE%"=="bind" (echo d1-relay: cannot bind 10.77.0.2:443: address in use 1>&2& exit /b 2)
if "%FAKE_MODE%"=="gone" (exit /b 5)
ping -n 60 127.0.0.1 >nul
'''


def stable(text):
    """A dry run's output without the run folder's time stamp."""
    return re.sub(r'\d{8}-\d{6}', 'STAMP', text)


def run_pwsh(args, env=None, timeout=240):
    return subprocess.run([PWSH, '-NoProfile', *args], capture_output=True, text=True, stdin=subprocess.DEVNULL,
                          env={**os.environ, **(env or {})}, timeout=timeout)


@unittest.skipUnless(PWSH, 'pwsh is not installed: the session scripts are not run')
class Functions(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.tmp = Path(self._tmp.name)
        self.addCleanup(self._tmp.cleanup)

    def driver(self, body):
        path = self.tmp / 'driver.ps1'
        path.write_text(EXTRACT + body, encoding='utf-8')
        return str(path)

    def test_the_install_id_is_created_once_and_reused(self):
        idfile = self.tmp / 'sub' / 'install-id.txt'
        drv = self.driver('$a = Get-D1InstallId $env:ID_FILE; $b = Get-D1InstallId $env:ID_FILE; "$a|$b"')
        env = {'D1_TEST_SRC': str(SESSION), 'D1_TEST_FUNCS': 'Get-D1InstallId', 'ID_FILE': str(idfile)}
        r = run_pwsh(['-File', drv], env)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        a, b = r.stdout.strip().split('|')
        self.assertRegex(a, UUID4)
        self.assertEqual(a, b)
        raw = idfile.read_bytes()
        self.assertFalse(raw.startswith(b'\xef\xbb\xbf'), 'the id file has a BOM')
        self.assertEqual(raw.decode('ascii').strip(), a)
        self.assertEqual(len(raw.decode('ascii').strip().splitlines()), 1)
        # A second process finds the same id: it is kept, not remade.
        again = run_pwsh(['-File', drv], env)
        self.assertEqual(again.stdout.strip().split('|')[0], a)
        self.assertEqual(idfile.read_bytes(), raw)

    def test_an_invalid_install_id_is_replaced_and_a_dry_run_writes_none(self):
        idfile = self.tmp / 'install-id.txt'
        idfile.write_text('NOT-A-UUID\n')
        drv = self.driver('Get-D1InstallId $env:ID_FILE -NoWrite')
        env = {'D1_TEST_SRC': str(SESSION), 'D1_TEST_FUNCS': 'Get-D1InstallId', 'ID_FILE': str(idfile)}
        r = run_pwsh(['-File', drv], env)
        self.assertRegex(r.stdout.strip(), UUID4)
        self.assertEqual(idfile.read_text(), 'NOT-A-UUID\n', '-NoWrite wrote the file')
        idfile.write_text('F47AC10B-58CC-4372-A567-0E02B2C3D479\n')   # uppercase: not the one lowercase line
        r = run_pwsh(['-File', self.driver('Get-D1InstallId $env:ID_FILE'), ], env)
        self.assertRegex(r.stdout.strip(), UUID4)
        self.assertRegex(idfile.read_text().strip(), UUID4)
        # a v1 UUID is not v4
        idfile.write_text('6ba7b810-9dad-11d1-80b4-00c04fd430c8\n')
        r = run_pwsh(['-File', self.driver('Get-D1InstallId $env:ID_FILE')], env)
        self.assertNotEqual(r.stdout.strip(), '6ba7b810-9dad-11d1-80b4-00c04fd430c8')

    def test_the_release_version_comes_from_release_txt_or_is_empty(self):
        rel = self.tmp / 'RELEASE.txt'
        rel.write_text('D1 Reimagined tester release 0.1.4\nmore\n')
        drv = self.driver('"[" + (Get-D1ReleaseVersion $env:REL_FILE) + "]"')
        env = {'D1_TEST_SRC': str(SESSION), 'D1_TEST_FUNCS': 'Get-D1ReleaseVersion', 'REL_FILE': str(rel)}
        self.assertEqual(run_pwsh(['-File', drv], env).stdout.strip(), '[0.1.4]')
        env['REL_FILE'] = str(self.tmp / 'missing.txt')
        self.assertEqual(run_pwsh(['-File', drv], env).stdout.strip(), '[]')


@unittest.skipUnless(PWSH and WINDOWS, 'the relay double is a .cmd file and the scripts are Windows scripts')
class FakeRelay(unittest.TestCase):
    """Start-D1Relay against a fake d1-relay: the command line, the ready line, and every way it fails."""

    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.tmp = Path(self._tmp.name)
        self.addCleanup(self._tmp.cleanup)
        self.exe = self.tmp / 'd1-relay.cmd'
        self.exe.write_text(FAKE_RELAY)
        self.key = self.tmp / 'tester-key.txt'
        self.key.write_text(SECRET + '\n')
        self.run_dir = self.tmp / 'boot'
        self.run_dir.mkdir()
        self.args = self.tmp / 'args.txt'

    def start(self, mode, release='', timeout=20):
        body = (
            "try { $r = Start-D1Relay $env:FAKE_EXE 'wss://relay.example/ws' $env:KEY_FILE '0b8f7a52-1111-4222-8333-444455556666' "
            f"$env:REL 'orbit' $env:RUN_DIR {timeout}; \"OK session=$($r.Session)\"; Stop-Process -Id $r.Process.Id -Force }} "
            "catch { \"ERR $($_.Exception.Message)\" }\n"
            "$p = [int](Get-Content (Join-Path $env:RUN_DIR 'relay.pid')); \"ALIVE=$([bool](Get-Process -Id $p -ErrorAction SilentlyContinue))\"")
        drv = self.tmp / 'driver.ps1'
        drv.write_text(EXTRACT + body, encoding='utf-8')
        env = {'D1_TEST_SRC': str(BOOT), 'D1_TEST_FUNCS': 'Start-D1Relay,Format-RelayArg', 'FAKE_EXE': str(self.exe),
               'KEY_FILE': str(self.key), 'REL': release, 'RUN_DIR': str(self.run_dir), 'FAKE_MODE': mode,
               'FAKE_ARGS': str(self.args)}
        r = run_pwsh(['-File', str(drv)], env)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        return r.stdout

    def assert_no_secret(self, out):
        self.assertNotIn(SECRET, out)
        for f in self.run_dir.iterdir():
            self.assertNotIn(SECRET, f.read_text(errors='replace'), f.name)
        self.assertNotIn(SECRET, self.args.read_text())

    def test_the_command_line_is_exactly_the_contract_and_the_key_is_only_a_path(self):
        out = self.start('ready', release='0.1.4')
        self.assertIn('OK session=s-4242', out)
        line = self.args.read_text().strip()
        self.assertEqual(line, f'client --url wss://relay.example/ws --key-file {self.key} '
                               '--install-id 0b8f7a52-1111-4222-8333-444455556666 --release 0.1.4 --session orbit')
        self.assert_no_secret(out)

    def test_an_empty_release_is_passed_as_an_empty_argument(self):
        self.start('ready', release='')
        self.assertTrue(self.args.read_text().strip().endswith('--release "" --session orbit'), self.args.read_text())

    def test_ready_writes_the_session_id_and_the_logs(self):
        out = self.start('ready')
        self.assertEqual((self.run_dir / 'relay-session.txt').read_text().strip(), 's-4242')
        self.assertIn('d1-relay: ready session=s-4242 slot=3', (self.run_dir / 'relay.log').read_text())
        self.assertTrue((self.run_dir / 'relay.err.log').exists())
        self.assertIn('ALIVE=False', out)   # the double stopped the relay by its pid at the end

    def test_a_refusal_stops_the_relay_and_shows_the_reason(self):
        out = self.start('refused')
        self.assertIn('ERR Hosted servers: d1-relay: refused: tester key not accepted', out)
        self.assertIn('ALIVE=False', out)
        self.assertFalse((self.run_dir / 'relay-session.txt').exists())
        self.assert_no_secret(out)

    def test_a_bind_failure_stops_the_relay_and_shows_the_reason(self):
        out = self.start('bind')
        self.assertIn('ERR Hosted servers: d1-relay: cannot bind 10.77.0.2:443: address in use', out)
        self.assertIn('ALIVE=False', out)
        self.assertFalse((self.run_dir / 'relay-session.txt').exists())

    def test_an_exit_without_a_line_is_reported_with_its_code(self):
        out = self.start('gone')
        self.assertIn('ERR Hosted servers: d1-relay exited with code 5 before it was ready', out)
        self.assertFalse((self.run_dir / 'relay-session.txt').exists())

    def test_a_relay_that_is_never_ready_times_out_and_is_stopped_by_its_pid(self):
        out = self.start('silent', timeout=2)
        self.assertIn('ERR Hosted servers: d1-relay was not ready after 2 s', out)
        self.assertIn('ALIVE=False', out)
        self.assertFalse((self.run_dir / 'relay-session.txt').exists())


class Structure(unittest.TestCase):
    """What the scripts say, read as text."""

    def test_the_hosted_branch_starts_no_server(self):
        text = BOOT.read_text(encoding='utf-8')
        start = text.index('} elseif ($Hosted) {')
        branch = text[start:text.index('} elseif ($LabIp) {', start)]
        for name in ('shadnet-server', 'd1-responder', 'd1-activity-host', 'd1-oracle', 'node', 'script-host', 'wsl.exe'):
            self.assertNotIn(name, branch.replace('the script host', ''), name)
        self.assertIn('Start-D1Relay', branch)
        self.assertIn("'d1-relay.exe'", branch)

    def test_a_failed_relay_never_reaches_the_emulator(self):
        text = BOOT.read_text(encoding='utf-8')
        call = text.index('$relayRun = Start-D1Relay')
        self.assertLess(call, text.index('# -- emulator ---'))
        # the function throws on every failure; the call is not wrapped in a try that would carry on
        func = text[text.index('function Start-D1Relay'):call]
        self.assertEqual(func.count('throw "Hosted servers: $reason"'), 1)
        self.assertNotRegex(text[call - 200:call], r'try\s*\{')

    def test_the_relay_is_stopped_where_the_servers_are(self):
        text = BOOT.read_text(encoding='utf-8')
        self.assertIn('$winServers += $relayRun.Process', text)   # Stop-WinServers stops each by exact pid, then servers-stopped.txt
        self.assertNotIn('Stop-Process -Name', text)
        self.assertNotRegex(text, r'taskkill|Get-Process d1-relay')

    def test_the_local_commands_are_unchanged(self):
        full = FULL_GAME.read_text(encoding='utf-8')
        self.assertIn("elseif ($Only -ne 'emulator') {\n    $bootArgs += @('-ActivityHost', '-ServerBin', $loc.BIN, "
                      "'-ServerEnvFile', (Join-Path $loc.RUN 'server.env'))\n    if (L 'ACTIVITY') { $bootArgs += @('-Activity', (L 'ACTIVITY')) }\n}",
                      full.replace('\r\n', '\n'))
        self.assertIn('if ($Hosted) { $Servers += \'d1-relay\' }', full)
        session = SESSION.read_text(encoding='utf-8')
        # every hosted addition to the session's set is behind $Hosted
        self.assertEqual(session.count('launch:HOSTED=1'), 1)
        self.assertRegex(session, r"if \(\$Hosted\) \{\s*\$set \+= @\('launch:HOSTED=1'")

    def test_the_hand_played_path_starts_the_relay_not_the_servers(self):
        served = (REPO / 'tools' / 'ps4_setup' / 'd1-lab-served.ps1').read_text(encoding='utf-8').replace('\r\n', '\n')
        hosted = served[served.index("if ($env:D1_SERVERS -eq 'hosted') {"):served.index('\nelse {')]
        self.assertIn('-Hosted', hosted)
        self.assertIn('RelaySession = $env:D1_RELAY_SESSION', hosted)
        self.assertNotIn('-ActivityHost', hosted)
        # the local call is the one it was
        local = ("else {\n& (Join-Path $PSScriptRoot 'Start-D1ContainedBoot.ps1') -Name $Name -LabIp 10.77.0.2 -Minutes $Minutes "
                 "-OperatorInput -ActivityHost `\n    -Activity $World -ClientPatch $ClientPatch @bootBin `\n    -ExtraServerEnv $envs")
        self.assertIn(local, served)
        agr = (REPO / 'tools' / 'ps4_setup' / 'd1-agr-run.ps1').read_text(encoding='utf-8')
        self.assertIn("$env:D1_SERVERS -ne 'hosted' -and -not (WaitForHost $HostTimeoutSeconds)", agr)

    def test_the_key_is_never_printed_or_logged(self):
        for path in (SESSION, BOOT, FULL_GAME):
            text = path.read_text(encoding='utf-8')
            self.assertNotRegex(text, r'(?i)(Write-(Host|Output|Warning)|echo|Add-Content|Set-Content)[^\n]*\$(keyLine|keyText|tester_?key)', path.name)
        self.assertNotIn('--key ', BOOT.read_text(encoding='utf-8'))

    def test_the_release_lists_the_relay(self):
        text = RELEASE.read_text(encoding='utf-8')
        servers = re.search(r'\$ServerExes = (.*)', text).group(1)
        self.assertIn("'d1-relay.exe'", servers)
        self.assertIn('d1-relay', text.split('#>')[0])   # the layout in the script's help
        self.assertNotIn('cargo', text)


@unittest.skipUnless(PWSH and WINDOWS, 'the lab scripts\' dry runs are Windows paths')
class SessionDryRun(unittest.TestCase):
    """Start-D1Session.ps1 -DryRun on a throwaway lab: the mode comes from the settings file."""

    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.tmp = Path(self._tmp.name)
        self.addCleanup(self._tmp.cleanup)
        self.appdata = self.tmp / 'localappdata'
        (self.appdata / 'd1reimagined').mkdir(parents=True)
        self.lab = self.tmp / 'lab'
        self.lab.mkdir()

    def key(self, text=SECRET + '\n'):
        (self.appdata / 'd1reimagined' / 'tester-key.txt').write_text(text)

    def dry(self, session, settings):
        env = {'D1_ROOT': str(self.lab), 'LOCALAPPDATA': str(self.appdata)}
        (self.tmp / 'launcher.env').write_text(settings, encoding='utf-8')
        return run_pwsh(['-File', str(SESSION), '-Session', session, '-Name', 't-hosted', '-Settings',
                         str(self.tmp / 'launcher.env'), '-DryRun'], env, timeout=300)

    def test_a_missing_empty_or_local_mode_is_the_same_local_session(self):
        base = self.dry('orbit', '')
        self.assertEqual(base.returncode, 0, base.stdout + base.stderr)
        for settings in ('D1_SERVERS=\n', 'D1_SERVERS=local\n', 'D1_SERVERS=local\nD1_RELAY_URL=wss://x.example/ws\n'):
            r = self.dry('orbit', settings)
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
            self.assertEqual(stable(r.stdout), stable(base.stdout), settings)
        self.assertNotIn('-Hosted', base.stdout)
        self.assertNotIn('d1-relay', base.stdout)
        self.assertIn('-ActivityHost', base.stdout)   # d1-full-game's own boot line: the servers start as before
        self.assertNotIn('D1_SERVERS', base.stdout)    # not handed on as an emulator knob
        self.assertNotIn('D1_RELAY_URL', base.stdout)

    def test_an_unknown_mode_stops_before_launch(self):
        r = self.dry('orbit', 'D1_SERVERS=cloud\n')
        self.assertNotEqual(r.returncode, 0)
        self.assertIn('D1_SERVERS must be local or hosted', r.stdout + r.stderr)

    def test_hosted_without_an_address_refuses(self):
        self.key()
        for settings in ('D1_SERVERS=hosted\n', 'D1_SERVERS=hosted\nD1_RELAY_URL=\n'):
            r = self.dry('orbit', settings)
            self.assertNotEqual(r.returncode, 0, settings)
            self.assertIn('Hosted servers: no relay address set.', r.stdout + r.stderr)

    def test_hosted_without_a_key_refuses_and_never_prints_one(self):
        settings = 'D1_SERVERS=hosted\nD1_RELAY_URL=wss://relay.example/ws\n'
        r = self.dry('orbit', settings)
        self.assertNotEqual(r.returncode, 0)
        self.assertIn('Hosted servers: no tester key. Get one with /tester-key in the Discord.', r.stdout + r.stderr)
        self.key('  \n')   # an empty line is no key either
        r = self.dry('tower', settings)
        self.assertNotEqual(r.returncode, 0)
        self.assertIn('Hosted servers: no tester key.', r.stdout + r.stderr)

    def test_hosted_dry_run_names_the_relay_not_the_servers(self):
        self.key()
        r = self.dry('orbit', 'D1_SERVERS=hosted\nD1_RELAY_URL=wss://relay.example/ws\nD1_FPS=120\n')
        out = r.stdout + r.stderr
        self.assertEqual(r.returncode, 0, out)
        self.assertIn('hosted servers: d1-relay.exe client --url wss://relay.example/ws --key-file '
                      + str(self.appdata / 'd1reimagined' / 'tester-key.txt') + ' --install-id ', out)
        boot_line = next(l for l in out.splitlines() if 'Start-D1ContainedBoot.ps1' in l and l.strip().startswith('pwsh'))
        self.assertIn('--session orbit', out)
        for want in ('-Hosted', '-RelayUrl wss://relay.example/ws', '-RelayKeyFile', '-RelayInstallId', '-RelaySession orbit'):
            self.assertIn(want, boot_line)
        for banned in ('-ActivityHost', '-ServerEnvFile', '-Activity '):
            self.assertNotIn(banned, boot_line)
        self.assertNotIn(SECRET, out)
        for knob in ('D1_SERVERS', 'D1_RELAY_URL'):
            self.assertNotIn(knob, out)
        self.assertIn('D1_FPS', out)   # the other settings still go to the emulator
        # a dry run makes no install id
        self.assertFalse((self.appdata / 'd1reimagined' / 'install-id.txt').exists())

    def test_the_hand_played_session_starts_the_relay_through_its_own_scripts(self):
        self.key()
        r = self.dry('mission1', 'D1_SERVERS=hosted\nD1_RELAY_URL=wss://relay.example/ws\n')
        out = r.stdout + r.stderr
        self.assertEqual(r.returncode, 0, out)
        self.assertIn('hosted servers: d1-relay.exe client --url wss://relay.example/ws --key-file ', out)
        self.assertIn('--session mission1', out)
        self.assertNotIn(SECRET, out)
        self.assertNotIn('D1_RELAY_URL', out.split('emulator environment')[1].split('would remove')[0])   # not an emulator knob
        self.assertFalse((self.appdata / 'd1reimagined' / 'install-id.txt').exists())


if __name__ == '__main__':
    unittest.main()

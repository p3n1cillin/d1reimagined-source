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
PATHS = REPO / 'tools' / 'ps4_setup' / 'D1Paths.ps1'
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
# The script's shared helpers (ConvertTo-D1ProcessArg), as the script itself dot-sources them.
if ($env:D1_TEST_PATHS) { . $env:D1_TEST_PATHS }
'''

# Waits in one-second pings: stopping the double ends cmd.exe only, and a long ping left behind would hold the test's output pipe.
FAKE_RELAY = r'''@echo off
echo %*> "%FAKE_ARGS%"
if "%FAKE_MODE%"=="ready" (echo d1-relay: ready session=s-4242 slot=3& echo d1-relay: reconnecting& (for /L %%i in (1,1,60) do ping -n 2 127.0.0.1 >nul)& exit /b 0)
if "%FAKE_MODE%"=="refused" (echo d1-relay: refused: tester key not accepted& exit /b 3)
if "%FAKE_MODE%"=="bind" (echo d1-relay: cannot bind 10.77.0.2:443: address in use 1>&2& exit /b 2)
if "%FAKE_MODE%"=="denied" (echo d1-relay: cannot bind 127.77.0.2:80: Access denied. ^(os error 10013^) 1>&2& exit /b 2)
if "%FAKE_MODE%"=="gone" (exit /b 5)
for /L %%i in (1,1,60) do ping -n 2 127.0.0.1 >nul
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
        rel.write_text('Project Tiger tester release 0.1.4\nmore\n')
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

    def start(self, mode, release='', timeout=20, more=''):
        body = (
            "try { $r = Start-D1Relay $env:FAKE_EXE 'wss://relay.example/ws' $env:KEY_FILE '0b8f7a52-1111-4222-8333-444455556666' "
            f"$env:REL 'orbit' $env:RUN_DIR {timeout}{more}; \"OK session=$($r.Session)\"; Stop-Process -Id $r.Process.Id -Force }} "
            "catch { \"ERR $($_.Exception.Message)\" }\n"
            "$p = [int](Get-Content (Join-Path $env:RUN_DIR 'relay.pid')); \"ALIVE=$([bool](Get-Process -Id $p -ErrorAction SilentlyContinue))\"")
        drv = self.tmp / 'driver.ps1'
        drv.write_text(EXTRACT + body, encoding='utf-8')
        env = {'D1_TEST_SRC': str(BOOT), 'D1_TEST_FUNCS': 'Start-D1Relay,Get-D1RelayLabWords,Format-RelayArg,Get-D1BindHint,Test-D1Wine', 'D1_TEST_PATHS': str(PATHS), 'FAKE_EXE': str(self.exe),
               'KEY_FILE': str(self.key), 'REL': release, 'RUN_DIR': str(self.run_dir), 'FAKE_MODE': mode,
               'FAKE_ARGS': str(self.args)}
        r = run_pwsh(['-File', str(drv)], env)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        return r.stdout

    def assert_stop_record(self, why):
        # A refusal leaves servers-stopped.txt like a local stop does: the relay's pid, that nothing is alive, and how.
        text = (self.run_dir / 'servers-stopped.txt').read_text()
        pid = (self.run_dir / 'relay.pid').read_text().strip()
        self.assertRegex(text, r'^stopped \d{4}-\d\d-\d\dT[\d:.]+Z?: ' + pid + r' alive= how=stopped by its pid after: ')
        self.assertIn(why, text)
        self.assertNotIn(SECRET, text)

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

    def test_the_low_port_offset_is_passed_to_the_relay_only_when_given(self):
        self.start('ready', release='0.1.4', more=" '127.77.0.2' 20000")
        line = self.args.read_text().strip()
        self.assertTrue(line.endswith('--lab-addr 127.77.0.2 --loop-ports 31313,31315 --low-port-offset 20000'), line)
        for more in ("", " '127.77.0.2' 0", " '127.77.0.2'"):
            self.start('ready', release='0.1.4', more=more)
            self.assertNotIn('--low-port-offset', self.args.read_text(), more)

    def test_the_activity_is_passed_to_the_relay_only_when_given(self):
        self.start('ready', release='0.1.4', more=" '' 0 168")
        line = self.args.read_text().strip()
        self.assertTrue(line.endswith('--release 0.1.4 --session orbit --activity 168'), line)
        for more in ("", " '' 0 0", " '127.77.0.2' 20000"):
            self.start('ready', release='0.1.4', more=more)
            self.assertNotIn('--activity', self.args.read_text(), more)
        self.start('ready', release='0.1.4', more=" '127.77.0.2' 20000 12")
        self.assertTrue(self.args.read_text().strip().endswith('--low-port-offset 20000 --activity 12'))

    def test_the_low_port_offset_is_20000_under_wine_and_0_on_windows_and_the_emulator_env_follows(self):
        body = (
            "function Test-D1Wine { $true }\n"
            "\"wine=$(Get-D1LowPortOffset)\"\n"
            "Set-D1NetLowPortEnv (Get-D1LowPortOffset); \"wine-env=$env:D1_NET_LOW_PORT_OFFSET\"\n"
            "function Test-D1Wine { $false }\n"
            "\"win=$(Get-D1LowPortOffset)\"\n"
            "$env:D1_NET_LOW_PORT_OFFSET = '123'\n"
            "Set-D1NetLowPortEnv (Get-D1LowPortOffset); \"win-env=[$env:D1_NET_LOW_PORT_OFFSET]\"\n")
        drv = self.tmp / 'offset.ps1'
        drv.write_text(EXTRACT + body, encoding='utf-8')
        r = run_pwsh(['-File', str(drv)], {'D1_TEST_SRC': str(BOOT), 'D1_TEST_FUNCS': 'Get-D1LowPortOffset,Set-D1NetLowPortEnv,Test-D1Wine'})
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertEqual(r.stdout.split(), ['wine=20000', 'wine-env=20000', 'win=0', 'win-env=[]'])

    def test_only_the_contained_hosted_start_uses_the_low_port_offset(self):
        text = BOOT.read_text()
        self.assertIn('$LowPortOffset = if ($Contained) { Get-D1LowPortOffset } else { 0 }', text)
        # an emulator without D1_NET_LOW_PORT_OFFSET (before the fork's offset) keeps the real ports: no offset at all
        self.assertIn("if ($LowPortOffset -gt 0 -and -not (Test-D1ContainedCapable $exe 'D1_NET_LOW_PORT_OFFSET')) {", text)
        self.assertLess(text.index("Test-D1ContainedCapable $exe 'D1_NET_LOW_PORT_OFFSET'"), text.index('$relayRun = Start-D1Relay'))
        self.assertIn("Set-D1NetLowPortEnv $(if ($Contained) { $LowPortOffset } else { 0 })", text)
        self.assertIn("$(if ($Contained) { $ContainedHost } else { '' }) $LowPortOffset", text)
        self.assertIn('$_.LocalPort -eq (443 + $LowPortOffset)', text)
        self.assertEqual(text.count('20000'), 1)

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
        self.assert_stop_record('refused: tester key not accepted')
        self.assertFalse((self.run_dir / 'relay-session.txt').exists())
        self.assert_no_secret(out)

    def test_a_bind_failure_stops_the_relay_and_shows_the_reason(self):
        out = self.start('bind')
        self.assertIn('ERR Hosted servers: d1-relay: cannot bind 10.77.0.2:443: address in use', out)
        self.assertIn('ALIVE=False', out)
        self.assert_stop_record('cannot bind')
        self.assertFalse((self.run_dir / 'relay-session.txt').exists())

    def test_an_access_denied_bind_says_what_holds_the_port(self):
        # This PC is Windows, not Wine: the hint names the Windows HTTP service.
        out = self.start('denied')
        self.assertIn('ERR Hosted servers: d1-relay: cannot bind 127.77.0.2:80: Access denied. (os error 10013). '
                      'Another program or a Windows port reservation holds port 80', out)
        self.assertIn('ALIVE=False', out)
        self.assert_stop_record('Windows port reservation holds port 80')

    def test_the_bind_hint_under_wine_names_the_linux_setting(self):
        denied = 'd1-relay: cannot bind 127.77.0.2:80: Access denied. (os error 10013)'
        body = (
            f"Get-D1BindHint '{denied}' $true\n"
            "Get-D1BindHint 'd1-relay: cannot bind 127.77.0.2:8080: Access denied. (os error 10013)' $true\n"
            "Get-D1BindHint 'd1-relay: cannot bind 10.77.0.2:443: address in use' $false\n"
            "Get-D1BindHint 'd1-relay: refused: tester key not accepted' $true\n")
        drv = self.tmp / 'hint.ps1'
        drv.write_text(EXTRACT + body, encoding='utf-8')
        r = run_pwsh(['-File', str(drv)], {'D1_TEST_SRC': str(BOOT), 'D1_TEST_FUNCS': 'Get-D1BindHint'})
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        lines = r.stdout.strip().splitlines()
        self.assertEqual(len(lines), 4, r.stdout)
        self.assertTrue(lines[0].startswith(denied + '. On Linux (Wine or Proton)'), lines[0])
        self.assertIn("'sudo sysctl -w net.ipv4.ip_unprivileged_port_start=80'", lines[0])
        # Above 1024 Linux is not the cause; other failures and refusals keep their own words.
        self.assertEqual(lines[1], 'd1-relay: cannot bind 127.77.0.2:8080: Access denied. (os error 10013)')
        self.assertEqual(lines[2], 'd1-relay: cannot bind 10.77.0.2:443: address in use')
        self.assertEqual(lines[3], 'd1-relay: refused: tester key not accepted')

    def test_an_exit_without_a_line_is_reported_with_its_code(self):
        out = self.start('gone')
        self.assertIn('ERR Hosted servers: d1-relay exited with code 5 before it was ready', out)
        self.assert_stop_record('exited with code 5')
        self.assertFalse((self.run_dir / 'relay-session.txt').exists())

    def test_a_relay_that_is_never_ready_times_out_and_is_stopped_by_its_pid(self):
        out = self.start('silent', timeout=2)
        self.assertIn('ERR Hosted servers: d1-relay was not ready after 2 s', out)
        self.assertIn('ALIVE=False', out)
        self.assert_stop_record('not ready after 2 s')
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
        hosted = served[served.index('if ($Hosted) {'):served.index('\nelse {')]
        self.assertIn('-Hosted', hosted)
        self.assertIn('RelaySession = $RelaySession', hosted)
        self.assertNotIn('$env:', hosted)   # the settings are parameters, not the environment
        self.assertNotIn('-ActivityHost', hosted)
        # the local call is the one it was
        local = ("else {\n& (Join-Path $PSScriptRoot 'Start-D1ContainedBoot.ps1') -Name $Name -LabIp 10.77.0.2 -Minutes $Minutes "
                 "-OperatorInput -ActivityHost `\n    -Activity $World -ClientPatch $ClientPatch @bootBin `\n    -ExtraServerEnv $envs")
        self.assertIn(local, served)
        agr = (REPO / 'tools' / 'ps4_setup' / 'd1-agr-run.ps1').read_text(encoding='utf-8')
        self.assertIn('if (-not $Hosted -and -not (WaitForHost $HostTimeoutSeconds)) { exit 2 }', agr)
        self.assertNotIn('$env:D1_SERVERS', agr)
        self.assertNotIn('$env:D1_RELAY', agr)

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

    def dry(self, session, settings, env=None):
        env = {'D1_ROOT': str(self.lab), 'LOCALAPPDATA': str(self.appdata), **(env or {})}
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
        # the relay's address is never shown: (hidden), and not in the boot line, the -Set list or anywhere else
        self.assertIn('hosted servers: d1-relay.exe client --url (hidden) --key-file '
                      + str(self.appdata / 'd1reimagined' / 'tester-key.txt') + ' --install-id ', out)
        self.assertNotIn('relay.example', out)
        boot_line = next(l for l in out.splitlines() if 'Start-D1ContainedBoot.ps1' in l and l.strip().startswith('pwsh'))
        self.assertIn('--session orbit', out)
        for want in ('-Hosted', '-RelayKeyFile', '-RelayInstallId', '-RelaySession orbit'):
            self.assertIn(want, boot_line)
        for banned in ('-ActivityHost', '-ServerEnvFile', '-Activity ', '-RelayUrl'):
            self.assertNotIn(banned, boot_line)
        self.assertNotIn(SECRET, out)
        for knob in ('D1_SERVERS', 'D1_RELAY_URL'):
            self.assertNotIn(knob, out)
        self.assertIn('D1_FPS', out)   # the other settings still go to the emulator
        # a dry run makes no install id
        self.assertFalse((self.appdata / 'd1reimagined' / 'install-id.txt').exists())

    def test_the_tower_on_hosted_servers_takes_missions_path_with_relay_session_tower(self):
        self.key()
        game = self.tmp / 'game'   # tester mode: the tester's own dump (D1_GAME); the lab has none
        game.mkdir()
        out_h = self.dry('tower', 'D1_SERVERS=hosted\nD1_RELAY_URL=wss://relay.example/ws\n', env={'D1_GAME': str(game)})
        out = out_h.stdout + out_h.stderr
        self.assertEqual(out_h.returncode, 0, out)
        self.assertIn('session mission1', out)
        self.assertIn('d1-agr-run.ps1', out)
        self.assertIn('-Hosted', out)
        self.assertIn('-RelaySession tower', out)
        self.assertIn('--session tower', out)
        self.assertNotIn('d1-full-game.ps1', out)
        self.assertNotIn('relay.example', out)
        self.assertNotIn(SECRET, out)
        # This PC servers: the Tower keeps the full-game path
        local = self.dry('tower', 'D1_SERVERS=local\n')
        self.assertIn('d1-full-game.ps1', local.stdout + local.stderr)
        self.assertNotIn('session mission1', local.stdout + local.stderr)
        self.assertNotIn('-RelaySession', local.stdout + local.stderr)
        # The lab (no D1_GAME) on hosted servers keeps its own hosted Tower: d1-full-game.ps1's
        lab = self.dry('tower', 'D1_SERVERS=hosted\nD1_RELAY_URL=wss://relay.example/ws\n')
        self.assertIn('d1-full-game.ps1', lab.stdout + lab.stderr)
        self.assertNotIn('session mission1', lab.stdout + lab.stderr)
        # #660 A tester release on This PC servers: the same route as our servers' tower session, with no relay. Mission 1 skipped
        # to its completion (the quick schedule), steps held in slice loads, the post-game watch started here.
        pc = self.dry('tower', 'D1_SERVERS=local\n', env={'D1_GAME': str(game)})
        pc_out = pc.stdout + pc.stderr
        self.assertEqual(pc.returncode, 0, pc_out)
        self.assertIn('session mission1', pc_out)
        self.assertIn('the Tower on This PC', pc_out)
        self.assertIn('lab-agr-quick-only-steps.txt', pc_out)
        self.assertNotIn('agr-steps-hand-played.txt', pc_out)
        self.assertIn('D1_AH_HOLD_STEPS_IN_SLICE_LOAD=1', pc_out)
        self.assertIn('d1-agr-postgame-watch.ps1', pc_out)
        self.assertNotIn('d1-full-game.ps1', pc_out)
        self.assertNotIn('-RelaySession', pc_out)
        # Mission 1 itself stays hand-played
        m1 = self.dry('mission1', 'D1_SERVERS=local\n', env={'D1_GAME': str(game)})
        self.assertIn('agr-steps-hand-played.txt', m1.stdout + m1.stderr)
        self.assertNotIn('D1_AH_HOLD_STEPS_IN_SLICE_LOAD', m1.stdout + m1.stderr)

    def test_the_hand_played_session_starts_the_relay_through_its_own_scripts(self):
        self.key()
        r = self.dry('mission1', 'D1_SERVERS=hosted\nD1_RELAY_URL=wss://relay.example/ws\n')
        out = r.stdout + r.stderr
        self.assertEqual(r.returncode, 0, out)
        self.assertIn('hosted servers: d1-relay.exe client --url (hidden) --key-file ', out)
        self.assertNotIn('relay.example', out)
        self.assertIn('--session mission1', out)
        self.assertNotIn(SECRET, out)
        self.assertNotIn('D1_RELAY_URL', out.split('emulator environment')[1].split('would remove')[0])   # not an emulator knob
        self.assertFalse((self.appdata / 'd1reimagined' / 'install-id.txt').exists())

    def test_an_ambient_server_mode_does_not_change_a_local_session(self):
        # A machine-level D1_SERVERS=hosted (or relay variables) with launcher.env saying local: the session stays local, and the
        # dry run is the same as without them. Only launcher.env decides.
        ambient = {'D1_SERVERS': 'hosted', 'D1_RELAY_URL': 'wss://ambient.example/ws', 'D1_RELAY_KEY_FILE': 'x', 'D1_RELAY_SESSION': 'tower'}
        for session in ('orbit', 'mission1', 'tower'):
            base = self.dry(session, 'D1_SERVERS=local\n')
            self.assertEqual(base.returncode, 0, base.stdout + base.stderr)
            r = self.dry(session, 'D1_SERVERS=local\n', env=ambient)
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
            self.assertEqual(stable(r.stdout), stable(base.stdout), session)
            self.assertNotIn('-Hosted', r.stdout)
            self.assertNotIn('ambient.example', r.stdout + r.stderr)
        # and no settings file at all
        r = self.dry('mission1', '', env=ambient)
        self.assertNotIn('-Hosted', r.stdout)

    def test_a_this_pc_session_drops_an_ambient_player_name_and_a_hosted_one_keeps_it(self):
        # Static: the dry run does not print the environment. The removal sits after $Hosted is decided and is conditional on it.
        src = SESSION.read_text(encoding='utf-8')
        decided = src.index('$Hosted = (Resolve-D1ServersMode')
        m = re.search(r'if \(-not \$Hosted\) \{ Remove-Item -Path env:D1_PLAYER_NAME', src)
        self.assertIsNotNone(m)
        self.assertGreater(m.start(), decided)
        self.assertEqual(src.count('env:D1_PLAYER_NAME'), 1)

    def test_the_hand_played_hosted_session_passes_the_relay_down_as_parameters_and_starts_no_post_game_watch(self):
        self.key()
        r = self.dry('mission1', 'D1_SERVERS=hosted\nD1_RELAY_URL=wss://relay.example/ws\n', env={'D1_SERVERS': 'local'})
        out = r.stdout + r.stderr
        self.assertEqual(r.returncode, 0, out)
        agr = next(l for l in out.splitlines() if l.startswith('would run') and 'd1-agr-run.ps1' in l)
        for want in ('-Hosted', '-RelayKeyFile', 'tester-key.txt', '-RelayInstallId ', '-RelaySession mission1'):
            self.assertIn(want, agr)
        self.assertNotIn('-RelayUrl', agr)
        self.assertNotIn('relay.example', out)
        self.assertNotIn(SECRET, out)
        self.assertNotIn('would run (background, hidden: the post-game screens)', out)
        self.assertIn('post-game screens: not started', out)
        # the same session, local, still starts it
        local = self.dry('mission1', '')
        self.assertIn('would run (background, hidden: the post-game screens)', local.stdout)


@unittest.skipUnless(PWSH and WINDOWS, 'the firewall functions are Windows scripts')
class RelayFirewall(unittest.TestCase):
    """The relay needs its own inbound allow rule, made by d1-lab-net.ps1 and checked as d1-tester-setup.ps1 checks the servers'."""

    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.tmp = Path(self._tmp.name)
        self.addCleanup(self._tmp.cleanup)

    def test_the_setup_makes_a_rule_for_the_relay_and_the_check_wants_one(self):
        drv = self.tmp / 'driver.ps1'
        drv.write_text(r'''
. $env:LABNET
$prog = 'C:\release\bin\servers\d1-relay.exe'
$specs = @(Get-D1ServerFirewallSpecs 'C:\release\bin\servers' '10.77.0.2' @('d1-relay.exe'))
"SPECS=" + (($specs | ForEach-Object { "$($_.Protocol):$($_.Program):$($_.Direction):$($_.Action):$($_.LocalAddress -join '/')" }) -join ' ')
"EXES=" + ($D1ServerExes -join ',')
"NONE=" + @(Get-D1ServerFirewallProblems @() @($prog) '10.77.0.2').Count
$flat = foreach ($s in $specs) { [pscustomobject]@{ Name = 'n'; DisplayName = $s.DisplayName; Group = $s.Group; Enabled = 'True'; Direction = $s.Direction
    Action = $s.Action; Profile = $s.Profile; Program = $s.Program; LocalAddress = $s.LocalAddress; RemoteAddress = $s.RemoteAddress
    LocalPort = $(if ($s.Contains('LocalPort')) { @($s.LocalPort | ForEach-Object { "$_" }) } else { @('Any') }); Protocol = $s.Protocol } }
foreach ($s in $specs) { "PORTS=$($s.Protocol):" + (($s.LocalPort | Sort-Object) -join ',') + " remote=$($s.RemoteAddress -join '/')" }
"WITH_RULE=" + @(Get-D1ServerFirewallProblems $flat @($prog) '10.77.0.2').Count
$narrow = $flat | Select-Object -First 1 | ForEach-Object { $c = $_.PSObject.Copy(); $c.LocalPort = @('80', '443'); $c }
"NARROW=" + @(Get-D1ServerFirewallProblems @($narrow) @($prog) '10.77.0.2').Count
$block = $flat | Select-Object -First 1 | ForEach-Object { $c = $_.PSObject.Copy(); $c.Action = 'Block'; $c }
"WITH_BLOCK=" + @(Get-D1ServerFirewallProblems @($block) @($prog) '10.77.0.2').Count
''', encoding='utf-8')
        r = run_pwsh(['-File', str(drv)], {'LABNET': str(REPO / 'tools' / 'ps4_setup' / 'd1-lab-net.ps1')})
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        out = r.stdout
        self.assertIn(r'TCP:C:\release\bin\servers\d1-relay.exe:Inbound:Allow:10.77.0.2/127.0.0.1', out)
        self.assertIn(r'UDP:C:\release\bin\servers\d1-relay.exe:Inbound:Allow:10.77.0.2/127.0.0.1', out)
        self.assertNotRegex(out, r'EXES=.*d1-relay\.exe')   # the relay is optional, not one of the required servers
        # the relay's rules are limited to the game's ports; the remote scope is the servers' (the lab /24 and loopback)
        self.assertIn('PORTS=TCP:80,443,3075,4110,8080,8788,31313,31315,32556 remote=10.77.0.0/24/127.0.0.1', out)
        self.assertIn('PORTS=UDP:3075 remote=10.77.0.0/24/127.0.0.1', out)
        self.assertIn('NONE=1', out)        # no rule: refused
        self.assertIn('WITH_RULE=0', out)   # the rule the setup makes passes the check
        self.assertIn('WITH_BLOCK=2', out)  # a Block rule is a problem, and then nothing allows it either
        self.assertIn('NARROW=1', out)      # a rule that leaves out one of the relay's ports does not count

    def test_the_tester_setup_checks_the_relay_like_the_servers(self):
        setup = (REPO / 'tools' / 'ps4_setup' / 'd1-tester-setup.ps1').read_text(encoding='utf-8')
        self.assertNotRegex(setup, r"\$ServerNames = @\([^)]*'d1-relay'")   # not required: the lab's folder and older releases have none
        self.assertIn('Get-D1ServerExesIn $serverBin', setup)
        net = (REPO / 'tools' / 'ps4_setup' / 'd1-lab-net.ps1').read_text(encoding='utf-8')
        self.assertNotRegex(net, r"\$D1ServerExes = @\([^)]*'d1-relay\.exe'")
        self.assertRegex(net, r"\$D1OptionalServerExes = @\('d1-relay\.exe'\)")
        self.assertIn('Get-D1ServerExesIn $own.Path', net)   # the apply step makes the relay's rules when the exe is there

    def test_the_relay_is_optional_in_the_setup(self):
        drv = self.tmp / 'driver2.ps1'
        drv.write_text(r'''
. $env:LABNET
$a = Join-Path $env:TMPDIR 'old'; $b = Join-Path $env:TMPDIR 'new'
foreach ($d in $a, $b) { New-Item -ItemType Directory -Force $d | Out-Null; foreach ($e in $D1ServerExes) { New-Item -ItemType File (Join-Path $d $e) | Out-Null } }
New-Item -ItemType File (Join-Path $b 'd1-relay.exe') | Out-Null
"OLD_EXES=" + ((Get-D1ServerExesIn $a) -join ',')
"NEW_EXES=" + ((Get-D1ServerExesIn $b) -join ',')
"OLD_SPECS=" + ((Get-D1ServerFirewallSpecs $a | ForEach-Object { $_.DisplayName }) -join ';')
"NEW_SPECS=" + ((Get-D1ServerFirewallSpecs $b | ForEach-Object { $_.DisplayName }) -join ';')
''', encoding='utf-8')
        r = run_pwsh(['-File', str(drv)], {'LABNET': str(REPO / 'tools' / 'ps4_setup' / 'd1-lab-net.ps1'), 'TMPDIR': str(self.tmp)})
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn('OLD_EXES=d1-responder.exe,d1-activity-host.exe,shadnet-server.exe\n', r.stdout.replace('\r\n', '\n'))
        self.assertIn('NEW_EXES=d1-responder.exe,d1-activity-host.exe,shadnet-server.exe,d1-relay.exe', r.stdout)
        self.assertNotIn('d1-relay', next(l for l in r.stdout.splitlines() if l.startswith('OLD_SPECS=')))
        self.assertIn('D1 server - d1-relay;D1 server - d1-relay (UDP)', next(l for l in r.stdout.splitlines() if l.startswith('NEW_SPECS=')))

    def test_hosted_mode_without_the_relay_exe_says_so(self):
        text = BOOT.read_text(encoding='utf-8')
        branch = text[text.index('} elseif ($Hosted) {'):text.index('} elseif ($LabIp) {')]
        gone = branch.index("throw 'Hosted servers: this release has no d1-relay.exe'")
        self.assertLess(gone, branch.index('Get-D1ServerFirewallProblems'))
        self.assertLess(gone, branch.index('$relayRun = Start-D1Relay'))

    def test_the_hosted_boot_refuses_without_the_rule_before_it_starts_anything(self):
        text = BOOT.read_text(encoding='utf-8')
        branch = text[text.index('} elseif ($Hosted) {'):text.index('} elseif ($LabIp) {')]
        refuse = branch.index("throw 'Hosted servers: re-run setup (the relay has no firewall rule yet).'")
        self.assertIn('Get-D1ServerFirewallProblems', branch[:refuse])
        self.assertIn('Get-D1ServerFirewallRules', branch[:refuse])
        self.assertLess(refuse, branch.index('$relayRun = Start-D1Relay'))


class ListenerScope(unittest.TestCase):
    """Both modes scope their listeners; hosted relies on the relay's actual binds."""

    def test_both_branches_check_listener_scope_and_only_local_preflights_ports(self):
        text = BOOT.read_text(encoding='utf-8')
        hosted = text[text.index('} elseif ($Hosted) {'):text.index('} elseif ($LabIp) {')]
        local = text[text.index('} elseif ($LabIp) {'):text.index('$linuxOut = Linux $out')]
        self.assertIn('Assert-D1ServerPortsFree', local)
        self.assertNotIn('Assert-D1ServerPortsFree', hosted)
        for branch in (hosted, local):
            self.assertIn('Get-D1ListenerScope', branch)
            self.assertIn("listeners.txt", branch)
            self.assertIn('a server listener is outside loopback/lab', branch)
        # one definition of each, and the port list lives only there
        self.assertEqual(text.count('function Assert-D1ServerPortsFree'), 1)
        self.assertEqual(text.count('function Get-D1ListenerScope'), 1)
        self.assertEqual(text.count('80,443,8080,8788,3075,31313,31315,32556'), 1)
        # the relay is checked by its own pid, before the emulator, and stopped by it when it is outside
        self.assertIn('Get-D1ListenerScope @($relayRun.Process.Id)', hosted)
        self.assertRegex(hosted, r'if \(\$scope\.Outside\.Count\) \{ Stop-WinServers; throw')
        self.assertLess(hosted.index('Get-D1ListenerScope'), hosted.index("servers.ready"))

    @unittest.skipUnless(PWSH, 'pwsh is not installed')
    def test_the_scope_function_flags_a_listener_outside_loopback_and_the_lab_address(self):
        with tempfile.TemporaryDirectory() as tmp:
            drv = Path(tmp) / 'driver.ps1'
            drv.write_text(EXTRACT + r'''
function L($a, $p) { [pscustomobject]@{ LocalAddress = $a; LocalPort = $p; OwningProcess = 4242 } }
function Get-NetUDPEndpoint { param($ErrorAction) @(L '10.77.0.2' 3075) }
$tcp = @((L '127.0.0.1' 31313), (L '10.77.0.2' 443))
$ok = Get-D1ListenerScope @(4242) '10.77.0.2' $tcp
"OK outside=$($ok.Outside.Count) lines=$($ok.Lines -join ';')"
$bad = Get-D1ListenerScope @(4242) '10.77.0.2' @($tcp + (L '0.0.0.0' 80))
"BAD outside=$(($bad.Outside | ForEach-Object { "$($_.LocalAddress):$($_.LocalPort)" }) -join ' ')"
''', encoding='utf-8')
            r = run_pwsh(['-File', str(drv)], {'D1_TEST_SRC': str(BOOT), 'D1_TEST_FUNCS': 'Get-D1ListenerScope,Get-D1UdpEndpoint,Test-D1Cmdlet'})
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn('OK outside=0 lines=tcp 127.0.0.1:31313;tcp 10.77.0.2:443;udp 10.77.0.2:3075', r.stdout)
        self.assertIn('BAD outside=0.0.0.0:80', r.stdout)


@unittest.skipUnless(PWSH and WINDOWS, 'the lab scripts are Windows scripts')
class HostedFailureReachesTheLauncher(unittest.TestCase):
    """mission1: d1-agr-run.ps1 ends at once, with the boot's reason, when the boot refuses or its script ends."""

    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.tmp = Path(self._tmp.name)
        self.addCleanup(self._tmp.cleanup)
        self.run_dir = self.tmp / 'contained-boot' / '20261207-010203-t1'
        self.run_dir.mkdir(parents=True)

    def run_check(self, hosted=True, exit_code=None, stale=False, life=30):
        drv = self.tmp / 'driver.ps1'
        drv.write_text(EXTRACT + r'''
$script:BootFolderSaid = $false; $Hosted = [bool]$env:T_HOSTED; $Name = 't1'; $runStartedAt = (Get-Date).AddSeconds(-30)
function Get-D1Path($a, $b) { if ($b) { Join-Path $env:T_STAGING $b } else { $env:T_STAGING } }
function Say($m) { $m }
if ($env:T_STALE) { (Get-Item -LiteralPath $env:T_RUNDIR).CreationTime = (Get-Date).AddHours(-3) }
if ($env:T_EXIT) { $servedProc = Start-Process pwsh -ArgumentList '-NoProfile', '-Command', "exit $env:T_EXIT" -PassThru -WindowStyle Hidden; $servedProc.WaitForExit() }
else { $servedProc = Start-Process pwsh -ArgumentList '-NoProfile', '-Command', "Start-Sleep $env:T_LIFE" -PassThru -WindowStyle Hidden }
try { Stop-IfHostedFailed; 'CONTINUED' }
finally { if (-not $servedProc.HasExited) { Stop-Process -Id $servedProc.Id -Force } }   # also when the check exits: an orphan holds the output pipe
''', encoding='utf-8')
        env = {'D1_TEST_SRC': str(REPO / 'tools' / 'ps4_setup' / 'd1-agr-run.ps1'), 'D1_TEST_FUNCS': 'Publish-BootFolder,Stop-HostedStart,Stop-IfHostedFailed',
               'T_STAGING': str(self.tmp), 'T_RUNDIR': str(self.run_dir), 'T_HOSTED': '1' if hosted else '',
               'T_EXIT': str(exit_code) if exit_code is not None else '', 'T_STALE': '1' if stale else '', 'T_LIFE': str(life)}
        return run_pwsh(['-File', str(drv)], env)

    def test_a_refusal_in_the_boots_run_folder_ends_the_session_script_with_its_text(self):
        (self.run_dir / 'boot-refused.txt').write_text('Hosted servers: re-run setup (the relay has no firewall rule yet).\r\n')
        r = self.run_check(life=3)   # a refused boot stops its servers and ends itself; the script waits for that end
        self.assertEqual(r.returncode, 2, r.stdout + r.stderr)
        self.assertIn('REFUSED: Hosted servers: re-run setup (the relay has no firewall rule yet).', r.stdout)
        self.assertNotIn('CONTINUED', r.stdout)

    def test_an_ended_session_script_without_a_reason_is_reported(self):
        r = self.run_check(exit_code=3)
        self.assertEqual(r.returncode, 2, r.stdout + r.stderr)
        self.assertIn('Hosted servers: the session script ended (exit 3) before the game started', r.stdout)

    def test_a_live_session_script_and_no_refusal_carries_on(self):
        r = self.run_check()
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn('CONTINUED', r.stdout)

    def test_an_older_runs_refusal_is_ignored(self):
        (self.run_dir / 'boot-refused.txt').write_text('Hosted servers: an old refusal\r\n')
        r = self.run_check(stale=True)
        self.assertIn('CONTINUED', r.stdout)

    def test_local_mode_is_not_watched(self):
        (self.run_dir / 'boot-refused.txt').write_text('Refusing: something local\r\n')
        r = self.run_check(hosted=False)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn('CONTINUED', r.stdout)

    def test_the_waits_call_the_watch(self):
        agr = (REPO / 'tools' / 'ps4_setup' / 'd1-agr-run.ps1').read_text(encoding='utf-8')
        self.assertEqual(agr.count('Stop-IfHostedFailed\n') + agr.count('Stop-IfHostedFailed\r\n'), 2)   # WaitFor and WaitForHost
        self.assertIn('d1-relay -ErrorAction', agr)

    # --- the run folder the launcher's bug report finds (d1l::runFolderFromLog: a line starting "run folder: ", cut at " (manifest.json")

    @staticmethod
    def folder_from_log(text):
        found = ''
        for line in text.splitlines():
            line = line.strip()
            if line.startswith('run folder: '):
                rest = line[len('run folder: '):]
                rest = rest.split(' (manifest.json')[0]
                if rest:
                    found = rest
        return found

    def test_mission1_names_no_run_before_the_boot_folder_exists_and_keeps_the_run_dir_line(self):
        # An early "run folder: $D" line would make every start, even one that fails in its first seconds, count as a run in
        # the launcher's destiny-launcher.prev.log rotation, and push out the log of the good run before it.
        agr = (REPO / 'tools' / 'ps4_setup' / 'd1-agr-run.ps1').read_text(encoding='utf-8')
        self.assertNotIn('Say "run folder: $D', agr)
        self.assertIn('Say "run dir: $D"', agr)                              # other tools may read it
        first_wait = agr.index('\nStart-Sleep 20\n')
        said = agr.index('\nPublish-BootFolder', first_wait)
        self.assertLess(first_wait, said)                                    # asked once before the first wait
        self.assertLess(said, agr.index('if (-not (WaitFor ', first_wait))

    def test_a_good_run_a_failed_start_b_and_a_start_c_keep_run_a_as_the_previous_log(self):
        # The launcher keeps the old start log as .prev.log only when it names a run folder (d1l::keepAsPreviousLog).
        run_a = 'launch\nrun folder: C:/runs/a (manifest.json is not copied)\ndone\n'
        run_b = 'launch\nREFUSED: Hosted servers: re-run setup\n'
        prev = ''
        log = run_a                                  # start A
        for new_log in (run_b, 'launch\n'):          # start B fails early, then start C begins
            if self.folder_from_log(log):
                prev = log
            log = new_log
        self.assertEqual(self.folder_from_log(prev), 'C:/runs/a')

    def test_the_boot_folder_is_said_once_it_exists(self):
        drv = self.tmp / 'driver.ps1'
        drv.write_text(EXTRACT + r'''
$script:BootFolderSaid = $false; $Name = 't1'; $runStartedAt = (Get-Date).AddSeconds(-30)
function Get-D1Path($a, $b) { if ($b) { Join-Path $env:T_STAGING $b } else { $env:T_STAGING } }
function Say($m) { $m }
Remove-Item -LiteralPath $env:T_RUNDIR -Recurse -Force
Publish-BootFolder; 'AFTER-NONE'
New-Item -ItemType Directory -Path $env:T_RUNDIR | Out-Null
Publish-BootFolder; Publish-BootFolder
''', encoding='utf-8')
        env = {'D1_TEST_SRC': str(REPO / 'tools' / 'ps4_setup' / 'd1-agr-run.ps1'), 'D1_TEST_FUNCS': 'Publish-BootFolder',
               'T_STAGING': str(self.tmp), 'T_RUNDIR': str(self.run_dir)}
        r = run_pwsh(['-File', str(drv)], env)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        lines = r.stdout.splitlines()
        self.assertEqual(sum(1 for l in lines if l.startswith('run folder: ')), 1, r.stdout)   # the boot folder, once
        self.assertLess(r.stdout.index('AFTER-NONE'), r.stdout.index('run folder: '))           # none said while there was no boot folder
        self.assertEqual(os.path.realpath(self.folder_from_log(r.stdout)), os.path.realpath(self.run_dir))   # Windows may give the temp folder by its short name

    def test_a_waits_loop_value_is_not_polluted_by_the_boot_folder_line(self):
        # WaitFor's output is the value `if` tests: the line must go to the host, not into that output.
        agr = (REPO / 'tools' / 'ps4_setup' / 'd1-agr-run.ps1').read_text(encoding='utf-8')
        self.assertRegex(agr, r'run folder: \$\(\$dirs\[0\]\.FullName\)[^\n]*\| Out-Host')


if __name__ == '__main__':
    unittest.main()

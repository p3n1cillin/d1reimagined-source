# SPDX-License-Identifier: GPL-2.0-or-later
"""Start-D1ContainedBoot.ps1's listener checks without the Windows-only network cmdlets (Wine or Proton), offline.

Wine's PowerShell has no Get-NetTCPConnection or Get-NetUDPEndpoint. The helper functions are cut out of the script by its syntax
tree and run with those cmdlets made unavailable (Test-D1Cmdlet answers $false, and a Get-Net* shadow throws if it is ever called):
they must give a sane answer, say what they skipped in boot-progress.log, and never throw. Nothing here starts a server or the emulator.
"""
from pathlib import Path
import re
import socket
import sys
import tempfile
import unittest

from test_hosted_session import BOOT, EXTRACT, PWSH, run_pwsh

FUNCS = 'Test-D1Cmdlet,Write-D1Degrade,Get-D1TcpListen,Get-D1UdpEndpoint,Get-D1ListenerScope,Assert-D1ServerPortsFree'
NO_CMDLETS = r'''
function Test-D1Cmdlet([string]$Name) { $false }
function Get-NetTCPConnection { throw "The term 'Get-NetTCPConnection' is not recognized" }
function Get-NetUDPEndpoint { throw "The term 'Get-NetUDPEndpoint' is not recognized" }
$out = $env:D1_TEST_OUT
function Write-D1BootProgress([string]$step) { Add-Content -LiteralPath (Join-Path $out 'boot-progress.log') -Value $step }
'''


@unittest.skipUnless(PWSH, 'pwsh is not installed')
class WinePortChecks(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.tmp = Path(self._tmp.name)
        self.addCleanup(self._tmp.cleanup)

    def run_driver(self, body):
        drv = self.tmp / 'driver.ps1'
        drv.write_text(EXTRACT + body, encoding='utf-8')
        r = run_pwsh(['-File', str(drv)], {'D1_TEST_SRC': str(BOOT), 'D1_TEST_FUNCS': FUNCS, 'D1_TEST_OUT': str(self.tmp)})
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        return r.stdout

    def progress(self):
        f = self.tmp / 'boot-progress.log'
        return f.read_text(encoding='utf-8') if f.exists() else ''

    def test_listeners_fall_back_when_the_cmdlets_exist_but_cim_is_broken(self):
        # One Windows PC has no working WMI/CIM: the cmdlets exist and throw "Cannot connect to CIM server. Not found".
        with socket.socket() as s:
            s.bind(('127.0.0.1', 0))
            s.listen(1)
            port = s.getsockname()[1]
            out = self.run_driver(r'''
$ErrorActionPreference = 'Stop'
function Test-D1Cmdlet([string]$Name) { $true }
function Get-NetTCPConnection { throw 'Cannot connect to CIM server. Not found' }
function Get-NetUDPEndpoint { throw 'Cannot connect to CIM server. Not found' }
$out = $env:D1_TEST_OUT
function Write-D1BootProgress([string]$step) { Add-Content -LiteralPath (Join-Path $out 'boot-progress.log') -Value $step }
''' + f'''
$l = @(Get-D1TcpListen)
$mine = @($l | Where-Object {{ $_.LocalPort -eq {port} -and $_.LocalAddress -eq '127.0.0.1' }})
"found=$($mine.Count) owner=[$($mine[0].OwningProcess)]"
"udp=$(@(Get-D1UdpEndpoint @(4242)).Count)"
''')
        self.assertIn('found=1 owner=[]', out)
        self.assertIn('udp=0', out)
        self.assertEqual(self.progress().count('CIM unavailable: TCP/UDP listeners read without their owning process'), 1, self.progress())

    def test_listeners_are_read_without_an_owner_when_the_cmdlets_are_missing(self):
        with socket.socket() as s:
            s.bind(('127.0.0.1', 0))
            s.listen(1)
            port = s.getsockname()[1]
            out = self.run_driver(NO_CMDLETS + f'''
$l = @(Get-D1TcpListen)
$mine = @($l | Where-Object {{ $_.LocalPort -eq {port} -and $_.LocalAddress -eq '127.0.0.1' }})
"found=$($mine.Count) owner=[$($mine[0].OwningProcess)]"
"owned=$(@(Get-D1TcpListen @(4242)).Count)"
"udp=$(@(Get-D1UdpEndpoint @(4242)).Count)"
''')
        self.assertIn('found=1 owner=[]', out)
        self.assertIn('udp=0', out)
        log = self.progress()
        self.assertEqual(log.count('no Get-NetTCPConnection (Wine)'), 1, log)
        self.assertIn('no Get-NetUDPEndpoint (Wine)', log)

    def test_the_scope_is_not_checked_and_never_refuses_without_the_cmdlets(self):
        out = self.run_driver(NO_CMDLETS + r'''
$scope = Get-D1ListenerScope @(4242) '127.77.0.2'
"outside=$($scope.Outside.Count) lines=$($scope.Lines -join ';')"
''')
        self.assertIn('outside=0 lines=not checked', out)
        self.assertIn('listener scope not checked', self.progress())

    def test_a_busy_server_port_is_still_refused_by_address_and_port(self):
        with socket.socket() as s:
            s.bind(('127.0.0.1', 0))
            s.listen(1)
            port = s.getsockname()[1]
            # The busy-port list is fixed in the script, so only the listing is matched on this port; Assert-D1ServerPortsFree
            # must answer (ok, or its own refusal if the machine really has one of those ports busy) and never throw the cmdlet error.
            out = self.run_driver(NO_CMDLETS + f'''
$busy = @(Get-D1TcpListen | Where-Object {{ $_.LocalPort -in {port} }})
"busy=$($busy.Count)"
try {{ Assert-D1ServerPortsFree; "assert=ok" }} catch {{ "assert=$($_.Exception.Message)" }}
''')
        self.assertIn('busy=1', out)
        self.assertNotIn('not recognized', out)

    def test_the_normal_path_uses_the_cmdlets_and_filters_by_owner(self):
        out = self.run_driver(r'''
function Test-D1Cmdlet([string]$Name) { $true }
function Get-NetTCPConnection { param($State, $ErrorAction)
    @([pscustomobject]@{ LocalAddress = '127.0.0.1'; LocalPort = 31313; OwningProcess = 4242 },
      [pscustomobject]@{ LocalAddress = '0.0.0.0'; LocalPort = 80; OwningProcess = 7 }) }
function Get-NetUDPEndpoint { param($ErrorAction) @([pscustomobject]@{ LocalAddress = '0.0.0.0'; LocalPort = 3075; OwningProcess = 4242 }) }
$noted = 0
function Write-D1BootProgress([string]$step) { $script:noted++ }
"all=$(@(Get-D1TcpListen).Count) mine=$(@(Get-D1TcpListen @(4242)).Count) udp=$(@(Get-D1UdpEndpoint @(4242)).Count)"
$scope = Get-D1ListenerScope @(4242) '127.77.0.2'
"outside=$(@($scope.Outside).Count) lines=$($scope.Lines -join ';') noted=$noted"
''')
        self.assertIn('all=2 mine=1 udp=1', out)
        self.assertIn('outside=1 lines=tcp 127.0.0.1:31313;udp 0.0.0.0:3075 noted=0', out)

    def test_every_call_site_goes_through_the_helpers(self):
        text = BOOT.read_text(encoding='utf-8')
        for line in text.splitlines():
            if 'Get-NetTCPConnection' in line or 'Get-NetUDPEndpoint' in line:
                stripped = line.lstrip()
                self.assertTrue(stripped.startswith(('#', '$all = ', 'function Get-NetTCPConnection')) or "Write-D1Degrade '" in stripped
                                or "Test-D1Cmdlet '" in stripped or stripped.startswith('function '), line)


LOOP_FUNCS = 'Test-D1Cmdlet,Write-D1Degrade,Get-D1TcpListen,Get-D1UdpEndpoint,Get-D1ListenerScope'


@unittest.skipUnless(PWSH, 'pwsh is not installed')
class LocalReadyLoopWithoutOwners(unittest.TestCase):
    """The local servers' ready loop and scope check, cut out of the script and run with stubs (no server, no emulator)."""

    def run_loop(self, tcp_stub, activity_host):
        text = BOOT.read_text(encoding='utf-8')
        start = text.index('$deadline = (Get-Date).AddSeconds($(if ($ActivityHost)')
        end = text.index("'ready' | Set-Content")
        with tempfile.TemporaryDirectory() as tmp:
            drv = Path(tmp) / 'driver.ps1'
            (Path(tmp) / 'loop.ps1').write_text(text[start:end], encoding='utf-8')
            drv.write_text(EXTRACT + NO_CMDLETS + tcp_stub + r'''
function L($a, $p) { [pscustomobject]@{ LocalAddress = $a; LocalPort = $p; OwningProcess = $null } }
function Stop-WinServers { 'stopped' }
$LabIp = '10.77.0.2'
$ActivityHost = [bool]$env:D1_TEST_AH
$ahProc = [pscustomobject]@{ Id = 11; HasExited = $false }
$winServers = @([pscustomobject]@{ Id = 10; HasExited = $false }, $ahProc)
try { . (Join-Path $env:D1_TEST_OUT 'loop.ps1'); 'LOOP=passed' } catch { "LOOP=threw: $($_.Exception.Message)" }
'LISTENERS=' + (Get-Content -LiteralPath (Join-Path $out 'listeners.txt') -ErrorAction SilentlyContinue)
''', encoding='utf-8')
            r = run_pwsh(['-File', str(drv)], {'D1_TEST_SRC': str(BOOT), 'D1_TEST_FUNCS': LOOP_FUNCS, 'D1_TEST_OUT': tmp,
                                               'D1_TEST_AH': '1' if activity_host else ''})
            log = (Path(tmp) / 'boot-progress.log').read_text(encoding='utf-8')
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        return r.stdout, log

    UNRELATED = r'''
function Get-D1TcpListen([int[]]$Owners = $null) { @((L '0.0.0.0' 80), (L '10.77.0.2' 443), (L '127.0.0.1' 31313), (L '10.77.0.2' 4110)) }
'''

    def test_unknown_owners_do_not_refuse_for_an_unrelated_listener(self):
        out, log = self.run_loop(self.UNRELATED, False)
        self.assertIn('LOOP=passed', out)
        self.assertIn('LISTENERS=not checked', out)
        self.assertIn('listener scope not checked', log)

    def test_unknown_owners_let_the_activity_host_be_ready_by_address_and_port(self):
        out, log = self.run_loop(self.UNRELATED, True)
        self.assertIn('LOOP=passed', out)
        self.assertIn('readiness matched by address and port only', log)

    def test_the_windows_branch_keeps_the_owner_match(self):
        text = BOOT.read_text(encoding='utf-8')
        self.assertIn('$ahListening = if ($ownersKnown) { $ahProc -and @($listen | Where-Object { $_.OwningProcess -eq $ahProc.Id -and', text)

    def test_the_contained_less_branch_refuses_under_wine_before_any_firewall_cmdlet(self):
        text = BOOT.read_text(encoding='utf-8')
        throw = text.index("if ($Hosted) { throw 'Refusing: this emulator build has no contained network")
        self.assertIn('if (Test-D1Wine) {', text[throw - 40:throw])
        # This PC under Wine gets its own message: its servers need the Windows lab network.
        self.assertIn("throw 'Refusing: This PC servers need the Windows lab network", text[throw:throw + 400])
        self.assertLess(text.index('function Test-D1Wine'), throw)
        self.assertLess(throw, text.index('$profiles = Get-NetFirewallProfile'))
        self.assertLess(text.rindex('} else {', 0, throw), throw)


    def test_wine_is_detected_by_wine_itself_not_by_a_registry_key(self):
        # A Software\Wine key can exist on real Windows (left by another program); it must not decide on its own.
        text = BOOT.read_text(encoding='utf-8')
        start = text.index('function Test-D1Wine {')
        body = text[start:text.index('\n}\n', start)]
        self.assertIn("GetProcAddress($ntdll, 'wine_get_version')", body)
        self.assertIn('$env:WINEPREFIX', body)
        self.assertNotIn('Software\\Wine', body)

    @unittest.skipUnless(sys.platform == 'win32', 'the ntdll export check runs on Windows')
    def test_real_windows_is_not_wine_even_with_a_wine_environment_variable_unset(self):
        with tempfile.TemporaryDirectory() as tmp:
            drv = Path(tmp) / 'wine.ps1'
            drv.write_text(EXTRACT + '"WINE=$(Test-D1Wine)"\n"AGAIN=$(Test-D1Wine)"\n', encoding='utf-8')
            env = {'D1_TEST_SRC': str(BOOT), 'D1_TEST_FUNCS': 'Test-D1Wine', 'WINEPREFIX': '', 'WINELOADER': ''}
            r = run_pwsh(['-File', str(drv)], env)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertEqual(r.stdout.split(), ['WINE=False', 'AGAIN=False'])

if __name__ == '__main__':
    unittest.main()

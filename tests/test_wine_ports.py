# SPDX-License-Identifier: GPL-2.0-or-later
"""Start-D1ContainedBoot.ps1's listener checks without the Windows-only network cmdlets (Wine or Proton), offline.

Wine's PowerShell has no Get-NetTCPConnection or Get-NetUDPEndpoint. The helper functions are cut out of the script by its syntax
tree and run with those cmdlets made unavailable (Test-D1Cmdlet answers $false, and a Get-Net* shadow throws if it is ever called):
they must give a sane answer, say what they skipped in boot-progress.log, and never throw. Nothing here starts a server or the emulator.
"""
from pathlib import Path
import socket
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


if __name__ == '__main__':
    unittest.main()

# SPDX-License-Identifier: GPL-2.0-or-later
"""Start-D1ContainedBoot.ps1's check that the contained host address (127.77.0.2) can be bound, offline.

macOS carries only 127.0.0.1 on lo0 until an alias is added, so Our servers under CrossOver (Wine) on a Mac failed late with
"OS Error 10049". The functions are cut out of the script by its syntax tree and run with an injected address and a simulated
Wine answer. An emulator that carries D1_NET_HOST_PORTS may use 127.0.0.1 instead; an older one gets the refusal naming the alias.
Nothing here starts a server or the emulator.
"""
from pathlib import Path
import tempfile
import unittest

from test_hosted_session import BOOT, EXTRACT, PWSH, run_pwsh

UNBINDABLE = '192.0.2.1'  # TEST-NET-1: never a local address
FUNCS = 'Assert-D1ContainedHostBindable,Get-D1HostPortsList,Set-D1NetHostPortsEnv'


@unittest.skipUnless(PWSH, 'pwsh is not installed')
class ContainedHostBindable(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.tmp = Path(self._tmp.name)
        self.addCleanup(self._tmp.cleanup)

    def run_driver(self, body):
        drv = self.tmp / 'driver.ps1'
        drv.write_text(EXTRACT + body, encoding='utf-8')
        r = run_pwsh(['-File', str(drv)], {'D1_TEST_SRC': str(BOOT), 'D1_TEST_FUNCS': FUNCS})
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        return r.stdout

    def check(self, address, wine, loopback_ok=False):
        return self.run_driver(f'''
function Test-D1Wine {{ ${str(wine).lower()} }}
try {{ 'used=' + (Assert-D1ContainedHostBindable '{address}' ${str(loopback_ok).lower()}) }} catch {{ 'THROWN: ' + $_.Exception.Message }}
''')

    def test_loopback_passes(self):
        self.assertIn('used=127.0.0.1', self.check('127.0.0.1', False))
        self.assertIn('used=127.0.0.1', self.check('127.0.0.1', True))

    def test_wine_gets_the_mac_message(self):
        out = self.check(UNBINDABLE, True)
        self.assertIn('THROWN: Refusing: this Mac carries only 127.0.0.1', out)
        self.assertIn(f'sudo ifconfig lo0 alias {UNBINDABLE} up', out)
        self.assertIn('macos/d1-mac.sh', out)

    def test_windows_gets_the_generic_message(self):
        out = self.check(UNBINDABLE, False)
        self.assertIn(f"THROWN: Refusing: Our servers' address {UNBINDABLE} can't be bound", out)
        self.assertNotIn('Mac', out)
        self.assertNotIn('ifconfig', out)

    def test_emulator_with_host_ports_falls_back_to_loopback(self):
        self.assertIn('used=127.0.0.1', self.check(UNBINDABLE, True, True))
        self.assertIn('used=127.0.0.1', self.check(UNBINDABLE, False, True))

    def test_host_ports_follow_the_offset(self):
        out = self.run_driver('''
"offset20000=" + (Get-D1HostPortsList 20000)
"offset0=" + (Get-D1HostPortsList 0)
''')
        self.assertIn('offset20000=20080,20443', out)
        self.assertIn('offset0=80,443', out)

    def test_host_ports_env_is_set_or_cleared(self):
        out = self.run_driver('''
$env:D1_NET_HOST_PORTS = 'inherited'
Set-D1NetHostPortsEnv ''
"cleared=[$env:D1_NET_HOST_PORTS]"
Set-D1NetHostPortsEnv '20080,20443'
"set=[$env:D1_NET_HOST_PORTS]"
''')
        self.assertIn('cleared=[]', out)
        self.assertIn('set=[20080,20443]', out)

    def test_boot_wiring(self):
        text = BOOT.read_text(encoding='utf-8')
        decide = text.index("Assert-D1ContainedHostBindable $ContainedHost (Test-D1ContainedCapable $exe 'D1_NET_HOST_PORTS')")
        self.assertLess(decide, text.index('$target = if ($Contained)'))
        self.assertLess(decide, text.index("Write-D1BootProgress 'servers ready (hosted)'"))
        self.assertIn("using 127.0.0.1 with ports $HostPorts", text)
        self.assertIn("Set-D1NetHostPortsEnv $(if ($Contained) { $HostPorts } else { '' })", text)
        # the relay and the emulator both get the decided host, not the literal
        self.assertIn('$(if ($Contained) { $ContainedHost } else { \'\' }) $LowPortOffset', text)
        self.assertIn('$env:D1_NET_CONTAINED = $ContainedHost', text)


if __name__ == '__main__':
    unittest.main()

# SPDX-License-Identifier: GPL-2.0-or-later
"""Start-D1ContainedBoot.ps1's check that the contained host address (127.77.0.2) can be bound, offline.

macOS carries only 127.0.0.1 on lo0 until an alias is added, so Our servers under CrossOver (Wine) on a Mac failed late with
"OS Error 10049". The functions are cut out of the script by its syntax tree and run with an injected address and a simulated
Wine answer. An emulator that carries D1_NET_HOST_PORTS may use 127.0.0.1 instead; an older one gets the refusal naming the alias.
Nothing here starts a server or the emulator.
"""
from pathlib import Path
import re
import tempfile
import unittest

from test_hosted_session import BOOT, EXTRACT, PWSH, run_pwsh

UNBINDABLE = '192.0.2.1'  # TEST-NET-1: never a local address
FUNCS = 'Assert-D1ContainedHostBindable,Get-D1HostPortsList,Set-D1NetHostPortsEnv,Get-D1RelayLabWords'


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

    def check(self, address, wine, loopback_ok=False, mac=False):
        return self.run_driver(f'''
function Test-D1Wine {{ ${str(wine).lower()} }}
function Test-D1WineMacHost {{ ${str(mac).lower()} }}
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

    def test_wine_on_a_mac_does_not_trust_a_passing_probe(self):
        # 0.1.15, Apple M4 under Wine: the probe bound 127.77.0.2, then the relay's bind failed with os error 66.
        # 127.0.0.2 binds on Windows, so it stands in for an address whose probe passes.
        self.assertIn('used=127.0.0.1', self.check('127.0.0.2', True, True, mac=True))
        out = self.check('127.0.0.2', True, False, mac=True)
        self.assertIn('THROWN: Refusing: this Mac carries only 127.0.0.1', out)
        # Not a Mac: a passing probe is used as before.
        self.assertIn('used=127.0.0.2', self.check('127.0.0.2', True, True, mac=False))
        self.assertIn('used=127.0.0.2', self.check('127.0.0.2', False, True))

    def test_emulator_with_host_ports_falls_back_to_loopback(self):
        self.assertIn('used=127.0.0.1', self.check(UNBINDABLE, True, True))
        self.assertIn('used=127.0.0.1', self.check(UNBINDABLE, False, True))

    def test_host_ports_follow_the_offset(self):
        out = self.run_driver('''
"offset20000=" + (Get-D1HostPortsList 20000)
"offset0=" + (Get-D1HostPortsList 0)
''')
        self.assertIn('offset20000=20080,20443,3075,4110,8080,8788,31315,32556', out)
        self.assertIn('offset0=80,443,3075,4110,8080,8788,31315,32556', out)

    def test_host_ports_are_the_relays_role_0_tcp_ports(self):
        # ports.rs is the relay's allowlist: the script's list must not drift from it.
        rs = (BOOT.parents[2] / 'ps4' / 'd1-server' / 'crates' / 'd1-relay' / 'src' / 'ports.rs').read_text(encoding='utf-8')
        std = rs[rs.index('pub fn standard()'):]
        std = std[:std.index('pub fn from_file')]
        common = re.search(r'let common = \[([^\]]*)\]', std).group(1)
        role0 = {int(n) for n in re.findall(r'\d+', common)} | {int(n) for n in re.findall(r'r0\.push\((\d+)\)', std)}
        self.assertGreater(len(role0), 7)
        out = self.run_driver('"ports=" + (Get-D1HostPortsList 20000)')
        got = next(l for l in out.splitlines() if l.startswith('ports=')).split('=', 1)[1].split(',')
        want = {p + 20000 if p < 1024 else p for p in role0}
        self.assertEqual({int(p) for p in got}, want)
        self.assertEqual(len(got), len(want))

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

    def test_relay_loop_ports_in_the_fallback(self):
        out = self.run_driver('''
"fallback=" + ((Get-D1RelayLabWords '127.0.0.1') -join ' ')
"normal=" + ((Get-D1RelayLabWords '127.77.0.2') -join ' ')
''')
        self.assertIn('fallback=--lab-addr 127.0.0.1 --loop-ports 31313' + chr(10), out.replace(chr(13), '') + chr(10))
        self.assertIn('normal=--lab-addr 127.77.0.2 --loop-ports 31313,31315', out)
        self.assertIn('$relayWords += Get-D1RelayLabWords $LabAddr', BOOT.read_text(encoding='utf-8'))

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

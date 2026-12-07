# SPDX-License-Identifier: GPL-2.0-or-later
"""The tester network setup adds the KM-TEST Loopback Adapter itself (offline; nothing here installs a device).

d1-lab-net.ps1 apply needs administrator, so its flow is checked structurally: the installer runs before the hardware
wizard, the wizard remains the fallback (opens hdwwiz, exit 2). D1Loopback.ps1 is dot-sourced, its C# is compiled with
Add-Type (never called), and the failure path runs through D1_TEST_LOOPBACK_FAIL=1, which makes the install function throw
before it touches the system. Only tests set that variable.
"""
import os
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parent))
from test_tester_mode import PWSH, SETUP, pwsh  # noqa: E402

LAB_NET = SETUP / 'd1-lab-net.ps1'
LOOPBACK = SETUP / 'D1Loopback.ps1'
WINDOWS = sys.platform == 'win32'


def apply_block():
    text = LAB_NET.read_text(encoding='utf-8')
    start = text.index("if ($Mode -eq 'apply') {")
    return text[start:text.index('Rename-NetAdapter', start)]


class Structure(unittest.TestCase):
    def test_every_adapter_lookup_works_on_any_windows_language(self):
        # The description is localized on non-English Windows (a Russian Windows lists a translated model too); the
        # ComponentID is the hardware id and the same everywhere. Every lookup accepts it, so setup never misses the
        # adapter it just added and never adds a second one.
        for name, count in (('d1-lab-net.ps1', 2), ('Start-D1ContainedBoot.ps1', 1), ('d1-tester-setup.ps1', 1),
                            ('d1-two-clients.ps1', 1)):
            text = (SETUP / name).read_text(encoding='utf-8-sig')
            with self.subTest(name=name):
                self.assertEqual(text.count("ComponentID -eq '*msloop'"), count)
                self.assertNotIn("InterfaceDescription -notlike 'Microsoft KM-TEST", text)

    def test_installer_before_wizard(self):
        block = apply_block()
        self.assertIn('Install-D1LoopbackAdapter', block)
        self.assertLess(block.index('Install-D1LoopbackAdapter'), block.index('hdwwiz.exe'))

    def test_only_when_missing_and_polls_for_the_adapter(self):
        block = apply_block()
        self.assertIn("-like 'Microsoft KM-TEST Loopback Adapter*'", block)
        self.assertLess(block.index('if (-not $nic)'), block.index('Install-D1LoopbackAdapter'))
        self.assertEqual(block.count('Install-D1LoopbackAdapter'), 1)
        self.assertIn('$i -lt 30', block)
        self.assertIn('Get-NetAdapter -IncludeHidden', block)

    def test_fallback_opens_wizard_and_exits_2(self):
        block = apply_block()
        tail = block[block.index('Could not add the adapter automatically'):]
        self.assertIn('Start-Process hdwwiz.exe', tail)
        self.assertIn('Exit-D1LabNet 2', tail)
        self.assertIn('Win+R', tail)
        self.assertIn('can take a while to fill', tail)

    def test_helper_is_sourced_and_licensed(self):
        self.assertIn(r'. "$PSScriptRoot\D1Loopback.ps1"', LAB_NET.read_text(encoding='utf-8'))
        self.assertTrue(LOOPBACK.read_text(encoding='utf-8').startswith('# SPDX-License-Identifier: GPL-2.0-or-later'))

    def test_hardware_id_and_inf(self):
        text = LOOPBACK.read_text(encoding='utf-8')
        self.assertIn("$D1LoopbackHardwareId = '*MSLOOP'", text)
        self.assertIn("$D1LoopbackInfName = 'netloop.inf'", text)
        self.assertIn('DIF_REMOVE', text)
        self.assertIn('DIF_REGISTERDEVICE = 0x19', text)

    def test_remove_mode_does_not_touch_the_adapter(self):
        text = LAB_NET.read_text(encoding='utf-8')
        remove = text[text.index('} else {\n    Set-D1LabNetStep'):]
        self.assertNotIn('Install-D1LoopbackAdapter', remove)
        self.assertNotIn('Remove-PnpDevice', remove)
        self.assertNotIn('pnputil', remove)


@unittest.skipUnless(WINDOWS and PWSH, 'compiles Windows SetupAPI declarations with Add-Type in pwsh')
class Compiles(unittest.TestCase):
    def run_ps(self, code, **env):
        e = dict(os.environ)
        e.update(env)
        return pwsh(['-Command', ". '%s'; %s" % (LOOPBACK, code)], e)

    def test_csharp_compiles_without_calling_install(self):
        r = self.run_ps("Initialize-D1Loopback; [D1.LoopbackInstaller].GetMethod('Install').Name")
        self.assertEqual(r.returncode, 0, r.stderr + r.stdout)
        self.assertEqual(r.stdout.strip(), 'Install')

    def test_failure_hook_throws_before_touching_anything(self):
        r = self.run_ps("try { Install-D1LoopbackAdapter; 'no throw' } catch { 'threw: ' + $_.Exception.Message }", D1_TEST_LOOPBACK_FAIL='1')
        self.assertEqual(r.returncode, 0, r.stderr + r.stdout)
        self.assertIn('threw: simulated install failure', r.stdout)


if __name__ == '__main__':
    unittest.main()

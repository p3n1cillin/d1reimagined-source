# SPDX-License-Identifier: GPL-2.0-or-later
"""Start-D1ContainedBoot.ps1's refusal when Windows won't start a release program (Get-D1BlockedStartHint), offline.

On a tester's Windows 11 PC (0.1.15) a security program blocked d1-relay.exe while it loaded, and the start was refused with
a bare "This command cannot be run due to the error: Access is denied." The hint names the cause and what to do instead.
"""
import tempfile
import unittest
from pathlib import Path

from test_hosted_session import BOOT, EXTRACT, PWSH, run_pwsh


@unittest.skipUnless(PWSH, 'pwsh is not installed')
class BlockedStartHint(unittest.TestCase):
    def hint(self, message):
        with tempfile.TemporaryDirectory() as tmp:
            drv = Path(tmp) / 'driver.ps1'
            drv.write_text(EXTRACT + f"Get-D1BlockedStartHint 'd1-relay.exe' '{message}'\n", encoding='utf-8')
            r = run_pwsh(['-File', str(drv)], {'D1_TEST_SRC': str(BOOT), 'D1_TEST_FUNCS': 'Get-D1BlockedStartHint'})
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
            return r.stdout

    def test_access_denied_names_the_security_block(self):
        out = self.hint('This command cannot be run due to the error: Access is denied.')
        self.assertIn('Refusing: Windows would not start d1-relay.exe', out)
        self.assertIn('Allow the release folder in your security program', out)

    def test_other_errors_pass_through(self):
        out = self.hint('The system cannot find the file specified.')
        self.assertIn('Hosted servers: d1-relay.exe could not start: The system cannot find the file specified.', out)
        self.assertNotIn('security program', out)

    def test_the_relay_start_uses_it(self):
        text = BOOT.read_text(encoding='utf-8')
        self.assertIn("throw (Get-D1BlockedStartHint 'd1-relay.exe' $_.Exception.Message)", text)


if __name__ == '__main__':
    unittest.main()

# SPDX-License-Identifier: GPL-2.0-or-later
"""The local responders are told the player's own name (--npid), the same one the emulator signs on with.

With D1_MP=1 only the responder's own npid keeps the knobs' identity and geared profile; a client signing on
with any other name is given a fresh, empty Guardian (no light, no emblem, no Director nodes). Offline: reads
Start-D1ContainedBoot.ps1 only.
"""
import pathlib
import re
import unittest

BOOT = pathlib.Path(__file__).resolve().parent.parent / 'tools' / 'ps4_setup' / 'Start-D1ContainedBoot.ps1'


class ResponderNpid(unittest.TestCase):
    def setUp(self):
        self.lines = BOOT.read_text(encoding='utf-8-sig').splitlines()

    def _first(self, pattern):
        for i, line in enumerate(self.lines):
            if re.search(pattern, line):
                return i
        self.fail(f'no line matches {pattern!r}')

    def test_every_responder_start_passes_the_npid(self):
        starts = [l for l in self.lines if "'d1-responder.exe'" in l and 'Start-Process' in l]
        self.assertGreaterEqual(len(starts), 2, 'the lab and loopback responders')
        for line in starts:
            self.assertIn("'--npid', $npid", line)

    def test_the_npid_is_set_once_before_the_servers_start(self):
        defs = [i for i, l in enumerate(self.lines) if re.match(r'\s*\$npid\s*=', l)]
        self.assertEqual(len(defs), 1)
        self.assertLess(defs[0], self._first(r"'d1-responder\.exe'"))
        self.assertLess(defs[0], self._first(r'Update-D1EmulatorUsers .*-Npid \$npid'))

    def test_the_emulator_signs_on_with_the_same_name(self):
        self.assertIn('-Npid $npid', self.lines[self._first(r'Update-D1EmulatorUsers .*-Npid')])


if __name__ == '__main__':
    unittest.main()

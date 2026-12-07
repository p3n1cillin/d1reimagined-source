# SPDX-License-Identifier: GPL-2.0-or-later
"""Tester sessions play the cutscenes: static checks that d1-agr-run.ps1 presses no skip key under -NoAutoSkip
and that Start-D1Session.ps1 passes the switch only in tester mode (offline; nothing is run)."""
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
AGR = (ROOT / "tools" / "ps4_setup" / "d1-agr-run.ps1").read_text(encoding="utf-8")
SESSION = (ROOT / "tools" / "launcher" / "Start-D1Session.ps1").read_text(encoding="utf-8")


class NoAutoSkip(unittest.TestCase):
    def test_the_run_script_declares_the_switch(self):
        self.assertRegex(AGR, r"\[switch\]\$NoAutoSkip")

    def test_every_skip_call_is_guarded_by_the_switch(self):
        lines = AGR.splitlines()
        def code(l):  # drop quoted strings and comments, so only a call of the function is left
            return re.sub(r"'[^']*'|\"[^\"]*\"|#.*$", "", l)
        calls = [i for i, l in enumerate(lines) if re.search(r"(?<![-$\w])Skip\b", code(l)) and not l.lstrip().startswith("function")]
        self.assertEqual(len(calls), 2, "expected the prologue retry loop line and the one after in_world: %r" % calls)
        # after in_world: the one-line guard
        after = [i for i in calls if "Start-Sleep 8; Skip; Start-Sleep 10; Skip" in lines[i]]
        self.assertEqual(len(after), 1)
        self.assertIn("if (-not $NoAutoSkip)", lines[after[0]])
        # the prologue retry sits in the else branch of `if ($NoAutoSkip)`
        loop = [i for i in calls if i not in after]
        self.assertEqual(len(loop), 1)
        head = "\n".join(lines[:loop[0]])
        self.assertRegex(head, r"if \(\$NoAutoSkip\) \{[^\n]*\n[^\n]*\n\s*\} else \{\s*\n\s*for \(\$k = 0;[^\n]*$")

    def test_the_title_press_stays_in_both_modes(self):
        self.assertRegex(AGR, r"Start-Sleep 6; & \$pad -Keys NumPad2 \| Out-Null\n")

    def test_the_teleport_wait_is_long_only_with_the_switch(self):
        self.assertIn('$(if ($NoAutoSkip) { 1800 } else { 150 })', AGR)

    def test_the_session_adds_the_switch_only_in_tester_mode(self):
        base = re.search(r"\$agr = @\(.*?\)\n", SESSION, re.S).group(0)
        self.assertNotIn("NoAutoSkip", base)
        self.assertRegex(SESSION, r"if \(Test-D1TesterMode\) \{ \$agr \+= '-NoAutoSkip' \}")
        self.assertEqual(SESSION.count("-NoAutoSkip"), 1)


if __name__ == "__main__":
    unittest.main()

# SPDX-License-Identifier: GPL-2.0-or-later
"""Static checks on the launcher's hosted-servers code (tools/launcher): they need no compiler and no network.

The behaviour (mode rule, key shape, answer parser with hostile bodies, retries, redaction) has C++ unit tests, hosted_tests, run by
tools/launcher/build.ps1 -Test. Here: the rules about secrets that are easiest to break by an edit anywhere in the sources -
the tester key and the relay address are never logged, never put on a command line, never set in this process' environment, and the
address goes only into a child's environment block.
"""
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "tools" / "launcher" / "src"
CODE = {p.name: p.read_text(encoding="utf-8") for p in SRC.glob("*.cpp")}


class HostedSecrets(unittest.TestCase):
    def test_nothing_sets_the_relay_address_in_this_process_environment(self):
        for name, text in CODE.items():
            for m in re.finditer(r"SetEnvironmentVariable\w*\(([^;]*);", text):
                self.assertNotIn("RELAY", m.group(1).upper(), name)
                self.assertNotIn("KEY", m.group(1).upper(), name)
            self.assertNotRegex(text, r"_wputenv|_putenv|putenv\(", name)

    def test_the_address_goes_to_children_through_an_environment_block_only(self):
        launch = CODE["destiny_main.cpp"]
        self.assertIn("childEnvironment(app.relayUrl, app.account.name)", launch)
        self.assertIn("CREATE_UNICODE_ENVIRONMENT", launch)
        win = CODE["hosted_win.cpp"]
        self.assertIn("kRelayUrlEnv", win)
        self.assertIn("kPlayerNameEnv", win)
        # the command line builders never see the address or the key
        for name in ("session.cpp", "setup.cpp"):
            self.assertNotRegex(CODE[name], r"relayUrl|RELAY_URL|tester-key", name)

    def test_no_log_or_event_line_names_the_key_or_the_address(self):
        for name, text in CODE.items():
            for m in re.finditer(r"(logEvent|OutputDebugString\w*|fprintf|printf|setStatus)\(([^;]*);", text):
                call = re.sub(r'L?"(?:[^"\\]|\\.)*"', '""', m.group(2))  # the words of a message are not the secret
                self.assertNotRegex(call, r"relayUrl|\.url\b|loadKey|keyBox|key\b(?!board|s\b|\s*bindings)", f"{name}: {m.group(0)[:80]}")

    def test_the_request_checks_tls_and_follows_no_redirects(self):
        win = CODE["hosted_win.cpp"]
        self.assertIn("WINHTTP_FLAG_SECURE", win)
        self.assertIn("WINHTTP_DISABLE_REDIRECTS", win)
        self.assertNotIn("SECURITY_FLAG_IGNORE", win)
        self.assertNotIn("WINHTTP_OPTION_SECURITY_FLAGS", win)
        self.assertIn("kRelayBodyMax", win)
        self.assertIn("Bearer", win)

    def test_the_key_is_saved_by_replacing_a_temporary_file_for_this_user_only(self):
        win = CODE["hosted_win.cpp"]
        self.assertIn("MoveFileExW", win)
        self.assertIn("MOVEFILE_REPLACE_EXISTING", win)
        self.assertIn("D:P(A;;FA;;;", win)
        self.assertIn("tester-key.txt", win)

    def test_the_window_shows_script_output_only_through_the_hiding_functions(self):
        main = CODE["destiny_main.cpp"]
        for call in ("windowLogLine(", "windowFailureText(", "windowProblemLines("):
            self.assertIn("d1l::" + call, main)
        self.assertNotIn("startFailureText(", main)

    def test_reports_hide_the_key_and_the_address(self):
        self.assertIn("secretsForRedaction", CODE["bug_report.cpp"])
        report = CODE["report.cpp"]
        self.assertIn("hideSecrets(out, what.secrets)", report)

    def test_launcher_text_does_not_name_the_plumbing(self):
        # Texts for testers: strings in the screens and dialogs. No "relay", "VPS" or "hosted" in them, and no exclamation marks.
        for name in ("setup_wizard.cpp", "home_ui.cpp", "destiny_settings.cpp"):
            for m in re.finditer(r'"((?:[^"\\\n]|\\.)*)"', CODE[name]):
                lit = m.group(1)
                if " " not in lit or lit.startswith(("##", "%", "D1_")):
                    continue
                self.assertNotRegex(lit, r"(?i)\b(relay|vps|hosted)\b", f"{name}: {lit}")
        hosted = (ROOT / "tools" / "launcher" / "src" / "hosted.cpp").read_text(encoding="utf-8")
        for m in re.finditer(r'"((?:[^"\\\n]|\\.)*)"', hosted):
            lit = m.group(1)
            if " " in lit and not lit.startswith(("wss", "Bearer")):
                self.assertNotRegex(lit, r"(?i)\b(relay|vps|hosted)\b|!", lit)


if __name__ == "__main__":
    unittest.main()

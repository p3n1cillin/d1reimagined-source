# SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
# SPDX-License-Identifier: GPL-2.0-or-later
"""The macOS release zip: macos/make-macos-release.sh, Play-macOS.command, d1-mac.sh's release mode and the workflow.

The script needs bash, zip and unzip: the build test skips without them (the static checks always run)."""
import os
import re
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
MAKE = REPO / "macos" / "make-macos-release.sh"
PLAY = REPO / "macos" / "Play-macOS.command"
MAC_SH = REPO / "macos" / "d1-mac.sh"
WORKFLOW = REPO / ".github" / "workflows" / "macos-release.yml"
SERVERS = ["d1-activity-host", "d1-oracle", "d1-pkg", "d1-relay", "d1-responder", "shadnet-server"]
COMMIT = "0123456789abcdef0123456789abcdef01234567"


def find_bash():
    if os.name != "nt":
        return shutil.which("bash")
    git = shutil.which("git")
    roots = [Path(git).resolve().parent.parent] if git else []
    roots.append(Path(os.environ.get("ProgramFiles", r"C:\Program Files")) / "Git")
    for root in roots:
        for rel in ("bin/bash.exe", "usr/bin/bash.exe"):
            if (root / rel).is_file():
                return str(root / rel)
    return None


class StaticTests(unittest.TestCase):
    def test_scripts_exist_and_parse(self):
        bash = find_bash()
        for p in (MAKE, PLAY, MAC_SH):
            self.assertTrue(p.is_file(), p)
            self.assertNotIn(b"\r\n", p.read_bytes(), f"{p.name} must use LF")
            if bash:
                r = subprocess.run([bash, "-n", str(p)], capture_output=True, text=True, stdin=subprocess.DEVNULL)
                self.assertEqual(r.returncode, 0, r.stderr)

    def test_make_script_names_the_macos_parts(self):
        text = MAKE.read_text(encoding="utf-8")
        for needle in ("--emulator-commit", "--allow-missing", "bin/macos/servers", "Play-macOS.command",
                       "macOS build:", "ProjectTiger-macos-", "--exclude=./Destiny.exe", "--exclude=./bin/pwsh"):
            self.assertIn(needle, text)
        for b in SERVERS:
            self.assertIn(b, text)

    def test_release_mode_in_d1_mac_sh(self):
        text = MAC_SH.read_text(encoding="utf-8")
        self.assertIn('-d "$HERE/../bin/macos"', text)
        self.assertIn('D1_EMU="$D1_SRC/bin/macos"; D1_SERVER_BIN="$D1_EMU/servers"', text)
        self.assertIn('"${D1_USE_OWN:-}" != 1', text)
        self.assertIn('bin_dir() { echo "${D1_SERVER_BIN:-$D1_SRC/ps4/d1-server/target/release}"; }', text)

    def test_starter_never_prints_the_key(self):
        text = PLAY.read_text(encoding="utf-8")
        self.assertIn("read -r -s", text)
        self.assertIn("chmod 600", text)
        self.assertIn("com.apple.quarantine", text)
        self.assertNotRegex(text, r'(echo|say)[^\n]*\$k\b')

    def test_workflow_shape(self):
        try:
            import yaml
        except ImportError:
            self.skipTest("PyYAML is not installed")
        wf = yaml.safe_load(WORKFLOW.read_text(encoding="utf-8"))
        on = wf.get("on", wf.get(True))
        self.assertEqual(set(on["workflow_dispatch"]["inputs"]), {"release_tag", "emulator_repo", "emulator_tag", "upload"})
        jobs = wf["jobs"]
        self.assertEqual(jobs["macos-servers"]["runs-on"], "macos-26")
        self.assertEqual(wf["permissions"], {"contents": "read"})
        self.assertEqual(jobs["attach"]["permissions"], {"contents": "write"})
        for name, job in jobs.items():
            if name != "attach":
                self.assertNotIn("permissions", job)
        text = WORKFLOW.read_text(encoding="utf-8")
        self.assertIn("shadps4-d1-macos.zip", text)
        for b in ("d1-activity-host", "d1-oracle", "d1-pkg", "d1-relay", "d1-responder", "shadnet-server"):
            self.assertIn(b, text)
        # inputs reach shell code only through env, never pasted into a script
        for m in re.finditer(r"run: \|(.*?)(?=\n      - |\n  \w)", text, re.S):
            self.assertNotIn("${{ inputs.", m.group(1))


class BuildTests(unittest.TestCase):
    def setUp(self):
        self.bash = find_bash()
        if not (self.bash and shutil.which("zip") and shutil.which("unzip")):
            self.skipTest("needs bash, zip and unzip")

    def run_make(self, work: Path, *extra: str):
        return subprocess.run([self.bash, str(MAKE), *extra], capture_output=True, text=True, cwd=work, stdin=subprocess.DEVNULL)

    def make_base(self, work: Path) -> Path:
        base = work / "base"
        (base / "bin" / "servers").mkdir(parents=True)
        (base / "bin" / "pwsh").mkdir()
        (base / "macos").mkdir()
        (base / "Destiny.exe").write_text("x")
        (base / "bin" / "servers" / "d1-relay.exe").write_text("x")
        (base / "macos" / "d1-mac.sh").write_text("old")
        (base / "RELEASE.txt").write_text(f"Project Tiger tester release 9.9.9\nEmulator commit (d1): {COMMIT}\n")
        return base

    def test_help_and_bad_arguments(self):
        with tempfile.TemporaryDirectory() as tmp:
            r = self.run_make(Path(tmp), "--help")
            self.assertEqual(r.returncode, 0)
            self.assertIn("make-macos-release.sh --base", r.stdout)
            self.assertEqual(self.run_make(Path(tmp), "--bogus").returncode, 2)
            self.assertEqual(self.run_make(Path(tmp), "--base").returncode, 2)

    def test_skeleton_layout(self):
        with tempfile.TemporaryDirectory() as tmp:
            work = Path(tmp)
            base = self.make_base(work)
            out = work / "out.zip"
            r = self.run_make(work, "--base", str(base), "--allow-missing", "--out", str(out))
            self.assertEqual(r.returncode, 0, r.stderr)
            names = subprocess.run(["unzip", "-Z1", str(out)], capture_output=True, text=True).stdout.split()
            top = "ProjectTiger-macos-9.9.9/"
            for n in ("Play-macOS.command", "macos/d1-mac.sh", "RELEASE.txt",
                      "SHA256SUMS.txt", "MACOS-RELEASE.md", "bin/macos/servers/PLACEHOLDER.txt"):
                self.assertIn(top + n, names)
            for n in ("Destiny.exe", "bin/pwsh", "bin/servers/d1-relay.exe"):
                self.assertNotIn(top + n, names)
            self.assertTrue(all(n.startswith(top) for n in names))

    def test_full_build_checks_the_emulator_commit(self):
        with tempfile.TemporaryDirectory() as tmp:
            work = Path(tmp)
            base = self.make_base(work)
            servers = work / "servers"
            servers.mkdir()
            for b in SERVERS:
                (servers / b).write_text("bin")
            emu = work / "emu" / "inner"
            emu.mkdir(parents=True)
            (emu / "shadps4").write_text("emu")
            (emu / "libvulkan.dylib").write_text("vk")
            args = ["--base", str(base), "--servers", str(servers), "--emulator", str(work / "emu")]
            bad = self.run_make(work, *args, "--emulator-commit", "ffffffffff", "--out", str(work / "bad.zip"))
            self.assertNotEqual(bad.returncode, 0)
            self.assertIn("not the release's emulator commit", bad.stderr)
            out = work / "ok.zip"
            ok = self.run_make(work, *args, "--emulator-commit", COMMIT[:12], "--out", str(out))
            self.assertEqual(ok.returncode, 0, ok.stderr)
            names = subprocess.run(["unzip", "-Z1", str(out)], capture_output=True, text=True).stdout.split()
            top = "ProjectTiger-macos-9.9.9/"
            for n in ("bin/macos/shadps4", "bin/macos/libvulkan.dylib", "bin/macos/servers/d1-relay", "Play-macOS.command"):
                self.assertIn(top + n, names)
            rel = subprocess.run(["unzip", "-p", str(out), top + "RELEASE.txt"], capture_output=True, text=True).stdout.splitlines()
            self.assertEqual(rel[0], "Project Tiger tester release 9.9.9")
            self.assertTrue(rel[1].startswith("macOS build: ") and COMMIT[:12] in rel[1])

    def test_refuses_game_data(self):
        with tempfile.TemporaryDirectory() as tmp:
            work = Path(tmp)
            base = self.make_base(work)
            (base / "sku_config.txt").write_text("x")
            r = self.run_make(work, "--base", str(base), "--allow-missing", "--out", str(work / "o.zip"))
            self.assertNotEqual(r.returncode, 0)
            self.assertIn("refusing to ship", r.stderr)


if __name__ == "__main__":
    unittest.main()

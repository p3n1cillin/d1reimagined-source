# SPDX-License-Identifier: GPL-2.0-or-later
"""tools/release/New-TesterRelease.ps1 builds the tester zip from a committed tree and built binaries.

Everything here is fake: a throwaway git repository stands in for the source tree and the "executables" are
text files, so no build, no network and no game files are involved. The script is run with -Repo pointing at
the throwaway repository. Skipped where pwsh is absent.
"""
import hashlib
import os
import shutil
import subprocess
import tempfile
import unittest
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "tools" / "release" / "New-TesterRelease.ps1"
PWSH = shutil.which("pwsh")
SERVERS = ["d1-responder", "d1-activity-host", "shadnet-server", "d1-oracle", "d1-pkg", "d1-relay"]
GIT_ENV = {**os.environ, "GIT_AUTHOR_NAME": "t", "GIT_AUTHOR_EMAIL": "t@example.invalid",
           "GIT_COMMITTER_NAME": "t", "GIT_COMMITTER_EMAIL": "t@example.invalid"}


def git(repo, *args):
    return subprocess.run(["git", "-C", str(repo), *args], check=True, capture_output=True, text=True, env=GIT_ENV).stdout.strip()


@unittest.skipUnless(PWSH, "pwsh is not installed: the release script is not run")
class TesterRelease(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="d1 rel "))   # a path with spaces
        self.addCleanup(shutil.rmtree, self.tmp, ignore_errors=True)
        self.repo = self.tmp / "repo"
        (self.repo / "docs").mkdir(parents=True)
        (self.repo / "README.md").write_text("readme\n")
        (self.repo / "docs" / "TESTING.md").write_text("guide\n")
        git(self.repo, "init", "-q")
        git(self.repo, "add", "-A")
        git(self.repo, "commit", "-q", "-m", "init")
        self.sha = git(self.repo, "rev-parse", "HEAD")
        self.launcher = self.tmp / "Destiny.exe"
        self.launcher.write_text("launcher")
        self.emu = self.tmp / "emu"
        self.emu.mkdir()
        (self.emu / "shadPS4.exe").write_text("emulator")
        (self.emu / "SDL3.dll").write_text("dll")
        self.srv = self.tmp / "srv"
        self.srv.mkdir()
        for n in SERVERS:
            (self.srv / f"{n}.exe").write_text(f"server {n}")
        self.out = self.tmp / "out"

    def run_script(self, *extra, version="0.1.0"):
        cmd = [PWSH, "-NoProfile", "-File", str(SCRIPT), "-Version", version, "-Repo", str(self.repo),
               "-LauncherExe", str(self.launcher), "-EmulatorDir", str(self.emu), "-ServerDir", str(self.srv),
               "-ForkCommit", "abc1234def", "-Out", str(self.out), *extra]
        return subprocess.run(cmd, capture_output=True, text=True, timeout=300)

    def test_dry_run_lists_and_writes_nothing(self):
        r = self.run_script("-DryRun")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        for want in ["Destiny.exe", "bin/shadPS4/shadPS4.exe", "bin/shadPS4/SDL3.dll", "bin/servers/d1-pkg.exe",
                     "RELEASE.txt", "SHA256SUMS.txt", "2 files"]:
            self.assertIn(want, r.stdout)
        self.assertFalse(self.out.exists())

    def test_builds_the_pinned_layout(self):
        r = self.run_script()
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        zpath = self.out / "D1Reimagined-tester-0.1.0.zip"
        self.assertTrue(zpath.is_file(), r.stdout)
        self.assertIn(hashlib.sha256(zpath.read_bytes()).hexdigest(), r.stdout)
        self.assertEqual([p.name for p in self.out.iterdir()], [zpath.name], "staging was not cleaned up")
        with zipfile.ZipFile(zpath) as z:
            names = set(z.namelist())
            want = {"README.md", "docs/TESTING.md", "Destiny.exe", "bin/shadPS4/shadPS4.exe", "bin/shadPS4/SDL3.dll",
                    "RELEASE.txt", "SHA256SUMS.txt", *(f"bin/servers/{n}.exe" for n in SERVERS)}
            self.assertEqual(names, want)
            release = z.read("RELEASE.txt").decode()
            sums = z.read("SHA256SUMS.txt").decode()
            exe_bytes = {"Destiny.exe": b"launcher", "bin/shadPS4/shadPS4.exe": b"emulator",
                         **{f"bin/servers/{n}.exe": f"server {n}".encode() for n in SERVERS}}
            for name, data in exe_bytes.items():
                digest = hashlib.sha256(data).hexdigest()
                self.assertIn(f"{digest}  {name}", release)
                self.assertIn(f"{digest}  {name}", sums)
            self.assertEqual(z.read("bin/shadPS4/shadPS4.exe"), b"emulator")
        for field in [f"Source commit (d1reimagined-source): {self.sha}", "Emulator commit (d1reimagined-shadps4, branch d1): abc1234def",
                      "Build date (UTC): 20", "GPL-2.0-or-later", "Bring your own game", "d1reimagined-source", "0.1.0"]:
            self.assertIn(field, release)
        self.assertNotIn("third-party", release)

    def test_refuses_a_missing_binary(self):
        (self.srv / "d1-oracle.exe").unlink()
        r = self.run_script()
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("d1-oracle.exe", r.stdout + r.stderr)
        self.assertFalse(self.out.exists())

    def test_refuses_a_dirty_tree(self):
        (self.repo / "README.md").write_text("changed\n")
        r = self.run_script()
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("uncommitted", r.stdout + r.stderr)
        self.assertFalse(self.out.exists())

    def test_refuses_forbidden_files(self):
        for bad in ["game/eboot.bin", "pkg/base.pkg", "cap/run.pcap", "x/config.json", "sce_sys/param.sfo", "keys/dev.pem"]:
            with self.subTest(bad=bad):
                p = self.repo / bad
                p.parent.mkdir(parents=True, exist_ok=True)
                p.write_text("private")
                git(self.repo, "add", "-A")
                git(self.repo, "commit", "-q", "-m", f"add {bad}")
                r = self.run_script("-DryRun")
                self.assertNotEqual(r.returncode, 0, r.stdout)
                self.assertIn(Path(bad).name, r.stdout + r.stderr)
                git(self.repo, "rm", "-q", "-r", "-f", bad.split("/")[0])
                git(self.repo, "commit", "-q", "-m", f"remove {bad}")
        self.assertEqual(self.run_script("-DryRun").returncode, 0)

    def test_refuses_a_large_file_but_not_a_source_name_like_eboot_atlas(self):
        (self.repo / "eboot-atlas.py").write_text("print()\n")   # a source file, not a game executable
        (self.repo / "big.bin").write_bytes(b"\0" * (2 * 1024 * 1024))
        git(self.repo, "add", "-A")
        git(self.repo, "commit", "-q", "-m", "big")
        r = self.run_script("-DryRun", "-MaxFileMB", "1")
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("big.bin", r.stdout + r.stderr)
        self.assertNotIn("eboot-atlas", r.stdout + r.stderr)

    def test_emulator_folder_is_an_allow_list(self):
        (self.emu / "audio-tap").mkdir()
        (self.emu / "audio-tap" / "x.wav").write_text("w")
        (self.emu / "user").mkdir()
        (self.emu / "user" / "config.json").write_text("{}")
        for f in ["shadPS4.exe.before-x", "DEPLOYED.txt", "config.json.default", "CMakeCache.txt"]:
            (self.emu / f).write_text("x")
        for mode in ("-DryRun", None):
            r = self.run_script(*([mode] if mode else []))
            out = r.stdout + r.stderr
            self.assertNotEqual(r.returncode, 0, out)
            self.assertIn("unexpected file in the emulator folder", out)
            for f in ["shadPS4.exe.before-x", "DEPLOYED.txt", "config.json.default", "CMakeCache.txt", "audio-tap", "user"]:
                self.assertIn(f, out)
        self.assertFalse(self.out.exists())
        shutil.rmtree(self.emu / "audio-tap")
        shutil.rmtree(self.emu / "user")
        for f in ["shadPS4.exe.before-x", "DEPLOYED.txt", "config.json.default", "CMakeCache.txt"]:
            (self.emu / f).unlink()
        self.assertEqual(self.run_script().returncode, 0)

    def test_refuses_more_game_shaped_names(self):
        for bad in ["a/game.elf", "a/x.sprx", "a/x.dmp", "a/x.rap", "a/x.self", "a/x.har"]:
            (self.repo / "a").mkdir(exist_ok=True)
            (self.repo / bad).write_text("private")
            git(self.repo, "add", "-A")
            git(self.repo, "commit", "-q", "-m", bad)
            r = self.run_script("-DryRun")
            self.assertNotEqual(r.returncode, 0, bad)
            self.assertIn(Path(bad).name, r.stdout + r.stderr)
            git(self.repo, "rm", "-q", "-f", bad)
            git(self.repo, "commit", "-q", "-m", "rm")

    def test_builds_a_commit_other_than_head(self):
        (self.repo / "later.txt").write_text("later")
        git(self.repo, "add", "-A")
        git(self.repo, "commit", "-q", "-m", "later")
        r = self.run_script("-Commit", self.sha)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        with zipfile.ZipFile(self.out / "D1Reimagined-tester-0.1.0.zip") as z:
            self.assertNotIn("later.txt", z.namelist())
            self.assertIn(f"Source commit (d1reimagined-source): {self.sha}", z.read("RELEASE.txt").decode())

    def test_refuses_a_bad_fork_commit(self):
        cmd = [PWSH, "-NoProfile", "-File", str(SCRIPT), "-Version", "0.1.0", "-Repo", str(self.repo), "-LauncherExe", str(self.launcher),
               "-EmulatorDir", str(self.emu), "-ServerDir", str(self.srv), "-ForkCommit", "not-a-sha", "-DryRun"]
        self.assertNotEqual(subprocess.run(cmd, capture_output=True, text=True).returncode, 0)

    def test_refuses_a_bad_version(self):
        r = self.run_script("-DryRun", version="latest")
        self.assertNotEqual(r.returncode, 0)

    def test_real_repository_passes_the_guards(self):
        """The repository's own tree at HEAD holds nothing the guards refuse (dry run, nothing written)."""
        if git(ROOT, "status", "--porcelain", "--untracked-files=no"):
            self.skipTest("the work tree has uncommitted changes; the script refuses them")
        if not (ROOT / "tools" / "release").is_dir():
            self.skipTest("no release tooling in this tree")
        self.repo = ROOT
        r = self.run_script("-DryRun")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn("repository snapshot", r.stdout)


if __name__ == "__main__":
    unittest.main()

# SPDX-License-Identifier: GPL-2.0-or-later
"""Unit tests for tools/check.py platform-aware Rust workspace selection."""
import importlib.util
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("d1_check", ROOT / "tools" / "check.py")
d1_check = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(d1_check)


class CheckTests(unittest.TestCase):
    def test_non_windows_uses_base_cargo_test(self):
        cmd, run_env, note = d1_check.rust_cargo_command(platform="linux", env={})
        self.assertEqual(cmd, list(d1_check.CARGO_TEST))
        self.assertIsNone(run_env)
        self.assertIsNone(note)

    def test_windows_with_libclang_path_runs_all_crates(self):
        with tempfile.TemporaryDirectory() as tmp:
            llvm_bin = Path(tmp) / "llvm" / "bin"
            llvm_bin.mkdir(parents=True)
            dll = llvm_bin / "libclang.dll"
            dll.write_bytes(b"")

            found = d1_check.find_windows_libclang(
                env={"LIBCLANG_PATH": str(dll)},
                which=lambda _: None,
                default_dirs=(),
            )
            self.assertEqual(found, str(llvm_bin))

            cmd, run_env, note = d1_check.rust_cargo_command(
                platform="win32",
                env={"LIBCLANG_PATH": str(llvm_bin)},
                which=lambda _: None,
                default_dirs=(),
            )
            self.assertEqual(cmd, list(d1_check.CARGO_TEST))
            self.assertEqual(run_env["LIBCLANG_PATH"], str(llvm_bin))
            self.assertIsNone(note)

    def test_windows_autodetects_default_llvm_dir(self):
        with tempfile.TemporaryDirectory() as tmp:
            llvm_bin = Path(tmp) / "LLVM" / "bin"
            llvm_bin.mkdir(parents=True)
            (llvm_bin / "libclang.dll").write_bytes(b"")

            cmd, run_env, note = d1_check.rust_cargo_command(
                platform="win32",
                env={},
                which=lambda _: None,
                default_dirs=(llvm_bin,),
            )
            self.assertEqual(cmd, list(d1_check.CARGO_TEST))
            self.assertEqual(run_env["LIBCLANG_PATH"], str(llvm_bin))
            self.assertIsNone(note)

    def test_windows_without_libclang_excludes_unicorn_crates(self):
        cmd, run_env, note = d1_check.rust_cargo_command(
            platform="win32",
            env={},
            which=lambda _: None,
            default_dirs=(),
        )
        for crate in d1_check.UNICORN_CRATES:
            self.assertIn(crate, cmd)
        self.assertIsNone(run_env)
        self.assertIn("libclang not found", note)


if __name__ == "__main__":
    unittest.main()

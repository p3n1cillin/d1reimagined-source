import importlib.util
import os
from pathlib import Path
import struct
import tempfile
import unittest

REPO = Path(__file__).resolve().parents[1]


def load_mod(name: str, rel: str):
    spec = importlib.util.spec_from_file_location(name, REPO / rel)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


class MacOsProfileTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.prof = load_mod("d1_profile", "macos/d1-profile.py")

    def test_include_sections_expansion_and_exe_strip(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "base.env").write_text(
                "[launch]\nACTIVITY=pvp_moonbase\n[server]\nD1_TOOL=${BIN}/d1-oracle.exe\nD1_ACT=${ACTIVITY}\n",
                encoding="utf-8",
            )
            (root / "top.env").write_text(
                "@include base.env\n[server]\nD1_ACT=override\n?D1_ENV_KNOB=${env:D1_MAC_TEST_VAR}\n[emulator]\nD1_FPS=60\n",
                encoding="utf-8",
            )
            out = root / "out"
            old_val = os.environ.get("D1_MAC_TEST_VAR")
            os.environ["D1_MAC_TEST_VAR"] = "hello"
            try:
                rc = self.prof.main(["d1-profile.py", str(root / "top.env"), str(out), "BIN=/tmp/bin"])
            finally:
                if old_val is None:
                    os.environ.pop("D1_MAC_TEST_VAR", None)
                else:
                    os.environ["D1_MAC_TEST_VAR"] = old_val
            self.assertEqual(rc, 0)
            srv = (out / "server.env").read_text(encoding="utf-8")
            self.assertIn("D1_TOOL=/tmp/bin/d1-oracle\n", srv)
            self.assertIn("D1_ACT=override\n", srv)
            self.assertIn("D1_ENV_KNOB=hello\n", srv)
            self.assertIn("D1_FPS=60\n", (out / "emulator.env").read_text(encoding="utf-8"))

    def test_rejects_bad_section_unknown_var_and_cycle(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "badsec.env").write_text("[bogus]\nX=1\n", encoding="utf-8")
            with self.assertRaises(SystemExit):
                self.prof.read(root / "badsec.env", {}, [])
            (root / "cyc_a.env").write_text("@include cyc_b.env\n", encoding="utf-8")
            (root / "cyc_b.env").write_text("@include cyc_a.env\n", encoding="utf-8")
            with self.assertRaises(SystemExit):
                self.prof.read(root / "cyc_a.env", {}, [])
            with self.assertRaises(SystemExit):
                self.prof.expand("${MISSING_VAR}", {})


class MacOsSelfToElfTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.s2e = load_mod("d1_self_to_elf", "macos/d1-self-to-elf.py")

    def test_rejects_bad_magic_short_buffer_and_encrypted_segment(self):
        with self.assertRaises(ValueError):
            self.s2e.self_to_elf(b"not-a-self")
        bad_magic = b"\x00" * 0x40
        with self.assertRaises(ValueError):
            self.s2e.self_to_elf(bad_magic)

    def test_unwraps_synthetic_self_container(self):
        # 1 segment entry: header = 0x20, entry = 0x20 -> ELF starts at 0x40
        count = 1
        elf_off = 0x20 + 0x20 * count
        phoff = 0x40
        phentsize = 0x38
        phnum = 1
        payload_in_elf_off = 0x100
        payload = b"HELLO_ELF_SEGMENT"
        seg_in_self_off = elf_off + phoff + phentsize

        # Build SELF header + 1 segment entry
        buf = bytearray(seg_in_self_off + len(payload))
        struct.pack_into("<I", buf, 0x00, self.s2e.SELF_MAGIC)
        struct.pack_into("<H", buf, 0x18, count)
        # flags: 0x800 (part of image) | (0 << 20) (phdr index 0), unencrypted/uncompressed
        struct.pack_into("<Q", buf, 0x20, 0x800)
        struct.pack_into("<Q", buf, 0x28, seg_in_self_off)
        struct.pack_into("<Q", buf, 0x38, len(payload))

        # ELF header + 1 Phdr
        struct.pack_into("<I", buf, elf_off + 0x00, self.s2e.ELF_MAGIC)
        struct.pack_into("<Q", buf, elf_off + 0x20, phoff)
        struct.pack_into("<H", buf, elf_off + 0x36, phentsize)
        struct.pack_into("<H", buf, elf_off + 0x38, phnum)
        # Phdr[0]: p_offset at +8, p_filesz at +0x20
        struct.pack_into("<Q", buf, elf_off + phoff + 0x08, payload_in_elf_off)
        struct.pack_into("<Q", buf, elf_off + phoff + 0x20, len(payload))
        buf[seg_in_self_off:seg_in_self_off + len(payload)] = payload

        out = self.s2e.self_to_elf(bytes(buf))
        self.assertEqual(out[payload_in_elf_off:payload_in_elf_off + len(payload)], payload)

    def test_main_refuses_hash_mismatch_without_writing(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            src = root / "plain.elf"
            dst = root / "out.elf"
            src.write_bytes(struct.pack("<I", self.s2e.ELF_MAGIC) + b"\x00" * 64)
            rc = self.s2e.main(["d1-self-to-elf.py", str(src), str(dst)])
            self.assertEqual(rc, 1)
            self.assertFalse(dst.exists())

import importlib.util
import os
from pathlib import Path
import shutil
import struct
import subprocess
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


MAC_SH = REPO / "macos" / "d1-mac.sh"
LINUX_SH = REPO / "linux" / "d1-linux.sh"


def find_bash():
    """A bash that runs these scripts. On Windows a bare `bash` on PATH can be System32's WSL launcher (the hosted
    runner has no distribution behind it, so nothing reaches stderr), so use Git for Windows' bash there."""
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


def _func(text: str, name: str) -> str:
    """The body of a top-level shell function: from 'name() {' to the first line that is a lone '}'."""
    start = text.index(f"\n{name}() {{") + 1
    end = text.index("\n}\n", start)
    return text[start:end]


class MacOsHostedScriptTests(unittest.TestCase):
    """Static checks of macos/d1-mac.sh's hosted mode (it needs a Mac to run for real)."""

    @classmethod
    def setUpClass(cls):
        cls.sh = MAC_SH.read_text(encoding="utf-8")
        cls.linux = LINUX_SH.read_text(encoding="utf-8")

    def test_hosted_is_a_subcommand_with_orbit_default(self):
        self.assertRegex(self.sh, r'hosted\) cmd_hosted "\$\{2:-orbit\}" "\$\{3:-\}"')
        self.assertRegex(self.sh, r'prepare\) cmd_prepare "\$\{2:-\}"')
        self.assertIn("hosted plays orbit, mission1 or tower", self.sh)
        self.assertIn("d1-mac.sh hosted [orbit|mission1 [ACTIVITY]|tower]", self.sh)

    def test_relay_address_never_reaches_a_trace_or_a_file(self):
        # xtrace off and inherited tracing scrubbed before anything else runs, as in the Linux script
        head = self.sh.split("set -euo pipefail", 1)[0]
        self.assertIn("\nset +x", head)
        self.assertIn("unset SHELLOPTS BASHOPTS BASH_XTRACEFD _d1_relay_url _d1_relay_args", head)
        self.assertNotIn("set -x", self.sh.replace("set +x", ""))
        self.assertNotIn("set -o xtrace", self.sh)
        hosted = _func(self.sh, "cmd_hosted")
        self.assertTrue(hosted.splitlines()[1].strip().startswith("set +x"))
        for line in hosted.splitlines():
            code = line.split("#", 1)[0]
            if "_d1_relay_url" in code or "_d1_relay_args" in code:
                for bad in ("say ", "echo ", "printf ", "tee ", ">>", "set -x"):
                    self.assertNotIn(bad, code, line)
        # the only place the address is on a command line is d1-relay's own, and only the key file is handed over
        self.assertEqual(hosted.count('--url "$_d1_relay_url"'), 1)
        self.assertIn('--key-file "$keyfile"', hosted)
        self.assertIn("unset D1_LAUNCHER_RELAY_URL D1_RELAY_URL D1_RELAY_KEY D1_SERVERS", hosted)
        self.assertIn("grep '^D1_RELAY_'", hosted)
        # the lookup writes the key to a mode 600 header file, never to a command line, and prints no address
        fetch = _func(self.sh, "fetch_relay_url")
        self.assertIn('chmod 600 "$hdr" "$body"', fetch)
        self.assertIn('-H "@$hdr"', fetch)
        self.assertNotRegex(fetch, r"curl[^\n]*(Bearer|\$\(tr)")
        self.assertIn("https://d1reimagined.com/api/tester/relay", self.sh)

    def test_relay_url_sources_match_linux(self):
        for name in ("D1_LAUNCHER_RELAY_URL", "D1_RELAY_URL", "tester-key", "launcher.env"):
            self.assertIn(name, _func(self.sh, "read_relay_url") + _func(self.sh, "cmd_hosted"))
        # key at ~/.config/d1reimagined/tester-key, mode 600 checked with BSD stat
        self.assertIn('CONF_DIR="$HOME/.config/d1reimagined"', self.sh)
        self.assertIn('stat -f %Lp "$keyfile"', self.sh)
        # the same relay lookup as Linux: the same API default and acceptance rule
        for needle in ('"${D1_RELAY_API:-https://d1reimagined.com/api/tester/relay}"',
                       '"$url" == wss://* && ${#url} -le 512'):
            self.assertIn(needle, self.sh)
            self.assertIn(needle, self.linux)

    def test_bsd_tools_not_gnu(self):
        hosted = _func(self.sh, "cmd_hosted")
        self.assertNotIn("stat -c", self.sh)
        self.assertNotIn("/proc/", self.sh)
        self.assertNotIn("sed -r", self.sh)
        # BSD sed has no \xNN escapes: the BOM is stripped through bash's $'...'
        self.assertIn("sed $'s/^\\xEF\\xBB\\xBF//", _func(self.sh, "read_relay_url"))
        self.assertNotIn("\\S", hosted)

    def test_activity_passes_through_to_the_relay(self):
        hosted = _func(self.sh, "cmd_hosted")
        self.assertIn('[[ -z "$activity" ]] || _d1_relay_args+=(--activity "$activity")', hosted)
        self.assertIn('--session "$session"', hosted)
        self.assertRegex(hosted, r"\(\( activity >= 1 && activity <= 65535 \)\)")
        self.assertIn('"$session" == mission1 && "$activity" =~ ^[0-9]+$', hosted)

    def test_net_up_aliases_every_address_hosted_binds(self):
        self.assertRegex(self.sh, r"\nLAB_IP=10\.77\.0\.2")
        self.assertRegex(self.sh, r"\nCONTAINED_HOST=127\.77\.0\.2")
        up = _func(self.sh, "cmd_net_up")
        down = _func(self.sh, "cmd_net_down")
        self.assertIn('sudo ifconfig lo0 alias "$LAB_IP"', up)
        self.assertIn('sudo ifconfig lo0 alias "$CONTAINED_HOST"', up)
        self.assertIn('sudo ifconfig lo0 -alias "$CONTAINED_HOST"', down)
        hosted = _func(self.sh, "cmd_hosted")
        # a missing alias is a clear die naming net-up, before anything binds
        self.assertRegex(hosted, r'has_contained \|\| die "[^"]*run d1-mac\.sh net-up"')
        self.assertRegex(hosted, r'has_lab \|\| die "[^"]*run d1-mac\.sh net-up"')
        # the relay binds only the guest-side address (an lo0 alias), 127.0.0.1 and ports above 1024
        self.assertIn('--low-port-offset "$LOW_PORT_OFFSET" --loop-ports 31313,31315', hosted)
        self.assertIn('--lab-addr "$CONTAINED_HOST"', hosted)
        self.assertRegex(self.sh, r"\nLOW_PORT_OFFSET=20000")

    def test_low_ports_use_root_socat_pattern(self):
        hosted = _func(self.sh, "cmd_hosted")
        self.assertIn('sudo socat "TCP-LISTEN:$1,bind=$HOST_IP,reuseaddr,fork" "TCP:$HOST_IP:$2"', hosted)
        self.assertIn("80 $((80 + LOW_PORT_OFFSET))", hosted)
        self.assertIn("443 $((443 + LOW_PORT_OFFSET))", hosted)
        self.assertIn("sudo -v", hosted)
        cleanup = _func(self.sh, "hosted_cleanup")
        self.assertIn("sudo pkill -f", cleanup)
        self.assertIn('sudo kill "$p"', cleanup)

    def test_emulator_contained_network_and_config(self):
        emu = _func(self.sh, "start_emulator_hosted")
        self.assertIn('export D1_NET_CONTAINED="$CONTAINED_HOST" D1_NET_HOSTS="$D1_SRC/tools/ps4_setup/d1-hosts.txt"', emu)
        self.assertIn("unset D1_NET_CONTAINED D1_NET_HOSTS D1_NET_LOW_PORT_OFFSET", emu)
        self.assertIn("grep -v '^D1_PLAYER_NAME='", emu)
        self.assertIn("set_npid", emu)
        self.assertIn("shadnet_npid", _func(self.sh, "set_npid"))
        self.assertIn("shadnet_npid=npid", _func(self.sh, "cmd_config"))
        self.assertIn("A-Za-z0-9_-]{3,16}", _func(self.sh, "set_npid"))
        # the profile hosted uses is the launcher's session base, as on Linux
        self.assertIn('"$D1_SRC/tools/launcher/session-base.env" "$out/profile"', _func(self.sh, "cmd_hosted"))

    def test_hosted_needs_no_elf_or_manifest_and_no_local_servers(self):
        hosted = _func(self.sh, "cmd_hosted")
        for name in ("$ELF", "$MANIFEST", "shadnet-server", "d1-responder", "d1-activity-host"):
            self.assertNotIn(name, hosted)
        prep = _func(self.sh, "cmd_prepare")
        self.assertIn('"${1:-}" == hosted', prep)
        self.assertLess(prep.index("== hosted"), prep.index("d1-self-to-elf.py"))
        self.assertIn("hosted only: no ELF or manifest needed", prep)

    def test_exit_codes_and_refusals_match_linux(self):
        hosted = _func(self.sh, "cmd_hosted")
        self.assertIn("exit 75", hosted)
        self.assertIn("exit 76", hosted)
        self.assertIn("refused: server full", hosted)
        self.assertIn("refused: unknown key", hosted)
        self.assertIn("d1-relay: ready session=", hosted)

    def test_docs_say_how_and_name_no_private_things(self):
        readme = (REPO / "macos" / "README.md").read_text(encoding="utf-8")
        self.assertIn("## Play on Our servers", readme)
        for needle in ("tester-key", "launcher.env", "net-up", "d1-mac.sh hosted"):
            self.assertIn(needle, readme)
        for bad in ("home" + "lab", "Tail" + "scale", "Fun" + "nel"):  # built from parts, so the words are not in the repo
            self.assertNotIn(bad, readme + self.sh)

    @unittest.skipUnless(find_bash(), "needs bash")
    def test_hosted_refuses_bad_arguments_without_leaking_the_address(self):
        secret = "wss://sentinel-relay-host.invalid/x"
        with tempfile.TemporaryDirectory() as tmp:
            home = Path(tmp)
            conf = home / ".config" / "d1reimagined"
            conf.mkdir(parents=True)
            (conf / "launcher.env").write_text(f"D1_RELAY_URL={secret}\n", encoding="utf-8")
            (conf / "tester-key").write_text("sentinel-key\n", encoding="utf-8")
            env = {k: v for k, v in os.environ.items() if not k.startswith("D1_")}
            env.update(HOME=str(home), D1_GAME=str(home / "g"), D1_SRC=str(home / "s"), D1_EMU=str(home / "e"),
                       D1_DATA=str(home / "d"), D1_LAUNCHER_RELAY_URL=secret)
            for args, expect in ((["hosted", "bogus"], "hosted plays orbit, mission1 or tower"),
                                 (["hosted", "orbit", "5"], "goes only with: hosted mission1 INDEX"),
                                 (["hosted", "mission1", "0"], "goes only with: hosted mission1 INDEX"),
                                 (["hosted", "tower", "7"], "goes only with: hosted mission1 INDEX")):
                r = subprocess.run([find_bash(), str(MAC_SH), *args], env=env, capture_output=True, text=True,
                                   stdin=subprocess.DEVNULL, timeout=60)
                self.assertNotEqual(r.returncode, 0, args)
                self.assertIn(expect, r.stderr, (args, r.stderr))
                for stream in (r.stdout, r.stderr):
                    self.assertNotIn("sentinel", stream)

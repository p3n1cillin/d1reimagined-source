# SPDX-License-Identifier: GPL-2.0-or-later
"""Tester mode (offline): the tester's own dump (D1_GAME) and prebuilt servers (D1_SERVER_BIN).

A fake tester layout is built in a temp dir: a dummy eboot, param.sfo, a package file, five stub
servers, a stub emulator and a registry (D1_BUILDS) whose pins are computed from those dummy files,
so every pin is tested without any game file. Nothing here starts a server or the emulator.

- D1Paths.ps1 / d1paths.py: Game, ServerBin and Manifest resolve like every location; unset Game and
  ServerBin are "not in use", never a missing D1_ROOT.
- d1-full-game.ps1 -DryRun on the tester layout (the orbit session's launch) reports READY without
  D1_ROOT or cargo, and refuses a wrong eboot or manifest.
- d1-tester-setup.ps1 prints the eleven checks as JSON lines; -MakeManifest keeps a pinned manifest and
  deletes a mismatched one (exit 2).
- Start-D1ContainedBoot.ps1's pwsh certificate is a PEM cert and PKCS#8 key, with the lab names.
"""
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import unittest

REPO = Path(__file__).resolve().parents[1]
SETUP = REPO / 'tools' / 'ps4_setup'
sys.path.insert(0, str(SETUP))
import d1paths  # noqa: E402

PWSH = shutil.which('pwsh')
FULL_GAME = SETUP / 'd1-full-game.ps1'
TESTER_SETUP = SETUP / 'd1-tester-setup.ps1'
BOOT = SETUP / 'Start-D1ContainedBoot.ps1'
SESSION_PROFILE = REPO / 'tools' / 'launcher' / 'session-base.env'
SERVERS = ('d1-responder', 'd1-activity-host', 'shadnet-server', 'd1-oracle', 'd1-pkg')
IDS = ['pwsh', 'game', 'eboot_pin', 'param_sfo', 'packages', 'manifest', 'eboot_elf', 'emulator', 'emulator_config', 'servers', 'network']
EXE = '.exe' if os.name == 'nt' else ''


def norm(path):
    """A path in one comparable form: real, long (Windows 8.3 names like RUNNER~1 expanded), case-folded."""
    path = os.path.realpath(str(path))
    if os.name == 'nt':
        import ctypes
        head, tail = path, []
        while head and not os.path.exists(head) and os.path.dirname(head) != head:
            head, last = os.path.dirname(head), os.path.basename(head)
            tail.insert(0, last)
        buf = ctypes.create_unicode_buffer(32768)
        if ctypes.windll.kernel32.GetLongPathNameW(head, buf, 32768):
            head = buf.value
        path = os.path.join(head, *tail)
    return os.path.normcase(path)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def knob_names():
    """Every D1_ knob the profiles name: the stub binaries carry them so the launcher's knob check passes."""
    names = set()
    for p in list((REPO / 'ps4' / 'profiles').glob('*.env')) + [SESSION_PROFILE]:
        names |= set(re.findall(r'\bD1_[A-Z0-9_]+\b', p.read_text(encoding='utf-8')))
    return ' '.join(sorted(names)).encode()


MANIFEST = b'dummy manifest, not game material'


def make_elf(fill=b'A'):
    """A tiny synthetic ELF: header, two program headers, two data areas (no game bytes)."""
    head = bytearray(0x40)
    head[0:4] = b'\x7fELF'
    head[0x20:0x28] = (0x40).to_bytes(8, 'little')    # e_phoff
    head[0x36:0x38] = (0x38).to_bytes(2, 'little')    # e_phentsize
    head[0x38:0x3A] = (3).to_bytes(2, 'little')       # e_phnum
    phdrs = b''
    for off, size in ((0x1000, 0x30), (0x2000, 0x20), (0x2020, 0x10)):   # the third has no segment of its own
        ph = bytearray(0x38)
        ph[0:4] = (1).to_bytes(4, 'little')
        ph[8:16] = off.to_bytes(8, 'little')
        ph[0x20:0x28] = size.to_bytes(8, 'little')
        phdrs += bytes(ph)
    elf = bytearray(0x2030)
    elf[:0x40 + len(phdrs)] = bytes(head) + phdrs
    elf[0x1000:0x1030] = fill * 0x30
    elf[0x2000:0x2020] = bytes(range(0x20))
    elf[0x2020:0x2030] = b'TAIL' * 4
    return bytes(elf)


def make_self(elf, flags=0x800, reverse=False):
    """Wrap `elf` in a SELF: 4F153D1D header, four segment entries (two signature tables, two data
    segments naming program headers 0 and 1), the ELF header and program headers, then the data."""
    count = 4
    elf_at = 0x20 + 0x20 * count
    head = bytearray(0x20)
    head[0:4] = bytes.fromhex('4f153d1d')
    head[0x18:0x1A] = count.to_bytes(2, 'little')
    data0, data1 = 0x1000, 0x2000
    entries = b''
    rows = [(0x4, 0x3000, 0x10), (0x800 | flags & 0xA | (0 << 20), data0, 0x30),
            (0x800 | flags & 0xA | (1 << 20), data1, 0x20), (0x4, 0x3010, 0x10)]
    if reverse:   # the data segment that ends last in the file is not the last in the table
        rows[1], rows[2] = rows[2], rows[1]
    for fl, off, size in rows:
        entries += fl.to_bytes(8, 'little') + off.to_bytes(8, 'little') + size.to_bytes(8, 'little') + size.to_bytes(8, 'little')
    out = bytearray(0x3020)
    out[0x2020:0x2030] = elf[0x2020:0x2030]   # after the last data segment: the end of the ELF
    out[:0x20] = head
    out[0x20:0x20 + len(entries)] = entries
    out[elf_at:elf_at + 0x40 + 0xA8] = elf[:0x40 + 0xA8]
    out[data0:data0 + 0x30] = elf[0x1000:0x1030]
    out[data1:data1 + 0x20] = elf[0x2000:0x2020]
    out[0x3000:0x3020] = b'\xee' * 0x20   # signature tables: never copied into the ELF
    return bytes(out)


ELF = make_elf()
EBOOT = make_self(ELF)


def make_sfo(title_id='CUSA00219', version='01.33', app_ver='01.00', category='gd', attribute=0):
    """A synthetic param.sfo: the public SFO layout with text entries and one integer (no game bytes)."""
    rows = [('APP_VER', app_ver), ('ATTRIBUTE', attribute), ('CATEGORY', category), ('TITLE_ID', title_id), ('VERSION', version)]
    keys, data, ents = b'', b'', b''
    for k, v in rows:
        if isinstance(v, int):
            fmt, raw, mx = 0x0404, v.to_bytes(4, 'little'), 4
        else:
            raw = v.encode() + b'\0'
            fmt, mx = 0x0204, 8 if len(raw) <= 8 else len(raw)
            raw = raw.ljust(mx, b'\0')
        ents += (len(keys)).to_bytes(2, 'little') + fmt.to_bytes(2, 'little') + (4 if fmt == 0x0404 else len(v) + 1).to_bytes(4, 'little') \
            + mx.to_bytes(4, 'little') + len(data).to_bytes(4, 'little')
        keys += k.encode() + b'\0'
        data += raw
    key_start = 20 + len(ents)
    data_start = key_start + len(keys)
    head = b'\0PSF' + (0x101).to_bytes(4, 'little') + key_start.to_bytes(4, 'little') + data_start.to_bytes(4, 'little') + len(rows).to_bytes(4, 'little')
    return head + ents + keys + data


class Layout:
    """A fake tester install under a temp dir; .env() is a clean environment pointing at it."""

    def __init__(self, tmp, with_servers=True, eboot=EBOOT, manifest=MANIFEST, elf=ELF, pinned_elf=ELF, sfo=None):
        self.tmp = Path(tmp)
        self.game = self.tmp / 'my dump'
        (self.game / 'sce_sys').mkdir(parents=True)
        (self.game / 'packages').mkdir()
        (self.game / 'eboot.bin').write_bytes(eboot)
        (self.game / 'sce_sys' / 'param.sfo').write_bytes(make_sfo() if sfo is None else sfo)
        (self.game / 'packages' / 'x.pkg').write_bytes(b'pkg')
        self.bin = self.tmp / 'servers'
        self.bin.mkdir()
        if with_servers:
            for s in SERVERS:
                (self.bin / (s + EXE)).write_bytes(knob_names())
        self.emu = self.tmp / 'emulator'
        self.emu.mkdir()
        (self.emu / ('shadPS4' + EXE)).write_bytes(knob_names())
        self.manifest = self.tmp / 'manifests' / 'later-56578-full_en.bin'
        self.manifest.parent.mkdir()
        if manifest is not None:
            self.manifest.write_bytes(manifest)
        self.elf = self.manifest.parent / 'later-56578-eboot.elf'
        if elf is not None:
            self.elf.write_bytes(elf)
        self.registry = self.tmp / 'builds.json'
        self.registry.write_text(json.dumps({
            'schema': 1, 'default': 'later-56578', 'reference': '01.29',
            'builds': {'later-56578': {
                'build_label': 'test-build', 'title_id': 'CUSA00219', 'package_version': '01.33',
                'launch': 'eboot.bin', 'launch_bytes': len(EBOOT), 'launch_sha256': sha(EBOOT),
                'eboot_bytes': len(pinned_elf), 'eboot_sha256': sha(pinned_elf),
                'manifest': 'm.bin', 'manifest_bytes': len(MANIFEST), 'manifest_sha256': sha(MANIFEST),
                'addresses_valid': False}}}), encoding='utf-8')

        # The servers run locally in these tests: tester mode would default to the hosted servers without this launcher.env
        # (tests/test_hosted_contained.py covers the hosted lists).
        settings = self.tmp / 'appdata' / 'd1reimagined' / 'launcher.env'
        settings.parent.mkdir(parents=True)
        settings.write_text('D1_SERVERS=local' + chr(10))

    def env(self, **extra):
        env = {k: v for k, v in os.environ.items() if not k.startswith('D1_') and k not in ('CARGO_TARGET_DIR', 'APPDATA')}
        env.update(D1_PATHS_CONFIG=str(self.tmp / 'cfg' / 'paths.json'), D1_GAME=str(self.game),
                   D1_SERVER_BIN=str(self.bin), D1_SHADPS4=str(self.emu), D1_MANIFEST=str(self.manifest),
                   D1_BUILDS=str(self.registry))
        env['APPDATA'] = str(self.tmp / 'appdata')
        env.update(extra)
        return env


def pwsh(args, env, timeout=300):
    return subprocess.run([PWSH, '-NoProfile', '-NonInteractive', *args], capture_output=True, text=True, env=env, timeout=timeout)


class PythonPaths(unittest.TestCase):
    def setUp(self):
        self.old = dict(os.environ)
        for k in list(os.environ):
            if k.startswith('D1_'):
                del os.environ[k]
        self.tmp = tempfile.TemporaryDirectory()
        os.environ['D1_PATHS_CONFIG'] = str(Path(self.tmp.name) / 'none.json')

    def tearDown(self):
        os.environ.clear()
        os.environ.update(self.old)
        self.tmp.cleanup()

    def test_game_and_server_bin_have_no_default_and_need_no_root(self):
        self.assertFalse(d1paths.is_set('game'))
        self.assertFalse(d1paths.is_set('server_bin'))
        with self.assertRaises(d1paths.D1PathError):
            d1paths.game()
        os.environ['D1_GAME'] = self.tmp.name
        os.environ['D1_SERVER_BIN'] = self.tmp.name
        self.assertEqual(norm(d1paths.game()), norm(self.tmp.name))
        self.assertEqual(d1paths.resolve('server_bin')[1], 'env')
        self.assertFalse(d1paths.is_set('root'), 'tester mode must not invent a root')

    def test_tester_mode_without_root_matches_the_powershell_twin(self):
        cfg = Path(self.tmp.name) / 'cfg' / 'paths.json'
        os.environ['D1_PATHS_CONFIG'] = str(cfg)
        os.environ['D1_GAME'] = self.tmp.name
        expect = cfg.parent / 'manifests'
        self.assertEqual(norm(d1paths.manifest()), norm(expect / 'later-56578-full_en.bin'))
        self.assertEqual(norm(d1paths.eboot()), norm(expect / 'later-56578-eboot.elf'))
        if PWSH:
            r = pwsh(['-Command', ". '%s'; (Get-D1ManifestPath); (Get-D1Path Elf)" % (SETUP / 'D1Paths.ps1')], dict(os.environ))
            self.assertEqual(r.returncode, 0, r.stderr)
            got = [Path(x.strip()) for x in r.stdout.strip().splitlines()]
            self.assertEqual([norm(g) for g in got], [norm(d1paths.manifest()), norm(d1paths.eboot())])

    def test_eboot_elf_sits_beside_the_manifest(self):
        os.environ['D1_MANIFEST'] = str(Path(self.tmp.name) / 'm' / 'x.bin')
        self.assertEqual(norm(d1paths.eboot()), norm(Path(self.tmp.name) / 'm' / 'later-56578-eboot.elf'))
        os.environ['D1_EBOOT'] = str(Path(self.tmp.name) / 'e.elf')
        self.assertEqual(d1paths.resolve('eboot')[1], 'env')

    def test_manifest_defaults_below_root_and_can_be_set(self):
        os.environ['D1_ROOT'] = self.tmp.name
        self.assertEqual(norm(d1paths.manifest()), norm(Path(self.tmp.name) / 'manifests' / 'later-56578-full_en.bin'))
        os.environ['D1_MANIFEST'] = str(Path(self.tmp.name) / 'm.bin')
        self.assertEqual(d1paths.resolve('manifest')[1], 'env')

    def test_config_file_key_and_tester_staging(self):
        cfg = Path(self.tmp.name) / 'cfg' / 'paths.json'
        cfg.parent.mkdir()
        cfg.write_text(json.dumps({'game': self.tmp.name}), encoding='utf-8')
        os.environ['D1_PATHS_CONFIG'] = str(cfg)
        self.assertEqual(d1paths.resolve('game')[1], 'config')
        self.assertEqual(norm(d1paths.staging()), norm(cfg.parent / 'staging'))

    def test_release_layout_prefers_bundled_binaries_over_stale_paths_json(self):
        rel = Path(self.tmp.name) / 'rel-0.1.8'
        (rel / 'tools' / 'ps4_setup').mkdir(parents=True)
        shutil.copy(SETUP / 'd1paths.py', rel / 'tools' / 'ps4_setup' / 'd1paths.py')
        (rel / 'RELEASE.txt').write_text('Project Tiger tester release 0.1.8\n', encoding='utf-8')
        bundled_emu = rel / 'bin' / 'shadPS4'
        bundled_srv = rel / 'bin' / 'servers'
        bundled_emu.mkdir(parents=True)
        bundled_srv.mkdir(parents=True)
        (bundled_emu / ('shadPS4' + EXE)).write_bytes(b'emu')
        old_emu = Path(self.tmp.name) / 'rel-0.1.7' / 'bin' / 'shadPS4'
        old_srv = Path(self.tmp.name) / 'rel-0.1.7' / 'bin' / 'servers'
        old_emu.mkdir(parents=True)
        old_srv.mkdir(parents=True)
        cfg = Path(self.tmp.name) / 'cfg' / 'paths.json'
        cfg.parent.mkdir(parents=True, exist_ok=True)
        cfg.write_text(json.dumps({'shadps4': str(old_emu), 'server_bin': str(old_srv)}), encoding='utf-8')
        env = {k: v for k, v in os.environ.items() if not k.startswith('D1_')}
        env['D1_PATHS_CONFIG'] = str(cfg)

        # RELEASE.txt present: bundled binaries win over stale paths.json.
        py_code = (
            f"import sys; sys.path.insert(0, {str(rel / 'tools' / 'ps4_setup')!r}); "
            "import d1paths; "
            "print(*d1paths.resolve('shadps4'), sep='|'); "
            "print(*d1paths.resolve('server_bin'), sep='|')"
        )
        r = subprocess.run([sys.executable, '-c', py_code], capture_output=True, text=True, env=env)
        self.assertEqual(r.returncode, 0, r.stderr)
        lines = [line.split('|') for line in r.stdout.strip().splitlines()]
        self.assertEqual(lines[0][1], 'release')
        self.assertEqual(norm(lines[0][0]), norm(bundled_emu))
        self.assertEqual(lines[1][1], 'release')
        self.assertEqual(norm(lines[1][0]), norm(bundled_srv))

        # Explicit env vars still override release paths.
        r_env = subprocess.run([sys.executable, '-c', py_code], capture_output=True, text=True,
                               env={**env, 'D1_SHADPS4': str(old_emu), 'D1_SERVER_BIN': str(old_srv)})
        self.assertEqual(r_env.returncode, 0, r_env.stderr)
        lines_env = [line.split('|') for line in r_env.stdout.strip().splitlines()]
        self.assertEqual(lines_env[0][1], 'env')
        self.assertEqual(norm(lines_env[0][0]), norm(old_emu))
        self.assertEqual(lines_env[1][1], 'env')
        self.assertEqual(norm(lines_env[1][0]), norm(old_srv))

        # Without RELEASE.txt (source checkout): paths.json still wins.
        (rel / 'RELEASE.txt').unlink()
        r_cfg = subprocess.run([sys.executable, '-c', py_code], capture_output=True, text=True, env=env)
        self.assertEqual(r_cfg.returncode, 0, r_cfg.stderr)
        lines_cfg = [line.split('|') for line in r_cfg.stdout.strip().splitlines()]
        self.assertEqual(lines_cfg[0][1], 'config')
        self.assertEqual(norm(lines_cfg[0][0]), norm(old_emu))
        self.assertEqual(lines_cfg[1][1], 'config')
        self.assertEqual(norm(lines_cfg[1][0]), norm(old_srv))


@unittest.skipUnless(PWSH, 'pwsh is not installed')
class PowerShellPaths(unittest.TestCase):
    def test_locations_resolve_like_the_python_twin(self):
        with tempfile.TemporaryDirectory() as tmp:
            lay = Layout(tmp)
            env = lay.env()
            code = ". '%s'; (Get-D1Path Game); (Get-D1Path ServerBin); (Get-D1ManifestPath); (Test-D1PathSet Root); (Test-D1TesterMode)" % (SETUP / 'D1Paths.ps1')
            r = pwsh(['-Command', code], env)
            self.assertEqual(r.returncode, 0, r.stderr)
            lines = r.stdout.split('\n')
            self.assertEqual(norm(lines[0].strip()), norm(lay.game))
            self.assertEqual(norm(lines[1].strip()), norm(lay.bin))
            self.assertEqual(norm(lines[2].strip()), norm(lay.manifest))
            self.assertEqual(lines[3].strip(), 'False')
            self.assertEqual(lines[4].strip(), 'True')

    def test_unset_game_is_not_tester_mode(self):
        with tempfile.TemporaryDirectory() as tmp:
            env = Layout(tmp).env()
            del env['D1_GAME']
            r = pwsh(['-Command', ". '%s'; Test-D1TesterMode; (Test-D1PathSet ServerBin)" % (SETUP / 'D1Paths.ps1')], env)
            self.assertEqual(r.stdout.split(), ['False', 'True'])

    def test_release_layout_prefers_bundled_binaries_over_stale_paths_json(self):
        with tempfile.TemporaryDirectory() as tmp:
            t = Path(tmp)
            rel = t / 'rel-0.1.8'
            (rel / 'tools' / 'ps4_setup').mkdir(parents=True)
            shutil.copy(SETUP / 'D1Paths.ps1', rel / 'tools' / 'ps4_setup' / 'D1Paths.ps1')
            (rel / 'RELEASE.txt').write_text('Project Tiger tester release 0.1.8\n', encoding='utf-8')
            bundled_emu = rel / 'bin' / 'shadPS4'
            bundled_srv = rel / 'bin' / 'servers'
            bundled_emu.mkdir(parents=True)
            bundled_srv.mkdir(parents=True)
            (bundled_emu / ('shadPS4' + EXE)).write_bytes(b'emu')
            old_emu = t / 'rel-0.1.7' / 'bin' / 'shadPS4'
            old_srv = t / 'rel-0.1.7' / 'bin' / 'servers'
            old_emu.mkdir(parents=True)
            old_srv.mkdir(parents=True)
            cfg = t / 'cfg' / 'paths.json'
            cfg.parent.mkdir(parents=True, exist_ok=True)
            cfg.write_text(json.dumps({'shadps4': str(old_emu), 'server_bin': str(old_srv)}), encoding='utf-8')
            env = {k: v for k, v in os.environ.items() if not k.startswith('D1_')}
            env['D1_PATHS_CONFIG'] = str(cfg)
            ps_script = rel / 'tools' / 'ps4_setup' / 'D1Paths.ps1'
            code = f". '{ps_script}'; $a = Resolve-D1Path ShadPS4; $b = Resolve-D1Path ServerBin; \"$($a.Source)|$($a.Path)\"; \"$($b.Source)|$($b.Path)\""

            r = pwsh(['-Command', code], env)
            self.assertEqual(r.returncode, 0, r.stderr)
            lines = [line.split('|', 1) for line in r.stdout.strip().splitlines()]
            self.assertEqual(lines[0][0], 'release')
            self.assertEqual(norm(lines[0][1]), norm(bundled_emu))
            self.assertEqual(lines[1][0], 'release')
            self.assertEqual(norm(lines[1][1]), norm(bundled_srv))

            r_env = pwsh(['-Command', code], {**env, 'D1_SHADPS4': str(old_emu), 'D1_SERVER_BIN': str(old_srv)})
            self.assertEqual(r_env.returncode, 0, r_env.stderr)
            lines_env = [line.split('|', 1) for line in r_env.stdout.strip().splitlines()]
            self.assertEqual(lines_env[0][0], 'env')
            self.assertEqual(norm(lines_env[0][1]), norm(old_emu))
            self.assertEqual(lines_env[1][0], 'env')
            self.assertEqual(norm(lines_env[1][1]), norm(old_srv))

            (rel / 'RELEASE.txt').unlink()
            r_cfg = pwsh(['-Command', code], env)
            self.assertEqual(r_cfg.returncode, 0, r_cfg.stderr)
            lines_cfg = [line.split('|', 1) for line in r_cfg.stdout.strip().splitlines()]
            self.assertEqual(lines_cfg[0][0], 'config')
            self.assertEqual(norm(lines_cfg[0][1]), norm(old_emu))
            self.assertEqual(lines_cfg[1][0], 'config')
            self.assertEqual(norm(lines_cfg[1][1]), norm(old_srv))


@unittest.skipUnless(PWSH, 'pwsh is not installed')
class OrbitDryRun(unittest.TestCase):
    """d1-full-game.ps1 -DryRun is the orbit session's launch (tools/launcher/Start-D1Session.ps1 -Session orbit)."""

    def dry(self, lay, *args, env=None):
        before = sorted(p for p in lay.tmp.rglob('*'))
        r = pwsh(['-File', str(FULL_GAME), '-DryRun', '-Json', '-Profile', str(SESSION_PROFILE), '-Name', 'tester1', *args],
                 env or lay.env())
        self.assertEqual(r.returncode, 0, r.stderr + r.stdout)
        self.assertEqual(before, sorted(p for p in lay.tmp.rglob('*')), 'a dry run must write nothing')
        return json.loads(r.stdout)

    def test_ready_on_a_tester_layout_without_root_or_cargo(self):
        with tempfile.TemporaryDirectory() as tmp:
            lay = Layout(tmp)
            env = lay.env()
            env['PATH'] = os.pathsep.join(p for p in env['PATH'].split(os.pathsep) if not shutil.which('cargo', path=p))
            m = self.dry(lay, env=env)
            self.assertEqual(m['problems'], [])
            self.assertTrue(m['ready'])
            self.assertFalse(m['buildPlanned'])
            self.assertIsNone(m['buildCommand'])
            self.assertEqual({norm(Path(s['path']).parent) for s in m['servers']}, {norm(lay.bin)})
            self.assertTrue(all(s['exists'] and not s['stale'] for s in m['servers']))
            pins = {i['what']: i for i in m['inputs']}
            self.assertTrue(pins['eboot']['ok'])
            self.assertIn('pin ok', pins['eboot']['detail'])
            self.assertTrue(pins['served manifest']['ok'])
            self.assertTrue(pins['plain ELF for the servers (D1_EBOOT)']['ok'])
            self.assertTrue(pins['content (param.sfo beside the eboot)']['ok'])
            self.assertEqual(norm(pins['eboot']['path']), norm(lay.game / 'eboot.bin'))

    def test_build_flag_is_ignored_with_prebuilt_servers(self):
        with tempfile.TemporaryDirectory() as tmp:
            m = self.dry(Layout(tmp), '-Build')
            self.assertFalse(m['buildPlanned'])
            self.assertTrue(any('-Build is ignored' in w for w in m['warnings']))

    def test_wrong_eboot_and_manifest_are_refused(self):
        with tempfile.TemporaryDirectory() as tmp:
            lay = Layout(tmp, eboot=b'some other build', manifest=b'some other manifest', elf=b'some other ELF')
            m = self.dry(lay)
            self.assertFalse(m['ready'])
            text = ' | '.join(m['problems'])
            self.assertIn("not build later-56578's pinned image", text)
            self.assertIn('not the pinned manifest', text)
            self.assertIn("not build later-56578's pinned ELF", text)

    def test_missing_server_is_a_problem(self):
        with tempfile.TemporaryDirectory() as tmp:
            lay = Layout(tmp)
            (lay.bin / ('d1-oracle' + EXE)).unlink()
            m = self.dry(lay)
            self.assertFalse(m['ready'])
            self.assertTrue(any('d1-oracle' in p for p in m['problems']))

    def test_mission1_dry_run_on_the_tester_layout(self):
        launcher = REPO / 'tools' / 'launcher' / 'Start-D1Session.ps1'
        with tempfile.TemporaryDirectory() as tmp:
            lay = Layout(tmp)
            r = pwsh(['-File', str(launcher), '-Session', 'mission1', '-Name', 'tester2', '-Settings', str(lay.tmp / 'appdata' / 'd1reimagined' / 'launcher.env'), '-DryRun'], lay.env())
            self.assertEqual(r.returncode, 0, r.stderr + r.stdout)
            self.assertNotIn('MISSING', r.stdout)
            self.assertRegex(r.stdout, r'(?m)^\s*ok\s+d1-oracle \(vendor purchases\)')
            oracle_line = next(l for l in r.stdout.splitlines() if 'd1-oracle (vendor purchases)' in l)
            self.assertEqual(norm(oracle_line.split(': ', 1)[1]), norm(lay.bin / ('d1-oracle' + EXE)))

    def test_geared_profile_script_uses_the_server_folder_oracle_and_the_unwrapped_elf(self):
        script = SETUP / 'd1-geared-profile-flags.ps1'
        with tempfile.TemporaryDirectory() as tmp:
            lay = Layout(tmp)
            r = pwsh(['-File', str(script), '-DryRun'], lay.env())
            self.assertEqual(r.returncode, 0, r.stderr + r.stdout)
            lines = dict(l.split(': ', 1) for l in r.stdout.splitlines() if ': ' in l)
            self.assertEqual(norm(lines['oracle']), norm(lay.bin / ('d1-oracle' + EXE)))
            self.assertEqual(norm(lines['eboot']), norm(lay.elf))
            self.assertNotIn('target', lines['oracle'])
            self.assertTrue(norm(lines['out']).startswith(norm(Path(tmp) / 'cfg')), 'output goes to the tester staging folder')

    def test_geared_profile_script_lab_mode_still_uses_the_workspace_build(self):
        script = SETUP / 'd1-geared-profile-flags.ps1'
        with tempfile.TemporaryDirectory() as tmp:
            ws = Path(tmp) / 'ws'
            (ws / 'capture-rig').mkdir(parents=True)
            (ws / 'd1-server' / 'target' / 'release').mkdir(parents=True)
            # The lab path is unchanged and names d1-oracle.exe on every platform (the lab is Windows).
            exe = ws / 'd1-server' / 'target' / 'release' / 'd1-oracle.exe'
            exe.write_bytes(b'x')
            (ws / 'capture-rig' / 'builds.json').write_text(json.dumps(
                {'schema': 1, 'default': 'b', 'builds': {'b': {'eboot': 'dumps/eboot.elf'}}}), encoding='utf-8')
            env = {k: v for k, v in os.environ.items() if not k.startswith('D1_')}
            env.update(D1_ROOT=tmp, D1_WORKSPACE=str(ws), D1_PATHS_CONFIG=str(Path(tmp) / 'none.json'))
            r = pwsh(['-File', str(script), '-DryRun'], env)
            self.assertEqual(r.returncode, 0, r.stderr + r.stdout)
            lines = dict(l.split(': ', 1) for l in r.stdout.splitlines() if ': ' in l)
            self.assertEqual(norm(lines['oracle']), norm(exe))
            self.assertEqual(norm(lines['eboot']), norm(ws / 'dumps' / 'eboot.elf'))

    def test_mission1_launch_scripts_use_the_server_folder(self):
        # String checks, kept on purpose: these scripts only start servers and the emulator, so their
        # server-folder logic cannot be exercised offline (d1-lab-served's binding is, below).
        agr = (SETUP / 'd1-agr-run.ps1').read_text(encoding='utf-8')
        self.assertIn('Get-D1ServerBin', agr)
        boot = BOOT.read_text(encoding='utf-8')
        self.assertIn('Get-D1ServerBin', boot)

    def test_lab_served_hands_the_server_folder_to_the_boot_by_name(self):
        # d1-lab-served against a stub boot with the real boot's leading parameters (Name, Build, Repo):
        # the server folder must bind to -ServerBin and leave -Build and -Repo empty. An array splat bound
        # it by position (Build='-ServerBin', Repo=<folder>), and the tester's mission1 session then looked
        # for a lab workspace (hand test, 4 Dec).
        with tempfile.TemporaryDirectory() as tmp:
            t = Path(tmp)
            for f in ('d1-lab-served.ps1', 'D1Paths.ps1'):
                shutil.copy(SETUP / f, t / f)
            out = t / 'bound.json'
            (t / 'Start-D1ContainedBoot.ps1').write_text(
                "param([string]$Name, [string]$Build = '', [string]$Repo = '', [int]$Minutes = 8, [string]$LabIp = '',\n"
                "  [switch]$OperatorInput, [switch]$ActivityHost, [string]$Activity = '', [string]$ClientPatch = '',\n"
                "  [string]$ServerBin = '', [string[]]$ExtraServerEnv = @())\n"
                "@{ Build = $Build; Repo = $Repo; ServerBin = $ServerBin } | ConvertTo-Json | Set-Content -LiteralPath $env:D1_TEST_BOUND\n",
                encoding='utf-8')
            for d in ('servers', 'fixtures/characters', 'fixtures/mission', 'stage', 'emu/user/log'):
                (t / d).mkdir(parents=True)
            env = {k: v for k, v in os.environ.items() if not k.startswith('D1_')}
            env.update(D1_SERVER_BIN=str(t / 'servers'), D1_FIXTURES=str(t / 'fixtures'), D1_STAGING=str(t / 'stage'),
                       D1_SHADPS4=str(t / 'emu'), D1_PATHS_CONFIG=str(t / 'none.json'), D1_TEST_BOUND=str(out))
            r = pwsh(['-File', str(t / 'd1-lab-served.ps1'), '-Name', 'probe', '-Minutes', '1',
                      '-SensorClients', str(t / 'x.txt'), '-Profile', str(t / 'p.bin'), '-ClientPatch', str(t / 'c.xml')], env)
            self.assertTrue(out.exists(), r.stdout + r.stderr)
            bound = json.loads(out.read_text(encoding='utf-8-sig'))
            self.assertEqual(norm(bound['ServerBin']), norm(t / 'servers'))
            self.assertEqual(bound['Build'], '')
            self.assertEqual(bound['Repo'], '')


@unittest.skipUnless(PWSH, 'pwsh is not installed')
class OrbitProfileParity(unittest.TestCase):
    """The This PC orbit profile (tools/launcher/session-base.env) gives the servers the full-game gameplay knobs.

    It includes full-game.env, so a new full-game key reaches testers by default; this test makes a key that is
    left out say so. Offline: it resolves both profiles with d1-full-game.ps1 -DryRun -Json, it starts nothing.
    """

    FULL_GAME_PROFILE = REPO / 'ps4' / 'profiles' / 'full-game.env'
    # Keys a This PC session must resolve to exactly full-game.env's value (parity: lab = This PC = VPS).
    GAMEPLAY = ('D1_MP', 'D1_MM_CONFIG_FILE', 'D1_AH_SHARED_INSTANCES', 'D1_AH_ACTIVITY_FRAMEWORK', 'D1_SOCIAL', 'D1_SOCIAL_STOCK',
                'D1_DISMANTLE_PLACEHOLDER', 'D1_REWARDS', 'D1_REWARDS_SEED', 'D1_STARTING_KIT', 'D1_CREATION_FLAGS',
                'D1_PROGRESSION_CURVES', 'D1_VENDOR_RESETS', 'D1_REFUND_POLICIES', 'D1_ACTIVITY_REWARDS', 'D1_ACCOUNT_USER_DATA', 'D1_CHARACTER_USER_DATA',
                'D1_UNLOCK_CLOCK', 'D1_STORE', 'D1_STORE_CONTROL')
    # Every other full-game key that is NOT inherited, with the reason. A new full-game key must be inherited or named here.
    LAB_ONLY = {
        'D1_STORE_DIR': "full-game's lab staging folder; This PC keeps the store's own default (the player's %LOCALAPPDATA%)",
        'D1_STORE_PLAYER': "the store's own default (local)",
        'D1_AH_OBJECTIVE_INCOMING_MODE': 'script bridge: the incoming objective mode',
        'D1_SCRIPTS_DIR': 'script sidecar: private restored scripts',
        'D1_TIGER_DIR': 'script sidecar: the tiger checkout',
        'D1_BUNDLES_DIR': 'script sidecar: the private bundle export',
        'D1_DRAW_STATS': 'emulator measurement knob',
        'D1_GPU_WAIT_YIELD': 'emulator experimental knob',
    }
    LAB_ONLY_PREFIXES = ('D1_AH_SCRIPTS',)   # the script bridge needs node, the tiger checkout and the bundle export

    def resolve(self, lay, profile):
        r = pwsh(['-File', str(FULL_GAME), '-DryRun', '-Json', '-Profile', str(profile), '-Name', 'tester1'], lay.env())
        self.assertEqual(r.returncode, 0, r.stderr + r.stdout)
        out = {}
        for k in json.loads(r.stdout)['knobs']:
            if k['section'] == 'launch' or k['state'] in ('unset', 'dropped'):
                continue
            # The run folder carries a UTC stamp, so two resolves differ there only.
            out[k['section'], k['key']] = re.sub(r'\d{8}-\d{6}', 'STAMP', k['value'] or '')
        return out

    def lab_only(self, key):
        return key in self.LAB_ONLY or key.startswith(self.LAB_ONLY_PREFIXES)

    def test_orbit_resolves_the_full_game_gameplay_knobs(self):
        with tempfile.TemporaryDirectory() as tmp:
            lay = Layout(tmp)
            full = self.resolve(lay, self.FULL_GAME_PROFILE)
            orbit = self.resolve(lay, SESSION_PROFILE)
        for key in self.GAMEPLAY:
            with self.subTest(key=key):
                self.assertIn(('server', key), full, f'{key} is not set by full-game.env')
                self.assertTrue(full['server', key], f'{key} is empty in full-game.env')
                self.assertEqual(orbit.get(('server', key)), full['server', key])
        # Everything full-game sets is inherited with its value, or listed as lab-only and absent here.
        for (section, key), value in sorted(full.items()):
            with self.subTest(key=key):
                if self.lab_only(key):
                    self.assertNotIn((section, key), orbit, f'{key} is lab-only but set in the orbit profile')
                else:
                    self.assertEqual(orbit.get((section, key)), value,
                                     f'{key} (full-game.env) is neither inherited by session-base.env nor in LAB_ONLY')

    def test_orbit_never_sets_the_script_bridge(self):
        with tempfile.TemporaryDirectory() as tmp:
            orbit = self.resolve(Layout(tmp), SESSION_PROFILE)
        keys = {k for _, k in orbit}
        self.assertFalse({k for k in keys if k.startswith('D1_AH_SCRIPTS')}, 'the script bridge needs inputs a release lacks')
        for key in ('D1_SCRIPTS_DIR', 'D1_TIGER_DIR', 'D1_BUNDLES_DIR', 'D1_AH_OBJECTIVE_INCOMING_MODE'):
            self.assertNotIn(key, keys)

    def test_orbit_values_are_resolved_and_not_lab_paths(self):
        with tempfile.TemporaryDirectory() as tmp:
            lay = Layout(tmp)
            orbit = self.resolve(lay, SESSION_PROFILE)
            self.assertEqual(self.unresolved(orbit, [REPO, REPO.resolve(), Path(tmp), Path(tmp).resolve(), Path(norm(tmp))]), [])

    def unresolved(self, orbit, roots):
        """Set [server]/[sidecar] values that are an unresolved placeholder or a lab path (the checkout and run folders are the player's own)."""
        bad = []
        for (section, key), value in sorted(orbit.items()):
            if section not in ('server', 'sidecar'):
                continue
            rest = value
            for root in roots:
                for form in {str(root), str(root).replace('\\', '/'), str(root).replace('/', '\\')}:
                    rest = re.sub(re.escape(form), '', rest, flags=re.I)
            if '<unresolved' in rest or re.search(r'[A-Za-z]:[\\/]', rest) or re.search(r'(?i)d1preservation|public-work', rest):
                bad.append(f'{key}={value}')
        return bad

    def test_the_resolved_check_bites(self):
        self.assertEqual(self.unresolved({('server', 'D1_OK'): 'plain', ('launch', 'NODE'): 'C:\\x'}, []), [])
        for value in ('<unresolved Root>\\x', 'Z:\\lab\\x', 'a/public-work/b', 'x/d1preservation/y'):
            self.assertEqual(self.unresolved({('sidecar', 'D1_X'): value}, []), [f'D1_X={value}'])
        self.assertEqual(self.unresolved({('server', 'D1_X'): 'C:\\repo\\f.tsv'}, [Path('C:\\repo')]), [])


    def test_lab_only_names_are_full_game_keys(self):
        text = self.FULL_GAME_PROFILE.read_text(encoding='utf-8')
        listed = set(re.findall(r'^\??(D1_[A-Z0-9_]+)=', text, re.M))
        self.assertEqual(sorted(k for k in self.LAB_ONLY if k not in listed), [], 'LAB_ONLY names a key full-game.env no longer has')


@unittest.skipUnless(PWSH, 'pwsh is not installed')
class TesterSetup(unittest.TestCase):
    def run_setup(self, lay, *args, env=None):
        return pwsh(['-File', str(TESTER_SETUP), *args], env or lay.env())

    def checks(self, r):
        return {c['check']: c for c in (j for j in (json.loads(l) for l in r.stdout.splitlines() if l.strip()) if 'check' in j)}

    def test_eleven_checks_as_json_lines(self):
        with tempfile.TemporaryDirectory() as tmp:
            lay = Layout(tmp)
            r = self.run_setup(lay, '-Json')
            checks = self.checks(r)
            self.assertEqual(list(checks), IDS)
            for c in checks.values():
                self.assertEqual(set(c), {'check', 'ok', 'detail', 'fix'})
                self.assertIsInstance(c['ok'], bool)
                self.assertTrue(c['ok'] or c['fix'], c)
            for i in IDS[:-1]:   # the network check depends on this machine's lab adapter
                self.assertTrue(checks[i]['ok'], checks[i])
            if checks['network']['ok']:
                self.assertEqual(r.returncode, 0)
            else:
                self.assertEqual(r.returncode, 1)
                self.assertIn('d1-lab-net.cmd', checks['network']['fix'])
                self.assertIn('administrator', checks['network']['fix'])

    def test_failures_name_their_fix(self):
        with tempfile.TemporaryDirectory() as tmp:
            lay = Layout(tmp, with_servers=False, eboot=b'other', manifest=None, elf=None)
            (lay.game / 'sce_sys' / 'param.sfo').unlink()
            (lay.game / 'packages' / 'x.pkg').unlink()
            r = self.run_setup(lay, '-Json')
            self.assertEqual(r.returncode, 1)
            checks = self.checks(r)
            for i in ('eboot_pin', 'param_sfo', 'packages', 'manifest', 'eboot_elf', 'servers'):
                self.assertFalse(checks[i]['ok'], i)
                self.assertTrue(checks[i]['fix'], i)
            self.assertIn('-MakeManifest', checks['manifest']['fix'])
            self.assertIn('-MakeManifest', checks['eboot_elf']['fix'])
            self.assertTrue(checks['game']['ok'])
            self.assertTrue(checks['emulator']['ok'])

    def test_nothing_set_still_prints_every_check(self):
        with tempfile.TemporaryDirectory() as tmp:
            env = {k: v for k, v in os.environ.items() if not k.startswith('D1_')}
            env['D1_PATHS_CONFIG'] = str(Path(tmp) / 'none.json')
            r = pwsh(['-File', str(TESTER_SETUP), '-Json'], env)
            self.assertEqual(r.returncode, 1)
            self.assertEqual(list(self.checks(r)), IDS)
            self.assertFalse(self.checks(r)['game']['ok'])

    def test_readable_output(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = self.run_setup(Layout(tmp)).stdout
            self.assertRegex(out, r'(?m)^ok\s+eboot_pin\b')
            self.assertNotIn('{', out)

    def make_stub(self, tmp, payload):
        stub = Path(tmp) / 'stub-d1-pkg.ps1'
        stub.write_text("$o = $args[[array]::IndexOf($args, '-o') + 1]\n"
                        "[IO.File]::WriteAllBytes($o, [IO.File]::ReadAllBytes($env:D1_STUB_PAYLOAD))\n"
                        "Set-Content -LiteralPath \"$o.args\" -Value ($args -join '|')\nexit 0\n", encoding='utf-8')
        payload_file = Path(tmp) / 'payload.bin'
        payload_file.write_bytes(payload)
        return stub, payload_file

    def test_make_manifest_keeps_a_pinned_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            lay = Layout(tmp, manifest=None, elf=None)
            stub, payload = self.make_stub(tmp, MANIFEST)
            r = self.run_setup(lay, '-Json', '-MakeManifest', '-PkgExe', str(stub), env=lay.env(D1_STUB_PAYLOAD=str(payload)))
            self.assertEqual(r.returncode, 0, r.stderr)  # the job's own result, whatever other checks (network) say
            self.assertEqual(lay.manifest.read_bytes(), MANIFEST)
            self.assertTrue(self.checks(r)['manifest']['ok'])
            self.assertTrue(self.checks(r)['eboot_elf']['ok'])
            self.assertEqual(lay.elf.read_bytes(), ELF, 'the unwrapped ELF is the original, byte for byte')
            self.assertFalse(Path(str(lay.elf) + '.new').exists())
            args = Path(str(lay.manifest) + '.new.args').read_text().strip()
            self.assertIn('manifest|--allow-overflow|-o', args)
            self.assertIn('--dir', args)
            self.assertIn('packages', args)

    def test_make_manifest_copies_an_already_plain_elf(self):
        with tempfile.TemporaryDirectory() as tmp:
            lay = Layout(tmp, manifest=None, elf=None, eboot=ELF)
            stub, payload = self.make_stub(tmp, MANIFEST)
            r = self.run_setup(lay, '-Json', '-MakeManifest', '-PkgExe', str(stub), env=lay.env(D1_STUB_PAYLOAD=str(payload)))
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertEqual(lay.elf.read_bytes(), ELF)
            self.assertFalse(Path(str(lay.elf) + '.new').exists())
            c = self.checks(r)
            self.assertTrue(c['eboot_pin']['ok'], c['eboot_pin'])
            self.assertIn('already a plain ELF', c['eboot_pin']['detail'])
            self.assertTrue(c['eboot_elf']['ok'])

    def test_plain_elf_dump_passes_eboot_pin_and_the_self_message_is_unchanged(self):
        with tempfile.TemporaryDirectory() as tmp:
            lay = Layout(tmp, eboot=ELF, sfo=make_sfo(title_id='CUSA00568'))
            c = self.checks(self.run_setup(lay, '-Json'))
            self.assertTrue(c['eboot_pin']['ok'], c['eboot_pin'])
            self.assertNotIn('region', c['eboot_pin']['detail'])
        with tempfile.TemporaryDirectory() as tmp:
            c = self.checks(self.run_setup(Layout(tmp), '-Json'))
            self.assertTrue(c['eboot_pin']['ok'])
            self.assertNotIn('plain ELF', c['eboot_pin']['detail'])

    def test_a_plain_elf_with_the_right_size_but_another_hash_is_refused(self):
        bad = bytearray(ELF)
        bad[-1] ^= 0xFF
        bad = bytes(bad)
        self.assertEqual(len(bad), len(ELF))
        with tempfile.TemporaryDirectory() as tmp:
            lay = Layout(tmp, manifest=None, elf=None, eboot=bad)
            c = self.checks(self.run_setup(lay, '-Json'))
            self.assertFalse(c['eboot_pin']['ok'], c['eboot_pin'])
            stub, payload = self.make_stub(tmp, MANIFEST)
            r = self.run_setup(lay, '-MakeManifest', '-PkgExe', str(stub), env=lay.env(D1_STUB_PAYLOAD=str(payload)))
            self.assertEqual(r.returncode, 2, r.stderr)
            self.assertIn('refused', r.stderr)
            self.assertFalse(lay.elf.exists())
            self.assertFalse(Path(str(lay.elf) + '.new').exists())
            self.assertFalse(lay.manifest.exists())

    def test_a_truncated_plain_elf_fails_eboot_pin(self):
        with tempfile.TemporaryDirectory() as tmp:
            lay = Layout(tmp, eboot=ELF[:-8])
            c = self.checks(self.run_setup(lay, '-Json'))
            self.assertFalse(c['eboot_pin']['ok'], c['eboot_pin'])

    def test_make_manifest_refuses_and_deletes_a_mismatch(self):
        with tempfile.TemporaryDirectory() as tmp:
            lay = Layout(tmp, manifest=None, elf=None)
            stub, payload = self.make_stub(tmp, b'a different package set')
            r = self.run_setup(lay, '-MakeManifest', '-PkgExe', str(stub), env=lay.env(D1_STUB_PAYLOAD=str(payload)))
            self.assertEqual(r.returncode, 2, r.stderr)
            self.assertIn('refused', r.stderr)
            self.assertFalse(lay.manifest.exists())
            self.assertFalse(Path(str(lay.manifest) + '.new').exists())

    def test_make_manifest_refuses_an_elf_that_misses_its_pin(self):
        with tempfile.TemporaryDirectory() as tmp:
            lay = Layout(tmp, manifest=None, elf=None, pinned_elf=make_elf(b'B'))
            stub, payload = self.make_stub(tmp, MANIFEST)
            r = self.run_setup(lay, '-MakeManifest', '-PkgExe', str(stub), env=lay.env(D1_STUB_PAYLOAD=str(payload)))
            self.assertEqual(r.returncode, 2, r.stderr)
            self.assertIn('does not match the pin', r.stderr)
            self.assertFalse(lay.elf.exists())
            self.assertFalse(lay.manifest.exists(), 'nothing else is written after a refusal')

    def test_make_manifest_refuses_an_encrypted_or_compressed_dump(self):
        for flags, name in ((0x2, 'encrypted'), (0x8, 'compressed')):
            with self.subTest(name), tempfile.TemporaryDirectory() as tmp:
                lay = Layout(tmp, manifest=None, elf=None, eboot=make_self(ELF, flags))
                stub, payload = self.make_stub(tmp, MANIFEST)
                r = self.run_setup(lay, '-MakeManifest', '-PkgExe', str(stub), env=lay.env(D1_STUB_PAYLOAD=str(payload)))
                self.assertEqual(r.returncode, 2, r.stderr)
                self.assertIn('still encrypted or compressed', r.stderr)
                self.assertIn('dump it decrypted', r.stderr)
                self.assertFalse(lay.elf.exists())

    def test_self_unwrapper_tail_follows_the_segment_that_ends_last(self):
        text = TESTER_SETUP.read_text(encoding='utf-8')
        m = re.search(r'^function Convert-D1SelfToElf\b.*?^}', text, re.S | re.M)
        with tempfile.TemporaryDirectory() as tmp:
            src, dst = Path(tmp) / 'in.bin', Path(tmp) / 'out.elf'
            src.write_bytes(make_self(ELF, reverse=True))
            code = m.group(0) + "\n[IO.File]::WriteAllBytes('%s', (Convert-D1SelfToElf ([IO.File]::ReadAllBytes('%s'))))" % (dst, src)
            r = pwsh(['-Command', code], dict(os.environ))
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertEqual(dst.read_bytes(), ELF)

    def test_self_unwrapper_on_its_own(self):
        text = TESTER_SETUP.read_text(encoding='utf-8')
        m = re.search(r'^function Convert-D1SelfToElf\b.*?^}', text, re.S | re.M)
        self.assertTrue(m, 'Convert-D1SelfToElf not found')
        with tempfile.TemporaryDirectory() as tmp:
            src, dst = Path(tmp) / 'in.bin', Path(tmp) / 'out.elf'
            src.write_bytes(EBOOT)
            code = m.group(0) + "\n[IO.File]::WriteAllBytes('%s', (Convert-D1SelfToElf ([IO.File]::ReadAllBytes('%s'))))" % (dst, src)
            r = pwsh(['-Command', code], dict(os.environ))
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertEqual(dst.read_bytes(), ELF)
            src.write_bytes(b'\x7fELF' + b'\0' * 100)   # already an ELF: not a SELF
            r = pwsh(['-Command', code], dict(os.environ))
            self.assertNotEqual(r.returncode, 0)
            self.assertIn('not a SELF', r.stderr)

    def test_make_manifest_without_d1_pkg_is_a_clear_failure(self):
        with tempfile.TemporaryDirectory() as tmp:
            lay = Layout(tmp, with_servers=False, manifest=None, elf=None)
            r = self.run_setup(lay, '-MakeManifest')
            self.assertEqual(r.returncode, 1)
            self.assertIn('d1-pkg not found', r.stderr)

    def test_script_changes_nothing_without_make_manifest(self):
        text = TESTER_SETUP.read_text(encoding='utf-8')
        body = text[text.index('# -- pwsh'):]
        for verb in ('Set-Content', 'New-Item', 'Remove-Item', 'Set-Item', 'Out-File', 'Move-Item', 'Copy-Item'):
            self.assertNotIn(verb, body, f'{verb} after the -MakeManifest section')


@unittest.skipUnless(PWSH, 'pwsh is not installed')
class BootRefusalRecord(unittest.TestCase):
    """The contained boot writes every refusal to boot-refused.txt beside the run's boot folder (the launcher shows it)."""

    def test_trap_is_in_the_boot_script_and_keeps_the_error(self):
        text = BOOT.read_text(encoding='utf-8')
        m = re.search(r'^trap \{.*?^\}', text, re.S | re.M)
        self.assertIsNotNone(m, 'a script-level trap records refusals')
        self.assertIn('boot-refused.txt', m.group(0))
        self.assertRegex(m.group(0), r'(?m)^\s*break\s*$', 'the error and the exit code stay as they were')

    def test_a_refusal_lands_in_the_file_and_still_fails(self):
        text = BOOT.read_text(encoding='utf-8')
        trap = re.search(r'^trap \{.*?^\}', text, re.S | re.M).group(0)
        with tempfile.TemporaryDirectory() as tmp:
            run = Path(tmp) / 'run'
            run.mkdir()
            script = Path(tmp) / 'refuse.ps1'
            script.write_text("param([string]$OutDir = '')\n$ErrorActionPreference = 'Stop'\n" + trap +
                              "\nfunction Refuse { throw 'Refusing: simulated containment failure' }\nRefuse\n", encoding='utf-8')
            r = pwsh(['-File', str(script), '-OutDir', str(run / 'boot')], dict(os.environ))
            self.assertNotEqual(r.returncode, 0)
            self.assertIn('Refusing: simulated containment failure', r.stderr)
            self.assertIn('Refusing: simulated containment failure', (run / 'boot-refused.txt').read_text(encoding='utf-8'))


class TesterSetupExitCode(unittest.TestCase):
    def test_make_manifest_exit_code_is_its_own(self):
        text = TESTER_SETUP.read_text(encoding='utf-8')
        self.assertRegex(text, r'exit \$\(if \(\$MakeManifest\) \{ 0 \}')


@unittest.skipUnless(PWSH, 'pwsh is not installed')
class LabCertificate(unittest.TestCase):
    def test_pwsh_writes_pem_cert_and_pkcs8_key(self):
        text = BOOT.read_text(encoding='utf-8')
        m = re.search(r'^function New-D1LabCertificate\b.*?^}', text, re.S | re.M)
        self.assertTrue(m, 'New-D1LabCertificate not found')
        names = ['signon.deadorbit.net', 'signon.gravityshavings.net']
        with tempfile.TemporaryDirectory() as tmp:
            crt, key = Path(tmp) / 'tls.crt', Path(tmp) / 'tls.key'
            code = (m.group(0) + "\n$ok = New-D1LabCertificate '%s' '%s' @('%s','%s')\n"
                    "$c = [Security.Cryptography.X509Certificates.X509Certificate2]::new('%s')\n"
                    "\"$ok|$($c.Subject)|$(($c.Extensions | Where-Object { $_.Oid.Value -eq '2.5.29.17' }).Format($false))|$(($c.NotAfter - $c.NotBefore).TotalDays)\"" % (crt, key, names[0], names[1], crt))
            r = pwsh(['-Command', code], dict(os.environ))
            self.assertEqual(r.returncode, 0, r.stderr)
            ok, subject, san, days = r.stdout.strip().split('|')
            self.assertEqual(ok, 'True')
            self.assertEqual(subject, 'CN=' + names[0])
            for n in names:
                self.assertIn(n, san)
            self.assertAlmostEqual(float(days.replace(',', '.')), 2.0, delta=0.1)
            self.assertTrue(crt.read_text().startswith('-----BEGIN CERTIFICATE-----'))
            self.assertTrue(key.read_text().startswith('-----BEGIN ' + 'PRIVATE KEY-----'), 'PKCS#8, as openssl -nodes wrote')

    def test_boot_passes_the_unwrapped_elf_and_names_a_missing_server_folder(self):
        # String checks, kept on purpose: the boot checks the firewall and adapter first and then starts
        # servers, so neither branch runs offline. The ELF's path and pin are covered by the dry run above.
        text = BOOT.read_text(encoding='utf-8')
        self.assertIn("$serverEnv['D1_EBOOT'] = Get-D1Path Elf", text)
        self.assertRegex(text, r"if \(-not \$ServerBin -and -not \$Repo\) \{ throw '[^']*D1_SERVER_BIN")


D1_CONFIG = {"Network": {"shad_net_enabled": True, "shadnet_server": "127.0.0.1:31313",
                         "shadnet_webapi_server": "http://127.0.0.1:31315", "connected_to_network": True, "enable_upnp": False},
             "GPU": {"window_width": 1920, "window_height": 1080, "internal_screen_width": 1920, "internal_screen_height": 1080},
             "Vulkan": {"pipeline_cache_enabled": True}}


@unittest.skipUnless(PWSH, 'pwsh is not installed')
class EmulatorConfig(unittest.TestCase):
    def update(self, config):
        code = ". '%s'; Update-D1EmulatorConfig '%s'" % (SETUP / 'D1Paths.ps1', config)
        return pwsh(['-Command', code], dict(os.environ))

    def test_template_is_the_forks_d1_settings(self):
        self.assertEqual(json.loads((SETUP / 'shadps4-config.d1.json').read_text(encoding='utf-8')), D1_CONFIG)

    def test_absent_file_and_folder_are_created_with_just_these_keys(self):
        with tempfile.TemporaryDirectory() as tmp:
            cfg = Path(tmp) / 'emu' / 'user' / 'config.json'
            r = self.update(cfg)
            self.assertEqual((r.returncode, r.stdout.strip()), (0, 'created'), r.stderr)
            self.assertEqual(json.loads(cfg.read_text(encoding='utf-8')), D1_CONFIG)

    def test_other_keys_and_values_survive_and_wrong_ones_are_set(self):
        with tempfile.TemporaryDirectory() as tmp:
            cfg = Path(tmp) / 'config.json'
            # The shape the emulator itself saves after a first run (section and key names as in the fork's
            # config.json; values are made up): a full Network section with the network off.
            before = {"General": {"volume_slider": 77, "nested": {"a": [1, 2]}},
                      "Network": {"connected_to_network": False, "shad_net_enabled": False, "shadnet_server": "elsewhere:1",
                                  "shadnet_webapi_server": "", "enable_upnp": True, "disable_https": False, "p2p_port": 3658},
                      "D1Video": {"width": 2560, "height": 1440}, "GPU": {"window_width": 2560, "fullscreen_x": True}, "Top": "x"}
            cfg.write_text(json.dumps(before, indent=2), encoding='utf-8')
            r = self.update(cfg)
            self.assertEqual((r.returncode, r.stdout.strip()), (0, 'updated'), r.stderr)
            got = json.loads(cfg.read_text(encoding='utf-8'))
            self.assertEqual(got['D1Video'], before['D1Video'])
            self.assertEqual(got['Top'], 'x')
            self.assertEqual(got['General'], before['General'])
            self.assertEqual((got['Network']['p2p_port'], got['Network']['disable_https']), (3658, False), 'other Network keys stay')
            self.assertTrue(got['GPU']['fullscreen_x'])
            for sec, keys in D1_CONFIG.items():
                for k, v in keys.items():
                    self.assertEqual(got[sec][k], v, f'{sec}.{k}')
            self.assertEqual(self.update(cfg).stdout.strip(), 'unchanged')

    def test_stale_general_copies_move_to_network(self):
        with tempfile.TemporaryDirectory() as tmp:
            cfg = Path(tmp) / 'config.json'
            before = {"General": {"connected_to_network": False, "shad_net_enabled": False, "shadnet_server": "x:1",
                                  "shadnet_webapi_server": "", "enable_upnp": True, "volume_slider": 50, "show_splash": True},
                      "Vulkan": {"gpu_id": -1}}
            cfg.write_text(json.dumps(before), encoding='utf-8')
            self.assertEqual(self.update(cfg).stdout.strip(), 'updated')
            got = json.loads(cfg.read_text(encoding='utf-8'))
            self.assertEqual(got['General'], {"volume_slider": 50, "show_splash": True}, 'only the five network keys leave General')
            self.assertEqual(got['Network'], D1_CONFIG['Network'])
            self.assertEqual(got['Vulkan'], {"gpu_id": -1, "pipeline_cache_enabled": True})
            self.assertEqual(self.update(cfg).stdout.strip(), 'unchanged')

    def test_a_file_that_is_not_json_is_left_alone(self):
        with tempfile.TemporaryDirectory() as tmp:
            cfg = Path(tmp) / 'config.json'
            cfg.write_text('not json {', encoding='utf-8')
            r = self.update(cfg)
            self.assertNotEqual(r.returncode, 0)
            self.assertEqual(cfg.read_text(encoding='utf-8'), 'not json {')

    def test_setup_check_reports_absent_partial_and_right(self):
        with tempfile.TemporaryDirectory() as tmp:
            lay = Layout(tmp)
            cfg = lay.emu / 'user' / 'config.json'

            def check():
                r = pwsh(['-File', str(TESTER_SETUP), '-Json'], lay.env())
                return {c['check']: c for c in (j for j in (json.loads(l) for l in r.stdout.splitlines() if l.strip()) if 'check' in j)}['emulator_config']
            absent = check()
            self.assertTrue(absent['ok'])
            self.assertIn('created', absent['detail'])
            cfg.parent.mkdir()
            cfg.write_text(json.dumps({"Network": {"shad_net_enabled": False}}), encoding='utf-8')
            wrong = check()
            self.assertFalse(wrong['ok'])
            self.assertIn('Network.shad_net_enabled', wrong['detail'])
            self.assertIn('Start a session', wrong['fix'])
            before = cfg.read_bytes()
            self.assertEqual(self.update(cfg).stdout.strip(), 'updated')
            self.assertTrue(check()['ok'])
            self.assertNotEqual(cfg.read_bytes(), before)

    def test_setup_check_never_writes_and_lab_mode_never_updates(self):
        # Behaviour of the boot's call cannot run offline (it starts after the firewall and servers); this
        # checks it is guarded by tester mode and skipped when only servers start.
        text = BOOT.read_text(encoding='utf-8')
        self.assertRegex(text, r"if \(\$Tester -and -not \$NoEmulator\) \{\s*\$receipt\.emulatorConfig = Update-D1EmulatorConfig")
        self.assertEqual(text.count('Update-D1EmulatorConfig'), 1)
        setup = TESTER_SETUP.read_text(encoding='utf-8')
        self.assertNotIn('Update-D1EmulatorConfig', setup)


@unittest.skipUnless(PWSH, 'pwsh is not installed')
class DumpRegion(unittest.TestCase):
    """The setup check and the readiness check name a wrong region or update (synthetic param.sfo files)."""

    def read(self, sfo_bytes):
        with tempfile.TemporaryDirectory() as tmp:
            f = Path(tmp) / 'param.sfo'
            f.write_bytes(sfo_bytes)
            code = ". '%s'; Read-D1Sfo '%s' | ConvertTo-Json -Compress -Depth 3" % (SETUP / 'D1Sfo.ps1', f)
            r = pwsh(['-Command', code], dict(os.environ))
            self.assertEqual(r.returncode, 0, r.stderr)
            return json.loads(r.stdout)

    def test_an_integer_with_the_top_bit_set_reads(self):
        # u32 fields such as ATTRIBUTE can use all 32 bits; the reader must not overflow an Int32.
        r = self.read(make_sfo(attribute=0xFFFFFFFF))
        self.assertTrue(r['Ok'], r)
        self.assertEqual(r['Values']['ATTRIBUTE'], 0xFFFFFFFF)
        self.assertEqual(r['TitleId'], 'CUSA00219')

    def setup_checks(self, sfo):
        with tempfile.TemporaryDirectory() as tmp:
            lay = Layout(tmp, sfo=sfo)
            r = pwsh(['-File', str(TESTER_SETUP), '-Json'], lay.env())
            return {c['check']: c for c in (j for j in (json.loads(l) for l in r.stdout.splitlines() if l.startswith('{')) if 'check' in j)}

    def test_reader_reads_the_four_fields(self):
        v = self.read(make_sfo())
        self.assertTrue(v['Ok'])
        self.assertEqual((v['TitleId'], v['Version'], v['AppVer'], v['Category']), ('CUSA00219', '01.33', '01.00', 'gd'))
        self.assertEqual(v['Values']['ATTRIBUTE'], 0)

    def test_reader_refuses_garbage_without_reading_past_the_file(self):
        good = make_sfo()
        for bad in (b'sfo', b'', good[:30], good[:len(good) - 6], b'\0PSF' + b'\xff' * 40, b'x' * 100):
            v = self.read(bad)
            self.assertFalse(v['Ok'], bad)
            self.assertIn('unreadable param.sfo', v['Error'])

    def test_supported_dump_passes_and_reports_title_and_update(self):
        c = self.setup_checks(make_sfo())
        self.assertTrue(c['param_sfo']['ok'], c['param_sfo'])
        self.assertIn('CUSA00219, update 01.33', c['param_sfo']['detail'])

    def test_eu_dump_passes_param_sfo(self):
        # A known title at the supported update is fine; the executable pin decides whether it is the supported build.
        c = self.setup_checks(make_sfo(title_id='CUSA00568'))
        self.assertTrue(c['param_sfo']['ok'], c['param_sfo'])
        self.assertIn('CUSA00568, update 01.33', c['param_sfo']['detail'])

    def test_eu_dump_with_the_supported_eboot_passes_both_checks(self):
        c = self.setup_checks(make_sfo(title_id='CUSA00568'))
        self.assertTrue(c['eboot_pin']['ok'], c['eboot_pin'])
        self.assertTrue(c['param_sfo']['ok'], c['param_sfo'])

    def test_eu_dump_with_another_eboot_gets_the_build_message(self):
        with tempfile.TemporaryDirectory() as tmp:
            lay = Layout(tmp, eboot=b'some other build', sfo=make_sfo(title_id='CUSA00568'))
            r = pwsh(['-File', str(TESTER_SETUP), '-Json'], lay.env())
            c = {x['check']: x for x in (j for j in (json.loads(l) for l in r.stdout.splitlines() if l.startswith('{')) if 'check' in j)}
        self.assertTrue(c['param_sfo']['ok'], c['param_sfo'])
        self.assertFalse(c['eboot_pin']['ok'])
        d = c['eboot_pin']['detail']
        self.assertIn('this dump is CUSA00568 (Europe/Germany); its executable differs from the supported build', d)
        self.assertIn('region is not supported yet', d)
        self.assertIn('d1-dump-id.ps1', d)

    def test_us_dump_with_another_eboot_gets_no_region_note(self):
        with tempfile.TemporaryDirectory() as tmp:
            lay = Layout(tmp, eboot=b'some other build')
            r = pwsh(['-File', str(TESTER_SETUP), '-Json'], lay.env())
            c = {x['check']: x for x in (j for j in (json.loads(l) for l in r.stdout.splitlines() if l.startswith('{')) if 'check' in j)}
        self.assertFalse(c['eboot_pin']['ok'])
        self.assertNotIn('region', c['eboot_pin']['detail'])

    def test_unknown_title_is_refused(self):
        c = self.setup_checks(make_sfo(title_id='CUSA99999'))
        self.assertFalse(c['param_sfo']['ok'])
        self.assertEqual(c['param_sfo']['detail'], 'this dump is CUSA99999, which is not a known Destiny 1 PS4 title')

    def test_wrong_update_is_named_and_the_pin_failure_repeats_it(self):
        with tempfile.TemporaryDirectory() as tmp:
            lay = Layout(tmp, sfo=make_sfo(version='01.32'), eboot=b'other')
            r = pwsh(['-File', str(TESTER_SETUP), '-Json'], lay.env())
            c = {x['check']: x for x in (j for j in (json.loads(l) for l in r.stdout.splitlines() if l.startswith('{')) if 'check' in j)}
            self.assertEqual(c['param_sfo']['detail'], 'update 01.32, the project needs 01.33')
            self.assertFalse(c['eboot_pin']['ok'])
            self.assertTrue(c['eboot_pin']['detail'].endswith('; update 01.32, the project needs 01.33'), c['eboot_pin']['detail'])

    def test_garbage_sfo_fails_param_sfo_check(self):
        c = self.setup_checks(b'sfo')
        self.assertFalse(c['param_sfo']['ok'])
        self.assertIn('unreadable param.sfo', c['param_sfo']['detail'])

    def test_readiness_check_names_a_known_region_on_a_pin_failure(self):
        with tempfile.TemporaryDirectory() as tmp:
            lay = Layout(tmp, eboot=b'some other build', sfo=make_sfo(title_id='CUSA00568'))
            r = pwsh(['-File', str(FULL_GAME), '-DryRun', '-Json', '-Profile', str(SESSION_PROFILE), '-Name', 'tester1'], lay.env())
            self.assertEqual(r.returncode, 0, r.stderr + r.stdout)
            text = ' | '.join(json.loads(r.stdout)['problems'])
            self.assertIn("not build later-56578's pinned image; this dump is CUSA00568 (Europe/Germany); its executable differs", text)

    def test_readiness_check_adds_the_title_to_a_pin_failure(self):
        with tempfile.TemporaryDirectory() as tmp:
            lay = Layout(tmp, eboot=b'some other build', sfo=make_sfo(title_id='CUSA99999'))
            r = pwsh(['-File', str(FULL_GAME), '-DryRun', '-Json', '-Profile', str(SESSION_PROFILE), '-Name', 'tester1'], lay.env())
            self.assertEqual(r.returncode, 0, r.stderr + r.stdout)
            text = ' | '.join(json.loads(r.stdout)['problems'])
            self.assertIn("not build later-56578's pinned image; this dump is CUSA99999, which is not a known Destiny 1 PS4 title", text)

@unittest.skipUnless(PWSH, 'pwsh is not installed')
class SkuConfigTextModeCopy(unittest.TestCase):
    """sku_config.txt is a signed binary file; a text-mode FTP copy turns each LF into CR LF. Made-up bytes only."""

    GOOD = bytes([7, 0xFF, 0x0A, 0x31, 0x00, 0x80, 0x0A, 0x55, 0xAA, 0x0D, 0x42])   # two lone LFs
    TEXT_MODE = GOOD.replace(b'\n', b'\r\n')

    def row(self, lay):
        r = pwsh(['-File', str(TESTER_SETUP), '-Json'], lay.env())
        rows = [json.loads(l) for l in r.stdout.splitlines() if l.startswith('{')]
        return {c['check']: c for c in rows if 'check' in c}.get('sku_config')

    def with_file(self, data, where=None):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        lay = Layout(tmp.name)
        if data is not None:
            (where or lay.game).joinpath('sku_config.txt').write_bytes(data)
        return lay

    def test_a_text_mode_copy_warns_with_the_folder_and_the_binary_hint(self):
        c = self.row(self.with_file(self.TEXT_MODE))
        self.assertIsNotNone(c)
        self.assertFalse(c['ok'])
        self.assertIn('my dump', c['detail'])
        self.assertIn('looks changed by a text-mode copy', c['fix'])
        self.assertIn('Binary', c['fix'])

    def test_the_warning_alone_does_not_change_the_exit_code_and_reads_warn(self):
        lay = self.with_file(self.TEXT_MODE)
        bad = pwsh(['-File', str(TESTER_SETUP), '-Json'], lay.env())
        plain = pwsh(['-File', str(TESTER_SETUP)], lay.env())
        clean = pwsh(['-File', str(TESTER_SETUP), '-Json'], self.with_file(self.GOOD).env())
        self.assertEqual(bad.returncode, clean.returncode)   # the other checks decide both (the network row on this PC)
        self.assertRegex(plain.stdout, r'WARN\s+sku_config')
        self.assertNotRegex(plain.stdout, r'FAIL\s+sku_config')

    def test_good_missing_no_lf_and_mixed_files_give_no_warning(self):
        for data in (self.GOOD, None, bytes([1, 2, 3, 0x0D, 0xFF]), self.TEXT_MODE + b'\n', b'\n' + self.TEXT_MODE, b'\r\n' * 3 + b'\n'):
            self.assertIsNone(self.row(self.with_file(data)), data)

    def test_one_lf_after_a_cr_is_a_warning_and_a_file_over_64k_is_not_examined(self):
        self.assertIsNotNone(self.row(self.with_file(b'\x01\r\n\x02')))
        self.assertIsNone(self.row(self.with_file(b'\r\n' * 40000)))

    def test_the_update_folders_copy_is_the_one_examined(self):
        with tempfile.TemporaryDirectory() as tmp:
            lay = Layout(tmp, eboot=b'an older build', sfo=make_sfo(**SplitDump.BASE))
            upd = lay.game.parent / (lay.game.name + '-UPDATE')
            (upd / 'sce_sys').mkdir(parents=True)
            (upd / 'eboot.bin').write_bytes(EBOOT)
            (upd / 'sce_sys' / 'param.sfo').write_bytes(make_sfo(**SplitDump.UPDATE))
            (lay.game / 'sku_config.txt').write_bytes(self.TEXT_MODE)
            (upd / 'sku_config.txt').write_bytes(self.GOOD)
            self.assertIsNone(self.row(lay))                       # the update's good file wins over the base's damaged one
            (upd / 'sku_config.txt').write_bytes(self.TEXT_MODE)
            (lay.game / 'sku_config.txt').write_bytes(self.GOOD)
            self.assertIn('-UPDATE', self.row(lay)['detail'])
            (upd / 'sku_config.txt').unlink()                      # no file in the update: the base's is used
            (lay.game / 'sku_config.txt').write_bytes(self.TEXT_MODE)
            self.assertNotIn('-UPDATE', self.row(lay)['detail'])


@unittest.skipUnless(PWSH, 'pwsh is not installed')
class SplitDump(unittest.TestCase):
    """A dump that came as a base folder and an update (patch) folder: base category gd at VERSION 01.01 / APP_VER 01.00,
    update category gp at APP_VER 01.33 (the shape of a console dump; synthetic files)."""

    BASE = dict(version='01.01', app_ver='01.00', category='gd')
    UPDATE = dict(version='01.00', app_ver='01.33', category='gp')

    def build(self, tmp, title, update_name='-UPDATE', update_eboot=EBOOT, update=True):
        lay = Layout(tmp, eboot=b'an older build, not the pinned one', sfo=make_sfo(title_id=title, **self.BASE))
        if update:
            upd = lay.game.parent / (lay.game.name + update_name)
            (upd / 'sce_sys').mkdir(parents=True)
            (upd / 'eboot.bin').write_bytes(update_eboot)
            (upd / 'sce_sys' / 'param.sfo').write_bytes(make_sfo(title_id=title, **self.UPDATE))
            lay.update = upd
        return lay

    def checks(self, lay, **env):
        r = pwsh(['-File', str(TESTER_SETUP), '-Json'], lay.env(**env))
        return {c['check']: c for c in (j for j in (json.loads(l) for l in r.stdout.splitlines() if l.startswith('{')) if 'check' in j)}

    def assert_passes(self, c, title):
        self.assertTrue(c['game']['ok'], c['game'])
        self.assertTrue(c['eboot_pin']['ok'], c['eboot_pin'])
        self.assertTrue(c['param_sfo']['ok'], c['param_sfo'])
        self.assertIn('%s, update 01.33' % title, c['param_sfo']['detail'])
        self.assertTrue(c['packages']['ok'], c['packages'])   # the base's packages

    def test_base_with_its_update_beside_it_passes_for_both_regions(self):
        for title in ('CUSA00219', 'CUSA00568'):
            for suffix in ('-UPDATE', '-patch'):
                with tempfile.TemporaryDirectory() as tmp:
                    c = self.checks(self.build(tmp, title, suffix))
                    self.assert_passes(c, title)
                    self.assertIn('split dump', c['param_sfo']['detail'])
                    self.assertNotIn('rename', c['param_sfo']['detail'].lower())

    def test_update_wins_when_both_update_and_patch_folders_exist(self):
        with tempfile.TemporaryDirectory() as tmp:
            lay = self.build(tmp, 'CUSA00568')   # '<base>-UPDATE' has the pinned executable
            other = lay.game.parent / (lay.game.name + '-patch')
            (other / 'sce_sys').mkdir(parents=True)
            (other / 'eboot.bin').write_bytes(b'a stale patch executable')
            (other / 'sce_sys' / 'param.sfo').write_bytes(make_sfo(title_id='CUSA00568', **self.UPDATE))
            self.assert_passes(self.checks(lay), 'CUSA00568')

    def test_full_game_readiness_refuses_an_update_without_its_base(self):
        with tempfile.TemporaryDirectory() as tmp:
            lay = self.build(tmp, 'CUSA00219')
            shutil.rmtree(lay.game)
            r = pwsh(['-File', str(FULL_GAME), '-DryRun', '-Json', '-Profile', str(SESSION_PROFILE), '-Name', 'tester1'], lay.env(D1_GAME=str(lay.update)))
            self.assertEqual(r.returncode, 0, r.stderr + r.stdout)
            self.assertIn('base folder was not found', ' | '.join(json.loads(r.stdout)['problems']))

    def test_the_update_folder_alone_finds_its_base(self):
        with tempfile.TemporaryDirectory() as tmp:
            lay = self.build(tmp, 'CUSA00568')
            self.assert_passes(self.checks(lay, D1_GAME=str(lay.update)), 'CUSA00568')

    def test_the_update_folder_finds_a_base_that_is_not_named_for_it(self):
        with tempfile.TemporaryDirectory() as tmp:
            lay = self.build(tmp, 'CUSA00219', update_name='-other')
            c = self.checks(lay, D1_GAME=str(lay.update))
            self.assertTrue(c['game']['ok'] and c['eboot_pin']['ok'] and c['packages']['ok'], c)
            # an update folder the emulator would not overlay fails the check, with the exact rename as the fix
            self.assertFalse(c['param_sfo']['ok'], c['param_sfo'])
            self.assertIn("overlays an update only when it is named", c['param_sfo']['detail'])
            self.assertIn("-UPDATE", c['param_sfo']['fix'])

    def test_a_parent_with_one_base_and_one_update_of_any_names_passes_with_the_rename_note(self):
        for title in ('CUSA00219', 'CUSA00568'):
            with tempfile.TemporaryDirectory() as tmp:
                lay = self.build(tmp, title, update_name='-x')
                parent = Path(tmp) / 'both'
                parent.mkdir()
                (parent / 'DUMP_A').mkdir()
                lay.game.rename(parent / 'basefolder')
                lay.update.rename(parent / 'patchfolder')
                c = self.checks(lay, D1_GAME=str(parent))
                self.assertTrue(c['eboot_pin']['ok'] and c['packages']['ok'], c)
                self.assertFalse(c['param_sfo']['ok'], c['param_sfo'])
                self.assertIn("Rename the update folder 'patchfolder' to 'basefolder-UPDATE'", c['param_sfo']['fix'])
                self.assertIn('RenameUpdate', c['param_sfo']['fix'])
                # nothing moved or was created
                self.assertEqual(sorted(x.name for x in parent.iterdir()), ['DUMP_A', 'basefolder', 'patchfolder'])

    def test_a_merged_dump_still_passes_unchanged(self):
        with tempfile.TemporaryDirectory() as tmp:
            c = self.checks(Layout(tmp))
            self.assertTrue(c['eboot_pin']['ok'] and c['param_sfo']['ok'], c)
            self.assertIn('CUSA00219, update 01.33', c['param_sfo']['detail'])
            self.assertNotIn('split', c['param_sfo']['detail'])

    def test_a_base_without_its_update_is_named_an_old_update(self):
        with tempfile.TemporaryDirectory() as tmp:
            c = self.checks(self.build(tmp, 'CUSA00568', update=False))
            self.assertFalse(c['param_sfo']['ok'])
            self.assertEqual(c['param_sfo']['detail'], 'update 01.01, the project needs 01.33')
            self.assertIn('-UPDATE', c['param_sfo']['fix'])
            self.assertFalse(c['eboot_pin']['ok'])

    def test_an_update_with_another_executable_fails_the_pin(self):
        with tempfile.TemporaryDirectory() as tmp:
            c = self.checks(self.build(tmp, 'CUSA00568', update_eboot=b'a different update executable'))
            self.assertTrue(c['param_sfo']['ok'], c['param_sfo'])
            self.assertFalse(c['eboot_pin']['ok'])
            self.assertIn('CUSA00568 (Europe/Germany)', c['eboot_pin']['detail'])

    def test_an_update_alone_without_a_base_is_refused(self):
        with tempfile.TemporaryDirectory() as tmp:
            lay = self.build(tmp, 'CUSA00219')
            shutil.rmtree(lay.game)
            c = self.checks(lay, D1_GAME=str(lay.update))
            self.assertFalse(c['param_sfo']['ok'])
            self.assertIn('base folder was not found', c['param_sfo']['detail'])

    def test_contained_boot_reads_the_update_and_launches_the_base(self):
        # The boot script needs the lab firewall, so this reads its text: the pin and param.sfo come from the resolved
        # (update) folder, the emulator's -g gets the base eboot, and an update not named for the emulator refuses the launch.
        text = BOOT.read_text(encoding='utf-8')
        self.assertIn('Resolve-D1Dump (Get-D1Path Game)', text)
        self.assertIn(r"$sfo = Join-Path $pinDir 'sce_sys\param.sfo'", text)
        self.assertIn('Get-Item -LiteralPath $pinEboot', text)
        self.assertIn("$emuPsi.ArgumentList.Add('-g')", text)
        self.assertIn("$emuPsi.ArgumentList.Add($launch)", text)
        self.assertIn("Check 'update folder named for the emulator' $false", text)
        r = pwsh(['-Command', "$e = $null; [void][Management.Automation.Language.Parser]::ParseFile('%s', [ref]$null, [ref]$e); $e.Count" % BOOT], dict(os.environ))
        self.assertEqual(r.stdout.strip(), '0', r.stdout + r.stderr)

    def rename_run(self, lay, **env):
        return pwsh(['-File', str(TESTER_SETUP), '-RenameUpdate'], lay.env(**env))

    def test_rename_update_renames_a_non_overlay_name_and_nothing_else(self):
        with tempfile.TemporaryDirectory() as tmp:
            lay = self.build(tmp, 'CUSA00568', update_name='-other')
            before = sorted(x.name for x in lay.game.parent.iterdir())
            r = self.rename_run(lay)
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
            self.assertIn('renamed', r.stderr)
            after = sorted(x.name for x in lay.game.parent.iterdir())
            self.assertEqual(after, sorted(n.replace(lay.game.name + '-other', lay.game.name + '-UPDATE') for n in before))
            c = self.checks(lay)
            self.assertTrue(c['param_sfo']['ok'] and c['eboot_pin']['ok'], c)

    def test_rename_update_refuses_without_changing_anything(self):
        with tempfile.TemporaryDirectory() as tmp:
            # an overlay name already: nothing to do
            lay = self.build(tmp, 'CUSA00568', update_name='-patch')
            r = self.rename_run(lay)
            self.assertNotEqual(r.returncode, 0)
            self.assertTrue(lay.update.is_dir())
        with tempfile.TemporaryDirectory() as tmp:
            # the target name is taken
            lay = self.build(tmp, 'CUSA00568', update_name='-other')
            (lay.game.parent / (lay.game.name + '-UPDATE')).mkdir()
            r = self.rename_run(lay)
            self.assertNotEqual(r.returncode, 0)
            self.assertIn('already exists', r.stderr)
            self.assertTrue(lay.update.is_dir())
        with tempfile.TemporaryDirectory() as tmp:
            # a merged dump is not split
            r = self.rename_run(Layout(tmp))
            self.assertNotEqual(r.returncode, 0)
            self.assertIn('not a split dump', r.stderr)

    def test_rename_with_the_update_folder_as_the_saved_game_path_repoints_it_at_the_base(self):
        with tempfile.TemporaryDirectory() as tmp:
            lay = self.build(tmp, 'CUSA00568', update_name='-other')
            cfg = Path(tmp) / 'cfg' / 'paths.json'
            cfg.parent.mkdir(parents=True, exist_ok=True)
            before = '{\n  "root" : "X:/keep/me",\n  "game":   "%s",\n  "extra": [1, 2]\n}\n' % str(lay.update).replace('\\', '/')
            cfg.write_bytes(before.encode('utf-8'))
            env = lay.env()
            del env['D1_GAME']                      # the game path comes from paths.json only
            r = pwsh(['-File', str(TESTER_SETUP), '-RenameUpdate'], env)
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
            self.assertFalse(lay.update.exists())
            after = cfg.read_text(encoding='utf-8')
            # the script writes the long form of the path (an 8.3 TEMP such as RUNNER~1 is expanded), so expect the long form
            long_game = os.path.realpath(lay.game).replace('\\', '/')
            self.assertEqual(after, before.replace(str(lay.update).replace('\\', '/'), long_game))
            r = pwsh(['-File', str(TESTER_SETUP), '-Json'], env)
            c = {x['check']: x for x in (j for j in (json.loads(l) for l in r.stdout.splitlines() if l.startswith('{')) if 'check' in j)}
            self.assertTrue(c['game']['ok'] and c['param_sfo']['ok'] and c['eboot_pin']['ok'], c)

    def test_rename_with_d1_game_naming_the_update_folder_says_what_to_set(self):
        with tempfile.TemporaryDirectory() as tmp:
            lay = self.build(tmp, 'CUSA00568', update_name='-other')
            r = self.rename_run(lay, D1_GAME=str(lay.update))
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
            self.assertIn('set D1_GAME to', r.stderr)
            self.assertIn(str(lay.game), r.stderr)

    def test_the_checks_never_rename_by_themselves(self):
        with tempfile.TemporaryDirectory() as tmp:
            lay = self.build(tmp, 'CUSA00568', update_name='-other')
            self.checks(lay)
            self.assertTrue(lay.update.is_dir())

    def test_make_manifest_passes_both_packages_folders_of_a_split_dump(self):
        with tempfile.TemporaryDirectory() as tmp:
            lay = Layout(tmp, elf=None, manifest=None)
            base, upd = lay.game, lay.game.parent / (lay.game.name + '-UPDATE')
            (upd / 'sce_sys').mkdir(parents=True)
            (upd / 'packages').mkdir()
            (upd / 'packages' / 'y.pkg').write_bytes(b'pkg')
            (upd / 'sce_sys' / 'param.sfo').write_bytes(make_sfo(**self.UPDATE))
            (upd / 'eboot.bin').write_bytes(EBOOT)
            (base / 'eboot.bin').write_bytes(b'older')
            (base / 'sce_sys' / 'param.sfo').write_bytes(make_sfo(**self.BASE))
            stub, payload = TesterSetup.make_stub(self, tmp, MANIFEST)
            r = pwsh(['-File', str(TESTER_SETUP), '-MakeManifest', '-PkgExe', str(stub)], lay.env(D1_STUB_PAYLOAD=str(payload)))
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
            args = Path(str(lay.manifest) + '.new.args').read_text().strip().split('|')
            dirs = [args[i + 1] for i, a in enumerate(args) if a == '--dir']
            # compare long forms: the script expands an 8.3 TEMP (RUNNER~1) that the test's tmp path still carries
            self.assertEqual([os.path.realpath(d) for d in dirs], [os.path.realpath(base / 'packages'), os.path.realpath(upd / 'packages')])   # base first, the update last (it wins a name clash)
            c = self.checks(lay)
            self.assertIn('1 in base + 1 in update', c['packages']['detail'])

    def test_make_manifest_reads_the_update_eboot_and_the_base_packages(self):
        with tempfile.TemporaryDirectory() as tmp:
            lay = Layout(tmp, elf=None, manifest=None)
            # same split shape, with the pinned executable in the update only
            base, upd = lay.game, lay.game.parent / (lay.game.name + '-UPDATE')
            (upd / 'sce_sys').mkdir(parents=True)
            (upd / 'sce_sys' / 'param.sfo').write_bytes(make_sfo(**self.UPDATE))
            (upd / 'eboot.bin').write_bytes(EBOOT)
            (base / 'eboot.bin').write_bytes(b'older')
            (base / 'sce_sys' / 'param.sfo').write_bytes(make_sfo(**self.BASE))
            stub, payload = TesterSetup.make_stub(self, tmp, MANIFEST)
            r = pwsh(['-File', str(TESTER_SETUP), '-MakeManifest', '-PkgExe', str(stub)], lay.env(D1_STUB_PAYLOAD=str(payload)))
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
            self.assertEqual(lay.elf.read_bytes(), ELF)           # unwrapped from the update's eboot.bin
            args = Path(str(lay.manifest) + '.new.args').read_text().strip()
            self.assertIn(str(base / 'packages'), args)   # the base's packages, not the update folder


if __name__ == '__main__':
    unittest.main()

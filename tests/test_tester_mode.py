# SPDX-License-Identifier: GPL-2.0-or-later
"""Tester mode (offline): the tester's own dump (D1_GAME) and prebuilt servers (D1_SERVER_BIN).

A fake tester layout is built in a temp dir: a dummy eboot, param.sfo, a package file, five stub
servers, a stub emulator and a registry (D1_BUILDS) whose pins are computed from those dummy files,
so every pin is tested without any game file. Nothing here starts a server or the emulator.

- D1Paths.ps1 / d1paths.py: Game, ServerBin and Manifest resolve like every location; unset Game and
  ServerBin are "not in use", never a missing D1_ROOT.
- d1-full-game.ps1 -DryRun on the tester layout (the orbit session's launch) reports READY without
  D1_ROOT or cargo, and refuses a wrong eboot or manifest.
- d1-tester-setup.ps1 prints the nine checks as JSON lines; -MakeManifest keeps a pinned manifest and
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
IDS = ['pwsh', 'game', 'eboot_pin', 'param_sfo', 'packages', 'manifest', 'emulator', 'servers', 'network']
EXE = '.exe' if os.name == 'nt' else ''


def sha(data):
    return hashlib.sha256(data).hexdigest()


def knob_names():
    """Every D1_ knob the profiles name: the stub binaries carry them so the launcher's knob check passes."""
    names = set()
    for p in list((REPO / 'ps4' / 'profiles').glob('*.env')) + [SESSION_PROFILE]:
        names |= set(re.findall(r'\bD1_[A-Z0-9_]+\b', p.read_text(encoding='utf-8')))
    return ' '.join(sorted(names)).encode()


EBOOT = b'dummy eboot, not game material'
MANIFEST = b'dummy manifest, not game material'


class Layout:
    """A fake tester install under a temp dir; .env() is a clean environment pointing at it."""

    def __init__(self, tmp, with_servers=True, eboot=EBOOT, manifest=MANIFEST):
        self.tmp = Path(tmp)
        self.game = self.tmp / 'my dump'
        (self.game / 'sce_sys').mkdir(parents=True)
        (self.game / 'packages').mkdir()
        (self.game / 'eboot.bin').write_bytes(eboot)
        (self.game / 'sce_sys' / 'param.sfo').write_bytes(b'sfo')
        (self.game / 'packages' / 'x.pkg').write_bytes(b'pkg')
        self.bin = self.tmp / 'servers'
        self.bin.mkdir()
        if with_servers:
            for s in SERVERS:
                (self.bin / (s + EXE)).write_bytes(knob_names())
        self.emu = self.tmp / 'emulator'
        self.emu.mkdir()
        (self.emu / 'shadPS4.exe').write_bytes(knob_names())
        self.manifest = self.tmp / 'manifests' / 'later-56578-full_en.bin'
        self.manifest.parent.mkdir()
        if manifest is not None:
            self.manifest.write_bytes(manifest)
        self.registry = self.tmp / 'builds.json'
        self.registry.write_text(json.dumps({
            'schema': 1, 'default': 'later-56578', 'reference': '01.29',
            'builds': {'later-56578': {
                'build_label': 'test-build', 'title_id': 'CUSA00219',
                'launch': 'eboot.bin', 'launch_bytes': len(EBOOT), 'launch_sha256': sha(EBOOT),
                'manifest': 'm.bin', 'manifest_bytes': len(MANIFEST), 'manifest_sha256': sha(MANIFEST),
                'addresses_valid': False}}}), encoding='utf-8')

    def env(self, **extra):
        env = {k: v for k, v in os.environ.items() if not k.startswith('D1_') and k not in ('CARGO_TARGET_DIR', 'APPDATA')}
        env.update(D1_PATHS_CONFIG=str(self.tmp / 'cfg' / 'paths.json'), D1_GAME=str(self.game),
                   D1_SERVER_BIN=str(self.bin), D1_SHADPS4=str(self.emu), D1_MANIFEST=str(self.manifest),
                   D1_BUILDS=str(self.registry))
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
        self.assertEqual(d1paths.game(), Path(self.tmp.name).resolve())
        self.assertEqual(d1paths.resolve('server_bin')[1], 'env')
        self.assertFalse(d1paths.is_set('root'), 'tester mode must not invent a root')

    def test_manifest_defaults_below_root_and_can_be_set(self):
        os.environ['D1_ROOT'] = self.tmp.name
        self.assertEqual(d1paths.manifest(), Path(self.tmp.name).resolve() / 'manifests' / 'later-56578-full_en.bin')
        os.environ['D1_MANIFEST'] = str(Path(self.tmp.name) / 'm.bin')
        self.assertEqual(d1paths.resolve('manifest')[1], 'env')

    def test_config_file_key_and_tester_staging(self):
        cfg = Path(self.tmp.name) / 'cfg' / 'paths.json'
        cfg.parent.mkdir()
        cfg.write_text(json.dumps({'game': self.tmp.name}), encoding='utf-8')
        os.environ['D1_PATHS_CONFIG'] = str(cfg)
        self.assertEqual(d1paths.resolve('game')[1], 'config')
        self.assertEqual(d1paths.staging(), cfg.resolve().parent / 'staging')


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
            self.assertEqual(Path(lines[0].strip()), lay.game.resolve())
            self.assertEqual(Path(lines[1].strip()), lay.bin.resolve())
            self.assertEqual(Path(lines[2].strip()), lay.manifest.resolve())
            self.assertEqual(lines[3].strip(), 'False')
            self.assertEqual(lines[4].strip(), 'True')

    def test_unset_game_is_not_tester_mode(self):
        with tempfile.TemporaryDirectory() as tmp:
            env = Layout(tmp).env()
            del env['D1_GAME']
            r = pwsh(['-Command', ". '%s'; Test-D1TesterMode; (Test-D1PathSet ServerBin)" % (SETUP / 'D1Paths.ps1')], env)
            self.assertEqual(r.stdout.split(), ['False', 'True'])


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
            self.assertEqual({Path(s['path']).parent for s in m['servers']}, {lay.bin.resolve()})
            self.assertTrue(all(s['exists'] and not s['stale'] for s in m['servers']))
            pins = {i['what']: i for i in m['inputs']}
            self.assertTrue(pins['eboot']['ok'])
            self.assertIn('pin ok', pins['eboot']['detail'])
            self.assertTrue(pins['served manifest']['ok'])
            self.assertTrue(pins['content (param.sfo beside the eboot)']['ok'])
            self.assertIn(str(lay.game.resolve()), pins['eboot']['path'])

    def test_build_flag_is_ignored_with_prebuilt_servers(self):
        with tempfile.TemporaryDirectory() as tmp:
            m = self.dry(Layout(tmp), '-Build')
            self.assertFalse(m['buildPlanned'])
            self.assertTrue(any('-Build is ignored' in w for w in m['warnings']))

    def test_wrong_eboot_and_manifest_are_refused(self):
        with tempfile.TemporaryDirectory() as tmp:
            lay = Layout(tmp, eboot=b'some other build', manifest=b'some other manifest')
            m = self.dry(lay)
            self.assertFalse(m['ready'])
            text = ' | '.join(m['problems'])
            self.assertIn("not build later-56578's pinned image", text)
            self.assertIn('not the pinned manifest', text)

    def test_missing_server_is_a_problem(self):
        with tempfile.TemporaryDirectory() as tmp:
            lay = Layout(tmp)
            (lay.bin / ('d1-oracle' + EXE)).unlink()
            m = self.dry(lay)
            self.assertFalse(m['ready'])
            self.assertTrue(any('d1-oracle' in p for p in m['problems']))

    def test_mission1_launch_scripts_use_the_server_folder(self):
        agr = (SETUP / 'd1-agr-run.ps1').read_text(encoding='utf-8')
        self.assertIn('Get-D1ServerBin', agr)
        served = (SETUP / 'd1-lab-served.ps1').read_text(encoding='utf-8')
        self.assertIn("'-ServerBin', $serverBin", served)
        boot = BOOT.read_text(encoding='utf-8')
        self.assertIn('Get-D1ServerBin', boot)


@unittest.skipUnless(PWSH, 'pwsh is not installed')
class TesterSetup(unittest.TestCase):
    def run_setup(self, lay, *args, env=None):
        return pwsh(['-File', str(TESTER_SETUP), *args], env or lay.env())

    def checks(self, r):
        return {c['check']: c for c in (json.loads(l) for l in r.stdout.splitlines() if l.strip())}

    def test_nine_checks_as_json_lines(self):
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
            lay = Layout(tmp, with_servers=False, eboot=b'other', manifest=None)
            (lay.game / 'sce_sys' / 'param.sfo').unlink()
            (lay.game / 'packages' / 'x.pkg').unlink()
            r = self.run_setup(lay, '-Json')
            self.assertEqual(r.returncode, 1)
            checks = self.checks(r)
            for i in ('eboot_pin', 'param_sfo', 'packages', 'manifest', 'servers'):
                self.assertFalse(checks[i]['ok'], i)
                self.assertTrue(checks[i]['fix'], i)
            self.assertIn('-MakeManifest', checks['manifest']['fix'])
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
            lay = Layout(tmp, manifest=None)
            stub, payload = self.make_stub(tmp, MANIFEST)
            r = self.run_setup(lay, '-Json', '-MakeManifest', '-PkgExe', str(stub), env=lay.env(D1_STUB_PAYLOAD=str(payload)))
            self.assertIn(r.returncode, (0, 1), r.stderr)
            self.assertEqual(lay.manifest.read_bytes(), MANIFEST)
            self.assertTrue(self.checks(r)['manifest']['ok'])
            args = Path(str(lay.manifest) + '.new.args').read_text().strip()
            self.assertIn('manifest|-o', args)
            self.assertIn('--dir', args)
            self.assertIn('packages', args)

    def test_make_manifest_refuses_and_deletes_a_mismatch(self):
        with tempfile.TemporaryDirectory() as tmp:
            lay = Layout(tmp, manifest=None)
            stub, payload = self.make_stub(tmp, b'a different package set')
            r = self.run_setup(lay, '-MakeManifest', '-PkgExe', str(stub), env=lay.env(D1_STUB_PAYLOAD=str(payload)))
            self.assertEqual(r.returncode, 2, r.stderr)
            self.assertIn('refused', r.stderr)
            self.assertFalse(lay.manifest.exists())
            self.assertFalse(Path(str(lay.manifest) + '.new').exists())

    def test_make_manifest_without_d1_pkg_is_a_clear_failure(self):
        with tempfile.TemporaryDirectory() as tmp:
            lay = Layout(tmp, with_servers=False, manifest=None)
            r = self.run_setup(lay, '-MakeManifest')
            self.assertEqual(r.returncode, 1)
            self.assertIn('d1-pkg not found', r.stderr)

    def test_script_changes_nothing_without_make_manifest(self):
        text = TESTER_SETUP.read_text(encoding='utf-8')
        body = text[text.index('# -- pwsh'):]
        for verb in ('Set-Content', 'New-Item', 'Remove-Item', 'Set-Item', 'Out-File', 'Move-Item', 'Copy-Item'):
            self.assertNotIn(verb, body, f'{verb} after the -MakeManifest section')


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

    def test_boot_no_longer_needs_git_openssl(self):
        text = BOOT.read_text(encoding='utf-8')
        # Git's openssl is only the fallback when the pwsh certificate could not be written.
        self.assertLess(text.index('New-D1LabCertificate (Join-Path'), text.index('mingw64'))


if __name__ == '__main__':
    unittest.main()

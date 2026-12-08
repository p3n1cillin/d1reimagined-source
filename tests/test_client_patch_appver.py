# SPDX-License-Identifier: GPL-2.0-or-later
"""D1ClientPatch.ps1 (offline): the client patch handed to the emulator carries the game's APP_VER.

The emulator skips a patch's byte lines when a Metadata AppVer differs from the loaded param.sfo's APP_VER (the update's
for a split dump, 01.33). Everything here uses synthetic files in a temp dir; no emulator or game file is touched.
"""
import json
from pathlib import Path
import re
import sys
import tempfile
import unittest

REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO / 'tests'))
from test_tester_mode import PWSH, make_sfo  # noqa: E402

SETUP = REPO / 'tools' / 'ps4_setup'
BOOT = SETUP / 'Start-D1ContainedBoot.ps1'

PATCH = ('<?xml version="1.0" encoding="utf-8"?>\r\n<!-- <Metadata AppVer="01.00"> in a comment stays a comment-looking line -->\r\n'
         '<Patch>\r\n  <Metadata Name="a"\r\n            isEnabled="true" AppVer="01.00" AppElf="eboot.bin">\r\n    <PatchList>\r\n'
         '      <Line Type="bytes" Address="4FAAE7" Value="E9A6"/>\r\n    </PatchList>\r\n  </Metadata>\r\n'
         "  <Metadata Name='b' AppVer='01.00' AppElf=\"eboot.bin\" isEnabled=\"true\">\r\n    <PatchList>\r\n"
         '      <Line Type="bytes" Address="1CDC974" Value="00"/>\r\n    </PatchList>\r\n  </Metadata>\r\n</Patch>\r\n').encode('latin-1')


@unittest.skipUnless(PWSH, 'pwsh is not installed: the patch helper is not run')
class ClientPatchAppVer(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.tmp = Path(self._tmp.name)
        self.patch = self.tmp / 'p.xml'
        self.patch.write_bytes(PATCH)
        self.out = self.tmp / 'out'
        self.out.mkdir()

    def tearDown(self):
        self._tmp.cleanup()

    def resolve(self, sfo_bytes):
        import subprocess
        sfo = self.tmp / 'param.sfo'
        if sfo_bytes is not None:
            sfo.write_bytes(sfo_bytes)
        code = (". '%s'; . '%s'; Resolve-D1ClientPatch '%s' '%s' '%s' | ConvertTo-Json -Compress"
                % (SETUP / 'D1Sfo.ps1', SETUP / 'D1ClientPatch.ps1', self.patch, sfo, self.out))
        proc = subprocess.run([PWSH, '-NoProfile', '-NonInteractive', '-Command', code], capture_output=True, text=True, timeout=120)
        self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)
        return json.loads(proc.stdout)

    def test_matching_app_ver_passes_the_original_unchanged(self):
        r = self.resolve(make_sfo(app_ver='01.00'))
        self.assertTrue(r['Ok'])
        self.assertFalse(r['Rewritten'])
        self.assertEqual(Path(r['Path']), self.patch)
        self.assertEqual(list(self.out.iterdir()), [])
        self.assertEqual(self.patch.read_bytes(), PATCH)

    def test_update_app_ver_gives_a_rewritten_copy_with_nothing_else_changed(self):
        r = self.resolve(make_sfo(app_ver='01.33', category='gp', version='01.00'))
        self.assertTrue(r['Ok'])
        self.assertTrue(r['Rewritten'])
        self.assertEqual(r['AppVer'], '01.33')
        copy = Path(r['Path'])
        self.assertEqual(copy.parent, self.out)
        self.assertNotEqual(copy, self.patch)
        got = copy.read_bytes()
        # Both real Metadata entries changed (double and single quotes); the commented-out tag is left alone.
        self.assertEqual(got.count(b'AppVer="01.33"') + got.count(b"AppVer='01.33'"), 2)
        self.assertEqual(r['Changed'], 2)
        self.assertEqual(got.replace(b"AppVer=\"01.33\"", b"AppVer=\"01.00\"").replace(b"AppVer='01.33'", b"AppVer='01.00'"), PATCH)
        self.assertEqual(self.patch.read_bytes(), PATCH)

    def test_a_patch_for_another_build_is_never_adjusted(self):
        other = PATCH.replace(b'01.00', b'01.29')
        self.patch.write_bytes(other)
        for app_ver in ('01.00', '01.33'):
            r = self.resolve(make_sfo(app_ver=app_ver))
            self.assertTrue(r['Ok'])
            self.assertFalse(r['Rewritten'])
            self.assertEqual(Path(r['Path']), self.patch)
            self.assertEqual(list(self.out.iterdir()), [])
            self.assertEqual(self.patch.read_bytes(), other)

    def test_mixed_patch_changes_only_this_builds_entries(self):
        mixed = PATCH.replace(b"AppVer='01.00'", b"AppVer='01.29'")
        self.patch.write_bytes(mixed)
        r = self.resolve(make_sfo(app_ver='01.33', category='gp', version='01.00'))
        self.assertTrue(r['Rewritten'])
        self.assertEqual(r['Changed'], 1)
        got = Path(r['Path']).read_bytes()
        self.assertIn(b"AppVer='01.29'", got)
        self.assertEqual(got.replace(b'AppVer="01.33"', b'AppVer="01.00"'), mixed)

    def test_shipped_patches_for_this_build_carry_the_app_ver_the_helper_adjusts(self):
        found = 0
        for xml in sorted((REPO / 'ps4' / 'patches').glob('*56578*.xml')):
            tags = re.findall(r'<Metadata\s[^>]*>', re.sub(r'(?s)<!--.*?-->', '', xml.read_text(encoding='utf-8')))
            for tag in tags:
                found += 1
                self.assertIn('AppVer="01.00"', tag, xml.name)
        self.assertGreater(found, 0)

    def test_unreadable_param_sfo_is_a_clear_failure(self):
        r = self.resolve(b'not an sfo')
        self.assertFalse(r['Ok'])
        self.assertIn('param.sfo', r['Error'])
        self.assertEqual(list(self.out.iterdir()), [])
        r = self.resolve(None)   # no file at all
        self.assertFalse(r['Ok'])
        self.assertIn('param.sfo', r['Error'])

    def test_unreadable_patch_is_a_clear_failure(self):
        self.patch.unlink()
        r = self.resolve(make_sfo(app_ver='01.33'))
        self.assertFalse(r['Ok'])
        self.assertIn('patch', r['Error'])


class BootWiring(unittest.TestCase):
    """The boot script applies the helper only on the supported build (the eboot pin), before the receipt and -p."""

    def test_boot_uses_the_helper_behind_the_pin_result(self):
        text = BOOT.read_text(encoding='utf-8')
        self.assertIn('D1ClientPatch.ps1', text)
        self.assertIn('if ($ClientPatch -and $pinOk)', text)
        self.assertIn('Check "launch executable is build $Build" $pinOk', text)
        self.assertLess(text.index('Resolve-D1ClientPatch'), text.index('$receipt = [ordered]@{'))
        self.assertLess(text.index('Resolve-D1ClientPatch'), text.index("$emuPsi.ArgumentList.Add('-p')"))


if __name__ == '__main__':
    unittest.main()

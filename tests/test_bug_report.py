# SPDX-License-Identifier: GPL-2.0-or-later
"""The launcher's bug report (offline): what goes in the zip and what never does.

The redaction, the exclusion list and the zip writer are C++ (tools/launcher/src/report.cpp) with their own unit tests
(tools/launcher/build.ps1 -Test, report_tests). Here:
- the zip report_tests writes is read back with Python's zipfile (skipped when the launcher is not built);
- the Windows side (src/bug_report.cpp) gathers files only through the exclusion list and never names a file that must stay
  out of a report.
"""
import re
import shutil
import subprocess
import tempfile
import unittest
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LAUNCHER = ROOT / 'tools' / 'launcher'


def built_report_tests():
    for p in sorted((LAUNCHER / 'build').glob('*/bin/report_tests*')):
        if p.suffix in ('', '.exe') and p.is_file():
            return p
    return None


class ZipReadBack(unittest.TestCase):
    @unittest.skipUnless(built_report_tests(), 'tools/launcher is not built with -Test: report_tests.exe is missing')
    def test_the_zip_opens_with_python_and_holds_the_entries(self):
        exe = built_report_tests()
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / 'sample.zip'
            proc = subprocess.run([str(exe), '--write-zip', str(out)], capture_output=True, text=True)
            self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)
            with zipfile.ZipFile(out) as z:
                self.assertIsNone(z.testzip())   # the CRCs match
                self.assertEqual(z.namelist(), ['report.txt', 'run/boot/d1-responder.err', 'launcher/destiny-launcher.log'])
                self.assertEqual(z.read('report.txt'), b'hello report\n')
                self.assertEqual(z.read('launcher/destiny-launcher.log'), b'a\x00b\n')
                self.assertTrue(all(i.compress_type == zipfile.ZIP_STORED for i in z.infolist()))


class WindowsSide(unittest.TestCase):
    def setUp(self):
        self.src = (LAUNCHER / 'src' / 'bug_report.cpp').read_text(encoding='utf-8')
        self.core = (LAUNCHER / 'src' / 'report.cpp').read_text(encoding='utf-8')

    def test_files_are_gathered_through_the_exclusion_list(self):
        self.assertIn('reportFileAllowed(', self.src)
        self.assertIn('redactUserPaths(', self.src)

    def test_nothing_that_must_stay_out_is_read(self):
        for name in ('paths.json', 'config.json', 'manifest', 'eboot', '.elf', '.png', 'screenshot', 'frames'):
            self.assertNotIn(name, self.src.lower(), f'bug_report.cpp must not name {name}')

    def test_the_exclusion_list_names_the_things_that_must_stay_out(self):
        for name in ('config.json', 'paths.json', 'manifest', 'eboot', 'screenshot', 'frame', '.key', '.pem', '.pkg', '.elf'):
            self.assertIn(f'"{name}"', self.core, name)

    def test_the_run_folder_must_be_inside_the_data_folder_and_links_are_not_followed(self):
        self.assertIn('pathInside(', self.src)
        self.assertIn('FILE_ATTRIBUTE_REPARSE_POINT', self.src)
        self.assertIn('not inside the data folder', self.src)

    def test_the_redaction_covers_the_environment_the_folders_and_the_names(self):
        for var in ('USERPROFILE', 'LOCALAPPDATA', 'APPDATA', 'HOMESHARE', 'OneDrive', 'OneDriveCommercial', 'OneDriveConsumer', 'USERNAME', 'COMPUTERNAME'):
            self.assertIn(f'L"{var}"', self.src, var)
        for folder in ('FOLDERID_Desktop', 'FOLDERID_Documents', 'FOLDERID_Downloads'):
            self.assertIn(folder, self.src)
        self.assertIn('CP_ACP', self.src)

    def test_the_zip_goes_to_the_desktop_with_the_agreed_name(self):
        self.assertIn('FOLDERID_Desktop', self.src)
        self.assertRegex(self.src, r'D1Reimagined-report-')


if __name__ == '__main__':
    unittest.main()

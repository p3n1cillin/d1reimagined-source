# SPDX-License-Identifier: GPL-2.0-or-later
"""d1-find-game.ps1 (offline): finds a tester's dump in a fake folder tree; never scans a real drive.

Every search here names its roots (-SearchRoot / D1_FIND_GAME_ROOTS) inside a temp dir, with synthetic dumps
(dummy eboot, param.sfo from the tester-mode tests, an empty package file), so no game file is read.
"""
import json
import os
from pathlib import Path
import shutil
import sys
import tempfile
import unittest

REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO / 'tests'))
from test_tester_mode import EBOOT, Layout, make_sfo, pwsh  # noqa: E402

PWSH = shutil.which('pwsh')
FIND = REPO / 'tools' / 'ps4_setup' / 'd1-find-game.ps1'
SETUP = REPO / 'tools' / 'ps4_setup' / 'd1-tester-setup.ps1'


def make_dump(folder, eboot=EBOOT, sfo=None, packages=True):
    folder = Path(folder)
    (folder / 'sce_sys').mkdir(parents=True)
    (folder / 'eboot.bin').write_bytes(eboot)
    (folder / 'sce_sys' / 'param.sfo').write_bytes(make_sfo() if sfo is None else sfo)
    if packages:
        (folder / 'packages').mkdir()
        (folder / 'packages' / 'x.pkg').write_bytes(b'pkg')
    return folder


@unittest.skipUnless(PWSH, 'pwsh is not installed: d1-find-game.ps1 is not run')
class FindGame(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.tmp = Path(self._tmp.name)
        self.layout = Layout(self.tmp / 'install')       # only for its registry and environment
        self.tree = self.tmp / 'tree'
        self.tree.mkdir()

    def tearDown(self):
        self._tmp.cleanup()

    def find(self, *roots, extra=(), env_roots=None):
        env = self.layout.env()
        if env_roots:
            env['D1_FIND_GAME_ROOTS'] = ';'.join(str(r) for r in env_roots)
        args = [] if env_roots else ['-SearchRoot', ','.join(str(r) for r in roots)]
        proc = pwsh(['-File', str(FIND), '-Json', *args, *extra], env)
        self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)
        return json.loads(proc.stdout)

    def test_a_supported_dump_below_the_root_is_found_with_its_identity(self):
        make_dump(self.tree / 'games' / 'CUSA00219')
        out = self.find(self.tree)
        self.assertEqual(len(out['candidates']), 1)
        c = out['candidates'][0]
        self.assertEqual((c['title_id'], c['version'], c['region'], c['supported'], c['reason']), ('CUSA00219', '01.33', 'US', True, ''))
        # resolve() on both: a runner's temp folder can come back in its 8.3 short form (RUNNER~1) from one side only.
        self.assertEqual(os.path.normcase(str(Path(c['path']).resolve())), os.path.normcase(str((self.tree / 'games' / 'CUSA00219').resolve())))
        self.assertFalse(out['timed_out'])
        self.assertEqual(len(out['searched']), 1)

    def test_a_known_region_with_the_supported_executable_is_supported(self):
        make_dump(self.tree / 'eu', sfo=make_sfo(title_id='CUSA00568'))
        c = self.find(self.tree)['candidates'][0]
        self.assertEqual((c['title_id'], c['region'], c['supported'], c['reason']), ('CUSA00568', 'Europe/Germany', True, ''))

    def test_a_plain_elf_eboot_of_the_supported_build_is_supported(self):
        from test_tester_mode import ELF
        make_dump(self.tree / 'eu', eboot=ELF, sfo=make_sfo(title_id='CUSA00568'))
        c = self.find(self.tree)['candidates'][0]
        self.assertEqual((c['title_id'], c['supported'], c['reason']), ('CUSA00568', True, ''))

    def test_other_regions_and_updates_are_listed_with_a_reason(self):
        make_dump(self.tree / 'eu', eboot=b'another executable', sfo=make_sfo(title_id='CUSA00568'))
        make_dump(self.tree / 'old', sfo=make_sfo(version='01.29'))
        make_dump(self.tree / 'us')
        out = self.find(self.tree)
        by = {Path(c['path']).name: c for c in out['candidates']}
        self.assertEqual(set(by), {'eu', 'old', 'us'})
        self.assertTrue(by['us']['supported'])
        self.assertFalse(by['eu']['supported'])
        self.assertEqual(by['eu']['region'], 'Europe/Germany')
        self.assertIn('CUSA00568', by['eu']['reason'])
        self.assertIn('REGIONS.md', by['eu']['reason'])
        self.assertFalse(by['old']['supported'])
        self.assertIn('01.29', by['old']['reason'])
        self.assertEqual(out['candidates'][0]['supported'], True)   # the supported one is first

    def test_a_different_eboot_with_the_right_title_is_not_supported(self):
        make_dump(self.tree / 'odd', eboot=EBOOT + b'!')
        c = self.find(self.tree)['candidates'][0]
        self.assertFalse(c['supported'])
        self.assertIn('eboot.bin', c['reason'])

    def test_a_folder_without_packages_or_param_sfo_is_not_a_dump(self):
        make_dump(self.tree / 'nopkg', packages=False)
        (self.tree / 'noparam').mkdir()
        (self.tree / 'noparam' / 'eboot.bin').write_bytes(EBOOT)
        (self.tree / 'noparam' / 'packages').mkdir()
        self.assertEqual(self.find(self.tree)['candidates'], [])

    def test_depth_is_limited_and_skipped_folders_are_not_entered(self):
        make_dump(self.tree / 'a' / 'b' / 'c' / 'd' / 'deep')
        make_dump(self.tree / 'Windows' / 'dump')
        make_dump(self.tree / 'AppData' / 'dump')
        make_dump(self.tree / 'Program Files' / 'dump')
        make_dump(self.tree / '$Recycle.Bin' / 'dump')
        self.assertEqual(self.find(self.tree)['candidates'], [])
        make_dump(self.tree / 'a' / 'b' / 'ok')           # depth 3: found
        self.assertEqual([Path(c['path']).name for c in self.find(self.tree)['candidates']], ['ok'])
        self.assertEqual([Path(c['path']).name for c in self.find(self.tree, extra=['-MaxDepth', '5'])['candidates']], ['deep', 'ok'])

    def test_a_dump_is_not_searched_below_and_each_is_listed_once(self):
        make_dump(self.tree / 'one')
        make_dump(self.tree / 'one' / 'inner' / 'nested')       # below a dump: not listed
        out = self.find(env_roots=[self.tree, self.tree])   # the same root twice
        self.assertEqual([Path(c['path']).name for c in out['candidates']], ['one'])

    def test_the_time_limit_stops_the_search(self):
        make_dump(self.tree / 'one')
        out = self.find(self.tree, extra=['-TimeLimitSeconds', '0'])   # no time at all: stops before looking
        self.assertTrue(out['timed_out'])
        self.assertEqual(out['candidates'], [])
        self.assertFalse(self.find(self.tree)['timed_out'])

    def test_hashing_past_the_budget_gives_an_unverified_candidate(self):
        make_dump(self.tree / 'us')
        make_dump(self.tree / 'eu', sfo=make_sfo(title_id='CUSA99999'))
        out = self.find(self.tree, extra=['-VerifyBudgetSeconds', '0'])
        by = {Path(c['path']).name: c for c in out['candidates']}
        self.assertIsNone(by['us']['supported'])
        self.assertEqual(by['us']['reason'], 'not verified (time limit)')
        self.assertFalse(by['eu']['supported'])             # a wrong title needs no hash
        self.assertEqual([Path(c['path']).name for c in out['candidates']], ['us', 'eu'])   # unverified before unsupported

    @unittest.skipUnless(os.name == 'nt', 'a file opened without sharing is a Windows way to make it unreadable')
    def test_an_unreadable_eboot_is_unsupported_and_the_others_still_print(self):
        import ctypes
        make_dump(self.tree / 'locked')
        make_dump(self.tree / 'ok')
        k32 = ctypes.windll.kernel32
        k32.CreateFileW.restype = ctypes.c_void_p
        h = k32.CreateFileW(str(self.tree / 'locked' / 'eboot.bin'), 0x80000000, 0, None, 3, 0, None)   # read, no sharing
        self.assertNotEqual(h, ctypes.c_void_p(-1).value)
        try:
            out = self.find(self.tree)
        finally:
            k32.CloseHandle(ctypes.c_void_p(h))
        by = {Path(c['path']).name: c for c in out['candidates']}
        self.assertEqual(set(by), {'locked', 'ok'})
        self.assertTrue(by['ok']['supported'])
        self.assertFalse(by['locked']['supported'])
        self.assertIn('unreadable', by['locked']['reason'])

    def test_a_missing_root_is_skipped_and_nothing_found_is_an_empty_list(self):
        out = self.find(self.tree / 'nowhere')
        self.assertEqual((out['candidates'], out['searched'], out['timed_out']), ([], [], False))

    def split(self, title, update_name='-UPDATE', update_packages=False):
        base = make_dump(self.tree / 'games' / title, eboot=b'older build', sfo=make_sfo(title_id=title, version='01.01', app_ver='01.00', category='gd'))
        upd = make_dump(self.tree / 'games' / (title + update_name), sfo=make_sfo(title_id=title, version='01.00', app_ver='01.33', category='gp'),
                        packages=update_packages)
        return base, upd

    def test_a_split_dump_is_one_supported_candidate_for_both_regions(self):
        for title in ('CUSA00219', 'CUSA00568'):
            for packages in (False, True):
                with self.subTest(title=title, update_has_packages=packages):
                    shutil.rmtree(self.tree / 'games', ignore_errors=True)
                    base, _ = self.split(title, update_packages=packages)
                    out = self.find(self.tree)
                    self.assertEqual(len(out['candidates']), 1, out)
                    c = out['candidates'][0]
                    self.assertEqual((c['title_id'], c['version'], c['supported'], c['reason']), (title, '01.33', True, ''))
                    self.assertEqual(Path(c['path']).name, title)   # the base: the folder the emulator is pointed at

    def test_a_split_dump_whose_eboot_has_the_elf_size_but_another_hash_is_not_supported(self):
        from test_tester_mode import ELF
        bad = bytearray(ELF)
        bad[-1] ^= 0xFF
        base, upd = self.split('CUSA00568')
        (upd / 'eboot.bin').write_bytes(bytes(bad))
        out = self.find(self.tree)
        self.assertEqual(len(out['candidates']), 1, out)
        self.assertFalse(out['candidates'][0]['supported'], out)

    def test_a_split_dump_whose_update_is_not_named_for_the_emulator_is_supported_with_the_rename(self):
        self.split('CUSA00568', update_name='_patch_folder')
        c = self.find(self.tree)['candidates'][0]
        self.assertTrue(c['supported'])
        self.assertIn("Rename the update folder 'CUSA00568_patch_folder' to 'CUSA00568-UPDATE'", c['reason'])


    def test_the_tester_setup_script_delegates_with_find_game(self):
        make_dump(self.tree / 'dump')
        env = self.layout.env(D1_FIND_GAME_ROOTS=str(self.tree))
        proc = pwsh(['-File', str(SETUP), '-FindGame', '-Json'], env)
        self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)
        out = json.loads(proc.stdout)
        self.assertEqual(sorted(out), ['candidates', 'searched', 'timed_out'])
        self.assertEqual(len(out['candidates']), 1)
        self.assertEqual(sorted(out['candidates'][0]), ['path', 'reason', 'region', 'supported', 'title_id', 'version'])

    def test_readable_output_names_the_verdict(self):
        make_dump(self.tree / 'us')
        proc = pwsh(['-File', str(FIND), '-SearchRoot', str(self.tree)], self.layout.env())
        self.assertEqual(proc.returncode, 0, proc.stderr)
        self.assertIn('supported', proc.stdout)
        self.assertIn('CUSA00219', proc.stdout)


if __name__ == '__main__':
    unittest.main()

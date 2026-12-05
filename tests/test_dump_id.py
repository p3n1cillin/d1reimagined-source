# SPDX-License-Identifier: GPL-2.0-or-later
"""d1-dump-id.ps1 (offline): a synthetic param.sfo, SELF and registry; no game data.

Covers the verdicts (same build, same label with a different binary, different build), the refusal of an
encrypted eboot, a plain ELF, the parent-folder form, and that the output holds no absolute path.
"""
import hashlib
import json
import os
from pathlib import Path
import shutil
import struct
import subprocess
import sys
import tempfile
import unittest

REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO / 'tests'))
from test_tester_mode import make_elf, make_self  # noqa: E402

PWSH = shutil.which('pwsh')
TOOL = REPO / 'tools' / 'ps4_setup' / 'd1-dump-id.ps1'
LABEL = b'56578.17.04.12.1251.evil'


def sha(b):
    return hashlib.sha256(b).hexdigest()


def elf_with(label, fill=b'A'):
    e = bytearray(make_elf(fill))
    e[0x1000:0x1030] = label.ljust(0x30, b'\x00')   # a string ends at a NUL, as in the game
    e[0x1028:0x1030] = fill * 8
    return bytes(e)


def make_sfo(entries):
    """A param.sfo: text entries as (key, value) and int entries as (key, int)."""
    keys = b''
    data = b''
    rows = b''
    for k, v in entries:
        kb = k.encode() + b'\0'
        if isinstance(v, int):
            val, fmt, ln = struct.pack('<I', v), 0x0404, 4
        else:
            val, fmt = v.encode() + b'\0', 0x0204
            ln = len(val)
        rows += struct.pack('<HHIII', len(keys), fmt, ln, len(val), len(data))
        keys += kb
        data += val
    kt = 20 + len(rows)
    dt = kt + len(keys)
    return b'\0PSF' + struct.pack('<IIII', 0x101, kt, dt, len(entries)) + rows + keys + data


SFO = make_sfo([('APP_VER', '01.00'), ('CATEGORY', 'gd'), ('CONTENT_ID', 'EP0002-CUSA00568_00-DESTINYTHEGAME01'),
                ('TITLE', 'Destiny'), ('TITLE_ID', 'CUSA00568'), ('VERSION', '01.33')])


class DumpId(unittest.TestCase):
    def setUp(self):
        if not PWSH:
            self.skipTest('pwsh not found')
        self._tmp = tempfile.TemporaryDirectory()
        self.tmp = Path(self._tmp.name)
        self.addCleanup(self._tmp.cleanup)

    def dump(self, eboot, nest=False, sfo=SFO, names=('CUSA00568',)):
        self.n = getattr(self, 'n', 0) + 1
        parent = self.tmp / f'my private dump {self.n}'
        for name in (names if nest else ('',)):
            d = parent / name
            (d / 'sce_sys').mkdir(parents=True)
            (d / 'packages').mkdir()
            (d / 'eboot.bin').write_bytes(eboot)
            (d / 'sce_sys' / 'param.sfo').write_bytes(sfo)
            (d / 'packages' / 'a.pkg').write_bytes(b'x' * 10)
            (d / 'packages' / 'b.pkg').write_bytes(b'y' * 5)
        return parent

    def registry(self, elf):
        p = self.tmp / 'builds.json'
        p.write_text(json.dumps({'default': 'b', 'builds': {'b': {
            'build_label': LABEL.decode(), 'eboot_sha256': sha(elf), 'eboot_bytes': len(elf),
            'launch_sha256': sha(make_self(elf)), 'launch_bytes': len(make_self(elf))}}}))
        return p

    def run_tool(self, dump, reg, *extra):
        return subprocess.run([PWSH, '-NoProfile', '-NonInteractive', '-File', str(TOOL), '-Dump', str(dump), '-Registry', str(reg), *extra],
                              capture_output=True, text=True, timeout=300)

    def report(self, eboot, reg_elf, nest=False, **kw):
        r = self.run_tool(self.dump(eboot, nest, **kw), self.registry(reg_elf), '-Json')
        self.assertEqual(r.returncode, 0, r.stderr)
        return json.loads(r.stdout), r

    def test_same_build(self):
        elf = elf_with(LABEL)
        j, _ = self.report(make_self(elf), elf)
        self.assertEqual(j['comparison']['result'], 'same')
        self.assertEqual(j['comparison']['text'], 'same build as the supported US build')
        self.assertEqual(j['elf']['sha256'], sha(elf))
        self.assertEqual(j['elf']['build_labels'], [LABEL.decode()])
        self.assertEqual(len(j['elf']['pt_load']), 3)
        self.assertEqual(j['elf']['pt_load'][0]['offset'], '0x1000')
        self.assertTrue(j['comparison']['eboot_bin_identical_to_pin'])
        self.assertEqual(j['param_sfo']['title_id'], 'CUSA00568')
        self.assertEqual(j['param_sfo']['content_id_publisher'], 'EP0002')
        self.assertEqual(j['param_sfo']['content_id_title'], 'CUSA00568_00')
        self.assertEqual(j['param_sfo']['content_id_label'], 'DESTINYTHEGAME01')
        self.assertEqual(j['param_sfo']['version'], '01.33')
        self.assertEqual(j['param_sfo']['title'], 'Destiny')
        self.assertEqual(j['eboot']['segments'], 4)
        self.assertEqual(j['eboot']['encrypted_segments'], 0)
        self.assertEqual(j['packages'], {'files': 2, 'total_bytes': 15})

    @unittest.skipUnless(sys.platform == 'win32', 'an exclusive file lock is a Windows behaviour')
    def test_unreadable_files_give_fixed_words_never_a_path(self):
        import msvcrt
        elf = elf_with(LABEL)
        reg = self.registry(elf)
        d = self.dump(make_self(elf))
        # eboot.bin locked by another program: a clean refusal, no .NET message, no path.
        with open(d / 'eboot.bin', 'rb') as f:
            msvcrt.locking(f.fileno(), msvcrt.LK_NBRLCK, 1)
            try:
                r = self.run_tool(d, reg, '-Json')
            finally:
                f.seek(0)
                msvcrt.locking(f.fileno(), msvcrt.LK_UNLCK, 1)
        self.assertEqual(r.returncode, 1)
        self.assertIn('eboot.bin could not be read', r.stderr)
        self.assertNotIn(str(self.tmp), r.stderr + r.stdout)
        # param.sfo locked: the report goes on, with the "unreadable" note.
        with open(d / 'sce_sys' / 'param.sfo', 'rb') as f:
            msvcrt.locking(f.fileno(), msvcrt.LK_NBRLCK, 1)
            try:
                r = self.run_tool(d, reg, '-Json')
            finally:
                f.seek(0)
                msvcrt.locking(f.fileno(), msvcrt.LK_UNLCK, 1)
        self.assertEqual(r.returncode, 0, r.stderr)
        j = json.loads(r.stdout)
        self.assertIsNone(j['param_sfo'])
        self.assertIn('param.sfo unreadable', j['param_sfo_note'])
        self.assertNotIn(str(self.tmp), r.stderr + r.stdout)

    def test_format_characters_are_stripped(self):
        elf = elf_with(LABEL)
        sfo = make_sfo([('TITLE', 'Des‮tiny​'), ('TITLE_ID', 'CUSA00568'), ('VERSION', '01.33')])
        j, _ = self.report(make_self(elf), elf, sfo=sfo)
        self.assertEqual(j['param_sfo']['title'], 'Destiny')

    def test_parent_folder_and_readable_output(self):
        elf = elf_with(LABEL)
        parent = self.dump(make_self(elf), nest=True)
        r = self.run_tool(parent, self.registry(elf))
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn('same build as the supported US build', r.stdout)
        self.assertIn('<dump>', r.stdout)
        self.assertIn('2 files, 15 bytes', r.stdout)

    def split(self, base_elf, update_elf, update_name='-UPDATE'):
        """A parent holding CUSA00568 (base, category gd, VERSION 01.01) and an update folder (category gp, APP_VER 01.33)."""
        parent = self.tmp / 'split dump'
        base_sfo = make_sfo([('APP_VER', '01.00'), ('CATEGORY', 'gd'), ('CONTENT_ID', 'EP0002-CUSA00568_00-DESTINYTHEGAME01'),
                             ('TITLE_ID', 'CUSA00568'), ('VERSION', '01.01')])
        upd_sfo = make_sfo([('APP_VER', '01.33'), ('CATEGORY', 'gp'), ('CONTENT_ID', 'EP0002-CUSA00568_00-DESTINYTHEGAME01'),
                            ('TITLE_ID', 'CUSA00568'), ('VERSION', '01.00')])
        for name, elf, sfo in (('CUSA00568', base_elf, base_sfo), ('CUSA00568' + update_name, update_elf, upd_sfo)):
            (parent / name / 'sce_sys').mkdir(parents=True)
            (parent / name / 'eboot.bin').write_bytes(make_self(elf))
            (parent / name / 'sce_sys' / 'param.sfo').write_bytes(sfo)
        return parent

    def test_base_and_update_get_a_combined_verdict(self):
        old, new = elf_with(b'41375.14.07.03.1501.live', b'B'), elf_with(LABEL)
        for folder in ('', 'CUSA00568', 'CUSA00568-UPDATE'):
            parent = self.split(old, new)
            r = self.run_tool(parent / folder if folder else parent, self.registry(new), '-Json')
            self.assertEqual(r.returncode, 0, r.stderr)
            j = json.loads(r.stdout)
            self.assertEqual(j['pair']['text'], 'base build 41375.14.07.03.1501.live + update build %s: the update is the supported build' % LABEL.decode())
            self.assertTrue(j['pair']['update_is_supported_build'])
            self.assertTrue(j['pair']['named_for_the_emulator'])
            self.assertNotIn('fix', j['pair'])
            self.assertNotIn(str(self.tmp), r.stdout)
            shutil.rmtree(parent)

    def test_a_pair_whose_update_is_not_the_supported_build_says_so(self):
        old, new = elf_with(b'41375.14.07.03.1501.live', b'B'), elf_with(LABEL)
        parent = self.split(old, old, update_name='-x')
        r = self.run_tool(parent, self.registry(new))
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn('the update is not the supported build', r.stdout)
        self.assertIn("pair fix:   Rename the update folder 'CUSA00568-x' to 'CUSA00568-UPDATE'", r.stdout)

    def test_a_merged_dump_has_no_pair_line(self):
        elf = elf_with(LABEL)
        j, r = self.report(make_self(elf), elf)
        self.assertNotIn('pair', j)

    def test_same_label_different_binary(self):
        j, _ = self.report(make_self(elf_with(LABEL, b'B')), elf_with(LABEL, b'A'))
        self.assertEqual(j['comparison']['result'], 'same-label')
        self.assertEqual(j['comparison']['text'], 'same build label, different binary')

    def test_different_build(self):
        j, _ = self.report(make_self(elf_with(b'12345.16.01.01.0101.evil')), elf_with(LABEL))
        self.assertEqual(j['comparison']['result'], 'different')
        self.assertEqual(j['comparison']['text'], 'different build')
        self.assertEqual(j['elf']['build_labels'], ['12345.16.01.01.0101.evil'])

    def test_encrypted_and_compressed_are_refused(self):
        elf = elf_with(LABEL)
        for flags, key in ((0x2, 'encrypted_segments'), (0x8, 'compressed_segments')):
            with self.subTest(key):
                j, _ = self.report(make_self(elf, flags), elf)
                self.assertIsNone(j['elf'])
                self.assertIn('cannot compare', j['elf_note'])
                self.assertEqual(j['eboot'][key], 2)
                self.assertEqual(j['comparison']['result'], 'unknown')
                self.assertIn('cannot compare', j['comparison']['text'])

    def test_plain_elf_eboot(self):
        elf = elf_with(LABEL)
        j, _ = self.report(elf, elf)
        self.assertFalse(j['eboot']['self_magic_ok'])
        self.assertEqual(j['comparison']['result'], 'same')

    def test_no_eboot_is_an_error(self):
        r = self.run_tool(self.tmp, self.registry(elf_with(LABEL)))
        self.assertEqual(r.returncode, 1)
        self.assertIn('no eboot.bin', r.stderr)

    def test_output_has_no_absolute_paths(self):
        elf = elf_with(LABEL)
        parent = self.dump(make_self(elf), nest=True)
        for extra in ((), ('-Json',)):
            r = self.run_tool(parent, self.registry(elf), *extra)
            out = r.stdout + r.stderr
            for bad in (str(self.tmp), str(parent), 'my private dump', str(REPO), os.path.expanduser('~')):
                self.assertNotIn(bad, out)
                self.assertNotIn(bad.replace('\\', '/'), out)
            self.assertNotRegex(out, r'[A-Za-z]:[\\/]')

    def test_malformed_sfo_never_throws(self):
        elf = elf_with(LABEL)
        hdr = b'\0PSF' + struct.pack('<IIII', 0x101, 0, 0, 0)

        def one(fmt, ln, doff, key_off=0, kt=36, dt=40, n=1, tail=b'K\0\0\0'):
            row = struct.pack('<HHIII', key_off, fmt, ln, ln, doff)
            return b'\0PSF' + struct.pack('<IIII', 0x101, kt, dt, n) + row + tail
        cases = {
            'empty': b'', 'magic only': b'\0PSF', 'header only': hdr[:19],
            'huge count': b'\0PSF' + struct.pack('<IIII', 0x101, 20, 20, 0xFFFFFFFF),
            'int too short': one(0x0404, 2, 0), 'int at eof': one(0x0404, 4, 4),
            'data offset near 2^32': one(0x0204, 8, 0xFFFFFFF0), 'length near 2^32': one(0x0204, 0xFFFFFFFF, 0),
            'key offset past end': one(0x0204, 4, 0, key_off=0xFFFF), 'tables near 2^32': one(0x0204, 4, 0, kt=0xFFFFFFF0, dt=0xFFFFFFF0),
        }
        for name, sfo in cases.items():
            with self.subTest(name):
                j, _ = self.report(make_self(elf), elf, sfo=sfo)
                self.assertEqual(j['comparison']['result'], 'same')
                if j['param_sfo'] is None:
                    self.assertIn('param.sfo unreadable', j['param_sfo_note'])

    def test_sfo_top_bit_ints_and_text_cleaning(self):
        elf = elf_with(LABEL)
        sfo = make_sfo([('CONTENT_ID', 'EP0002-CUSA00568_00-lower case label'), ('TITLE', 'A\x07B\x1b[31m' + 'x' * 100),
                        ('TITLE_ID', 'CUSA00568'), ('VERSION', 0xFFFFFFFF), ('APP_VER', 0x80000000)])
        j, r = self.report(make_self(elf), elf, sfo=sfo)
        p = j['param_sfo']
        self.assertEqual(p['title'], 'AB[31m' + 'x' * (64 - 6))
        self.assertNotRegex(r.stdout, r'[\x00-\x08\x0b-\x1f]')
        self.assertEqual(p['version'], '4294967295')
        self.assertIn(p['content_id_label'], ('(unusual)', None))

    def test_elf_headers_never_throw(self):
        for name, off in (('top bit', 1 << 63), ('max', (1 << 64) - 1), ('past end', 1 << 40)):
            with self.subTest(name):
                e = bytearray(elf_with(LABEL))
                e[0x20:0x28] = off.to_bytes(8, 'little')
                j, _ = self.report(bytes(e), bytes(e))
                self.assertEqual(j['elf']['note'], 'ELF program headers unreadable')
                self.assertEqual(j['elf']['pt_load'], [])
                self.assertEqual(j['comparison']['result'], 'same')

    def test_label_must_end_at_a_word_boundary(self):
        for tail in (b'ABCDEFGHIJKLMNOPQRST', b'0' * 17):
            with self.subTest(tail):
                e = bytearray(elf_with(LABEL))
                e[0x1000:0x1030] = (LABEL + tail).ljust(0x30, b'\0')[:0x30]
                j, _ = self.report(make_self(bytes(e)), elf_with(LABEL))
                self.assertEqual(j['elf']['build_labels'], [])
                self.assertEqual(j['comparison']['result'], 'different')

    def test_at_most_eight_labels(self):
        e = bytearray(elf_with(LABEL))
        e[0x2000:0x2020] = bytes(0x20)
        text = b'\0'.join(b'56578.17.04.12.1251.l%02d' % i for i in range(12))
        e += b'\0' + text + b'\0'
        elf = bytes(e)
        j, _ = self.report(elf, elf)
        self.assertEqual(len(j['elf']['build_labels']), 8)

    def test_two_cusa_folders_say_which_was_used(self):
        elf = elf_with(LABEL)
        parent = self.dump(make_self(elf), nest=True, names=('CUSA00700', 'CUSA00568'))
        r = self.run_tool(parent, self.registry(elf), '-Json')
        j = json.loads(r.stdout)
        self.assertEqual(j['folder_used'], 'CUSA00568')
        self.assertEqual(j['folder_note'], '1 more found: run again with -Dump <that folder>')
        r = self.run_tool(parent, self.registry(elf))
        self.assertIn('CUSA00568', r.stdout)
        self.assertIn('1 more found', r.stdout)

    def test_malformed_self_gets_a_plain_message(self):
        elf = elf_with(LABEL)
        bad = bytearray(make_self(elf))
        bad[0x18:0x1A] = (200).to_bytes(2, 'little')   # segment count that runs past the ELF header
        j, r = self.report(bytes(bad), elf)
        self.assertIsNone(j['elf'])
        self.assertEqual(j['elf_note'], 'could not unwrap eboot.bin (malformed SELF)')
        self.assertNotIn('Exception', r.stdout)

    def test_zero_byte_eboot(self):
        j, _ = self.report(b'', elf_with(LABEL))
        self.assertIsNone(j['elf'])
        self.assertEqual(j['eboot']['bytes'], 0)
        self.assertEqual(j['comparison']['result'], 'unknown')

    def test_refusal_wording_does_not_tell_anyone_to_decrypt(self):
        j, _ = self.report(make_self(elf_with(LABEL), 0x2), elf_with(LABEL))
        self.assertEqual(j['elf_note'], 'eboot.bin is encrypted or compressed; this tool does not decrypt anything and cannot compare it')

    def test_script_is_read_only(self):
        body = TOOL.read_text(encoding='utf-8')
        for verb in ('Set-Content', 'New-Item', 'Remove-Item', 'Out-File', 'Move-Item', 'Copy-Item', 'WriteAll', 'Invoke-WebRequest', 'Invoke-RestMethod'):
            self.assertNotIn(verb, body)


if __name__ == '__main__':
    unittest.main()

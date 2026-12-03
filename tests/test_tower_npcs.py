# SPDX-License-Identifier: GPL-2.0-or-later
# Synthetic inputs only: the record values, groups and bundle tags below are made up for the tests,
# not game values.
import importlib.util
import tempfile
import unittest
from pathlib import Path

TOOL = Path(__file__).parents[1] / 'tools/ps4_setup/d1-tower-npcs.py'
SPEC = importlib.util.spec_from_file_location('tower_npcs', TOOL)
M = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(M)

TAIL = '0x808022A5 ffff00aa'
HAND = f'''# header
0x8d3f1166 0x1 0 1 1 {TAIL}
0x8d3f1166 0x1 1 1 1 {TAIL}
0x8d3f1166 0x6 0 1 0
'''
TABLE = '''# GENERATED
bundle_tag\tgroup\tlookup_bubble\tclients
0x80c7a31a\t0x8CC31436\t5\t1:0:10 1:1:10 12:0:11
0x80c7a2ee\t0x19d43443\t6\t1:0:10
0x11111111\t0x22222222\t7\t1:0:10
'''
WT = '0\tcity_tower_default1\t0x40aebf90\tsensor-clients-city_tower_default1-squads.txt\t0\n'


class TowerNpcs(unittest.TestCase):
    def test_build(self):
        lines, added, squads = M.build(HAND.split('\n')[:-1], TABLE.split('\n')[:-1])
        self.assertEqual((added, squads), (4, 3))
        self.assertIn(f'0x8cc31436 0x1 0 1 0 {TAIL}', lines)
        self.assertIn('0x8cc31436 0xc 0 1 1', lines)
        self.assertNotIn('0x22222222', ' '.join(lines))
        self.assertEqual(sum('DIAGNOSTIC STAND-IN' in l for l in lines), 2)

    def test_existing_not_duplicated(self):
        hand = HAND.split('\n')[:-1] + ['0x8cc31436 0x1 0 1 0']
        _, added, _ = M.build(hand, TABLE.split('\n')[:-1], ['0x80c7a31a'])
        self.assertEqual(added, 2)

    def test_no_tail(self):
        with self.assertRaises(ValueError):
            M.build(['0x8d3f1166 0x6 0 1 0'], [])

    def test_bad_record(self):
        with self.assertRaises(ValueError):
            M.build(HAND.split('\n')[:-1], ['0x80c7a31a\t0x1\t5\t1:0:1'])

    def test_cli(self):
        with tempfile.TemporaryDirectory() as d:
            d = Path(d)
            fx = d / 'fx'
            (fx / 'mission').mkdir(parents=True)
            (fx / 'worlds').mkdir()
            (fx / M.HAND).write_text(HAND, newline='')
            (fx / M.TABLE).write_text(TABLE, newline='')
            (fx / M.WORLD_TABLE).write_text(WT, newline='')
            out = d / 'o' / 'all.txt'
            wt = d / 'o' / 'wt.txt'
            self.assertEqual(M.main(['--fixtures', str(fx), '--out', str(out), '--world-table', str(wt)]), 0)
            self.assertTrue(out.read_text().startswith(HAND))
            self.assertEqual(wt.read_text(), WT.replace('sensor-clients-city_tower_default1-squads.txt', 'all.txt'))


if __name__ == '__main__':
    unittest.main()

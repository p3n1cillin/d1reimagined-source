# SPDX-License-Identifier: GPL-2.0-or-later
"""tools/ps4_setup/d1-mission-objects.py on synthetic bundle exports and synthetic tag bytes: no game is read."""
import importlib.util
import json
import struct
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('mission_objects_under_test', ROOT / 'tools/ps4_setup/d1-mission-objects.py')
M = importlib.util.module_from_spec(spec)
sys.modules['mission_objects_under_test'] = M
spec.loader.exec_module(M)

G = 0x11223344                      # a made-up bundle (group) hash
BUNDLE_TAG = 0x80801000


def key_at(buf, off, g, k, i, name=None, name_at=0x300):
    """A (group, kind, index) key at off, with a relative name pointer 8 bytes before it when a name is given."""
    struct.pack_into('<IHH', buf, off, g, k, i)
    if name:
        struct.pack_into('<q', buf, off - 8, name_at - (off - 8))
        buf[name_at:name_at + len(name) + 1] = name.encode() + b'\0'


def blank():
    return bytearray(0x400)


def volume_tag(i, name, lo, hi):
    b = blank()
    key_at(b, 0x20, G, 0x3A, i, name)
    struct.pack_into('<8f', b, 0x20 + M.BOX_OFFSET, *lo, 1.0, *hi, 1.0)
    return bytes(b)


def nav_tag(entries):
    """entries: [(index, name, (x, y, z))]; 48-byte records after the key directory."""
    b = blank()
    for n, (i, name, pos) in enumerate(entries):
        key_at(b, 0x20 + 0x20 * n, G, 0x2C, i, name, 0x300 + 0x40 * n)
    for n, (i, name, pos) in enumerate(entries):
        struct.pack_into('<4f', b, 0x100 + 48 * n, *pos, 1.0)
    return bytes(b)


def trigger_tag(trig, vol):
    b = blank()
    key_at(b, 0x20, G, 0x1D, trig)
    key_at(b, 0x120, G, 0x3A, vol)
    return bytes(b)


ROWS = [
    {'name': 'm.p1.obj_a._player_objective', 'typeId': 0x20},      # 0
    {'name': 'm.p1.obj_a._player_trigger', 'typeId': 0x1D},        # 1
    {'name': 'm.p1.obj_a._nav_point', 'typeId': 0x2C},             # 2
    {'name': 'm.p1.tv_other', 'typeId': 0x3A},                     # 3  (not obj_a's)
    {'name': 'm.p1.tv_obj_a', 'typeId': 0x3A},                     # 4  (sibling by tv_ + local name)
    {'name': 'm.p1.obj_b._player_objective', 'typeId': 0x20},      # 5  nothing else
    {'name': 'm.p1.pt_x', 'typeId': 0x1D},                         # 6  another trigger of the phase
]
EXPORT = {'build': 'synthetic', 'bundles': [{'bundle': 5, 'rows': [], 'tag': 1},
                                           {'bundle': G, 'rows': ROWS, 'tag': BUNDLE_TAG}]}


def tags():
    return {0x80801001: volume_tag(3, 'm.p1.tv_other', (0, 0, 0), (2, 2, 2)),
            0x80801002: volume_tag(4, 'm.p1.tv_obj_a', (10.0, -20.0, 5.0), (30.0, -10.0, 9.0)),
            0x80801003: nav_tag([(2, 'm.p1.obj_a._nav_point', (12.5, -14.25, 6.0))]),
            0x80801004: trigger_tag(1, 4)}


class Decode(unittest.TestCase):
    def test_box_is_centre_and_half_extent_whatever_the_corner_order(self):
        d = volume_tag(4, 'v', (30.0, -10.0, 9.0), (10.0, -20.0, 5.0))
        o = [x for x in M.scan(d, {G}) if x[2] == 0x3A][0][0]
        self.assertEqual(M.aabb(d, o), ([20.0, -15.0, 7.0], [10.0, 5.0, 2.0]))

    def test_degenerate_or_implausible_boxes_are_rejected(self):
        self.assertIsNone(M.aabb(volume_tag(4, 'v', (1, 1, 1), (1, 1, 1)), 0x20))
        self.assertIsNone(M.aabb(volume_tag(4, 'v', (0, 0, 0), (1e7, 1, 1)), 0x20))
        self.assertIsNone(M.aabb(bytes(0x40), 0x20))

    def test_scan_reads_keys_and_names(self):
        ks = M.scan(volume_tag(4, 'm.p1.tv_obj_a', (0, 0, 0), (2, 2, 2)), {G})
        self.assertEqual([(g, k, i, n) for _, g, k, i, n in ks], [(G, 0x3A, 4, 'm.p1.tv_obj_a')])
        self.assertEqual(M.scan(volume_tag(4, 'v', (0, 0, 0), (2, 2, 2)), {0x99}), [])

    def test_nav_records(self):
        d = nav_tag([(2, 'a.b', (1.5, 2.5, 3.5)), (9, 'c.d', (-4.0, 5.0, 6.0))])
        self.assertEqual(M.nav_positions(d, 2, 0x48), [[1.5, 2.5, 3.5], [-4.0, 5.0, 6.0]])
        self.assertIsNone(M.nav_positions(bytes(0x200), 1, 0x48))

    def test_keys(self):
        keys = M.collect_keys(tags(), {G})
        self.assertEqual(keys[(G, 0x3A, 4)]['box'], ([20.0, -15.0, 7.0], [10.0, 5.0, 2.0]))
        self.assertEqual(keys[(G, 0x2C, 2)]['nav_pos'], [12.5, -14.25, 6.0])
        self.assertEqual(keys[(G, 0x1D, 1)]['bound_volume'], 4)
        self.assertEqual(keys[(G, 0x3A, 3)]['tag_name'], 'm.p1.tv_other')


class Entries(unittest.TestCase):
    def test_row_tags_follow_the_bundle_tag_to_the_next_one(self):
        cls = [M.BUNDLE_CLASS, M.BUNDLE_CLASS, 7, M.ROW_CLASS, M.ROW_CLASS, 7, M.BUNDLE_CLASS, M.ROW_CLASS]
        table_of = lambda pid: cls if pid == 0x80 else None     # noqa: E731
        base = 0x80800000 + 0x80 * 0x2000
        self.assertEqual(M.row_tags_for(table_of, base), [base + 3, base + 4])
        self.assertEqual(M.row_tags_for(table_of, 0x80800000), [])


class Tables(unittest.TestCase):
    def setUp(self):
        self.rbg = M.rows_by_group_of(EXPORT)
        self.keys = M.collect_keys(tags(), {G})

    def test_only_bundles_with_rows(self):
        self.assertEqual(list(self.rbg), [G])

    def test_objective_links(self):
        obj = M.make_objectives(self.rbg, self.keys)
        self.assertEqual(sorted(obj), ['0x%08x/0' % G, '0x%08x/5' % G])
        a = obj['0x%08x/0' % G]
        self.assertEqual((a['trigger_rows'], a['nav_row'], a['volume_rows']), ([1], 2, [4]))
        self.assertEqual(a['volume_boxes'], [([20.0, -15.0, 7.0], [10.0, 5.0, 2.0])])
        self.assertEqual(a['nav_pos'], [12.5, -14.25, 6.0])
        self.assertEqual(a['trigger_volumes_bound_in_content'], {1: 4})
        self.assertEqual([p['row'] for p in a['phase_triggers']], [6])
        b = obj['0x%08x/5' % G]
        self.assertEqual((b['volume_rows'], b['nav_row'], b['nav_pos'], b['volume_boxes']), ([], None, None, []))

    def test_tsv_columns_and_name_check(self):
        tsv, summary = M.make_tables(self.rbg, self.keys)
        lines = tsv[G].splitlines()
        self.assertEqual(len(lines), len(ROWS) + 1)
        row4 = lines[1 + 4].split('\t')
        self.assertEqual(row4[:5], ['0x%08x' % G, '0x3a', '4', 'm.p1.tv_obj_a', 'trigger_volume'])
        self.assertEqual(row4[6], 'ok')
        self.assertEqual(summary['0x%08x' % G], {'rows': 7, 'name_mismatch_vs_content_tags': 0})
        keys = M.collect_keys({0x80801002: volume_tag(4, 'renamed', (0, 0, 0), (2, 2, 2))}, {G})
        self.assertEqual(M.make_tables(self.rbg, keys)[1]['0x%08x' % G]['name_mismatch_vs_content_tags'], 1)

    def test_build_world_writes_tables_and_objectives(self):
        with tempfile.TemporaryDirectory() as d:
            d = Path(d)
            (d / 'b').mkdir()
            (d / 'b' / 'w.json').write_text(json.dumps(EXPORT), encoding='utf-8')
            cache = d / 'cache'
            cache.mkdir()
            for t, body in tags().items():
                (cache / ('%08X_synthetic.bin' % t)).write_bytes(body)
            real = (M.row_tags_for, M.unpack)
            M.row_tags_for = lambda table_of, bt: sorted(tags())
            M.unpack = lambda *a: 0
            try:
                summary, path = M.build_world('w', str(d / 'b'), str(d / 'out'), str(cache), d)
            finally:
                M.row_tags_for, M.unpack = real
            out = json.loads(Path(path).read_text(encoding='utf-8'))
            self.assertEqual(out['0x%08x/0' % G]['nav_pos'], [12.5, -14.25, 6.0])
            self.assertTrue((d / 'out' / 'tables' / ('w__0x%08x.tsv' % G)).is_file())
            self.assertEqual(summary['0x%08x' % G]['rows'], 7)

    def test_no_static_gives_names_only(self):
        with tempfile.TemporaryDirectory() as d:
            d = Path(d)
            (d / 'w.json').write_text(json.dumps(EXPORT), encoding='utf-8')
            _, path = M.build_world('w', str(d), str(d / 'out'), str(d / 'c'), d, static=False)
            a = json.loads(Path(path).read_text(encoding='utf-8'))['0x%08x/0' % G]
            self.assertEqual((a['volume_rows'], a['volume_boxes']), ([4], [None]))   # the sibling by name, no geometry
            self.assertFalse((d / 'c').exists())


if __name__ == '__main__':
    unittest.main()

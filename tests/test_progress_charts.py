# SPDX-License-Identifier: GPL-2.0-or-later
"""docs/PROGRESS.md and docs/progress/*.svg must match the coverage register (tools/progress/d1-progress.py)."""
import collections
import importlib.util
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SVG_DIR = ROOT / "docs" / "progress"
SVGS = ["overall", "by-kind", "block-map", "systems", "history"]
NS = "{http://www.w3.org/2000/svg}"

_spec = importlib.util.spec_from_file_location("d1_progress", ROOT / "tools" / "progress" / "d1-progress.py")
prog = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(prog)


class ProgressCharts(unittest.TestCase):
    def setUp(self):
        _, self.acts, self.syss = prog.load_register()

    def test_outputs_are_current(self):
        stale = [p.name for p, data in prog.generate().items()
                 if not p.exists() or p.read_bytes().replace(b"\r\n", b"\n") != data]
        self.assertEqual(stale, [], "run: python tools/progress/d1-progress.py")

    def test_last_history_row_equals_current_counts(self):
        rows = prog.load_history()
        self.assertTrue(rows)
        self.assertEqual(prog.hist_counts(rows[-1]), prog.counts_row(self.acts, self.syss),
                         "run: python tools/progress/d1-progress.py --record --source '#PR'")

    def test_svgs_parse_and_are_labelled(self):
        for name in SVGS:
            root = ET.parse(SVG_DIR / (name + ".svg")).getroot()
            self.assertEqual(root.get("role"), "img", name)
            self.assertTrue(root.get("aria-label"), name)
            self.assertIsNotNone(root.find(NS + "title"), name)
            self.assertIsNotNone(root.find(NS + "desc"), name)

    def test_block_map_matches_register(self):
        root = ET.parse(SVG_DIR / "block-map.svg").getroot()
        rects = [e for e in root.iter(NS + "rect") if e.get("data-state")]
        self.assertEqual(len(rects), len(self.acts))
        self.assertEqual(collections.Counter(e.get("data-state") for e in rects),
                         collections.Counter(r["state"] for r in self.acts))
        self.assertEqual(sorted(e.get("data-id") for e in rects), sorted(r["id"] for r in self.acts))

    def test_systems_tile_count(self):
        root = ET.parse(SVG_DIR / "systems.svg").getroot()
        tiles = [e for e in root.iter(NS + "rect") if e.get("width") == "280"]
        self.assertEqual(len(tiles), len(self.syss))


if __name__ == "__main__":
    unittest.main()

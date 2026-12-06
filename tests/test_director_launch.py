# SPDX-License-Identifier: GPL-2.0-or-later
"""lab/director/director_launch.py: the offline core, on a synthetic manifest written here (CI has no game data)."""
import importlib.util
import io
import json
import os
import sqlite3
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("director_launch", ROOT / "lab/director/director_launch.py")
dl = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(dl)

CAL = ROOT / "lab/director/calibration-56578.json"
TSV = ("# generated\nindex\thash\tname\n0\t0x0000000a\tAlpha\n1\t0x0000000b\tBeta\n2\t0x0000000c\tGamma\n"
       "3\t0x0000000d\tPlaylistOnly\n4\t0x0000000e\tNowhere\n")


def make_db(path):
    db = sqlite3.connect(path)
    for t in ("DestinyDirectorBookDefinition", "DestinyActivityBundleDefinition", "DestinyActivityDefinition"):
        db.execute(f"create table {t} (id integer, json text)")

    def put(t, d):
        db.execute(f"insert into {t} values (0, ?)", (json.dumps(d),))
    node = lambda x, y, b, st: {"nodeDefinitionHash": 1, "positionX": x, "positionY": y,
                                "activityBundleHashes": b, "states": [{"state": s} for s in st]}
    put("DestinyDirectorBookDefinition", {"bookHash": 100, "isOverview": False, "visible": False,
                                           "nodes": [node(0, 0, [], [0]), node(800, 400, [51], [0, 3])]})
    put("DestinyDirectorBookDefinition", {"bookHash": 200, "bookName": "Planet", "nodes": [
        node(100, 100, [50], [3]), node(500, 300, [52], [3])]})
    put("DestinyActivityBundleDefinition", {"bundleHash": 50, "activityHashes": [10]})
    put("DestinyActivityBundleDefinition", {"bundleHash": 51, "activityHashes": [11, 12]})
    put("DestinyActivityBundleDefinition", {"bundleHash": 52, "activityHashes": [13]})
    for h, n, pl in ((10, "Alpha", False), (11, "Beta", False), (12, "Gamma", False), (13, "Play", True),
                     (14, "Play", False), (15, "Nowhere", False)):
        put("DestinyActivityDefinition", {"activityHash": h, "activityName": n, "destinationHash": 7, "isPlaylist": pl})
    db.commit()
    db.close()


class Core(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.manifest = os.path.join(cls.tmp.name, "m.sqlite")
        make_db(cls.manifest)
        cls.tsv = os.path.join(cls.tmp.name, "a.tsv")
        # index 3 is the playlist-linked activity (hash 14 shares its name with playlist 13); 4 is on no node
        Path(cls.tsv).write_text(TSV.replace("0x0000000d", "0x0000000e").replace("0x0000000e\tNowhere", "0x0000000f\tNowhere"),
                                 encoding="utf-8")
        db = dl.open_manifest(cls.manifest)
        cls.books, cls.bundles, cls.acts = dl.load_books(db), dl.load_bundles(db), dl.load_activities(db)
        db.close()
        cls.table = dl.load_index_table(cls.tsv)
        cls.cal = dl.load_calibration(CAL)

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def res(self, i):
        return dl.resolve(self.books, self.bundles, self.acts, self.table, i)

    def test_planet_node_resolves(self):
        r = self.res(0)
        self.assertEqual(r["kind"], "node")
        p = r["chosen"]
        self.assertEqual((p["book"], p["node"]["index"], p["node"]["x"], p["node"]["y"]), (200, 0, 100, 100))
        self.assertFalse(p["overview"])

    def test_overview_is_the_book_without_a_name(self):
        r = self.res(1)
        self.assertTrue(r["chosen"]["overview"])
        self.assertEqual((r["chosen"]["card"], len(r["chosen"]["cards"])), (0, 2))

    def test_stacked_node_marks_the_card_unverified(self):
        steps = dl.plan(self.res(2), self.cal)
        stacked = [s for s in steps if s.get("unverified")]
        self.assertEqual(len(stacked), 1)
        self.assertIn("card 1", stacked[0]["text"])

    def test_playlist_link_and_off_map(self):
        r = self.res(3)
        self.assertEqual(r["kind"], "playlist")
        self.assertIn("launched via playlist", dl.plan(r, self.cal)[0]["text"])
        self.assertEqual(self.res(4)["kind"], "off-map")
        self.assertIn("not on the map", dl.plan(self.res(4), self.cal)[0]["text"])

    def test_shipped_calibration_is_partial_and_sourced(self):
        self.assertIn(self.cal["status"].split(":")[0], ("UNCALIBRATED", "PARTIAL"))
        # Every measured value names where it came from; nothing is filled without a note.
        for name in ("set_destination", "launch"):
            b = self.cal["buttons"][name]
            if b.get("x") is not None:
                self.assertIn("note", b, name)
        for h, pl in self.cal["planets"].items():
            if pl.get("x") is not None:
                self.assertIn("note", pl, h)
        if self.cal["cursor"].get("px_per_ms"):
            self.assertIn("px_per_ms_source", self.cal["cursor"])
        # A book nobody measured stays uncalibrated, and the plan says so.
        steps = dl.plan(self.res(0), self.cal)
        self.assertTrue(any(s.get("uncalibrated") for s in steps))
        self.assertTrue(any("UNCALIBRATED" in s["text"] for s in steps))
        self.assertIsNone(dl.book_transform(self.cal, 200))

    def test_map_pan_shortens_the_move_onto_a_node(self):
        cal = json.loads(json.dumps(self.cal))
        cal["cursor"]["map_pan"] = {"ratio": 0.35}
        step = {"move_to": (1135.0, 540.0), "pans": True}
        dx, dy = dl.move_delta(step, (960, 540), cal)
        self.assertAlmostEqual(dx, 175 / 1.35)
        self.assertEqual(dy, 0)
        # Buttons and planet picks do not pan.
        self.assertEqual(dl.move_delta({"move_to": (1135.0, 540.0)}, (960, 540), cal), (175.0, 0.0))

    def test_cursor_on_open_replaces_the_planet_button_position(self):
        cal = json.loads(json.dumps(self.cal))
        cal["books"]["200"] = {"scale_x": 2.0, "scale_y": 1.0, "offset_x": 50.0, "offset_y": 0.0,
                               "cursor_on_open": {"x": 400, "y": 500}}
        cal["planets"]["200"] = {"x": 10, "y": 10}
        steps = dl.plan(self.res(0), cal)
        planet = [s for s in steps if s["text"].startswith("Choose planet")][0]
        self.assertEqual(dl.cursor_after(planet), (400, 500))
        node = [s for s in steps if s.get("node") == 0][0]
        self.assertTrue(node["pans"])
        # Select returns to orbit with the cursor at its start, so LAUNCH is planned from there, not from the node.
        cal["cursor"]["start"] = {"x": 960, "y": 540}
        node = [s for s in dl.plan(self.res(0), cal) if s.get("node") == 0][0]
        self.assertEqual(dl.cursor_after(node), (960, 540))
        cal["cursor"]["start"] = {"x": None, "y": None}
        node = [s for s in dl.plan(self.res(0), cal) if s.get("node") == 0][0]
        self.assertEqual(dl.cursor_after(node), node["move_to"])

    def test_calibrated_plan_gives_screen_target_and_holds(self):
        cal = json.loads(json.dumps(self.cal))
        cal["books"]["200"] = {"scale_x": 2.0, "scale_y": 1.0, "offset_x": 50.0, "offset_y": 0.0}
        cal["planets"]["200"] = {"x": 10, "y": 10}
        steps = dl.plan(self.res(0), cal)
        node = [s for s in steps if s.get("node") == 0][0]
        self.assertEqual(node["move_to"], (100.0, 100.0))
        self.assertNotIn("UNCALIBRATED", node["text"])

    def test_solve_transform_roundtrip(self):
        tf = (1.5, 0.75, 30.0, -20.0)
        a, b = (100, 200), (700, 650)
        sa, sb = dl.to_screen(tf, *a), dl.to_screen(tf, *b)
        got = dl.solve_transform(a, sa, b, sb)
        for g, w in zip(got, tf):
            self.assertAlmostEqual(g, w)

    def test_solve_rejects_a_degenerate_pair(self):
        with self.assertRaises(ValueError):
            dl.solve_transform((100, 100), (1, 1), (100, 300), (1, 9))

    def test_stick_holds(self):
        holds = dl.stick_holds(450, -100, 1.0, 300)
        self.assertEqual(sum(ms for k, ms in holds if k == "D") + sum(ms for k, ms in holds if k == "D+W"), 450)
        self.assertTrue(all(ms <= 300 for _, ms in holds))
        self.assertEqual(sum(ms for k, ms in holds if "W" in k), 100)
        self.assertEqual(dl.stick_holds(0.4, 0.2, 1.0), [])
        self.assertEqual(dl.stick_holds(-200, 0, 2.0), [("A", 100)])

    def test_state_gate(self):
        self.assertFalse(dl.state_verdict(0)[0])
        self.assertFalse(dl.state_verdict(2)[0])
        self.assertTrue(dl.state_verdict(3)[0])
        self.assertTrue(dl.state_verdict(4)[0])

    def test_cli_dry_run(self):
        buf = io.StringIO()
        with redirect_stdout(buf):
            dl.main(["--manifest", self.manifest, "--activities", self.tsv, "--dry-run", "--index", "0"])
        out = buf.getvalue()
        self.assertIn("book 200 'Planet'", out)
        self.assertIn("canvas (100,100)", out)
        self.assertIn("UNCALIBRATED", out)

    def test_calibrate_writes_only_with_flag(self):
        cal = Path(self.tmp.name) / "cal.json"
        cal.write_text(CAL.read_text(encoding="utf-8"), encoding="utf-8")
        args = ["--manifest", self.manifest, "--calibrate", "--book", "200", "--calibration", str(cal),
                "--hover", "0:100,100", "--hover", "1:500,300"]
        with redirect_stdout(io.StringIO()):
            dl.main(args)
        self.assertNotIn("200", json.loads(cal.read_text())["books"])
        with redirect_stdout(io.StringIO()):
            dl.main(args + ["--write"])
        self.assertAlmostEqual(json.loads(cal.read_text())["books"]["200"]["scale_x"], 1.0)

    def test_no_manifest_is_an_error_not_a_default(self):
        old = os.environ.pop("D1_MANIFEST", None)
        try:
            with self.assertRaises(SystemExit):
                dl.open_manifest(None)
        finally:
            if old:
                os.environ["D1_MANIFEST"] = old


@unittest.skipUnless(os.environ.get("D1_MANIFEST"), "D1_MANIFEST not set: the real-manifest check needs the game data")
class RealManifest(unittest.TestCase):
    def test_known_nodes(self):
        db = dl.open_manifest(None)
        books, bundles, acts = dl.load_books(db), dl.load_bundles(db), dl.load_activities(db)
        db.close()
        table = dl.load_index_table(dl.DEFAULT_ACTIVITIES)
        r = dl.resolve(books, bundles, acts, table, 195)
        self.assertEqual(r["kind"], "node")
        self.assertEqual(r["chosen"]["book"], 3295618674)


if __name__ == "__main__":
    unittest.main()

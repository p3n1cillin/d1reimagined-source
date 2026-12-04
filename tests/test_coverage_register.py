# SPDX-License-Identifier: GPL-2.0-or-later
"""The whole-game coverage register (ps4/status/coverage.tsv) and docs/COVERAGE.md section 21 must agree."""
import collections
import csv
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TSV = ROOT / "ps4" / "status" / "coverage.tsv"
DOC = ROOT / "docs" / "COVERAGE.md"
WORLDS = ROOT / "ps4" / "fixtures" / "56578" / "worlds" / "activities.tsv"
STATES = ["works in game", "partial", "offline only", "stub", "missing"]


def load():
    with open(TSV, encoding="utf8", newline="") as f:
        lines = [ln for ln in f if not ln.startswith("#")]
    return list(csv.DictReader(lines, delimiter="\t"))


def expand(text):
    out = set()
    for part in text.split(","):
        part = part.strip()
        a, _, b = part.partition("-")
        out.update(range(int(a), int(b or a) + 1))
    return out


def section():
    text = DOC.read_text(encoding="utf8")
    start = text.index("## 21. Whole-game register")
    end = text.index("\n## ", start + 5)
    return text[start:end]


class CoverageRegister(unittest.TestCase):
    def setUp(self):
        self.rows = load()
        self.acts = [r for r in self.rows if r["scope"] == "activity"]
        self.syss = [r for r in self.rows if r["scope"] == "system"]

    def test_one_row_per_published_activity_index(self):
        with open(WORLDS, encoding="utf8") as f:
            pub = [ln.split("\t") for ln in f if not ln.startswith("#")][1:]
        names = {int(c[0]): c[2] for c in pub}
        ids = [int(r["id"]) for r in self.acts]
        self.assertEqual(sorted(ids), sorted(names), "register must cover exactly the published indices")
        self.assertEqual(len(ids), len(set(ids)))
        for r in self.acts:
            self.assertEqual(r["name"].replace("(unnamed)", "-"), names[int(r["id"])])

    def test_states_and_required_fields(self):
        ids = set()
        for r in self.rows:
            self.assertIn(r["state"], STATES, r["id"])
            self.assertTrue(r["evidence"] and r["next_step"], r["id"])
            if r["state"] != "works in game":
                for col in ("bungie_architecture", "source", "stub_module"):
                    self.assertTrue(r[col].strip(), f"{r['id']} lacks {col}")
            key = (r["scope"], r["id"])
            self.assertNotIn(key, ids)
            ids.add(key)

    def test_sources_are_unknown_or_existing_repo_files(self):
        for r in self.rows:
            src = r["source"]
            if src == "unknown":
                continue
            path = re.sub(r":\d+(-\d+)?$", "", src)
            self.assertTrue((ROOT / path).is_file(), f"{r['id']}: source {src!r} is not a repo file")

    def test_architecture_does_not_say_leader_console(self):
        for r in self.rows:
            self.assertNotIn("leader", r["bungie_architecture"].lower(), r["id"])

    def test_working_rows_do_not_rely_on_assist_or_remap(self):
        for r in self.rows:
            if r["state"] == "works in game":
                text = (r["evidence"] + " " + r["next_step"]).lower()
                self.assertNotIn("assist", text, r["id"])
                self.assertNotIn("remap", text, r["id"])

    def test_required_systems_present(self):
        have = " ".join(r["name"].lower() for r in self.syss)
        for need in ["story", "strike", "raid", "patrol", "public event", "prison of elders", "crucible", "iron banner",
                     "trials", "private match", "court of oryx", "quests", "vendors", "eververse", "gunsmith",
                     "record book", "grimoire", "sparrow racing", "festival of the lost", "dawning", "factions",
                     "character creation", "gear", "materials", "mail", "clans", "fireteam", "matchmaking", "orbit",
                     "cinematics", "settings"]:
            self.assertIn(need, have, f"no system row mentions {need}")

    def test_no_private_material(self):
        text = TSV.read_text(encoding="utf8") + section()
        self.assertIsNone(re.search(r"[A-Za-z]:[\/]", text), "a drive path is in the register")
        self.assertIsNone(re.search(r"0x[0-9a-fA-F]{8}\b", TSV.read_text(encoding="utf8")), "a hash is in the register")

    def test_doc_systems_match(self):
        sec = section()
        doc = {}
        for ln in sec.splitlines():
            m = re.match(r"\| ((?:sys|act)-[\w-]+) \| .*? \| (works in game|partial|offline only|stub|missing) \|", ln)
            if m:
                doc[m.group(1)] = m.group(2)
        self.assertEqual(doc, {r["id"]: r["state"] for r in self.syss})

    def test_doc_activity_groups_match(self):
        groups = collections.defaultdict(set)
        for r in self.acts:
            groups[f"{r['kind']} / {r['state']}"].add(int(r["id"]))
        doc = {}
        for ln in section().splitlines():
            m = re.match(r"\| ([\w-]+ / [\w ]+) \| (\d+) \| ([\d, -]+) \|$", ln)
            if m:
                idx = expand(m.group(3))
                self.assertEqual(len(idx), int(m.group(2)), m.group(1))
                doc[m.group(1)] = idx
        self.assertEqual(doc, dict(groups))

    def test_doc_counts_match(self):
        sec = section()
        for label, rows in (("System", self.syss), ("Activity", self.acts)):
            c = collections.Counter(r["state"] for r in rows)
            want = ", ".join(f"{s} {c.get(s, 0)}" for s in STATES) + f". Total {len(rows)}."
            self.assertIn(f"{label} counts: {want}", sec)


if __name__ == "__main__":
    unittest.main()

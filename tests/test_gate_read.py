# SPDX-License-Identifier: GPL-2.0-or-later
"""tools/ps4_setup/d1-gate-read.py: reading the permission gate from a d1-watchwrite.py exec log, offline.

The logs here are synthetic and shaped like the lab's: VM entries at 0x28e590 whose second stack entry says
which requirement list called them (0x267c49 = B, 0x267a79 = C), flag reads at 0x28cfe0 with the plane
byte in the peek, then the verdict at 0x547f78 with A/B/C at [rbp-0x29], [rbp-0x2b] and [rbp-0x2a].
Checked: a list that stops on an unset flag asks for it to be SET; one that stops on a set flag asks for
it to be CLEAR; a passing gate asks for nothing.
"""
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
TOOL = REPO / "tools" / "ps4_setup" / "d1-gate-read.py"


def vm(lst):
    return {"event": "exec", "tid": 7, "rip_img": "0x28e590", "rsi": "0x1000",
            "stack_img": ["0x28e569", "0x267c49" if lst == "B" else "0x267a79"], "peek": {}}


def flag(idx, byte):
    return {"event": "exec", "tid": 7, "rip_img": "0x28cfe0", "rsi": hex(idx), "stack_img": ["0x28e86e"],
            "peek": {"rdi+(rsi&0xffff)": hex(byte)}}


def verdict(al, a, b, c):
    # rbp-0x30 .. : bytes 5, 6, 7 = [rbp-0x2b] (B), [rbp-0x2a] (C), [rbp-0x29] (A)
    raw = bytes([0, 0, 0, 0, 0, b, c, a]) + bytes(16)
    return {"event": "exec", "tid": 7, "rip_img": "0x547f78", "rsi": "0x0", "al": al, "stack_img": ["0x7a8f7d"],
            "peek": {"rbp-0x30!": "0x1000:" + raw.hex()}}


def read(events):
    with tempfile.TemporaryDirectory() as d:
        p = Path(d) / "log.jsonl"
        p.write_text("".join(json.dumps(e) + "\n" for e in events), encoding="utf-8")
        out = subprocess.run([sys.executable, str(TOOL), str(p)], capture_output=True, text=True, check=True).stdout
    return {line.split(" ", 1)[0]: line.split(" ", 1)[1] if " " in line else "" for line in out.splitlines()
            if line.split(" ", 1)[0] in ("VERDICT", "MISSING", "SET", "CLEAR")}


class GateRead(unittest.TestCase):
    def test_a_list_stopping_on_an_unset_flag_asks_to_set_it(self):
        r = read([vm("B"), flag(3390, 0), vm("B"), flag(307, 0), vm("B"), flag(435, 0),
                  vm("C"), flag(3390, 0), vm("C"), flag(307, 0), vm("C"), flag(435, 0), verdict(0, 1, 0, 0)])
        self.assertTrue(r["VERDICT"].startswith("0 A=1 B=0 C=0"))
        self.assertEqual(r["SET"], "435")
        self.assertEqual(r["CLEAR"], "")
        self.assertEqual(r["MISSING"], "3390,307,435")

    def test_a_list_stopping_on_a_set_flag_asks_to_clear_it(self):
        r = read([vm("B"), flag(3390, 2), vm("C"), flag(3390, 2), verdict(0, 1, 0, 0)])
        self.assertEqual(r["SET"], "")
        self.assertEqual(r["CLEAR"], "3390")

    def test_a_passing_gate_asks_for_nothing(self):
        r = read([vm("B"), flag(435, 2), vm("C"), flag(435, 2), verdict(1, 1, 1, 1)])
        self.assertTrue(r["VERDICT"].startswith("1 "))
        self.assertEqual((r["SET"], r["CLEAR"]), ("", ""))

    def test_no_verdict_in_the_log(self):
        r = read([vm("B"), flag(435, 0)])
        self.assertEqual(r["VERDICT"], "none")


if __name__ == "__main__":
    unittest.main()

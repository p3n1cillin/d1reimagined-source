# SPDX-License-Identifier: GPL-2.0-or-later
# Checks every weapon the item manager offers against the game's own data, so the page can say
# which ones will work in hand. For each weapon, as its own class's Guardian would carry it:
#   - equip slot: the definition's equipment entry (6 primary, 7 special, 8 heavy) must match the
#     bucket the item manager files it under;
#   - weapon object (element +0x0A): the in-hand behaviour record in table 0x80A5FFA9. Records 0-4
#     are empty (no data offset at +0x18); the old Year-1 exotic copies that resolve to 1 were seen
#     in game with no model in hand (13 Nov). Every sword resolves to empty record 2, and Dreadfang
#     could not be used (13 Nov), so swords are flagged too, with that caveat;
#   - art arrangement: 0xFFFF means the definition names no model;
#   - talent grid: the manifest's grid for the item, and that the grid table has it.
# Writes work/weapon-audit.json: {content: {"ok": bool, "problems": [...], ...}}.
# Usage: python audit_weapons.py [--limit N]
import argparse
import json
import os
import shutil
import struct
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import item_manager as m  # noqa: E402

OUT = os.path.join(m.WORK, "weapon-audit.json")
INV = os.path.join(m.WORK, "audit-inventory")
TSV = os.path.join(m.WORK, "audit-art.tsv")
OBJECTS = os.path.join(m.STAGING, "content-cache", "80a5ffa9.bin")
SERVER_DIR = os.path.join(m.REPO, "ps4", "d1-server")
PKGDIR = m.PKGDIR
SLOT_OF_BUCKET = {0x02: 6, 0x03: 7, 0x04: 8}
CLASS_NO = {"Titan": 0, "Hunter": 1, "Warlock": 2}


def weapon_records():
    """Weapon-object index -> whether the table's record has data (its offset at +0x18 is set)."""
    with open(OBJECTS, "rb") as f:
        t = f.read()
    return {i: struct.unpack_from("<I", t, 0x30 + 32 * i + 24)[0] != 0 for i in range(208)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int)
    a = ap.parse_args()
    m.ITEMS.update(m.load_items())
    weapons = sorted(c for c, d in m.ITEMS.items() if d.get("place") == "weapons" and d.get("bucket") in SLOT_OF_BUCKET)
    if a.limit:
        weapons = weapons[:a.limit]
    with open(m.store_file(), encoding="utf-8") as f:
        rec = json.load(f)
    template = m.element_template(rec)
    shutil.rmtree(INV, ignore_errors=True)
    os.makedirs(INV)
    t0 = time.time()
    for n, c in enumerate(weapons):
        e = bytearray(template)
        struct.pack_into("<Q", e, 0, 0xD100_0000_00A0_0000 + n)
        struct.pack_into("<H", e, 0x24, c)
        with open(os.path.join(INV, f"{n:05d}-w.bin"), "wb") as f:
            f.write(m.encode(m.ITEM_TAG, bytes(e), "audit"))
        if n % 100 == 0:
            print(f"  encoded {n}/{len(weapons)} ({time.time() - t0:.0f} s)", flush=True)
    env = dict(os.environ, D1_EBOOT=m.EBOOT, D1_PKGDIR=PKGDIR)
    r = subprocess.run([m.ORACLE, "art-arrangement", "write", "--inventory", INV, "--out", TSV],
                       cwd=SERVER_DIR, env=env, capture_output=True, text=True)
    if not os.path.exists(TSV):
        sys.exit("art lookup failed: " + (r.stderr or r.stdout)[-400:])
    rows = {}
    with open(TSV, encoding="utf-8") as f:
        for line in f:
            p = line.rstrip("\n").split("\t")
            if line.startswith("#") or p[0] == "content_index":
                continue
            rows[(int(p[0]), int(p[3]))] = (int(p[4]), int(p[5]), int(p[8]))
    records = weapon_records()
    audit = {}
    for c in weapons:
        d = m.ITEMS[c]
        cls = CLASS_NO.get(d.get("cls"), 0)
        row = rows.get((c, cls))
        problems = []
        info = {"name": d.get("name"), "type": d.get("type")}
        if row is None:
            problems.append("the game's definitions give no art row for it")
        else:
            arrangement, slot, obj = row
            info.update(arrangement=arrangement, equip_slot=slot, weapon_object=obj)
            want = SLOT_OF_BUCKET[d["bucket"]]
            if slot != want:
                problems.append(f"the game puts it in equipment entry {slot}, not {want}")
            if obj == 0xFFFF or not records.get(obj, False):
                problems.append(f"no in-hand weapon behaviour (weapon object {obj} is an empty record"
                                + (", as for every sword" if d.get("type") == "Sword" else "") + ")")
            if arrangement == 0xFFFF:
                problems.append("no model (art arrangement is empty)")
        g = m.grid_for(d.get("hash"))
        info["grid"] = g[0] if g else None
        if not g:
            problems.append("no talent grid (no sights, perks or exotic trait)")
        info["ok"] = not problems
        info["problems"] = problems
        audit[c] = info
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(audit, f, indent=1)
    bad = {c: i for c, i in audit.items() if not i["ok"]}
    print(f"{len(audit)} weapons checked, {len(audit) - len(bad)} complete, {len(bad)} with problems -> {OUT}")
    from collections import Counter
    print(Counter(p.split(" (")[0] for i in bad.values() for p in i["problems"]).most_common())


if __name__ == "__main__":
    main()

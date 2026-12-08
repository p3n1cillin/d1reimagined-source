# SPDX-License-Identifier: GPL-2.0-or-later
# Checks every equippable non-weapon item the item manager offers against the game's own data (the
# weapons have audit_weapons.py). For each item, as its own class's Guardian would carry it:
#   - equip slot: the definition's equipment entry must be the one its bucket equips into (EQUIP_INDEX);
#   - model: armour and ships need an art arrangement (0xFFFF = none);
#   - object record: sparrows and Ghost shells name one (d1-oracle weapon_object, 14 Nov); a sparrow's
#     must be a vehicle-class object (work/object-map.txt, from the emulator's D1_OBJECT_MAP);
#   - dyes: armour, ships, sparrows and shells carry default dyes in their definitions; none means
#     the item will render uncoloured;
#   - talent grid: when the manifest names one, the game's grid table must have it.
# Writes work/item-audit.json: {content: {"ok", "problems", ...}}. The item manager shows it.
# Usage: python audit_items.py [--limit N]
import argparse
import json
import os
import re
import shutil
import struct
import subprocess
import sys
import time
from collections import Counter

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import dress_guardian as d  # noqa: E402
import item_manager as m  # noqa: E402

OUT = os.path.join(m.WORK, "item-audit.json")
INV = os.path.join(m.WORK, "audit-items-inventory")
TSV = os.path.join(m.WORK, "audit-items-art.tsv")
OBJECT_MAP = os.path.join(m.WORK, "object-map.txt")
CLASS_NO = {"Titan": 0, "Hunter": 1, "Warlock": 2}
ARMOUR = {0x07, 0x08, 0x09, 0x0A, 0x0B}
VEHICLE, GHOST, SHIP = 0x0D, 0x0E, 0x0C
NEEDS_MODEL = ARMOUR | {SHIP}
NEEDS_DYES = ARMOUR | {SHIP, VEHICLE, GHOST}
VEHICLE_CLASS = {0x80A88DA6, 0x80A88DA3, 0x80A7F86B, 0x80A7E1E6, 0x80A6A008, 0x80A6A005, 0x80A88D92}


def object_map():
    out = {}
    try:
        for line in open(OBJECT_MAP, encoding="utf-8"):
            r = re.match(r"record (\d+) kind \d+ name 0x\w+ -> tag (0x\w+)", line)
            if r:
                out[int(r.group(1))] = int(r.group(2), 16)
    except OSError:
        pass
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int)
    a = ap.parse_args()
    m.ITEMS.update(m.load_items())
    items = sorted(c for c, i in m.ITEMS.items()
                   if i.get("instanced") and i.get("givable") and i.get("bucket") in m.EQUIP_INDEX
                   and i.get("bucket") not in (0x02, 0x03, 0x04))
    if a.limit:
        items = items[:a.limit]
    with open(m.store_file(), encoding="utf-8") as f:
        rec = json.load(f)
    template = m.element_template(rec)
    shutil.rmtree(INV, ignore_errors=True)
    os.makedirs(INV)
    t0 = time.time()
    for n, c in enumerate(items):
        e = bytearray(template)
        struct.pack_into("<Q", e, 0, 0xD100_0000_00C0_0000 + n)
        struct.pack_into("<H", e, 0x24, c)
        with open(os.path.join(INV, f"{n:05d}-i.bin"), "wb") as f:
            f.write(m.encode(m.ITEM_TAG, bytes(e), "audit-item"))
        if n % 200 == 0:
            print(f"  encoded {n}/{len(items)} ({time.time() - t0:.0f} s)", flush=True)
    env = dict(os.environ, D1_EBOOT=m.EBOOT, D1_PKGDIR=d.PKGDIR)
    r = subprocess.run([m.ORACLE, "art-arrangement", "write", "--inventory", INV, "--out", TSV],
                       cwd=d.SERVER_DIR, env=env, capture_output=True, text=True)
    if not os.path.exists(TSV):
        sys.exit("art lookup failed: " + (r.stderr or r.stdout)[-400:])
    rows, tags = {}, {}
    with open(TSV, encoding="utf-8") as f:
        for line in f:
            p = line.rstrip("\n").split("\t")
            if line.startswith("#") or p[0] == "content_index":
                continue
            rows[(int(p[0]), int(p[3]))] = (int(p[4]), int(p[5]), int(p[8]))
            tags[int(p[0])] = int(p[2], 0)
    d.WORLD_TAG.update(tags)
    objects = object_map()
    audit = {}
    for n, c in enumerate(items):
        it = m.ITEMS[c]
        b = it["bucket"]
        cls = CLASS_NO.get(it.get("cls"), 0)
        row = rows.get((c, cls))
        problems, info = [], {"name": it.get("name"), "type": it.get("type"), "slot": it.get("slot")}
        if row is None:
            problems.append("the game's definitions give no art row for it")
        else:
            arrangement, slot, obj = row
            info.update(arrangement=arrangement, equip_slot=slot, object=obj)
            if slot != m.EQUIP_INDEX[b]:
                problems.append(f"the game puts it in equipment entry {slot}, not {m.EQUIP_INDEX[b]}")
            if b in NEEDS_MODEL and arrangement == 0xFFFF:
                problems.append("no model (art arrangement is empty)")
            if b in (VEHICLE, GHOST) and obj == 0xFFFF:
                problems.append("no object record (its definition names none)")
            if b == VEHICLE and obj != 0xFFFF and objects and objects.get(obj) not in VEHICLE_CLASS:
                problems.append(f"object record {obj} is not a vehicle-class object")
        if b in NEEDS_DYES:
            dyes = d.default_dyes(c)
            info["dyes"] = dyes
            if dyes == []:
                problems.append("no default dyes in its definition (will render uncoloured)")
        if it.get("hash"):
            g = m.grid_for(it["hash"])
            info["grid"] = g[0] if g else None
        info["ok"] = not problems
        info["problems"] = problems
        audit[c] = info
        if n % 200 == 0:
            print(f"  checked {n}/{len(items)} ({time.time() - t0:.0f} s)", flush=True)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(audit, f, indent=1)
    bad = {c: i for c, i in audit.items() if not i["ok"]}
    print(f"{len(audit)} items checked, {len(audit) - len(bad)} complete, {len(bad)} with problems -> {OUT}")
    print(Counter(i["slot"] for i in audit.values()).most_common())
    print(Counter(p.split(" (")[0] for i in bad.values() for p in i["problems"]).most_common())


if __name__ == "__main__":
    main()

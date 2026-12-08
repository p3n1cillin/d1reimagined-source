# SPDX-License-Identifier: GPL-2.0-or-later
# Talent grids for the items the item manager makes and the Guardian carries.
#
# A weapon's sights, scope, built-in trait and perks are its talent grid's active nodes. An item
# element with no grid (+0x58 = 0xFFFF, as every element the tools made until now) is a bare gun:
# basic looking, and an exotic like the Vex Mythoclast without the trait that makes it fire as it
# should. The subclass items already carry theirs (grid 132 with its default nodes).
#
# Element (0x80801732): +0x58 u16 the grid's index in the client's grid table, +0x5A 36 bytes one per
# node (1 = active). Checked against the subclass fixture: its node bytes are 1 exactly at the 14
# nodes tools/ps4_setup/d1-talent-grid.py gives as grid 132's defaults.
# The grid table (content tag 0x80A5E227): 24-byte rows, the grid hash at +0x00 (all 1,405 rows match
# the 1,405 DestinyTalentGridDefinition hashes; row 132 is the Striker's), the definition at +0x10.
import gzip
import json
import os
import struct
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import item_manager as m  # noqa: E402  (the paths)

REPO = m.REPO
STAGING = m.STAGING
TABLE = os.path.join(STAGING, "content-cache", "80a5e227.bin")
CACHE = os.path.join(m.WORK, "grid-cache.json")
TOOL = os.path.join(REPO, "tools", "ps4_setup", "d1-talent-grid.py")
GRID_AT, NODES_AT, NODE_BYTES = 0x58, 0x5A, 36


def _env():
    return dict(os.environ, D1_ORACLE=m.ORACLE, D1_EBOOT=m.EBOOT, D1_PKGDIR=m.PKGDIR, D1_STAGING=STAGING)


def _tool(grid):
    r = subprocess.run([sys.executable, "-I", TOOL, str(grid), "--json"], capture_output=True, text=True, env=_env(),
                       creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    if r.returncode:
        raise RuntimeError(f"d1-talent-grid.py {grid}: {(r.stderr or r.stdout).strip()[-200:]}")
    return json.loads(r.stdout)


class Grids:
    def __init__(self, manifest_path):
        os.makedirs(os.path.dirname(CACHE), exist_ok=True)
        try:
            with open(CACHE, encoding="utf-8") as f:
                self.cache = json.load(f)
        except (OSError, ValueError):
            self.cache = {}
        with gzip.open(manifest_path) as f:
            items = json.load(f)["DestinyInventoryItemDefinition"]
        self.item_grid = {int(k): d.get("talentGridHash") or 0 for k, d in items.items()}
        self.index = None

    def _rows(self):
        if self.index is None:
            if not os.path.exists(TABLE):
                _tool(132)  # extracts the grid table into the content cache
            with open(TABLE, "rb") as f:
                t = f.read()
            rows = 8 + 0x18 + struct.unpack_from("<Q", t, 0x10)[0]
            self.index = {struct.unpack_from("<I", t, rows + 0x18 * i)[0]: i for i in range((len(t) - rows) // 0x18)}
        return self.index

    def nodes(self, grid):
        key = str(grid)
        if key not in self.cache:
            d = _tool(grid)
            self.cache[key] = {"nodes": d["nodes"], "active": d["active_nodes"]}
            tmp = CACHE + ".tmp"
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(self.cache, f)
            os.replace(tmp, CACHE)
        return self.cache[key]

    def for_item(self, item_hash):
        """(grid index, active nodes) for an item hash, or None when it has no grid this can serve."""
        gh = self.item_grid.get(item_hash, 0)
        if not gh:
            return None
        grid = self._rows().get(gh)
        if grid is None:
            return None
        n = self.nodes(grid)
        if n["nodes"] > NODE_BYTES:
            return None
        return grid, n["active"]


def apply(element, grid, active):
    """Write a grid and its active nodes into a decoded element (bytearray). Returns True if changed."""
    nodes = bytearray(NODE_BYTES)
    for a in active:
        if 0 <= a < NODE_BYTES:
            nodes[a] = 1
    new = struct.pack("<H", grid) + bytes(nodes)
    if bytes(element[GRID_AT:NODES_AT + NODE_BYTES]) == new:
        return False
    element[GRID_AT:NODES_AT + NODE_BYTES] = new
    return True

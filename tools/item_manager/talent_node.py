# SPDX-License-Identifier: GPL-2.0-or-later
# Applies a talent node choice the game asked for (investment 801/802 {u64 item, i8 node}) to a
# subclass (or any talented) item and the peer view, and writes the results for the responder to
# store and push. Run by hand (or by a responder hook that hands it the two objects).
#
#   python talent_node.py --element IN.bin --peer PEER.bin --node N --out-element OUT.bin --out-peer OUT.bin
#
# Element (0x80801732): +0x58 u16 grid index, +0x5A 36 node bytes (1 = active). The node joins the
# active set and every other node in its exclusive set leaves it (each node's set: tools/ps4_setup/
# d1-talent-grid.py GRID --sets; 0x811C9DC5 = no set). The peer view's ability rows (+0x40), options
# and perks (+0x798) are rebuilt from the active nodes (d1-character-fixup.py peer --grid G --active).
# Prints one JSON line: {"ok", "grid", "active", "changed", "error"?}.
import argparse
import json
import os
import struct
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import grids  # noqa: E402
import item_manager as m  # noqa: E402

GRID_AT, NODES_AT, NODE_BYTES = 0x58, 0x5A, 36
FIXUP = os.path.join(m.REPO, "tools", "ps4_setup", "d1-character-fixup.py")
SERVER_DIR = os.path.join(m.REPO, "ps4", "d1-server")
SETS_CACHE = os.path.join(m.WORK, "grid-sets.json")
PEER_TAG = "0x808017FD"


def fixup():
    """The fixup tool as a module (its file name has dashes)."""
    import importlib.util
    spec = importlib.util.spec_from_file_location("d1_character_fixup", FIXUP)
    mod = importlib.util.module_from_spec(spec)
    sys.path.insert(0, os.path.dirname(FIXUP))
    spec.loader.exec_module(mod)
    return mod


def decode(tag, payload, name):
    src, obj = os.path.join(m.WORK, name + ".bin"), os.path.join(m.WORK, name + ".obj")
    with open(src, "wb") as f:
        f.write(payload)
    if os.path.exists(obj):
        os.remove(obj)
    m._oracle(["--tag", tag, "--decode-file", src, "--out-obj", obj])
    with open(obj, "rb") as f:
        return bytearray(f.read())


def sets_of(grid):
    try:
        with open(SETS_CACHE, encoding="utf-8") as f:
            cache = json.load(f)
    except (OSError, ValueError):
        cache = {}
    if str(grid) not in cache:
        r = subprocess.run([sys.executable, "-I", grids.TOOL, str(grid), "--sets"], env=grids._env(),
                           capture_output=True, text=True, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        cache[str(grid)] = json.loads(r.stdout)
        with open(SETS_CACHE, "w", encoding="utf-8") as f:
            json.dump(cache, f)
    return cache[str(grid)]


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--element", required=True)
    ap.add_argument("--peer", required=True)
    ap.add_argument("--node", type=int, required=True)
    ap.add_argument("--out-element", required=True)
    ap.add_argument("--out-peer", required=True)
    a = ap.parse_args(argv)
    os.makedirs(m.WORK, exist_ok=True)
    with open(a.element, "rb") as f:
        el = decode(m.ITEM_TAG, f.read(), "talent-el")
    grid = struct.unpack_from("<H", el, GRID_AT)[0]
    if grid == 0xFFFF:
        print(json.dumps({"ok": False, "error": "the item has no talent grid"}))
        return 1
    s = sets_of(grid)
    sets, no_set = s["sets"], s["no_set"]
    nodes = el[NODES_AT:NODES_AT + NODE_BYTES]
    before = [i for i in range(NODE_BYTES) if nodes[i] == 1]
    if a.node >= 0:  # -1: no change, only rebuild the peer view from the item's active nodes
        if not a.node < min(len(sets), NODE_BYTES):
            print(json.dumps({"ok": False, "error": f"node {a.node} is outside grid {grid}"}))
            return 1
        for i in range(len(sets)):
            if i != a.node and sets[a.node] != no_set and sets[i] == sets[a.node]:
                nodes[i] = 0
        nodes[a.node] = 1
        el[NODES_AT:NODES_AT + NODE_BYTES] = nodes
    active = [i for i in range(NODE_BYTES) if nodes[i] == 1]
    with open(a.out_element, "wb") as f:
        f.write(m.encode(m.ITEM_TAG, bytes(el), "talent-el"))
    # Only a subclass's nodes are abilities on the peer view. A weapon's or armour's node changes the
    # item alone (14 Nov: a weapon's grid 1358 node rebuilt the subclass rows from the weapon's grid).
    content = struct.unpack_from("<H", el, 0x24)[0]
    m.ITEMS.update(m.ITEMS or m.load_items())
    is_subclass = m.ITEMS.get(content, {}).get("bucket") == m.SUBCLASS
    if not is_subclass:
        with open(a.peer, "rb") as f, open(a.out_peer, "wb") as g:
            g.write(f.read())
        print(json.dumps({"ok": True, "grid": grid, "active": active, "changed": active != before, "subclass": False}))
        return 0
    # The peer view is rebuilt in this process (the fixup tool's own fix(), through the long-running
    # codec) rather than by a second Python and two codec processes: a node change took seconds.
    with open(a.peer, "rb") as f:
        peer = decode(PEER_TAG, f.read(), "talent-peer")
    os.environ.update(grids._env())
    fixed = fixup().fix("peer", bytes(peer), grid, False, active=active)
    with open(a.out_peer, "wb") as f:
        f.write(m.encode(PEER_TAG, fixed, "talent-peer"))
    print(json.dumps({"ok": True, "grid": grid, "active": active, "changed": active != before, "subclass": True}))
    return 0


END = "\x01D1-ORACLE-END"


def serve():
    """The d1-oracle serve protocol (responder oracle_proc): one JSON line {"args", "cwd"} per command,
    its output, then END CODE ERROR. Keeps Python, the grid caches and the codec process warm."""
    import io
    import contextlib
    for line in sys.stdin:
        if not line.strip():
            continue
        code, err = 1, ""
        buf = io.StringIO()
        try:
            req = json.loads(line)
            if req.get("cwd"):
                os.chdir(req["cwd"])
            with contextlib.redirect_stdout(buf):
                code = main(req["args"]) or 0
        except SystemExit as e:
            code = e.code if isinstance(e.code, int) else 1
        except Exception as e:  # one bad request must not end the server
            err = str(e).replace("\n", " ")
        sys.stdout.write(buf.getvalue())
        sys.stdout.write(f"{END} {code} {err}\n")
        sys.stdout.flush()
    return 0


if __name__ == "__main__":
    sys.exit(serve() if sys.argv[1:] == ["serve"] else main())

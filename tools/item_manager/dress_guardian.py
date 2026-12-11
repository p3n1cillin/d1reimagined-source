# SPDX-License-Identifier: GPL-2.0-or-later
# Makes the Guardian hold and wear what its profile has equipped.
#
# The character screen reads the profile (what the item manager edits), but the Guardian in the
# world is built from two other stored objects: the peer card (family 0/1, 0x808017FD, equipment
# list at +0x218) and the character record (0x80801954, the same list at +0x250). 20 entries of 64
# bytes: u64 item instance, u16 content index, u16 weapon object (+0x0A), u16 art arrangement
# (+0x0C). With entry 6 empty the Guardian holds the Ghost whatever the profile equips; the Breach
# rifle pickup fills exactly that entry (d1-responder player_store::grant_equipment).
#
# For each equipped item the art numbers come from the game's own definitions
# (d1-oracle art-arrangement write; the Khvostov resolves to 2364 / 19, the values on the rifle card
# that is known to work). Entries already matching the profile are left byte for byte.
#
# It edits the player store file, so it must run while the responder is stopped (the launcher
# calls it between stopping and starting the servers). The store is backed up first.
# Usage: python dress_guardian.py [--dry-run] [--store FILE]
import argparse
import base64
import glob
import json
import os
import shutil
import struct
import subprocess
import sys
import tempfile
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import item_manager as m  # noqa: E402  (the codec helpers, tables and paths)

PEER_TAG, CARD_TAG = "0x808017FD", "0x80801954"
PEER_LIST, CARD_LIST, ENTRY = 0x218, 0x250, 64
PKGDIR = m.PKGDIR
SERVER_DIR = os.path.join(m.REPO, "ps4", "d1-server")  # where the oracle finds its item index
NONE16 = 0xFFFF
VEHICLE_ENTRY = 10
GHOST_ENTRY = 11


def decode_any(tag, payload, name):
    src, obj = os.path.join(m.WORK, name + ".bin"), os.path.join(m.WORK, name + ".obj")
    with open(src, "wb") as f:
        f.write(payload)
    if os.path.exists(obj):
        os.remove(obj)
    m._oracle(["--tag", tag, "--decode-file", src, "--out-obj", obj])
    if not os.path.exists(obj):
        raise m.Refused(f"the game's codec could not read the {name}")
    with open(obj, "rb") as f:
        return bytearray(f.read())


WORLD_TAG = {}  # content index -> its definition's content tag (art-arrangement's world_tag column)

# ── dyes ─────────────────────────────────────────────────────────────────────────────────────
# Equipment entry +0x28 is six {u8 channel, u8 pad, u16 dye} (0x808046bc = 6 x 0x80801704). The
# client's slot builders (e.g. 0x9101F0, 0x9106F0) look up one channel in it and resolve the dye
# through investment_globals+0x320; a channel that is not listed gets no dye. The item's own
# definition carries its default dyes as a list of element tag 0x8080101C (count at marker-8,
# elements at marker+8): Vex #7371 {5: 4046, 6: 4047}, Lightmail helmet {0: 549, 1: 550, 2: 551},
# Generalist Shell {15: 2493}. Our entries carried six zero pairs, i.e. "channel 0 = dye 0".
DYES_AT, DYE_SLOTS, DYE_LIST = 0x28, 6, 0x8080101C
TAGS = os.path.join(m.WORK, "tags")


def definition(tag):
    p = os.path.join(TAGS, "%08x.bin" % tag)
    if not os.path.exists(p):
        os.makedirs(TAGS, exist_ok=True)
        here = os.getcwd()
        try:
            os.chdir(SERVER_DIR)
            os.environ.setdefault("D1_PKGDIR", PKGDIR)
            ran = m._served(["oodle", "entry", "--tag", hex(tag), "-o", p])
            if ran is None:
                subprocess.run([m.ORACLE, "oodle", "entry", "--tag", hex(tag), "-o", p],
                               env=dict(os.environ, D1_EBOOT=m.EBOOT, D1_PKGDIR=PKGDIR), capture_output=True)
        finally:
            os.chdir(here)
    with open(p, "rb") as f:
        return f.read()


def default_dyes(content):
    """[(channel, dye)] from the item's definition, or None when it cannot be read."""
    tag = WORLD_TAG.get(content)
    if not tag:
        return None
    try:
        b = definition(tag)
    except OSError:
        return None
    i = b.find(struct.pack("<I", DYE_LIST))
    if i < 8:
        return []
    n = struct.unpack_from("<I", b, i - 8)[0]
    return [(b[i + 8 + 4 * k], struct.unpack_from("<H", b, i + 10 + 4 * k)[0])
            for k in range(min(n, DYE_SLOTS)) if i + 12 + 4 * k <= len(b)]


def dye_block(dyes):
    out = bytearray()
    for k in range(DYE_SLOTS):
        ch, dye = dyes[k] if k < len(dyes) else (0xFF, 0xFFFF)
        out += struct.pack("<BBH", ch, 0, dye)
    return bytes(out)


def write_dyes(peer, card, elements_by_soid, cls):
    """Every equipped entry gets its item's default dyes. Returns what changed."""
    want = {}
    for i in range(20):
        soid, content = struct.unpack_from("<QH", peer, PEER_LIST + ENTRY * i)
        if content != NONE16 and soid in elements_by_soid:
            want[i] = (soid, content)
    missing = [elements_by_soid[s] for s, c in want.values() if c not in WORLD_TAG]
    if missing:
        art_numbers(missing, cls)
    changes = []
    for i, (soid, content) in sorted(want.items()):
        dyes = default_dyes(content)
        if dyes is None:
            continue
        block = dye_block(dyes)
        for buf, at in ((peer, PEER_LIST), (card, CARD_LIST)):
            o = at + ENTRY * i + DYES_AT
            if bytes(buf[o:o + len(block)]) != block:
                buf[o:o + len(block)] = block
                if (i, content) not in [c[:2] for c in changes]:
                    changes.append((i, content, dyes))
    return [f"entry {i}: {m.ITEMS.get(c, {}).get('name') or c} dyes {d or 'none'}" for i, c, d in changes]


def art_numbers(elements, cls):
    """content -> (arrangement, weapon object) for the Guardian's class, from the game's definitions."""
    with tempfile.TemporaryDirectory() as d:
        inv = os.path.join(d, "inv")
        os.makedirs(inv)
        for n, el in enumerate(elements):
            with open(os.path.join(inv, f"{n:02d}-item.bin"), "wb") as f:
                f.write(el)
        out = os.path.join(d, "art.tsv")
        env = dict(os.environ, D1_EBOOT=m.EBOOT, D1_PKGDIR=PKGDIR)
        r = subprocess.run([m.ORACLE, "art-arrangement", "write", "--inventory", inv, "--out", out],
                           cwd=SERVER_DIR, env=env, capture_output=True, text=True,
                           creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        if not os.path.exists(out):
            raise m.Refused("could not look up the items' art: " + (r.stderr or r.stdout).strip()[-300:])
        art = {}
        with open(out, encoding="utf-8") as f:
            for line in f:
                p = line.rstrip("\n").split("\t")
                if line.startswith("#") or p[0] == "content_index" or int(p[3]) != cls:
                    continue
                art[int(p[0])] = (int(p[4]), int(p[8]), int(p[5]))
                WORLD_TAG[int(p[0])] = int(p[2], 0)
        for c, a in art.items():
            if override_for(c) is not None:
                art[c] = (a[0], override_for(c), a[2])
        return art


def override_for(content):
    """Same experiment knob the responder reads: D1_WEAPON_OBJECT_OVERRIDES="content=object,..."."""
    for pair in os.environ.get("D1_WEAPON_OBJECT_OVERRIDES", "").split(","):
        c, _, o = pair.partition("=")
        if c.strip().isdigit() and o.strip().isdigit() and int(c) == content:
            return int(o)
    return None


# The character screen's padlocks are completion flags (storage kind 3) the tutorial sets as it goes:
# 2503 primary, 2504 special, 2502 heavy, 4998 the bottom-right slot, and 2497, 2498, 2501 it also
# reads (notes/ps4-56578-blockers-2026-10-26.md). A padlocked slot's weapon is never in hand. The
# profile keeps completions in field [11], one byte per sub from +0x53C0 (2 = completed). The subs
# below were read from the running 56578 client's unlock-flag table (tools/ps4_setup/d1-flagtable.py,
# both its controls PASS; 2503 -> 615 matches the Breach grant's profile).
COMPLETIONS = 0x53C0
UNLOCK_SUBS = {
    614: "heavy weapon slot (flag 2502)",
    615: "primary weapon slot (flag 2503)",
    616: "special weapon slot (flag 2504)",
    1182: "bottom-right gear slot (flag 4998)",
    609: "character screen flag 2497",
    610: "character screen flag 2498",
    613: "character screen flag 2501",
}


def unlock_weapon_slots(obj, worn):
    """Set the character screen's padlock completions. Returns what changed."""
    changed = []
    for sub, what in UNLOCK_SUBS.items():
        if obj[COMPLETIONS + sub] != 2:
            obj[COMPLETIONS + sub] = 2
            changed.append(f"unlocked: {what} (completion {sub})")
    return changed


# The peer view's weapon stat tables (primary, special, heavy): 16 x {i8 key, 3 pad, u32 value},
# key 0xFF = absent. The game takes a held weapon's behaviour and HUD from them, not from the model
# entry (the newer Vex swapped in with the old table showed a pistol HUD). The character object has
# the same block 0x38 further on. Filled from each weapon's own definition by
# `d1-oracle character weapon-stats`, whose printed stats are used.
PEER_WEAPON_TABLES = (0x8B8, 0x938, 0x9B8)
TABLE_BYTES = 16 * 8
CARD_SHIFT = CARD_LIST - PEER_LIST


# Level and Light. The character screen reads them from the peer view (d1-oracle `character
# build-peer`: "what the character screen reads for level and Light"); the select tile reads the
# character record. Character record (d1-oracle `character layout`): +0x68 level (u32), +0x70 the
# derived level (f32), +0x870 the stat table (16 x {u8 key, 3 pad, u32 value}, 0xFF absent), whose
# key 0 is Light (build-peer --light-index default). The peer view carries the same block 0x38
# earlier (its equipment list and weapon tables sit 0x38 before the record's too).
LEVEL = int(os.environ.get("D1_GUARDIAN_LEVEL", "40"))
LIGHT = int(os.environ.get("D1_GUARDIAN_LIGHT", "400"))
LIGHT_KEY = 0


def level_and_light(peer, card):
    changes = []
    for name, buf, base in (("peer view", peer, 0x30), ("character record", card, 0x68)):
        if struct.unpack_from("<I", buf, base)[0] != LEVEL or struct.unpack_from("<f", buf, base + 8)[0] != float(LEVEL):
            struct.pack_into("<I", buf, base, LEVEL)
            struct.pack_into("<f", buf, base + 8, float(LEVEL))
            changes.append(f"{name}: level {LEVEL}")
        table = base + 0x808
        rows = [table + 8 * i for i in range(16)]
        at = next((r for r in rows if buf[r] == LIGHT_KEY), None) or next((r for r in rows if buf[r] == 0xFF), None)
        if at is None:
            changes.append(f"{name}: no room for Light in its stat table; left as it is")
            continue
        if buf[at] != LIGHT_KEY or struct.unpack_from("<I", buf, at + 4)[0] != LIGHT:
            buf[at] = LIGHT_KEY
            struct.pack_into("<I", buf, at + 4, LIGHT)
            changes.append(f"{name}: Light {LIGHT}")
    return changes


# The family-2 roster card (0x80801810, 48 B; roster entry "f2t1-"): what the nameplate and the
# character screen draw from. d1-oracle roster.rs: +0x20 u16 is the EMBLEM content index
# (0xA2DF72 movzx esi,word [r15+0x20] -> 0xA2DBC0); 0xFFFF draws the black emblem. +0x10 / +0x14
# are its level and Light (u32s of struct 0x808016F8).
ROSTER_TAG = "0x80801810"
ROSTER_LEVEL, ROSTER_LIGHT, ROSTER_EMBLEM = 0x10, 0x14, 0x20
EMBLEM_ENTRY = 12


def roster_card(c, peer):
    """Fill the roster card from the peer view's emblem entry and LEVEL/LIGHT. Returns (changes, new payload)."""
    i = next((k for k, r in enumerate(c.get("roster", [])) if r["name"].startswith("f2t1-")), None)
    if i is None:
        return [], None
    card = decode_any(ROSTER_TAG, base64.b64decode(c["roster"][i]["payload"]), "dress-roster")
    emblem = struct.unpack_from("<H", peer, PEER_LIST + ENTRY * EMBLEM_ENTRY + 8)[0]
    want = ((ROSTER_LEVEL, "<I", LEVEL), (ROSTER_LIGHT, "<I", LIGHT), (ROSTER_EMBLEM, "<H", emblem))
    changes = []
    for at, fmt, value in want:
        if struct.unpack_from(fmt, card, at)[0] != value:
            struct.pack_into(fmt, card, at, value)
            changes.append(f"roster card +{at:#x} = {value}")
    if not changes:
        return [], None
    return changes, (i, m.encode(ROSTER_TAG, bytes(card), "dress-roster"))


# The profile's progression table (d1-responder progression.rs): +0x3660 count (low 7 bits), then
# 127 x 16 B {u32 progress, u32 daily, u32 weekly, u16 index}. The client reads character level
# from progression 117 (character_level, cumulative XP on fixtures/56578/progression/
# progression-curves.tsv: 346,000 = level 40, the cap); with no table every item asked for a level
# the Guardian did not have (shaders: "requires level 20", 13 Nov). The completion path needs 117,
# 118, 124, 249 and 250 present (progression.rs COMPLETION_PROGRESSIONS).
PROG_COUNT, PROG_AT, PROG_STRIDE, PROG_SLOTS = 0x3660, 0x3664, 16, 127
LEVEL_PROGRESSION = 117
REQUIRED_PROGRESSIONS = (117, 118, 124, 249, 250)
CURVES = os.path.join(m.REPO, "ps4", "fixtures", "56578", "progression", "progression-curves.tsv")


def level_xp(level):
    with open(CURVES, encoding="utf-8") as f:
        for line in f:
            p = line.rstrip(chr(10)).split(chr(9))
            if len(p) > 1 and p[1] == "character_level":
                steps = [int(x) for x in p[-1].split(",")]
                return sum(steps[:level])
    raise m.Refused("no character_level curve")


def ensure_progressions_present(obj):
    """Add each REQUIRED_PROGRESSIONS id the table lacks, with zero progress. Existing entries and
    values are never touched; a full table is left as it is. Returns the ids added."""
    n = struct.unpack_from("<I", obj, PROG_COUNT)[0] & 0x7F
    have = {struct.unpack_from("<H", obj, PROG_AT + PROG_STRIDE * k + 12)[0] for k in range(n)}
    added = []
    for idx in REQUIRED_PROGRESSIONS:
        if idx in have or n >= PROG_SLOTS:
            continue
        o = PROG_AT + PROG_STRIDE * n
        obj[o:o + PROG_STRIDE] = bytes(PROG_STRIDE)
        struct.pack_into("<H", obj, o + 12, idx)
        have.add(idx)
        n += 1
        added.append(idx)
    if added:
        word = struct.unpack_from("<I", obj, PROG_COUNT)[0]
        struct.pack_into("<I", obj, PROG_COUNT, (word & ~0x7F) | n)
    return added


def progressions(obj):
    """Ensure the required progressions exist and character level is LEVEL. Returns what changed."""
    n = struct.unpack_from("<I", obj, PROG_COUNT)[0] & 0x7F
    have = {struct.unpack_from("<H", obj, PROG_AT + PROG_STRIDE * k + 12)[0]: k for k in range(n)}
    changes = []
    for idx in REQUIRED_PROGRESSIONS:
        if idx not in have:
            if n >= PROG_SLOTS:
                break
            o = PROG_AT + PROG_STRIDE * n
            obj[o:o + PROG_STRIDE] = bytes(PROG_STRIDE)
            struct.pack_into("<H", obj, o + 12, idx)
            have[idx] = n
            n += 1
            changes.append(f"progression {idx} added")
    word = struct.unpack_from("<I", obj, PROG_COUNT)[0]
    struct.pack_into("<I", obj, PROG_COUNT, (word & ~0x7F) | n)
    xp = level_xp(LEVEL)
    o = PROG_AT + PROG_STRIDE * have[LEVEL_PROGRESSION]
    if struct.unpack_from("<I", obj, o)[0] < xp:
        struct.pack_into("<I", obj, o, xp)
        changes.append(f"character level progression {xp} XP (level {LEVEL})")
    return changes


# Defense (character stat key 1): each worn armour definition asks for it from its level curve
# (base list def+0x50, raw 0). `d1-oracle character derived-stat --table character --stat 1` runs the
# client's own code over the peer view's equipped items and prints the sum (Exile set at level 40:
# 200 a piece). It refuses items with an active talent grid (base contributions only), so it is given
# copies of the worn items with the grid cleared. Intellect, Discipline and Strength are NOT written:
# their amounts were rolled per item by the live service and no game file holds them.
DEFENSE_KEY = 1


def stat_entry(buf, table, key, value):
    rows = [table + 8 * i for i in range(16)]
    at = next((r for r in rows if buf[r] == key), None) or next((r for r in rows if buf[r] == 0xFF), None)
    if at is None or (buf[at] == key and struct.unpack_from("<I", buf, at + 4)[0] == value):
        return False
    buf[at] = key
    struct.pack_into("<I", buf, at + 4, value)
    return True


def defense(peer, card, c):
    worn = {struct.unpack_from("<Q", peer, PEER_LIST + ENTRY * i)[0] for i in range(20)} - {0}
    work = os.path.join(m.WORK, "defense")
    shutil.rmtree(work, ignore_errors=True)
    os.makedirs(os.path.join(work, "inv"))
    for n, item in enumerate(i for i in c.get("items", []) if int(i["soid"], 16) in worn):
        el = decode_any(m.ITEM_TAG, base64.b64decode(item["element"]), "def-el")
        struct.pack_into("<H", el, 0x58, NONE16)
        el[0x5A:0x5A + 36] = bytes(36)
        el[0x7E:0x86] = bytes(8)  # D1: the roll bytes are talent state too (best_rolls)
        # Its progression too (now maxed, max_items): the base calculation refuses an instance whose
        # progression rank it cannot derive ("native progression rank must be derived", 14 Nov).
        struct.pack_into("<I", el, ITEM_PROGRESS, 0)
        struct.pack_into("<H", el, ITEM_PROGRESS_INDEX, NONE16)
        with open(os.path.join(work, "inv", f"{n:03d}-item.bin"), "wb") as f:
            f.write(m.encode(m.ITEM_TAG, bytes(el), "def-el"))
    with open(os.path.join(work, "peer.bin"), "wb") as f:
        f.write(m.encode(PEER_TAG, bytes(peer), "def-peer"))
    r = subprocess.run([m.ORACLE, "character", "derived-stat", "--input", os.path.join(work, "peer.bin"),
                        "--out", os.path.join(work, "peer-def.bin"), "--inventory", os.path.join(work, "inv"),
                        "--table", "character", "--stat", str(DEFENSE_KEY), "--json"],
                       cwd=SERVER_DIR, env=dict(os.environ, D1_EBOOT=m.EBOOT, D1_PKGDIR=PKGDIR),
                       capture_output=True, text=True, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    result = next((json.loads(l) for l in reversed(r.stdout.strip().splitlines()) if l.startswith("{")), None)
    if not result:
        return [f"Defense not computed ({(r.stderr or r.stdout).strip()[-160:]}); left as it is"]
    value = int(result["value"])
    changed = stat_entry(peer, 0x838, DEFENSE_KEY, value) | stat_entry(card, 0x870, DEFENSE_KEY, value)
    return [f"Defense {value} from the worn armour"] if changed else []


# Subclass abilities (issue #134): the peer view's five ability rows (+0x40, block 0x80805513) and
# perks (+0x798, 0x8080599A) were empty, and the subclass item had its grid but no active node: no
# grenade, melee or super. tools/ps4_setup/d1-character-fixup.py fills the rows and perks from the
# grid (d1-talent-grid.py) through the client's codec; the item gets the grid's default active nodes.
FIXUP = os.path.join(m.REPO, "tools", "ps4_setup", "d1-character-fixup.py")
SUBCLASS_ENTRY = 0


# The subclass's own level: element +0x38 is a progression entry (struct 0x8080176B: u32 progress,
# u32 daily, u32 weekly, u16 runtime index at +0x44), the same shape as the profile's. Stored subclasses
# had progress 0 and index 0xFFFF: level 0, so no node past the defaults could be chosen. Maxed from data:
# the item's talent grid (manifest talentGridHash) names its progression (progressionHash, e.g. Striker
# 1235322459 "build_titan_arc0"); its steps are the manifest's DestinyProgressionDefinition and its
# runtime index the game's own table (fixtures/56578/progression/progression-index.tsv: 109).
ITEM_PROGRESS, ITEM_PROGRESS_INDEX = 0x38, 0x44
PROGRESSION_INDEX = os.path.join(m.REPO, "ps4", "fixtures", "56578", "progression", "progression-index.tsv")


_MANIFEST = []


def grid_progression(item_hash):
    """(runtime index, cap) of the item's talent grid progression, or None."""
    import gzip
    if not _MANIFEST:
        with gzip.open(os.path.join(m.MANIFEST, "d1-manifest-base.json.gz")) as f:
            _MANIFEST.append(json.load(f))
    d = _MANIFEST[0]
    item = d["DestinyInventoryItemDefinition"].get(str(item_hash))
    grid = item and d["DestinyTalentGridDefinition"].get(str(item.get("talentGridHash")))
    prog = grid and d["DestinyProgressionDefinition"].get(str(grid.get("progressionHash")))
    if not prog:
        return None
    cap = sum(st.get("progressTotal", 0) for st in prog.get("steps", []))
    with open(PROGRESSION_INDEX, encoding="utf-8") as f:
        for line in f:
            p = line.split()
            if len(p) == 2 and p[1] == str(prog["hash"]):
                return int(p[0]), cap, prog.get("name")
    return None


def max_progression(el, item_hash):
    got = grid_progression(item_hash)
    if not got:
        return None
    index, cap, name = got
    if struct.unpack_from("<I", el, ITEM_PROGRESS)[0] == cap and struct.unpack_from("<H", el, ITEM_PROGRESS_INDEX)[0] == index:
        return None
    struct.pack_into("<I", el, ITEM_PROGRESS, cap)
    struct.pack_into("<H", el, ITEM_PROGRESS_INDEX, index)
    return f"{name} (index {index}) maxed at {cap}"


def subclass_abilities(peer, c, worn):
    import grids
    soid = worn[SUBCLASS_ENTRY]
    item = next((i for i in c.get("items", []) if int(i["soid"], 16) == soid), None)
    if not soid or item is None:
        return []
    el = decode_any(m.ITEM_TAG, base64.b64decode(item["element"]), "sub-el")
    content = struct.unpack_from("<H", el, 0x24)[0]
    g = m.grid_for(m.ITEMS.get(content, {}).get("hash"))
    if not g:
        return [f"subclass {content}: no talent grid found; abilities left as they are"]
    grid, active = g
    changes = []
    edited = False
    if struct.unpack_from("<H", el, 0x58)[0] != grid or not any(el[0x5A:0x5A + 36]):
        grids.apply(el, grid, active)
        edited = True
        changes.append(f"subclass {m.ITEMS.get(content, {}).get('name')}: grid {grid}, {len(active)} default nodes active")
    maxed = max_progression(el, int(m.ITEMS.get(content, {}).get("hash", "0"), 16))
    if maxed:
        edited = True
        changes.append(f"subclass level: {maxed}")
    if edited:
        item["element"] = base64.b64encode(m.encode(m.ITEM_TAG, bytes(el), "sub-el")).decode()
    if any(peer[0x40:0x194]) and peer[0x798:0x79A] != bytes([0x00, 0x01]):
        return changes  # rows and perks already filled
    work = os.path.join(m.WORK, "subclass")
    os.makedirs(work, exist_ok=True)
    src, out = os.path.join(work, "peer.bin"), os.path.join(work, "peer-fixed.bin")
    with open(src, "wb") as f:
        f.write(m.encode(PEER_TAG, bytes(peer), "sub-peer"))
    if os.path.exists(out):
        os.remove(out)
    r = subprocess.run([sys.executable, "-I", FIXUP, "peer", src, out, "--grid", str(grid)], env=grids._env(),
                       cwd=SERVER_DIR, capture_output=True, text=True, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    if not os.path.exists(out):
        return changes + [f"ability rows not written: {(r.stderr or r.stdout).strip()[-200:]}"]
    with open(out, "rb") as f:
        peer[:] = decode_any(PEER_TAG, f.read(), "sub-peer")
    return changes + [f"ability rows and perks from grid {grid}"]


# The clan the game shows is the family-2/0 roster card; item_manager.py (clan_roster_change) writes it, the
# same way when the item manager applies a saved clan itself. This applies guardian-name.json
# {"name": clan name, "clan": clan tag} to one stored character, for the launch-time run of this script.
NAME_FILE = m.NAME_FILE  # kept for older callers; the file in use is m.name_file()


def display_name(c):
    """Apply guardian-name.json to the roster card. Returns (changes, (index, payload) or None)."""
    try:
        with open(m.name_file(), encoding="utf-8") as f:
            want = json.load(f)
    except (OSError, ValueError):
        return [], None
    return m.clan_roster_change(c, want)


def weapon_tables(peer, card, worn):
    """Fill the equipped weapons' stat tables. Returns what changed."""
    weapons = [(i - 6, worn[i]) for i in (6, 7, 8) if worn[i]]
    if not weapons:
        return []
    encoded = m.encode(PEER_TAG, bytes(peer), "dress-wstats")
    changed = []
    with tempfile.TemporaryDirectory() as d:
        src = os.path.join(d, "in.bin")
        with open(src, "wb") as f:
            f.write(encoded)
        env = dict(os.environ, D1_EBOOT=m.EBOOT, D1_PKGDIR=PKGDIR)
        for slot, _ in weapons:
            out = os.path.join(d, f"out{slot}.bin")
            r = subprocess.run([m.ORACLE, "character", "weapon-stats", "--input", src, "--out", out,
                                "--slot", ("primary", "special", "heavy")[slot]],
                               cwd=SERVER_DIR, env=env, capture_output=True, text=True,
                               creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
            result = next((json.loads(l) for l in reversed(r.stdout.strip().splitlines()) if l.startswith("{")), None)
            if not result or not result.get("stats"):
                print(f"  weapon slot {slot}: no stat table found ({(r.stderr or r.stdout).strip()[-160:]}); left as it is")
                continue
            table = bytearray(TABLE_BYTES)
            for i in range(16):
                table[i * 8] = 0xFF
            for i, (key, value) in enumerate(result["stats"][:16]):
                table[i * 8] = key
                struct.pack_into("<I", table, i * 8 + 4, value)
            at = PEER_WEAPON_TABLES[slot]
            if peer[at:at + TABLE_BYTES] != table or card[at + CARD_SHIFT:at + CARD_SHIFT + TABLE_BYTES] != table:
                peer[at:at + TABLE_BYTES] = table
                card[at + CARD_SHIFT:at + CARD_SHIFT + TABLE_BYTES] = table
                name = m.ITEMS.get(result["content_index"], {}).get("name") or f"item {result['content_index']}"
                changed.append(f"{('primary', 'special', 'heavy')[slot]} stat table: {name} ({len(result['stats'])} stats)")
    return changed


def grid_items(c):
    """Give carried items without a talent grid their grid and default nodes (grids.py). Each item
    checked is marked in its attributes ("grid"), so later launches skip it. Returns (what changed,
    whether the record was touched)."""
    import grids
    changed, touched = [], False
    for it in c.get("items", []):
        attrs = it.setdefault("attributes", {})
        if "grid" in attrs:
            continue
        touched = True
        el = m.decode(m.ITEM_TAG, base64.b64decode(it["element"]), "dress-el", m.ELEMENT_BYTES)
        content = struct.unpack_from("<H", el, 0x24)[0]
        have = struct.unpack_from("<H", el, grids.GRID_AT)[0]
        if have != 0xFFFF:
            attrs["grid"] = have
            continue
        g = m.grid_for(m.ITEMS.get(content, {}).get("hash"))
        if not g:
            attrs["grid"] = None
            continue
        grids.apply(el, *g)
        it["element"] = base64.b64encode(m.encode(m.ITEM_TAG, bytes(el), "dress-el")).decode()
        attrs["grid"] = g[0]
        name = m.ITEMS.get(content, {}).get("name") or f"item {content}"
        changed.append(f"talent grid: {name} (grid {g[0]}, {len(g[1])} default nodes)")
    return changed, touched


# The profile's stat-override block (upstream #346, tools/ps4_setup/d1-profile-override-tail.py):
# seven entries from +0x6FE0, stride 8 ({i8 key, i32 value at +4}). The client's bulk reader applies
# every entry whose key is not 0xFF, so an unused entry written as (0, 0) sets stat 0 (the effective
# rating) to 0 and the game rates the Guardian at about level 1 ("Requires Better Gear"). As the
# upstream tool does: entries 1-6 that read exactly (0, 0) get key 0xFF; entry 0 is left as it is.
STAT_OVERRIDES, STAT_OVERRIDE_STRIDE, STAT_OVERRIDE_COUNT, STAT_OVERRIDE_ABSENT = 0x6FE0, 8, 7, 0xFF


def stat_override_tail(obj):
    fixed = []
    for i in range(1, STAT_OVERRIDE_COUNT):
        at = STAT_OVERRIDES + STAT_OVERRIDE_STRIDE * i
        if obj[at] == 0 and struct.unpack_from("<i", obj, at + 4)[0] == 0:
            obj[at] = STAT_OVERRIDE_ABSENT
            fixed.append(i)
    return [f"profile stat overrides {fixed}: unused (0, 0) entries marked absent (key 0xFF)"] if fixed else []


def max_items(c):
    """Every carried item with a talent grid at its grid progression's cap (weapon and armour XP), so
    all its nodes can be chosen: guns with 0 XP kept their other sights and barrels locked (observed
    14 Nov). Returns what changed."""
    changed = []
    for it in c.get("items", []):
        el = m.decode(m.ITEM_TAG, base64.b64decode(it["element"]), "max-el", m.ELEMENT_BYTES)
        if struct.unpack_from("<H", el, 0x58)[0] == NONE16:
            continue
        content = struct.unpack_from("<H", el, 0x24)[0]
        h = m.ITEMS.get(content, {}).get("hash")
        if not h:
            continue
        done = max_progression(el, int(h, 16))
        if done:
            it["element"] = base64.b64encode(m.encode(m.ITEM_TAG, bytes(el), "max-el")).decode()
            changed.append(f"{m.ITEMS[content].get('name')}: {done}")
    return changed


def entry_bytes(template, soid, content, arrangement, weapon_object):
    e = bytearray(template)
    struct.pack_into("<Q", e, 0, soid)
    struct.pack_into("<H", e, 8, content)
    struct.pack_into("<H", e, 0x0A, 0 if weapon_object == NONE16 else weapon_object)
    struct.pack_into("<H", e, 0x0C, arrangement)
    return bytes(e)


# Item Light (15 Nov, experiment). The Director said destinations need "better gear" (280) and refused
# patrols and raids although the card shows Light 400. The game's own base stat is only the level's
# (40 -> 200 a piece: the native derived-stat code, unchanged by element +0x1C), and the live servers
# carried each instance's rolled primary stat in the element's stat lists, which are empty on ours:
# +0x88 0x80805A08 (u16 count, then u16 stat keys) and +0x98 0x80804EA5 (u32 count, then u32 values).
# Keys are the client stat table's (peer tables: 1 Defense, 11 Attack). D1_ITEM_LIGHT=<n> (the
# launcher sets it; 0 or unset = off) gives every weapon Attack n and every armour piece and Ghost
# Defense n, where the lists are still empty.
ITEM_STAT_KEYS, ITEM_STAT_VALUES = 0x88, 0x98
STAT_DEFENSE, STAT_ATTACK = 1, 11
WEAPON_BUCKETS = (0x02, 0x03, 0x04)
DEFENSE_BUCKETS = (0x07, 0x08, 0x09, 0x0A, 0x0B, 0x0E)


def item_light(c):
    try:
        value = int(os.environ.get("D1_ITEM_LIGHT", "0") or 0)
    except ValueError:
        value = 0
    if value <= 0:
        return []
    n = 0
    for it in c.get("items", []):
        el = m.decode(m.ITEM_TAG, base64.b64decode(it["element"]), "light-el", m.ELEMENT_BYTES)
        content = struct.unpack_from("<H", el, 0x24)[0]
        bucket = m.ITEMS.get(content, {}).get("bucket")
        key = STAT_ATTACK if bucket in WEAPON_BUCKETS else STAT_DEFENSE if bucket in DEFENSE_BUCKETS else None
        if key is None or struct.unpack_from("<H", el, ITEM_STAT_KEYS)[0] != 0:
            continue
        struct.pack_into("<HH", el, ITEM_STAT_KEYS, 1, key)
        struct.pack_into("<II", el, ITEM_STAT_VALUES, 1, value)
        it["element"] = base64.b64encode(m.encode(m.ITEM_TAG, bytes(el), "light-el")).decode()
        n += 1
    return [f"item Light: {n} items given their primary stat {value}"] if n else []


# D1 stat rolls: every carried item with a talent grid gets level 60 (Light 400 on the stat curves)
# and the best roll that keeps its random nodes' options (item_manager.best_roll).
def best_rolls(c):
    n = 0
    for it in c.get("items", []):
        el = m.decode(m.ITEM_TAG, base64.b64decode(it["element"]), "roll-el", m.ELEMENT_BYTES)
        content = struct.unpack_from("<H", el, 0x24)[0]
        if m.best_roll(el, int(m.ITEMS.get(content, {}).get("hash") or "0", 16)):
            it["element"] = base64.b64encode(m.encode(m.ITEM_TAG, bytes(el), "roll-el")).decode()
            n += 1
    return [f"stat rolls: {n} items at level {m.MAX_LIGHT_LEVEL} with their best roll (Year 1 upgrade nodes off)"] if n else []


def put_back_saved_guardian(path, rec):
    """The item manager's "bring back" (player-store/guardian-swap.json): the chosen Guardian from
    player-store/guardians/ replaces the stored one, which is kept there in its place. The store
    serves one character, and a create writes the new Guardian over it (the responder keeps the old
    one in guardians/ first)."""
    try:
        with open(m.GUARDIAN_SWAP, encoding="utf-8") as f:
            name = json.load(f).get("file")
    except (OSError, ValueError):
        return rec
    os.remove(m.GUARDIAN_SWAP)
    src = os.path.join(m.GUARDIANS, os.path.basename(name or ""))
    if not os.path.exists(src):
        print(f"Saved Guardian {name} is gone; nothing put back.")
        return rec
    key, current = m.character(rec)
    with open(src, encoding="utf-8") as f:
        chosen = json.load(f)
    keep = os.path.join(m.GUARDIANS, f"{int(time.time())}-before-swap.json")
    with open(keep, "w", encoding="utf-8") as f:
        json.dump(current, f, indent=1)
    rec["characters"][key] = chosen
    tmp = path + ".part"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(rec, f, indent=2)
    os.replace(tmp, path)
    os.remove(src)
    print(f"Saved Guardian {name} put back; the one it replaced is kept as {os.path.basename(keep)}.")
    return rec


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--store")
    a = ap.parse_args()
    if not a.dry_run and m.responder_running():
        raise m.Refused("d1-responder is running; stop the servers before running dress_guardian so direct store edits are not overwritten")
    os.makedirs(m.WORK, exist_ok=True)
    m.ITEMS.update(m.load_items())
    path = a.store or m.store_file()
    with open(path, encoding="utf-8") as f:
        rec = json.load(f)
    if not a.dry_run:
        rec = put_back_saved_guardian(path, rec)
    key, c = m.character(rec)
    obj = m.current_profile(rec)
    worn = m.equipped(obj)
    cls_name = m.guardian_class(obj)
    cls = {"Titan": 0, "Hunter": 1, "Warlock": 2}.get(cls_name, 0)
    peer_i = next((i for i, r in enumerate(c.get("roster", [])) if r["name"].startswith("f0t1-")), None)
    if peer_i is None or not c.get("character"):
        print("The Guardian has no stored peer card or character record yet: nothing to dress.")
        return
    peer = decode_any(PEER_TAG, base64.b64decode(c["roster"][peer_i]["payload"]), "dress-peer")
    card = decode_any(CARD_TAG, base64.b64decode(c["character"]), "dress-card")
    elements = {int(i["soid"], 16): base64.b64decode(i["element"]) for i in c.get("items", [])}

    wanted = {}
    for index, soid in enumerate(worn):
        if not soid:
            continue
        slot = m.instance_slot(obj, soid)
        if slot is None or soid not in elements:
            print(f"  entry {index}: {soid:#x} is equipped but not carried; left as it is")
            continue
        have = struct.unpack_from("<Q", peer, PEER_LIST + ENTRY * index)[0]
        have_card = struct.unpack_from("<Q", card, CARD_LIST + ENTRY * index)[0]
        content = m.entry(obj, slot)[0]
        forced = override_for(content)
        objs = {struct.unpack_from("<H", buf, at + ENTRY * index + 0x0A)[0] for buf, at in ((peer, PEER_LIST), (card, CARD_LIST))}
        # Sparrow and Ghost (entries 10, 11) are always looked up again: their object record comes
        # from the definition (d1-oracle weapon_object, 14 Nov), where 0 used to be written.
        if have == soid and have_card == soid and (forced is None or objs == {forced}) and index not in (VEHICLE_ENTRY, GHOST_ENTRY):
            continue
        wanted[index] = (soid, content)
    changes = unlock_weapon_slots(obj, worn)
    changes += progressions(obj)
    changes += stat_override_tail(obj)
    profile_changed = bool(changes)
    art = art_numbers([elements[s] for s, _ in wanted.values()], cls) if wanted else {}
    for index, (soid, content) in sorted(wanted.items()):
        if content not in art:
            print(f"  entry {index}: no art found for item {content}; left as it is")
            continue
        arrangement, weapon_object, slot_index = art[content]
        if slot_index != index:
            print(f"  entry {index}: item {content} belongs in entry {slot_index}; left as it is")
            continue
        for buf, at in ((peer, PEER_LIST), (card, CARD_LIST)):
            o = at + ENTRY * index
            buf[o:o + ENTRY] = entry_bytes(buf[o:o + ENTRY], soid, content, arrangement, weapon_object)
            # A sparrow without a known record keeps "no object" (0xFFFF): 0 names object-table
            # record 0, not a vehicle, and summoning it crashed.
            if index == VEHICLE_ENTRY and weapon_object == NONE16:
                struct.pack_into("<H", buf, o + 0x0A, NONE16)
        name = m.ITEMS.get(content, {}).get("name") or f"item {content}"
        changes.append(f"entry {index}: {name} (arrangement {arrangement}, weapon object {weapon_object})")
    changes += best_rolls(c)
    changes += weapon_tables(peer, card, worn)
    changes += level_and_light(peer, card)
    changes += write_dyes(peer, card, elements, cls)
    changes += defense(peer, card, c)
    roster_changes, new_roster = roster_card(c, peer)
    changes += roster_changes
    name_changes, new_name = display_name(c)
    changes += name_changes
    grid_changes, grids_touched = grid_items(c)
    changes += grid_changes
    changes += max_items(c)
    changes += item_light(c)
    if not changes and not grids_touched:
        print("The Guardian already holds and wears what is equipped.")
        return
    print("Dressing the Guardian:\n  " + "\n  ".join(changes))
    new_peer = m.encode(PEER_TAG, bytes(peer), "dress-peer")
    new_card = m.encode(CARD_TAG, bytes(card), "dress-card")
    new_profile = m.encode(m.PROFILE_TAG, bytes(obj), "dress-profile") if profile_changed else None
    if a.dry_run:
        print(f"dry run: peer card {len(new_peer)} B, character record {len(new_card)} B"
              f"{f', profile {len(new_profile)} B' if new_profile else ''} encode cleanly; store not written")
        return
    backup = os.path.join(m.BACKUPS, time.strftime("pre-dress-%Y%m%d-%H%M%S"))
    os.makedirs(backup, exist_ok=True)
    for f in glob.glob(os.path.join(os.path.dirname(path), "*.json")):
        shutil.copy2(f, backup)
    c["roster"][peer_i]["payload"] = base64.b64encode(new_peer).decode()
    c["character"] = base64.b64encode(new_card).decode()
    if new_roster:
        c["roster"][new_roster[0]]["payload"] = base64.b64encode(new_roster[1]).decode()
    if new_name:
        c["roster"][new_name[0]]["payload"] = base64.b64encode(new_name[1]).decode()
    if new_profile:
        # The served profile and the decoded object the responder edits, kept together.
        c["profile"] = base64.b64encode(new_profile).decode()
        c["profile_object"] = base64.b64encode(bytes(obj)).decode()
        c["profile_source"] = "item-manager"
        c["profile_stale"] = False
    rec["history"] = (rec.get("history", []) + [{"revision": rec.get("revision", 0) + 1, "at": int(time.time()),
                                                  "what": "item manager: peer card, character record and weapon-slot unlocks follow the equipped items"}])[-200:]
    rec["revision"] = rec.get("revision", 0) + 1
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(rec, f, indent=2)
    shutil.copy2(path, path + ".prev")
    os.replace(tmp, path)
    print(f"Saved (backup in {backup}).")


if __name__ == "__main__":
    try:
        main()
    except m.Refused as e:
        print("Not dressed: " + str(e))

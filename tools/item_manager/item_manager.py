# SPDX-License-Identifier: GPL-2.0-or-later
# D1 item manager, stage 1: a local web page that lists the game's items, gives one to the Guardian
# of the running session, and equips an item it already carries.
#
# It changes nothing in the game's memory. A grant is the same thing a vendor purchase is: the
# Guardian's profile with one more inventory entry, plus the new item's element, both encoded with
# the game's own codec (d1-oracle) and handed to the responder through its on-demand push file
# (D1_PROFILE_PUSH_FILE). The responder sends it to the game on the next keep-alive and records it
# in the player store.
#
# An equip writes one 8-byte entry of the profile's 20-entry equipped array - the single field the
# responder itself edits when it applies an in-game 403 equip (vendor::apply_equip) - and pushes the
# profile the same way. The item stays in the inventory slot it already occupies; the array is what
# names it as worn. Every equip copies the player store to saved-guardian-backups first.
#
# Run:  python item_manager.py     (then open http://127.0.0.1:8777)
import base64
import gzip
import json
import os
import re
import shutil
import struct
import subprocess
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))  # tools/item_manager -> the repository
# HERE too: the embeddable Python the release bundles does not put the script's folder on the path.
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(REPO, "tools", "ps4_setup"))
import d1paths  # noqa: E402


def _local(*parts):
    """A folder under the per-user data folder (%LOCALAPPDATA%/d1reimagined), as the store's default."""
    base = os.environ.get("LOCALAPPDATA") or os.path.join(os.path.expanduser("~"), ".local", "share")
    return os.path.join(base, "d1reimagined", *parts)


def _location(name, default=""):
    """A d1paths location (environment variable or paths.json), or `default` when it is not set."""
    try:
        return str(d1paths.get(name))
    except SystemExit:
        return default


SELF_MAGIC = bytes([0x4F, 0x15, 0x3D, 0x1D])  # first bytes of an encrypted SELF, as the dump's eboot.bin is
RUN_KEYS = ("D1_STORE", "D1_STORE_DIR", "D1_STORE_CONTROL", "D1_PROFILE_PUSH_FILE", "D1_ACCOUNT_PUSH_FILE", "D1_EBOOT", "D1_ORACLE")


# Everything this tool downloads or caches: the item database, icons, codec work files, backups.
DATA = os.environ.get("D1_ITEM_MANAGER_DATA", _local("item-manager"))
STAGING = _location("staging", os.path.join(DATA, "staging"))


def _read_env_file(path):
    found = {}
    try:
        with open(path, encoding="utf-8", errors="replace") as f:
            for raw in f:
                line = raw.strip()
                if "=" not in line or line.startswith("#"):
                    continue
                k, _, v = line.partition("=")
                k, v = k.strip(), v.strip()
                if k in RUN_KEYS and v:
                    found[k] = v
    except OSError:
        pass
    return found


def _find_run(staging=None):
    """The newest run folder (by its env file's modified time) holding server.env or
    server-environment.txt, up to two levels under staging: staging/<run> and staging/<kind>/<run>.
    Returns (run_dir, env_file) or (None, None)."""
    root = str(staging or STAGING)
    if not os.path.isdir(root):
        return None, None
    runs = []
    try:
        level1 = [os.path.join(root, n) for n in os.listdir(root)]
        dirs = []
        for d in level1:
            if os.path.isdir(d):
                dirs.append(d)
                try:
                    dirs.extend(os.path.join(d, n) for n in os.listdir(d) if os.path.isdir(os.path.join(d, n)))
                except OSError:
                    pass
    except OSError:
        return None, None
    for d in dirs:
        for fn in ("server.env", "server-environment.txt"):
            f = os.path.join(d, fn)
            if os.path.isfile(f):
                try:
                    runs.append((os.path.getmtime(f), d, f))
                except OSError:
                    pass
    if not runs:
        return None, None
    runs.sort(reverse=True)
    return runs[0][1], runs[0][2]


def _discover_run_files(staging=None):
    """Find D1_STORE_DIR, D1_STORE_CONTROL, D1_PROFILE_PUSH_FILE, D1_ACCOUNT_PUSH_FILE, D1_EBOOT and
    D1_ORACLE from the newest run folder under staging. "RUN_DIR" names the folder."""
    run_dir, env_file = _find_run(staging)
    if not run_dir:
        return {}
    found = _read_env_file(env_file)
    # The other env file of the same run fills what the first one lacks.
    for fn in ("server.env", "server-environment.txt"):
        other = os.path.join(run_dir, fn)
        if other != env_file and os.path.isfile(other):
            for k, v in _read_env_file(other).items():
                found.setdefault(k, v)
    if "D1_PROFILE_PUSH_FILE" not in found:
        found["D1_PROFILE_PUSH_FILE"] = os.path.join(run_dir, "profile-push.bin")
    if "D1_STORE_CONTROL" not in found:
        found["D1_STORE_CONTROL"] = os.path.join(run_dir, "store-control.txt")
    found["RUN_DIR"] = run_dir
    return found


def is_self(path):
    """True when the file is an encrypted SELF (the dump's eboot.bin), which the oracle cannot read."""
    try:
        with open(path, "rb") as f:
            return f.read(4) == SELF_MAGIC
    except OSError:
        return False


SELF_MESSAGE = ("eboot.bin is the encrypted dump file; run Setup's Prepare game data (or press Play once "
                "on This PC) to make the plain ELF")


def _eboot_choice(run=None):
    """(path, source): env D1_EBOOT, the run's D1_EBOOT, the d1paths `eboot` (plain ELF) location, then
    <game>/eboot.bin. The first three count only when the file exists (the env one always counts)."""
    if os.environ.get("D1_EBOOT"):
        return os.environ["D1_EBOOT"], "env D1_EBOOT"
    run = _discover_run_files() if run is None else run
    if run.get("D1_EBOOT") and os.path.isfile(run["D1_EBOOT"]):
        return run["D1_EBOOT"], "run D1_EBOOT"
    elf = _location("eboot")
    if elf and os.path.isfile(elf):
        return elf, "d1paths eboot"
    return os.path.join(_location("game", DATA), "eboot.bin"), "game eboot.bin"


def _eboot():
    return _eboot_choice()[0]


def _oracle_path(run=None):
    if os.environ.get("D1_ORACLE"):
        return os.environ["D1_ORACLE"]
    run = _discover_run_files() if run is None else run
    if run.get("D1_ORACLE") and os.path.isfile(run["D1_ORACLE"]):
        return run["D1_ORACLE"]
    exe = "d1-oracle.exe" if os.name == "nt" else "d1-oracle"
    if d1paths.is_set("server_bin"):
        return os.path.join(_location("server_bin"), exe)
    return os.path.join(REPO, "ps4", "d1-server", "target", "release", exe)


ORACLE = _oracle_path()
# What d1-oracle reads the game's content from: the plain ELF (D1_EBOOT, or what Setup prepared) and the
# dump's packages/ folder (D1_GAME), unless D1_PKGDIR names it.
EBOOT = _eboot()
_GAME_PKG = os.path.join(_location("game", ""), "packages") if _location("game", "") else ""
PKGDIR = os.environ.get("D1_PKGDIR") or (_GAME_PKG if _GAME_PKG and os.path.isdir(_GAME_PKG)
                                         else os.path.join(os.path.dirname(EBOOT), "packages"))
# The responder's player store and its control and push files: set these to the values the
# responder runs with (D1_STORE_DIR, D1_STORE_CONTROL, D1_PROFILE_PUSH_FILE), or leave them to be
# found from the newest run folder.
STORE_DIR = os.environ.get("D1_STORE_DIR") or _local("player-store")
CONTROL = os.environ.get("D1_STORE_CONTROL", "")
PUSH = os.environ.get("D1_PROFILE_PUSH_FILE", "")
_INITIAL_STORE_DIR, _INITIAL_CONTROL, _INITIAL_PUSH = STORE_DIR, CONTROL, PUSH


def _store_dir():
    if os.environ.get("D1_STORE_DIR") or STORE_DIR != _INITIAL_STORE_DIR:
        return STORE_DIR
    return _discover_run_files().get("D1_STORE_DIR") or STORE_DIR


def _control_path():
    if CONTROL != _INITIAL_CONTROL or os.environ.get("D1_STORE_CONTROL"):
        return CONTROL
    return _discover_run_files().get("D1_STORE_CONTROL") or CONTROL


def _push_path():
    if PUSH != _INITIAL_PUSH or os.environ.get("D1_PROFILE_PUSH_FILE"):
        return PUSH
    return _discover_run_files().get("D1_PROFILE_PUSH_FILE") or PUSH


def _state_path():
    ctrl = _control_path()
    return os.path.splitext(ctrl)[0] + ".state.json" if ctrl else ""


# Backward-compatible module-level paths for companion tools (e.g. dress_guardian.NAME_FILE).
STATE = os.path.splitext(CONTROL)[0] + ".state.json" if CONTROL else ""
GUARDIANS = os.path.join(STORE_DIR, "guardians")
GUARDIAN_SWAP = os.path.join(STORE_DIR, "guardian-swap.json")
NAME_FILE = os.path.join(STORE_DIR, "guardian-name.json")
SAVED_DIR = os.path.join(DATA, "saved-guardian")
BACKUPS = os.path.join(DATA, "saved-guardian-backups")
# content index -> item hash (the names come from the item database)
NAMES = os.path.join(REPO, "ps4", "fixtures", "56578", "items", "item-content-index.tsv")
SOCIAL = os.path.join(REPO, "ps4", "d1-server", "crates", "d1-responder", "data", "social")
WORK = os.path.join(DATA, "work")
PORT = int(os.environ.get("D1_ITEM_MANAGER_PORT", "8777"))

PROFILE_TAG, ITEM_TAG = "0x80801743", "0x80801732"
PROFILE_BYTES, ELEMENT_BYTES = 29560, 184
SLOTS, EQUIPPED = 0x38, 0x2B80
# The client's bucket table (the responder's vendor::BUCKETS): ordinal -> (first slot, count, scope).
BUCKETS = {
    0x05: (0, 20, 0), 0x01: (20, 20, 0), 0x06: (40, 3, 0), 0x07: (43, 10, 0), 0x08: (53, 10, 0),
    0x09: (63, 10, 0), 0x0A: (73, 10, 0), 0x0B: (83, 10, 0), 0x02: (93, 10, 0), 0x03: (103, 10, 0),
    0x04: (113, 10, 0), 0x0C: (123, 10, 0), 0x0F: (133, 10, 0), 0x0D: (143, 10, 0), 0x0E: (153, 10, 0),
    0x11: (163, 5, 0), 0x12: (168, 1, 0), 0x10: (169, 20, 0), 0x14: (189, 20, 0), 0x15: (0, 20, 1),
    0x16: (20, 108, 1), 0x17: (128, 72, 1), 0x18: (200, 108, 1), 0x13: (209, 1, 0), 0x19: (210, 10, 0),
    0x1B: (220, 10, 0), 0x1C: (230, 10, 0), 0x1E: (240, 10, 0), 0x1D: (250, 12, 0), 0x1A: (262, 16, 0),
    0x1F: (308, 1, 1), 0x20: (278, 1, 0), 0x21: (279, 1, 0), 0x22: (309, 1, 1), 0x23: (310, 1, 1),
    0x24: (280, 10, 0), 0x25: (290, 32, 0), 0x26: (311, 1, 1), 0x27: (312, 6, 1),
}
BUCKET_NAMES = {
    1: "Consumables", 2: "Primary Weapons", 3: "Special Weapons", 4: "Heavy Weapons", 5: "Materials",
    6: "Subclass", 7: "Helmet", 8: "Gauntlets", 9: "Chest Armor", 10: "Leg Armor", 11: "Class Armor",
    12: "Ships", 13: "Vehicle", 14: "Ghost", 15: "Mission", 25: "Emblems", 26: "Bounties",
    27: "Shaders", 28: "Emotes", 29: "Ornaments", 30: "Horns",
    31: "Glimmer", 32: "Vanguard Marks", 33: "Crucible Marks", 34: "Silver", 35: "Legendary Marks", 36: "Artifacts", 37: "Ornaments",
}
# D1: the weapon buckets' padlocks, profile completion subs from +0x53C0 (2 = completed; the
# responder's D1_UNLOCK_SLOTS sets them at sign-in): primary 615 (flag 2503), special 616 (2504),
# heavy 614 (2502). An item equipped in a padlocked slot is never in hand and the screen hides it,
# yet a hidden exotic there still blocks equipping another exotic.
PADLOCK_SUBS = {2: 615, 3: 616, 4: 614}
PADLOCK_COMPLETIONS = 0x53C0
TIERS = {2: "Basic", 3: "Common", 4: "Rare", 5: "Legendary", 6: "Exotic"}
CLASSES = {0: "Titan", 1: "Hunter", 2: "Warlock", 3: "Any"}

# ── the Library places ──────────────────────────────────────────────────────────────────────
# Classified from the item's own type and Bungie's own bucket, never from the container it is
# served in: a vendor's page files shaders, sparrows and even armour under "Emotes", which is
# what puts things in the wrong place.
WEAPON_TYPES = {
    "Auto Rifle", "Scout Rifle", "Hand Cannon", "Pulse Rifle", "Sniper Rifle", "Shotgun",
    "Fusion Rifle", "Rocket Launcher", "Machine Gun", "Sidearm", "Sword",
}
ARMOR_TYPES = {"Helmet", "Gauntlets", "Chest Armor", "Leg Armor", "Titan Mark", "Warlock Bond", "Hunter Cloak"}
CONSUMABLE_TYPES = {
    "Consumable", "Material", "Material Exchange", "Currency", "Vehicle Upgrade", "Summoning Rune",
    "Sweets", "Candy", "Candy Satchel", "Junk", "Mystery Bag", "Buff", "Silver Dust",
}
CONSUMABLE_BUCKETS = {
    "BUCKET_CONSUMABLES", "BUCKET_MATERIALS", "BUCKET_HIDDEN", "BUCKET_CURRENCY_GLIMMER",
    "BUCKET_CURRENCY_FACTION_PVE", "BUCKET_CURRENCY_FACTION_PVP", "BUCKET_CURRENCY_SILVER",
    "BUCKET_CURRENCY_LEGENDARY",
}
EMOTE_TYPES = {"Emote", "Emote Bundle"}
QUESTS_TYPES = {
    "Package", "Bounty Reward", "Crucible Bounty", "Exotic Weapon Bounty", "Reef Bounty",
    "Completed Crucible Bounty", "Completed Vanguard Bounty", "Completed Iron Banner Bounty",
    "Completed Reef Bounty", "Treasure Map", "Mission Reward", "Invitation", "Quest Step",
    "Daily Reward", "Trials of Osiris", "Trials Reward", "Commendation", "Faction Badge",
    "Armsday Order", "Bribe", "Camera", "Refer-a-Friend Package", "Weapons Package", "Equipment",
    "Curio", "Relic", "Scorecard", "Book", "Vex Technology", "Queen's Orders", "Armor Package",
    "Message from Special Orders", "Message from Bungie", "Message from Zavala",
    "Message from Cayde-6", "Message from Ikora Rey",
}


def place_of(item):
    """Which Library place an item belongs to."""
    t, name, b = item.get("type") or "", item.get("name") or "", item.get("item_bucket") or ""
    low = (t + " " + name).lower()
    if t == "Mask":
        return "masks"
    if t in EMOTE_TYPES or b == "BUCKET_EMOTES":
        return "emotes"
    if "engram" in low:
        return "engrams"
    if t in WEAPON_TYPES or b in ("BUCKET_PRIMARY_WEAPON", "BUCKET_SPECIAL_WEAPON", "BUCKET_HEAVY_WEAPON"):
        return "weapons"
    if t in ARMOR_TYPES or b in ("BUCKET_HEAD", "BUCKET_ARMS", "BUCKET_CHEST", "BUCKET_LEGS", "BUCKET_CLASS_ITEMS"):
        return "armour"
    if t == "Ship" or b == "BUCKET_SHIP":
        return "ships"
    if t == "Vehicle" or t == "Horn" or b in ("BUCKET_VEHICLE", "BUCKET_HORN"):
        return "sparrows"
    if t == "Emblem" or b == "BUCKET_EMBLEM":
        return "emblems"
    if t in ("Armor Shader", "Restore Defaults") or b == "BUCKET_SHADER":
        return "shaders"
    if t in ("Armor Ornament", "Weapon Ornament", "Armor Ornament Token") or b == "BUCKET_MODS":
        return "ornaments"
    if t == "Ghost Shell" or b == "BUCKET_GHOST":
        return "ghosts"
    if t in ("Artifact", "Titan Artifact", "Hunter Artifact", "Warlock Artifact") or b == "BUCKET_ARTIFACT":
        return "artifacts"
    if t in ("Titan Subclass", "Hunter Subclass", "Warlock Subclass") or b == "BUCKET_BUILD":
        return "gear"
    if t in CONSUMABLE_TYPES or b in CONSUMABLE_BUCKETS:
        if b == "BUCKET_HIDDEN" and ("curio" in name.lower() or "relic" in name.lower()):
            return "quests"
        return "consumables"
    if t in QUESTS_TYPES or b in ("BUCKET_BOUNTIES", "BUCKET_MISSION", "BUCKET_TEMPORARY",
                                  "BUCKET_BOOK_SMALL", "BUCKET_BOOK_LARGE"):
        return "quests"
    return "gear"


# Bucket -> index in the profile's 20 x u64 equipped array. This is the responder's measured
# mapping (d1-responder vendor::equipped_index) from the geared fixture; buckets it does not list
# have no known slot and are refused rather than guessed.
EQUIP_INDEX = {0x06: 0, 0x07: 1, 0x08: 2, 0x09: 3, 0x0A: 4, 0x0B: 5,
               0x02: 6, 0x03: 7, 0x04: 8, 0x0D: 10, 0x0E: 11,
               # From the items' own definitions (art-arrangement equip_slot): ship 9, emblem 12,
               # shader 13, emote 14, horn 15, artifact 16.
               0x0C: 9, 0x19: 12, 0x1B: 13, 0x1C: 14, 0x1E: 15, 0x24: 16}
WEAPON_BUCKETS = range(0x02, 0x05)
ARMOR_BUCKETS = range(0x07, 0x0C)
# Equipping a subclass also changes the ability block on the peer card, which a profile push does
# not carry: the screen would name the new subclass while the old abilities stayed in play.
SUBCLASS = 0x06
FIRST_SOID = 0xD100_0000_0001_0001  # this tool's own range, away from the vendors' (…0601)
LOCK = threading.Lock()


class Refused(Exception):
    pass


# ── the codec ───────────────────────────────────────────────────────────────────────────────
class _Ran:
    def __init__(self, stdout, returncode, stderr=""):
        self.stdout, self.returncode, self.stderr = stdout, returncode, stderr


_SERVE = {"proc": None, "eboot": None}
_SERVE_LOCK = threading.Lock()
_SERVE_END = "\x01D1-ORACLE-END"


def _plain_eboot():
    """The ELF the oracle reads; refuses with a plain message when it is the encrypted dump file."""
    path = _eboot()
    if is_self(path):
        raise Refused(SELF_MESSAGE)
    return path


def _served(argv):
    """Run one oracle command in a long-lived `d1-oracle serve` (it keeps the game's executable
    loaded: ~0.2 s a call instead of ~2 s). None when serving is not possible."""
    eboot = _plain_eboot()
    with _SERVE_LOCK:
        p = _SERVE["proc"]
        try:
            if p is None or p.poll() is not None or _SERVE.get("eboot") != eboot:
                if p is not None and p.poll() is None:
                    p.kill()
                p = subprocess.Popen([_oracle_path(), "serve"], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                     stderr=subprocess.DEVNULL, text=True, encoding="utf-8",
                                     env=dict(os.environ, D1_EBOOT=eboot),
                                     creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
                _SERVE["proc"] = p
                _SERVE["eboot"] = eboot
            p.stdin.write(json.dumps({"args": argv, "cwd": os.getcwd()}) + "\n")
            p.stdin.flush()
            out = []
            while True:
                line = p.stdout.readline()
                if not line:
                    raise OSError("the oracle stopped")
                if _SERVE_END in line:
                    head, _, tail = line.partition(_SERVE_END)
                    out.append(head)
                    code, _, err = tail.strip().partition(" ")
                    if "unrecognized subcommand 'serve'" in err:
                        return None
                    return _Ran("".join(out), int(code or 1), err)
                out.append(line)
        except (OSError, ValueError):
            _SERVE["proc"] = None
            return None


def _oracle(args):
    ran = _served(["object"] + args)
    if ran is not None:
        return ran
    env = dict(os.environ, D1_EBOOT=_plain_eboot())
    return subprocess.run([_oracle_path(), "object"] + args, capture_output=True, text=True, env=env,
                          creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))


CACHE = {}


def decode(tag, payload, name, size):
    """Decode with the game's codec. Each call starts the codec (about two seconds), so results are kept."""
    key = (tag, bytes(payload))
    if key not in CACHE:
        if len(CACHE) > 400:
            CACHE.clear()
        CACHE[key] = bytes(_decode(tag, payload, name, size))
    return bytearray(CACHE[key])


def _decode(tag, payload, name, size):
    src, obj = os.path.join(WORK, name + ".bin"), os.path.join(WORK, name + ".obj")
    with open(src, "wb") as f:
        f.write(payload)
    if os.path.exists(obj):
        os.remove(obj)
    _oracle(["--tag", tag, "--decode-file", src, "--out-obj", obj])
    if not os.path.exists(obj):
        raise Refused(f"the game's codec could not read the {name}")
    with open(obj, "rb") as f:
        o = f.read()
    if len(o) != size:
        raise Refused(f"the decoded {name} is {len(o)} bytes, expected {size}")
    return bytearray(o)


def encode(tag, obj, name):
    src, out = os.path.join(WORK, name + "-new.obj"), os.path.join(WORK, name + "-new.bin")
    with open(src, "wb") as f:
        f.write(obj)
    if os.path.exists(out):
        os.remove(out)
    r = _oracle(["--tag", tag, "--obj-file", src, "--out", out])
    # The oracle decodes its own output again and says IDENTICAL when it gives the same object.
    if "IDENTICAL" not in r.stdout or not os.path.exists(out):
        last = (r.stdout.strip().splitlines() or ["no output"])[-1]
        raise Refused(f"the game's codec refused the new {name}: {last}")
    with open(out, "rb") as f:
        return f.read()


# ── tables ──────────────────────────────────────────────────────────────────────────────────
MANIFEST = os.environ.get("D1_DIM_MANIFEST_DIR", os.path.join(DATA, "manifest"))
ICONS = os.path.join(DATA, "icons")
DAMAGE = {1: "Kinetic", 2: "Arc", 3: "Solar", 4: "Void"}
# Stats shown on the detail panel, in this order when the item has them.
SHOWN_STATS = ["Attack", "Defense", "Light", "Impact", "Rate of Fire", "Range", "Stability", "Reload", "Magazine",
               "Charge Rate", "Blast Radius", "Velocity", "Speed", "Efficiency", "Energy", "Intellect", "Discipline",
               "Strength", "Durability", "Boost"]


def load_manifest():
    """Bungie's public Destiny 1 item database (DIM's archive), when it has been downloaded: by item hash."""
    import gzip
    import zlib
    try:
        with gzip.open(os.path.join(MANIFEST, "d1-manifest-base.json.gz")) as f:
            base = json.load(f)
        with gzip.open(os.path.join(MANIFEST, "d1-manifest-strings-en.json.gz")) as f:
            text = json.load(f)
    except (OSError, ValueError, EOFError, zlib.error):  # missing, or a download that did not finish
        return {}
    if "DestinyInventoryItemDefinition" not in base or "DestinyInventoryItemDefinition" not in text:
        return {}
    stat_names = {int(k): v.get("statName", "") for k, v in text.get("DestinyStatDefinition", {}).items()}
    buckets = {int(k): v.get("bucketIdentifier") or ""
               for k, v in base.get("DestinyInventoryBucketDefinition", {}).items()}
    out = {}
    for key, d in base["DestinyInventoryItemDefinition"].items():
        t = text["DestinyInventoryItemDefinition"].get(key, {})
        stats = {}
        for h, v in (d.get("stats") or {}).items():
            n = stat_names.get(int(h))
            if n in SHOWN_STATS and (v.get("value") or v.get("maximum")):
                lo, hi = v.get("minimum", 0), v.get("maximum", 0)
                stats[n] = f"{lo}-{hi}" if lo != hi else str(v.get("value", hi))
        icon = os.path.basename(d.get("icon") or "") if d.get("hasIcon") else ""
        banner = os.path.basename(d.get("secondaryIcon") or "")  # an emblem's full banner
        if banner == "missing_icon.png":  # Bungie's placeholder for items that have no banner
            banner = ""
        out[int(key)] = {
            "banner": banner,
            "name": (t.get("itemName") or "").strip(), "type": t.get("itemTypeName") or "",
            "about": t.get("itemDescription") or "", "icon": icon,
            "damage": next((DAMAGE[x] for x in d.get("damageTypes") or [] if x in DAMAGE), ""),
            "stats": [[n, stats[n]] for n in SHOWN_STATS if n in stats],
            # The item's own bucket, from Bungie's data. The container it is served in
            # (items.tsv) is a vendor page, not the item's kind.
            "bucket": buckets.get(d.get("bucketTypeHash"), ""),
            "bucket_hash": d.get("bucketTypeHash") or 0,
        }
    return out


# Whether the public names are there, and what to tell the page when they are not.
NAMES_STATUS = {"names": False, "message": ""}
NO_FETCH = lambda: os.environ.get("D1_ITEM_MANAGER_NO_FETCH") == "1"  # offline: never touch the network


def ensure_names(say=print):
    """Make sure the public item names are in the manifest folder: download them once when missing
    (manifest_fetch.py: DIM's archive, checksum-checked). Never raises; the outcome is in NAMES_STATUS."""
    import manifest_fetch
    if manifest_fetch.missing(MANIFEST):
        if NO_FETCH():
            NAMES_STATUS["message"] = "Item names are not downloaded (downloads are switched off by D1_ITEM_MANAGER_NO_FETCH)."
            return False
        ok, message = manifest_fetch.fetch(MANIFEST, say=say)
        NAMES_STATUS["message"] = "" if ok else message
        if not ok:
            say(message)
        return ok
    NAMES_STATUS["message"] = ""
    return True


def reload_items():
    """Read the item list again (after the names were downloaded)."""
    ITEMS.clear()
    ITEMS.update(load_items())
    NAMES_STATUS["names"] = any(i["name"] for i in ITEMS.values())
    return {"items": len(ITEMS), "named": sum(1 for i in ITEMS.values() if i["name"])}


# Icons come from Bungie's public site on first use and are kept in ICONS. With no internet the page shows
# the letters it always showed; a failed name or an unreachable site is not asked again for a while.
ICON_NAME = re.compile(r"^[A-Za-z0-9_.\-]{1,80}\.(png|jpg)$")
_ICON_NET = {"ip": None, "down_until": 0.0, "missing": {}, "lock": threading.Lock(), "slots": threading.BoundedSemaphore(4)}
ICON_RETRY_SECONDS = 300
ICON_OFFLINE_SECONDS = 60


def lazy_icon(name):
    """Download one icon into ICONS if it is not there. True when it is there afterwards."""
    path = os.path.join(ICONS, name)
    if os.path.isfile(path):
        return True
    if NO_FETCH() or not ICON_NAME.match(name):
        return False
    import http.client
    import icon_net
    now = time.time()
    net = _ICON_NET
    if now < net["down_until"] or now < net["missing"].get(name, 0.0):
        return False
    with net["slots"]:
        try:
            with net["lock"]:
                if net["ip"] is None:
                    net["ip"] = icon_net.real_address()
            os.makedirs(ICONS, exist_ok=True)
            conn = icon_net.Connection(net["ip"], timeout=15)
            try:
                status = icon_net.get_icon(conn, icon_net.ICON_DIR + name, path)
            finally:
                conn.close()
        except (OSError, http.client.HTTPException):
            net["ip"] = None
            net["down_until"] = time.time() + ICON_OFFLINE_SECONDS
            return False
    if status != 200:
        net["missing"][name] = time.time() + ICON_RETRY_SECONDS
    return status == 200


FIXTURES = os.path.join(REPO, "ps4", "fixtures", "56578")


def client_buckets(names, manifest):
    """Where the game keeps each item: the responder's own rule (d1-responder content::bucket_of).

    items.tsv's bucket column disagrees with the game for about half of the items vendors sell, so
    it is not used for placement. The game's bucket is taken where a vendor sale (or its price) or
    the starting kit states it; otherwise Bungie's bucket is translated to the game's number through
    the pairs those rows give, kept only where every pair agrees. Anything else is not placed."""
    by_content = {}
    with open(os.path.join(FIXTURES, "vendor", "vendor-sales.tsv"), encoding="utf-8") as f:
        for line in f:
            if line.startswith("#") or line.startswith("vendor"):
                continue
            p = line.rstrip("\n").split("\t")
            if len(p) != 7:
                continue
            try:
                by_content[int(p[3])] = int(p[4], 16)
            except ValueError:
                continue
            for cost in p[6].split(","):
                q = cost.split(":")
                if cost != "-" and len(q) >= 3:
                    try:
                        by_content[int(q[0])] = int(q[2], 16)
                    except ValueError:
                        pass
    with open(os.path.join(FIXTURES, "characters", "starting-kit-lists.json"), encoding="utf-8") as f:
        for cls in json.load(f)["data"]:
            for i in cls["items"] + cls["alternate_items"]:
                by_content.setdefault(i["index"], i["bucket"])
    pairs = {}
    for c, b in by_content.items():
        h = names.get(c, ("", ""))[0]
        mb = manifest.get(int(h, 16), {}).get("bucket_hash") if h else None
        if not mb:
            continue
        pairs[mb] = b if pairs.get(mb, b) == b else None  # disagreeing rows: no translation
    by_manifest = {mb: b for mb, b in pairs.items() if b is not None}

    def bucket_of(content, bucket_hash):
        if content in by_content:
            return by_content[content]
        return by_manifest.get(bucket_hash)
    return bucket_of


def load_items():
    manifest = load_manifest()
    names = {}
    with open(NAMES, encoding="utf-8") as f:
        for line in f:
            p = line.rstrip("\n").split("\t")
            if len(p) > 1 and p[1].isdigit():
                names[int(p[1])] = (p[0], "")
    bucket_of = client_buckets(names, manifest)
    items = {}
    with open(os.path.join(SOCIAL, "items.tsv"), encoding="utf-8") as f:
        for line in f:
            if line.startswith("#") or line.startswith("content"):
                continue
            p = line.rstrip("\n").split("\t")
            c, bucket, tier, cls, flags, stack, kind = (int(x) for x in p[:7])
            h, name = names.get(c, ("", ""))
            m = manifest.get(int(h, 16), {}) if h else {}
            bucket = bucket_of(c, m.get("bucket_hash"))  # None: the game's bucket is not known
            first, count, scope = BUCKETS.get(bucket, (0, 0, -1))
            icon = m.get("icon", "")
            items[c] = {
                "content": c, "hash": h, "name": m.get("name") or name, "bucket": bucket,
                "slot": BUCKET_NAMES.get(bucket, "Unknown slot" if bucket is None else f"Other ({bucket})"), "tier": tier,
                "rarity": TIERS.get(tier, "None"), "cls": CLASSES.get(cls, "Any"),
                "instanced": bool(flags & 4), "equippable": bool(flags & 2), "stack": stack,
                "kind": kind, "givable": (scope == 0 and bucket in BUCKET_NAMES) or bucket in (31, 34, 35),
                "type": m.get("type", ""), "about": m.get("about", ""), "damage": m.get("damage", ""),
                "stats": m.get("stats", []), "icon_file": icon, "banner_file": m.get("banner", ""),
                "item_bucket": m.get("bucket", ""),
            }
            items[c]["place"] = place_of(items[c])
            # Horns are single items in the game (the stored Duck Horn is an instance, and the
            # responder's character_create notes the manifest's storage for the horn is stale).
            if items[c]["type"] == "Horn":
                items[c]["instanced"] = True
                items[c]["equippable"] = True
    # audit_weapons.py / audit_items.py: what the game's own data says about each weapon and each
    # other equippable item (slot, model, object record, dyes, grid).
    for audit in ("weapon-audit.json", "item-audit.json"):
        try:
            with open(os.path.join(WORK, audit), encoding="utf-8") as f:
                for c, a in json.load(f).items():
                    if int(c) in items:
                        items[int(c)]["works"] = a["ok"]
                        items[int(c)]["problems"] = a["problems"]
                        # Not real equipment: the game gives it no equip slot (unreleased
                        # "Classified" entries) or it is an engram placeholder filed under an
                        # armour bucket (no model). Giving one only clutters the inventory.
                        it = items[int(c)]
                        if any("equipment entry 255" in p for p in a["problems"]) or (
                                "Engram" in (it["name"] or "") and any(p.startswith("no model") for p in a["problems"])):
                            it["givable"] = False
                            it["blocked"] = "The game can't equip this (no slot or no model in its data), so it isn't offered."

        except (OSError, ValueError):
            pass
    return items


ITEMS = {}


# ── the store ───────────────────────────────────────────────────────────────────────────────
def store_file():
    store_dir = _store_dir()
    files = [f for f in os.listdir(store_dir) if f.startswith("account-") and f.endswith(".json")] if os.path.isdir(store_dir) else []
    if not files:
        raise Refused(
            f"No local Guardian store found yet in {store_dir}. In Destiny.exe Settings -> Servers choose 'This PC', "
            "launch Orbit, and sign in once (Item Manager works with This PC servers, not Our servers)."
        )
    return os.path.join(store_dir, sorted(files)[0])


def read_store():
    for _ in range(5):  # the responder replaces the file by rename; a read in between retries
        try:
            with open(store_file(), encoding="utf-8") as f:
                return json.load(f)
        except (json.JSONDecodeError, PermissionError, FileNotFoundError):
            time.sleep(0.2)
    raise Refused("the player store could not be read")


# The character the page shows (the picker), and the one signed in to the game: the responder writes
# the signed-on character to store-control.state.json beside its control file (D1_STORE_CONTROL).
# Changes go to the game only for the signed-in character, so none reaches the wrong one.
SELECTED = {"key": None}
RACES = {0: "Human", 1: "Awoken", 2: "Exo"}
GENDERS = {0: "Male", 1: "Female"}


def signed_in():
    """The character signed in to the game (its SOID as the store writes it), or None."""
    state_file = _state_path()
    if not state_file:
        return None
    try:
        with open(state_file, encoding="utf-8") as f:
            key = json.load(f).get("character")
    except (OSError, ValueError):
        return None
    return key.lower() if key else None


def character(rec):
    if not rec.get("characters"):
        raise Refused("the store has no character yet")
    keys = {k.lower(): k for k in rec["characters"]}
    want = SELECTED["key"] or signed_in()
    key = keys.get(want.lower()) if want else None
    key = key or sorted(rec["characters"])[0]
    return key, rec["characters"][key]


def require_signed_in(rec):
    """Changes only for the character signed in to the game."""
    key, _ = character(rec)
    on = signed_in()
    if on and key.lower() != on:
        raise Refused(f"that change is for {key}, but the game is signed in as {on}: "
                      "sign in as this character to change it (changes only go to the character you are playing)")
    return key


def characters():
    """Every stored character: identity, level, Light and emblem from its character record."""
    try:
        import dress_guardian as d
    except ImportError:
        d = None
    rec = read_store()
    on = signed_in()
    sel, _ = character(rec)
    out = []
    for key, c in sorted(rec.get("characters", {}).items()):
        row = {"key": key, "signed_in": key.lower() == on, "selected": key == sel}
        if d is None:
            row["error"] = "companion dress_guardian module not present"
            out.append(row)
            continue
        try:
            # D1: a Guardian made by character creation has no character record yet; its peer card
            # (roster "f0t1-") holds the same identity at +0x08, its level at +0x30 and its
            # equipment list at +0x218 (the record's +0x250 less 0x38).
            peer = next((r for r in c.get("roster", []) if r.get("name", "").startswith("f0t1-")), None)
            if c.get("character"):
                card = d.decode_any(d.CARD_TAG, base64.b64decode(c["character"]), "pick-card")
                level_at, equipment_at = 0x68, 0x250
            elif peer is not None:
                card = d.decode_any(d.PEER_TAG, base64.b64decode(peer["payload"]), "pick-peer")
                level_at, equipment_at = 0x30, 0x218
            else:
                raise ValueError("no character record or peer card yet")
            race, gender, cls = card[0x08], card[0x09], card[0x0A]
            row.update(race=RACES.get(race, f"race {race}"), gender=GENDERS.get(gender, ""), cls=CLASSES.get(cls, f"class {cls}"),
                       level=struct.unpack_from("<I", card, level_at)[0])
            if level_at == 0x68:
                row["light"] = next((struct.unpack_from("<I", card, 0x870 + 8 * i + 4)[0] for i in range(16) if card[0x870 + 8 * i] == 0), None)
            emblem = struct.unpack_from("<H", card, equipment_at + 64 * 12 + 8)[0]
            e = ITEMS.get(emblem, {})
            row.update(emblem=emblem, emblem_name=e.get("name", ""), emblem_icon=e.get("icon_file", ""), emblem_banner=e.get("banner_file", ""))
        except Exception as ex:  # a character without a record yet still shows
            row["error"] = str(ex)[:120]
        out.append(row)
    return {"characters": out, "signed_in": on}


# Guardians kept aside: the responder saves the Guardian a create replaces (player-store/guardians/),
# and the launch setup (dress_guardian.py) puts a chosen one back at the next launch, keeping the one
# it replaces there in turn. GUARDIAN_SWAP names the file to put back.
def saved_guardians():
    try:
        import dress_guardian as d
    except ImportError:
        return []
    out = []
    store_dir = _store_dir()
    guardians_dir = os.path.join(store_dir, "guardians")
    swap_file = os.path.join(store_dir, "guardian-swap.json")
    try:
        pending = json.load(open(swap_file, encoding="utf-8")).get("file")
    except (OSError, ValueError):
        pending = None
    for name in sorted(os.listdir(guardians_dir), reverse=True) if os.path.isdir(guardians_dir) else []:
        if not name.endswith(".json"):
            continue
        row = {"file": name, "pending": name == pending}
        try:
            with open(os.path.join(guardians_dir, name), encoding="utf-8") as f:
                c = json.load(f)
            card = d.decode_any(d.CARD_TAG, base64.b64decode(c["character"]), "saved-card")
            row.update(race=RACES.get(card[0x08], ""), gender=GENDERS.get(card[0x09], ""), cls=CLASSES.get(card[0x0A], ""),
                       level=struct.unpack_from("<I", card, 0x68)[0],
                       saved=time.strftime("%d %b %H:%M", time.localtime(int(name.split("-")[0]))))
        except Exception as ex:
            row["error"] = str(ex)[:120]
        out.append(row)
    return {"guardians": out}


def choose_saved_guardian(name):
    store_dir = _store_dir()
    guardians_dir = os.path.join(store_dir, "guardians")
    swap_file = os.path.join(store_dir, "guardian-swap.json")
    if not name or os.path.basename(name) != name or not os.path.exists(os.path.join(guardians_dir, name)):
        raise Refused("no such saved Guardian")
    with open(swap_file, "w", encoding="utf-8") as f:
        json.dump({"file": name}, f)
    return {"ok": True, "message": "That Guardian comes back at the next launch; the current one is kept in the saved list."}


def control(command):
    """One store command to the responder (D1_STORE_CONTROL); waits until it has taken it."""
    ctrl = _control_path()
    if not ctrl:
        raise Refused("D1_STORE_CONTROL is not set: launch the game with This PC servers or set D1_STORE_CONTROL")
    if not responder_running():
        raise Refused("the game's servers are not running: launch the game first")
    with open(ctrl, "a", encoding="utf-8") as f:
        f.write(command + "\n")
    for _ in range(20):
        time.sleep(0.25)
        if not os.path.exists(ctrl) or os.path.getsize(ctrl) == 0:
            return {"ok": True, "message": f"{command}: sent to the game"}
    return {"ok": True, "message": f"{command}: written; the servers will apply it within a few seconds"}


def name_file():
    return os.path.join(_store_dir(), "guardian-name.json")


def get_name():
    try:
        with open(name_file(), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {"name": "", "clan": ""}


# The clan the game shows is in the contact cards (0x808018B7, 80 B, stored as "f0t0-<soid>" and "f2t0-<soid>"): +0x10 is
# 27 UTF-16 units (26 and a NUL), +0x46 is 5 (4 and a NUL). Layout: d1-oracle/src/roster.rs OFF_CONTACT_NAME (0x10) and
# OFF_CONTACT_CLAN (0x46), build 56578. The responder keeps the roster inside
# the player store and has no store command for it, so the card is written into the store file itself, which
# is only safe while the responder is stopped (it holds the store in memory and saves it over the file).
CLAN_CARD_TAG, CLAN_CARD_BYTES = "0x808018B7", 0x50
CLAN_NAME_AT, CLAN_NAME_UNITS, CLAN_TAG_AT, CLAN_TAG_UNITS = 0x10, 27, 0x46, 5


def clip_utf16(text, max_units, what="text"):
    """`text` cut to at most `max_units` UTF-16 code units, never inside a surrogate pair. A lone surrogate
    (not valid text) is refused with a plain message."""
    out, used = [], 0
    for ch in text:
        try:
            n = len(ch.encode("utf-16-le")) // 2
        except UnicodeEncodeError:
            raise Refused(f"the clan {what} holds a character that is not valid text (a lone surrogate): remove it")
        if used + n > max_units:
            break
        out.append(ch)
        used += n
    return "".join(out)


def patch_clan_card(card, want):
    """Write {"name": clan name, "clan": tag} into a decoded roster card. Returns what changed (labels)."""
    changes = []
    for at, units, text, label in ((CLAN_NAME_AT, CLAN_NAME_UNITS, want.get("name"), "name"),
                                   (CLAN_TAG_AT, CLAN_TAG_UNITS, want.get("clan"), "tag")):
        if text is None:
            continue
        text = clip_utf16(text, units - 1, label)  # units, not characters; the last unit stays the NUL
        raw = text.encode("utf-16-le").ljust(units * 2, b"\0")
        if bytes(card[at:at + units * 2]) != raw:
            card[at:at + units * 2] = raw
            changes.append(f"clan {label}: {text!r}")
    if len(card) != CLAN_CARD_BYTES:
        raise Refused(f"the roster card is {len(card)} bytes after the clan was written, expected {CLAN_CARD_BYTES}: not saved")
    return changes


# D1: both contact cards carry the clan line: family 0/0 (f0t0, what the character screen's nameplate reads; it
# showed D1Guardian while f2t0 had the saved clan, 10 Dec) and family 2/0 (f2t0). Every one is written so they match.
CLAN_CARD_PREFIXES = ("f0t0-", "f2t0-")


def clan_roster_changes(c, want):
    """(changes, [(roster index, new payload)]) for one stored character: every contact card that differs."""
    changes, new = [], []
    for i, r in enumerate(c.get("roster", [])):
        if not r["name"].startswith(CLAN_CARD_PREFIXES):
            continue
        card = decode(CLAN_CARD_TAG, base64.b64decode(r["payload"]), "clan-card", CLAN_CARD_BYTES)
        got = patch_clan_card(card, want)
        if got:
            changes += [f"{r['name'][:4]} {g}" for g in got]
            new.append((i, encode(CLAN_CARD_TAG, bytes(card), "clan-card")))
    return changes, new


def clan_roster_change(c, want):
    """The first changed contact card (kept for callers that write one): (changes, (index, payload) or None)."""
    changes, new = clan_roster_changes(c, want)
    return changes, (new[0] if new else None)


def apply_clan():
    """Put the saved clan name and tag into the stored Guardian's roster card. Only while the servers are
    stopped. Returns (applied, message)."""
    want = get_name()
    if not (want.get("name") or want.get("clan")):
        return False, "no clan saved"
    if servers_may_run():
        return False, "the servers are running (or could not be checked)"
    try:
        path = store_file()
    except Refused as e:
        return False, str(e)
    with open(path, encoding="utf-8") as f:
        rec = json.load(f)
    changed = False
    for c in rec.get("characters", {}).values():
        changes, new = clan_roster_changes(c, want)
        for i, payload in new:
            c["roster"][i]["payload"] = base64.b64encode(payload).decode()
            changed = True
    if not changed:
        return True, "the stored Guardian already has this clan"
    backup_store("pre-clan")
    rec["history"] = (rec.get("history", []) + [{"revision": rec.get("revision", 0) + 1, "at": int(time.time()),
                                                  "what": "item manager: clan name and tag"}])[-200:]
    rec["revision"] = rec.get("revision", 0) + 1
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(rec, f, indent=2)
    if servers_may_run():  # the game started while the card was being built: leave the store alone
        os.remove(tmp)
        return False, "the servers started meanwhile"
    shutil.copy2(path, path + ".prev")
    os.replace(tmp, path)
    return True, "written into the stored Guardian"


CLAN_SEEN = {"applied": None}  # the (name, tag) last written or checked while the servers were stopped


def watch_clan():
    """A saved clan reaches the store once the servers are stopped, whenever that is: at once if they are
    already stopped, else when the game ends (the page can stay open). Safe to call every few seconds."""
    if responder_running():
        CLAN_SEEN["applied"] = None  # a session may have rewritten the roster: look again after it
        return
    want = get_name()
    key = (want.get("name"), want.get("clan"))
    if key == CLAN_SEEN["applied"] or not any(key):
        return
    try:
        ok, _ = apply_clan()
    except Exception as e:  # keep trying at the next look; the saved file is untouched
        print(f"clan: {type(e).__name__}: {e}")
        return
    if ok:
        CLAN_SEEN["applied"] = key


def set_name(name, clan):
    """The clan name and clan tag (roster card). Saved to guardian-name.json in the store folder, then
    written into the stored Guardian at once when the servers are stopped, or as soon as they stop (the
    responder keeps the store in memory while the game runs). The player's own name is the sign-in name
    (users.json shadnet_npid), which this does not change. The file keeps the keys "name" (clan name)
    and "clan" (clan tag) so files saved before stay valid."""
    name, clan = clip_utf16((name or "").strip(), CLAN_NAME_UNITS - 1, "name"), clip_utf16((clan or "").strip(), CLAN_TAG_UNITS - 1, "tag")
    store_dir = _store_dir()
    os.makedirs(store_dir, exist_ok=True)
    tmp = name_file() + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump({"name": name, "clan": clan}, f)
    os.replace(tmp, name_file())
    CLAN_SEEN["applied"] = None
    what = f"Clan saved as {name or '(no name)'}" + (f" [{clan}]" if clan else "")
    if responder_running():
        return {"ok": True, "applied": False, "message": what + ". The game is running, so it is written into your Guardian "
                "when the servers stop (keep this page open) and shows at the next launch."}
    try:
        ok, why = apply_clan()
    except Refused as e:
        return {"ok": False, "error": what + f", but it could not be written into the Guardian: {e}"}
    if not ok:
        return {"ok": True, "applied": False, "message": what + f". Not written into a Guardian yet: {why}."}
    return {"ok": True, "applied": True, "message": what + ": written into your Guardian; it shows at the next launch."}


# The player's own name is the name the emulator signs in with (D1_PLAYER_NAME; the local servers are told the same
# with --npid). The launcher keeps it in launcher.env, beside its Settings window's keys, and a This PC session takes it
# from there (Start-D1Session.ps1). The same rule as the boot: 3-16 letters, digits, _ or -.
PLAYER_NAME_RE = re.compile(r"^[A-Za-z0-9_-]{3,16}$")


def launcher_env():
    base = os.environ.get("APPDATA") or os.path.join(os.path.expanduser("~"), ".config")
    return os.path.join(base, "d1reimagined", "launcher.env")


def get_player_name():
    try:
        with open(launcher_env(), encoding="utf-8-sig") as f:
            for line in f:
                k, _, v = line.strip().partition("=")
                if k.strip() == "D1_PLAYER_NAME":
                    return v.strip()
    except OSError:
        pass
    return ""


def set_player_name(name):
    name = (name or "").strip()
    if name and not PLAYER_NAME_RE.match(name):
        return {"ok": False, "error": "A player name is 3-16 letters, digits, _ or - (no spaces)."}
    path = launcher_env()
    try:
        with open(path, encoding="utf-8-sig") as f:
            lines = f.read().splitlines()
    except OSError:
        lines = []
    lines = [l for l in lines if l.strip().partition("=")[0].strip() != "D1_PLAYER_NAME"]
    if name:
        lines.append(f"D1_PLAYER_NAME={name}")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path + ".tmp", "w", encoding="utf-8", newline="\r\n") as f:
        f.write("\n".join(lines) + "\n")
    os.replace(path + ".tmp", path)
    shown = name or "D1Guardian (the default)"
    return {"ok": True, "message": f"Player name saved as {shown}; it shows from the next launch."}


def set_xp(kind, value):
    rec = read_store()
    require_signed_in(rec)
    value = max(0, int(value))
    if kind == "guardian":
        return control(f"set-xp {value}")
    if kind == "subclass":
        return control(f"subclass-xp {value}")
    raise Refused("unknown XP kind")


def xp_state(rec, obj):
    """Guardian XP (progression 117) and the equipped subclass's XP, with their caps and levels."""
    import dress_guardian as d
    out = {}
    n = struct.unpack_from("<I", obj, d.PROG_COUNT)[0] & 0x7F
    prog = {struct.unpack_from("<H", obj, d.PROG_AT + d.PROG_STRIDE * k + 12)[0]: struct.unpack_from("<I", obj, d.PROG_AT + d.PROG_STRIDE * k)[0] for k in range(n)}
    with open(d.CURVES, encoding="utf-8") as f:
        steps = next(([int(x) for x in l.rstrip(chr(10)).split(chr(9))[-1].split(",")] for l in f if chr(9) + "character_level" + chr(9) in l), [])
    xp = prog.get(117, 0)
    total, level = 0, 0
    for st in steps:
        total += st
        if xp < total:
            break
        level += 1
    out["guardian"] = {"xp": xp, "cap": sum(steps), "level": level}
    _, c = character(rec)
    sub = equipped(obj)[0]
    item = next((i for i in c.get("items", []) if int(i["soid"], 16) == sub), None)
    if item:
        el = decode(ITEM_TAG, base64.b64decode(item["element"]), "item", ELEMENT_BYTES)
        content = struct.unpack_from("<H", el, 0x24)[0]
        got = d.grid_progression(int(ITEMS.get(content, {}).get("hash", "0"), 16))
        out["subclass"] = {"xp": struct.unpack_from("<I", el, 0x38)[0], "cap": got[1] if got else None,
                           "name": ITEMS.get(content, {}).get("name", ""), "index": struct.unpack_from("<H", el, 0x44)[0]}
    return out


def current_profile(rec):
    _, c = character(rec)
    if not c.get("profile"):
        raise Refused("the store has no profile yet: sign in first")
    return decode(PROFILE_TAG, base64.b64decode(c["profile"]), "profile", PROFILE_BYTES)


def entry(obj, slot):
    e = SLOTS + 32 * slot
    return struct.unpack_from("<H", obj, e)[0], struct.unpack_from("<Q", obj, e + 8)[0], struct.unpack_from("<I", obj, e + 0x10)[0]


def equipped(obj):
    return [struct.unpack_from("<Q", obj, EQUIPPED + 8 * i)[0] for i in range(20)]


# ── equip checks ────────────────────────────────────────────────────────────────────────────
def bucket_of_slot(slot):
    """The character bucket a profile inventory slot belongs to, or None for the vault's."""
    for b, (first, count, scope) in BUCKETS.items():
        if scope == 0 and first <= slot < first + count:
            return b
    return None


def instance_slot(obj, inst):
    """The inventory slot an instance occupies, or None (the game can leave an equipped item unslotted)."""
    for s in range(340):
        if entry(obj, s)[1] == inst:
            return s
    return None


def guardian_class(obj):
    """The Guardian's class from an equipped class-locked piece (subclass first, then armour)."""
    for inst in equipped(obj)[:6]:
        if not inst:
            continue
        s = instance_slot(obj, inst)
        if s is None:
            continue
        cls = ITEMS.get(entry(obj, s)[0], {}).get("cls")
        if cls in ("Titan", "Hunter", "Warlock"):
            return cls
    return None


def check_equip(obj, slot, mine=None):
    """The array index, instance and table row for a carried slot, or Refused with the reason.

    Mirrors the responder's own in-game equip rules (d1-responder inventory_ops::equip): it must be
    a carried, instanced, equippable item whose bucket has a known equipped index, of the Guardian's
    class, and the game allows one exotic weapon and one exotic armour piece at a time.
    """
    if not 0 <= slot < 340:
        raise Refused("no such slot")
    content, inst, _ = entry(obj, slot)
    if content == 0xFFFF or not inst:
        raise Refused("that slot holds no instanced item")
    d = ITEMS.get(content)
    if not d:
        raise Refused(f"item {content} is not in the item table")
    label = d["name"] or f"Item #{content}"
    if not d["equippable"]:
        raise Refused(f"{label} is not equippable")
    bucket = bucket_of_slot(slot)
    if bucket is None:
        raise Refused(f"slot {slot} is not a character bucket")
    if bucket == SUBCLASS:
        raise Refused("equip subclasses in the game's subclass screen: the server then rebuilds your abilities from it")
    index = EQUIP_INDEX.get(bucket)
    if index is None:
        raise Refused(f"{d['slot']} has no known equipment slot yet")
    cls = d.get("cls")
    if cls in ("Titan", "Hunter", "Warlock"):
        mine = mine or guardian_class(obj)
        if mine is None:
            raise Refused("cannot tell your Guardian's class yet (no class gear is equipped)")
        if mine != cls:
            raise Refused(f"{label} is {cls} gear; your Guardian is a {mine}")
    if d["tier"] == 6 and (bucket in WEAPON_BUCKETS or bucket in ARMOR_BUCKETS):
        kind = WEAPON_BUCKETS if bucket in WEAPON_BUCKETS else ARMOR_BUCKETS
        for other in equipped(obj):
            if not other or other == inst:
                continue
            s = instance_slot(obj, other)
            if s is None or bucket_of_slot(s) not in kind:
                continue
            od = ITEMS.get(entry(obj, s)[0], {})
            if od.get("tier") == 6:
                raise Refused(f"only one exotic {'weapon' if kind is WEAPON_BUCKETS else 'armour piece'} at a time: "
                              f"{od['name'] or 'another exotic'} is equipped")
    return index, inst, d


TASKLIST_FAILED = [False]  # the last tasklist call (Linux: the /proc read) failed, so "not running" was not known


def _proc_responder(proc="/proc"):
    """True when a process called d1-responder runs (/proc/<pid>/comm, Linux); None when /proc cannot be read, which is not an answer."""
    try:
        pids = [n for n in os.listdir(proc) if n.isdigit()]
    except OSError:
        return None
    for pid in pids:
        try:
            with open(os.path.join(proc, pid, "comm"), encoding="utf-8", errors="replace") as f:
                if f.read().strip() == "d1-responder":
                    return True
        except OSError:
            continue  # the process ended meanwhile
    return False


def responder_running():
    if os.name != "nt":
        if not sys.platform.startswith("linux"):
            return False
        found = _proc_responder()
        TASKLIST_FAILED[0] = found is None  # the same rule as a failed tasklist: not knowing counts as running
        return bool(found)
    try:
        r = subprocess.run(["tasklist", "/FI", "IMAGENAME eq d1-responder.exe", "/NH"], capture_output=True, text=True,
                           creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    except OSError:
        TASKLIST_FAILED[0] = True
        return False
    TASKLIST_FAILED[0] = r.returncode != 0
    return "d1-responder.exe" in r.stdout


def servers_may_run():
    """True when the responder runs or tasklist (Linux: /proc) could not say: a store write then waits."""
    return responder_running() or TASKLIST_FAILED[0]


def guardian():
    rec = read_store()
    key, c = character(rec)
    obj = current_profile(rec)
    worn = set(equipped(obj)) - {0}
    levels = {}
    has_grid = set()  # D1: items with perks to choose (a talent grid)
    for it in c.get("items", []):
        try:
            el = decode(ITEM_TAG, base64.b64decode(it["element"]), "item", ELEMENT_BYTES)
            levels[int(it["soid"], 16)] = struct.unpack_from("<i", el, 0x18)[0]
            if struct.unpack_from("<H", el, 0x58)[0] != 0xFFFF:
                has_grid.add(int(it["soid"], 16))
        except Refused:
            pass
    mine = guardian_class(obj)
    held = []
    for bucket, (first, count, scope) in BUCKETS.items():
        if scope != 0:
            continue
        for slot in range(first, first + count):
            content, inst, qty = entry(obj, slot)
            if content == 0xFFFF:
                continue
            d = ITEMS.get(content, {})
            try:
                check_equip(obj, slot, mine)
                can, why = True, ""
            except Refused as e:
                can, why = False, str(e)
            sub = PADLOCK_SUBS.get(bucket)
            padlocked = sub is not None and inst in worn and obj[PADLOCK_COMPLETIONS + sub] != 2
            held.append({
                "padlocked": padlocked,
                "slot": slot, "content": content, "name": d.get("name") or f"Item #{content}",
                "where": BUCKET_NAMES.get(bucket, f"Bucket {bucket}"), "rarity": d.get("rarity", "None"),
                "instance": f"{inst:#x}" if inst else "", "quantity": qty, "equipped": inst in worn,
                "level": levels.get(inst), "can_equip": can, "equip_reason": why, "perks": inst in has_grid and has_choices(content),
            })
    held.sort(key=lambda h: h["slot"])
    try:
        xp = xp_state(rec, obj)
    except Exception as e:
        xp = {"error": str(e)[:160]}
    on = signed_in()
    push_path = _push_path()
    return {"character": key, "signed_in": on, "editable": not on or key.lower() == on, "xp": xp, "display": get_name(), "player_name": get_player_name(),
            "revision": rec.get("revision"), "held": held, "running": responder_running(),
            "pending": bool(push_path) and os.path.exists(push_path), "saved": os.path.isdir(SAVED_DIR)}


# ── changes ─────────────────────────────────────────────────────────────────────────────────
def next_soid(rec, obj):
    _, c = character(rec)
    seen = [int(i["soid"], 16) for i in c.get("items", [])]
    seen += [entry(obj, s)[1] for s in range(340)]
    state = os.path.join(DATA, "state.json")
    last = 0
    if os.path.exists(state):
        with open(state, encoding="utf-8") as f:
            last = int(json.load(f).get("last_soid", "0"), 16)
    soid = max([FIRST_SOID - 1, last] + [s for s in seen if s >= FIRST_SOID]) + 1
    os.makedirs(DATA, exist_ok=True)
    with open(state, "w", encoding="utf-8") as f:
        json.dump({"last_soid": f"{soid:#x}"}, f)
    return soid


_GRIDS = None


def grid_for(item_hash):
    """(grid index, active nodes) for an item hash string, or None (no grid, or not readable)."""
    global _GRIDS
    if not item_hash:
        return None
    try:
        import grids
        if _GRIDS is None:
            _GRIDS = grids.Grids(os.path.join(MANIFEST, "d1-manifest-base.json.gz"))
        return _GRIDS.for_item(int(item_hash, 16))
    except Exception as e:  # a grid that cannot be read leaves the item bare, as before
        print(f"grid for {item_hash}: {e}")
        return None


def element_template(rec):
    """A decoded item element to start from: one of the Guardian's own without a talent grid."""
    _, c = character(rec)
    for it in c.get("items", []):
        el = decode(ITEM_TAG, base64.b64decode(it["element"]), "template", ELEMENT_BYTES)
        if struct.unpack_from("<H", el, 0x58)[0] == 0xFFFF:
            return el
    raise Refused("the Guardian has no item to model a new one on")


def session_has_store():
    """True when the running responder keeps a player store (D1_STORE=1, as the responder reads it).

    Read from this process's environment, else from the newest run folder's server env. Without the
    store the responder records nothing, so the store file on disk is not the live profile and a push
    built from it would replace the game's own. Not found means not on."""
    v = os.environ.get("D1_STORE") or _discover_run_files().get("D1_STORE") or ""
    return v.strip() == "1"


def push(profile_obj, item, what):
    """Encode and hand to the responder; wait for the game to take it."""
    push_path = _push_path()
    if not push_path:
        raise Refused("D1_PROFILE_PUSH_FILE is not set: launch the game with This PC servers or set D1_PROFILE_PUSH_FILE")
    if not responder_running():
        raise Refused("the game's servers are not running: launch the game first")
    if not session_has_store():
        # A session without a player store (This PC from the first mission) serves the game's own
        # profile and records nothing: a profile built from the stored Guardian would replace it
        # (tester crash 0.1.12: no progressions, the post-game collector looked one up and faulted).
        raise Refused("this session has no saved Guardian, so items cannot be changed live and nothing was changed. "
                      "Items work in a session started from orbit with a saved Guardian")
    if os.path.exists(push_path):
        raise Refused("the last change is still waiting for the game (is it signed in?). Try again in a moment")
    import dress_guardian
    dress_guardian.ensure_progressions_present(profile_obj)
    profile = encode(PROFILE_TAG, profile_obj, "profile")
    base = os.path.splitext(push_path)[0]
    if item:
        soid, el = item
        with open(base + ".item", "wb") as f:
            f.write(encode(ITEM_TAG, el, "item"))
        with open(base + ".soid", "w") as f:
            f.write(f"{soid:#x}")
    tmp = push_path + ".tmp"
    with open(tmp, "wb") as f:
        f.write(profile)
    os.replace(tmp, push_path)
    for _ in range(40):  # the game's keep-alive comes every few seconds
        if not os.path.exists(push_path):
            return {"ok": True, "delivered": True, "message": what + ": sent to the game"}
        time.sleep(0.5)
    return {"ok": True, "delivered": False,
            "message": what + ": written, but the game has not picked it up yet (it will when it next talks to the server)"}


# ── stat rolls and item Light ───────────────────────────────────────────────────────────────
# D1: an item's stats are not stored numbers. The client derives them from the element's level
# (+0x18) through the stat curves (ps4/fixtures/56578/items/stat-curves.json: Light/Defense/Attack
# 200 at level 40, 400 at level 60) and from its talent grid: random nodes pick their option and
# their stat records' weight from the 8 roll bytes at +0x7E. 0x285924: option = byte % options;
# 0x286D77: weight = lerp(min, max, byte / 255). (The +0x88/+0x98 lists are the definition's own
# stat list, def+0x68, copied by the client's constructor; armour definitions have none.)
# A given item gets level 60 and roll bytes as near 255 as keeps every random node on the option
# it shows now (all bytes 0 = option 0, so a multiple of every option count: 252 for 3 and 4).
MAX_LIGHT_LEVEL = 60  # D1: 400 Attack/Defense, the cap; nothing here makes an item higher


def item_quality(offset):
    """The stat curves' quality bonus at curve offset +0x20 (every curve: -100 -> -10, 250 -> 25)."""
    return max(-10.0, min(25.0, offset / 10.0))


# D1: a Year 1 item's "Upgrade Damage" / "Upgrade Defense" nodes add a talent quality on top of its
# level (0x286890, the active nodes' share of its value, 0x26F400): 25, 30 or 40 on our Year 1 gear,
# so 400 showed as 425, 430 or 440 (the emulator's D1_QUALITY_PROBE=1, 11 Dec). Light leaves that
# term out, so cancelling it with the curve offset dropped Light instead (349). Those nodes carry no
# perk and no stat (manifest: every step affectsQuality, no perkHashes, no statHashes), so they are
# switched off: 400 Attack/Defense and 400 Light, every perk kept.
_UPGRADE_NODES = None


def upgrade_nodes(item_hash):
    """The item's pure quality nodes (Upgrade Damage / Upgrade Defense) by node index, from the manifest."""
    global _UPGRADE_NODES
    if _UPGRADE_NODES is None:
        with gzip.open(os.path.join(MANIFEST, "d1-manifest-base.json.gz")) as f:
            base = json.load(f)
        grids = {}
        for k, g in base["DestinyTalentGridDefinition"].items():
            grids[int(k)] = {n["nodeIndex"] for n in g.get("nodes", [])
                             if n.get("steps") and all(st.get("affectsQuality") and not st.get("perkHashes")
                                                       and not st.get("statHashes") for st in n["steps"])}
        _UPGRADE_NODES = {int(k): grids.get(d.get("talentGridHash") or 0, set())
                          for k, d in base["DestinyInventoryItemDefinition"].items()}
    return _UPGRADE_NODES.get(item_hash, set())


def cap_item_level(el):
    """An item above 400 (level +0x18 plus the quality at +0x20 over 60) becomes exactly 400:
    level 60, curve offset 0. True if changed. Same rule as the responder's cap_item_level."""
    level, offset = struct.unpack_from("<i", el, 0x18)[0], struct.unpack_from("<h", el, 0x20)[0]
    if level + item_quality(offset) <= MAX_LIGHT_LEVEL:
        return False
    struct.pack_into("<i", el, 0x18, MAX_LIGHT_LEVEL)
    struct.pack_into("<h", el, 0x20, 0)
    return True
ROLL_AT, ROLL_BYTES = 0x7E, 8
_RANDOM_OPTIONS = None


def random_options(item_hash):
    """The option counts of the item's random talent nodes (manifest), [] when it has none."""
    global _RANDOM_OPTIONS
    if _RANDOM_OPTIONS is None:
        with gzip.open(os.path.join(MANIFEST, "d1-manifest-base.json.gz")) as f:
            base = json.load(f)
        grids = {int(k): sorted({len(n.get("steps") or []) for n in g.get("nodes", []) if n.get("isRandom") and len(n.get("steps") or []) > 1})
                 for k, g in base["DestinyTalentGridDefinition"].items()}
        _RANDOM_OPTIONS = {int(k): grids.get(d.get("talentGridHash") or 0, []) for k, d in base["DestinyInventoryItemDefinition"].items()}
    return _RANDOM_OPTIONS.get(item_hash, [])


def best_roll(el, item_hash):
    """Level 60 and a best-but-same-options roll for a decoded element with a talent grid. True if changed."""
    changed = cap_item_level(el)
    if struct.unpack_from("<H", el, 0x58)[0] == 0xFFFF:
        return changed
    # Exactly 400: level 60, no curve offset, and the Year 1 upgrade nodes off (upgrade_nodes).
    if struct.unpack_from("<i", el, 0x18)[0] != MAX_LIGHT_LEVEL or struct.unpack_from("<h", el, 0x20)[0] != 0:
        struct.pack_into("<i", el, 0x18, MAX_LIGHT_LEVEL)
        struct.pack_into("<h", el, 0x20, 0)
        changed = True
    for node in upgrade_nodes(item_hash):
        if node < 36 and el[0x5A + node] != 0:
            el[0x5A + node] = 0
            changed = True
    # Undo an earlier experiment (10 Dec) that put Intellect/Discipline/Strength (keys 5, 6, 7) into
    # the definition stat lists at +0x88/+0x98: keep only the other entries.
    count = struct.unpack_from("<H", el, 0x88)[0]
    if 0 < count <= 7 and struct.unpack_from("<I", el, 0x98)[0] == count:
        pairs = [(struct.unpack_from("<H", el, 0x8A + 2 * i)[0], struct.unpack_from("<I", el, 0x9C + 4 * i)[0]) for i in range(count)]
        kept = [p for p in pairs if p[0] not in (5, 6, 7)]
        if len(kept) != len(pairs):
            el[0x88:0x98] = bytes(16)
            el[0x98:0xB8] = bytes(32)
            struct.pack_into("<H", el, 0x88, len(kept))
            struct.pack_into("<I", el, 0x98, len(kept))
            for i, (k, v) in enumerate(kept):
                struct.pack_into("<H", el, 0x8A + 2 * i, k)
                struct.pack_into("<I", el, 0x9C + 4 * i, v)
            changed = True
    if not any(el[ROLL_AT:ROLL_AT + ROLL_BYTES]):
        step = 1
        for n in random_options(item_hash):
            step = step * n // __import__("math").gcd(step, n)
        best = 255 - 255 % step
        if best >= 200:  # else a middling roll: leave the bytes alone
            el[ROLL_AT:ROLL_AT + ROLL_BYTES] = bytes([best]) * ROLL_BYTES
            changed = True
    return changed


# ── perks (talent grids) ────────────────────────────────────────────────────────────────────
# D1: a held item's sights, scopes, perks (or a subclass's abilities) are its talent grid's nodes.
# The page lists them by column; a pick goes to the responder as `talent SOID NODE`, which runs the
# same code as a pick in game (802: player_store::apply_talent_node) and pushes the item. Node order
# is the manifest's nodeIndex: checked on Hawkmoon (grid 949), whose 16 manifest nodes fall into the
# game's exclusive sets column by column (sights 6-8, perks 3-5).
_TALENT_MANIFEST = None
CHOICE_GRIDS = {}  # grid hash -> True when an exclusive set offers two or more shown nodes


def has_choices(content):
    """True when the item's talent grid offers a choice (sights, perks, abilities): the Perks button."""
    try:
        _, items = talent_manifest()
    except (OSError, ValueError, KeyError):
        return False
    return CHOICE_GRIDS.get(items.get(int(ITEMS.get(content, {}).get("hash") or "0", 16), 0), False)


def talent_manifest():
    """{grid hash: [node, ...]} with names, and {item hash: grid hash}, kept after the first read."""
    global _TALENT_MANIFEST
    if _TALENT_MANIFEST is None:
        with gzip.open(os.path.join(MANIFEST, "d1-manifest-base.json.gz")) as f:
            base = json.load(f)
        with gzip.open(os.path.join(MANIFEST, "d1-manifest-strings-en.json.gz")) as f:
            strings = json.load(f).get("DestinyTalentGridDefinition", {})
        grids = {}
        for gh, g in base["DestinyTalentGridDefinition"].items():
            named = strings.get(gh, {}).get("nodes", [])
            nodes = []
            for i, n in enumerate(g.get("nodes", [])):
                step = (n.get("steps") or [{}])[0]
                text = (((named[i] or {}).get("steps") or [{}])[0] or {}) if i < len(named) else {}
                nodes.append({"node": n.get("nodeIndex", i), "column": n.get("column", -1), "row": n.get("row", 0),
                              "name": text.get("nodeStepName") or "", "about": text.get("nodeStepDescription") or "",
                              "icon": os.path.basename(step.get("icon") or "")})
            shown = {n["node"] for n in nodes if n["column"] >= 0}
            choices = any(len([i for i in e.get("nodeIndexes", []) if i in shown]) > 1 for e in g.get("exclusiveSets", []))
            grids[int(gh)] = nodes
            CHOICE_GRIDS[int(gh)] = choices
        items = {int(k): d.get("talentGridHash") or 0 for k, d in base["DestinyInventoryItemDefinition"].items()}
        _TALENT_MANIFEST = (grids, items)
    return _TALENT_MANIFEST


def held_element(rec, obj, slot):
    """(instance, decoded element, item definition) of the held item in `slot`."""
    content, inst, _ = entry(obj, slot)
    if content == 0xFFFF or not inst:
        raise Refused("that slot holds no single item")
    _, c = character(rec)
    it = next((i for i in c.get("items", []) if int(i["soid"], 16) == inst), None)
    if it is None:
        raise Refused("the store has no copy of that item yet (pick it up in game first)")
    return inst, decode(ITEM_TAG, base64.b64decode(it["element"]), "item", ELEMENT_BYTES), ITEMS.get(content, {})


def talent_grid(slot):
    rec = read_store()
    obj = current_profile(rec)
    inst, el, d = held_element(rec, obj, slot)
    grid = struct.unpack_from("<H", el, 0x58)[0]
    if grid == 0xFFFF:
        raise Refused(f"{d.get('name') or 'this item'} has no perks to choose")
    active = el[0x5A:0x5A + 36]
    grids_, items = talent_manifest()
    nodes = grids_.get(items.get(int(d.get("hash") or "0", 16), 0), [])
    import talent_node
    sets = talent_node.sets_of(grid)
    no_set, set_of = sets["no_set"], sets["sets"]
    columns = {}
    for n in nodes:
        i = n["node"]
        if n["column"] < 0 or not 0 <= i < min(36, len(set_of)):
            continue
        choice = set_of[i] != no_set and sum(1 for x in set_of if x == set_of[i]) > 1
        columns.setdefault(n["column"], []).append(dict(n, active=bool(active[i]), choice=choice,
                                                        name=n["name"] or f"Node {i}"))
    return {"slot": slot, "instance": f"{inst:#x}", "name": d.get("name") or "", "grid": grid,
            "columns": [sorted(columns[k], key=lambda n: n["row"]) for k in sorted(columns)]}


def choose_talent(slot, node):
    rec = read_store()
    require_signed_in(rec)
    obj = current_profile(rec)
    inst, el, d = held_element(rec, obj, slot)
    grid = struct.unpack_from("<H", el, 0x58)[0]
    if grid == 0xFFFF:
        raise Refused(f"{d.get('name') or 'this item'} has no perks to choose")
    if not 0 <= node < 36:
        raise Refused("no such perk")
    if el[0x5A + node] == 1:
        return {"ok": True, "message": "already active"}
    backup_store("pre-talent")
    r = control(f"talent {inst:#x} {node}")
    r["message"] = f"{d.get('name') or 'Item'}: perk chosen, sent to the game"
    return r


def backup_store(tag):
    """Copy the player store before a write, keeping the ten most recent copies of this kind."""
    root = BACKUPS
    dest = os.path.join(root, time.strftime(f"{tag}-%Y%m%d-%H%M%S"))
    os.makedirs(dest, exist_ok=True)
    store_dir = _store_dir()
    for f in os.listdir(store_dir):
        if f.endswith(".json"):
            shutil.copy2(os.path.join(store_dir, f), os.path.join(dest, f))
    old = sorted(d for d in (os.listdir(root) if os.path.isdir(root) else []) if d.startswith(tag + "-"))
    for d in old[:-10]:
        shutil.rmtree(os.path.join(root, d), ignore_errors=True)
    return dest


def equip(slot):
    """Point the item's equipped-array entry at it, exactly as the responder does for an in-game equip."""
    rec = read_store()
    require_signed_in(rec)
    obj = current_profile(rec)
    index, inst, d = check_equip(obj, slot)
    label = d["name"] or f"Item #{d['content']}"
    if equipped(obj)[index] == inst:
        return {"ok": True, "message": f"{label} is already equipped"}
    if not responder_running():
        raise Refused("the game's servers are not running: launch the game first")
    push_path = _push_path()
    if push_path and os.path.exists(push_path):
        raise Refused("the last change is still waiting for the game (is it signed in?). Try again in a moment")
    backup = backup_store("pre-equip")
    struct.pack_into("<Q", obj, EQUIPPED + 8 * index, inst)
    result = push(obj, None, f"{label} equipped in {d['slot']} (slot {slot})")
    result["backup"] = backup
    return result


# Account currencies: bucket -> the account inventory slot (the client's bucket table, scope 1).
# Given through the responder's `account-stack` control command, which sets the slot and pushes the
# account. Vanguard (32) and Crucible (33) Marks are character slots 278/279, given as stacks.
ACCOUNT_CURRENCY = {31: 308, 34: 309, 35: 310}


def give_currency(d, quantity):
    rec = read_store()
    require_signed_in(rec)
    slot = ACCOUNT_CURRENCY[d["bucket"]]
    held = rec.get("account", {}).get("slots", {}).get(str(slot))
    have = held[1] if held and held[0] == d["content"] else 0
    total = max(0, min(int(d["stack"]) if d["stack"] > 1 else 2_000_000_000, have + int(quantity)))
    r = control(f"account-stack {slot} {d['content']} {total}")
    r["message"] = f"{d['name']}: {have:,} -> {total:,}. " + r["message"]
    return r


MAX_GIVE_QUANTITY = 99_999


def give(content, quantity, level):
    if quantity < 1 or quantity > MAX_GIVE_QUANTITY:
        raise Refused(f"quantity must be between 1 and {MAX_GIVE_QUANTITY:,}")
    d = ITEMS.get(content)
    if not d:
        raise Refused(f"item {content} is not in the item table")
    if d.get("bucket") in ACCOUNT_CURRENCY:
        return give_currency(d, quantity)
    if d.get("blocked"):
        raise Refused(d["blocked"])
    if not d["givable"]:
        raise Refused(f"{d['slot']} items cannot be given yet (stage 1 covers what the character carries)")
    rec = read_store()
    require_signed_in(rec)
    obj = current_profile(rec)
    first, count, _ = BUCKETS[d["bucket"]]
    slots = range(first, first + count)
    label = d["name"] or f"Item #{content}"
    # Class-locked gear (subclasses, class armour, class weapons) belongs to one class:
    # never put a Hunter's cloak or subclass on a Titan (user, 15 Nov).
    cls = d.get("cls")
    if cls in ("Titan", "Hunter", "Warlock"):
        mine = guardian_class(obj)
        if mine and mine != cls:
            what = "subclass" if d["slot"] == "Subclass" else "gear"
            raise Refused(f"{label} is {cls} {what}; your Guardian is a {mine}")
    if d["instanced"]:
        slot = next((s for s in slots if entry(obj, s)[0] == 0xFFFF), None)
        if slot is None:
            raise Refused(f"{d['slot']} is full: remove something first")
        soid = next_soid(rec, obj)
        el = element_template(rec)
        struct.pack_into("<Q", el, 0x00, soid)
        struct.pack_into("<i", el, 0x18, level)
        cap_item_level(el)
        struct.pack_into("<H", el, 0x24, content)
        # Its talent grid with the default nodes: sights, scope, intrinsic trait (grids.py).
        g = grid_for(d.get("hash"))
        if g:
            import grids
            grids.apply(el, *g)
        if g:
            # A given item starts at its grid progression's cap (subclass, weapon or armour XP), so
            # every node can be chosen: with 0 XP a gun's other sights and barrels stayed locked
            # (observed 14 Nov). Index from the game's progression table.
            try:
                import dress_guardian
                got = dress_guardian.grid_progression(int(d.get("hash") or "0", 16))
            except ImportError:
                got = None
            if got:
                struct.pack_into("<I", el, 0x38, got[1])
                struct.pack_into("<H", el, 0x44, got[0])
        best_roll(el, int(d.get("hash") or "0", 16))  # D1: Light 400 and the best stat roll
        e = SLOTS + 32 * slot
        struct.pack_into("<H", obj, e, content)
        struct.pack_into("<Q", obj, e + 8, soid)
        # An instanced item's slot carries quantity 0, as the game's own profiles, the starter kit
        # and the Breach rifle pickup all have it (notes/ps4-56578-equip-2026-11-01.md).
        struct.pack_into("<I", obj, e + 0x10, 0)
        return push(obj, (soid, el), f"{label} given ({d['slot']}, slot {slot})")
    slot = next((s for s in slots if entry(obj, s)[0] == content), None)
    have = entry(obj, slot)[2] if slot is not None else 0
    if slot is None:
        slot = next((s for s in slots if entry(obj, s)[0] == 0xFFFF), None)
    if slot is None:
        raise Refused(f"{d['slot']} is full: remove something first")
    total = min(have + max(1, quantity), max(1, d["stack"]))
    e = SLOTS + 32 * slot
    struct.pack_into("<H", obj, e, content)
    struct.pack_into("<Q", obj, e + 8, 0)
    struct.pack_into("<I", obj, e + 0x10, total)
    return push(obj, None, f"{label} x{total} ({d['slot']})")


def remove(slot):
    rec = read_store()
    require_signed_in(rec)
    obj = current_profile(rec)
    if not 0 <= slot < 340:
        raise Refused("no such slot")
    content, inst, _ = entry(obj, slot)
    if content == 0xFFFF:
        raise Refused("that slot is already empty")
    if inst and inst in equipped(obj):
        raise Refused("that item is equipped: equip something else in the game first")
    empty = next((s for s in range(340) if entry(obj, s)[0] == 0xFFFF), None)
    e = SLOTS + 32 * slot
    if empty is not None:  # an empty slot exactly as the game's own profile has it
        x = SLOTS + 32 * empty
        obj[e:e + 32] = obj[x:x + 32]
    else:
        obj[e:e + 32] = b"\xff\xff" + bytes(30)
    name = ITEMS.get(content, {}).get("name") or f"Item #{content}"
    return push(obj, None, f"{name} removed")


def keep():
    """Copy the current Guardian's store files into the saved copy (the previous copy is backed up first)."""
    push_path = _push_path()
    if push_path and os.path.exists(push_path):
        raise Refused("a change is still waiting for the game: keep it once it has been delivered")
    read_store()
    if os.path.isdir(SAVED_DIR):
        backup = os.path.join(BACKUPS, time.strftime("%Y%m%d-%H%M%S"))
        shutil.copytree(SAVED_DIR, backup)
    os.makedirs(SAVED_DIR, exist_ok=True)
    store_dir = _store_dir()
    for f in os.listdir(store_dir):
        if f.endswith(".json"):
            shutil.copy2(os.path.join(store_dir, f), os.path.join(SAVED_DIR, f))
    return {"ok": True, "message": "Kept: this Guardian is copied to saved-guardian (the previous copy is in saved-guardian-backups)"}


# ── the page ────────────────────────────────────────────────────────────────────────────────
class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _send(self, code, body, kind="application/json"):
        data = body if isinstance(body, bytes) else json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def _local(self):
        return self.headers.get("Host", "") in (f"127.0.0.1:{PORT}", f"localhost:{PORT}")

    def do_GET(self):
        if not self._local():
            return self._send(403, {"error": "local only"})
        try:
            if self.path in ("/", "/index.html"):
                with open(os.path.join(HERE, "index.html"), "rb") as f:
                    return self._send(200, f.read(), "text/html; charset=utf-8")
            if self.path.startswith("/icon/"):
                name = os.path.basename(self.path)
                path = os.path.join(ICONS, name)
                if not os.path.isfile(path) and not lazy_icon(name):
                    return self._send(404, {"error": "no icon"})
                with open(path, "rb") as f:
                    return self._send(200, f.read(), "image/png" if name.endswith(".png") else "image/jpeg")
            if self.path == "/api/items":
                # An icon not yet on disk is fetched when the page asks for it (lazy_icon); the page
                # shows the item's letters if that fails.
                rows = [dict(i, icon=i["icon_file"], banner=i.get("banner_file", "")) for i in ITEMS.values()]
                return self._send(200, sorted(rows, key=lambda i: (999 if i["bucket"] is None else i["bucket"], -i["tier"], i["name"])))
            if self.path == "/api/guardian":
                with LOCK:
                    return self._send(200, guardian())
            if self.path.startswith("/api/talents?slot="):
                with LOCK:
                    return self._send(200, talent_grid(int(self.path.split("=", 1)[1])))
            if self.path == "/api/status":
                return self._send(200, dict(NAMES_STATUS, items=len(ITEMS)))
            if self.path == "/api/guardians":
                return self._send(200, saved_guardians())
            if self.path == "/api/characters":
                with LOCK:
                    return self._send(200, characters())
            self._send(404, {"error": "not found"})
        except Refused as e:
            self._send(200, {"error": str(e), "running": responder_running()})
        except Exception as e:  # shown on the page rather than lost in a console
            self._send(500, {"error": f"{type(e).__name__}: {e}"})

    def do_POST(self):
        origin = self.headers.get("Origin", "")
        if not self._local() or (origin and origin not in (f"http://127.0.0.1:{PORT}", f"http://localhost:{PORT}")):
            return self._send(403, {"error": "local only"})
        try:
            body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))) or b"{}")
            with LOCK:
                if self.path == "/api/give":
                    level = max(1, min(MAX_LIGHT_LEVEL, int(body.get("level", 40))))
                    return self._send(200, give(int(body["content"]), int(body.get("quantity", 1)), level))
                if self.path == "/api/remove":
                    return self._send(200, remove(int(body["slot"])))
                if self.path == "/api/talent":
                    return self._send(200, choose_talent(int(body["slot"]), int(body["node"])))
                if self.path == "/api/equip":
                    return self._send(200, equip(int(body["slot"])))
                if self.path == "/api/keep":
                    return self._send(200, keep())
                if self.path == "/api/guardians/restore":
                    return self._send(200, choose_saved_guardian(body.get("file")))
                if self.path == "/api/select":
                    SELECTED["key"] = body.get("key") or None
                    return self._send(200, {"ok": True, "selected": SELECTED["key"]})
                if self.path == "/api/names/fetch":
                    if not ensure_names(say=lambda *_: None):
                        return self._send(200, {"ok": False, "error": NAMES_STATUS["message"] or "the download did not finish"})
                    got = reload_items()
                    return self._send(200, {"ok": True, "message": f"{got['named']} items named. Reloading...", **got})
                if self.path == "/api/player-name":
                    return self._send(200, set_player_name(body.get("name")))
                if self.path == "/api/name":
                    return self._send(200, set_name(body.get("name"), body.get("clan")))
                if self.path == "/api/xp":
                    return self._send(200, set_xp(body.get("kind"), body.get("value", 0)))
            self._send(404, {"error": "not found"})
        except Refused as e:
            self._send(200, {"ok": False, "error": str(e)})
        except Exception as e:
            self._send(500, {"ok": False, "error": f"{type(e).__name__}: {e}"})


def check_report():
    """--check: what was found, one line each, then the item count. No traceback for an expected miss."""
    run = _discover_run_files()
    explicit = lambda k: bool(os.environ.get(k))
    print(f"staging folder: {STAGING}")
    print(f"run folder: {run.get('RUN_DIR') or 'none found'}")
    ctrl, push = _control_path(), _push_path()
    print(f"control file: {ctrl or 'not set'}" + (" (env)" if explicit("D1_STORE_CONTROL") else ""))
    print(f"push file: {push or 'not set'}" + (" (env)" if explicit("D1_PROFILE_PUSH_FILE") else ""))
    print(f"oracle: {_oracle_path(run)}" + ("" if os.path.isfile(_oracle_path(run)) else " (missing)"))
    elf, source = _eboot_choice(run)
    status = "SELF (encrypted dump file)" if is_self(elf) else "ELF" if os.path.isfile(elf) else "missing"
    print(f"ELF: {elf} ({source}) status: {status}")
    if status.startswith("SELF"):
        print(SELF_MESSAGE)
    print(f"items: {len(ITEMS)}, {sum(1 for i in ITEMS.values() if i['name'])} named")
    import manifest_fetch
    gone = manifest_fetch.missing(MANIFEST)
    print(f"item names: {'downloaded' if not gone else 'not downloaded (' + ', '.join(gone) + ')'} in {MANIFEST}")
    store_dir = _store_dir()
    accounts = [f for f in os.listdir(store_dir) if f.startswith("account-") and f.endswith(".json")] if os.path.isdir(store_dir) else []
    print(f"player store: {store_dir} ({len(accounts)} Guardian file{'s' if len(accounts) != 1 else ''})" +
          ("" if accounts else ": none yet; choose This PC, launch Orbit and sign in once"))
    if status == "ELF" and os.path.isfile(_oracle_path(run)):
        try:
            print(f"profile: {len(json.dumps(guardian()))} bytes decoded")
        except Refused as e:
            print(f"profile: not read ({e})")
        except Exception as e:
            print(f"profile: not read ({type(e).__name__}: {e})")


def main():
    os.makedirs(WORK, exist_ok=True)
    # Names and descriptions are downloaded once, on the first start (--check only with --fetch).
    if "--check" not in sys.argv or "--fetch" in sys.argv:
        ensure_names()
    ITEMS.update(load_items())
    NAMES_STATUS["names"] = any(i["name"] for i in ITEMS.values())
    if "--check" not in sys.argv:
        print(f"{len(ITEMS)} items, {sum(1 for i in ITEMS.values() if i['name'])} named")
    if "--check" in sys.argv:
        check_report()
        return
    server = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)

    def warm():  # the first read of the Guardian decodes every item once
        try:
            with LOCK:
                guardian()
        except Exception:
            pass
    threading.Thread(target=warm, daemon=True).start()

    def watch():  # a saved clan reaches the Guardian once the servers are stopped
        while True:
            try:
                with LOCK:
                    watch_clan()
            except Exception:
                pass
            time.sleep(5)
    threading.Thread(target=watch, daemon=True).start()
    print(f"D1 item manager: http://127.0.0.1:{PORT}  (close this window to stop)")
    if "--no-browser" not in sys.argv:
        import webbrowser
        webbrowser.open(f"http://127.0.0.1:{PORT}")
    server.serve_forever()


if __name__ == "__main__":
    main()

import importlib.util
from pathlib import Path
import struct
import tempfile
import unittest

REPO = Path(__file__).resolve().parents[1]


def load_item_manager():
    spec = importlib.util.spec_from_file_location("item_manager", REPO / "tools" / "item_manager" / "item_manager.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


class ItemManagerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.im = load_item_manager()

    def test_place_of_and_buckets(self):
        self.assertEqual(self.im.place_of({"type": "Auto Rifle", "name": "Khvostov"}), "weapons")
        self.assertEqual(self.im.place_of({"type": "Helmet", "name": "Mask of the Third Man"}), "armour")
        self.assertEqual(self.im.place_of({"type": "Mask", "name": "Skull Mask"}), "masks")
        self.assertEqual(self.im.place_of({"type": "Armor Shader", "name": "Chatterwhite"}), "shaders")
        self.assertEqual(self.im.place_of({"type": "Ghost Shell", "name": "Generalist Shell"}), "ghosts")
        self.assertEqual(self.im.place_of({"type": "Ship", "name": "Arcadia"}), "ships")
        self.assertEqual(self.im.place_of({"type": "Vehicle", "name": "S-10 Sparrow"}), "sparrows")
        self.assertEqual(self.im.place_of({"type": "Emblem", "name": "Sign of the Elders"}), "emblems")
        self.assertEqual(self.im.place_of({"type": "Emote", "name": "Wave"}), "emotes")
        self.assertEqual(self.im.place_of({"type": "Consumable", "name": "Glimmer", "item_bucket": "BUCKET_CONSUMABLES"}), "consumables")
        self.assertEqual(self.im.place_of({"type": "Encrypted Engram", "name": "Legendary Engram"}), "engrams")
        self.assertEqual(self.im.bucket_of_slot(93), 0x02)
        self.assertIsNone(self.im.bucket_of_slot(339))

    def test_give_quantity_bounds_and_next_soid_in_data_dir(self):
        with self.assertRaises(self.im.Refused):
            self.im.give(1, 0, 40)
        with self.assertRaises(self.im.Refused):
            self.im.give(1, self.im.MAX_GIVE_QUANTITY + 1, 40)

        with tempfile.TemporaryDirectory() as tmp:
            old_data = self.im.DATA
            try:
                self.im.DATA = tmp
                rec = {"characters": {"c1": {"items": []}}}
                obj = bytearray(self.im.PROFILE_BYTES)
                for s in range(340):
                    struct.pack_into("<H", obj, self.im.SLOTS + 32 * s, 0xFFFF)
                soid = self.im.next_soid(rec, obj)
                self.assertGreaterEqual(soid, self.im.FIRST_SOID)
                self.assertTrue((Path(tmp) / "state.json").is_file())
                self.assertFalse((Path(self.im.HERE) / "state.json").exists())
            finally:
                self.im.DATA = old_data

    def test_check_equip_rules_on_synthetic_profile(self):
        im = self.im
        obj = bytearray(im.PROFILE_BYTES)
        for s in range(340):
            struct.pack_into("<H", obj, im.SLOTS + 32 * s, 0xFFFF)

        # Put Titan helmet (content 10) in helmet slot 43 & equip it; Hunter cloak (content 11) in class slot 83;
        # exotic primary (content 12) equipped in slot 93, second exotic primary (content 13) in slot 94;
        # subclass (content 14) in slot 40.
        fake_items = {
            10: {"content": 10, "name": "Titan Helm", "slot": "Helmet", "equippable": True, "cls": "Titan", "tier": 5},
            11: {"content": 11, "name": "Hunter Cloak", "slot": "Class Armor", "equippable": True, "cls": "Hunter", "tier": 5},
            12: {"content": 12, "name": "Exotic One", "slot": "Primary Weapons", "equippable": True, "cls": "Any", "tier": 6},
            13: {"content": 13, "name": "Exotic Two", "slot": "Primary Weapons", "equippable": True, "cls": "Any", "tier": 6},
            14: {"content": 14, "name": "Striker", "slot": "Subclass", "equippable": True, "cls": "Titan", "tier": 5},
        }
        def put_slot(slot, content, inst):
            off = im.SLOTS + 32 * slot
            struct.pack_into("<H", obj, off, content)
            struct.pack_into("<Q", obj, off + 8, inst)

        put_slot(43, 10, 0x101)
        struct.pack_into("<Q", obj, im.EQUIPPED + 8 * 1, 0x101)  # worn helmet
        put_slot(83, 11, 0x102)
        put_slot(93, 12, 0x103)
        struct.pack_into("<Q", obj, im.EQUIPPED + 8 * 6, 0x103)  # worn primary exotic
        put_slot(94, 13, 0x104)
        put_slot(40, 14, 0x105)

        old_items = dict(im.ITEMS)
        im.ITEMS.clear()
        im.ITEMS.update(fake_items)
        try:
            idx, inst, _ = im.check_equip(obj, 43)
            self.assertEqual((idx, inst), (1, 0x101))
            with self.assertRaises(im.Refused):
                im.check_equip(obj, 40)  # subclass blocked
            with self.assertRaises(im.Refused):
                im.check_equip(obj, 83)  # wrong class
            with self.assertRaises(im.Refused):
                im.check_equip(obj, 94)  # second exotic weapon
            with self.assertRaises(im.Refused):
                im.check_equip(obj, 999)
        finally:
            im.ITEMS.clear()
            im.ITEMS.update(old_items)

    def test_host_header_local_guard(self):
        class FakeHandler(self.im.Handler):
            def __init__(self, host):
                self.headers = {"Host": host}
        self.assertTrue(FakeHandler(f"127.0.0.1:{self.im.PORT}")._local())
        self.assertTrue(FakeHandler(f"localhost:{self.im.PORT}")._local())
        self.assertFalse(FakeHandler("evil.example:8777")._local())

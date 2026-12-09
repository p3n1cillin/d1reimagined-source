import importlib.util
import os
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

    def test_discover_run_files_and_missing_store_guidance(self):
        im = self.im
        with tempfile.TemporaryDirectory() as tmp:
            staging = Path(tmp) / "staging"
            older = staging / "play-20261208-010000"
            newer = staging / "play-20261208-020000"
            older.mkdir(parents=True)
            newer.mkdir(parents=True)
            (older / "server.env").write_text("D1_STORE_CONTROL=old_ctrl\nD1_PROFILE_PUSH_FILE=old_push\n", encoding="utf-8")
            (newer / "server-environment.txt").write_text(
                f"D1_STORE_DIR={tmp}/ps\nD1_STORE_CONTROL={newer}/store-control.txt\nD1_PROFILE_PUSH_FILE={newer}/profile-push.bin\n",
                encoding="utf-8",
            )
            import os, time
            now = time.time()
            os.utime(older / "server.env", (now - 10, now - 10))
            os.utime(newer / "server-environment.txt", (now, now))

            old_staging, old_store, old_init_store = im.STAGING, im.STORE_DIR, im._INITIAL_STORE_DIR
            old_ctrl, old_push = im.CONTROL, im.PUSH
            try:
                im.STAGING = str(staging)
                im.STORE_DIR = str(Path(tmp) / "missing-store")
                im._INITIAL_STORE_DIR = im.STORE_DIR
                im.CONTROL = im._INITIAL_CONTROL
                im.PUSH = im._INITIAL_PUSH

                discovered = im._discover_run_files()
                self.assertEqual(discovered["D1_STORE_CONTROL"], f"{newer}/store-control.txt")
                self.assertEqual(discovered["D1_PROFILE_PUSH_FILE"], f"{newer}/profile-push.bin")
                self.assertEqual(im._control_path(), f"{newer}/store-control.txt")
                self.assertEqual(im._push_path(), f"{newer}/profile-push.bin")
                self.assertEqual(im._store_dir(), f"{tmp}/ps")

                with self.assertRaises(im.Refused) as ctx:
                    im.store_file()
                self.assertIn("This PC", str(ctx.exception))
                self.assertIn("Orbit", str(ctx.exception))
                self.assertIn("Our servers", str(ctx.exception))
            finally:
                im.STAGING = old_staging
                im.STORE_DIR = old_store
                im._INITIAL_STORE_DIR = old_init_store
                im.CONTROL = old_ctrl
                im.PUSH = old_push


class ReleaseLayoutTests(unittest.TestCase):
    """The launcher's This PC layout: staging/full-game/<stamp>-play-<stamp>/server.env."""

    @classmethod
    def setUpClass(cls):
        cls.im = load_item_manager()

    def _tree(self, tmp):
        import os
        import time
        staging = Path(tmp) / "staging"
        old = staging / "full-game" / "20260101-000000-play-20260101-000000"
        new = staging / "full-game" / "20260102-000000-play-20260102-000000"
        for d in (old, new):
            d.mkdir(parents=True)
        elf = Path(tmp) / "plain.elf"
        elf.write_bytes(b"\x7fELF" + b"\0" * 12)
        (old / "server.env").write_text("D1_STORE_CONTROL=old_ctrl\nD1_PROFILE_PUSH_FILE=old_push\n", encoding="utf-8")
        (new / "server.env").write_text(
            f"D1_STORE_CONTROL={new}/store-control.txt\nD1_PROFILE_PUSH_FILE={new}/profile-push\n"
            f"D1_ACCOUNT_PUSH_FILE={new}/account-push\nD1_EBOOT={elf}\nD1_ORACLE={tmp}/oracle\n",
            encoding="utf-8")
        now = time.time()
        os.utime(old / "server.env", (now - 100, now - 100))
        os.utime(new / "server.env", (now, now))
        (staging / "play-logonly").mkdir()  # a log-only folder without server.env is ignored
        return staging, old, new, elf

    def test_newest_run_two_levels_down_is_found(self):
        im = self.im
        with tempfile.TemporaryDirectory() as tmp:
            staging, old, new, elf = self._tree(tmp)
            found = im._discover_run_files(str(staging))
            self.assertEqual(found["RUN_DIR"], str(new))
            self.assertEqual(found["D1_STORE_CONTROL"], f"{new}/store-control.txt")
            self.assertEqual(found["D1_PROFILE_PUSH_FILE"], f"{new}/profile-push")
            self.assertEqual(found["D1_ACCOUNT_PUSH_FILE"], f"{new}/account-push")
            self.assertEqual(found["D1_EBOOT"], str(elf))

    def test_env_vars_override_discovered_values(self):
        import os
        from unittest import mock
        im = self.im
        with tempfile.TemporaryDirectory() as tmp:
            staging, old, new, elf = self._tree(tmp)
            old_vals = (im.STAGING, im.CONTROL, im.PUSH, im._INITIAL_CONTROL, im._INITIAL_PUSH)
            try:
                im.STAGING = str(staging)
                im.CONTROL = im._INITIAL_CONTROL = ""
                im.PUSH = im._INITIAL_PUSH = ""
                with mock.patch.dict(os.environ, {}, clear=False):
                    os.environ.pop("D1_STORE_CONTROL", None)
                    os.environ.pop("D1_PROFILE_PUSH_FILE", None)
                    self.assertEqual(im._control_path(), f"{new}/store-control.txt")
                    self.assertEqual(im._push_path(), f"{new}/profile-push")
                with mock.patch.dict(os.environ, {"D1_STORE_CONTROL": "mine_ctrl", "D1_PROFILE_PUSH_FILE": "mine_push"}):
                    im.CONTROL, im.PUSH = "mine_ctrl", "mine_push"
                    self.assertEqual(im._control_path(), "mine_ctrl")
                    self.assertEqual(im._push_path(), "mine_push")
            finally:
                im.STAGING, im.CONTROL, im.PUSH, im._INITIAL_CONTROL, im._INITIAL_PUSH = old_vals

    def test_self_magic_is_detected_with_plain_message(self):
        im = self.im
        with tempfile.TemporaryDirectory() as tmp:
            selfie = Path(tmp) / "eboot.bin"
            selfie.write_bytes(bytes([0x4F, 0x15, 0x3D, 0x1D]) + b"\0" * 8)
            elf = Path(tmp) / "plain.elf"
            elf.write_bytes(b"\x7fELF")
            self.assertTrue(im.is_self(str(selfie)))
            self.assertFalse(im.is_self(str(elf)))
            self.assertFalse(im.is_self(str(Path(tmp) / "missing")))
            self.assertIn("encrypted dump file", im.SELF_MESSAGE)
            self.assertIn("Prepare game data", im.SELF_MESSAGE)
            import os
            from unittest import mock
            with mock.patch.dict(os.environ, {"D1_EBOOT": str(selfie)}):
                with self.assertRaises(im.Refused) as ctx:
                    im._plain_eboot()
                self.assertIn("encrypted dump file", str(ctx.exception))
            with mock.patch.dict(os.environ, {"D1_EBOOT": str(elf)}):
                self.assertEqual(im._plain_eboot(), str(elf))

    def test_elf_resolution_order(self):
        import os
        from unittest import mock
        im = self.im
        with tempfile.TemporaryDirectory() as tmp:
            envelf, runelf, pathelf = (Path(tmp) / n for n in ("env.elf", "run.elf", "paths.elf"))
            for f in (envelf, runelf, pathelf):
                f.write_bytes(b"\x7fELF")
            game = Path(tmp) / "game"
            game.mkdir()
            (game / "eboot.bin").write_bytes(bytes([0x4F, 0x15, 0x3D, 0x1D]))
            run = {"D1_EBOOT": str(runelf)}

            def choose(env, loc, run_):
                with mock.patch.dict(os.environ, env), \
                        mock.patch.object(im, "_location", lambda n, d="": loc.get(n, d)):
                    os.environ.pop("D1_EBOOT", None) if "D1_EBOOT" not in env else None
                    return im._eboot_choice(run_)
            loc = {"eboot": str(pathelf), "game": str(game)}
            self.assertEqual(choose({"D1_EBOOT": str(envelf)}, loc, run)[0], str(envelf))
            self.assertEqual(choose({}, loc, run)[0], str(runelf))
            self.assertEqual(choose({}, loc, {})[0], str(pathelf))
            self.assertEqual(choose({}, {"game": str(game), "eboot": str(Path(tmp) / "none")}, {})[0],
                             str(game / "eboot.bin"))

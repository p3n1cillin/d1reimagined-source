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


def _fake_manifest(folder, item_hash, name, icon="/common/destiny_content/icons/abc123.jpg"):
    """A tiny stand-in for DIM's two archives with one item (the real ones are never in the repository)."""
    import gzip
    import json
    os.makedirs(folder, exist_ok=True)
    key = str(int(item_hash, 16))
    # bucketTypeHash below is a fixture value, not a real bucket.
    base = {"DestinyInventoryItemDefinition": {key: {"hasIcon": True, "icon": icon, "bucketTypeHash": 1498876634}},
            "DestinyInventoryBucketDefinition": {}}
    text = {"DestinyInventoryItemDefinition": {key: {"itemName": name, "itemTypeName": "Auto Rifle",
                                                    "itemDescription": "A test rifle."}},
            "DestinyStatDefinition": {}}
    for fn, doc in (("d1-manifest-base.json.gz", base), ("d1-manifest-strings-en.json.gz", text)):
        with gzip.open(os.path.join(folder, fn), "wt", encoding="utf-8") as f:
            json.dump(doc, f)


class ManifestFetchTests(unittest.TestCase):
    """Names and descriptions: fetched once into the data folder, checksum-checked, never from the repository."""

    @classmethod
    def setUpClass(cls):
        cls.im = load_item_manager()
        import manifest_fetch
        cls.mf = manifest_fetch

    class _Reply:
        def __init__(self, data):
            self.data = data

        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

        def read(self, n=-1):
            return self.data if n < 0 else self.data[:n]

    def _opener(self, bodies, calls):
        def opener(req, timeout=0):
            calls.append(req.full_url)
            name = req.full_url.rsplit("/", 1)[-1]
            return self._Reply(bodies[name])
        return opener

    def test_pins_are_dim_public_archive_with_sha256(self):
        self.assertTrue(self.mf.BASE_URL.startswith("https://raw.githubusercontent.com/DestinyItemManager/DIM/"))
        self.assertRegex(self.mf.DIM_COMMIT, r"^[0-9a-f]{40}$")
        self.assertEqual(set(self.mf.FILES), {"d1-manifest-base.json.gz", "d1-manifest-strings-en.json.gz"})
        for digest in self.mf.FILES.values():
            self.assertRegex(digest, r"^[0-9a-f]{64}$")

    def test_fetch_saves_verified_files_and_skips_when_present(self):
        import hashlib
        from unittest import mock
        bodies = {"d1-manifest-base.json.gz": b"base-bytes", "d1-manifest-strings-en.json.gz": b"text-bytes"}
        pins = {n: hashlib.sha256(b).hexdigest() for n, b in bodies.items()}
        with tempfile.TemporaryDirectory() as tmp, mock.patch.object(self.mf, "FILES", pins):
            calls = []
            ok, message = self.mf.fetch(tmp, opener=self._opener(bodies, calls), say=lambda *_: None)
            self.assertTrue(ok, message)
            self.assertEqual(len(calls), 2)
            for n, b in bodies.items():
                self.assertEqual((Path(tmp) / n).read_bytes(), b)
                self.assertFalse((Path(tmp) / (n + ".part")).exists())
            calls.clear()
            ok, _ = self.mf.fetch(tmp, opener=self._opener(bodies, calls), say=lambda *_: None)
            self.assertTrue(ok)
            self.assertEqual(calls, [], "nothing is downloaded twice")

    def test_wrong_checksum_is_refused_and_not_kept(self):
        from unittest import mock
        bodies = {"d1-manifest-base.json.gz": b"not the real file", "d1-manifest-strings-en.json.gz": b"x"}
        with tempfile.TemporaryDirectory() as tmp:
            ok, message = self.mf.fetch(tmp, opener=self._opener(bodies, []), say=lambda *_: None)
            self.assertFalse(ok)
            self.assertIn("SHA-256", message)
            self.assertEqual(sorted(os.listdir(tmp)), [])

    def test_no_network_is_a_message_not_a_crash(self):
        def offline(req, timeout=0):
            raise OSError("no route to host")
        with tempfile.TemporaryDirectory() as tmp:
            ok, message = self.mf.fetch(tmp, opener=offline, say=lambda *_: None)
            self.assertFalse(ok)
            self.assertIn("internet", message)
            self.assertEqual(sorted(os.listdir(tmp)), [])

    def test_names_and_icon_filenames_reach_the_item_list(self):
        im = self.im
        from unittest import mock
        with open(os.path.join(im.SOCIAL, "items.tsv"), encoding="utf-8") as f:
            listed = {int(l.split("\t")[0]) for l in f if l[:1].isdigit()}
        with open(im.NAMES, encoding="utf-8") as f:
            rows = (l.split("\t") for l in f if l.startswith("0x"))
            item_hash, content = next((r[0], int(r[1])) for r in rows if int(r[1]) in listed)
        with tempfile.TemporaryDirectory() as tmp:
            _fake_manifest(tmp, item_hash, "Test Rifle")
            with mock.patch.object(im, "MANIFEST", tmp), mock.patch.object(im, "WORK", tmp):
                items = im.load_items()
                self.assertEqual(items[content]["name"], "Test Rifle")
                self.assertEqual(items[content]["icon_file"], "abc123.jpg")
                self.assertEqual(items[content]["about"], "A test rifle.")
            with mock.patch.object(im, "MANIFEST", str(Path(tmp) / "none")), mock.patch.object(im, "WORK", tmp):
                self.assertEqual(im.load_items()[content]["name"], "", "no manifest: numbers, no crash")

    def test_truncated_archive_does_not_crash_the_page(self):
        im = self.im
        from unittest import mock
        with tempfile.TemporaryDirectory() as tmp:
            for n in ("d1-manifest-base.json.gz", "d1-manifest-strings-en.json.gz"):
                (Path(tmp) / n).write_bytes(b"\x1f\x8b\x08\x00 not gzip at all")
            with mock.patch.object(im, "MANIFEST", tmp):
                self.assertEqual(im.load_manifest(), {})

    def test_ensure_names_offline_switch_and_status(self):
        im = self.im
        from unittest import mock
        with tempfile.TemporaryDirectory() as tmp, mock.patch.object(im, "MANIFEST", tmp), \
                mock.patch.dict(os.environ, {"D1_ITEM_MANAGER_NO_FETCH": "1"}):
            self.assertFalse(im.ensure_names(say=lambda *_: None))
            self.assertIn("not downloaded", im.NAMES_STATUS["message"])
            self.assertEqual(os.listdir(tmp), [])


class LazyIconTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.im = load_item_manager()
        import icon_net
        cls.net = icon_net

    def setUp(self):
        self.im._ICON_NET.update(ip=None, down_until=0.0, missing={})

    def _env(self, tmp):
        from unittest import mock
        env = mock.patch.dict(os.environ, {}, clear=False)
        env.start()
        os.environ.pop("D1_ITEM_MANAGER_NO_FETCH", None)
        self.addCleanup(env.stop)
        p = mock.patch.object(self.im, "ICONS", tmp)
        p.start()
        self.addCleanup(p.stop)

    def test_icon_is_fetched_once_then_served_from_disk(self):
        from unittest import mock
        with tempfile.TemporaryDirectory() as tmp:
            self._env(tmp)
            seen = []

            def get_icon(conn, path, dest):
                seen.append(path)
                Path(dest).write_bytes(b"\x89PNG")
                return 200
            with mock.patch.object(self.net, "real_address", return_value="203.0.113.9"), \
                    mock.patch.object(self.net, "Connection", lambda ip, timeout=0: mock.Mock()), \
                    mock.patch.object(self.net, "get_icon", get_icon):
                self.assertTrue(self.im.lazy_icon("abc123.png"))
                self.assertTrue(self.im.lazy_icon("abc123.png"))
            self.assertEqual(seen, ["/common/destiny_content/icons/abc123.png"])

    def test_offline_asks_once_then_backs_off(self):
        from unittest import mock
        with tempfile.TemporaryDirectory() as tmp:
            self._env(tmp)
            with mock.patch.object(self.net, "real_address", side_effect=OSError("offline")) as addr:
                self.assertFalse(self.im.lazy_icon("a1.jpg"))
                self.assertFalse(self.im.lazy_icon("b2.jpg"))
                self.assertEqual(addr.call_count, 1, "an unreachable site is not asked for every icon")

    def test_missing_icon_is_remembered_and_bad_names_refused(self):
        from unittest import mock
        with tempfile.TemporaryDirectory() as tmp:
            self._env(tmp)
            with mock.patch.object(self.net, "real_address", return_value="203.0.113.9"), \
                    mock.patch.object(self.net, "Connection", lambda ip, timeout=0: mock.Mock()), \
                    mock.patch.object(self.net, "get_icon", return_value=404) as get:
                self.assertFalse(self.im.lazy_icon("gone.jpg"))
                self.assertFalse(self.im.lazy_icon("gone.jpg"))
                self.assertEqual(get.call_count, 1)
                for bad in ("../x.png", "a/b.png", "x.exe", ".png", "a b.png"):
                    self.assertFalse(self.im.lazy_icon(bad), bad)
                self.assertEqual(get.call_count, 1)

    def test_page_serves_items_with_icon_names_and_status(self):
        import json
        import threading
        import urllib.request
        from http.server import ThreadingHTTPServer
        from unittest import mock
        im = self.im
        with tempfile.TemporaryDirectory() as tmp:
            self._env(tmp)
            os.environ["D1_ITEM_MANAGER_NO_FETCH"] = "1"
            server = ThreadingHTTPServer(("127.0.0.1", 0), im.Handler)
            threading.Thread(target=server.serve_forever, daemon=True).start()
            self.addCleanup(server.server_close)
            self.addCleanup(server.shutdown)
            item = {"content": 7, "hash": "", "name": "Test Rifle", "bucket": 2, "slot": "Primary Weapons", "tier": 5,
                    "rarity": "Legendary", "cls": "Any", "instanced": True, "equippable": True, "stack": 1, "kind": 1,
                    "givable": True, "type": "Auto Rifle", "about": "", "damage": "", "stats": [],
                    "icon_file": "abc123.jpg", "banner_file": "", "item_bucket": "", "place": "weapons"}
            with mock.patch.object(im, "PORT", server.server_port), mock.patch.dict(im.ITEMS, {7: item}, clear=True), \
                    mock.patch.dict(im.NAMES_STATUS, {"names": True, "message": ""}):
                base = f"http://127.0.0.1:{server.server_port}"
                rows = json.load(urllib.request.urlopen(base + "/api/items"))
                self.assertEqual((rows[0]["name"], rows[0]["icon"]), ("Test Rifle", "abc123.jpg"))
                self.assertTrue(json.load(urllib.request.urlopen(base + "/api/status"))["names"])
                with self.assertRaises(urllib.error.HTTPError) as ctx:
                    urllib.request.urlopen(base + "/icon/abc123.jpg")
                self.assertEqual(ctx.exception.code, 404)
                (Path(tmp) / "abc123.jpg").write_bytes(b"\xff\xd8\xff")
                self.assertEqual(urllib.request.urlopen(base + "/icon/abc123.jpg").read(), b"\xff\xd8\xff")


class ClanTests(unittest.TestCase):
    """The clan field is written into the stored Guardian's roster card, not only into a side file."""

    @classmethod
    def setUpClass(cls):
        cls.im = load_item_manager()

    def test_patch_clan_card_writes_utf16_and_is_idempotent(self):
        im = self.im
        card = bytearray(b"\xaa" * im.CLAN_CARD_BYTES)
        changes = im.patch_clan_card(card, {"name": "Iron Lords", "clan": "IL"})
        self.assertEqual(len(changes), 2)
        self.assertEqual(bytes(card[0x10:0x10 + 20]), "Iron Lords".encode("utf-16-le"))
        self.assertEqual(bytes(card[0x10 + 20:0x10 + 54]), bytes(34), "the rest of the name field is NULs")
        self.assertEqual(bytes(card[0x46:0x4A]), "IL".encode("utf-16-le"))
        self.assertEqual(bytes(card[0x4A:0x50]), bytes(6))
        self.assertEqual(card[0x00], 0xAA, "other fields are untouched")
        self.assertEqual(im.patch_clan_card(card, {"name": "Iron Lords", "clan": "IL"}), [])
        long = im.patch_clan_card(card, {"name": "x" * 40, "clan": "ABCDEFG"})
        self.assertEqual(bytes(card[0x10:0x10 + 52]).decode("utf-16-le"), "x" * 26)
        self.assertEqual(bytes(card[0x46:0x46 + 8]).decode("utf-16-le"), "ABCD")
        self.assertEqual(len(long), 2)

    def _store(self, tmp, running):
        """A one-Guardian store whose roster card the codec stand-ins pass through unchanged."""
        import base64
        import json
        from unittest import mock
        im = self.im
        card = bytes(im.CLAN_CARD_BYTES)
        rec = {"revision": 3, "characters": {"c1": {"roster": [
            {"name": "f2t0-d100000000000001.bin", "payload": base64.b64encode(card).decode()},
            {"name": "f1t0-d100000000000001.bin", "payload": base64.b64encode(b"other").decode()}]}}}
        (Path(tmp) / "account-d100000000000001.json").write_text(json.dumps(rec), encoding="utf-8")
        for p in (mock.patch.object(im, "_store_dir", lambda: tmp),
                  mock.patch.object(im, "BACKUPS", str(Path(tmp) / "backups")),
                  mock.patch.object(im, "responder_running", lambda: running[0]),
                  mock.patch.object(im, "decode", lambda tag, payload, name, size: bytearray(payload)),
                  mock.patch.object(im, "encode", lambda tag, obj, name: bytes(obj))):
            p.start()
            self.addCleanup(p.stop)
        im.CLAN_SEEN["applied"] = None

    def _roster(self, tmp):
        import base64
        import json
        rec = json.loads((Path(tmp) / "account-d100000000000001.json").read_text(encoding="utf-8"))
        return rec, base64.b64decode(rec["characters"]["c1"]["roster"][0]["payload"])

    def test_stopped_servers_the_clan_is_written_into_the_store(self):
        im = self.im
        with tempfile.TemporaryDirectory() as tmp:
            self._store(tmp, [False])
            r = im.set_name("Iron Lords", "IL")
            self.assertTrue(r["ok"] and r["applied"], r)
            rec, card = self._roster(tmp)
            self.assertEqual(card[0x10:0x10 + 20].decode("utf-16-le"), "Iron Lords")
            self.assertEqual(card[0x46:0x4A].decode("utf-16-le"), "IL")
            self.assertEqual(rec["revision"], 4)
            self.assertEqual(rec["characters"]["c1"]["roster"][1]["payload"], "b3RoZXI=", "other roster cards are untouched")
            self.assertTrue((Path(tmp) / "account-d100000000000001.json.prev").is_file())
            self.assertEqual(len(os.listdir(Path(tmp) / "backups")), 1, "the store is backed up first")
            self.assertEqual(im.get_name(), {"name": "Iron Lords", "clan": "IL"})
            again = im.set_name("Iron Lords", "IL")  # unchanged: no second write
            self.assertTrue(again["applied"])
            self.assertEqual(self._roster(tmp)[0]["revision"], 4)

    def test_running_servers_the_clan_waits_and_lands_when_they_stop(self):
        im = self.im
        with tempfile.TemporaryDirectory() as tmp:
            running = [True]
            self._store(tmp, running)
            r = im.set_name("Crota Slayers", "CS")
            self.assertTrue(r["ok"])
            self.assertFalse(r["applied"])
            self.assertIn("servers stop", r["message"])
            rec, card = self._roster(tmp)
            self.assertEqual(rec["revision"], 3, "the store file is not touched while the responder holds it")
            self.assertEqual(card, bytes(im.CLAN_CARD_BYTES))
            im.watch_clan()  # still running: nothing happens
            self.assertEqual(self._roster(tmp)[0]["revision"], 3)
            running[0] = False  # the game ends
            im.watch_clan()
            rec, card = self._roster(tmp)
            self.assertEqual(rec["revision"], 4)
            self.assertEqual(card[0x10:0x10 + 26].decode("utf-16-le"), "Crota Slayers")
            before = (Path(tmp) / "account-d100000000000001.json").read_bytes()
            im.watch_clan()
            self.assertEqual((Path(tmp) / "account-d100000000000001.json").read_bytes(), before, "applied once")

    def test_dress_guardian_uses_the_same_clan_writer(self):
        import base64
        import json
        dg = load_tool_module("dress_guardian")
        im = self.im
        with tempfile.TemporaryDirectory() as tmp:
            (Path(tmp) / "guardian-name.json").write_text(json.dumps({"name": "Zed", "clan": "Z"}), encoding="utf-8")
            from unittest import mock
            c = {"roster": [{"name": "f2t0-x.bin", "payload": base64.b64encode(bytes(80)).decode()}]}
            with mock.patch.object(dg.m, "_store_dir", lambda: tmp), \
                    mock.patch.object(dg.m, "decode", lambda t, p, n, s: bytearray(p)), \
                    mock.patch.object(dg.m, "encode", lambda t, o, n: bytes(o)):
                changes, new = dg.display_name(c)
            self.assertEqual(len(changes), 2)
            self.assertEqual(new[0], 0)
            self.assertEqual(new[1][0x10:0x16].decode("utf-16-le"), "Zed")


def load_tool_module(name):
    import sys
    tool_dir = str(REPO / "tools" / "item_manager")
    if tool_dir not in sys.path:
        sys.path.insert(0, tool_dir)
    spec = importlib.util.spec_from_file_location(name, REPO / "tools" / "item_manager" / f"{name}.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


class CheckReportTests(unittest.TestCase):
    """--check on the tester release layout: full-game run (This PC) next to contained-boot runs (our servers)."""

    @classmethod
    def setUpClass(cls):
        cls.im = load_item_manager()

    def test_check_finds_run_control_and_push_for_a_this_pc_session(self):
        import contextlib
        import io
        from unittest import mock
        im = self.im
        with tempfile.TemporaryDirectory() as tmp:
            staging = Path(tmp) / "cfw-staging"
            run = staging / "full-game" / "20000101-000000-play-20000101-000000"
            (run / "boot").mkdir(parents=True)  # the contained boot's own folder inside the run
            hosted = staging / "contained-boot" / "20000102-000000-play-20000102-000000"
            hosted.mkdir(parents=True)  # a hosted (our servers) run: no server.env, nothing to edit
            (hosted / "relay.log").write_text("x", encoding="utf-8")
            (run / "server.env").write_text(
                f"D1_STORE=1\nD1_STORE_CONTROL={run}/store-control.txt\nD1_PROFILE_PUSH_FILE={run}/profile-push.bin\n"
                f"D1_ORACLE={run}/d1-oracle.exe\n", encoding="utf-8")
            out = io.StringIO()
            with mock.patch.object(im, "STAGING", str(staging)), mock.patch.object(im, "_store_dir", lambda: str(Path(tmp) / "ps")), \
                    mock.patch.object(im, "_eboot_choice", lambda run_=None: (str(Path(tmp) / "none.elf"), "test")), \
                    mock.patch.dict(os.environ, {}, clear=False), contextlib.redirect_stdout(out):
                for k in ("D1_STORE_CONTROL", "D1_PROFILE_PUSH_FILE", "D1_ORACLE"):
                    os.environ.pop(k, None)
                im.check_report()
            text = out.getvalue()
            self.assertIn(f"run folder: {run}", text)
            self.assertIn(f"control file: {run}/store-control.txt", text)
            self.assertIn(f"push file: {run}/profile-push.bin", text)
            self.assertIn("item names:", text)
            self.assertIn("player store:", text)
            self.assertIn("0 Guardian files", text)


class LiveProfileGuardTests(unittest.TestCase):
    """A push never lacks the completion progressions, and never goes into a session without a store."""

    @classmethod
    def setUpClass(cls):
        cls.im = load_item_manager()
        import sys
        sys.path.insert(0, str(REPO / "tools" / "item_manager"))
        import dress_guardian
        cls.dg = dress_guardian

    def profile(self, ids=()):
        dg = self.dg
        obj = bytearray(dg.PROG_AT + dg.PROG_STRIDE * dg.PROG_SLOTS + 64)
        struct.pack_into("<I", obj, dg.PROG_COUNT, 0x80 | len(ids))  # a high bit beside the count
        for k, i in enumerate(ids):
            o = dg.PROG_AT + dg.PROG_STRIDE * k
            struct.pack_into("<I", obj, o, 1000 + k)
            struct.pack_into("<H", obj, o + 12, i)
        return obj

    def table(self, obj):
        dg = self.dg
        n = struct.unpack_from("<I", obj, dg.PROG_COUNT)[0] & 0x7F
        return [(struct.unpack_from("<H", obj, dg.PROG_AT + dg.PROG_STRIDE * k + 12)[0],
                 struct.unpack_from("<I", obj, dg.PROG_AT + dg.PROG_STRIDE * k)[0]) for k in range(n)]

    def test_adds_missing_with_zero_progress_and_keeps_existing(self):
        dg = self.dg
        obj = self.profile([118, 500])
        added = dg.ensure_progressions_present(obj)
        self.assertEqual(sorted(added), sorted(set(dg.REQUIRED_PROGRESSIONS) - {118}))
        t = self.table(obj)
        self.assertEqual(t[:2], [(118, 1000), (500, 1001)])
        self.assertEqual({i for i, _ in t}, set(dg.REQUIRED_PROGRESSIONS) | {500})
        self.assertTrue(all(v == 0 for i, v in t[2:]))
        self.assertEqual(struct.unpack_from("<I", obj, dg.PROG_COUNT)[0] & 0x80, 0x80)

    def test_idempotent(self):
        obj = self.profile()
        self.dg.ensure_progressions_present(obj)
        before = bytes(obj)
        self.assertEqual(self.dg.ensure_progressions_present(obj), [])
        self.assertEqual(bytes(obj), before)

    def test_full_table_is_left_alone(self):
        dg = self.dg
        obj = self.profile([1000 + k for k in range(dg.PROG_SLOTS)])
        before = bytes(obj)
        self.assertEqual(dg.ensure_progressions_present(obj), [])
        self.assertEqual(bytes(obj), before)

    def _push(self, server_env, profile):
        from unittest import mock
        im = self.im
        with tempfile.TemporaryDirectory() as tmp:
            run = Path(tmp) / "full-game" / "run1"
            run.mkdir(parents=True)
            (run / "server.env").write_text(server_env.replace("RUN", str(run)), encoding="utf-8")
            sent = run / "profile-push.bin"
            with mock.patch.object(im, "STAGING", tmp), mock.patch.object(im, "responder_running", lambda: True),                     mock.patch.object(im, "encode", lambda tag, obj, what: bytes(obj)),                     mock.patch.dict(os.environ, {}, clear=False):
                for k in ("D1_STORE", "D1_PROFILE_PUSH_FILE"):
                    os.environ.pop(k, None)
                try:
                    r = im.push(profile, None, "test")
                    err = None
                except im.Refused as e:
                    r, err = None, str(e)
                return r, err, sent.exists()

    def test_push_without_a_store_writes_nothing(self):
        r, err, wrote = self._push("D1_PROFILE_PUSH_FILE=RUN/profile-push.bin\n", self.profile())
        self.assertIsNone(r)
        self.assertIn("no saved Guardian", err)
        self.assertFalse(wrote)

    def test_push_with_a_store_carries_117(self):
        from unittest import mock
        im = self.im
        with tempfile.TemporaryDirectory() as tmp:
            run = Path(tmp) / "full-game" / "run1"
            run.mkdir(parents=True)
            (run / "server.env").write_text(f"D1_STORE=1\nD1_PROFILE_PUSH_FILE={run}/profile-push.bin\n", encoding="utf-8")
            sent = run / "profile-push.bin"
            with mock.patch.object(im, "STAGING", tmp), mock.patch.object(im, "responder_running", lambda: True),                     mock.patch.object(im, "encode", lambda tag, obj, what: bytes(obj)),                     mock.patch.object(im.time, "sleep", lambda s: None), mock.patch.dict(os.environ, {}, clear=False):
                for k in ("D1_STORE", "D1_PROFILE_PUSH_FILE"):
                    os.environ.pop(k, None)
                r = im.push(self.profile(), None, "test")
                self.assertTrue(r["ok"])
                pushed = bytearray(sent.read_bytes())
        self.assertIn(117, {i for i, _ in self.table(pushed)})


class ClanUnitTests(unittest.TestCase):
    """Clan text is cut by UTF-16 units, and a store write never races a running responder."""

    @classmethod
    def setUpClass(cls):
        cls.im = load_item_manager()

    def test_emoji_tag_is_cut_by_units_without_splitting_a_pair(self):
        im = self.im
        smile = chr(0x1F600)  # one character, two UTF-16 units
        card = bytearray(im.CLAN_CARD_BYTES)
        im.patch_clan_card(card, {"name": "A", "clan": "AB" + smile + smile})
        tag = bytes(card[0x46:0x46 + 10]).decode("utf-16-le")
        self.assertEqual(tag.rstrip(chr(0)), "AB" + smile, "4 units: two letters and one whole emoji")
        self.assertEqual(bytes(card[0x46 + 8:0x46 + 10]), bytes(2), "the last unit stays the NUL")
        self.assertEqual(im.clip_utf16(smile * 20, 26), smile * 13)
        self.assertEqual(im.clip_utf16("x" + smile, 2), "x", "a pair that does not fit is dropped whole")
        self.assertEqual(len(card), im.CLAN_CARD_BYTES)

    def test_lone_surrogate_is_refused_with_a_clear_message(self):
        im = self.im
        with self.assertRaises(im.Refused) as ctx:
            im.clip_utf16("ok" + chr(0xD800), 26, "tag")
        self.assertIn("lone surrogate", str(ctx.exception))
        with self.assertRaises(im.Refused):
            im.patch_clan_card(bytearray(im.CLAN_CARD_BYTES), {"name": chr(0xDC00)})

    def test_wrong_card_size_is_refused(self):
        im = self.im
        with self.assertRaises(im.Refused):
            im.patch_clan_card(bytearray(im.CLAN_CARD_BYTES + 1), {"name": "x"})

    def test_linux_responder_is_found_in_proc(self):
        im = self.im
        with tempfile.TemporaryDirectory() as tmp:
            proc = Path(tmp)
            self.assertFalse(im._proc_responder(str(proc)))
            for pid, name in (("101", "bash"), ("102", "d1-responder-x"), ("self", "d1-responder")):
                (proc / pid).mkdir()
                (proc / pid / "comm").write_text(name + "\n", encoding="utf-8")
            (proc / "103").mkdir()  # a process that ended: no comm file
            self.assertFalse(im._proc_responder(str(proc)))  # "self" is not a pid; only a whole name counts
            (proc / "104").mkdir()
            (proc / "104" / "comm").write_text("d1-responder\n", encoding="utf-8")
            self.assertTrue(im._proc_responder(str(proc)))
            self.assertIsNone(im._proc_responder(str(proc / "missing")))  # /proc not readable: not an answer

    def test_tasklist_failure_counts_as_running_and_nothing_is_written(self):
        import json
        from unittest import mock
        im = self.im

        class Failed:
            stdout, returncode = "", 1
        with tempfile.TemporaryDirectory() as tmp:
            (Path(tmp) / "guardian-name.json").write_text(json.dumps({"name": "N", "clan": "C"}), encoding="utf-8")
            store = Path(tmp) / "account-d100000000000001.json"
            store.write_text(json.dumps({"characters": {}}), encoding="utf-8")
            before = store.read_bytes()
            with mock.patch.object(im, "_store_dir", lambda: tmp), mock.patch.object(im.os, "name", "nt"), \
                    mock.patch.object(im.subprocess, "run", lambda *a, **k: Failed()):
                self.assertFalse(im.responder_running())
                self.assertTrue(im.servers_may_run())
                ok, why = im.apply_clan()
            self.assertFalse(ok)
            self.assertIn("could not be checked", why)
            self.assertEqual(store.read_bytes(), before)

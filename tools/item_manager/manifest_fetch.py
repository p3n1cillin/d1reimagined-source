# SPDX-License-Identifier: GPL-2.0-or-later
# Fetches the public item names, descriptions and icon filenames the item manager shows, once, into the
# tester's own data folder.
#
# Source: Bungie's final Destiny 1 API manifest as the Destiny Item Manager project (DIM, MIT licence,
# https://github.com/DestinyItemManager/DIM) keeps it in src/data/d1/manifests/. The two archives are
# Bungie's data, not ours: they are never part of this repository or of a release. They are downloaded at
# runtime, from a pinned DIM commit, and kept only in the local data folder. Each file is checked against
# the SHA-256 below before it is used; a file that does not match is thrown away.
#
# Run by hand:  python manifest_fetch.py [FOLDER]      (default: the item manager's manifest folder)
import hashlib
import os
import sys
import urllib.request

# The D1 manifest is final (Bungie's D1 API is closed), so one pinned commit stays valid.
DIM_COMMIT = "8173a93f14d82d45dd7b73c8ba3e2a6190431a6d"
BASE_URL = f"https://raw.githubusercontent.com/DestinyItemManager/DIM/{DIM_COMMIT}/src/data/d1/manifests/"
FILES = {
    "d1-manifest-base.json.gz": "4cb1c9cf7ccd4ab226d5dd895e045b1655e02e24e34b3ac0f3c168d81c4fa6b7",
    "d1-manifest-strings-en.json.gz": "91fb5e1e386577eb0ac2bef14f1b5c825d099cdc94ea2a9f800c578ed5be3181",
}
MAX_BYTES = 20 * 1024 * 1024  # the larger file is about 2 MB; anything far bigger is not it
USER_AGENT = "d1-item-manager manifest fetch"


def missing(folder):
    """The manifest files not yet in `folder`."""
    return [n for n in FILES if not os.path.isfile(os.path.join(folder, n))]


def _download(url, opener):
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with opener(req, timeout=60) as r:
        data = r.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise OSError("the download is larger than expected")
    return data


def fetch(folder, opener=urllib.request.urlopen, say=print):
    """Download what is missing into `folder`. Returns (ok, message); never raises for a network or
    checksum problem. `opener` is urllib.request.urlopen (tests pass a stand-in)."""
    todo = missing(folder)
    if not todo:
        return True, "The item names and descriptions are already downloaded."
    try:
        os.makedirs(folder, exist_ok=True)
    except OSError as e:
        return False, f"Cannot create {folder}: {e}"
    say("First start: downloading the public item names and descriptions (about 3 MB, once) from the "
        "Destiny Item Manager project's archive of Bungie's Destiny 1 data...")
    for name in todo:
        try:
            data = _download(BASE_URL + name, opener)
        except Exception as e:  # no network, a proxy, GitHub down: the page still works, with numbers
            return False, f"Could not download {name} ({type(e).__name__}: {e}). Items show as numbers until it is downloaded; check the internet connection and try again."
        got = hashlib.sha256(data).hexdigest()
        if got != FILES[name]:
            return False, f"{name} does not match the expected SHA-256 ({got}); it was not used."
        dest = os.path.join(folder, name)
        part = dest + ".part"
        try:
            with open(part, "wb") as f:
                f.write(data)
            os.replace(part, dest)
        except OSError as e:
            return False, f"Could not save {name}: {e}"
        say(f"  saved {name}")
    return True, "Downloaded the item names and descriptions."


if __name__ == "__main__":
    target = sys.argv[1] if len(sys.argv) > 1 else None
    if target is None:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        import item_manager
        target = item_manager.MANIFEST
    ok, message = fetch(target)
    print(message)
    sys.exit(0 if ok else 1)

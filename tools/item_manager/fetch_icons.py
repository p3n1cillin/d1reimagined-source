# SPDX-License-Identifier: GPL-2.0-or-later
# Downloads the item icons for the D1 item manager from Bungie's public site into the icons folder.
#
# This PC's hosts file points www.bungie.net at 127.0.0.1 (so the game reaches the private server),
# so the name cannot be used the normal way here. This script asks a public DNS server for the real
# address and connects to that, still checking the site's certificate against the name
# www.bungie.net. It changes nothing on the PC: no hosts edit, no game files, only pictures written
# to the icons folder. Already-downloaded icons are skipped, so it can be stopped and run again.
#
# Run:  python fetch_icons.py
import gzip
import http.client
import json
import os
import re
import socket
import ssl
import subprocess
import sys
import threading
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import item_manager as m  # noqa: E402  (the paths)

MANIFEST = os.path.join(m.MANIFEST, "d1-manifest-base.json.gz")
ICONS = m.ICONS
HOST = "www.bungie.net"
DNS = "1.1.1.1"
THREADS = 4


def real_address():
    """www.bungie.net's public IPv4 address, from a public DNS server (nslookup does not read the hosts file)."""
    out = subprocess.run(["nslookup", HOST, DNS], capture_output=True, text=True).stdout
    answer = out.split("Name:", 1)[-1] if "Name:" in out else ""
    for ip in re.findall(r"\b(\d{1,3}(?:\.\d{1,3}){3})\b", answer):
        if not ip.startswith("127.") and ip != DNS:
            return ip
    sys.exit(f"Could not find {HOST}'s address (is the internet connected?).\n{out}")


class Connection(http.client.HTTPSConnection):
    """An HTTPS connection to a given address, verified as HOST."""

    def __init__(self, ip):
        super().__init__(HOST, timeout=30, context=ssl.create_default_context())
        self.ip = ip

    def connect(self):
        raw = socket.create_connection((self.ip, 443), timeout=30)
        self.sock = self._context.wrap_socket(raw, server_hostname=HOST)


def icon_paths():
    with gzip.open(MANIFEST) as f:
        items = json.load(f)["DestinyInventoryItemDefinition"]
    paths = {d["icon"] for d in items.values() if d.get("hasIcon") and str(d.get("icon", "")).startswith("/common/destiny_content/icons/")}
    # Emblems' full banners (secondaryIcon), shown when an emblem is previewed in the item manager.
    paths |= {d["secondaryIcon"] for d in items.values() if d.get("bucketTypeHash") == 4274335291
              and str(d.get("secondaryIcon", "")).startswith("/common/destiny_content/icons/")}
    return sorted(paths)


def main():
    if not os.path.exists(MANIFEST):
        sys.exit("The item database is missing: " + MANIFEST)
    os.makedirs(ICONS, exist_ok=True)
    todo = [p for p in icon_paths() if not os.path.exists(os.path.join(ICONS, os.path.basename(p)))]
    total = len(icon_paths())
    print(f"{total} icons in the database, {total - len(todo)} already here, {len(todo)} to download.")
    if "--dry-run" in sys.argv or not todo:
        return
    ip = real_address()
    print(f"{HOST} is at {ip}. Downloading (Ctrl+C stops; run again to continue)...")
    lock = threading.Lock()
    done = {"ok": 0, "failed": 0}

    def worker():
        conn = None
        while True:
            with lock:
                if not todo:
                    return
                path = todo.pop()
            for attempt in range(3):
                try:
                    conn = conn or Connection(ip)
                    conn.request("GET", path, headers={"User-Agent": "d1-item-manager icon cache", "Accept": "image/*"})
                    r = conn.getresponse()
                    body = r.read()
                    if r.status == 200 and body[:2] in (b"\xff\xd8", b"\x89P"):
                        name = os.path.join(ICONS, os.path.basename(path))
                        with open(name + ".part", "wb") as f:
                            f.write(body)
                        os.replace(name + ".part", name)
                        with lock:
                            done["ok"] += 1
                        break
                    if r.status in (403, 429):  # the site is saying no: do not push
                        time.sleep(10 * (attempt + 1))
                    elif r.status == 404:
                        attempt = 2
                    if attempt == 2:
                        with lock:
                            done["failed"] += 1
                except (OSError, http.client.HTTPException):
                    conn = None
                    time.sleep(2)
                    if attempt == 2:
                        with lock:
                            done["failed"] += 1
            with lock:
                n = done["ok"] + done["failed"]
                if n and n % 200 == 0:
                    print(f"  {n} done ({done['failed']} failed), {len(todo)} to go")

    threads = [threading.Thread(target=worker, daemon=True) for _ in range(THREADS)]
    for t in threads:
        t.start()
    try:
        while any(t.is_alive() for t in threads):
            time.sleep(0.5)
    except KeyboardInterrupt:
        print("Stopped. Run again to continue.")
        return
    print(f"Finished: {done['ok']} downloaded, {done['failed']} failed. Refresh the item manager page to see them.")


if __name__ == "__main__":
    main()

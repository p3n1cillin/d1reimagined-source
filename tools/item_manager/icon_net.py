# SPDX-License-Identifier: GPL-2.0-or-later
# The one place the item manager talks to Bungie's public site for item icons (used by fetch_icons.py for the
# bulk download and by the item manager itself for icons it shows on demand).
#
# This PC's hosts file points www.bungie.net at 127.0.0.1 (so the game reaches the private server), so the name
# cannot be used the normal way here. The real address comes from a public DNS server and the connection goes
# there, still checking the site's certificate against the name www.bungie.net. Nothing on the PC is changed.
import http.client
import os
import re
import socket
import ssl
import subprocess

HOST = "www.bungie.net"
DNS = "1.1.1.1"
ICON_DIR = "/common/destiny_content/icons/"
NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)


def real_address():
    """www.bungie.net's public IPv4 address, from a public DNS server (nslookup does not read the hosts
    file). Raises OSError when it cannot be found (no internet)."""
    try:
        out = subprocess.run(["nslookup", HOST, DNS], capture_output=True, text=True, timeout=20,
                             creationflags=NO_WINDOW).stdout
    except (OSError, subprocess.SubprocessError) as e:
        raise OSError(f"nslookup failed: {e}")
    answer = out.split("Name:", 1)[-1] if "Name:" in out else ""
    for ip in re.findall(r"\b(\d{1,3}(?:\.\d{1,3}){3})\b", answer):
        if not ip.startswith("127.") and ip != DNS:
            return ip
    raise OSError(f"Could not find {HOST}'s address (is the internet connected?)")


class Connection(http.client.HTTPSConnection):
    """An HTTPS connection to a given address, verified as HOST."""

    def __init__(self, ip, timeout=30):
        super().__init__(HOST, timeout=timeout, context=ssl.create_default_context())
        self.ip = ip
        self._timeout = timeout

    def connect(self):
        raw = socket.create_connection((self.ip, 443), timeout=self._timeout)
        self.sock = self._context.wrap_socket(raw, server_hostname=HOST)


def get_icon(conn, path, dest):
    """GET one icon path on `conn` and write it to `dest` when it is a PNG or JPEG. Returns the HTTP status
    (200 when saved). Raises OSError / HTTPException on a connection problem."""
    conn.request("GET", path, headers={"User-Agent": "d1-item-manager icon cache", "Accept": "image/*"})
    r = conn.getresponse()
    body = r.read()
    if r.status == 200 and body[:2] in (b"\xff\xd8", b"\x89P"):
        with open(dest + ".part", "wb") as f:
            f.write(body)
        os.replace(dest + ".part", dest)
        return 200
    return r.status if r.status != 200 else 415

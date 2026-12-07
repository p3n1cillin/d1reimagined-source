<!--
SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
SPDX-License-Identifier: GPL-2.0-or-later
-->
# d1-relay

Carries the game's local TCP streams and UDP flows over ONE WebSocket to a hosted, per-tester server
set, so testers play without running the servers. TLS inside the game's own streams stays end to end;
the relay only moves bytes. Nothing here is wired into the launcher yet.

## Client

```
d1-relay client --url wss://HOST/relay/v1 (--key-file PATH | env D1_RELAY_KEY) \
    --install-id UUID --release STR \
    [--lab-addr 10.77.0.2] [--loop-addr 127.0.0.1] [--launcher-version V] \
    [--ports allowlist.json] [--port-offset N]
```

It binds every allowlisted listener first (failure: stderr `d1-relay: cannot bind <addr>:<port>: <err>`,
exit 2), then connects. stdout lines:

- `d1-relay: ready session=<s> slot=<n>` once, after the first successful handshake
- `d1-relay: refused: <error>` then exit 3
- `d1-relay: reconnecting` before each retry (backoff 1, 2, 4 ... 30 s; local streams are closed)

Logs go to stderr (`RUST_LOG` to adjust) and never contain the key.

## Server

```
d1-relay server --keys keys.json [--listen 127.0.0.1:7000] [--ports allowlist.json] \
    [--max-sets 4] --launch-cmd CMD [--stop-cmd CMD] \
    [--store-root DIR] [--log-root DIR] [--ready-timeout 120] [--idle-stop 600] \
    [--addr-template 127.77.{slot}.2] [--loop-template 127.77.{slot}.1] [--target-port-offset N]
```

Plain HTTP; put Tailscale Funnel (or any TLS terminator) in front. `GET /healthz` returns `ok`; the
WebSocket is `/relay/v1` with subprotocol `d1-relay.v1`.

Keys file: `{"keys":[{"key_sha256":"<hex of sha256(utf8 key)>","tester":"<id>"}]}`, re-read when its
mtime changes. Tester ids may use letters, digits, `.`, `_`, `-` only.

### Server sets (the launch hook)

On a valid handshake the server reuses the tester's running set or starts one in a free slot
(`1..=max-sets`; none free replies `{"ok":false,"error":"server full"}`). `--launch-cmd` and
`--stop-cmd` run through the platform shell (`sh -c` / `cmd /C`) with:

| Variable | Value |
|---|---|
| `D1R_SLOT` | slot number |
| `D1R_TESTER` | tester id |
| `D1R_LAB_ADDR` / `D1R_LOOP_ADDR` | from `--addr-template` / `--loop-template`, `{slot}` replaced |
| `D1R_STORE_DIR` | `<store-root>/<tester>` (created) |
| `D1R_LOG_DIR` | `<log-root>/<tester>/<session>` (created; the session that started the set) |

The launch command may exit once the set is started or keep running; a non-zero exit before the set is
ready fails the handshake. Ready means `D1R_LAB_ADDR:443` accepts a TCP connection within
`--ready-timeout`. The set is stopped `--idle-stop` seconds after the tester's last session closes, and
on server shutdown: `--stop-cmd` runs, then a launch process still alive is killed.

## Wire protocol (v1)

First client message, text JSON: `{"v":1,"tester_key":..,"install_id":..,"launcher_version":..,"release":..}`;
reply `{"ok":true,"session":..,"slot":N}` or `{"ok":false,"error":..}` then close. Then binary frames,
`u8 type | u32 id BE | payload`: `0x01 OPEN_TCP` (u8 role, u16 port), `0x04 OPEN_RESULT` (u8 status:
0 ok, 1 failed, 2 port not allowed, 3 too many streams), `0x02 DATA` (at most 65536 bytes), `0x03 CLOSE`,
`0x10 UDP` (u8 role, u16 port, datagram), `0x20/0x21 PING/PONG` (u64). Role 0 is the lab address
(10.77.0.2 on the client), role 1 the loopback address. Unknown frame types close the socket with 1002.
Limits: 256 streams and 64 UDP flows per session; UDP flows idle 120 s are dropped; 45 s of silence
ends the session.

## Tests

`cargo test -p d1-relay` runs the end-to-end tests in process on loopback (127.0.0.1 to 127.0.0.4) at
ephemeral ports. They are offline results, not in-game ones.

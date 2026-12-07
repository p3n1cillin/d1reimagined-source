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
    --install-id UUID --release STR --session orbit|mission1|tower \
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
    [--max-sets 4] [--max-conns 64] [--max-sessions-per-tester 2] --launch-cmd CMD [--stop-cmd CMD] \
    [--store-root DIR] [--log-root DIR] [--ready-timeout 120] [--idle-stop 600] \
    [--addr-template 127.77.{slot}.2] [--loop-template 127.77.{slot}.1] [--target-port-offset N]
```

Run the server on a VPS behind a TLS-terminating reverse proxy; it listens on plain HTTP on `--listen` and never sees or logs a peer address. `GET /healthz` returns `ok`; the
WebSocket is `/relay/v1` with subprotocol `d1-relay.v1`.

Keys file: `{"keys":[{"key_sha256":"<hex of sha256(utf8 key)>","tester":"<id>"}]}`, re-read when its
mtime changes. Tester ids may use letters, digits, `.`, `_`, `-` only.

### Limits and shutdown

- `--max-conns` (default 64) caps concurrent connections; an HTTP request head must arrive within 10 s; the handshake text frame is at most 4 KiB; WebSocket messages are at most 70000 bytes.
- `--max-sessions-per-tester` (default 2); more are refused with `too many sessions`. There are no per-IP limits: behind a reverse proxy every peer is the proxy.
- Queues are bounded on both sides. A stream with more than 4 MiB waiting for its local socket holds up the session (the WebSocket is not read) for up to 10 s, which gives bulk transfers hop-by-hop flow control; if the local socket still has not drained, that stream is reset (CLOSE) and the rest of the session carries on. The other direction keeps flowing during the wait, so it cannot deadlock; a session holding more than 64 MiB inbound, or more than 16 MiB queued outgoing, is closed (WebSocket code 1008). PING is answered at most 4 times a second.
- A tester removed from the keys file has their live sessions ended within 10 s (the file is re-checked by content hash, not only mtime).
- Ctrl-C (and SIGTERM on unix) stops the server and runs `--stop-cmd` for every running set.
- Timers (ping every 15 s, 45 s silence, UDP idle 120 s) are checked on a 5 s tick, so they fire up to 5 s late. That is intended.
- Logs carry tester id, session id, install id (sanitised, 64 characters at most), release, launcher version and connect/disconnect events. The peer address is never logged.

### Server sets (the launch hook)

The handshake names a tester session (`orbit`, `mission1`, `tower`); anything else is refused with
`unknown session`. A running set is reused only for the same session. If the tester switches session,
the set is stopped (`--stop-cmd`) and started again with the new `D1R_SESSION` in the same slot; while
the tester still has a live relay session on the old set the handshake is refused with `session busy`.

On a valid handshake the server reuses the tester's running set or starts one in a free slot
(`1..=max-sets`; none free replies `{"ok":false,"error":"server full"}`). `--launch-cmd` and
`--stop-cmd` run through the platform shell (`sh -c` / `cmd /C`) with:

| Variable | Value |
|---|---|
| `D1R_SLOT` | slot number |
| `D1R_TESTER` | tester id |
| `D1R_SESSION` | `orbit`, `mission1` or `tower` (also passed to `--stop-cmd`) |
| `D1R_LAB_ADDR` / `D1R_LOOP_ADDR` | from `--addr-template` / `--loop-template`, `{slot}` replaced |
| `D1R_STORE_DIR` | `<store-root>/<tester>` (created) |
| `D1R_LOG_DIR` | `<log-root>/<tester>/<session>` (created; the session that started the set) |

**Isolation: each set MUST bind only its own `D1R_LAB_ADDR` and `D1R_LOOP_ADDR`, never `0.0.0.0`**, or one tester's servers become reachable by another tester's relay session. The server refuses to start unless both address templates contain `{slot}`.

The launch command may exit once the set is started or keep running; a non-zero exit before the set is
ready fails the handshake. Ready means `D1R_LAB_ADDR:443` accepts a TCP connection within
`--ready-timeout`. The set is stopped `--idle-stop` seconds after the tester's last session closes, and
on server shutdown: `--stop-cmd` runs, then a launch process still alive is killed.

## Wire protocol (v1)

First client message, text JSON: `{"v":1,"session":"orbit"|"mission1"|"tower","tester_key":..,"install_id":..,"launcher_version":..,"release":..}`;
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

## Dependencies added

All are permissively licensed (this project is GPL-2.0-or-later; no AGPL): `tokio-tungstenite` and `tungstenite` (MIT, MIT OR Apache-2.0), `futures-util` (MIT OR Apache-2.0), `hyper` and `hyper-util` (MIT), `tower-service` (MIT), `rustls` with the `ring` provider (Apache-2.0 OR ISC OR MIT, ring's own terms), `webpki-roots` (CDLA-Permissive-2.0), `sha2` (MIT OR Apache-2.0), and axum's `ws` feature (MIT).

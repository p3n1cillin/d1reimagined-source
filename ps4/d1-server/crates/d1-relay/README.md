<!--
SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
SPDX-License-Identifier: GPL-2.0-or-later
-->
# d1-relay

Carries the game's local TCP streams and UDP flows over ONE WebSocket to a hosted, per-tester server
set, so testers play without running the servers. TLS inside the game's own streams stays end to end;
the relay only moves bytes. The launcher starts this client for hosted sessions.

## Client

```
d1-relay client --url wss://HOST/relay/v1 (--key-file PATH | env D1_RELAY_KEY) \
    --install-id UUID --release STR --session orbit|mission1|tower \
    [--lab-addr 10.77.0.2] [--loop-addr 127.0.0.1] [--launcher-version V] \
    [--ports allowlist.json] [--port-offset N] [--low-port-offset N] [--loop-ports 31313,31315] \
    [--activity N]
```

It binds its listeners before connecting. By default it binds every allowlisted listener.
`--loop-ports` selects a subset of allowlisted TCP ports on the loopback address and disables
UDP on that address. The lab address still carries the full set of game ports. The launcher
uses this option with the contained emulator, which uses host loopback for shadnet and WebAPI.
`--low-port-offset N` (default 0) moves every lab-address port below 1024 (80 and 443) to port+N, for
Linux under Wine or Proton, which refuses those ports to ordinary programs; the emulator is told the same
offset. Streams are still tagged with the original port, so the server side is unchanged. N must keep
1023+N at most 65535. `--port-offset` stays a test option and is added on top.
Bind failures print `d1-relay: cannot bind <addr>:<port>: <err>` to stderr and exit with code 2.

Client stdout lines:

- `d1-relay: ready session=<s> slot=<n>` once, after the first successful handshake
- `d1-relay: refused: <error>` then exit 3
- `d1-relay: ended: <text>` then exit 4: the server closed the session on purpose and the client does not
  reconnect (see "Close codes")
- `d1-relay: reconnecting` before each retry (backoff 1, 2, 4 ... 30 s; local streams are closed)

`session busy` is treated as transient: the client prints `d1-relay: reconnecting` and retries with
backoff for up to 60 s before refusing (exit 3).

Logs go to stderr (`RUST_LOG` to adjust) and never contain the key.

A TCP stream is closed in both directions as soon as either side closes; half-close (shutting down only
the write side and still reading) is not supported.

## Server

```
d1-relay server --keys keys.json [--listen 127.0.0.1:7000] [--ports allowlist.json] \
    [--max-sets 4] [--max-conns 64] [--max-sessions-per-tester 2] [--busy-wait 15] \
    [--sentinel-addr 127.77.255.254] --launch-cmd CMD [--stop-cmd CMD] \
    [--store-root DIR] [--log-root DIR] [--ready-timeout 120] [--idle-stop 600] \
    [--addr-template 127.77.{slot}.2] [--loop-template 127.77.{slot}.1] [--target-port-offset N] \
    [--admin-listen 127.0.0.1:7001 --admin-token-file PATH] [--session-map DIR] [--activities FILE]
```

Run the server on a VPS behind a TLS-terminating reverse proxy; it listens on plain HTTP on `--listen`
and never sees or logs a peer address. `GET /healthz` returns `ok`; the WebSocket is `/relay/v1` with
subprotocol `d1-relay.v1`.

Keys file: `{"keys":[{"key_sha256":"<hex of sha256(utf8 key)>","tester":"<id>"}]}`. It is re-read
whenever its content hash changes (a rewrite that keeps the mtime and size is still noticed). Tester
ids are lowercase letters, digits, `.`, `_` and `-`; they may not end in `.`, be all dots, or be a
Windows device name (`con`, `nul`, `com1` ...). An unreadable or invalid file keeps the previous keys
(so a feed puller can fail without locking everyone out); only `{"keys":[]}` revokes everybody.

### Limits and shutdown

- `--max-conns` (default 64) caps concurrent connections; an HTTP request head must arrive within 10 s;
  the WebSocket handshake message within 5 s; the handshake text frame is at most 4 KiB; WebSocket
  messages are at most 70000 bytes. Pre-authentication connection limits beyond that (per-IP rates,
  slowloris) are the reverse proxy's job; behind it every peer is the proxy, so there are no per-IP
  limits here.
- `--max-sessions-per-tester` (default 2); more are refused with `too many sessions`.
- Queues are bounded on both sides. A stream with more than 4 MiB waiting for its local socket holds up
  the session (the WebSocket is not read) for up to 10 s, which gives bulk transfers hop-by-hop flow
  control; if the local socket still has not drained, that stream is reset (CLOSE) and the rest of the
  session carries on. The other direction keeps flowing during the wait, so it cannot deadlock. A
  session holding more than 64 MiB inbound, or more than 16 MiB queued outgoing, is closed (WebSocket
  code 4004). PING is answered at most 4 times a second.
- A tester removed from the keys file has their live sessions ended within about 20 s (the 10 s key
  poll, plus up to 10 s while a stalled stream holds the session).
- Ctrl-C (and SIGTERM on unix) stops the server: new sets are refused (`server stopping`), live
  sessions are ended, a set that is still starting is waited for, and then `--stop-cmd` runs for every
  running set.
- Timers (ping every 15 s, 45 s silence, UDP idle 120 s) are checked on a 5 s tick, so they fire up to
  5 s late. That is intended.
- Logs carry tester id, session id, log session (see the session map), session name, install id
  (sanitised, 64 characters at most), release, launcher version and connect/disconnect events. The
  peer address is never logged. That holds at the default `RUST_LOG=info`; debug or trace output from hyper, tungstenite and axum is not
  audited and must not be enabled in production.

### Server sets (the launch hook)

The handshake names a tester session (`orbit`, `mission1`, `tower`); anything else is refused with
`unknown session`. A running set is reused only for the same session. If the tester switches session,
the set is stopped (`--stop-cmd`) and started again with the new `D1R_SESSION` in the same slot.

Switching waits for the tester's old sessions to end:

- A new authenticated hello from the same tester and the same `install_id` supersedes that install's
  older sessions: they are closed with WebSocket code 4001 and the new one waits for them to finish.
  This is what makes a switch work when the old socket is half-open.
- Any other session of that tester on the old set (a different install) is waited for up to
  `--busy-wait` seconds (default 15); then the handshake is refused with `session busy`.

On a valid handshake the server reuses the tester's running set or starts one in a free slot
(`1..=max-sets`; none free replies `{"ok":false,"error":"server full"}`). `--launch-cmd` and
`--stop-cmd` run through the platform shell (`sh -c` / `cmd /C`) with:

| Variable | Value |
|---|---|
| `D1R_SLOT` | slot number |
| `D1R_TESTER` | tester id |
| `D1R_SESSION` | `orbit`, `mission1` or `tower` (also passed to `--stop-cmd`) |
| `D1R_ACTIVITY` | the activity index the tester asked for (decimal), or empty; always set |
| `D1R_LAB_ADDR` / `D1R_LOOP_ADDR` | from `--addr-template` / `--loop-template`, `{slot}` replaced |
| `D1R_NPID` / `D1R_ACCOUNT` / `D1R_START` | only for a key with an account in `keys.json`: the account name, its id (`a` + 12 hex) and `fresh`, `geared` or empty (lab account); absent otherwise |
| `D1R_STORE_DIR` | `<store-root>/<tester>`, or `<store-root>/<account>` for a key with an account (created) |
| `D1R_LOG_DIR` | `<log-root>/<tester>/<session>` (created; the session that started the set) |

### Choosing an activity (`--activity`, `D1R_ACTIVITIES`)

A client may ask for one specific activity (a 56578 activity index) with `--activity N`; it is sent as
`"activity": N` in the Hello, and the Ack echoes it when accepted. Only the `mission1` session takes
one (any other session is refused with `activity needs the mission1 session`). The server accepts an
index only if it is listed in the file named by `--activities FILE` or the `D1R_ACTIVITIES`
environment variable (read once at start): one activity per line, the first whitespace-separated
field the decimal index, `#` starts a comment, blank lines ignored; a bad line stops the server at
start and names the line. With no file every request that carries an activity is refused with
`activity not offered`, as is an index not in the file. The relay only passes the index on as
`D1R_ACTIVITY`; what the hook does with it is up to the operator. A running set is reused only for
the same activity: a different one (or none) restarts it once the tester's old sessions are gone,
like an account change. A client without `--activity` behaves as before. A hook that starts the set as
something other than what was asked (it held a pick back, say, until the prologue is played) writes a
file `no-reuse` in `D1R_LOG_DIR`: once the set has no open session, the next request restarts it
instead of reusing it.

### Session map (`--session-map DIR`)

A set that is reused (the tester starts again within `--idle-stop`) keeps logging to the folder of the
session that started it, so a later session id has no folder of its own. With `--session-map DIR` the
server writes one file `DIR/<session id>` on every session start, before the Ack is sent:

```
{"tester":"<tester id>","log_session":"<session id>","slot":<n>}
```

`log_session` is the session whose `D1R_LOG_DIR` the set writes to: the session itself for a fresh set,
the first session's id for a reused one (also after a chain of reuses), and the session that started
the new set after a session switch, an idle stop, a dead-set restart or a staff end. The file holds
no key, install id or address. It is one JSON line with a trailing newline, written under a temporary
name (`.<session id>.tmp`) in the same folder and renamed, with the mode the umask gives.

- Without the flag nothing is written.
- The operator creates `DIR` and sets its permissions; the server never creates it. If it is missing
  the server warns at start and once for every failed write. A failed write never refuses or delays a
  session (a write is given 2 s at most).
- Session ids are `[0-9a-f-]+`; nothing else is used as a file name.
- The server never deletes these files; the operator's retention cleans `DIR` up.

**Isolation: each set MUST bind only its own `D1R_LAB_ADDR` and `D1R_LOOP_ADDR`, never `0.0.0.0`**, or
one tester's servers become reachable by another tester's relay session. The server refuses to start
unless both address templates contain `{slot}`.

**No host service may bind `0.0.0.0` or `::` on the allowlisted ports, and the TLS reverse proxy must
bind a specific address.** On Linux a service bound to every address also answers on all of
127.0.0.0/8, so it would make a failed set look ready and let a tester reach it through the relay. The
server checks this: at start it connects to every allowlisted TCP port on a sentinel address no slot
uses (`--sentinel-addr`, default `127.77.255.254`) and refuses to start if anything accepts
(`port N on the loopback range is served by something bound to all addresses`). The same check runs
before each set's readiness probe is accepted; if it fails, the set fails to start.

The launch command may exit once the set is started or keep running; a non-zero exit before the set is
ready fails the handshake. Ready means `D1R_LAB_ADDR:443` accepts a TCP connection within
`--ready-timeout`. The set is stopped `--idle-stop` seconds after the tester's last session closes, and
on server shutdown: `--stop-cmd` runs, then a launch process still alive is killed. If a launch process
that kept running exits with a failure status after the set was ready, the set is treated as gone and the next handshake
restarts it.

**The hooks run inside the relay's own sandbox.** `--launch-cmd` and `--stop-cmd` are children of the
relay process, so any confinement on the relay's service also applies to them, even when they use
`sudo`: with systemd, `ProtectSystem=strict`, `ReadOnlyPaths=`, `PrivateTmp=` and the like hold inside
the hook too. Every path a hook writes, such as a per-slot runtime directory under `/run`, has to be
listed in the relay unit's `ReadWritePaths=` (for example `ReadWritePaths=/run/d1set`). Otherwise the
launch fails with "Read-only file system" and the handshake is refused.

When the relay itself stops or crashes, sets it started keep running unless the service manager ties
them to it. With systemd, give the set units `BindsTo=` and `After=` on the relay's unit, and add an
`ExecStopPost=` on the relay that stops every set unit as a second line of defence.

**Known limits.** The sentinel check covers the TCP ports only; UDP 3075 is not probed. Run one client per
install: a client whose session is superseded (4001) stops (exit 4) instead of fighting the newer one.

### Close codes

The server closes a session with one of these WebSocket codes; the client acts on them:

| Code | Meaning | Client |
|---|---|---|
| 4001 | A newer session from the same install replaced this one | stops, exit 4: "a newer session from this PC replaced this one" |
| 4002 | The tester's server set stopped answering and was stopped | reconnects (a fresh set starts) |
| 4003 | Staff ended the session (`/admin/end`) | stops, exit 4: "staff ended this session" |
| 1008 | The tester's key was removed (an older server also sends it for queue overload) | reconnects; a removed key is then refused in the handshake (`refused: unknown key`, exit 3) |
| 4004 | Too much data queued (a queue cap was exceeded) | reconnects |

Any other code, and a dropped connection, reconnect with backoff. An older server that sends none of
the new codes keeps working with the new client, and an older client simply reconnects after 4002 or
4003.

### Liveness of a running set

The launch hook may be a detached starter, so the relay cannot see the servers die by watching a
process. While a set started by `--launch-cmd` is running, one watcher per start probes it by TCP
connect (2 s timeout): `D1R_LAB_ADDR:443` always, and `D1R_LAB_ADDR:4110` (the activity host) only once
it has answered at least once since this start. A check passes when every expected port answers; it
runs every 15 s, and after a failure it is repeated 3 s later. Three failed checks in a row mark the
set as dying (no new session can use it; a handshake that meets it waits, then gets `session busy`
after `--busy-wait`), end all of that tester's sessions with 4002 and wait for them to go (at most
10 s), then run `--stop-cmd` and free the slot. One warning is logged with the tester and the port.
The watcher only ever acts on the start it was created for: the start is re-checked after every
probe and again before stopping. No checks run while a set is starting, switching or stopping. The
watcher is the only judge of a set with open sessions. A handshake for a running set with no open
session probes it once; if that fails the set is stopped and started again within the same handshake.
Sets without `--launch-cmd` are never probed.

### Staff end (`--admin-listen`, `--admin-token-file`)

`--admin-listen ADDR:PORT` (off by default) opens a separate HTTP listener for staff, together with
`--admin-token-file PATH`; giving only one of the two is a startup error. The address must be loopback
(127.0.0.1 or ::1), otherwise the server refuses to start. The public listener never serves `/admin`.
The token file holds one line (trimmed, at least 32 characters; a shorter one is a startup error that
does not print it). It is read once at start, so changing it needs a restart. Every `/admin` request
needs `Authorization: Bearer <token>`, compared in constant time and checked before the body is read;
without it, or with a wrong or empty token, the answer is 401 `{"error":"unauthorized"}`. The token
is never logged. A web page or another local user without the token can do nothing, so keep the file
readable only by the account that runs the relay and the one that calls it. A request that is dropped
halfway still finishes.

```
POST /admin/end
Authorization: Bearer <token>
Content-Type: application/json
{"tester": "<id, 1 to 64 characters>", "reason": "<optional, up to 200 characters>"}
```

It marks the tester's set as dying, ends all of that tester's sessions with 4003, waits for them to go
(at most 10 s), stops the set and frees the slot, so no new session can slip in between. It does not
revoke the key, so the tester can press Play again; an old client does not know 4003 and reconnects,
so the set may start again after an admin end. Revoke the key to keep someone out.

| Status | Body |
|---|---|
| 200 | `{"sessions": <n ended>, "set_stopped": <bool>}` |
| 401 | `{"error":"unauthorized"}` |
| 404 | `{"error":"no session or set"}` (the tester has neither) |
| 400 / 415 / 413 | bad JSON, a missing, empty or over-long `tester`, a reason over 200 characters, wrong content type, or a body over 4 KiB |

Example: `curl -s -X POST http://127.0.0.1:7001/admin/end -H "Authorization: Bearer $(cat TOKEN_FILE)" -H 'Content-Type: application/json' -d '{"tester":"alice","reason":"stuck"}'`.
The reason is logged after sanitising (printable ASCII, 64 characters).

## Wire protocol (v1)

First client message, text JSON: `{"v":1,"session":"orbit"|"mission1"|"tower","tester_key":..,"install_id":..,"launcher_version":..,"release":..}`;
reply `{"ok":true,"session":..,"slot":N}` or `{"ok":false,"error":..}` then close. Then binary frames,
`u8 type | u32 id BE | payload`: `0x01 OPEN_TCP` (u8 role, u16 port), `0x04 OPEN_RESULT` (u8 status:
0 ok, 1 failed, 2 port not allowed, 3 too many streams), `0x02 DATA` (at most 65536 bytes), `0x03 CLOSE`,
`0x10 UDP` (u8 role, u16 port, datagram), `0x20/0x21 PING/PONG` (u64; an empty payload reads as 0).
Role 0 is the lab address (10.77.0.2 on the client), role 1 the loopback address. Stream ids must
increase strictly; reusing one is a protocol error. Unknown frame types close the socket with 1002.
Limits: 256 streams and 64 UDP flows per session; UDP flows idle 120 s are dropped; 45 s of silence
ends the session.

## Tests

`cargo test -p d1-relay` runs the end-to-end tests in process on loopback (127.0.0.1 to 127.0.0.4) at
ephemeral ports. They are offline results, not in-game ones.

## Dependencies added

None is AGPL; all are compatible with GPL-2.0-or-later as distributed (Apache-2.0 code is used via
GPLv3).

| Crate | Licence |
|---|---|
| tokio-tungstenite, tungstenite | MIT, MIT OR Apache-2.0 |
| futures-util, sha2, clap, anyhow | MIT OR Apache-2.0 |
| hyper, hyper-util, tower-service, axum (`ws`), data-encoding, tracing | MIT |
| base64, sha1, rand 0.8 and 0.9, rand_chacha, ppv-lite86 | MIT OR Apache-2.0 |
| zerocopy | BSD-2-Clause OR Apache-2.0 OR MIT |
| rustls (with the `ring` provider) | Apache-2.0 OR ISC OR MIT; ring: Apache-2.0 AND ISC |
| webpki-roots | CDLA-Permissive-2.0 |

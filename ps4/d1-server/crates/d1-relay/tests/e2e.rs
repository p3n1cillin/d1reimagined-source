// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//! In-process end-to-end tests: a real relay server (axum on 127.0.0.1) and a real relay client,
//! TCP/UDP echo targets, all on high ephemeral ports. Offline results, not in-game ones.
//!
//! Loopback addresses 127.0.0.1 to 127.0.0.4 are used so the client's listeners and the targets
//! can share port numbers: client lab 127.0.0.1, client loop 127.0.0.3, target lab 127.0.0.2,
//! target loop 127.0.0.4.

use d1_relay::client::{self, ClientConfig, ClientEvent};
use d1_relay::frame::Frame;
use d1_relay::keys::{sha256_hex, KeyStore};
use d1_relay::mux::Targets;
use d1_relay::ports::{Allowlist, RolePorts};
use d1_relay::server::{self, ServerState};
use d1_relay::sets::{Manager, SetConfig, Sets};
use futures_util::{SinkExt, StreamExt};
use std::io::BufRead;
use std::net::{IpAddr, SocketAddr};
use std::process::{Command, Stdio};
use std::sync::Arc;
use std::time::Duration;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream, UdpSocket};
use tokio::sync::mpsc;
use tokio_tungstenite::tungstenite::client::IntoClientRequest;
use tokio_tungstenite::tungstenite::Message;

const CLIENT_LAB: &str = "127.0.0.1";
const TARGET_LAB: &str = "127.0.0.2";
const CLIENT_LOOP: &str = "127.0.0.3";
const TARGET_LOOP: &str = "127.0.0.4";
const KEY: &str = "test-key-alpha";

fn ip(s: &str) -> IpAddr {
    s.parse().unwrap()
}

fn write_keys(entries: &[(&str, &str)]) -> std::path::PathBuf {
    let dir = std::env::temp_dir().join(format!(
        "d1relay-e2e-{}-{}",
        std::process::id(),
        std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()
    ));
    std::fs::create_dir_all(&dir).unwrap();
    let list: Vec<String> = entries
        .iter()
        .map(|(k, t)| format!(r#"{{"key_sha256":"{}","tester":"{}"}}"#, sha256_hex(k), t))
        .collect();
    let p = dir.join("keys.json");
    std::fs::write(&p, format!(r#"{{"keys":[{}]}}"#, list.join(","))).unwrap();
    p
}

async fn tcp_listener(addr: &str) -> (TcpListener, u16) {
    let l = TcpListener::bind((ip(addr), 0)).await.unwrap();
    let p = l.local_addr().unwrap().port();
    (l, p)
}

struct Rig {
    url: String,
    ports: Arc<Allowlist>,
    echo: u16,
    closer: u16,
    watch: u16,
    loop_echo: u16,
    udp: u16,
    eof_rx: mpsc::UnboundedReceiver<()>,
    keys_path: std::path::PathBuf,
    ports_path: std::path::PathBuf,
    _server: tokio::task::JoinHandle<()>,
}

async fn rig() -> Rig {
    let (echo_l, echo) = tcp_listener(TARGET_LAB).await;
    tokio::spawn(async move {
        loop {
            let (mut s, _) = echo_l.accept().await.unwrap();
            tokio::spawn(async move {
                let (mut r, mut w) = s.split();
                let _ = tokio::io::copy(&mut r, &mut w).await;
            });
        }
    });
    let (loop_l, loop_echo) = tcp_listener(TARGET_LOOP).await;
    tokio::spawn(async move {
        loop {
            let (mut s, _) = loop_l.accept().await.unwrap();
            tokio::spawn(async move {
                let (mut r, mut w) = s.split();
                let _ = tokio::io::copy(&mut r, &mut w).await;
            });
        }
    });
    let (closer_l, closer) = tcp_listener(TARGET_LAB).await;
    tokio::spawn(async move {
        loop {
            let (mut s, _) = closer_l.accept().await.unwrap();
            let _ = s.write_all(b"bye").await;
            drop(s);
        }
    });
    let (eof_tx, eof_rx) = mpsc::unbounded_channel();
    let (watch_l, watch) = tcp_listener(TARGET_LAB).await;
    tokio::spawn(async move {
        loop {
            let (mut s, _) = watch_l.accept().await.unwrap();
            let tx = eof_tx.clone();
            tokio::spawn(async move {
                let mut b = [0u8; 64];
                while let Ok(n) = s.read(&mut b).await {
                    if n == 0 {
                        break;
                    }
                }
                let _ = tx.send(());
            });
        }
    });
    // UDP echo that reports the peer port it saw, so flow separation is visible.
    let usock = UdpSocket::bind((ip(TARGET_LAB), 0)).await.unwrap();
    let udp = usock.local_addr().unwrap().port();
    tokio::spawn(async move {
        let mut b = vec![0u8; 2048];
        loop {
            let (n, from) = usock.recv_from(&mut b).await.unwrap();
            let mut reply = format!("{}|", from.port()).into_bytes();
            reply.extend_from_slice(&b[..n]);
            let _ = usock.send_to(&reply, from).await;
        }
    });

    let ports = Arc::new(Allowlist {
        role0: RolePorts { tcp: vec![echo, closer, watch], udp: vec![udp] },
        role1: RolePorts { tcp: vec![loop_echo], udp: vec![] },
    });
    let keys_path = write_keys(&[(KEY, "alice")]);
    let state = Arc::new(ServerState {
        keys: KeyStore::open(keys_path.clone()).unwrap(),
        ports: ports.clone(),
        sets: Sets::Static {
            slot: 7,
            targets: Targets { lab: ip(TARGET_LAB), loopback: ip(TARGET_LOOP), port_offset: 0 },
        },
    });
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let server = tokio::spawn(async move {
        let _ = server::serve(listener, state, std::future::pending::<()>()).await;
    });
    let ports_path = keys_path.with_file_name("ports.json");
    std::fs::write(
        &ports_path,
        format!(
            r#"{{"role0":{{"tcp":[{echo},{closer},{watch}],"udp":[{udp}]}},"role1":{{"tcp":[{loop_echo}]}}}}"#
        ),
    )
    .unwrap();
    Rig {
        url: format!("ws://{addr}/relay/v1"),
        ports,
        echo,
        closer,
        watch,
        loop_echo,
        udp,
        eof_rx,
        keys_path,
        ports_path,
        _server: server,
    }
}

fn client_cfg(r: &Rig, key: &str) -> ClientConfig {
    ClientConfig {
        url: r.url.clone(),
        key: key.into(),
        install_id: "install-1".into(),
        release: "test".into(),
        launcher_version: "0".into(),
        lab_addr: ip(CLIENT_LAB),
        loop_addr: ip(CLIENT_LOOP),
        ports: r.ports.clone(),
        port_offset: 0,
    }
}

/// Start the client in-process and wait for its ready event.
async fn start_client(r: &Rig) -> (tokio::task::JoinHandle<client::ClientError>, String, u32) {
    let (tx, mut rx) = mpsc::unbounded_channel();
    let h = tokio::spawn(client::run(client_cfg(r, KEY), tx));
    let ev = tokio::time::timeout(Duration::from_secs(10), rx.recv()).await.unwrap().unwrap();
    match ev {
        ClientEvent::Ready { session, slot } => (h, session, slot),
        other => panic!("unexpected event {other:?}"),
    }
}

async fn app_connect(addr: &str, port: u16) -> TcpStream {
    TcpStream::connect((ip(addr), port)).await.unwrap()
}

#[tokio::test(flavor = "multi_thread")]
async fn tcp_echo_both_roles() {
    let r = rig().await;
    let (h, _session, slot) = start_client(&r).await;
    assert_eq!(slot, 7);
    for (addr, port) in [(CLIENT_LAB, r.echo), (CLIENT_LOOP, r.loop_echo)] {
        let mut s = app_connect(addr, port).await;
        s.write_all(b"hello relay").await.unwrap();
        let mut b = [0u8; 11];
        tokio::time::timeout(Duration::from_secs(5), s.read_exact(&mut b)).await.unwrap().unwrap();
        assert_eq!(&b, b"hello relay");
        // a second round on the same stream
        s.write_all(b"again").await.unwrap();
        let mut b = [0u8; 5];
        tokio::time::timeout(Duration::from_secs(5), s.read_exact(&mut b)).await.unwrap().unwrap();
        assert_eq!(&b, b"again");
    }
    h.abort();
}

#[tokio::test(flavor = "multi_thread")]
async fn large_transfer_intact() {
    const N: usize = 8 * 1024 * 1024 + 12345;
    let r = rig().await;
    let (h, _, _) = start_client(&r).await;
    let s = app_connect(CLIENT_LAB, r.echo).await;
    let (mut rd, mut wr) = s.into_split();
    let writer = tokio::spawn(async move {
        let mut sent = 0usize;
        while sent < N {
            let n = (N - sent).min(48 * 1024);
            let chunk: Vec<u8> = (sent..sent + n).map(|i| (i % 251) as u8).collect();
            wr.write_all(&chunk).await.unwrap();
            sent += n;
        }
        wr
    });
    let mut got = 0usize;
    let mut buf = vec![0u8; 64 * 1024];
    let res = tokio::time::timeout(Duration::from_secs(90), async {
        while got < N {
            let n = rd.read(&mut buf).await.unwrap();
            assert!(n > 0, "stream closed early at {got}");
            for (i, b) in buf[..n].iter().enumerate() {
                assert_eq!(*b, ((got + i) % 251) as u8, "corrupt at {}", got + i);
            }
            got += n;
        }
    })
    .await;
    assert!(res.is_ok(), "timed out at {got} of {N}");
    let _ = writer.await;
    h.abort();
}

#[tokio::test(flavor = "multi_thread")]
async fn close_propagates_from_app_to_target() {
    let mut r = rig().await;
    let (h, _, _) = start_client(&r).await;
    let mut s = app_connect(CLIENT_LAB, r.watch).await;
    s.write_all(b"x").await.unwrap();
    drop(s);
    tokio::time::timeout(Duration::from_secs(5), r.eof_rx.recv())
        .await
        .expect("target never saw the close")
        .unwrap();
    h.abort();
}

#[tokio::test(flavor = "multi_thread")]
async fn close_propagates_from_target_to_app() {
    let r = rig().await;
    let (h, _, _) = start_client(&r).await;
    let mut s = app_connect(CLIENT_LAB, r.closer).await;
    let mut all = Vec::new();
    tokio::time::timeout(Duration::from_secs(5), s.read_to_end(&mut all))
        .await
        .expect("app never saw the close")
        .unwrap();
    assert_eq!(all, b"bye");
    h.abort();
}

#[tokio::test(flavor = "multi_thread")]
async fn udp_flows_stay_separate() {
    let r = rig().await;
    let (h, _, _) = start_client(&r).await;
    let relay_addr = SocketAddr::new(ip(CLIENT_LAB), r.udp);
    let a = UdpSocket::bind("127.0.0.1:0").await.unwrap();
    let b = UdpSocket::bind("127.0.0.1:0").await.unwrap();
    let mut seen = Vec::new();
    for (sock, msg) in [(&a, "from-a"), (&b, "from-b")] {
        sock.send_to(msg.as_bytes(), relay_addr).await.unwrap();
        let mut buf = [0u8; 256];
        let (n, from) = tokio::time::timeout(Duration::from_secs(5), sock.recv_from(&mut buf))
            .await
            .unwrap()
            .unwrap();
        assert_eq!(from, relay_addr);
        let text = String::from_utf8_lossy(&buf[..n]).to_string();
        let (peer, body) = text.split_once('|').unwrap();
        assert_eq!(body, msg);
        seen.push(peer.to_string());
    }
    assert_ne!(seen[0], seen[1], "two sources must be two server-side flows");
    // a second datagram from `a` reuses its flow
    a.send_to(b"again", relay_addr).await.unwrap();
    let mut buf = [0u8; 256];
    let (n, _) = tokio::time::timeout(Duration::from_secs(5), a.recv_from(&mut buf)).await.unwrap().unwrap();
    assert!(String::from_utf8_lossy(&buf[..n]).starts_with(&format!("{}|", seen[0])));
    h.abort();
}

// ---- handshake and raw protocol ----

type RawSink = futures_util::stream::SplitSink<
    tokio_tungstenite::WebSocketStream<tokio_tungstenite::MaybeTlsStream<TcpStream>>,
    Message,
>;
type RawStream = futures_util::stream::SplitStream<
    tokio_tungstenite::WebSocketStream<tokio_tungstenite::MaybeTlsStream<TcpStream>>,
>;

async fn raw_connect(url: &str) -> (RawSink, RawStream) {
    let mut req = url.into_client_request().unwrap();
    req.headers_mut().insert("Sec-WebSocket-Protocol", "d1-relay.v1".parse().unwrap());
    let (ws, resp) = tokio_tungstenite::connect_async(req).await.unwrap();
    assert_eq!(resp.headers().get("Sec-WebSocket-Protocol").unwrap(), "d1-relay.v1");
    ws.split()
}

async fn raw_hello(sink: &mut RawSink, stream: &mut RawStream, key: &str) -> serde_json::Value {
    let hello = serde_json::json!({"v":1,"tester_key":key,"install_id":"i","launcher_version":"0","release":"r"});
    sink.send(Message::Text(hello.to_string().into())).await.unwrap();
    match tokio::time::timeout(Duration::from_secs(10), stream.next()).await.unwrap().unwrap().unwrap() {
        Message::Text(t) => serde_json::from_str(t.as_str()).unwrap(),
        other => panic!("expected text ack, got {other:?}"),
    }
}

async fn raw_frame(stream: &mut RawStream) -> Frame {
    loop {
        match tokio::time::timeout(Duration::from_secs(10), stream.next()).await.unwrap().unwrap().unwrap() {
            Message::Binary(b) => return Frame::decode(&b).unwrap(),
            Message::Ping(_) | Message::Pong(_) => continue,
            other => panic!("expected binary, got {other:?}"),
        }
    }
}

#[tokio::test(flavor = "multi_thread")]
async fn disallowed_port_gets_status_2() {
    let r = rig().await;
    let (mut sink, mut stream) = raw_connect(&r.url).await;
    let ack = raw_hello(&mut sink, &mut stream, KEY).await;
    assert_eq!(ack["ok"], true);
    assert!(ack["session"].is_string());
    // role 0 has no 31313; role 1 has no echo port; role 2 does not exist
    for (id, role, port) in [(1u32, 0u8, 31313u16), (2, 1, r.echo), (3, 2, r.echo)] {
        sink.send(Message::Binary(Frame::OpenTcp { id, role, port }.encode().into())).await.unwrap();
        assert_eq!(raw_frame(&mut stream).await, Frame::OpenResult { id, status: 2 });
    }
    // allowed port, working target: status 0
    sink.send(Message::Binary(Frame::OpenTcp { id: 4, role: 0, port: r.echo }.encode().into())).await.unwrap();
    assert_eq!(raw_frame(&mut stream).await, Frame::OpenResult { id: 4, status: 0 });
    // DATA after CLOSE is ignored; unknown frame type closes with 1002
    sink.send(Message::Binary(Frame::Close { id: 4 }.encode().into())).await.unwrap();
    sink.send(Message::Binary(Frame::Data { id: 4, data: vec![1] }.encode().into())).await.unwrap();
    sink.send(Message::Binary(vec![0x77, 0, 0, 0, 1].into())).await.unwrap();
    loop {
        match tokio::time::timeout(Duration::from_secs(10), stream.next()).await.unwrap() {
            Some(Ok(Message::Close(Some(cf)))) => {
                assert_eq!(u16::from(cf.code), 1002);
                break;
            }
            Some(Ok(Message::Binary(_))) => continue,
            other => panic!("expected close 1002, got {other:?}"),
        }
    }
}

#[tokio::test(flavor = "multi_thread")]
async fn connect_refused_gets_status_1() {
    // A server whose allowlist names a port nothing listens on.
    let dead = {
        let l = TcpListener::bind((ip(TARGET_LAB), 0)).await.unwrap();
        l.local_addr().unwrap().port()
    };
    let keys = write_keys(&[(KEY, "alice")]);
    let state = Arc::new(ServerState {
        keys: KeyStore::open(keys).unwrap(),
        ports: Arc::new(Allowlist {
            role0: RolePorts { tcp: vec![dead], udp: vec![] },
            role1: RolePorts::default(),
        }),
        sets: Sets::Static {
            slot: 1,
            targets: Targets { lab: ip(TARGET_LAB), loopback: ip(TARGET_LOOP), port_offset: 0 },
        },
    });
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(async move {
        let _ = server::serve(listener, state, std::future::pending::<()>()).await;
    });
    let (mut sink, mut stream) = raw_connect(&format!("ws://{addr}/relay/v1")).await;
    assert_eq!(raw_hello(&mut sink, &mut stream, KEY).await["ok"], true);
    sink.send(Message::Binary(Frame::OpenTcp { id: 1, role: 0, port: dead }.encode().into())).await.unwrap();
    assert_eq!(raw_frame(&mut stream).await, Frame::OpenResult { id: 1, status: 1 });
}

#[tokio::test(flavor = "multi_thread")]
async fn bad_key_refused_in_process_and_healthz() {
    let r = rig().await;
    let (mut sink, mut stream) = raw_connect(&r.url).await;
    let ack = raw_hello(&mut sink, &mut stream, "wrong").await;
    assert_eq!(ack["ok"], false);
    assert!(ack["error"].is_string());
    // the key never appears in the reply
    assert!(!ack.to_string().contains("wrong"));
    // healthz
    let http = r.url.replace("ws://", "").replace("/relay/v1", "");
    let mut s = TcpStream::connect(&http).await.unwrap();
    s.write_all(b"GET /healthz HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n").await.unwrap();
    let mut body = String::new();
    s.read_to_string(&mut body).await.unwrap();
    assert!(body.starts_with("HTTP/1.1 200") && body.ends_with("ok"), "{body}");
    // binary before the handshake is a protocol error
    let (mut sink, mut stream) = raw_connect(&r.url).await;
    sink.send(Message::Binary(Frame::Ping(1).encode().into())).await.unwrap();
    match tokio::time::timeout(Duration::from_secs(10), stream.next()).await.unwrap() {
        Some(Ok(Message::Close(Some(cf)))) => assert_eq!(u16::from(cf.code), 1002),
        other => panic!("expected close 1002, got {other:?}"),
    }
}

fn spawn_bin(r: &Rig, key: &str) -> std::process::Child {
    let key_file = r.keys_path.with_file_name(format!("keyfile-{}", key.len()));
    std::fs::write(&key_file, key).unwrap();
    Command::new(env!("CARGO_BIN_EXE_d1-relay"))
        .args(["client", "--url", &r.url, "--install-id", "abc", "--release", "t"])
        .args(["--lab-addr", CLIENT_LAB, "--loop-addr", CLIENT_LOOP])
        .arg("--key-file")
        .arg(&key_file)
        .arg("--ports")
        .arg(&r.ports_path)
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .unwrap()
}

#[tokio::test(flavor = "multi_thread")]
async fn binary_bad_key_exits_3_and_good_key_prints_ready() {
    let r = rig().await;
    let mut bad = spawn_bin(&r, "definitely-wrong-key");
    let out = bad.stdout.take().unwrap();
    let line = tokio::task::spawn_blocking(move || {
        let mut l = String::new();
        std::io::BufReader::new(out).read_line(&mut l).unwrap();
        l
    })
    .await
    .unwrap();
    assert_eq!(line.trim(), "d1-relay: refused: unknown key");
    let status = tokio::task::spawn_blocking(move || bad.wait().unwrap()).await.unwrap();
    assert_eq!(status.code(), Some(3));

    let mut good = spawn_bin(&r, KEY);
    let out = good.stdout.take().unwrap();
    let line = tokio::task::spawn_blocking(move || {
        let mut l = String::new();
        std::io::BufReader::new(out).read_line(&mut l).unwrap();
        l
    })
    .await
    .unwrap();
    assert!(line.starts_with("d1-relay: ready session=") && line.contains(" slot=7"), "{line}");
    let _ = good.kill();
    let _ = good.wait();
}

#[tokio::test(flavor = "multi_thread")]
async fn bind_failure_is_exit_2() {
    let r = rig().await;
    let _squatter = TcpListener::bind((ip(CLIENT_LAB), r.echo)).await.unwrap();
    let (tx, _rx) = mpsc::unbounded_channel();
    let e = tokio::time::timeout(Duration::from_secs(10), client::run(client_cfg(&r, KEY), tx))
        .await
        .unwrap();
    assert_eq!(e.exit_code(), 2);
    assert!(e.to_string().starts_with(&format!("d1-relay: cannot bind {CLIENT_LAB}:{}: ", r.echo)), "{e}");
}

// ---- server sets ----

#[tokio::test(flavor = "multi_thread")]
async fn sets_reuse_full_and_idle_stop() {
    // the "set is ready" probe: a listener standing in for D1R_LAB_ADDR:443
    let (ready_l, ready_port) = tcp_listener(TARGET_LAB).await;
    tokio::spawn(async move {
        loop {
            let _ = ready_l.accept().await;
        }
    });
    let mgr = Manager::new(SetConfig {
        max_sets: 1,
        launch_cmd: Some("exit 0".into()),
        stop_cmd: Some("exit 0".into()),
        store_root: std::env::temp_dir().join("d1relay-store-test"),
        log_root: std::env::temp_dir().join("d1relay-log-test"),
        ready_timeout: Duration::from_secs(10),
        idle_stop: Duration::from_secs(1),
        lab_template: TARGET_LAB.into(),
        loop_template: TARGET_LOOP.into(),
        ready_port,
        target_port_offset: 0,
    })
    .unwrap();
    let keys = write_keys(&[("key-a", "alice"), ("key-b", "bob")]);
    let state = Arc::new(ServerState {
        keys: KeyStore::open(keys).unwrap(),
        ports: Arc::new(Allowlist::standard()),
        sets: Sets::Managed(mgr),
    });
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let url = format!("ws://{}/relay/v1", listener.local_addr().unwrap());
    tokio::spawn(async move {
        let _ = server::serve(listener, state, std::future::pending::<()>()).await;
    });

    let (mut sa, mut ra) = raw_connect(&url).await;
    let a = raw_hello(&mut sa, &mut ra, "key-a").await;
    assert_eq!(a["ok"], true);
    assert_eq!(a["slot"], 1);
    // a second session of the same tester reuses the running set
    let (mut sa2, mut ra2) = raw_connect(&url).await;
    let a2 = raw_hello(&mut sa2, &mut ra2, "key-a").await;
    assert_eq!(a2["ok"], true);
    assert_eq!(a2["slot"], 1);
    // another tester finds the server full
    let (mut sb, mut rb) = raw_connect(&url).await;
    let b = raw_hello(&mut sb, &mut rb, "key-b").await;
    assert_eq!(b["ok"], false);
    assert_eq!(b["error"], "server full");
    // after alice's sessions close and the idle time passes, bob gets the slot
    drop((sa, ra, sa2, ra2));
    let mut got = false;
    for _ in 0..40 {
        tokio::time::sleep(Duration::from_millis(500)).await;
        let (mut sb, mut rb) = raw_connect(&url).await;
        if raw_hello(&mut sb, &mut rb, "key-b").await["ok"] == true {
            got = true;
            break;
        }
    }
    assert!(got, "idle stop never freed the slot");
}

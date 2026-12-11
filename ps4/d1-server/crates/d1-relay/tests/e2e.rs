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
use d1_relay::mux::{out_queue_with_cap, End, Limits, Mux, OutRx, Side, Targets, PINGS_PER_SEC};
use d1_relay::ports::{Allowlist, RolePorts};
use d1_relay::server::{self, ServerLimits, ServerState};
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

/// Test ports come from a process-wide counter below the ephemeral ranges of Linux (32768+) and
/// Windows (49152+), so no outgoing connection of a parallel test can hold the same number on
/// another loopback address (the client binds the rig's port number on 127.0.0.1 and 127.0.0.3).
static NEXT_PORT: std::sync::atomic::AtomicU16 = std::sync::atomic::AtomicU16::new(0);

const ALL_ADDRS: [&str; 4] = [CLIENT_LAB, TARGET_LAB, CLIENT_LOOP, TARGET_LOOP];

/// A port that is free for TCP and UDP on every address a test binds.
fn free_port() -> u16 {
    use std::sync::atomic::Ordering;
    let _ = NEXT_PORT.compare_exchange(
        0,
        20_000 + (std::process::id() % 4000) as u16,
        Ordering::SeqCst,
        Ordering::SeqCst,
    );
    loop {
        let mut p = NEXT_PORT.fetch_add(1, Ordering::SeqCst);
        if p >= 32_000 {
            NEXT_PORT.store(20_001, Ordering::SeqCst);
            p = 20_000;
        }
        let free = ALL_ADDRS.iter().all(|a| {
            std::net::TcpListener::bind((ip(a), p)).is_ok() && std::net::UdpSocket::bind((ip(a), p)).is_ok()
        });
        if free {
            return p;
        }
    }
}

async fn tcp_listener(addr: &str) -> (TcpListener, u16) {
    for _ in 0..50 {
        let p = free_port();
        if let Ok(l) = TcpListener::bind((ip(addr), p)).await {
            return (l, p);
        }
    }
    panic!("no free test port on {addr}");
}

struct Rig {
    url: String,
    ports: Arc<Allowlist>,
    echo: u16,
    closer: u16,
    watch: u16,
    #[allow(dead_code)]
    mute: u16,
    loop_echo: u16,
    udp: u16,
    eof_rx: mpsc::UnboundedReceiver<()>,
    keys_path: std::path::PathBuf,
    ports_path: std::path::PathBuf,
    _server: tokio::task::JoinHandle<()>,
}

async fn rig() -> Rig {
    rig_with(ServerLimits::default()).await
}

async fn rig_with(limits: ServerLimits) -> Rig {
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
    // accepts and never reads, holding every connection open
    let (mute_l, mute) = tcp_listener(TARGET_LAB).await;
    tokio::spawn(async move {
        let mut held = Vec::new();
        loop {
            let (s, _) = mute_l.accept().await.unwrap();
            held.push(s);
        }
    });
    // UDP echo that reports the peer port it saw, so flow separation is visible.
    let (usock, udp) = loop {
        let p = free_port();
        if let Ok(s) = UdpSocket::bind((ip(TARGET_LAB), p)).await {
            break (s, p);
        }
    };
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
        role0: RolePorts { tcp: vec![echo, closer, watch, mute], udp: vec![udp] },
        role1: RolePorts { tcp: vec![loop_echo], udp: vec![] },
    });
    let keys_path = write_keys(&[(KEY, "alice")]);
    let state = Arc::new(ServerState::new(
        KeyStore::open(keys_path.clone()).unwrap(),
        ports.clone(),
        Sets::Static {
            slot: 7,
            targets: Targets { lab: ip(TARGET_LAB), loopback: ip(TARGET_LOOP), port_offset: 0 },
        },
        limits,
    ));
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let server = tokio::spawn(async move {
        let _ = server::serve(listener, state, std::future::pending::<()>()).await;
    });
    let ports_path = keys_path.with_file_name("ports.json");
    std::fs::write(
        &ports_path,
        format!(
            r#"{{"role0":{{"tcp":[{echo},{closer},{watch},{mute}],"udp":[{udp}]}},"role1":{{"tcp":[{loop_echo}]}}}}"#
        ),
    )
    .unwrap();
    Rig {
        url: format!("ws://{addr}/relay/v1"),
        ports,
        echo,
        closer,
        watch,
        mute,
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
        session_name: "orbit".into(),
        busy_retry: Duration::from_secs(2),
        lab_addr: ip(CLIENT_LAB),
        loop_addr: ip(CLIENT_LOOP),
        ports: r.ports.clone(),
        port_offset: 0,
        low_port_offset: 0,
        loop_ports: None,
        activity: None,
    }
}

/// Start the client in-process and wait for its ready event.
async fn start_client(r: &Rig) -> (tokio::task::JoinHandle<client::ClientError>, String, u32) {
    start_client_with_config(client_cfg(r, KEY)).await
}

async fn start_client_with_config(cfg: ClientConfig) -> (tokio::task::JoinHandle<client::ClientError>, String, u32) {
    let (tx, mut rx) = mpsc::unbounded_channel();
    let mut h = tokio::spawn(client::run(cfg, tx));
    let ev = tokio::select! {
        ev = tokio::time::timeout(Duration::from_secs(10), rx.recv()) => ev.expect("client not ready in 10 s"),
        res = &mut h => panic!("client ended before Ready: {:?}", res),
    };
    let Some(ev) = ev else {
        panic!("client event channel closed before Ready: {:?}", (&mut h).await);
    };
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
    raw_hello_as(sink, stream, key, "orbit").await
}

async fn raw_hello_as(sink: &mut RawSink, stream: &mut RawStream, key: &str, session: &str) -> serde_json::Value {
    raw_hello_full(sink, stream, key, session, "i").await
}

async fn raw_hello_full(
    sink: &mut RawSink,
    stream: &mut RawStream,
    key: &str,
    session: &str,
    install: &str,
) -> serde_json::Value {
    let hello = serde_json::json!({"session":session,"v":1,"tester_key":key,"install_id":install,"launcher_version":"0","release":"r"});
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
    let state = Arc::new(ServerState::new(
        KeyStore::open(keys).unwrap(),
        Arc::new(Allowlist {
            role0: RolePorts { tcp: vec![dead], udp: vec![] },
            role1: RolePorts::default(),
        }),
        Sets::Static {
            slot: 1,
            targets: Targets { lab: ip(TARGET_LAB), loopback: ip(TARGET_LOOP), port_offset: 0 },
        },
        ServerLimits::default(),
    ));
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
        .args(["client", "--url", &r.url, "--install-id", "abc", "--release", "t", "--session", "orbit"])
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
        busy_wait: Duration::from_millis(300),
        exposure: None,
        host_port: 4110,
        check_interval: Duration::from_secs(3600),
        check_gap: Duration::from_secs(3),
        check_failures: 3,
        check_fail_delay: Duration::ZERO,
    })
    .unwrap();
    let keys = write_keys(&[("key-a", "alice"), ("key-b", "bob")]);
    let state = Arc::new(ServerState::new(
        KeyStore::open(keys).unwrap(),
        Arc::new(Allowlist::standard()),
        Sets::Managed(mgr),
        ServerLimits { max_sessions_per_tester: 4, ..ServerLimits::default() },
    ));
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

// ---- caps, limits, revocation ----

struct Direct {
    tx: mpsc::Sender<Vec<u8>>,
    out: OutRx,
    mux: Arc<Mux>,
    run: tokio::task::JoinHandle<End>,
}

fn direct(side: Side, ports: Allowlist, limits: Limits, out_cap: usize) -> Direct {
    let (q, out) = out_queue_with_cap(out_cap);
    let mux = Mux::with_limits(side, q, Arc::new(ports), "test".into(), limits);
    let (tx, rx) = mpsc::channel(1 << 20);
    let run = tokio::spawn(mux.clone().run(rx));
    Direct { tx, out, mux, run }
}

impl Direct {
    fn feed(&self, f: Frame) {
        let _ = self.tx.try_send(f.encode());
    }

    async fn next(&mut self) -> Frame {
        let b = tokio::time::timeout(Duration::from_secs(10), self.out.recv()).await.unwrap().unwrap();
        Frame::decode(&b).unwrap()
    }
}

fn server_side() -> Side {
    Side::Server(Targets { lab: ip(TARGET_LAB), loopback: ip(TARGET_LOOP), port_offset: 0 })
}

async fn mute_port() -> u16 {
    let (l, p) = tcp_listener(TARGET_LAB).await;
    tokio::spawn(async move {
        let mut held = Vec::new();
        loop {
            held.push(l.accept().await.unwrap().0);
        }
    });
    p
}

fn only_port(p: u16) -> Allowlist {
    Allowlist { role0: RolePorts { tcp: vec![p], udp: vec![] }, role1: RolePorts::default() }
}

#[tokio::test(flavor = "multi_thread")]
async fn stream_over_its_cap_is_reset_and_the_session_survives() {
    let p = mute_port().await;
    let limits = Limits { stream_cap: 64 * 1024, session_cap: 1 << 30, stall_grace: Duration::from_millis(300) };
    let mut d = direct(server_side(), only_port(p), limits, 1 << 24);
    d.feed(Frame::OpenTcp { id: 1, role: 0, port: p });
    assert_eq!(d.next().await, Frame::OpenResult { id: 1, status: 0 });
    // the target never reads: flood until the server resets the stream
    let mut sent = 0usize;
    let mut reset = false;
    while sent < 256 * 1024 * 1024 && !reset {
        for _ in 0..64 {
            d.feed(Frame::Data { id: 1, data: vec![7; 16 * 1024] });
            sent += 16 * 1024;
        }
        tokio::time::sleep(Duration::from_millis(5)).await;
        while let Ok(Some(b)) = tokio::time::timeout(Duration::from_millis(1), d.out.recv()).await {
            if Frame::decode(&b).unwrap() == (Frame::Close { id: 1 }) {
                reset = true;
            }
        }
    }
    assert!(reset, "stream was never reset after {sent} bytes");
    assert!(!d.run.is_finished(), "only the stream should have been reset");
    // the queued bytes are released with the stream
    tokio::time::sleep(Duration::from_millis(200)).await;
    assert!(d.mux.inbound_queued() < 1 << 20, "queued {}", d.mux.inbound_queued());
    // and the session still opens new streams
    d.feed(Frame::OpenTcp { id: 2, role: 0, port: p });
    assert_eq!(d.next().await, Frame::OpenResult { id: 2, status: 0 });
}

#[tokio::test(flavor = "multi_thread")]
async fn session_over_its_inbound_cap_is_closed() {
    let p = mute_port().await;
    let limits = Limits { stream_cap: 1 << 30, session_cap: 256 * 1024, ..Limits::default() };
    let mut d = direct(server_side(), only_port(p), limits, 1 << 24);
    d.feed(Frame::OpenTcp { id: 1, role: 0, port: p });
    assert_eq!(d.next().await, Frame::OpenResult { id: 1, status: 0 });
    let mut sent = 0usize;
    while !d.run.is_finished() && sent < 512 * 1024 * 1024 {
        for _ in 0..64 {
            d.feed(Frame::Data { id: 1, data: vec![7; 16 * 1024] });
            sent += 16 * 1024;
        }
        tokio::time::sleep(Duration::from_millis(5)).await;
    }
    let end = tokio::time::timeout(Duration::from_secs(5), d.run).await.expect("session not closed").unwrap();
    assert!(matches!(end, End::Overload(_)), "{end:?}");
}

#[tokio::test(flavor = "multi_thread")]
async fn ping_flood_is_rate_limited_and_cannot_fill_the_queue() {
    // a tiny hard cap and nobody reading the queue, like a client that never reads
    let d = direct(Side::Client, Allowlist::default(), Limits::default(), 2048);
    for i in 0..5000u64 {
        d.feed(Frame::Ping(i));
    }
    tokio::time::sleep(Duration::from_millis(500)).await;
    assert!(!d.run.is_finished(), "rate-limited pings must not overflow the queue");
    let mut d = d;
    let mut pongs = 0;
    while let Ok(Some(_)) = tokio::time::timeout(Duration::from_millis(100), d.out.recv()).await {
        pongs += 1;
    }
    assert!(pongs >= 1 && pongs <= 2 * PINGS_PER_SEC as usize, "{pongs} pongs");
}

#[tokio::test(flavor = "multi_thread")]
async fn unread_replies_hit_the_outgoing_cap() {
    // OPEN_RESULT refusals bypass wait_room; a peer that never reads them gets cut off
    let d = direct(server_side(), Allowlist::default(), Limits::default(), 2048);
    for id in 1..=2000u32 {
        d.feed(Frame::OpenTcp { id, role: 0, port: 80 });
    }
    let end = tokio::time::timeout(Duration::from_secs(5), d.run).await.expect("not closed").unwrap();
    assert!(matches!(end, End::Overload(_)), "{end:?}");
}

#[tokio::test(flavor = "multi_thread")]
async fn close_then_reopen_of_the_same_id_is_a_protocol_error() {
    let p = mute_port().await;
    let mut d = direct(server_side(), only_port(p), Limits::default(), 1 << 24);
    d.feed(Frame::OpenTcp { id: 1, role: 0, port: p });
    assert_eq!(d.next().await, Frame::OpenResult { id: 1, status: 0 });
    d.feed(Frame::Close { id: 1 });
    d.feed(Frame::OpenTcp { id: 1, role: 0, port: p });
    let end = tokio::time::timeout(Duration::from_secs(5), d.run).await.expect("not closed").unwrap();
    assert!(matches!(end, End::Protocol(_)), "{end:?}");
}

#[tokio::test(flavor = "multi_thread")]
async fn oversize_handshake_is_refused() {
    let r = rig().await;
    let (mut sink, mut stream) = raw_connect(&r.url).await;
    let hello = serde_json::json!({"v":1,"session":"orbit","tester_key":KEY,"install_id":"a".repeat(5000),"launcher_version":"0","release":"r"});
    sink.send(Message::Text(hello.to_string().into())).await.unwrap();
    match tokio::time::timeout(Duration::from_secs(10), stream.next()).await.unwrap().unwrap().unwrap() {
        Message::Text(t) => {
            let v: serde_json::Value = serde_json::from_str(t.as_str()).unwrap();
            assert_eq!(v["ok"], false);
            assert_eq!(v["error"], "handshake too large");
        }
        other => panic!("{other:?}"),
    }
}

async fn try_raw_connect(url: &str) -> bool {
    let mut req = url.into_client_request().unwrap();
    req.headers_mut().insert("Sec-WebSocket-Protocol", "d1-relay.v1".parse().unwrap());
    matches!(
        tokio::time::timeout(Duration::from_secs(5), tokio_tungstenite::connect_async(req)).await,
        Ok(Ok(_))
    )
}

#[tokio::test(flavor = "multi_thread")]
async fn max_conns_is_enforced_and_freed() {
    let r = rig_with(ServerLimits { max_conns: 2, max_sessions_per_tester: 8, ..Default::default() }).await;
    let (mut s1, mut r1) = raw_connect(&r.url).await;
    assert_eq!(raw_hello(&mut s1, &mut r1, KEY).await["ok"], true);
    let (mut s2, mut r2) = raw_connect(&r.url).await;
    assert_eq!(raw_hello_full(&mut s2, &mut r2, KEY, "orbit", "other-install").await["ok"], true);
    assert!(!try_raw_connect(&r.url).await, "third connection should be refused");
    drop((s1, r1));
    let mut ok = false;
    for _ in 0..40 {
        tokio::time::sleep(Duration::from_millis(250)).await;
        if try_raw_connect(&r.url).await {
            ok = true;
            break;
        }
    }
    assert!(ok, "slot never freed");
    drop((s2, r2));
}

#[tokio::test(flavor = "multi_thread")]
async fn max_sessions_per_tester_is_enforced() {
    let r = rig_with(ServerLimits { max_sessions_per_tester: 1, ..Default::default() }).await;
    let (mut s1, mut r1) = raw_connect(&r.url).await;
    assert_eq!(raw_hello(&mut s1, &mut r1, KEY).await["ok"], true);
    let (mut s2, mut r2) = raw_connect(&r.url).await;
    let a = raw_hello_full(&mut s2, &mut r2, KEY, "orbit", "other-install").await;
    assert_eq!(a["ok"], false);
    assert_eq!(a["error"], "too many sessions");
    drop((s1, r1));
    let mut ok = false;
    for _ in 0..40 {
        tokio::time::sleep(Duration::from_millis(250)).await;
        let (mut s3, mut r3) = raw_connect(&r.url).await;
        if raw_hello(&mut s3, &mut r3, KEY).await["ok"] == true {
            ok = true;
            break;
        }
    }
    assert!(ok, "session count never dropped");
}

#[tokio::test(flavor = "multi_thread")]
async fn revoked_key_ends_the_live_session() {
    let r = rig_with(ServerLimits { keys_poll: Duration::from_millis(200), ..Default::default() }).await;
    let (mut sink, mut stream) = raw_connect(&r.url).await;
    assert_eq!(raw_hello(&mut sink, &mut stream, KEY).await["ok"], true);
    // revoke: rewrite the file without alice
    std::fs::write(
        &r.keys_path,
        format!(r#"{{"keys":[{{"key_sha256":"{}","tester":"bobby"}}]}}"#, sha256_hex("other")),
    )
    .unwrap();
    let mut ended = false;
    let deadline = tokio::time::Instant::now() + Duration::from_secs(15);
    while tokio::time::Instant::now() < deadline {
        match tokio::time::timeout(Duration::from_secs(1), stream.next()).await {
            Ok(Some(Ok(Message::Close(Some(cf))))) => {
                assert_eq!(u16::from(cf.code), 1008);
                ended = true;
                break;
            }
            Ok(None) | Ok(Some(Err(_))) => {
                ended = true;
                break;
            }
            _ => {}
        }
    }
    assert!(ended, "session survived key revocation");
}

// ---- tester sessions ----

#[tokio::test(flavor = "multi_thread")]
async fn unknown_session_is_refused() {
    let r = rig().await;
    for bad in ["", "hangar", "Orbit", "orbit "] {
        let (mut sink, mut stream) = raw_connect(&r.url).await;
        let a = raw_hello_as(&mut sink, &mut stream, KEY, bad).await;
        assert_eq!(a["ok"], false, "{bad:?}");
        assert_eq!(a["error"], "unknown session");
    }
    for good in ["orbit", "mission1", "tower"] {
        let (mut sink, mut stream) = raw_connect(&r.url).await;
        assert_eq!(raw_hello_as(&mut sink, &mut stream, KEY, good).await["ok"], true, "{good}");
    }
}

#[tokio::test(flavor = "multi_thread")]
async fn session_switch_restarts_the_set_in_the_same_slot() {
    let (ready_l, ready_port) = tcp_listener(TARGET_LAB).await;
    tokio::spawn(async move {
        loop {
            let _ = ready_l.accept().await;
        }
    });
    let log = std::env::temp_dir().join(format!("d1relay-hooklog-{}.txt", std::process::id()));
    let _ = std::fs::remove_file(&log);
    let (launch, stop) = hook_cmds(&log);
    let mgr = Manager::new(SetConfig {
        max_sets: 2,
        launch_cmd: Some(launch),
        stop_cmd: Some(stop),
        store_root: std::env::temp_dir().join("d1relay-store-test2"),
        log_root: std::env::temp_dir().join("d1relay-log-test2"),
        ready_timeout: Duration::from_secs(10),
        idle_stop: Duration::from_secs(600),
        lab_template: TARGET_LAB.into(),
        loop_template: TARGET_LOOP.into(),
        ready_port,
        target_port_offset: 0,
        busy_wait: Duration::from_millis(300),
        exposure: None,
        host_port: 4110,
        check_interval: Duration::from_secs(3600),
        check_gap: Duration::from_secs(3),
        check_failures: 3,
        check_fail_delay: Duration::ZERO,
    })
    .unwrap();
    let keys = write_keys(&[("key-a", "alice")]);
    let state = Arc::new(ServerState::new(
        KeyStore::open(keys).unwrap(),
        Arc::new(Allowlist::standard()),
        Sets::Managed(mgr),
        ServerLimits { max_sessions_per_tester: 4, ..ServerLimits::default() },
    ));
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let url = format!("ws://{}/relay/v1", listener.local_addr().unwrap());
    tokio::spawn(async move {
        let _ = server::serve(listener, state, std::future::pending::<()>()).await;
    });

    let (mut s1, mut r1) = raw_connect(&url).await;
    let a = raw_hello_as(&mut s1, &mut r1, "key-a", "orbit").await;
    assert_eq!((a["ok"].clone(), a["slot"].clone()), (true.into(), 1.into()));
    // same session while live: reused
    let (mut s1b, mut r1b) = raw_connect(&url).await;
    assert_eq!(raw_hello_as(&mut s1b, &mut r1b, "key-a", "orbit").await["ok"], true);
    // a different session while the old set is in use: refused
    let (mut s2, mut r2) = raw_connect(&url).await;
    let b = raw_hello_full(&mut s2, &mut r2, "key-a", "tower", "other-install").await;
    assert_eq!((b["ok"].clone(), b["error"].clone()), (false.into(), "session busy".into()));
    // once the old sessions are gone, the switch restarts the set in the same slot
    drop((s1, r1, s1b, r1b));
    let mut slot = None;
    for _ in 0..40 {
        tokio::time::sleep(Duration::from_millis(250)).await;
        let (mut s3, mut r3) = raw_connect(&url).await;
        let c = raw_hello_as(&mut s3, &mut r3, "key-a", "tower").await;
        if c["ok"] == true {
            slot = Some(c["slot"].clone());
            break;
        }
        assert_eq!(c["error"], "session busy");
    }
    assert_eq!(slot, Some(1.into()), "switch never succeeded");
    // the launch process may still be finishing its echo when the ready probe passes
    let mut text = String::new();
    for _ in 0..50 {
        text = std::fs::read_to_string(&log).unwrap_or_default();
        if text.lines().count() >= 3 {
            break;
        }
        tokio::time::sleep(Duration::from_millis(100)).await;
    }
    let lines: Vec<&str> = text.lines().map(|l| l.trim()).collect();
    assert_eq!(lines, ["start-orbit-1", "stop-orbit", "start-tower-1"]);
    let _ = std::fs::remove_file(&log);
}

// ---- switching, exposure, shutdown ----

fn hook_cmds(log: &std::path::Path) -> (String, String) {
    if cfg!(windows) {
        // Retry briefly on Windows when concurrent stop/start hooks or the reader briefly lock `log`.
        (
            format!(
                "for /L %i in (1,1,20) do @(echo start-%D1R_SESSION%-%D1R_SLOT% >>\"{0}\" 2>nul && exit /b 0 || ping -n 1 127.0.0.1 >nul)",
                log.display()
            ),
            format!(
                "for /L %i in (1,1,20) do @(echo stop-%D1R_SESSION% >>\"{0}\" 2>nul && exit /b 0 || ping -n 1 127.0.0.1 >nul)",
                log.display()
            ),
        )
    } else {
        (
            format!("echo start-$D1R_SESSION-$D1R_SLOT >> '{}'", log.display()),
            format!("echo stop-$D1R_SESSION >> '{}'", log.display()),
        )
    }
}

struct Managed {
    url: String,
    log: std::path::PathBuf,
    stop: Option<tokio::sync::oneshot::Sender<()>>,
    join: tokio::task::JoinHandle<()>,
    /// The admin listener (loopback).
    admin: SocketAddr,
}

/// A relay server whose sets are started by a logging hook. The "ready" listener appears after
/// `ready_after`, so a start can be made to take a while.
async fn managed(busy_wait: Duration, ready_after: Duration, tag: &str) -> Managed {
    let ready_port = {
        let l = TcpListener::bind((ip(TARGET_LAB), 0)).await.unwrap();
        l.local_addr().unwrap().port()
    };
    tokio::spawn(async move {
        tokio::time::sleep(ready_after).await;
        let l = TcpListener::bind((ip(TARGET_LAB), ready_port)).await.unwrap();
        loop {
            let _ = l.accept().await;
        }
    });
    managed_with(busy_wait, ready_port, 4110, (Duration::from_secs(3600), Duration::from_secs(3), 3), tag).await
}

/// `checks` is (interval, gap, failures in a row).
async fn managed_with(
    busy_wait: Duration,
    ready_port: u16,
    host_port: u16,
    checks: (Duration, Duration, u32),
    tag: &str,
) -> Managed {
    managed_full(busy_wait, ready_port, host_port, checks, Duration::ZERO, tag).await
}

const ADMIN_TOKEN: &str = "test-admin-token-0123456789-abcdefghij";

async fn managed_full(
    busy_wait: Duration,
    ready_port: u16,
    host_port: u16,
    checks: (Duration, Duration, u32),
    fail_delay: Duration,
    tag: &str,
) -> Managed {
    managed_core(busy_wait, ready_port, host_port, checks, fail_delay, None, tag).await
}

async fn managed_core(
    busy_wait: Duration,
    ready_port: u16,
    host_port: u16,
    checks: (Duration, Duration, u32),
    fail_delay: Duration,
    session_map: Option<std::path::PathBuf>,
    tag: &str,
) -> Managed {
    let log = std::env::temp_dir().join(format!("d1relay-{tag}-{}.txt", std::process::id()));
    let _ = std::fs::remove_file(&log);
    let (launch, stop_cmd) = hook_cmds(&log);
    let mgr = Manager::new(SetConfig {
        max_sets: 2,
        launch_cmd: Some(launch),
        stop_cmd: Some(stop_cmd),
        store_root: std::env::temp_dir().join(format!("d1relay-store-{tag}")),
        log_root: std::env::temp_dir().join(format!("d1relay-log-{tag}")),
        ready_timeout: Duration::from_secs(20),
        idle_stop: Duration::from_secs(600),
        lab_template: TARGET_LAB.into(),
        loop_template: TARGET_LOOP.into(),
        ready_port,
        target_port_offset: 0,
        busy_wait,
        exposure: None,
        host_port,
        check_interval: checks.0,
        check_gap: checks.1,
        check_failures: checks.2,
        check_fail_delay: fail_delay,
    })
    .unwrap();
    let keys = write_keys(&[("key-a", "alice")]);
    let mut state = ServerState::new(
        KeyStore::open(keys).unwrap(),
        Arc::new(Allowlist::standard()),
        Sets::Managed(mgr),
        ServerLimits { max_sessions_per_tester: 4, ..ServerLimits::default() },
    );
    if let Some(dir) = session_map {
        state = state.with_session_map(dir);
    }
    let state = Arc::new(state);
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let url = format!("ws://{}/relay/v1", listener.local_addr().unwrap());
    let (stop_tx, stop_rx) = tokio::sync::oneshot::channel::<()>();
    let admin_l = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let admin = admin_l.local_addr().unwrap();
    tokio::spawn(server::serve_admin(admin_l, state.clone(), ADMIN_TOKEN.to_string(), std::future::pending::<()>()));
    let join = tokio::spawn(async move {
        let _ = server::serve(listener, state, async {
            let _ = stop_rx.await;
        })
        .await;
    });
    Managed { url, log, stop: Some(stop_tx), join, admin }
}

fn hook_lines(log: &std::path::Path) -> Vec<String> {
    std::fs::read_to_string(log).unwrap_or_default().lines().map(|l| l.trim().to_string()).collect()
}

async fn wait_for_lines(log: &std::path::Path, n: usize) -> Vec<String> {
    let mut v = Vec::new();
    for _ in 0..50 {
        v = hook_lines(log);
        if v.len() >= n {
            break;
        }
        tokio::time::sleep(Duration::from_millis(100)).await;
    }
    v
}

#[tokio::test(flavor = "multi_thread")]
async fn same_install_switch_supersedes_the_open_old_socket() {
    let m = managed(Duration::from_secs(5), Duration::ZERO, "supersede").await;
    let (mut s1, mut r1) = raw_connect(&m.url).await;
    assert_eq!(raw_hello_full(&mut s1, &mut r1, "key-a", "orbit", "inst-1").await["ok"], true);
    // the old socket stays open (half-open, as after a crash); the same install switches session
    let (mut s2, mut r2) = raw_connect(&m.url).await;
    let started = std::time::Instant::now();
    let b = raw_hello_full(&mut s2, &mut r2, "key-a", "mission1", "inst-1").await;
    assert_eq!(b["ok"], true, "{b}");
    assert!(started.elapsed() < Duration::from_secs(4), "should not have waited out busy_wait");
    // the old session was told why: a 4001 close
    let mut code = None;
    for _ in 0..10 {
        match tokio::time::timeout(Duration::from_secs(5), r1.next()).await {
            Ok(Some(Ok(Message::Close(Some(cf))))) => {
                code = Some(u16::from(cf.code));
                break;
            }
            Ok(Some(Ok(_))) => continue,
            _ => break,
        }
    }
    assert_eq!(code, Some(4001));
    assert_eq!(wait_for_lines(&m.log, 3).await, ["start-orbit-1", "stop-orbit", "start-mission1-1"]);
    drop((s1, s2, r2));
    let _ = std::fs::remove_file(&m.log);
}

#[tokio::test(flavor = "multi_thread")]
async fn other_install_gets_session_busy_after_the_wait_and_the_client_gives_up() {
    let m = managed(Duration::from_millis(400), Duration::ZERO, "busy").await;
    let (mut s1, mut r1) = raw_connect(&m.url).await;
    assert_eq!(raw_hello_full(&mut s1, &mut r1, "key-a", "orbit", "inst-1").await["ok"], true);
    let (mut s2, mut r2) = raw_connect(&m.url).await;
    let started = std::time::Instant::now();
    let b = raw_hello_full(&mut s2, &mut r2, "key-a", "mission1", "inst-2").await;
    assert_eq!(b["error"], "session busy", "{b}");
    assert!(started.elapsed() >= Duration::from_millis(350), "answered before the wait: {:?}", started.elapsed());

    // the real client treats it as transient, retries, then refuses
    let free = {
        let l = TcpListener::bind((ip(CLIENT_LAB), 0)).await.unwrap();
        l.local_addr().unwrap().port()
    };
    let cfg = ClientConfig {
        url: m.url.clone(),
        key: "key-a".into(),
        install_id: "inst-3".into(),
        release: "t".into(),
        launcher_version: "0".into(),
        session_name: "mission1".into(),
        busy_retry: Duration::from_millis(1500),
        lab_addr: ip(CLIENT_LAB),
        loop_addr: ip(CLIENT_LOOP),
        ports: Arc::new(Allowlist {
            role0: RolePorts { tcp: vec![free], udp: vec![] },
            role1: RolePorts::default(),
        }),
        port_offset: 0,
        low_port_offset: 0,
        loop_ports: None,
        activity: None,
    };
    let (tx, mut rx) = mpsc::unbounded_channel();
    let err = tokio::time::timeout(Duration::from_secs(30), client::run(cfg, tx)).await.unwrap();
    assert_eq!(err.exit_code(), 3);
    assert!(err.to_string().contains("session busy"), "{err}");
    let mut reconnects = 0;
    while let Ok(ev) = rx.try_recv() {
        if matches!(ev, ClientEvent::Reconnecting) {
            reconnects += 1;
        }
    }
    assert!(reconnects >= 1, "busy was not treated as transient");
    drop((s1, r1, s2, r2));
}

#[tokio::test(flavor = "multi_thread")]
async fn exposure_check_names_the_port_bound_to_all_addresses() {
    let sentinel = ip("127.77.255.254");
    let wide = std::net::TcpListener::bind("0.0.0.0:0").unwrap();
    let p = wide.local_addr().unwrap().port();
    let bad = Allowlist { role0: RolePorts { tcp: vec![p], udp: vec![] }, role1: RolePorts::default() };
    let e = d1_relay::sets::check_exposure(&bad, sentinel).await.unwrap_err();
    assert_eq!(e, format!("port {p} on the loopback range is served by something bound to all addresses"));
    drop(wide);
    // nothing listening any more: clean
    assert!(d1_relay::sets::check_exposure(&bad, sentinel).await.is_ok());
}

#[tokio::test(flavor = "multi_thread")]
async fn shutdown_during_a_start_leaves_no_set_running() {
    let mut m = managed(Duration::from_secs(1), Duration::from_millis(1500), "shutdown").await;
    // a hello that arrives while the set is still starting (the ready listener is not up yet)
    let url = m.url.clone();
    let hello = tokio::spawn(async move {
        let (mut sink, mut stream) = raw_connect(&url).await;
        let hello = serde_json::json!({"session":"orbit","v":1,"tester_key":"key-a","install_id":"i","launcher_version":"0","release":"r"});
        let _ = sink.send(Message::Text(hello.to_string().into())).await;
        let _ = tokio::time::timeout(Duration::from_secs(10), stream.next()).await;
    });
    tokio::time::sleep(Duration::from_millis(500)).await;
    assert_eq!(hook_lines(&m.log), ["start-orbit-1"], "the start should be under way");
    let _ = m.stop.take().unwrap().send(());
    tokio::time::timeout(Duration::from_secs(30), &mut m.join).await.expect("serve did not return").unwrap();
    // every start has its stop, and a hello after shutdown began gets no new set
    assert_eq!(hook_lines(&m.log), ["start-orbit-1", "stop-orbit"]);
    hello.abort();
    let _ = std::fs::remove_file(&m.log);
}

// ---- liveness of a running set, staff end, close codes in the client ----

/// A TCP port on the target address that can be switched off (listener closed) and on again.
struct Switch {
    port: u16,
    tx: tokio::sync::watch::Sender<bool>,
}

impl Switch {
    async fn new(up: bool) -> Switch {
        let (l, port) = tcp_listener(TARGET_LAB).await;
        let (tx, mut rx) = tokio::sync::watch::channel(up);
        // A port that starts down must not stay bound while `wait_state(false)` runs below: a conditional
        // move would keep `l` alive until the end of this function, and a connect to a listener nobody
        // accepts from can hang (Linux drops SYNs once the accept queue is full).
        let mut l = if up {
            Some(l)
        } else {
            drop(l);
            None
        };
        tokio::spawn(async move {
            loop {
                let want = *rx.borrow();
                if want && l.is_none() {
                    l = TcpListener::bind((ip(TARGET_LAB), port)).await.ok();
                } else if !want {
                    l = None;
                }
                tokio::select! {
                    r = rx.changed() => if r.is_err() { break },
                    _ = async {
                        match &l {
                            Some(l) => { let _ = l.accept().await; }
                            None => std::future::pending::<()>().await,
                        }
                    } => {}
                    _ = tokio::time::sleep(Duration::from_millis(50)) => {}
                }
            }
        });
        let s = Switch { port, tx };
        s.wait_state(up).await;
        s
    }

    async fn wait_state(&self, up: bool) {
        for _ in 0..200 {
            // bounded: a connect that is never answered counts as "down" instead of hanging the test
            let ok = matches!(
                tokio::time::timeout(Duration::from_millis(500), TcpStream::connect((ip(TARGET_LAB), self.port))).await,
                Ok(Ok(_))
            );
            if ok == up {
                return;
            }
            tokio::time::sleep(Duration::from_millis(25)).await;
        }
        panic!("port {} never became {}", self.port, if up { "up" } else { "down" });
    }

    async fn set(&self, up: bool) {
        self.tx.send(up).unwrap();
        self.wait_state(up).await;
    }
}

/// The close code the server sends next, within `secs`.
async fn next_close(stream: &mut RawStream, secs: u64) -> Option<u16> {
    let deadline = tokio::time::Instant::now() + Duration::from_secs(secs);
    while tokio::time::Instant::now() < deadline {
        match tokio::time::timeout(Duration::from_millis(200), stream.next()).await {
            Ok(Some(Ok(Message::Close(Some(cf))))) => return Some(u16::from(cf.code)),
            Ok(Some(Ok(_))) => continue,
            Ok(_) => return None,
            Err(_) => continue,
        }
    }
    None
}

async fn hello_ok(url: &str, session: &str) -> (RawSink, RawStream, serde_json::Value) {
    let (mut s, mut r) = raw_connect(url).await;
    let a = raw_hello_as(&mut s, &mut r, "key-a", session).await;
    (s, r, a)
}

/// One HTTP/1.1 request, no client library: (status, body).
/// With the right token.
async fn http(addr: SocketAddr, path: &str, content_type: &str, body: &str) -> (u16, String) {
    http_auth(addr, path, content_type, body, Some(&format!("Bearer {ADMIN_TOKEN}"))).await
}

/// `auth` is the whole Authorization header value, or None for no header.
async fn http_auth(addr: SocketAddr, path: &str, content_type: &str, body: &str, auth: Option<&str>) -> (u16, String) {
    let mut s = TcpStream::connect(addr).await.unwrap();
    let auth = auth.map(|a| format!("Authorization: {a}\r\n")).unwrap_or_default();
    let req = format!(
        "POST {path} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n{auth}Content-Type: {content_type}\r\nContent-Length: {}\r\n\r\n{body}",
        body.len()
    );
    s.write_all(req.as_bytes()).await.unwrap();
    let mut all = Vec::new();
    let _ = tokio::time::timeout(Duration::from_secs(20), s.read_to_end(&mut all)).await;
    let text = String::from_utf8_lossy(&all).to_string();
    let status = text.split(' ').nth(1).and_then(|c| c.parse().ok()).unwrap_or(0);
    let body = text.split_once("\r\n\r\n").map(|x| x.1.to_string()).unwrap_or_default();
    (status, body)
}

const FAST: (Duration, Duration, u32) = (Duration::from_millis(100), Duration::from_millis(50), 3);
const NEVER: (Duration, Duration, u32) = (Duration::from_secs(3600), Duration::from_millis(50), 3);

#[tokio::test(flavor = "multi_thread")]
async fn dead_set_without_a_session_is_restarted_on_the_next_acquire() {
    let ready = Switch::new(true).await;
    let host = Switch::new(false).await;
    let m = managed_with(Duration::from_secs(2), ready.port, host.port, NEVER, "deadacq").await;
    let (s1, r1, a) = hello_ok(&m.url, "orbit").await;
    assert_eq!(a["ok"], true);
    close_and_wait(s1, r1).await; // the session is gone: no refs
    ready.set(false).await;
    let url = m.url.clone();
    let second = tokio::spawn(async move { hello_ok(&url, "orbit").await });
    // the dead set is stopped and started again in the same request
    assert_eq!(wait_for_lines(&m.log, 3).await, ["start-orbit-1", "stop-orbit", "start-orbit-1"]);
    ready.set(true).await;
    let (_s, _r, a2) = tokio::time::timeout(Duration::from_secs(20), second).await.unwrap().unwrap();
    assert_eq!((a2["ok"].clone(), a2["slot"].clone()), (true.into(), 1.into()));
    let _ = std::fs::remove_file(&m.log);
}

#[tokio::test(flavor = "multi_thread")]
async fn dead_set_with_an_open_session_gets_4002_and_the_slot_is_free() {
    let ready = Switch::new(true).await;
    let host = Switch::new(false).await;
    let m = managed_with(Duration::from_secs(2), ready.port, host.port, FAST, "deadwatch").await;
    let (_s1, mut r1, a) = hello_ok(&m.url, "orbit").await;
    assert_eq!(a["ok"], true);
    ready.set(false).await;
    assert_eq!(next_close(&mut r1, 15).await, Some(4002));
    assert_eq!(wait_for_lines(&m.log, 2).await, ["start-orbit-1", "stop-orbit"]);
    // the slot is free again: the tester gets a fresh set
    let url = m.url.clone();
    let again = tokio::spawn(async move { hello_ok(&url, "orbit").await });
    assert_eq!(wait_for_lines(&m.log, 3).await, ["start-orbit-1", "stop-orbit", "start-orbit-1"]);
    ready.set(true).await;
    let (_s, _r, a2) = tokio::time::timeout(Duration::from_secs(20), again).await.unwrap().unwrap();
    assert_eq!((a2["ok"].clone(), a2["slot"].clone()), (true.into(), 1.into()));
    let _ = std::fs::remove_file(&m.log);
}

#[tokio::test(flavor = "multi_thread")]
async fn a_host_port_that_never_answered_is_not_dead() {
    let ready = Switch::new(true).await;
    let host = Switch::new(false).await;
    let m = managed_with(Duration::from_secs(2), ready.port, host.port, FAST, "hostnever").await;
    let (_s1, mut r1, a) = hello_ok(&m.url, "orbit").await;
    assert_eq!(a["ok"], true);
    // many checks pass by; the session stays up and the set is not stopped
    assert_eq!(next_close(&mut r1, 2).await, None);
    assert_eq!(hook_lines(&m.log), ["start-orbit-1"]);
    let _ = std::fs::remove_file(&m.log);
}

#[tokio::test(flavor = "multi_thread")]
async fn a_host_port_seen_and_then_gone_is_dead() {
    let ready = Switch::new(true).await;
    let host = Switch::new(true).await;
    let m = managed_with(Duration::from_secs(2), ready.port, host.port, FAST, "hostgone").await;
    let (_s1, mut r1, a) = hello_ok(&m.url, "orbit").await;
    assert_eq!(a["ok"], true);
    tokio::time::sleep(Duration::from_millis(600)).await; // seen
    host.set(false).await;
    assert_eq!(next_close(&mut r1, 15).await, Some(4002));
    assert_eq!(wait_for_lines(&m.log, 2).await, ["start-orbit-1", "stop-orbit"]);
    let _ = std::fs::remove_file(&m.log);
}

#[tokio::test(flavor = "multi_thread")]
async fn a_missed_probe_does_not_end_a_session() {
    let ready = Switch::new(true).await;
    let host = Switch::new(false).await;
    // the retry comes 3 s after a miss: three misses in a row need an outage of 6 s, which a slow
    // test machine does not make out of this short one
    let checks = (Duration::from_millis(100), Duration::from_secs(3), 3);
    let m = managed_with(Duration::from_secs(2), ready.port, host.port, checks, "onemiss").await;
    let (_s1, mut r1, a) = hello_ok(&m.url, "orbit").await;
    assert_eq!(a["ok"], true);
    ready.set(false).await;
    tokio::time::sleep(Duration::from_millis(400)).await; // at least one check misses
    ready.set(true).await;
    assert_eq!(next_close(&mut r1, 8).await, None); // past the point where a third miss would have come
    assert_eq!(hook_lines(&m.log), ["start-orbit-1"]);
    let _ = std::fs::remove_file(&m.log);
}

#[tokio::test(flavor = "multi_thread")]
async fn an_old_watcher_does_not_kill_a_restarted_set() {
    let ready = Switch::new(true).await;
    let host = Switch::new(true).await;
    // the first set's watcher has seen the host; after a failure it waits 500 ms before rechecking
    let checks = (Duration::from_millis(100), Duration::from_millis(500), 3);
    let m = managed_with(Duration::from_secs(5), ready.port, host.port, checks, "oldwatch").await;
    let (s1, r1, a) = hello_ok(&m.url, "orbit").await;
    assert_eq!(a["ok"], true);
    tokio::time::sleep(Duration::from_millis(500)).await; // host seen
    drop((s1, r1));
    tokio::time::sleep(Duration::from_millis(400)).await; // no refs
    host.set(false).await;
    tokio::time::sleep(Duration::from_millis(250)).await; // the old watcher has missed once
    // a session switch restarts the set; the new set has no host yet, which is fine
    let (_s2, mut r2, b) = hello_ok(&m.url, "tower").await;
    assert_eq!(b["ok"], true, "{b}");
    // refused connects can take ~2 s each on Windows, so three misses need a long window
    assert_eq!(next_close(&mut r2, 10).await, None, "the old watcher ended the new set");
    assert_eq!(hook_lines(&m.log), ["start-orbit-1", "stop-orbit", "start-tower-1"]);
    let _ = std::fs::remove_file(&m.log);
}

#[tokio::test(flavor = "multi_thread")]
async fn admin_end_closes_with_4003_stops_the_set_and_frees_the_slot() {
    let ready = Switch::new(true).await;
    let host = Switch::new(false).await;
    let m = managed_with(Duration::from_secs(2), ready.port, host.port, NEVER, "adminend").await;
    let (_s1, mut r1, a) = hello_ok(&m.url, "orbit").await;
    assert_eq!(a["ok"], true);
    let (code, body) = http(m.admin, "/admin/end", "application/json", r#"{"tester":"alice","reason":"test\u0000 run"}"#).await;
    assert_eq!(code, 200, "{body}");
    let v: serde_json::Value = serde_json::from_str(&body).unwrap();
    assert_eq!(v, serde_json::json!({"sessions": 1, "set_stopped": true}));
    assert_eq!(next_close(&mut r1, 5).await, Some(4003));
    assert_eq!(hook_lines(&m.log), ["start-orbit-1", "stop-orbit"]);
    // the key still works: Play again gets a fresh set
    let (_s2, _r2, b) = hello_ok(&m.url, "orbit").await;
    assert_eq!((b["ok"].clone(), b["slot"].clone()), (true.into(), 1.into()));
    assert_eq!(wait_for_lines(&m.log, 3).await.len(), 3);
    let _ = std::fs::remove_file(&m.log);
}

#[tokio::test(flavor = "multi_thread")]
async fn a_dropped_admin_request_still_ends_the_tester() {
    let ready = Switch::new(true).await;
    let host = Switch::new(false).await;
    let m = managed_with(Duration::from_secs(20), ready.port, host.port, NEVER, "admindrop").await;
    let (_s1, mut r1, a) = hello_ok(&m.url, "orbit").await;
    assert_eq!(a["ok"], true);
    // the caller gives up right after sending: nobody reads the answer
    let mut s = TcpStream::connect(m.admin).await.unwrap();
    let body = r#"{"tester":"alice"}"#;
    let req = format!(
        "POST /admin/end HTTP/1.1\r\nHost: x\r\nAuthorization: Bearer {ADMIN_TOKEN}\r\nContent-Type: application/json\r\nContent-Length: {}\r\n\r\n{body}",
        body.len()
    );
    s.write_all(req.as_bytes()).await.unwrap();
    // 4003 shows the end has begun; the stop hook still has to run when the connection goes
    assert_eq!(next_close(&mut r1, 10).await, Some(4003));
    drop(s);
    assert_eq!(wait_for_lines(&m.log, 2).await, ["start-orbit-1", "stop-orbit"]);
    // not stuck: Play again gets a fresh set
    let (_s2, _r2, b) = hello_ok(&m.url, "orbit").await;
    assert_eq!(b["ok"], true, "{b}");
    let _ = std::fs::remove_file(&m.log);
}

#[tokio::test(flavor = "multi_thread")]
async fn admin_end_error_answers_and_the_public_listener_has_no_admin() {
    let ready = Switch::new(true).await;
    let host = Switch::new(false).await;
    let m = managed_with(Duration::from_secs(2), ready.port, host.port, NEVER, "adminerr").await;
    let (c, b) = http(m.admin, "/admin/end", "application/json", r#"{"tester":"nobody"}"#).await;
    assert_eq!((c, b.trim()), (404, r#"{"error":"no session or set"}"#));
    let (c, _) = http(m.admin, "/admin/end", "application/json", "not json").await;
    assert_eq!(c, 400);
    for body in [r#"{}"#, r#"{"reason":"x"}"#, r#"{"tester":""}"#, r#"{"tester":5}"#] {
        let (c, _) = http(m.admin, "/admin/end", "application/json", body).await;
        assert_eq!(c, 400, "{body}");
    }
    let (c, _) = http(m.admin, "/admin/end", "application/json", &format!(r#"{{"tester":"{}"}}"#, "t".repeat(65))).await;
    assert_eq!(c, 400);
    let (c, _) = http(m.admin, "/admin/end", "text/plain", r#"{"tester":"x"}"#).await;
    assert_eq!(c, 415);
    let long = format!(r#"{{"tester":"x","reason":"{}"}}"#, "a".repeat(201));
    let (c, _) = http(m.admin, "/admin/end", "application/json", &long).await;
    assert_eq!(c, 400);
    let big = format!(r#"{{"tester":"x","reason":"{}"}}"#, "a".repeat(5000));
    let (c, _) = http(m.admin, "/admin/end", "application/json", &big).await;
    assert_eq!(c, 413);
    // the public listener never serves /admin
    let public: SocketAddr = m.url.trim_start_matches("ws://").trim_end_matches("/relay/v1").parse().unwrap();
    let (c, _) = http(public, "/admin/end", "application/json", r#"{"tester":"alice"}"#).await;
    assert_eq!(c, 404);
}

#[tokio::test(flavor = "multi_thread")]
async fn a_non_loopback_admin_address_is_refused() {
    assert!(server::check_admin_addr("127.0.0.1:1".parse().unwrap()).is_ok());
    assert!(server::check_admin_addr("[::1]:1".parse().unwrap()).is_ok());
    assert!(server::check_admin_addr("0.0.0.0:1".parse().unwrap()).is_err());
    assert!(server::check_admin_addr("10.77.0.2:1".parse().unwrap()).is_err());
    // the binary refuses to start
    let keys = write_keys(&[("k", "t")]);
    let token = keys.with_file_name("admin-token-loopback");
    std::fs::write(&token, ADMIN_TOKEN).unwrap();
    let out = Command::new(env!("CARGO_BIN_EXE_d1-relay"))
        .args(["server", "--listen", "127.0.0.1:0", "--admin-listen", "0.0.0.0:0", "--admin-token-file"])
        .arg(&token)
        .arg("--keys")
        .arg(&keys)
        .stdin(Stdio::null())
        .output()
        .unwrap();
    assert_eq!(out.status.code(), Some(1));
    assert!(String::from_utf8_lossy(&out.stderr).contains("--admin-listen must be a loopback address"));
}

// A scripted relay server: accepts WebSockets, acks the handshake, then closes with `code`.
#[allow(clippy::result_large_err)] // the handshake callback type is fixed by tungstenite
async fn fake_server(code: Option<u16>, refuse_later: bool) -> (String, Arc<std::sync::atomic::AtomicUsize>) {
    use tokio_tungstenite::tungstenite::handshake::server::{Request, Response};
    use tokio_tungstenite::tungstenite::protocol::frame::coding::CloseCode;
    use tokio_tungstenite::tungstenite::protocol::CloseFrame;
    let l = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let url = format!("ws://{}/relay/v1", l.local_addr().unwrap());
    let count = Arc::new(std::sync::atomic::AtomicUsize::new(0));
    let c2 = count.clone();
    tokio::spawn(async move {
        loop {
            let (sock, _) = l.accept().await.unwrap();
            let c3 = c2.clone();
            tokio::spawn(async move {
                let cb = |_: &Request, mut resp: Response| {
                    resp.headers_mut().insert("Sec-WebSocket-Protocol", "d1-relay.v1".parse().unwrap());
                    Ok(resp)
                };
                let Ok(mut ws) = tokio_tungstenite::accept_hdr_async(sock, cb).await else { return };
                let _ = ws.next().await; // the hello
                let n = c3.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
                if refuse_later && n > 0 {
                    let _ = ws.send(Message::Text(r#"{"ok":false,"error":"unknown key"}"#.into())).await;
                    return;
                }
                let _ = ws.send(Message::Text(r#"{"ok":true,"session":"s","slot":1}"#.into())).await;
                match code {
                    Some(code) => {
                        let _ = ws
                            .send(Message::Close(Some(CloseFrame { code: CloseCode::from(code), reason: "".into() })))
                            .await;
                    }
                    None => return, // a plain drop
                }
                while ws.next().await.is_some() {}
            });
        }
    });
    (url, count)
}

fn plain_client_cfg(url: &str, port: u16) -> ClientConfig {
    ClientConfig {
        url: url.into(),
        key: "k".into(),
        install_id: "i".into(),
        release: "t".into(),
        launcher_version: "0".into(),
        session_name: "orbit".into(),
        busy_retry: Duration::from_secs(1),
        lab_addr: ip(CLIENT_LAB),
        loop_addr: ip(CLIENT_LOOP),
        ports: Arc::new(Allowlist { role0: RolePorts { tcp: vec![port], udp: vec![] }, role1: RolePorts::default() }),
        port_offset: 0,
        low_port_offset: 0,
        loop_ports: None,
        activity: None,
    }
}

#[tokio::test(flavor = "multi_thread")]
async fn client_stops_on_4001_and_4003_with_exit_4() {
    for (code, text) in [
        (4001, "a newer session from this PC replaced this one"),
        (4003, "staff ended this session"),
    ] {
        let (url, count) = fake_server(Some(code), false).await;
        let (tx, _rx) = mpsc::unbounded_channel();
        let e = tokio::time::timeout(Duration::from_secs(10), client::run(plain_client_cfg(&url, free_port()), tx))
            .await
            .unwrap();
        assert_eq!(e.exit_code(), 4, "{code}");
        assert_eq!(e.to_string(), format!("d1-relay: ended: {text}"));
        assert_eq!(count.load(std::sync::atomic::Ordering::SeqCst), 1, "{code}: no reconnect");
    }
}

#[tokio::test(flavor = "multi_thread")]
async fn client_reconnects_on_4002_other_codes_and_a_drop() {
    for code in [Some(4002), Some(4004), Some(1008), Some(1011), Some(1000), None] {
        let (url, count) = fake_server(code, false).await;
        let (tx, _rx) = mpsc::unbounded_channel();
        let h = tokio::spawn(client::run(plain_client_cfg(&url, free_port()), tx));
        let mut n = 0;
        for _ in 0..80 {
            n = count.load(std::sync::atomic::Ordering::SeqCst);
            if n >= 2 {
                break;
            }
            tokio::time::sleep(Duration::from_millis(100)).await;
        }
        assert!(n >= 2, "{code:?}: the client did not reconnect");
        assert!(!h.is_finished(), "{code:?}");
        h.abort();
    }
}

#[tokio::test(flavor = "multi_thread")]
async fn binary_prints_ended_to_stdout_and_exits_4() {
    let (url, _count) = fake_server(Some(4003), false).await;
    let key_file = write_keys(&[("k", "t")]).with_file_name("keyfile-ended");
    std::fs::write(&key_file, "k").unwrap();
    let port = free_port();
    let out = tokio::task::spawn_blocking(move || {
        Command::new(env!("CARGO_BIN_EXE_d1-relay"))
            .args(["client", "--url", &url, "--install-id", "abc", "--release", "t", "--session", "orbit"])
            .args(["--lab-addr", CLIENT_LAB, "--loop-addr", CLIENT_LOOP])
            .arg("--key-file")
            .arg(&key_file)
            .arg("--ports")
            .arg({
                let p = key_file.with_file_name("ports-ended.json");
                std::fs::write(&p, format!(r#"{{"role0":{{"tcp":[{port}],"udp":[]}},"role1":{{"tcp":[]}}}}"#)).unwrap();
                p
            })
            .stdin(Stdio::null())
            .output()
            .unwrap()
    })
    .await
    .unwrap();
    assert_eq!(out.status.code(), Some(4));
    let stdout = String::from_utf8_lossy(&out.stdout);
    assert!(stdout.lines().any(|l| l == "d1-relay: ended: staff ended this session"), "{stdout}");
}

/// Close politely and wait for the server to finish with the session.
async fn close_and_wait(mut s: RawSink, mut r: RawStream) {
    let _ = s.send(Message::Close(None)).await;
    let _ = tokio::time::timeout(Duration::from_secs(10), async { while r.next().await.is_some() {} }).await;
    tokio::time::sleep(Duration::from_millis(300)).await;
}

/// Poll `f` until it holds, for up to `secs`.
async fn wait_until(secs: u64, mut f: impl FnMut() -> bool) -> bool {
    let deadline = tokio::time::Instant::now() + Duration::from_secs(secs);
    while tokio::time::Instant::now() < deadline {
        if f() {
            return true;
        }
        tokio::time::sleep(Duration::from_millis(20)).await;
    }
    false
}

#[tokio::test(flavor = "multi_thread")]
async fn client_revoked_key_reconnects_then_is_refused_with_exit_3() {
    // the old close code 1008, then "unknown key" in the next handshake
    let (url, count) = fake_server(Some(1008), true).await;
    let (tx, _rx) = mpsc::unbounded_channel();
    let e = tokio::time::timeout(Duration::from_secs(30), client::run(plain_client_cfg(&url, free_port()), tx))
        .await
        .unwrap();
    assert_eq!(e.exit_code(), 3);
    assert_eq!(e.to_string(), "d1-relay: refused: unknown key");
    assert_eq!(count.load(std::sync::atomic::Ordering::SeqCst), 2);
}

#[tokio::test(flavor = "multi_thread")]
async fn acquire_never_ends_a_live_session_on_its_own_probe() {
    let ready = Switch::new(true).await;
    let host = Switch::new(false).await;
    let m = managed_with(Duration::from_secs(2), ready.port, host.port, NEVER, "acqlive").await;
    let (_s1, mut r1, a) = hello_ok(&m.url, "orbit").await;
    assert_eq!(a["ok"], true);
    ready.set(false).await;
    // sessions are open, so this handshake does not probe: it joins the set, and nobody is ended
    // (another install, so it does not supersede the first session)
    let (mut s2, mut r2) = raw_connect(&m.url).await;
    let b = raw_hello_full(&mut s2, &mut r2, "key-a", "orbit", "inst-2").await;
    assert_eq!(b["ok"], true, "{b}");
    assert_eq!(next_close(&mut r1, 2).await, None);
    assert_eq!(hook_lines(&m.log), ["start-orbit-1"]);
    let _ = std::fs::remove_file(&m.log);
}

struct FakeEnder {
    ended: std::sync::atomic::AtomicBool,
    gone: std::sync::atomic::AtomicBool,
}

impl d1_relay::sets::SessionEnder for FakeEnder {
    fn end(&self, _tester: &str, _why: End) -> Vec<u64> {
        self.ended.store(true, std::sync::atomic::Ordering::SeqCst);
        vec![1]
    }
    fn live(&self, _tester: &str, _ids: &[u64]) -> usize {
        usize::from(!self.gone.load(std::sync::atomic::Ordering::SeqCst))
    }
}

#[tokio::test(flavor = "multi_thread")]
async fn a_session_arriving_while_a_set_is_dying_gets_a_fresh_set() {
    use std::sync::atomic::{AtomicBool, Ordering};
    let ready = Switch::new(true).await;
    let host = Switch::new(false).await;
    let log = std::env::temp_dir().join(format!("d1relay-dying-{}.txt", std::process::id()));
    let _ = std::fs::remove_file(&log);
    let (launch, stop) = hook_cmds(&log);
    let mgr = Manager::new(SetConfig {
        max_sets: 2,
        launch_cmd: Some(launch),
        stop_cmd: Some(stop),
        store_root: std::env::temp_dir().join("d1relay-store-dying"),
        log_root: std::env::temp_dir().join("d1relay-log-dying"),
        ready_timeout: Duration::from_secs(30),
        idle_stop: Duration::from_secs(600),
        lab_template: TARGET_LAB.into(),
        loop_template: TARGET_LOOP.into(),
        ready_port: ready.port,
        target_port_offset: 0,
        busy_wait: Duration::from_secs(60),
        exposure: None,
        host_port: host.port,
        check_interval: Duration::from_millis(50),
        check_gap: Duration::from_millis(20),
        check_failures: 1,
        check_fail_delay: Duration::ZERO,
    })
    .unwrap();
    let ender = Arc::new(FakeEnder { ended: AtomicBool::new(false), gone: AtomicBool::new(false) });
    mgr.set_ender(ender.clone());
    let l1 = mgr.acquire("alice", None, "s1", "orbit", None).await.unwrap();
    ready.set(false).await;
    // the watcher judged the set dead and is waiting for the old session to go
    assert!(wait_until(60, || ender.ended.load(Ordering::SeqCst)).await, "watcher never ended the sessions");
    let m2 = mgr.clone();
    let second = tokio::spawn(async move {
        m2.acquire("alice", None, "s2", "orbit", None)
            .await
            .map(|l| l.slot)
    });
    tokio::time::sleep(Duration::from_millis(500)).await;
    assert!(!second.is_finished(), "a new session was handed the dying set");
    assert_eq!(hook_lines(&log), ["start-orbit-1"]);
    // the old session goes: the dead set is stopped and the newcomer gets a fresh one
    ready.set(true).await;
    ender.gone.store(true, Ordering::SeqCst);
    let slot = tokio::time::timeout(Duration::from_secs(60), second).await.unwrap().unwrap().unwrap();
    assert_eq!(slot, 1);
    assert_eq!(wait_for_lines(&log, 3).await, ["start-orbit-1", "stop-orbit", "start-orbit-1"]);
    drop(l1);
    let _ = std::fs::remove_file(&log);
}

#[tokio::test(flavor = "multi_thread")]
async fn an_old_watchers_late_probe_touches_nothing() {
    let ready = Switch::new(true).await;
    let host = Switch::new(false).await;
    // one failed probe is enough to judge a set dead, but the old watcher sits on its failed probe
    // for 3 s before acting on it
    let checks = (Duration::from_millis(50), Duration::from_millis(50), 1);
    let m = managed_full(Duration::from_secs(30), ready.port, host.port, checks, Duration::from_secs(3), "latewatch").await;
    let (s1, r1, a) = hello_ok(&m.url, "orbit").await;
    assert_eq!(a["ok"], true);
    close_and_wait(s1, r1).await;
    ready.set(false).await;
    tokio::time::sleep(Duration::from_millis(800)).await; // the old watcher's probe has failed
    ready.set(true).await;
    // a session switch restarts the set under a new start generation
    let (_s2, mut r2, b) = hello_ok(&m.url, "tower").await;
    assert_eq!(b["ok"], true, "{b}");
    // the old watcher wakes up inside this window and must leave the new start alone
    assert_eq!(next_close(&mut r2, 6).await, None);
    assert_eq!(hook_lines(&m.log), ["start-orbit-1", "stop-orbit", "start-tower-1"]);
    let _ = std::fs::remove_file(&m.log);
}

#[tokio::test(flavor = "multi_thread")]
async fn admin_requires_the_bearer_token_before_reading_the_body() {
    let ready = Switch::new(true).await;
    let host = Switch::new(false).await;
    let m = managed_with(Duration::from_secs(2), ready.port, host.port, NEVER, "adminauth").await;
    let ok_body = r#"{"tester":"nobody"}"#;
    let wrong = format!("Bearer {}x", ADMIN_TOKEN);
    let cases: [(Option<&str>, &str); 6] = [
        (None, ok_body),
        (Some("Bearer wrong-token-wrong-token-wrong-token"), ok_body),
        (Some(wrong.as_str()), ok_body),
        (Some("Bearer "), ok_body),
        (Some("Bearer"), ok_body),
        (None, "this is not json"), // 401 first, the body is never parsed
    ];
    for (auth, body) in cases {
        let (c, b) = http_auth(m.admin, "/admin/end", "application/json", body, auth).await;
        assert_eq!((c, b.trim()), (401, r#"{"error":"unauthorized"}"#), "{auth:?}");
    }
    // the right token reaches the handler (404: this tester has nothing)
    let (c, _) = http(m.admin, "/admin/end", "application/json", ok_body).await;
    assert_eq!(c, 404);
}

#[derive(Clone)]
struct LogBuf(Arc<std::sync::Mutex<Vec<u8>>>);

impl std::io::Write for LogBuf {
    fn write(&mut self, b: &[u8]) -> std::io::Result<usize> {
        self.0.lock().unwrap().extend_from_slice(b);
        Ok(b.len())
    }
    fn flush(&mut self) -> std::io::Result<()> {
        Ok(())
    }
}

#[tokio::test(flavor = "multi_thread")]
async fn the_admin_token_never_reaches_the_log() {
    let buf = LogBuf(Arc::new(std::sync::Mutex::new(Vec::new())));
    let b2 = buf.clone();
    // the only test that installs a global subscriber; the others just log into it
    let _ = tracing_subscriber::fmt()
        .with_writer(move || b2.clone())
        .with_ansi(false)
        .with_max_level(tracing::Level::TRACE)
        .try_init();
    let ready = Switch::new(true).await;
    let host = Switch::new(false).await;
    let m = managed_with(Duration::from_secs(2), ready.port, host.port, NEVER, "adminlog").await;
    let (_s1, _r1, a) = hello_ok(&m.url, "orbit").await;
    assert_eq!(a["ok"], true);
    let wrong = "Bearer wrong-token-wrong-token-wrong-token";
    let (c, _) = http_auth(m.admin, "/admin/end", "application/json", r#"{"tester":"alice"}"#, Some(wrong)).await;
    assert_eq!(c, 401);
    let (c, _) = http(m.admin, "/admin/end", "application/json", r#"{"tester":"alice","reason":"log check"}"#).await;
    assert_eq!(c, 200);
    let text = String::from_utf8_lossy(&buf.0.lock().unwrap()).to_string();
    assert!(text.contains("staff ended tester"), "log capture did not work: {text}");
    assert!(!text.contains(ADMIN_TOKEN), "the admin token was logged");
    assert!(!text.contains("wrong-token-wrong-token"), "a presented token was logged");
}

#[tokio::test(flavor = "multi_thread")]
async fn admin_flags_must_come_as_a_pair_and_the_token_must_be_long_enough() {
    let dir = write_keys(&[("k", "t")]);
    let keys = dir.clone();
    let good = dir.with_file_name("admin-token-good");
    std::fs::write(&good, format!("{ADMIN_TOKEN}\n")).unwrap();
    let short = dir.with_file_name("admin-token-short");
    std::fs::write(&short, "short-secret-value\n").unwrap();
    let run = |extra: Vec<std::ffi::OsString>| {
        Command::new(env!("CARGO_BIN_EXE_d1-relay"))
            .args(["server", "--listen", "127.0.0.1:0", "--keys"])
            .arg(&keys)
            .args(extra)
            .stdin(Stdio::null())
            .output()
            .unwrap()
    };
    let o = run(vec!["--admin-listen".into(), "127.0.0.1:0".into()]);
    assert_eq!(o.status.code(), Some(1));
    assert!(String::from_utf8_lossy(&o.stderr).contains("must be given together"));
    let o = run(vec!["--admin-token-file".into(), good.clone().into()]);
    assert_eq!(o.status.code(), Some(1));
    assert!(String::from_utf8_lossy(&o.stderr).contains("must be given together"));
    let o = run(vec!["--admin-listen".into(), "127.0.0.1:0".into(), "--admin-token-file".into(), short.into()]);
    assert_eq!(o.status.code(), Some(1));
    let err = String::from_utf8_lossy(&o.stderr).to_string();
    assert!(err.contains("at least 32 characters") && !err.contains("short-secret-value"), "{err}");
}

// ---- session map (--session-map) ----

/// A relay server with a session map folder (created here, as the operator would).
async fn mapped(tag: &str) -> (Managed, std::path::PathBuf) {
    let dir = std::env::temp_dir().join(format!("d1relay-map-{tag}-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();
    let ready_port = {
        let l = TcpListener::bind((ip(TARGET_LAB), 0)).await.unwrap();
        l.local_addr().unwrap().port()
    };
    tokio::spawn(async move {
        let l = TcpListener::bind((ip(TARGET_LAB), ready_port)).await.unwrap();
        loop {
            let _ = l.accept().await;
        }
    });
    let m = managed_core(
        Duration::from_secs(5),
        ready_port,
        4110,
        (Duration::from_secs(3600), Duration::from_secs(3), 3),
        Duration::ZERO,
        Some(dir.clone()),
        tag,
    )
    .await;
    (m, dir)
}

fn map_entry(dir: &std::path::Path, session: &str) -> serde_json::Value {
    let text = std::fs::read_to_string(dir.join(session)).unwrap_or_else(|e| panic!("no map file for {session}: {e}"));
    serde_json::from_str(&text).unwrap()
}

fn sid(ack: &serde_json::Value) -> String {
    assert_eq!(ack["ok"], true, "{ack}");
    ack["session"].as_str().unwrap().to_string()
}

#[tokio::test(flavor = "multi_thread")]
async fn a_fresh_set_maps_to_its_own_session() {
    let (m, dir) = mapped("fresh").await;
    let (_s, _r, a) = hello_ok(&m.url, "orbit").await;
    let id = sid(&a);
    let e = map_entry(&dir, &id);
    assert_eq!(e["log_session"], id.as_str());
    assert_eq!(e["tester"], "alice");
    assert_eq!(e["slot"], a["slot"]);
    let _ = std::fs::remove_file(&m.log);
    let _ = std::fs::remove_dir_all(&dir);
}


#[tokio::test(flavor = "multi_thread")]
async fn a_set_marked_no_reuse_restarts_for_the_next_session() {
    let ready = Switch::new(true).await;
    let host = Switch::new(false).await;
    let log = std::env::temp_dir().join(format!("d1relay-noreuse-{}.txt", std::process::id()));
    let _ = std::fs::remove_file(&log);
    let log_root = std::env::temp_dir().join(format!("d1relay-log-noreuse-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&log_root);
    let (launch, stop) = hook_cmds(&log);
    let mgr = Manager::new(SetConfig {
        max_sets: 2,
        launch_cmd: Some(launch),
        stop_cmd: Some(stop),
        store_root: std::env::temp_dir().join("d1relay-store-noreuse"),
        log_root: log_root.clone(),
        ready_timeout: Duration::from_secs(30),
        idle_stop: Duration::from_secs(600),
        lab_template: TARGET_LAB.into(),
        loop_template: TARGET_LOOP.into(),
        ready_port: ready.port,
        target_port_offset: 0,
        busy_wait: Duration::from_millis(300),
        exposure: None,
        host_port: host.port,
        check_interval: Duration::from_secs(600),
        check_gap: Duration::from_millis(20),
        check_failures: 1,
        check_fail_delay: Duration::ZERO,
    })
    .unwrap();
    let l1 = mgr.acquire("alice", None, "s1", "mission1", Some(187)).await.unwrap();
    assert_eq!(wait_for_lines(&log, 1).await, ["start-mission1-1"]);
    // the hook held the pick back and marks the set; while its session is open it is still reused
    std::fs::write(log_root.join("alice").join("s1").join("no-reuse"), b"pick 187 held
").unwrap();
    let l2 = mgr.acquire("alice", None, "s2", "mission1", Some(187)).await.unwrap();
    assert_eq!(l2.log_session, "s1", "reused while its session is open");
    l1.finish().await;
    l2.finish().await;
    // the same request after the sessions closed: a fresh set, not the marked one
    let l3 = mgr.acquire("alice", None, "s3", "mission1", Some(187)).await.unwrap();
    assert_eq!(l3.log_session, "s3", "the fresh set logs to the new session");
    l3.finish().await;
    // an unmarked set is reused as before
    let l4 = mgr.acquire("alice", None, "s4", "mission1", Some(187)).await.unwrap();
    assert_eq!(l4.log_session, "s3");
    assert_eq!(
        wait_for_lines(&log, 3).await,
        ["start-mission1-1", "stop-mission1", "start-mission1-1"]
    );
    drop(l4);
    let _ = std::fs::remove_file(&log);
    let _ = std::fs::remove_dir_all(&log_root);
}

#[tokio::test(flavor = "multi_thread")]
async fn a_reused_set_maps_later_sessions_to_the_first() {
    let (m, dir) = mapped("reuse").await;
    let (mut s1, mut r1) = raw_connect(&m.url).await;
    let first = sid(&raw_hello_full(&mut s1, &mut r1, "key-a", "orbit", "inst-1").await);
    // other installs, so the first session stays open and the set is reused (twice in a row)
    let (mut s2, mut r2) = raw_connect(&m.url).await;
    let second = sid(&raw_hello_full(&mut s2, &mut r2, "key-a", "orbit", "inst-2").await);
    let (mut s3, mut r3) = raw_connect(&m.url).await;
    let third = sid(&raw_hello_full(&mut s3, &mut r3, "key-a", "orbit", "inst-3").await);
    assert_eq!(wait_for_lines(&m.log, 1).await, ["start-orbit-1"], "the set should have been started once");
    assert_eq!(map_entry(&dir, &first)["log_session"], first.as_str());
    assert_eq!(map_entry(&dir, &second)["log_session"], first.as_str());
    assert_eq!(map_entry(&dir, &third)["log_session"], first.as_str());
    drop((s1, s2, s3, r1, r2, r3));
    let _ = std::fs::remove_file(&m.log);
    let _ = std::fs::remove_dir_all(&dir);
}

#[tokio::test(flavor = "multi_thread")]
async fn a_restarted_set_maps_to_the_session_that_started_it() {
    let (m, dir) = mapped("restart").await;
    let (mut s1, mut r1) = raw_connect(&m.url).await;
    let first = sid(&raw_hello_full(&mut s1, &mut r1, "key-a", "orbit", "inst-1").await);
    // the same install switches session: the old session ends and the set is started again
    let (mut s2, mut r2) = raw_connect(&m.url).await;
    let second = sid(&raw_hello_full(&mut s2, &mut r2, "key-a", "tower", "inst-1").await);
    assert_eq!(wait_for_lines(&m.log, 3).await, ["start-orbit-1", "stop-orbit", "start-tower-1"]);
    assert_eq!(map_entry(&dir, &first)["log_session"], first.as_str());
    assert_eq!(map_entry(&dir, &second)["log_session"], second.as_str());
    // a later session on the new set maps to the one that started it, not to the old set's
    let (mut s3, mut r3) = raw_connect(&m.url).await;
    let third = sid(&raw_hello_full(&mut s3, &mut r3, "key-a", "tower", "inst-2").await);
    assert_eq!(map_entry(&dir, &third)["log_session"], second.as_str());
    drop((s1, s2, s3, r1, r2, r3));
    let _ = std::fs::remove_file(&m.log);
    let _ = std::fs::remove_dir_all(&dir);
}

#[tokio::test(flavor = "multi_thread")]
async fn without_the_flag_nothing_is_written() {
    let dir = std::env::temp_dir().join(format!("d1relay-map-off-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();
    let m = managed(Duration::from_secs(5), Duration::ZERO, "mapoff").await;
    let (_s, _r, a) = hello_ok(&m.url, "orbit").await;
    assert_eq!(a["ok"], true, "{a}");
    assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 0);
    let _ = std::fs::remove_file(&m.log);
    let _ = std::fs::remove_dir_all(&dir);
}

#[tokio::test(flavor = "multi_thread")]
async fn a_missing_map_folder_does_not_stop_a_session() {
    let (m, dir) = mapped("missing").await;
    std::fs::remove_dir_all(&dir).unwrap();
    let started = std::time::Instant::now();
    let (_s, _r, a) = hello_ok(&m.url, "orbit").await;
    assert_eq!(a["ok"], true, "{a}");
    assert!(started.elapsed() < Duration::from_secs(5), "the failed write delayed the session");
    assert!(!dir.exists(), "the relay must not create the folder");
    let _ = std::fs::remove_file(&m.log);
}

#[tokio::test(flavor = "multi_thread")]
async fn a_map_file_holds_three_fields_and_no_key() {
    let (m, dir) = mapped("fields").await;
    let (_s, _r, a) = hello_ok(&m.url, "orbit").await;
    let id = sid(&a);
    let text = std::fs::read_to_string(dir.join(&id)).unwrap();
    assert!(text.ends_with('\n') && text.matches('\n').count() == 1, "{text:?}");
    let v: serde_json::Value = serde_json::from_str(&text).unwrap();
    let mut keys: Vec<&String> = v.as_object().unwrap().keys().collect();
    keys.sort();
    assert_eq!(keys, ["log_session", "slot", "tester"]);
    assert!(!text.contains("key-a") && !text.contains("\"i\""), "{text}"); // the key and the install id
    // no temporary file is left behind
    let names: Vec<String> =
        std::fs::read_dir(&dir).unwrap().map(|e| e.unwrap().file_name().to_string_lossy().into_owned()).collect();
    assert_eq!(names, [id]);
    let _ = std::fs::remove_file(&m.log);
    let _ = std::fs::remove_dir_all(&dir);
}

#[tokio::test(flavor = "multi_thread")]
async fn a_dead_set_restart_maps_to_the_session_that_started_the_new_set() {
    let dir = std::env::temp_dir().join(format!("d1relay-map-dead-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();
    let ready = Switch::new(true).await;
    let m = managed_core(Duration::from_secs(2), ready.port, 4110, NEVER, Duration::ZERO, Some(dir.clone()), "mapdead").await;
    let (s1, r1, a) = hello_ok(&m.url, "orbit").await;
    let first = sid(&a);
    close_and_wait(s1, r1).await;
    ready.set(false).await;
    let url = m.url.clone();
    let second = tokio::spawn(async move { hello_ok(&url, "orbit").await });
    assert_eq!(wait_for_lines(&m.log, 3).await, ["start-orbit-1", "stop-orbit", "start-orbit-1"]);
    ready.set(true).await;
    let (_s, _r, a2) = tokio::time::timeout(Duration::from_secs(20), second).await.unwrap().unwrap();
    let second = sid(&a2);
    assert_eq!(map_entry(&dir, &first)["log_session"], first.as_str());
    assert_eq!(map_entry(&dir, &second)["log_session"], second.as_str());
    let _ = std::fs::remove_file(&m.log);
    let _ = std::fs::remove_dir_all(&dir);
}

fn loop_ports_cfg(url: &str, a: u16, b: u16, only: Option<Vec<u16>>) -> ClientConfig {
    let mut cfg = plain_client_cfg(url, free_port());
    cfg.ports = Arc::new(Allowlist {
        role0: RolePorts::default(),
        role1: RolePorts { tcp: vec![a, b], udp: vec![free_port()] },
    });
    cfg.loop_ports = only;
    cfg
}

#[tokio::test(flavor = "multi_thread")]
async fn loop_ports_binds_only_the_named_tcp_ports_and_no_udp() {
    let (url, _count) = fake_server(None, false).await;
    let occupied = std::net::TcpListener::bind((ip(CLIENT_LOOP), 0)).unwrap();
    let b = occupied.local_addr().unwrap().port();
    let a = free_port();
    let udp = std::net::UdpSocket::bind((ip(CLIENT_LOOP), 0)).unwrap();
    let mut cfg = loop_ports_cfg(&url, a, b, Some(vec![a]));
    Arc::get_mut(&mut cfg.ports).unwrap().role1.udp = vec![udp.local_addr().unwrap().port()];
    let (h, _, _) = start_client_with_config(cfg).await;
    let _named_connection = app_connect(CLIENT_LOOP, a).await;
    h.abort();
    drop((occupied, udp));
}

#[tokio::test(flavor = "multi_thread")]
async fn loop_ports_absent_binds_everything() {
    let (url, _count) = fake_server(None, false).await;
    let (a, b) = (free_port(), free_port());
    let cfg = loop_ports_cfg(&url, a, b, None);
    let udp = cfg.ports.role1.udp[0];
    let (h, _, _) = start_client_with_config(cfg).await;
    let _a = app_connect(CLIENT_LOOP, a).await;
    let _b = app_connect(CLIENT_LOOP, b).await;
    assert!(std::net::UdpSocket::bind((ip(CLIENT_LOOP), udp)).is_err());
    h.abort();
}

#[tokio::test(flavor = "multi_thread")]
async fn loop_ports_outside_the_allowlist_is_an_error_before_any_bind() {
    let (url, _count) = fake_server(None, false).await;
    let (a, b) = (free_port(), free_port());
    let cfg = loop_ports_cfg(&url, a, b, Some(vec![a, 9]));
    let (tx, _rx) = mpsc::unbounded_channel();
    let e = tokio::time::timeout(Duration::from_secs(5), client::run(cfg, tx)).await.unwrap();
    assert_eq!(e.exit_code(), 2);
    assert!(e.to_string().contains("--loop-ports: 9 "), "{e}");
    assert!(std::net::TcpListener::bind((ip(CLIENT_LOOP), a)).is_ok(), "nothing was bound");
}

#[test]
fn binary_refuses_a_loop_port_outside_the_allowlist() {
    let out = Command::new(env!("CARGO_BIN_EXE_d1-relay"))
        .args(["client", "--url", "ws://127.0.0.1:1", "--install-id", "i", "--release", "t", "--session", "orbit"])
        .args(["--loop-ports", "31313,9"])
        .env("D1_RELAY_KEY", "k")
        .output()
        .unwrap();
    assert_eq!(out.status.code(), Some(2));
    assert!(String::from_utf8_lossy(&out.stderr).contains("--loop-ports: 9 "));
}

#[tokio::test(flavor = "multi_thread")]
async fn a_changed_account_restarts_the_set_once_it_is_free() {
    use d1_relay::keys::Account;
    let ready = Switch::new(true).await;
    let host = Switch::new(false).await;
    let log = std::env::temp_dir().join(format!("d1relay-acct-{}.txt", std::process::id()));
    let _ = std::fs::remove_file(&log);
    let (launch, stop) = hook_cmds(&log);
    let mgr = Manager::new(SetConfig {
        max_sets: 2,
        launch_cmd: Some(launch),
        stop_cmd: Some(stop),
        store_root: std::env::temp_dir().join("d1relay-store-acct"),
        log_root: std::env::temp_dir().join("d1relay-log-acct"),
        ready_timeout: Duration::from_secs(30),
        idle_stop: Duration::from_secs(600),
        lab_template: TARGET_LAB.into(),
        loop_template: TARGET_LOOP.into(),
        ready_port: ready.port,
        target_port_offset: 0,
        busy_wait: Duration::from_millis(300),
        exposure: None,
        host_port: host.port,
        check_interval: Duration::from_secs(600),
        check_gap: Duration::from_millis(20),
        check_failures: 1,
        check_fail_delay: Duration::ZERO,
    })
    .unwrap();
    let acct = |id: &str| Account {
        account: id.into(),
        name: "abc".into(),
        start: Some("fresh".into()),
    };
    let (a, b) = (acct("a00000000000a"), acct("a00000000000b"));
    let l1 = mgr.acquire("alice", Some(&a), "s1", "orbit", None).await.unwrap();
    // the same account while the set is open reuses it
    let l2 = mgr.acquire("alice", Some(&a), "s2", "orbit", None).await.unwrap();
    assert_eq!(wait_for_lines(&log, 1).await, ["start-orbit-1"]);
    // a different account (or none) while sessions are open is busy, like a session switch
    assert_eq!(
        mgr.acquire("alice", Some(&b), "s3", "orbit", None)
            .await
            .err()
            .as_deref(),
        Some("session busy")
    );
    assert_eq!(
        mgr.acquire("alice", None, "s3", "orbit", None)
            .await
            .err()
            .as_deref(),
        Some("session busy")
    );
    drop((l1, l2));
    // once free the set restarts with the new account, and again for None
    let l3 = mgr.acquire("alice", Some(&b), "s4", "orbit", None).await.unwrap();
    drop(l3);
    let l4 = mgr.acquire("alice", None, "s5", "orbit", None).await.unwrap();
    assert_eq!(
        wait_for_lines(&log, 5).await,
        [
            "start-orbit-1",
            "stop-orbit",
            "start-orbit-1",
            "stop-orbit",
            "start-orbit-1"
        ]
    );
    drop(l4);
    let _ = std::fs::remove_file(&log);
}

/// A static-set server whose targets are `lab`:port+`target_offset`, with an allowlist of role 0 TCP `ports`.
async fn offset_server(ports: Vec<u16>, target_offset: u16) -> String {
    let keys = write_keys(&[(KEY, "alice")]);
    let state = Arc::new(ServerState::new(
        KeyStore::open(keys).unwrap(),
        Arc::new(Allowlist {
            role0: RolePorts {
                tcp: ports,
                udp: vec![],
            },
            role1: RolePorts::default(),
        }),
        Sets::Static {
            slot: 1,
            targets: Targets {
                lab: ip(TARGET_LAB),
                loopback: ip(TARGET_LOOP),
                port_offset: target_offset,
            },
        },
        ServerLimits::default(),
    ));
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(async move {
        let _ = server::serve(listener, state, std::future::pending::<()>()).await;
    });
    format!("ws://{addr}/relay/v1")
}

#[tokio::test(flavor = "multi_thread")]
async fn low_port_offset_moves_only_role_0_ports_below_1024_and_keeps_the_original_port_on_the_wire(
) {
    // The server connects to port+target_offset, so a working echo through the client proves the stream
    // was tagged with the canonical port 80 although the client listened at 80+N.
    let (echo_l, echo_port) = tcp_listener(TARGET_LAB).await;
    tokio::spawn(async move {
        loop {
            let (mut s, _) = echo_l.accept().await.unwrap();
            tokio::spawn(async move {
                let (mut r, mut w) = s.split();
                let _ = tokio::io::copy(&mut r, &mut w).await;
            });
        }
    });
    let target_offset = echo_port - 80;
    let high = free_port();
    let n = free_port() - 80; // 80+n is a port nothing holds
    let url = offset_server(vec![80, high], target_offset).await;
    let mut cfg = plain_client_cfg(&url, 80);
    cfg.key = KEY.into();
    cfg.ports = Arc::new(Allowlist {
        role0: RolePorts {
            tcp: vec![80, high],
            udp: vec![],
        },
        role1: RolePorts::default(),
    });
    cfg.low_port_offset = n;
    let (h, _, _) = start_client_with_config(cfg).await;

    let mut s = app_connect(CLIENT_LAB, 80 + n).await;
    s.write_all(b"low port").await.unwrap();
    let mut b = [0u8; 8];
    tokio::time::timeout(Duration::from_secs(5), s.read_exact(&mut b))
        .await
        .unwrap()
        .unwrap();
    assert_eq!(&b, b"low port");

    // a port from 1024 up is bound where it always was, and not moved by N
    let _high = app_connect(CLIENT_LAB, high).await;
    assert!(
        std::net::TcpListener::bind((ip(CLIENT_LAB), high + n)).is_ok(),
        "{} is held",
        high + n
    );
    h.abort();
}

#[tokio::test(flavor = "multi_thread")]
async fn low_port_offset_is_added_to_the_test_port_offset_and_never_moves_role_1() {
    let (echo_l, echo_port) = tcp_listener(TARGET_LAB).await;
    tokio::spawn(async move {
        loop {
            let (mut s, _) = echo_l.accept().await.unwrap();
            tokio::spawn(async move {
                let (mut r, mut w) = s.split();
                let _ = tokio::io::copy(&mut r, &mut w).await;
            });
        }
    });
    let url = offset_server(vec![80], echo_port - 80).await;
    let mut cfg = plain_client_cfg(&url, 80);
    cfg.key = KEY.into();
    let loop_port = free_port();
    cfg.ports = Arc::new(Allowlist {
        role0: RolePorts {
            tcp: vec![80],
            udp: vec![],
        },
        role1: RolePorts {
            tcp: vec![loop_port],
            udp: vec![],
        },
    });
    let total = free_port() - 80;
    cfg.low_port_offset = total - 7;
    cfg.port_offset = 7;
    let (h, _, _) = start_client_with_config(cfg).await;
    let mut s = app_connect(CLIENT_LAB, 80 + total).await;
    s.write_all(b"sum").await.unwrap();
    let mut b = [0u8; 3];
    tokio::time::timeout(Duration::from_secs(5), s.read_exact(&mut b))
        .await
        .unwrap()
        .unwrap();
    assert_eq!(&b, b"sum");
    // role 1 is not low-port moved: only the test port offset (7) applies
    let _ = app_connect(CLIENT_LOOP, loop_port + 7).await;
    h.abort();
}

#[tokio::test(flavor = "multi_thread")]
async fn low_port_offset_that_overflows_is_a_config_error_before_any_bind() {
    let (url, _count) = fake_server(None, false).await;
    let mut cfg = plain_client_cfg(&url, 80);
    cfg.low_port_offset = 64_513; // 1023 + 64513 = 65536
    let (tx, _rx) = mpsc::unbounded_channel();
    let e = tokio::time::timeout(Duration::from_secs(5), client::run(cfg, tx))
        .await
        .unwrap();
    assert_eq!(e.exit_code(), 2);
    assert!(e.to_string().contains("--low-port-offset: 64513"), "{e}");
}

// ---- chosen activity (D1R_ACTIVITY) ----

/// A static-set server offering `offered` (None: no activities file).
async fn activity_server(offered: Option<&str>) -> String {
    let keys = write_keys(&[(KEY, "alice")]);
    let mut state = ServerState::new(
        KeyStore::open(keys).unwrap(),
        Arc::new(Allowlist::standard()),
        Sets::Static {
            slot: 1,
            targets: Targets { lab: ip(TARGET_LAB), loopback: ip(TARGET_LOOP), port_offset: 0 },
        },
        ServerLimits::default(),
    );
    if let Some(text) = offered {
        state = state.with_activities(server::parse_activities(text).unwrap());
    }
    let state = Arc::new(state);
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(async move {
        let _ = server::serve(listener, state, std::future::pending::<()>()).await;
    });
    format!("ws://{addr}/relay/v1")
}

async fn hello_activity(url: &str, session: &str, activity: Option<u16>) -> serde_json::Value {
    let (mut sink, mut stream) = raw_connect(url).await;
    let mut hello = serde_json::json!({"session":session,"v":1,"tester_key":KEY,"install_id":"i","launcher_version":"0","release":"r"});
    if let Some(a) = activity {
        hello["activity"] = a.into();
    }
    sink.send(Message::Text(hello.to_string().into())).await.unwrap();
    match tokio::time::timeout(Duration::from_secs(10), stream.next()).await.unwrap().unwrap().unwrap() {
        Message::Text(t) => serde_json::from_str(t.as_str()).unwrap(),
        other => panic!("expected text ack, got {other:?}"),
    }
}

#[test]
fn activities_file_parses_index_comments_and_blank_lines() {
    let set = server::parse_activities("# header\n\n164 Mission 1  # first\n\t7\r\n65535\n").unwrap();
    let mut v: Vec<u16> = set.into_iter().collect();
    v.sort();
    assert_eq!(v, [7, 164, 65535]);
    assert!(server::parse_activities("").unwrap().is_empty());
    let bom: Vec<u16> = server::parse_activities("\u{feff}12\n").unwrap().into_iter().collect();
    assert_eq!(bom, [12], "a byte-order mark from Notepad is not part of the first line");
    for bad in ["12\nabc\n", "65536\n", "-1\n", "1x\n"] {
        let e = server::parse_activities(bad).unwrap_err();
        assert!(e.contains("line"), "{e}");
    }
    assert!(server::parse_activities("1\n2\nzzz\n").unwrap_err().contains("line 3"));
}

#[tokio::test(flavor = "multi_thread")]
async fn offered_activity_is_accepted_and_echoed_and_others_are_refused() {
    let url = activity_server(Some("164 mission one\n# x\n300\n")).await;
    let a = hello_activity(&url, "mission1", Some(300)).await;
    assert_eq!(a["ok"], true, "{a}");
    assert_eq!(a["activity"], 300);
    let a = hello_activity(&url, "mission1", Some(301)).await;
    assert_eq!((a["ok"].clone(), a["error"].clone()), (false.into(), "activity not offered".into()));
    let a = hello_activity(&url, "orbit", Some(300)).await;
    assert_eq!(a["error"], "activity needs the mission1 session");
    // an old client without the field is unchanged: no activity in the Ack
    let a = hello_activity(&url, "mission1", None).await;
    assert_eq!(a["ok"], true);
    assert!(a.get("activity").is_none(), "{a}");
}

#[tokio::test(flavor = "multi_thread")]
async fn no_activities_file_refuses_every_activity() {
    let url = activity_server(None).await;
    let a = hello_activity(&url, "mission1", Some(164)).await;
    assert_eq!(a["error"], "activity not offered");
    let a = hello_activity(&url, "mission1", None).await;
    assert_eq!(a["ok"], true);
}

#[tokio::test(flavor = "multi_thread")]
async fn client_sends_its_activity_in_the_hello() {
    let url = activity_server(Some("164\n")).await;
    let free = {
        let l = TcpListener::bind((ip(CLIENT_LAB), 0)).await.unwrap();
        l.local_addr().unwrap().port()
    };
    let free2 = {
        let l = TcpListener::bind((ip(CLIENT_LAB), 0)).await.unwrap();
        l.local_addr().unwrap().port()
    };
    let mut cfg = plain_client_cfg(&url, free);
    cfg.key = KEY.into();
    cfg.session_name = "mission1".into();
    cfg.activity = Some(164);
    let (h, _session, _slot) = start_client_with_config(cfg.clone()).await;
    h.abort();
    // an activity the server does not offer ends the client with a refusal
    cfg.activity = Some(5);
    cfg.ports = plain_client_cfg(&url, free2).ports;
    let (tx, _rx) = mpsc::unbounded_channel();
    let end = client::run(cfg, tx).await;
    assert_eq!(end.exit_code(), 3, "{end}");
    assert!(end.to_string().contains("activity not offered"), "{end}");
}

#[tokio::test(flavor = "multi_thread")]
async fn a_changed_activity_restarts_the_set_once_it_is_free() {
    let ready = Switch::new(true).await;
    let host = Switch::new(false).await;
    let log = std::env::temp_dir().join(format!("d1relay-act-{}.txt", std::process::id()));
    let _ = std::fs::remove_file(&log);
    let (launch, stop) = hook_cmds(&log);
    let mgr = Manager::new(SetConfig {
        max_sets: 2,
        launch_cmd: Some(launch),
        stop_cmd: Some(stop),
        store_root: std::env::temp_dir().join("d1relay-store-act"),
        log_root: std::env::temp_dir().join("d1relay-log-act"),
        ready_timeout: Duration::from_secs(30),
        idle_stop: Duration::from_secs(600),
        lab_template: TARGET_LAB.into(),
        loop_template: TARGET_LOOP.into(),
        ready_port: ready.port,
        target_port_offset: 0,
        busy_wait: Duration::from_millis(300),
        exposure: None,
        host_port: host.port,
        check_interval: Duration::from_secs(600),
        check_gap: Duration::from_millis(20),
        check_failures: 1,
        check_fail_delay: Duration::ZERO,
    })
    .unwrap();
    let l1 = mgr.acquire("alice", None, "s1", "mission1", Some(164)).await.unwrap();
    // the same activity while open reuses the set
    let l2 = mgr.acquire("alice", None, "s2", "mission1", Some(164)).await.unwrap();
    assert_eq!(wait_for_lines(&log, 1).await, ["start-mission1-1"]);
    // a different activity (or none) while sessions are open is busy, like a session switch
    assert_eq!(
        mgr.acquire("alice", None, "s3", "mission1", Some(300)).await.err().as_deref(),
        Some("session busy")
    );
    assert_eq!(
        mgr.acquire("alice", None, "s3", "mission1", None).await.err().as_deref(),
        Some("session busy")
    );
    drop((l1, l2));
    let l3 = mgr.acquire("alice", None, "s4", "mission1", Some(300)).await.unwrap();
    drop(l3);
    let l4 = mgr.acquire("alice", None, "s5", "mission1", None).await.unwrap();
    assert_eq!(
        wait_for_lines(&log, 5).await,
        ["start-mission1-1", "stop-mission1", "start-mission1-1", "stop-mission1", "start-mission1-1"]
    );
    drop(l4);
    let _ = std::fs::remove_file(&log);
}

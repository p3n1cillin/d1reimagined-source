// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//! Client mode: bind the game's local ports, then carry everything over one WebSocket.

use crate::mux::{out_queue, End, Mux, Side};
use crate::ports::Allowlist;
use crate::ws::{pump, Ack, BoxSink, BoxStream, Hello, WsIn, WsOut, MAX_MESSAGE, SUBPROTOCOL};
use futures_util::{SinkExt, StreamExt};
use std::fmt;
use std::net::{IpAddr, SocketAddr};
use std::sync::Arc;
use std::time::Duration;
use tokio::net::{TcpListener, UdpSocket};
use tokio::sync::{mpsc, watch};
use tokio::task::AbortHandle;
use tokio_tungstenite::tungstenite::client::IntoClientRequest;
use tokio_tungstenite::tungstenite::protocol::frame::coding::CloseCode;
use tokio_tungstenite::tungstenite::protocol::{CloseFrame, WebSocketConfig};
use tokio_tungstenite::tungstenite::Message;
use tokio_tungstenite::Connector;

const CONNECT_TIMEOUT: Duration = Duration::from_secs(15);
/// The server may start a whole server set before answering the handshake.
const HANDSHAKE_TIMEOUT: Duration = Duration::from_secs(200);

#[derive(Clone)]
pub struct ClientConfig {
    pub url: String,
    pub key: String,
    pub install_id: String,
    pub release: String,
    pub launcher_version: String,
    /// One of `ws::SESSIONS`.
    pub session_name: String,
    /// How long "session busy" is retried (as a transient condition) before the client gives up.
    pub busy_retry: Duration,
    pub lab_addr: IpAddr,
    pub loop_addr: IpAddr,
    pub ports: Arc<Allowlist>,
    /// Added to every local listen port (tests only; the wire carries the canonical port).
    pub port_offset: u16,
    /// Added to every role 0 port below 1024 (TCP and UDP) the client binds, so a program that may not use
    /// low ports (Linux under Wine/Proton) can run it. The stream is still tagged with the original port.
    pub low_port_offset: u16,
    /// None: every role 1 port is bound on `loop_addr` (TCP and UDP). Some: only these TCP ports, no UDP.
    pub loop_ports: Option<Vec<u16>>,
    /// An activity index to ask the server for (only with the `mission1` session).
    pub activity: Option<u16>,
}

/// First port the system may reserve for privileged programs.
const LOW_PORT_LIMIT: u16 = 1024;

/// The local port the client binds for the allowlisted `port`: low role 0 ports move by `low_port_offset`.
fn listen_port(cfg: &ClientConfig, role: u8, port: u16) -> u16 {
    let low = if role == 0 && port < LOW_PORT_LIMIT {
        cfg.low_port_offset
    } else {
        0
    };
    port.saturating_add(low).saturating_add(cfg.port_offset)
}

/// The offset must keep the highest low port (1023) a valid port.
fn check_low_port_offset(n: u16) -> Result<(), String> {
    if u32::from(LOW_PORT_LIMIT - 1) + u32::from(n) > u32::from(u16::MAX) {
        return Err(format!(
            "--low-port-offset: {n} is too large (1023 + {n} must be at most 65535)"
        ));
    }
    Ok(())
}

/// Every port of `--loop-ports` must be a role 1 TCP port of the allowlist.
fn check_loop_ports(ports: &[u16], allow: &Allowlist) -> Result<(), String> {
    for &p in ports {
        if !allow.tcp_allowed(1, p) {
            return Err(format!("--loop-ports: {p} is not a loopback TCP port the relay carries"));
        }
    }
    Ok(())
}

#[derive(Debug)]
pub enum ClientEvent {
    Ready { session: String, slot: u32 },
    Reconnecting,
}

#[derive(Debug)]
pub enum ClientError {
    Bind { addr: IpAddr, port: u16, err: std::io::Error },
    Refused(String),
    /// A bad option, found before anything was bound.
    Config(String),
    /// The server ended this session on purpose; the client does not reconnect.
    Ended(String),
}

impl fmt::Display for ClientError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            ClientError::Bind { addr, port, err } => {
                write!(f, "d1-relay: cannot bind {addr}:{port}: {err}")
            }
            ClientError::Refused(e) => write!(f, "d1-relay: refused: {e}"),
            ClientError::Ended(e) => write!(f, "d1-relay: ended: {e}"),
            ClientError::Config(e) => write!(f, "d1-relay: {e}"),
        }
    }
}

impl std::error::Error for ClientError {}

impl ClientError {
    pub fn exit_code(&self) -> i32 {
        match self {
            ClientError::Bind { .. } | ClientError::Config(_) => 2,
            ClientError::Refused(_) => 3,
            ClientError::Ended(_) => 4,
        }
    }
}

struct Guard(Vec<AbortHandle>);

impl Drop for Guard {
    fn drop(&mut self) {
        for h in &self.0 {
            h.abort();
        }
    }
}

type Current = watch::Receiver<Option<Arc<Mux>>>;

fn bind_all(cfg: &ClientConfig, cur: &Current) -> Result<Guard, ClientError> {
    let mut guard = Guard(Vec::new());
    check_low_port_offset(cfg.low_port_offset).map_err(ClientError::Config)?;
    if let Some(lp) = &cfg.loop_ports {
        check_loop_ports(lp, &cfg.ports).map_err(ClientError::Config)?;
    }
    for (role, addr, rp) in [
        (0u8, cfg.lab_addr, &cfg.ports.role0),
        (1u8, cfg.loop_addr, &cfg.ports.role1),
    ] {
        let only = if role == 1 { cfg.loop_ports.as_ref() } else { None };
        for &port in rp.tcp.iter().filter(|p| only.is_none_or(|o| o.contains(p))) {
            let lport = listen_port(cfg, role, port);
            let std_l = std::net::TcpListener::bind(SocketAddr::new(addr, lport))
                .and_then(|l| l.set_nonblocking(true).map(|_| l))
                .map_err(|err| ClientError::Bind { addr, port: lport, err })?;
            let l = TcpListener::from_std(std_l)
                .map_err(|err| ClientError::Bind { addr, port: lport, err })?;
            let cur = cur.clone();
            guard.0.push(
                tokio::spawn(async move {
                    loop {
                        match l.accept().await {
                            Ok((sock, _)) => {
                                let m = cur.borrow().clone();
                                if let Some(m) = m {
                                    m.client_open_tcp(role, port, sock);
                                } // not connected: drop the connection
                            }
                            Err(_) => tokio::time::sleep(Duration::from_millis(50)).await,
                        }
                    }
                })
                .abort_handle(),
            );
        }
        for &port in rp.udp.iter().filter(|_| only.is_none()) {
            let lport = listen_port(cfg, role, port);
            let std_s = std::net::UdpSocket::bind(SocketAddr::new(addr, lport))
                .and_then(|s| s.set_nonblocking(true).map(|_| s))
                .map_err(|err| ClientError::Bind { addr, port: lport, err })?;
            let sock = Arc::new(
                UdpSocket::from_std(std_s).map_err(|err| ClientError::Bind { addr, port: lport, err })?,
            );
            let cur = cur.clone();
            guard.0.push(
                tokio::spawn(async move {
                    let mut buf = vec![0u8; 65536];
                    loop {
                        match sock.recv_from(&mut buf).await {
                            Ok((n, src)) => {
                                let m = cur.borrow().clone();
                                if let Some(m) = m {
                                    m.client_udp(&sock, role, port, src, &buf[..n]);
                                }
                            }
                            // Windows reports ICMP port-unreachable as a recv error.
                            Err(_) => tokio::time::sleep(Duration::from_millis(20)).await,
                        }
                    }
                })
                .abort_handle(),
            );
        }
    }
    Ok(guard)
}

fn tls_config() -> Arc<rustls::ClientConfig> {
    let roots = rustls::RootCertStore { roots: webpki_roots::TLS_SERVER_ROOTS.to_vec() };
    let cfg = rustls::ClientConfig::builder_with_provider(Arc::new(rustls::crypto::ring::default_provider()))
        .with_safe_default_protocol_versions()
        .expect("rustls protocol versions")
        .with_root_certificates(roots)
        .with_no_client_auth();
    Arc::new(cfg)
}

async fn connect(url: &str) -> Result<(BoxSink, BoxStream), String> {
    let mut req = url.into_client_request().map_err(|_| "bad url".to_string())?;
    req.headers_mut().insert(
        "Sec-WebSocket-Protocol",
        SUBPROTOCOL.parse().map_err(|_| "bad subprotocol".to_string())?,
    );
    let connector = url.starts_with("wss://").then(|| Connector::Rustls(tls_config()));
    let wsc = WebSocketConfig::default().max_message_size(Some(MAX_MESSAGE)).max_frame_size(Some(MAX_MESSAGE));
    let (ws, resp) = tokio::time::timeout(
        CONNECT_TIMEOUT,
        tokio_tungstenite::connect_async_tls_with_config(req, Some(wsc), true, connector),
    )
    .await
    .map_err(|_| "connect timeout".to_string())?
    .map_err(|e| match e {
        tokio_tungstenite::tungstenite::Error::Http(r) => format!("http status {}", r.status()),
        tokio_tungstenite::tungstenite::Error::Tls(_) => "tls error".to_string(),
        _ => "connection failed".to_string(), // never echo addresses
    })?;
    let proto = resp.headers().get("Sec-WebSocket-Protocol").and_then(|v| v.to_str().ok());
    if proto != Some(SUBPROTOCOL) {
        return Err("server did not select subprotocol d1-relay.v1".into());
    }
    let (sink, stream) = ws.split();
    let stream: BoxStream = Box::pin(stream.map(|r| {
        r.map_err(|e| e.to_string()).map(|m| match m {
            Message::Text(t) => WsIn::Text(t.to_string()),
            Message::Binary(b) => WsIn::Binary(b.to_vec()),
            Message::Close(cf) => WsIn::Close(cf.map(|c| u16::from(c.code))),
            _ => WsIn::Other,
        })
    }));
    let sink: BoxSink = Box::pin(sink.sink_map_err(|e| e.to_string()).with(|o: WsOut| async move {
        Ok::<Message, String>(match o {
            WsOut::Text(t) => Message::Text(t.into()),
            WsOut::Binary(b) => Message::Binary(b.into()),
            WsOut::Close(code) => Message::Close(Some(CloseFrame {
                code: CloseCode::from(code),
                reason: "".into(),
            })),
        })
    }));
    Ok((sink, stream))
}

enum Attempt {
    Up(BoxSink, BoxStream, String, u32),
    Refused(String),
    Failed(String),
}

enum Handshake {
    Ok { session: String, slot: u32 },
    Refused(String),
    Failed(String),
}

async fn handshake(cfg: &ClientConfig, sink: &mut BoxSink, stream: &mut BoxStream) -> Handshake {
    let hello = Hello {
        v: 1,
        session: cfg.session_name.clone(),
        tester_key: cfg.key.clone(),
        install_id: cfg.install_id.clone(),
        launcher_version: cfg.launcher_version.clone(),
        release: cfg.release.clone(),
        activity: cfg.activity,
    };
    if sink.send(WsOut::Text(serde_json::to_string(&hello).unwrap())).await.is_err() {
        return Handshake::Failed("send failed".into());
    }
    match tokio::time::timeout(HANDSHAKE_TIMEOUT, stream.next()).await {
        Ok(Some(Ok(WsIn::Text(t)))) => match serde_json::from_str::<Ack>(&t) {
            // An older server ignores the activity and serves its default: refuse rather than
            // play something the tester did not pick.
            Ok(Ack { ok: true, activity, .. }) if activity != cfg.activity => {
                Handshake::Refused("the server did not take the chosen activity (it may be older)".into())
            }
            Ok(Ack { ok: true, session: Some(session), slot: Some(slot), .. }) => {
                Handshake::Ok { session, slot }
            }
            Ok(Ack { ok: false, error, .. }) => Handshake::Refused(error.unwrap_or_else(|| "refused".into())),
            _ => Handshake::Failed("malformed handshake reply".into()),
        },
        Ok(_) => Handshake::Failed("connection closed during handshake".into()),
        Err(_) => Handshake::Failed("handshake timeout".into()),
    }
}

/// Close codes after which reconnecting would be wrong: 4001 (a newer session from this PC took
/// over, so reconnecting would fight it) and 4003 (staff ended it). Everything else reconnects: 4002
/// (the set stopped), 4004 (overload), any other code and a dropped connection. A revoked key (1008)
/// reconnects too and is then refused in the handshake, which ends the client with exit 3.
fn terminal(end: &End) -> Option<&'static str> {
    match end {
        End::PeerClose(4001) => Some("a newer session from this PC replaced this one"),
        End::PeerClose(4003) => Some("staff ended this session"),
        _ => None,
    }
}

/// Bind every listener, then keep a session up. Returns only on a bind failure (exit 2) or a
/// refused handshake (exit 3), or a close that must not be retried (exit 4); a dropped connection is retried with backoff 1, 2, 4 ... 30 s.
/// Dropping the future releases the listeners.
pub async fn run(cfg: ClientConfig, events: mpsc::UnboundedSender<ClientEvent>) -> ClientError {
    let (cur_tx, cur_rx) = watch::channel::<Option<Arc<Mux>>>(None);
    let _guard = match bind_all(&cfg, &cur_rx) {
        Ok(g) => g,
        Err(e) => return e,
    };
    let mut backoff = 1u64;
    let mut announced = false;
    let mut busy_since: Option<tokio::time::Instant> = None;
    loop {
        let attempt = async {
            let (mut sink, mut stream) = match connect(&cfg.url).await {
                Ok(x) => x,
                Err(e) => return Attempt::Failed(e),
            };
            match handshake(&cfg, &mut sink, &mut stream).await {
                Handshake::Ok { session, slot } => Attempt::Up(sink, stream, session, slot),
                Handshake::Refused(e) => Attempt::Refused(e),
                Handshake::Failed(e) => Attempt::Failed(e),
            }
        }
        .await;
        match attempt {
            Attempt::Up(sink, stream, session, slot) => {
                backoff = 1;
                busy_since = None;
                tracing::info!(%session, slot, "relay session up");
                let (out, out_rx) = out_queue();
                let mux = Mux::new(Side::Client, out, cfg.ports.clone(), session.clone());
                // install the session before announcing it: a connection accepted after Ready must find it
                let _ = cur_tx.send(Some(mux.clone()));
                if !announced {
                    announced = true;
                    let _ = events.send(ClientEvent::Ready { session: session.clone(), slot });
                }
                let end = pump(mux, stream, sink, out_rx, None).await;
                let _ = cur_tx.send(None);
                tracing::warn!(%session, ?end, "relay session ended");
                if let Some(why) = terminal(&end) {
                    return ClientError::Ended(why.into());
                }
            }
            Attempt::Refused(r) if r == "session busy" => {
                // the server is still tearing down this tester's previous session: wait it out
                let since = *busy_since.get_or_insert_with(tokio::time::Instant::now);
                if since.elapsed() >= cfg.busy_retry {
                    return ClientError::Refused(r);
                }
            }
            Attempt::Refused(r) => return ClientError::Refused(r),
            Attempt::Failed(e) => tracing::warn!("relay connect failed: {e}"),
        }
        let _ = events.send(ClientEvent::Reconnecting);
        tokio::time::sleep(Duration::from_secs(backoff)).await;
        backoff = (backoff * 2).min(30);
    }
}

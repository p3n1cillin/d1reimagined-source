// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//! Server mode: plain HTTP with a WebSocket at `/relay/v1`. Run it behind a TLS-terminating
//! reverse proxy; it never sees or logs a peer address.

use crate::keys::KeyStore;
use crate::mux::{out_queue, Mux, Side};
use crate::ports::Allowlist;
use crate::sets::Sets;
use crate::ws::{
    pump, Ack, BoxSink, BoxStream, Hello, WsIn, WsOut, MAX_HANDSHAKE, MAX_MESSAGE, PATH, SESSIONS, SUBPROTOCOL,
};
use axum::extract::ws::{CloseFrame, Message, WebSocket, WebSocketUpgrade};
use axum::extract::State;
use axum::Extension;
use axum::http::{header, HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::Router;
use futures_util::{SinkExt, StreamExt};
use hyper::server::conn::http1;
use hyper_util::rt::{TokioIo, TokioTimer};
use std::collections::{HashMap, HashSet};
use std::future::Future;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tokio::sync::{oneshot, Semaphore};
use tower_service::Service;

const HANDSHAKE_TIMEOUT: Duration = Duration::from_secs(10);
const HEADER_READ_TIMEOUT: Duration = Duration::from_secs(10);

#[derive(Clone, Debug)]
pub struct ServerLimits {
    /// Concurrent connections (each WebSocket holds one).
    pub max_conns: usize,
    pub max_sessions_per_tester: usize,
    /// How often the keys file is re-checked so revoked testers are cut off.
    pub keys_poll: Duration,
}

impl Default for ServerLimits {
    fn default() -> Self {
        ServerLimits { max_conns: 64, max_sessions_per_tester: 2, keys_poll: Duration::from_secs(10) }
    }
}

pub struct ServerState {
    pub keys: KeyStore,
    pub ports: Arc<Allowlist>,
    pub sets: Sets,
    pub limits: ServerLimits,
    sessions: Arc<Registry>,
}

impl ServerState {
    pub fn new(keys: KeyStore, ports: Arc<Allowlist>, sets: Sets, limits: ServerLimits) -> Self {
        let sessions = Arc::new(Registry::new(limits.max_sessions_per_tester));
        ServerState { keys, ports, sets, limits, sessions }
    }
}

/// Live sessions per tester: caps them and lets a revoked key end them.
struct Registry {
    max_per_tester: usize,
    next: AtomicU64,
    live: Mutex<HashMap<String, Vec<(u64, oneshot::Sender<()>)>>>,
}

struct SessionToken {
    reg: Arc<Registry>,
    tester: String,
    id: u64,
}

impl Drop for SessionToken {
    fn drop(&mut self) {
        let mut g = self.reg.live.lock().unwrap();
        if let Some(v) = g.get_mut(&self.tester) {
            v.retain(|(i, _)| *i != self.id);
            if v.is_empty() {
                g.remove(&self.tester);
            }
        }
    }
}

impl Registry {
    fn new(max_per_tester: usize) -> Self {
        Registry { max_per_tester, next: AtomicU64::new(1), live: Mutex::new(HashMap::new()) }
    }

    fn register(self: &Arc<Self>, tester: &str) -> Option<(SessionToken, oneshot::Receiver<()>)> {
        let mut g = self.live.lock().unwrap();
        let v = g.entry(tester.to_string()).or_default();
        if v.len() >= self.max_per_tester {
            return None;
        }
        let id = self.next.fetch_add(1, Ordering::Relaxed);
        let (tx, rx) = oneshot::channel();
        v.push((id, tx));
        Some((SessionToken { reg: self.clone(), tester: tester.to_string(), id }, rx))
    }

    /// End every session whose tester no longer has a key.
    fn revoke_except(&self, valid: &HashSet<String>) {
        let mut g = self.live.lock().unwrap();
        let gone: Vec<String> = g.keys().filter(|t| !valid.contains(*t)).cloned().collect();
        for t in gone {
            if let Some(v) = g.get_mut(&t) {
                for (_, tx) in v.drain(..) {
                    let _ = tx.send(());
                }
            }
        }
    }
}

static SESSION_SEQ: AtomicU64 = AtomicU64::new(1);

fn new_session_id() -> String {
    let ms = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    format!("{ms:x}-{:04x}", SESSION_SEQ.fetch_add(1, Ordering::Relaxed))
}

/// Printable ASCII only, at most 64 characters: client-supplied text is untrusted in logs.
pub fn clean(s: &str) -> String {
    s.chars()
        .take(64)
        .map(|c| if c.is_ascii_graphic() || c == ' ' { c } else { '?' })
        .collect()
}

pub fn router(state: Arc<ServerState>) -> Router {
    Router::new()
        .route("/healthz", get(|| async { "ok" }))
        .route(PATH, get(relay))
        .with_state(state)
}

/// Serve until `shutdown` completes, then stop every running server set.
pub async fn serve(
    listener: tokio::net::TcpListener,
    state: Arc<ServerState>,
    shutdown: impl Future<Output = ()>,
) -> std::io::Result<()> {
    let app = router(state.clone());
    let sem = Arc::new(Semaphore::new(state.limits.max_conns));
    let poller = {
        let st = state.clone();
        tokio::spawn(async move {
            loop {
                tokio::time::sleep(st.limits.keys_poll).await;
                let valid = st.keys.poll();
                st.sessions.revoke_except(&valid);
            }
        })
    };
    let mut conns = tokio::task::JoinSet::new();
    tokio::pin!(shutdown);
    loop {
        tokio::select! {
            _ = &mut shutdown => break,
            r = listener.accept() => {
                let Ok((sock, _peer)) = r else {
                    tokio::time::sleep(Duration::from_millis(50)).await;
                    continue;
                };
                while conns.try_join_next().is_some() {}
                // Over the connection limit: drop it unanswered.
                let Ok(permit) = sem.clone().try_acquire_owned() else { continue };
                let app = app.clone();
                conns.spawn(async move {
                    // An upgraded connection outlives this future, so the permit also travels with the
                    // request into the WebSocket session.
                    let permit = Arc::new(permit);
                    let svc = hyper::service::service_fn(move |mut req: hyper::Request<hyper::body::Incoming>| {
                        req.extensions_mut().insert(ConnPermit(permit.clone()));
                        app.clone().call(req)
                    });
                    let _ = http1::Builder::new()
                        .timer(TokioTimer::new())
                        .header_read_timeout(HEADER_READ_TIMEOUT)
                        .serve_connection(TokioIo::new(sock), svc)
                        .with_upgrades()
                        .await;
                });
            }
        }
    }
    poller.abort();
    drop(conns); // aborts every live connection
    state.sets.shutdown().await;
    Ok(())
}

#[derive(Clone)]
struct ConnPermit(#[allow(dead_code)] Arc<tokio::sync::OwnedSemaphorePermit>);

async fn relay(
    State(s): State<Arc<ServerState>>,
    Extension(permit): Extension<ConnPermit>,
    headers: HeaderMap,
    ws: WebSocketUpgrade,
) -> Response {
    let offered = headers
        .get_all(header::SEC_WEBSOCKET_PROTOCOL)
        .iter()
        .filter_map(|v| v.to_str().ok())
        .flat_map(|v| v.split(','))
        .any(|p| p.trim() == SUBPROTOCOL);
    if !offered {
        return (StatusCode::BAD_REQUEST, "subprotocol d1-relay.v1 required").into_response();
    }
    ws.protocols([SUBPROTOCOL])
        .max_message_size(MAX_MESSAGE)
        .max_frame_size(MAX_MESSAGE)
        .on_upgrade(move |sock| async move {
            let _permit = permit;
            session(s, sock).await
        })
}

fn adapt(sock: WebSocket) -> (BoxSink, BoxStream) {
    let (sink, stream) = sock.split();
    let stream: BoxStream = Box::pin(stream.map(|r| {
        r.map_err(|e| e.to_string()).map(|m| match m {
            Message::Text(t) => WsIn::Text(t.to_string()),
            Message::Binary(b) => WsIn::Binary(b.to_vec()),
            Message::Close(_) => WsIn::Close,
            _ => WsIn::Other,
        })
    }));
    let sink: BoxSink = Box::pin(sink.sink_map_err(|e| e.to_string()).with(|o: WsOut| async move {
        Ok::<Message, String>(match o {
            WsOut::Text(t) => Message::Text(t.into()),
            WsOut::Binary(b) => Message::Binary(b.into()),
            WsOut::Close(code) => Message::Close(Some(CloseFrame { code, reason: "".into() })),
        })
    }));
    (sink, stream)
}

async fn reply(sink: &mut BoxSink, ack: &Ack) {
    let _ = sink.send(WsOut::Text(serde_json::to_string(ack).unwrap())).await;
}

async fn refuse(sink: &mut BoxSink, error: &str) {
    reply(sink, &Ack { ok: false, session: None, slot: None, error: Some(error.into()) }).await;
    let _ = sink.send(WsOut::Close(1000)).await;
}

async fn session(s: Arc<ServerState>, sock: WebSocket) {
    let (mut sink, mut stream) = adapt(sock);
    let first = tokio::time::timeout(HANDSHAKE_TIMEOUT, stream.next()).await;
    let hello: Hello = match first {
        Ok(Some(Ok(WsIn::Text(t)))) => {
            if t.len() > MAX_HANDSHAKE {
                return refuse(&mut sink, "handshake too large").await;
            }
            match serde_json::from_str(&t) {
                Ok(h) => h,
                Err(_) => return refuse(&mut sink, "bad handshake").await,
            }
        }
        _ => {
            let _ = sink.send(WsOut::Close(1002)).await;
            return;
        }
    };
    let install = clean(&hello.install_id);
    if hello.v != 1 {
        return refuse(&mut sink, "unsupported protocol version").await;
    }
    let Some(tester) = s.keys.lookup(&hello.tester_key) else {
        tracing::info!(%install, "handshake refused: unknown key");
        return refuse(&mut sink, "unknown key").await;
    };
    if !SESSIONS.contains(&hello.session.as_str()) {
        return refuse(&mut sink, "unknown session").await;
    }
    let Some((token, kill_rx)) = s.sessions.register(&tester) else {
        tracing::info!(%tester, %install, "handshake refused: too many sessions");
        return refuse(&mut sink, "too many sessions").await;
    };
    let session_id = new_session_id();
    let lease = match s.sets.acquire(&tester, &session_id, &hello.session).await {
        Ok(l) => l,
        Err(e) => {
            tracing::warn!(%tester, session = %session_id, "no server set: {e}");
            return refuse(&mut sink, &e).await;
        }
    };
    tracing::info!(
        %tester, session = %session_id, name = %hello.session, slot = lease.slot, %install,
        release = %clean(&hello.release), launcher = %clean(&hello.launcher_version),
        "session start"
    );
    reply(
        &mut sink,
        &Ack { ok: true, session: Some(session_id.clone()), slot: Some(lease.slot), error: None },
    )
    .await;
    let (out, out_rx) = out_queue();
    let mux = Mux::new(
        Side::Server(lease.targets.clone()),
        out,
        s.ports.clone(),
        format!("{tester}/{session_id}"),
    );
    let end = pump(mux, stream, sink, out_rx, Some(kill_rx)).await;
    tracing::info!(%tester, session = %session_id, ?end, "session end");
    drop(lease);
    drop(token);
}

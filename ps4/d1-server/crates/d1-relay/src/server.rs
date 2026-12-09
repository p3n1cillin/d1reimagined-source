// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//! Server mode: plain HTTP with a WebSocket at `/relay/v1`. Run it behind a TLS-terminating
//! reverse proxy; it never sees or logs a peer address.

use crate::keys::KeyStore;
use crate::mux::{out_queue, End, Mux, Side};
use crate::ports::Allowlist;
use crate::sets::{SessionEnder, Sets};
use crate::ws::{
    pump, Ack, BoxSink, BoxStream, Hello, WsIn, WsOut, MAX_HANDSHAKE, MAX_MESSAGE, PATH, SESSIONS, SUBPROTOCOL,
};
use axum::extract::ws::{CloseFrame, Message, WebSocket, WebSocketUpgrade};
use axum::extract::{DefaultBodyLimit, State};
use axum::{Extension, Json};
use axum::http::{header, HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::Router;
use futures_util::{SinkExt, StreamExt};
use hyper::server::conn::http1;
use hyper_util::rt::{TokioIo, TokioTimer};
use std::collections::{HashMap, HashSet};
use std::future::Future;
use std::sync::atomic::{AtomicU64, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tokio::sync::{oneshot, watch, Semaphore};
use tower_service::Service;

/// Short on purpose: pre-auth connection limits are otherwise the reverse proxy's job.
const HANDSHAKE_TIMEOUT: Duration = Duration::from_secs(5);
/// How long a new session waits for its install's older sessions to finish ending.
const SUPERSEDE_WAIT: Duration = Duration::from_secs(10);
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
    shutdown: watch::Sender<bool>,
    active: AtomicUsize,
    /// Folder for the session map files (`--session-map`); nothing is written when unset.
    session_map: Option<std::path::PathBuf>,
    /// The activity indexes a tester may ask for (`D1R_ACTIVITIES`); None offers none.
    activities: Option<HashSet<u16>>,
}

/// Parse an activities file: one activity per line, the first whitespace-separated field the decimal
/// index; `#` starts a comment; blank lines are ignored. A bad line is an error naming it.
pub fn parse_activities(text: &str) -> Result<HashSet<u16>, String> {
    let mut out = HashSet::new();
    // A file saved from Notepad may start with a byte-order mark.
    let text = text.strip_prefix('\u{feff}').unwrap_or(text);
    for (i, line) in text.lines().enumerate() {
        let line = line.split('#').next().unwrap_or("");
        let Some(field) = line.split_whitespace().next() else { continue };
        let ok = field.bytes().all(|b| b.is_ascii_digit());
        match field.parse::<u16>() {
            Ok(n) if ok => {
                out.insert(n);
            }
            _ => return Err(format!("activities file line {}: {field:?} is not an activity index (0-65535)", i + 1)),
        }
    }
    Ok(out)
}

/// One session map file: which log session's folder a session's set writes to.
#[derive(serde::Serialize)]
struct SessionMapEntry<'a> {
    tester: &'a str,
    log_session: &'a str,
    slot: u32,
}

/// How long a session map write may hold up the Ack.
const SESSION_MAP_TIMEOUT: Duration = Duration::from_secs(2);

/// Session ids are `[0-9a-f-]+`; nothing else becomes a file name.
fn safe_session_name(s: &str) -> bool {
    !s.is_empty() && s.bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b) || b == b'-')
}

impl ServerState {
    /// Record, for every session start, which log session's folder it belongs to, as one file per
    /// session in `dir`. The folder is not created here (a missing one only costs a warning).
    pub fn with_session_map(mut self, dir: std::path::PathBuf) -> Self {
        self.session_map = Some(dir);
        self
    }

    /// Offer these activity indexes to testers on the `mission1` session.
    pub fn with_activities(mut self, set: HashSet<u16>) -> Self {
        self.activities = Some(set);
        self
    }

    /// Write `<dir>/<session>`; a failure is logged and never fails the session.
    async fn write_session_map(&self, tester: &str, session: &str, log_session: &str, slot: u32) {
        let Some(dir) = &self.session_map else { return };
        if !safe_session_name(session) || !safe_session_name(log_session) {
            tracing::warn!(%tester, "session map not written: unsafe session id");
            return;
        }
        let mut line = serde_json::to_string(&SessionMapEntry { tester, log_session, slot }).unwrap_or_default();
        line.push('\n');
        let tmp = dir.join(format!(".{session}.tmp"));
        let dest = dir.join(session);
        let write = async {
            tokio::fs::write(&tmp, line.as_bytes()).await?;
            tokio::fs::rename(&tmp, &dest).await
        };
        let r = match tokio::time::timeout(SESSION_MAP_TIMEOUT, write).await {
            Ok(r) => r,
            Err(_) => Err(std::io::Error::new(std::io::ErrorKind::TimedOut, "timed out")),
        };
        if let Err(e) = r {
            let _ = tokio::fs::remove_file(&tmp).await;
            tracing::warn!(%tester, session, "session map not written: {}", e.kind());
        }
    }

    pub fn new(keys: KeyStore, ports: Arc<Allowlist>, sets: Sets, limits: ServerLimits) -> Self {
        let sessions = Arc::new(Registry::new(limits.max_sessions_per_tester));
        if let Sets::Managed(m) = &sets {
            m.set_ender(sessions.clone());
        }
        ServerState {
            keys,
            ports,
            sets,
            limits,
            sessions,
            shutdown: watch::channel(false).0,
            active: AtomicUsize::new(0),
            session_map: None,
            activities: None,
        }
    }
}

/// Counts a live WebSocket session task for the shutdown wait.
struct ActiveGuard(Arc<ServerState>);

impl ActiveGuard {
    fn new(s: &Arc<ServerState>) -> Self {
        s.active.fetch_add(1, Ordering::SeqCst);
        ActiveGuard(s.clone())
    }
}

impl Drop for ActiveGuard {
    fn drop(&mut self) {
        self.0.active.fetch_sub(1, Ordering::SeqCst);
    }
}

struct Entry {
    id: u64,
    install: String,
    kill: Option<oneshot::Sender<End>>,
    /// Resolves once the session is fully gone (set released, entry removed).
    done: Option<oneshot::Receiver<()>>,
}

/// Live sessions per tester: caps them, lets a revoked key end them, and lets a newer session
/// from the same install replace an older one.
struct Registry {
    max_per_tester: usize,
    next: AtomicU64,
    live: Mutex<HashMap<String, Vec<Entry>>>,
}

struct SessionToken {
    reg: Arc<Registry>,
    tester: String,
    id: u64,
    /// Dropped after the entry is removed, which wakes anyone waiting for this session to end.
    _done: oneshot::Sender<()>,
}

impl Drop for SessionToken {
    fn drop(&mut self) {
        let mut g = self.reg.live.lock().unwrap();
        if let Some(v) = g.get_mut(&self.tester) {
            v.retain(|e| e.id != self.id);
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

    fn register(
        self: &Arc<Self>,
        tester: &str,
        install: &str,
    ) -> Option<(SessionToken, oneshot::Receiver<End>)> {
        let mut g = self.live.lock().unwrap();
        let v = g.entry(tester.to_string()).or_default();
        if v.len() >= self.max_per_tester {
            return None;
        }
        let id = self.next.fetch_add(1, Ordering::Relaxed);
        let (ktx, krx) = oneshot::channel();
        let (dtx, drx) = oneshot::channel();
        v.push(Entry { id, install: install.to_string(), kill: Some(ktx), done: Some(drx) });
        Some((SessionToken { reg: self.clone(), tester: tester.to_string(), id, _done: dtx }, krx))
    }

    /// End this tester's older sessions from the same install; the receivers resolve when each
    /// is fully gone.
    fn supersede(&self, tester: &str, install: &str) -> Vec<oneshot::Receiver<()>> {
        let mut g = self.live.lock().unwrap();
        let mut waits = Vec::new();
        if let Some(v) = g.get_mut(tester) {
            for e in v.iter_mut().filter(|e| e.install == install) {
                if let Some(k) = e.kill.take() {
                    let _ = k.send(End::Superseded);
                }
                if let Some(d) = e.done.take() {
                    waits.push(d);
                }
            }
        }
        waits
    }

    /// End every session whose tester no longer has a key.
    fn revoke_except(&self, valid: &HashSet<String>) {
        let mut g = self.live.lock().unwrap();
        let gone: Vec<String> = g.keys().filter(|t| !valid.contains(*t)).cloned().collect();
        for t in gone {
            if let Some(v) = g.get_mut(&t) {
                for e in v.iter_mut() {
                    if let Some(k) = e.kill.take() {
                        let _ = k.send(End::Revoked);
                    }
                }
            }
        }
    }
}

impl SessionEnder for Registry {
    fn end(&self, tester: &str, why: End) -> Vec<u64> {
        let mut g = self.live.lock().unwrap();
        let mut ids = Vec::new();
        if let Some(v) = g.get_mut(tester) {
            for e in v.iter_mut() {
                ids.push(e.id);
                if let Some(k) = e.kill.take() {
                    let _ = k.send(why.clone());
                }
            }
        }
        ids
    }

    fn live(&self, tester: &str, ids: &[u64]) -> usize {
        let g = self.live.lock().unwrap();
        g.get(tester).map_or(0, |v| v.iter().filter(|e| ids.contains(&e.id)).count())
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

/// Largest accepted admin request body.
const ADMIN_BODY_LIMIT: usize = 4096;
const ADMIN_REASON_MAX: usize = 200;
const ADMIN_TESTER_MAX: usize = 64;
/// Shortest accepted admin token.
pub const ADMIN_TOKEN_MIN: usize = 32;

/// The admin listener must be loopback, and it is also protected by a bearer token.
pub fn check_admin_addr(addr: std::net::SocketAddr) -> Result<(), String> {
    if addr.ip().is_loopback() {
        Ok(())
    } else {
        Err(format!("--admin-listen must be a loopback address (127.0.0.1 or ::1), not {}", addr.ip()))
    }
}

/// Read the admin token (one line, trimmed, at least `ADMIN_TOKEN_MIN` characters). The errors never
/// contain the token.
pub fn read_admin_token(path: &std::path::Path) -> Result<String, String> {
    let text = std::fs::read_to_string(path).map_err(|e| format!("cannot read the admin token file: {}", e.kind()))?;
    let t = text.trim().to_string();
    if t.chars().count() < ADMIN_TOKEN_MIN {
        return Err(format!("the admin token must be at least {ADMIN_TOKEN_MIN} characters"));
    }
    if t.contains(['\r', '\n']) {
        return Err("the admin token file must hold one line".into());
    }
    Ok(t)
}

#[derive(serde::Deserialize)]
struct EndRequest {
    tester: String,
    #[serde(default)]
    reason: Option<String>,
}

#[derive(Clone)]
struct AdminState {
    s: Arc<ServerState>,
    /// sha256 of the token: both sides are hashed so the comparison below has a fixed length.
    token_hash: [u8; 32],
}

fn sha256(b: &[u8]) -> [u8; 32] {
    use sha2::{Digest, Sha256};
    Sha256::digest(b).into()
}

/// Compares without an early exit.
fn ct_eq(a: &[u8; 32], b: &[u8; 32]) -> bool {
    a.iter().zip(b).fold(0u8, |acc, (x, y)| acc | (x ^ y)) == 0
}

async fn admin_auth(
    State(a): State<AdminState>,
    req: axum::extract::Request,
    next: axum::middleware::Next,
) -> Response {
    let given = req
        .headers()
        .get(header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.strip_prefix("Bearer "))
        .unwrap_or("");
    // an empty or missing token never matches, whatever the configured one is
    if given.is_empty() || !ct_eq(&sha256(given.as_bytes()), &a.token_hash) {
        return (StatusCode::UNAUTHORIZED, Json(serde_json::json!({"error": "unauthorized"}))).into_response();
    }
    next.run(req).await
}

/// Routes for the separate admin listener (never merged into `router`). Every request needs
/// `Authorization: Bearer <token>`; that is checked before the body is read.
pub fn admin_router(state: Arc<ServerState>, token: &str) -> Router {
    let a = AdminState { s: state, token_hash: sha256(token.as_bytes()) };
    Router::new()
        .route("/admin/end", post(admin_end))
        .layer(DefaultBodyLimit::max(ADMIN_BODY_LIMIT))
        .layer(axum::middleware::from_fn_with_state(a.clone(), admin_auth))
        .with_state(a)
}

/// Serve the admin routes on `listener` (loopback only) until `shutdown` completes.
pub async fn serve_admin(
    listener: tokio::net::TcpListener,
    state: Arc<ServerState>,
    token: String,
    shutdown: impl Future<Output = ()> + Send + 'static,
) -> std::io::Result<()> {
    check_admin_addr(listener.local_addr()?).map_err(std::io::Error::other)?;
    axum::serve(listener, admin_router(state, &token)).with_graceful_shutdown(shutdown).await
}

fn bad(msg: &str) -> Response {
    (StatusCode::BAD_REQUEST, Json(serde_json::json!({"error": msg}))).into_response()
}

async fn admin_end(
    State(a): State<AdminState>,
    body: Result<Json<EndRequest>, axum::extract::rejection::JsonRejection>,
) -> Response {
    let req = match body {
        Ok(Json(r)) => r,
        Err(rej) => {
            // a missing field is the client's bad request, not "unprocessable"
            let st = if rej.status() == StatusCode::UNPROCESSABLE_ENTITY { StatusCode::BAD_REQUEST } else { rej.status() };
            return (st, Json(serde_json::json!({"error": "bad request body"}))).into_response();
        }
    };
    let s = a.s;
    if req.tester.is_empty() || req.tester.chars().count() > ADMIN_TESTER_MAX {
        return bad("bad tester");
    }
    let reason = req.reason.unwrap_or_default();
    if reason.chars().count() > ADMIN_REASON_MAX {
        return bad("reason too long");
    }
    // In its own task: a request that is dropped halfway (the caller gave up) must not leave the set
    // marked dying with nobody to stop it.
    let (st, tester) = (s.clone(), req.tester.clone());
    let end = tokio::spawn(async move { st.sets.end_tester(&tester, st.sessions.as_ref(), End::Staff).await });
    let Ok((sessions, set_stopped)) = end.await else {
        return (StatusCode::INTERNAL_SERVER_ERROR, Json(serde_json::json!({"error": "end failed"}))).into_response();
    };
    if sessions == 0 && !set_stopped {
        return (StatusCode::NOT_FOUND, Json(serde_json::json!({"error": "no session or set"}))).into_response();
    }
    tracing::info!(tester = %clean(&req.tester), sessions, set_stopped, reason = %clean(&reason), "staff ended tester");
    Json(serde_json::json!({"sessions": sessions, "set_stopped": set_stopped})).into_response()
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
    // Order matters: refuse new sets, end the live sessions, then stop the sets (which waits for
    // any set that is still starting).
    state.sets.begin_shutdown();
    let _ = state.shutdown.send(true);
    for _ in 0..250 {
        if state.active.load(Ordering::SeqCst) == 0 {
            break;
        }
        tokio::time::sleep(Duration::from_millis(20)).await;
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
            let _active = ActiveGuard::new(&s);
            let mut stop = s.shutdown.subscribe();
            tokio::select! {
                _ = session(s.clone(), sock) => {}
                _ = async { while !*stop.borrow() { if stop.changed().await.is_err() { break } } } => {}
            }
        })
}

fn adapt(sock: WebSocket) -> (BoxSink, BoxStream) {
    let (sink, stream) = sock.split();
    let stream: BoxStream = Box::pin(stream.map(|r| {
        r.map_err(|e| e.to_string()).map(|m| match m {
            Message::Text(t) => WsIn::Text(t.to_string()),
            Message::Binary(b) => WsIn::Binary(b.to_vec()),
            Message::Close(cf) => WsIn::Close(cf.map(|c| c.code)),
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
    reply(sink, &Ack { ok: false, session: None, slot: None, activity: None, error: Some(error.into()) }).await;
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
    let Some(hit) = s.keys.lookup_hit(&hello.tester_key) else {
        tracing::info!(%install, "handshake refused: unknown key");
        return refuse(&mut sink, "unknown key").await;
    };
    let (tester, account) = (hit.tester, hit.account);
    if !SESSIONS.contains(&hello.session.as_str()) {
        return refuse(&mut sink, "unknown session").await;
    }
    if let Some(a) = hello.activity {
        if hello.session != "mission1" {
            return refuse(&mut sink, "activity needs the mission1 session").await;
        }
        if !s.activities.as_ref().is_some_and(|set| set.contains(&a)) {
            return refuse(&mut sink, "activity not offered").await;
        }
    }
    // A newer session from the same install replaces its older ones, and waits for them to go.
    for w in s.sessions.supersede(&tester, &hello.install_id) {
        let _ = tokio::time::timeout(SUPERSEDE_WAIT, w).await;
    }
    let Some((token, kill_rx)) = s.sessions.register(&tester, &hello.install_id) else {
        tracing::info!(%tester, %install, "handshake refused: too many sessions");
        return refuse(&mut sink, "too many sessions").await;
    };
    let session_id = new_session_id();
    // Detached, so a shutdown cannot abandon a half-started set.
    let lease = match s
        .sets
        .acquire_detached(&tester, account.as_ref(), &session_id, &hello.session, hello.activity)
        .await
    {
        Ok(Ok(l)) => l,
        Err(_) => return,
        Ok(Err(e)) => {
            tracing::warn!(%tester, session = %session_id, "no server set: {e}");
            return refuse(&mut sink, &e).await;
        }
    };
    tracing::info!(
        %tester, session = %session_id, log_session = %lease.log_session, name = %hello.session,
        slot = lease.slot, %install,
        release = %clean(&hello.release), launcher = %clean(&hello.launcher_version),
        "session start"
    );
    s.write_session_map(&tester, &session_id, &lease.log_session, lease.slot).await;
    reply(
        &mut sink,
        &Ack { ok: true, session: Some(session_id.clone()), slot: Some(lease.slot), activity: hello.activity, error: None },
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
    lease.finish().await;
    drop(token);
}

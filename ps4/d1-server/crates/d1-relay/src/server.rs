// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//! Server mode: plain HTTP with a WebSocket at `/relay/v1` (TLS is terminated in front of it).

use crate::keys::KeyStore;
use crate::mux::{out_queue, Mux, Side};
use crate::ports::Allowlist;
use crate::sets::Sets;
use crate::ws::{pump, Ack, BoxSink, BoxStream, Hello, WsIn, WsOut, PATH, SUBPROTOCOL};
use axum::extract::ws::{CloseFrame, Message, WebSocket, WebSocketUpgrade};
use axum::extract::State;
use axum::http::{header, HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::Router;
use futures_util::{SinkExt, StreamExt};
use std::future::Future;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use std::time::Duration;

const HANDSHAKE_TIMEOUT: Duration = Duration::from_secs(10);

pub struct ServerState {
    pub keys: KeyStore,
    pub ports: Arc<Allowlist>,
    pub sets: Sets,
}

static SESSION_SEQ: AtomicU64 = AtomicU64::new(1);

fn new_session_id() -> String {
    let ms = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    format!("{ms:x}-{:04x}", SESSION_SEQ.fetch_add(1, Ordering::Relaxed))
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
    let r = tokio::select! {
        r = axum::serve(listener, app) => r,
        _ = shutdown => Ok(()),
    };
    state.sets.shutdown().await;
    r
}

async fn relay(State(s): State<Arc<ServerState>>, headers: HeaderMap, ws: WebSocketUpgrade) -> Response {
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
        .max_message_size(1 << 20)
        .max_frame_size(1 << 20)
        .on_upgrade(move |sock| session(s, sock))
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
        Ok(Some(Ok(WsIn::Text(t)))) => match serde_json::from_str(&t) {
            Ok(h) => h,
            Err(_) => return refuse(&mut sink, "bad handshake").await,
        },
        _ => {
            let _ = sink.send(WsOut::Close(1002)).await;
            return;
        }
    };
    if hello.v != 1 {
        return refuse(&mut sink, "unsupported protocol version").await;
    }
    let Some(tester) = s.keys.lookup(&hello.tester_key) else {
        tracing::info!(install = %hello.install_id, "handshake refused: unknown key");
        return refuse(&mut sink, "unknown key").await;
    };
    let session_id = new_session_id();
    let lease = match s.sets.acquire(&tester, &session_id).await {
        Ok(l) => l,
        Err(e) => {
            tracing::warn!(%tester, session = %session_id, "no server set: {e}");
            return refuse(&mut sink, &e).await;
        }
    };
    tracing::info!(
        %tester, session = %session_id, slot = lease.slot,
        install = %hello.install_id, release = %hello.release, launcher = %hello.launcher_version,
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
    let end = pump(mux, stream, sink, out_rx).await;
    tracing::info!(%tester, session = %session_id, ?end, "session end");
    drop(lease);
}

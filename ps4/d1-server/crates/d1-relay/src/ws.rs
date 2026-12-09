// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//! Transport glue shared by both sides. The server speaks axum's WebSocket and the client
//! tokio-tungstenite's; each adapts to these two small enums, so the session logic exists once.

use crate::mux::{End, Mux, OutRx};
use futures_util::{Sink, SinkExt, Stream, StreamExt};
use std::pin::Pin;
use std::sync::Arc;
use std::time::Duration;
use tokio::sync::{mpsc, oneshot};

pub const SUBPROTOCOL: &str = "d1-relay.v1";
pub const PATH: &str = "/relay/v1";
/// Largest WebSocket message either side accepts: a 65536-byte DATA or a maximal UDP datagram plus
/// headers.
pub const MAX_MESSAGE: usize = 70_000;
/// Largest handshake text frame.
pub const MAX_HANDSHAKE: usize = 4096;
/// The session names a tester may ask for; each has its own server settings.
pub const SESSIONS: [&str; 3] = ["orbit", "mission1", "tower"];

pub enum WsIn {
    Text(String),
    Binary(Vec<u8>),
    /// The peer closed; the close code when it sent one.
    Close(Option<u16>),
    /// WebSocket-level ping/pong and anything else the library already handled.
    Other,
}

pub enum WsOut {
    Text(String),
    Binary(Vec<u8>),
    Close(u16),
}

pub type BoxStream = Pin<Box<dyn Stream<Item = Result<WsIn, String>> + Send>>;
pub type BoxSink = Pin<Box<dyn Sink<WsOut, Error = String> + Send>>;

fn close_code(end: &End) -> u16 {
    match end {
        End::Protocol(_) => 1002,
        End::Timeout => 1001,
        End::Closed => 1000,
        End::Overload(_) => 4004,
        End::Revoked => 1008,
        End::Superseded => 4001,
        End::Dead => 4002,
        End::Staff => 4003,
        End::PeerClose(_) => 1000,
    }
}

/// Run one established session (handshake already done) until it ends. Reading and writing the
/// WebSocket are separate tasks, so two busy directions cannot deadlock on full socket buffers.
/// `kill` ends the session early (a revoked key) when it fires.
pub async fn pump(
    mux: Arc<Mux>,
    mut stream: BoxStream,
    mut sink: BoxSink,
    mut out_rx: OutRx,
    mut kill: Option<oneshot::Receiver<End>>,
) -> End {
    let (in_tx, in_rx) = mpsc::channel::<Vec<u8>>(64);
    let mut core = tokio::spawn(mux.clone().run(in_rx));
    let _stop = StopOnDrop(mux.clone());
    let (close_tx, mut close_rx) = oneshot::channel::<u16>();
    let writer = tokio::spawn(async move {
        loop {
            tokio::select! {
                biased;
                code = &mut close_rx => {
                    if let Ok(code) = code {
                        let _ = sink.send(WsOut::Close(code)).await;
                    }
                    break;
                }
                f = out_rx.recv() => match f {
                    Some(b) => if sink.send(WsOut::Binary(b)).await.is_err() { break },
                    None => break,
                },
            }
        }
        let _ = sink.close().await;
    });

    let _abort = AbortOnDrop(vec![core.abort_handle(), writer.abort_handle()]);
    let end = loop {
        tokio::select! {
            m = stream.next() => match m {
                None | Some(Err(_)) | Some(Ok(WsIn::Close(None))) => break End::Closed,
                Some(Ok(WsIn::Close(Some(code)))) => break End::PeerClose(code),
                Some(Ok(WsIn::Binary(b))) => {
                    // bounded: while the core waits on a stream, the WebSocket is not read either
                    tokio::select! {
                        r = in_tx.send(b) => if r.is_err() { break (&mut core).await.unwrap_or(End::Closed) },
                        r = &mut core => break r.unwrap_or(End::Closed),
                    }
                }
                Some(Ok(WsIn::Text(_))) => break End::Protocol("text frame after handshake".into()),
                Some(Ok(WsIn::Other)) => {}
            },
            r = &mut core => break r.unwrap_or(End::Closed),
            e = async {
                match kill.as_mut() {
                    Some(k) => match k.await {
                        Ok(e) => e,
                        Err(_) => std::future::pending::<End>().await,
                    },
                    None => std::future::pending::<End>().await,
                }
            } => break e,
        }
    };
    core.abort();
    mux.shutdown();
    let _ = close_tx.send(close_code(&end));
    let _ = tokio::time::timeout(Duration::from_secs(2), writer).await;
    end
}

/// First client message.
#[derive(serde::Serialize, serde::Deserialize, Debug)]
pub struct Hello {
    pub v: u32,
    /// Which tester session this is: one of `SESSIONS`.
    pub session: String,
    pub tester_key: String,
    pub install_id: String,
    pub launcher_version: String,
    pub release: String,
    /// A specific activity (56578 activity index) to play; only with the `mission1` session, and
    /// only one the server offers.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub activity: Option<u16>,
}

/// Server reply to the handshake.
#[derive(serde::Serialize, serde::Deserialize, Debug)]
pub struct Ack {
    pub ok: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub session: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub slot: Option<u32>,
    /// The accepted activity, echoed; None when the Hello had none.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub activity: Option<u16>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

/// If the session future is cancelled (server shutdown), its tasks must not outlive it.
struct StopOnDrop(Arc<Mux>);

impl Drop for StopOnDrop {
    fn drop(&mut self) {
        self.0.shutdown();
    }
}

struct AbortOnDrop(Vec<tokio::task::AbortHandle>);

impl Drop for AbortOnDrop {
    fn drop(&mut self) {
        for h in &self.0 {
            h.abort();
        }
    }
}

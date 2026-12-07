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

pub enum WsIn {
    Text(String),
    Binary(Vec<u8>),
    Close,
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
    }
}

/// Run one established session (handshake already done) until it ends. Reading and writing the
/// WebSocket are separate tasks, so two busy directions cannot deadlock on full socket buffers.
pub async fn pump(mux: Arc<Mux>, mut stream: BoxStream, mut sink: BoxSink, mut out_rx: OutRx) -> End {
    let (in_tx, in_rx) = mpsc::unbounded_channel::<Vec<u8>>();
    let mut core = tokio::spawn(mux.clone().run(in_rx));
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

    let end = loop {
        tokio::select! {
            m = stream.next() => match m {
                None | Some(Err(_)) | Some(Ok(WsIn::Close)) => break End::Closed,
                Some(Ok(WsIn::Binary(b))) => { let _ = in_tx.send(b); }
                Some(Ok(WsIn::Text(_))) => break End::Protocol("text frame after handshake".into()),
                Some(Ok(WsIn::Other)) => {}
            },
            r = &mut core => break r.unwrap_or(End::Closed),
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
    pub tester_key: String,
    pub install_id: String,
    pub launcher_version: String,
    pub release: String,
}

/// Server reply to the handshake.
#[derive(serde::Serialize, serde::Deserialize, Debug)]
pub struct Ack {
    pub ok: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub session: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub slot: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

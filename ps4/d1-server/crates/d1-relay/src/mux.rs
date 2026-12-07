// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//! The multiplexer both sides share: the stream and UDP flow tables of one relay session, the
//! frame handler, and the bounded queues. The client and server differ only in who opens streams
//! and in what an OPEN does.
//!
//! Memory bounds, all enforced on both sides:
//! - outgoing: local sockets stop being read above `HIGH_WATER` queued bytes; control replies
//!   (PONG, OPEN_RESULT) bypass that, so the queue also has a hard cap, and a session that
//!   exceeds it is closed (`End::Overload`);
//! - incoming: each stream may have `stream_cap` bytes waiting for its local socket to take them.
//!   A stream that exceeds it is reset (CLOSE to the peer, socket dropped). Stalling the whole
//!   WebSocket instead would let one stuck stream starve every other stream and the pings, and
//!   could deadlock a session whose two ends both wait on each other; resetting only loses the
//!   offending stream. The session as a whole may hold `session_cap` inbound bytes, beyond which
//!   it is closed.

use crate::frame::{Frame, MAX_DATA, ST_FAILED, ST_NOT_ALLOWED, ST_OK, ST_TOO_MANY, T_DATA};
use crate::ports::Allowlist;
use std::collections::HashMap;
use std::net::{IpAddr, SocketAddr};
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpStream, UdpSocket};
use tokio::sync::{mpsc, Notify};
use tokio::task::AbortHandle;

/// Stop reading local sockets above this many queued outgoing bytes ...
pub const HIGH_WATER: usize = 1 << 20;
/// ... and resume below this.
pub const LOW_WATER: usize = 256 << 10;
pub const MAX_STREAMS: usize = 256;
pub const MAX_FLOWS: usize = 64;
pub const PING_EVERY: Duration = Duration::from_secs(15);
pub const DEAD_AFTER: Duration = Duration::from_secs(45);
pub const UDP_IDLE: Duration = Duration::from_secs(120);
/// Pings answered per second; the excess is dropped.
pub const PINGS_PER_SEC: u32 = 4;
const TICK: Duration = Duration::from_secs(5);
const CONNECT_TIMEOUT: Duration = Duration::from_secs(10);

pub const STREAM_CAP: usize = 4 << 20;
pub const SESSION_CAP: usize = 64 << 20;
pub const STALL_GRACE: Duration = Duration::from_secs(10);
pub const OUT_HARD_CAP: usize = 16 << 20;

#[derive(Clone, Copy, Debug)]
pub struct Limits {
    pub stream_cap: usize,
    pub session_cap: usize,
    /// How long a stream over its cap may hold up the session before it is reset.
    pub stall_grace: Duration,
}

impl Default for Limits {
    fn default() -> Self {
        Limits { stream_cap: STREAM_CAP, session_cap: SESSION_CAP, stall_grace: STALL_GRACE }
    }
}

/// Why a session's frame loop ended.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum End {
    /// The transport went away.
    Closed,
    /// A protocol violation; the WebSocket closes with code 1002.
    Protocol(String),
    /// Nothing received for `DEAD_AFTER`.
    Timeout,
    /// A queue cap was exceeded; closes with 4004 (the client reconnects).
    Overload(String),
    /// The tester's key was removed; closes with 1008.
    Revoked,
    /// A newer session from the same install replaced this one; closes with 4001.
    Superseded,
    /// The tester's server set stopped answering; closes with 4002 (the client reconnects).
    Dead,
    /// Staff ended the session; closes with 4003 (the client does not reconnect).
    Staff,
    /// The peer sent a close frame with this code.
    PeerClose(u16),
}

// ---------------------------------------------------------------------------------------------
// Outgoing queue with byte accounting

#[derive(Clone)]
pub struct OutQueue {
    tx: mpsc::UnboundedSender<Vec<u8>>,
    queued: Arc<AtomicUsize>,
    notify: Arc<Notify>,
    overflow: Arc<AtomicBool>,
    hard_cap: usize,
}

pub struct OutRx {
    rx: mpsc::UnboundedReceiver<Vec<u8>>,
    queued: Arc<AtomicUsize>,
    notify: Arc<Notify>,
}

pub fn out_queue() -> (OutQueue, OutRx) {
    out_queue_with_cap(OUT_HARD_CAP)
}

pub fn out_queue_with_cap(hard_cap: usize) -> (OutQueue, OutRx) {
    let (tx, rx) = mpsc::unbounded_channel();
    let queued = Arc::new(AtomicUsize::new(0));
    let notify = Arc::new(Notify::new());
    (
        OutQueue {
            tx,
            queued: queued.clone(),
            notify: notify.clone(),
            overflow: Arc::new(AtomicBool::new(false)),
            hard_cap,
        },
        OutRx { rx, queued, notify },
    )
}

impl OutRx {
    pub async fn recv(&mut self) -> Option<Vec<u8>> {
        let b = self.rx.recv().await?;
        self.queued.fetch_sub(b.len(), Ordering::Relaxed);
        self.notify.notify_waiters();
        Some(b)
    }
}

impl OutQueue {
    fn push(&self, b: Vec<u8>) {
        if self.overflow.load(Ordering::Relaxed) {
            return; // the session is being closed; stop growing the queue
        }
        let now = self.queued.fetch_add(b.len(), Ordering::Relaxed) + b.len();
        if now > self.hard_cap {
            self.overflow.store(true, Ordering::Relaxed);
        }
        let _ = self.tx.send(b);
    }

    pub fn send(&self, f: &Frame) {
        self.push(f.encode());
    }

    pub fn send_data(&self, id: u32, data: &[u8]) {
        let mut v = Vec::with_capacity(5 + data.len());
        v.push(T_DATA);
        v.extend_from_slice(&id.to_be_bytes());
        v.extend_from_slice(data);
        self.push(v);
    }

    pub fn queued(&self) -> usize {
        self.queued.load(Ordering::Relaxed)
    }

    pub fn overflowed(&self) -> bool {
        self.overflow.load(Ordering::Relaxed)
    }

    /// Returns at once while the queue is at or below the high-water mark; once above it, waits
    /// until it has drained below the low-water mark.
    pub async fn wait_room(&self) {
        if self.queued() <= HIGH_WATER {
            return;
        }
        loop {
            let n = self.notify.notified();
            tokio::pin!(n);
            n.as_mut().enable();
            if self.queued() < LOW_WATER {
                return;
            }
            n.await;
        }
    }
}

// ---------------------------------------------------------------------------------------------

/// Where the server connects each role (the session's server set).
#[derive(Debug, Clone)]
pub struct Targets {
    pub lab: IpAddr,
    pub loopback: IpAddr,
    /// Added to the wire port when connecting (tests only; 0 in production).
    pub port_offset: u16,
}

impl Targets {
    fn addr(&self, role: u8, port: u16) -> SocketAddr {
        let ip = if role == 0 { self.lab } else { self.loopback };
        SocketAddr::new(ip, port.saturating_add(self.port_offset))
    }
}

#[derive(Clone)]
pub enum Side {
    Client,
    Server(Targets),
}

/// Inbound bytes waiting for a local socket. The counters drop with it, however it is dropped.
struct Charged {
    data: Vec<u8>,
    stream: Arc<AtomicUsize>,
    total: Arc<AtomicUsize>,
}

impl Drop for Charged {
    fn drop(&mut self) {
        self.stream.fetch_sub(self.data.len(), Ordering::Relaxed);
        self.total.fetch_sub(self.data.len(), Ordering::Relaxed);
    }
}

enum StreamIn {
    Data(Charged),
    Close,
}

struct StreamEntry {
    tx: mpsc::UnboundedSender<StreamIn>,
    queued: Arc<AtomicUsize>,
}

enum FlowKind {
    Client { sock: Arc<UdpSocket>, src: SocketAddr, key: (u8, u16, SocketAddr) },
    Server { tx: mpsc::UnboundedSender<Vec<u8>>, abort: AbortHandle },
}

struct Flow {
    last: Instant,
    kind: FlowKind,
}

struct State {
    closed: bool,
    next_id: u32,
    /// Highest stream id the peer has opened; ids must strictly increase and are never reused.
    last_open: u32,
    next_flow: u32,
    /// Streams that can still receive frames.
    streams: HashMap<u32, StreamEntry>,
    /// Every running stream task (including connects in progress and ones flushing after a
    /// CLOSE). Counts toward the stream cap until the task ends.
    tasks: HashMap<u32, AbortHandle>,
    flows: HashMap<u32, Flow>,
    flow_keys: HashMap<(u8, u16, SocketAddr), u32>,
}

pub struct Mux {
    side: Side,
    out: OutQueue,
    ports: Arc<Allowlist>,
    label: String,
    limits: Limits,
    inbound: Arc<AtomicUsize>,
    state: Mutex<State>,
}

impl Mux {
    pub fn new(side: Side, out: OutQueue, ports: Arc<Allowlist>, label: String) -> Arc<Mux> {
        Mux::with_limits(side, out, ports, label, Limits::default())
    }

    pub fn with_limits(
        side: Side,
        out: OutQueue,
        ports: Arc<Allowlist>,
        label: String,
        limits: Limits,
    ) -> Arc<Mux> {
        Arc::new(Mux {
            side,
            out,
            ports,
            label,
            limits,
            inbound: Arc::new(AtomicUsize::new(0)),
            state: Mutex::new(State {
                closed: false,
                next_id: 1,
                last_open: 0,
                next_flow: 1,
                streams: HashMap::new(),
                tasks: HashMap::new(),
                flows: HashMap::new(),
                flow_keys: HashMap::new(),
            }),
        })
    }

    pub fn open_streams(&self) -> usize {
        self.state.lock().unwrap().tasks.len()
    }

    /// Inbound bytes currently queued for local sockets.
    pub fn inbound_queued(&self) -> usize {
        self.inbound.load(Ordering::Relaxed)
    }

    /// Abort every stream task and flow and refuse new ones. Local sockets close as tasks drop.
    pub fn shutdown(&self) {
        let mut st = self.state.lock().unwrap();
        st.closed = true;
        st.streams.clear();
        for (_, a) in st.tasks.drain() {
            a.abort();
        }
        for (_, f) in st.flows.drain() {
            if let FlowKind::Server { abort, .. } = f.kind {
                abort.abort();
            }
        }
        st.flow_keys.clear();
    }

    /// A stream task ended by itself.
    fn finish(&self, id: u32) {
        let mut st = self.state.lock().unwrap();
        st.streams.remove(&id);
        st.tasks.remove(&id);
    }

    /// Drop a stream now: forget it and abort its task.
    fn kill_stream(st: &mut State, id: u32) {
        st.streams.remove(&id);
        if let Some(a) = st.tasks.remove(&id) {
            a.abort();
        }
    }

    // ----- one stream: a connected local/target TCP socket -----

    async fn stream_task(
        self: Arc<Self>,
        id: u32,
        sock: TcpStream,
        mut rx: mpsc::UnboundedReceiver<StreamIn>,
    ) {
        let _ = sock.set_nodelay(true);
        let (mut r, mut w) = sock.into_split();
        let out = self.out.clone();
        let reader = async {
            let mut buf = vec![0u8; MAX_DATA];
            loop {
                out.wait_room().await;
                match r.read(&mut buf).await {
                    Ok(0) | Err(_) => return,
                    Ok(n) => out.send_data(id, &buf[..n]),
                }
            }
        };
        // Returns true when the write side failed (so the peer still has to be told).
        let writer = async {
            loop {
                match rx.recv().await {
                    Some(StreamIn::Data(c)) => {
                        if w.write_all(&c.data).await.is_err() {
                            return true;
                        }
                    }
                    Some(StreamIn::Close) => {
                        let _ = w.shutdown().await;
                        return false;
                    }
                    None => return false,
                }
            }
        };
        tokio::select! {
            _ = reader => self.out.send(&Frame::Close { id }),
            failed = writer => if failed { self.out.send(&Frame::Close { id }) },
        }
        self.finish(id);
    }

    /// Client: a local connection was accepted on `(role, port)`.
    pub fn client_open_tcp(self: &Arc<Self>, role: u8, port: u16, sock: TcpStream) {
        let mut st = self.state.lock().unwrap();
        if st.closed || st.tasks.len() >= MAX_STREAMS {
            tracing::warn!(session = %self.label, "stream limit or closed session; dropping connection");
            return;
        }
        let id = st.next_id;
        st.next_id += 1;
        let (tx, rx) = mpsc::unbounded_channel();
        self.out.send(&Frame::OpenTcp { id, role, port });
        // the task's `finish` waits for this lock, so the entries below are in place first
        let h = tokio::spawn(self.clone().stream_task(id, sock, rx));
        st.tasks.insert(id, h.abort_handle());
        st.streams.insert(id, StreamEntry { tx, queued: Arc::new(AtomicUsize::new(0)) });
    }

    fn server_open_tcp(
        self: &Arc<Self>,
        targets: &Targets,
        id: u32,
        role: u8,
        port: u16,
    ) -> Result<(), End> {
        let mut st = self.state.lock().unwrap();
        if st.closed {
            return Ok(());
        }
        if id <= st.last_open {
            return Err(End::Protocol(format!("stream id {id} reused or out of order")));
        }
        st.last_open = id;
        if !self.ports.tcp_allowed(role, port) {
            tracing::warn!(session = %self.label, role, port, "OPEN_TCP refused: port not allowed");
            self.out.send(&Frame::OpenResult { id, status: ST_NOT_ALLOWED });
            return Ok(());
        }
        if st.tasks.len() >= MAX_STREAMS {
            self.out.send(&Frame::OpenResult { id, status: ST_TOO_MANY });
            return Ok(());
        }
        let addr = targets.addr(role, port);
        let (tx, rx) = mpsc::unbounded_channel();
        let me = self.clone();
        let h = tokio::spawn(async move {
            match tokio::time::timeout(CONNECT_TIMEOUT, TcpStream::connect(addr)).await {
                Ok(Ok(s)) => {
                    me.out.send(&Frame::OpenResult { id, status: ST_OK });
                    me.clone().stream_task(id, s, rx).await;
                }
                _ => {
                    me.out.send(&Frame::OpenResult { id, status: ST_FAILED });
                    me.finish(id);
                }
            }
        });
        st.tasks.insert(id, h.abort_handle());
        st.streams.insert(id, StreamEntry { tx, queued: Arc::new(AtomicUsize::new(0)) });
        Ok(())
    }

    // ----- UDP -----

    /// Client: a datagram arrived on the local UDP listener for `(role, port)` from `src`.
    pub fn client_udp(&self, sock: &Arc<UdpSocket>, role: u8, port: u16, src: SocketAddr, data: &[u8]) {
        if self.out.queued() > HIGH_WATER {
            return; // UDP is lossy: shed rather than wait
        }
        let mut st = self.state.lock().unwrap();
        if st.closed {
            return;
        }
        let key = (role, port, src);
        let id = match st.flow_keys.get(&key) {
            Some(id) => *id,
            None => {
                if st.flows.len() >= MAX_FLOWS {
                    return;
                }
                let id = st.next_flow;
                st.next_flow += 1;
                st.flow_keys.insert(key, id);
                st.flows.insert(
                    id,
                    Flow {
                        last: Instant::now(),
                        kind: FlowKind::Client { sock: sock.clone(), src, key },
                    },
                );
                id
            }
        };
        if let Some(f) = st.flows.get_mut(&id) {
            f.last = Instant::now();
        }
        drop(st);
        self.out.send(&Frame::Udp { id, role, port, data: data.to_vec() });
    }

    fn server_udp(self: &Arc<Self>, targets: &Targets, id: u32, role: u8, port: u16, data: Vec<u8>) {
        if !self.ports.udp_allowed(role, port) {
            tracing::debug!(session = %self.label, role, port, "UDP dropped: port not allowed");
            return;
        }
        let mut st = self.state.lock().unwrap();
        if st.closed {
            return;
        }
        if let Some(f) = st.flows.get_mut(&id) {
            f.last = Instant::now();
            if let FlowKind::Server { tx, .. } = &f.kind {
                let _ = tx.send(data);
            }
            return;
        }
        if st.flows.len() >= MAX_FLOWS {
            return;
        }
        let target = targets.addr(role, port);
        let bind: SocketAddr = if target.is_ipv4() { "0.0.0.0:0" } else { "[::]:0" }.parse().unwrap();
        let std_sock = match std::net::UdpSocket::bind(bind).and_then(|s| {
            s.connect(target)?;
            s.set_nonblocking(true)?;
            Ok(s)
        }) {
            Ok(s) => s,
            Err(e) => {
                tracing::warn!(session = %self.label, "UDP flow socket failed: {e}");
                return;
            }
        };
        let Ok(sock) = UdpSocket::from_std(std_sock) else { return };
        let (tx, mut rx) = mpsc::unbounded_channel::<Vec<u8>>();
        let _ = tx.send(data);
        let me = self.clone();
        let h = tokio::spawn(async move {
            let mut buf = vec![0u8; 65536];
            loop {
                tokio::select! {
                    d = rx.recv() => match d {
                        Some(d) => { let _ = sock.send(&d).await; }
                        None => return,
                    },
                    r = sock.recv(&mut buf) => match r {
                        Ok(n) => {
                            if me.out.queued() <= HIGH_WATER {
                                me.out.send(&Frame::Udp { id, role, port, data: buf[..n].to_vec() });
                            }
                        }
                        // Windows reports an ICMP port-unreachable as a recv error; keep the flow.
                        Err(_) => tokio::time::sleep(Duration::from_millis(20)).await,
                    },
                }
            }
        });
        st.flows.insert(
            id,
            Flow { last: Instant::now(), kind: FlowKind::Server { tx, abort: h.abort_handle() } },
        );
    }

    fn sweep_flows(&self) {
        let mut st = self.state.lock().unwrap();
        let stale: Vec<u32> = st
            .flows
            .iter()
            .filter(|(_, f)| f.last.elapsed() >= UDP_IDLE)
            .map(|(id, _)| *id)
            .collect();
        for id in stale {
            if let Some(f) = st.flows.remove(&id) {
                match f.kind {
                    FlowKind::Client { key, .. } => {
                        st.flow_keys.remove(&key);
                    }
                    FlowKind::Server { abort, .. } => abort.abort(),
                }
            }
        }
    }

    // ----- frames -----

    /// Queue inbound bytes for a stream. While the stream is over its cap the frame loop (and, through
    /// the bounded channel, the WebSocket read) waits for its local socket to drain, which gives
    /// hop-by-hop flow control for legitimate bulk transfers. Only the sender-side writes into this
    /// stream are held up; the opposite direction keeps flowing, so this cannot deadlock. A stream
    /// still over its cap after `stall_grace` is reset, so a target that never reads costs a bounded
    /// wait and bounded memory.
    async fn data_frame(&self, id: u32, data: Vec<u8>) -> Result<(), End> {
        let len = data.len();
        let started = Instant::now();
        loop {
            if self.inbound.load(Ordering::Relaxed) + len > self.limits.session_cap {
                return Err(End::Overload("inbound queue over the session cap".into()));
            }
            {
                let mut st = self.state.lock().unwrap();
                let Some(e) = st.streams.get(&id) else { return Ok(()) }; // after CLOSE: ignored
                if e.queued.load(Ordering::Relaxed) + len <= self.limits.stream_cap {
                    e.queued.fetch_add(len, Ordering::Relaxed);
                    self.inbound.fetch_add(len, Ordering::Relaxed);
                    let c = Charged { data, stream: e.queued.clone(), total: self.inbound.clone() };
                    let _ = e.tx.send(StreamIn::Data(c));
                    return Ok(());
                }
                if started.elapsed() >= self.limits.stall_grace {
                    Self::kill_stream(&mut st, id);
                    drop(st);
                    tracing::warn!(session = %self.label, id, "stream reset: local side not reading");
                    self.out.send(&Frame::Close { id });
                    return Ok(());
                }
            }
            tokio::time::sleep(Duration::from_millis(5)).await;
        }
    }

    fn handle(self: &Arc<Self>, f: Frame) -> Result<(), End> {
        match (&self.side, f) {
            (_, Frame::Ping(n)) => self.out.send(&Frame::Pong(n)),
            (_, Frame::Pong(_)) => {}
            (Side::Server(t), Frame::OpenTcp { id, role, port }) => {
                return self.server_open_tcp(t, id, role, port);
            }
            (Side::Client, Frame::OpenResult { id, status }) => {
                if status != ST_OK {
                    let mut st = self.state.lock().unwrap();
                    Self::kill_stream(&mut st, id);
                }
            }
            (_, Frame::Close { id }) => {
                let mut st = self.state.lock().unwrap();
                if let Some(e) = st.streams.remove(&id) {
                    let _ = e.tx.send(StreamIn::Close);
                }
            }
            (_, Frame::Data { .. }) => {} // handled in `run`, which may have to wait
            (Side::Server(t), Frame::Udp { id, role, port, data }) => {
                self.server_udp(t, id, role, port, data);
            }
            (Side::Client, Frame::Udp { id, data, .. }) => {
                let mut st = self.state.lock().unwrap();
                if let Some(fl) = st.flows.get_mut(&id) {
                    fl.last = Instant::now();
                    if let FlowKind::Client { sock, src, .. } = &fl.kind {
                        if sock.try_send_to(&data, *src).is_err() {
                            // not yet marked writable: send from a task instead
                            let (s, to) = (sock.clone(), *src);
                            tokio::spawn(async move {
                                let _ = s.send_to(&data, to).await;
                            });
                        }
                    }
                }
            }
            (Side::Client, Frame::OpenTcp { .. }) => {
                return Err(End::Protocol("OPEN_TCP sent to a client".into()))
            }
            (Side::Server(_), Frame::OpenResult { .. }) => {
                return Err(End::Protocol("OPEN_RESULT sent to a server".into()))
            }
        }
        Ok(())
    }

    /// The frame loop: decode, dispatch, ping, time out, sweep idle flows.
    pub async fn run(self: Arc<Self>, mut in_rx: mpsc::Receiver<Vec<u8>>) -> End {
        let started = Instant::now();
        let mut tick = tokio::time::interval(TICK);
        tick.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);
        let mut last_rx = Instant::now();
        let mut last_ping = Instant::now();
        let mut ping_window = Instant::now();
        let mut pings = 0u32;
        loop {
            tokio::select! {
                m = in_rx.recv() => match m {
                    None => return End::Closed,
                    Some(bytes) => {
                        last_rx = Instant::now();
                        match Frame::decode(&bytes) {
                            Err(e) => return End::Protocol(e.to_string()),
                            Ok(Frame::Ping(_)) if {
                                if ping_window.elapsed() >= Duration::from_secs(1) {
                                    ping_window = Instant::now();
                                    pings = 0;
                                }
                                pings += 1;
                                pings > PINGS_PER_SEC
                            } => {}
                            Ok(Frame::Data { id, data }) => {
                                if let Err(e) = self.data_frame(id, data).await { return e }
                            }
                            Ok(f) => if let Err(e) = self.handle(f) { return e },
                        }
                        if self.out.overflowed() {
                            return End::Overload("outgoing queue over the hard cap".into());
                        }
                    }
                },
                _ = tick.tick() => {
                    if self.out.overflowed() {
                        return End::Overload("outgoing queue over the hard cap".into());
                    }
                    if last_rx.elapsed() >= DEAD_AFTER {
                        return End::Timeout;
                    }
                    if last_ping.elapsed() >= PING_EVERY {
                        last_ping = Instant::now();
                        self.out.send(&Frame::Ping(started.elapsed().as_millis() as u64));
                    }
                    self.sweep_flows();
                }
            }
        }
    }
}

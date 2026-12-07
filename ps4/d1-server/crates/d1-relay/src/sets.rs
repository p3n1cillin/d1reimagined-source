// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//! Per-tester server sets. Every install has the same account ids, so the relay server runs one
//! set of game servers per tester through an external launch hook. This module defines and calls
//! the hook; it does not know what the hook starts.
//!
//! Hook contract: `--launch-cmd` runs through the platform shell with the `D1R_*` environment
//! below. It may exit once the set is started (a detached starter) or keep running (a supervisor);
//! a non-zero exit before the set is ready is a failure. The set is ready when
//! `D1R_LAB_ADDR:443` accepts a TCP connection. `--stop-cmd` runs with the same environment; a
//! launch process still alive after that is killed.

use crate::mux::Targets;
use crate::ports::Allowlist;
use std::sync::atomic::{AtomicBool, Ordering};
use std::collections::HashMap;
use std::net::IpAddr;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tokio::process::{Child, Command};

#[derive(Clone, Debug)]
pub struct SetConfig {
    pub max_sets: usize,
    pub launch_cmd: Option<String>,
    pub stop_cmd: Option<String>,
    pub store_root: PathBuf,
    pub log_root: PathBuf,
    pub ready_timeout: Duration,
    pub idle_stop: Duration,
    /// `{slot}` is replaced by the slot number (1..=max_sets).
    pub lab_template: String,
    pub loop_template: String,
    pub ready_port: u16,
    pub target_port_offset: u16,
    /// How long a session switch waits for the tester's old sessions to end before "session busy".
    pub busy_wait: Duration,
    /// When set, every readiness probe is preceded by an exposure check (see `check_exposure`).
    pub exposure: Option<(Arc<Allowlist>, IpAddr)>,
}

impl Default for SetConfig {
    fn default() -> Self {
        SetConfig {
            max_sets: 4,
            launch_cmd: None,
            stop_cmd: None,
            store_root: PathBuf::from("store"),
            log_root: PathBuf::from("logs"),
            ready_timeout: Duration::from_secs(120),
            idle_stop: Duration::from_secs(600),
            lab_template: "127.77.{slot}.2".into(),
            loop_template: "127.77.{slot}.1".into(),
            ready_port: 443,
            target_port_offset: 0,
            busy_wait: Duration::from_secs(15),
            exposure: None,
        }
    }
}

impl SetConfig {
    pub fn addrs(&self, slot: u32) -> Result<(IpAddr, IpAddr), String> {
        let f = |t: &str| {
            let s = t.replace("{slot}", &slot.to_string());
            s.parse::<IpAddr>().map_err(|e| format!("address template {t:?}: {e}"))
        };
        Ok((f(&self.lab_template)?, f(&self.loop_template)?))
    }
}

/// How the server obtains a set for a tester.
pub enum Sets {
    /// A fixed target, nothing launched (tests, or servers managed by hand).
    Static { slot: u32, targets: Targets },
    Managed(Arc<Manager>),
}

impl Sets {
    pub async fn acquire(&self, tester: &str, session: &str, set_session: &str) -> Result<Lease, String> {
        match self {
            Sets::Static { slot, targets } => {
                Ok(Lease { slot: *slot, targets: targets.clone(), release: None })
            }
            Sets::Managed(m) => m.acquire(tester, session, set_session).await,
        }
    }

    /// Like `acquire`, but the work runs in its own task, so cancelling the caller cannot abandon
    /// a half-started set (shutdown would then not know to stop it).
    pub fn acquire_detached(
        &self,
        tester: &str,
        session: &str,
        set_session: &str,
    ) -> tokio::task::JoinHandle<Result<Lease, String>> {
        let (tester, session, set_session) = (tester.to_string(), session.to_string(), set_session.to_string());
        match self {
            Sets::Static { slot, targets } => {
                let l = Lease { slot: *slot, targets: targets.clone(), release: None };
                tokio::spawn(async move { Ok(l) })
            }
            Sets::Managed(m) => {
                let m = m.clone();
                tokio::spawn(async move { m.acquire(&tester, &session, &set_session).await })
            }
        }
    }

    /// From now on `acquire` refuses with "server stopping".
    pub fn begin_shutdown(&self) {
        if let Sets::Managed(m) = self {
            m.stopping.store(true, Ordering::SeqCst);
        }
    }

    /// Stop every running set (server shutdown); waits for any set that is still starting.
    pub async fn shutdown(&self) {
        if let Sets::Managed(m) = self {
            m.shutdown_all().await;
        }
    }
}

/// Connect to every allowlisted TCP port on `sentinel`, an address no slot uses. Anything that
/// accepts is bound to all addresses (0.0.0.0 or ::) and would answer on every address in
/// 127.0.0.0/8, so a failed set could look ready and a tester could reach host services.
pub async fn check_exposure(ports: &Allowlist, sentinel: IpAddr) -> Result<(), String> {
    let mut all: Vec<u16> = ports.role0.tcp.iter().chain(ports.role1.tcp.iter()).copied().collect();
    all.sort_unstable();
    all.dedup();
    for p in all {
        let addr = std::net::SocketAddr::new(sentinel, p);
        if let Ok(Ok(_)) = tokio::time::timeout(Duration::from_millis(500), tokio::net::TcpStream::connect(addr)).await {
            return Err(format!(
                "port {p} on the loopback range is served by something bound to all addresses"
            ));
        }
    }
    Ok(())
}

/// Held for the life of a session; dropping it starts the idle-stop clock.
pub struct Lease {
    pub slot: u32,
    pub targets: Targets,
    release: Option<(Arc<Manager>, Arc<TesterSet>)>,
}

impl Lease {
    /// End this session's hold on the set now (and wait for it), instead of from a spawned task.
    pub async fn finish(mut self) {
        if let Some((m, ts)) = self.release.take() {
            m.release_ref(&ts).await;
        }
    }
}

impl Drop for Lease {
    fn drop(&mut self) {
        if let Some((m, ts)) = self.release.take() {
            if tokio::runtime::Handle::try_current().is_ok() {
                tokio::spawn(m.release(ts));
            }
        }
    }
}

struct RunState {
    running: bool,
    dead: bool,
    refs: usize,
    gen: u64,
    env: Vec<(String, String)>,
    child: Option<Child>,
    /// The session name the running set was started for (D1R_SESSION).
    set_session: String,
}

pub struct TesterSet {
    tester: String,
    slot: u32,
    addrs: (IpAddr, IpAddr),
    state: tokio::sync::Mutex<RunState>,
}

struct Inner {
    by_tester: HashMap<String, Arc<TesterSet>>,
    used: Vec<bool>, // index = slot - 1
}

pub struct Manager {
    pub(crate) stopping: AtomicBool,
    cfg: SetConfig,
    inner: Mutex<Inner>,
}

// `raw_arg` exists only on Windows, so each platform gets its own function (a runtime `cfg!` branch
// would still have to compile both arms everywhere).
#[cfg(windows)]
fn shell(cmd: &str) -> Command {
    let mut c = Command::new("cmd");
    c.arg("/C").raw_arg(cmd); // raw: cmd.exe does its own quote parsing
    c
}

#[cfg(not(windows))]
fn shell(cmd: &str) -> Command {
    let mut c = Command::new("sh");
    c.arg("-c").arg(cmd);
    c
}

impl Manager {
    pub fn new(cfg: SetConfig) -> Result<Arc<Manager>, String> {
        cfg.addrs(1)?; // validate the templates up front
        let used = vec![false; cfg.max_sets];
        Ok(Arc::new(Manager { stopping: AtomicBool::new(false), cfg, inner: Mutex::new(Inner { by_tester: HashMap::new(), used }) }))
    }

    fn remove(&self, ts: &Arc<TesterSet>) {
        let mut g = self.inner.lock().unwrap();
        if g.by_tester.get(&ts.tester).is_some_and(|c| Arc::ptr_eq(c, ts)) {
            g.by_tester.remove(&ts.tester);
            g.used[ts.slot as usize - 1] = false;
        }
    }

    pub async fn acquire(
        self: &Arc<Self>,
        tester: &str,
        session: &str,
        set_session: &str,
    ) -> Result<Lease, String> {
        let busy_deadline = tokio::time::Instant::now() + self.cfg.busy_wait;
        loop {
            let ts = {
                let mut g = self.inner.lock().unwrap();
                if self.stopping.load(Ordering::SeqCst) {
                    return Err("server stopping".into());
                }
                if let Some(ts) = g.by_tester.get(tester) {
                    ts.clone()
                } else {
                    let Some(i) = g.used.iter().position(|u| !u) else {
                        return Err("server full".into());
                    };
                    // resolve the addresses first so a bad template cannot leak the slot
                    let addrs = self.cfg.addrs(i as u32 + 1)?;
                    g.used[i] = true;
                    let ts = Arc::new(TesterSet {
                        tester: tester.to_string(),
                        slot: i as u32 + 1,
                        addrs,
                        state: tokio::sync::Mutex::new(RunState {
                            running: false,
                            dead: false,
                            refs: 0,
                            gen: 0,
                            env: Vec::new(),
                            child: None,
                            set_session: String::new(),
                        }),
                    });
                    g.by_tester.insert(tester.to_string(), ts.clone());
                    ts
                }
            };
            let mut st = ts.state.lock().await;
            if st.dead {
                continue; // stopped while we waited; the map entry is already gone
            }
            // a supervisor process that exited after the set was ready means the set is gone
            if st.running {
                if let Some(ch) = st.child.as_mut() {
                    if let Ok(Some(status)) = ch.try_wait() {
                        if status.success() {
                            // a starter that was still finishing when the set became ready
                            st.child = None;
                        } else {
                            tracing::warn!(tester = %ts.tester, "launch process failed ({status}); restarting set");
                            self.stop_locked(&ts, &mut st).await;
                            continue;
                        }
                    }
                }
            }
            let (lab, lp) = ts.addrs;
            if st.running && st.set_session != set_session {
                // the tester switched session: the old set goes, a new one starts in the same slot
                if st.refs > 0 {
                    // the old sessions may still be closing: wait, without holding the lock they need
                    if tokio::time::Instant::now() >= busy_deadline {
                        return Err("session busy".into());
                    }
                    drop(st);
                    tokio::time::sleep(Duration::from_millis(50)).await;
                    continue;
                }
                tracing::info!(tester = %ts.tester, slot = ts.slot, from = %st.set_session, to = %set_session, "session changed; restarting set");
                self.stop_only(&mut st).await;
            }
            if !st.running {
                let env = vec![
                    ("D1R_SESSION".to_string(), set_session.to_string()),
                    ("D1R_SLOT".to_string(), ts.slot.to_string()),
                    ("D1R_TESTER".to_string(), ts.tester.clone()),
                    ("D1R_LAB_ADDR".to_string(), lab.to_string()),
                    ("D1R_LOOP_ADDR".to_string(), lp.to_string()),
                    (
                        "D1R_STORE_DIR".to_string(),
                        self.cfg.store_root.join(&ts.tester).to_string_lossy().into_owned(),
                    ),
                    (
                        "D1R_LOG_DIR".to_string(),
                        self.cfg
                            .log_root
                            .join(&ts.tester)
                            .join(session)
                            .to_string_lossy()
                            .into_owned(),
                    ),
                ];
                st.env = env;
                st.set_session = set_session.to_string();
                tracing::info!(tester = %ts.tester, slot = ts.slot, "starting server set");
                match self.start(&mut st, lab).await {
                    Ok(()) => st.running = true,
                    Err(e) => {
                        tracing::warn!(tester = %ts.tester, "server set failed to start: {e}");
                        self.stop_locked(&ts, &mut st).await;
                        return Err(format!("server set failed to start: {e}"));
                    }
                }
            }
            st.refs += 1;
            st.gen += 1;
            return Ok(Lease {
                slot: ts.slot,
                targets: Targets { lab, loopback: lp, port_offset: self.cfg.target_port_offset },
                release: Some((self.clone(), ts.clone())),
            });
        }
    }

    async fn start(&self, st: &mut RunState, lab: IpAddr) -> Result<(), String> {
        if let Some((ports, sentinel)) = &self.cfg.exposure {
            check_exposure(ports, *sentinel).await?;
        }
        let Some(cmd) = &self.cfg.launch_cmd else { return Ok(()) };
        if let Some(d) = st.env.iter().find(|(k, _)| k == "D1R_STORE_DIR") {
            let _ = std::fs::create_dir_all(&d.1);
        }
        if let Some(d) = st.env.iter().find(|(k, _)| k == "D1R_LOG_DIR") {
            let _ = std::fs::create_dir_all(&d.1);
        }
        let mut c = shell(cmd);
        c.envs(st.env.iter().map(|(k, v)| (k, v)))
            .stdin(std::process::Stdio::null())
            .stdout(std::process::Stdio::null())
            .kill_on_drop(true);
        let mut child = c.spawn().map_err(|e| format!("launch command: {e}"))?;
        let deadline = tokio::time::Instant::now() + self.cfg.ready_timeout;
        let mut exited = false;
        loop {
            if !exited {
                if let Ok(Some(status)) = child.try_wait() {
                    if !status.success() {
                        return Err(format!("launch command exited with {status}"));
                    }
                    exited = true;
                }
            }
            let addr = std::net::SocketAddr::new(lab, self.cfg.ready_port);
            if let Ok(Ok(_)) =
                tokio::time::timeout(Duration::from_millis(500), tokio::net::TcpStream::connect(addr)).await
            {
                // something answered: make sure it is the set, not a host service bound to every address
                if let Some((ports, sentinel)) = &self.cfg.exposure {
                    if let Err(e) = check_exposure(ports, *sentinel).await {
                        let _ = child.kill().await;
                        return Err(e);
                    }
                }
                break;
            }
            if tokio::time::Instant::now() >= deadline {
                let _ = child.kill().await;
                return Err("not ready in time".into());
            }
            tokio::time::sleep(Duration::from_millis(300)).await;
        }
        if !exited {
            st.child = Some(child);
        }
        Ok(())
    }

    /// Run the stop hook, kill a lingering launch process, mark the set dead and free its slot.
    /// The caller holds the set's state lock.
    async fn stop_locked(&self, ts: &Arc<TesterSet>, st: &mut RunState) {
        self.stop_only(st).await;
        st.dead = true;
        self.remove(ts);
    }

    /// Run the stop hook and kill a lingering launch process; the slot stays reserved.
    async fn stop_only(&self, st: &mut RunState) {
        if let Some(cmd) = &self.cfg.stop_cmd {
            tracing::info!("stopping server set");
            let mut c = shell(cmd);
            c.envs(st.env.iter().map(|(k, v)| (k, v)))
                .stdin(std::process::Stdio::null())
                .stdout(std::process::Stdio::null())
                .kill_on_drop(true);
            if let Ok(mut ch) = c.spawn() {
                if tokio::time::timeout(Duration::from_secs(60), ch.wait()).await.is_err() {
                    let _ = ch.kill().await;
                }
            }
        }
        if let Some(mut ch) = st.child.take() {
            let _ = ch.kill().await;
        }
        st.running = false;
    }

    async fn release(self: Arc<Self>, ts: Arc<TesterSet>) {
        self.release_ref(&ts).await;
    }

    /// Drop one reference; when it was the last, start the idle-stop clock.
    async fn release_ref(self: &Arc<Self>, ts: &Arc<TesterSet>) {
        let gen = {
            let mut st = ts.state.lock().await;
            st.refs = st.refs.saturating_sub(1);
            if st.refs > 0 {
                return;
            }
            st.gen += 1;
            st.gen
        };
        let (me, ts) = (self.clone(), ts.clone());
        tokio::spawn(async move {
            tokio::time::sleep(me.cfg.idle_stop).await;
            let mut st = ts.state.lock().await;
            if st.refs == 0 && st.gen == gen && !st.dead {
                me.stop_locked(&ts, &mut st).await;
            }
        });
    }

    pub async fn shutdown_all(&self) {
        // The flag goes up before the snapshot; `acquire` checks it under the same lock that
        // guards the map, so a set is either in the snapshot or never created.
        self.stopping.store(true, Ordering::SeqCst);
        let all: Vec<Arc<TesterSet>> = self.inner.lock().unwrap().by_tester.values().cloned().collect();
        for ts in all {
            // waits for a start that is still in progress, then stops what it started
            let mut st = ts.state.lock().await;
            if st.dead {
                continue;
            }
            if st.running {
                self.stop_locked(&ts, &mut st).await;
            } else {
                st.dead = true;
                self.remove(&ts);
            }
        }
    }
}

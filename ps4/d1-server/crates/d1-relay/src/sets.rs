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
//!
//! Liveness: the hook may be a detached starter, so the relay cannot see the servers die. While a
//! managed set runs (and only when there is a `--launch-cmd`), a watcher probes
//! `D1R_LAB_ADDR:<ready_port>` and, once it has answered, `D1R_LAB_ADDR:<host_port>` by TCP connect.
//! `check_failures` failed checks in a row (`check_gap` apart) end the tester's sessions with close
//! code 4002, stop the set and free the slot. `acquire` probes a running set only when it has no open
//! session (the watcher judges sets with open sessions); a set being stopped is marked `dying` and
//! waited for.

use crate::keys::Account;
use crate::mux::{End, Targets};
use crate::ports::Allowlist;
use std::sync::atomic::{AtomicBool, Ordering};
use std::collections::HashMap;
use std::net::IpAddr;
use std::path::PathBuf;
use std::sync::{Arc, Mutex, OnceLock};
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
    /// The activity host's port. It is only expected to answer once it has answered at least once
    /// since the set started (see `Manager::check_set`).
    pub host_port: u16,
    /// How often a running set is checked (liveness, see the module docs).
    pub check_interval: Duration,
    /// Wait before re-checking after a failed check.
    pub check_gap: Duration,
    /// Failed checks in a row after which the set counts as dead.
    pub check_failures: u32,
    /// Test hook: pause this long after a failed probe before acting on it (default zero).
    pub check_fail_delay: Duration,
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
            host_port: 4110,
            check_interval: Duration::from_secs(15),
            check_gap: Duration::from_secs(3),
            check_failures: 3,
            check_fail_delay: Duration::ZERO,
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

/// How long a probe waits for a TCP connect.
const PROBE_TIMEOUT: Duration = Duration::from_secs(2);
/// How long ending a tester's sessions is waited for.
pub const END_WAIT: Duration = Duration::from_secs(10);

/// What the set manager needs from the session registry: ending a tester's live sessions.
pub trait SessionEnder: Send + Sync {
    /// Ask every live session of `tester` to end with `why`; returns their ids.
    fn end(&self, tester: &str, why: End) -> Vec<u64>;
    /// How many of the sessions `ids` are still live.
    fn live(&self, tester: &str, ids: &[u64]) -> usize;
}

/// End the tester's sessions and wait (up to `END_WAIT`) until those sessions are gone; sessions
/// that arrive later are not waited for. Never call it holding a set's state lock: a session
/// releasing its lease needs that lock to finish. Returns how many sessions were ended.
pub async fn end_and_wait(e: &dyn SessionEnder, tester: &str, why: End) -> usize {
    let ids = e.end(tester, why);
    if !ids.is_empty() {
        let deadline = tokio::time::Instant::now() + END_WAIT;
        while e.live(tester, &ids) > 0 && tokio::time::Instant::now() < deadline {
            tokio::time::sleep(Duration::from_millis(20)).await;
        }
    }
    ids.len()
}

/// How the server obtains a set for a tester.
pub enum Sets {
    /// A fixed target, nothing launched (tests, or servers managed by hand).
    Static { slot: u32, targets: Targets },
    Managed(Arc<Manager>),
}

impl Sets {
    pub async fn acquire(
        &self,
        tester: &str,
        account: Option<&Account>,
        session: &str,
        set_session: &str,
        activity: Option<u16>,
    ) -> Result<Lease, String> {
        match self {
            Sets::Static { slot, targets } => Ok(Lease {
                slot: *slot,
                targets: targets.clone(),
                log_session: session.to_string(),
                release: None,
            }),
            Sets::Managed(m) => m.acquire(tester, account, session, set_session, activity).await,
        }
    }

    /// Like `acquire`, but the work runs in its own task, so cancelling the caller cannot abandon
    /// a half-started set (shutdown would then not know to stop it).
    pub fn acquire_detached(
        &self,
        tester: &str,
        account: Option<&Account>,
        session: &str,
        set_session: &str,
        activity: Option<u16>,
    ) -> tokio::task::JoinHandle<Result<Lease, String>> {
        let (tester, session, set_session) = (
            tester.to_string(),
            session.to_string(),
            set_session.to_string(),
        );
        let account = account.cloned();
        match self {
            Sets::Static { slot, targets } => {
                let l = Lease {
                    slot: *slot,
                    targets: targets.clone(),
                    log_session: session.clone(),
                    release: None,
                };
                tokio::spawn(async move { Ok(l) })
            }
            Sets::Managed(m) => {
                let m = m.clone();
                tokio::spawn(async move {
                    m.acquire(&tester, account.as_ref(), &session, &set_session, activity)
                        .await
                })
            }
        }
    }

    /// Staff end: end the tester's sessions with `why`, wait for them, stop their set and free the
    /// slot. Returns (sessions ended, a set was stopped). While it runs the set is marked dying, so
    /// no new session can use it.
    pub async fn end_tester(&self, tester: &str, ender: &dyn SessionEnder, why: End) -> (usize, bool) {
        match self {
            Sets::Static { .. } => (end_and_wait(ender, tester, why).await, false),
            Sets::Managed(m) => m.end_tester(tester, ender, why).await,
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
    /// The session whose `D1R_LOG_DIR` this set writes to: the session that started the set. It is
    /// the lease's own session for a fresh set and an earlier one for a reused set.
    pub log_session: String,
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
    /// Counts starts of this slot's set; a watcher only acts on the start it was spawned for.
    start_gen: u64,
    /// The watcher has judged the set dead and is ending its sessions; nobody may use it.
    dying: bool,
    /// The activity host has answered since this start.
    host_seen: bool,
    env: Vec<(String, String)>,
    child: Option<Child>,
    /// The session name the running set was started for (D1R_SESSION).
    set_session: String,
    /// The account the running set was started for, as `account|name|start` (D1R_ACCOUNT, D1R_NPID,
    /// D1R_START), so a rename or a new start also restarts it; None without an account.
    set_account: Option<String>,
    /// The activity the running set was started for (D1R_ACTIVITY); a different one restarts it.
    set_activity: Option<u16>,
    /// The session id whose folder the running set logs to (the session that started it).
    log_session: String,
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
    ender: OnceLock<Arc<dyn SessionEnder>>,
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
        Ok(Arc::new(Manager { stopping: AtomicBool::new(false), cfg, inner: Mutex::new(Inner { by_tester: HashMap::new(), used }), ender: OnceLock::new() }))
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
        account: Option<&Account>,
        session: &str,
        set_session: &str,
        activity: Option<u16>,
    ) -> Result<Lease, String> {
        let busy_deadline = tokio::time::Instant::now() + self.cfg.busy_wait;
        let want_account = account.map(|a| {
            format!(
                "{}|{}|{}",
                a.account,
                a.name,
                a.start.as_deref().unwrap_or("")
            )
        });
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
                            start_gen: 0,
                            dying: false,
                            host_seen: false,
                            env: Vec::new(),
                            child: None,
                            set_session: String::new(),
                            set_account: None,
                            set_activity: None,
                            log_session: String::new(),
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
            // A set the watcher is about to stop: wait for it without the lock (like a session switch).
            if st.dying {
                if tokio::time::Instant::now() >= busy_deadline {
                    return Err("session busy".into());
                }
                drop(st);
                tokio::time::sleep(Duration::from_millis(50)).await;
                continue;
            }
            // A detached starter exits 0, so the servers can die unnoticed. With no open session the
            // set is probed once here; with open sessions only the watcher judges it.
            if st.running && st.refs == 0 && st.set_session == set_session && self.cfg.launch_cmd.is_some() {
                match self.check_set(lab, st.host_seen).await {
                    Ok(seen) => st.host_seen = seen,
                    Err(port) => {
                        tracing::warn!(tester = %ts.tester, port, "server set not answering; restarting set");
                        self.stop_locked(&ts, &mut st).await;
                        continue;
                    }
                }
            }
            // A set whose hook left `no-reuse` in its log folder is not reused once its sessions are gone:
            // what it was started as no longer matches the request (a pick the hook held back, since played).
            let marked = st.running && st.refs == 0 && no_reuse_marked(&st.env);
            if marked {
                tracing::info!(tester = %ts.tester, slot = ts.slot, "the set is marked no-reuse; restarting set");
            }
            if st.running && (marked || st.set_session != set_session || st.set_account != want_account || st.set_activity != activity)
            {
                // the tester switched session, account or activity: the old set goes, a new one starts in the same slot
                if st.refs > 0 {
                    // the old sessions may still be closing: wait, without holding the lock they need
                    if tokio::time::Instant::now() >= busy_deadline {
                        return Err("session busy".into());
                    }
                    drop(st);
                    tokio::time::sleep(Duration::from_millis(50)).await;
                    continue;
                }
                tracing::info!(tester = %ts.tester, slot = ts.slot, from = %st.set_session, to = %set_session, "session, account or activity changed; restarting set");
                self.stop_only(&mut st).await;
            }
            if !st.running {
                let env = hook_env(
                    &self.cfg,
                    &ts.tester,
                    account,
                    ts.slot,
                    set_session,
                    session,
                    lab,
                    lp,
                    activity,
                );
                st.env = env;
                st.set_session = set_session.to_string();
                st.set_account = want_account.clone();
                st.set_activity = activity;
                st.log_session = session.to_string();
                tracing::info!(tester = %ts.tester, slot = ts.slot, "starting server set");
                match self.start(&mut st, lab).await {
                    Ok(()) => {
                        st.running = true;
                        st.start_gen += 1;
                        st.host_seen = false;
                        if self.cfg.launch_cmd.is_some() {
                            tokio::spawn(self.clone().watch(ts.clone(), st.start_gen));
                        }
                    }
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
                log_session: st.log_session.clone(),
                release: Some((self.clone(), ts.clone())),
            });
        }
    }

    /// Where the registry that can end sessions is plugged in (done by `ServerState::new`).
    pub fn set_ender(&self, e: Arc<dyn SessionEnder>) {
        let _ = self.ender.set(e);
    }

    async fn end_sessions(&self, tester: &str, why: End) -> usize {
        match self.ender.get() {
            Some(e) => end_and_wait(e.as_ref(), tester, why).await,
            None => 0,
        }
    }

    /// One liveness check: the ready port must answer; the host port must answer once it has been
    /// seen. Ok carries the new "seen"; Err the port that failed.
    async fn check_set(&self, lab: IpAddr, seen: bool) -> Result<bool, u16> {
        let up = |port: u16| async move {
            matches!(
                tokio::time::timeout(PROBE_TIMEOUT, tokio::net::TcpStream::connect((lab, port))).await,
                Ok(Ok(_))
            )
        };
        if !up(self.cfg.ready_port).await {
            return Err(self.cfg.ready_port);
        }
        let host = up(self.cfg.host_port).await;
        if seen && !host {
            return Err(self.cfg.host_port);
        }
        Ok(seen || host)
    }

    /// The host-seen flag, if the start `gen` is still the running one and nobody is stopping it.
    async fn current(&self, ts: &Arc<TesterSet>, gen: u64) -> Option<bool> {
        let st = ts.state.lock().await;
        (!st.dead && st.running && !st.dying && st.start_gen == gen).then_some(st.host_seen)
    }

    /// Watches one start of a set; ends when that start is gone. The lock is held only to read or
    /// change the state, never while probing or while sessions end, and the start is re-checked
    /// after every probe before its result is acted on.
    async fn watch(self: Arc<Self>, ts: Arc<TesterSet>, gen: u64) {
        let lab = ts.addrs.0;
        let limit = self.cfg.check_failures.max(1);
        loop {
            tokio::time::sleep(self.cfg.check_interval).await;
            let Some(mut seen) = self.current(&ts, gen).await else { return };
            let mut fails = 0;
            let mut port = 0;
            loop {
                let r = self.check_set(lab, seen).await;
                if r.is_err() && !self.cfg.check_fail_delay.is_zero() {
                    tokio::time::sleep(self.cfg.check_fail_delay).await; // test hook
                }
                if self.current(&ts, gen).await.is_none() {
                    return; // restarted, stopped or being stopped by someone else
                }
                match r {
                    Ok(s) => {
                        seen = s;
                        fails = 0;
                        break;
                    }
                    Err(p) => {
                        fails += 1;
                        port = p;
                        if fails >= limit {
                            break;
                        }
                        tokio::time::sleep(self.cfg.check_gap).await;
                    }
                }
            }
            if fails == 0 {
                let mut st = ts.state.lock().await;
                if st.dead || !st.running || st.dying || st.start_gen != gen {
                    return;
                }
                st.host_seen = seen;
                continue;
            }
            // dead: mark it so no new session can take it, end the sessions, then stop it
            {
                let mut st = ts.state.lock().await;
                if st.dead || !st.running || st.dying || st.start_gen != gen {
                    return;
                }
                st.dying = true;
            }
            tracing::warn!(tester = %ts.tester, port, "server set stopped answering; stopping it");
            self.end_sessions(&ts.tester, End::Dead).await;
            let mut st = ts.state.lock().await;
            if !st.dead && st.running && st.start_gen == gen {
                self.stop_locked(&ts, &mut st).await;
            }
            return;
        }
    }

    /// Staff end (see `Sets::end_tester`). The set is marked dying before its sessions are ended, so
    /// no session can arrive between ending them and stopping the set.
    pub async fn end_tester(&self, tester: &str, ender: &dyn SessionEnder, why: End) -> (usize, bool) {
        let ts = self.inner.lock().unwrap().by_tester.get(tester).cloned();
        if let Some(ts) = &ts {
            let mut st = ts.state.lock().await;
            if !st.dead {
                st.dying = true;
            }
        }
        let n = end_and_wait(ender, tester, why).await;
        let Some(ts) = ts else { return (n, false) };
        let mut st = ts.state.lock().await;
        if st.dead {
            return (n, false);
        }
        if st.running {
            self.stop_locked(&ts, &mut st).await;
        } else {
            st.dead = true;
            self.remove(&ts);
        }
        (n, true)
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

/// The hook environment for a set start. `D1R_ACTIVITY` is always set (empty without one). A key with an account adds `D1R_NPID`, `D1R_ACCOUNT` and
/// `D1R_START` (empty for the lab account) and keys the store by account; without one those three
/// are absent and the store is keyed by tester.
#[allow(clippy::too_many_arguments)]
/// Whether the set's hook marked it not to be reused: a file `no-reuse` in its `D1R_LOG_DIR`.
fn no_reuse_marked(env: &[(String, String)]) -> bool {
    env.iter()
        .find(|(k, _)| k == "D1R_LOG_DIR")
        .is_some_and(|(_, d)| std::path::Path::new(d).join("no-reuse").exists())
}

fn hook_env(
    cfg: &SetConfig,
    tester: &str,
    account: Option<&Account>,
    slot: u32,
    set_session: &str,
    log_session: &str,
    lab: IpAddr,
    lp: IpAddr,
    activity: Option<u16>,
) -> Vec<(String, String)> {
    let mut env = vec![
        ("D1R_SESSION".to_string(), set_session.to_string()),
        ("D1R_SLOT".to_string(), slot.to_string()),
        ("D1R_TESTER".to_string(), tester.to_string()),
        ("D1R_LAB_ADDR".to_string(), lab.to_string()),
        ("D1R_LOOP_ADDR".to_string(), lp.to_string()),
        // always present: the chosen activity index, or empty
        ("D1R_ACTIVITY".to_string(), activity.map(|a| a.to_string()).unwrap_or_default()),
    ];
    if let Some(a) = account {
        env.push(("D1R_NPID".to_string(), a.name.clone()));
        env.push(("D1R_ACCOUNT".to_string(), a.account.clone()));
        env.push(("D1R_START".to_string(), a.start.clone().unwrap_or_default()));
    }
    let store_leaf = account.map_or(tester, |a| a.account.as_str());
    env.push((
        "D1R_STORE_DIR".to_string(),
        cfg.store_root
            .join(store_leaf)
            .to_string_lossy()
            .into_owned(),
    ));
    env.push((
        "D1R_LOG_DIR".to_string(),
        cfg.log_root
            .join(tester)
            .join(log_session)
            .to_string_lossy()
            .into_owned(),
    ));
    env
}

#[cfg(test)]
mod env_tests {
    use super::*;

    fn get<'a>(env: &'a [(String, String)], k: &str) -> Option<&'a str> {
        env.iter().find(|(n, _)| n == k).map(|(_, v)| v.as_str())
    }

    fn cfg() -> SetConfig {
        SetConfig {
            store_root: PathBuf::from("store"),
            ..SetConfig::default()
        }
    }

    #[test]
    fn env_for_account_key() {
        let a = Account {
            account: "a8c1925cfb72e".into(),
            name: "Some_Name".into(),
            start: Some("geared".into()),
        };
        let ip: IpAddr = "127.0.0.2".parse().unwrap();
        let env = hook_env(&cfg(), "alice", Some(&a), 3, "orbit", "s1", ip, ip, None);
        assert_eq!(get(&env, "D1R_NPID"), Some("Some_Name"));
        assert_eq!(get(&env, "D1R_ACCOUNT"), Some("a8c1925cfb72e"));
        assert_eq!(get(&env, "D1R_START"), Some("geared"));
        assert_eq!(get(&env, "D1R_TESTER"), Some("alice"));
        assert_eq!(
            get(&env, "D1R_STORE_DIR").map(PathBuf::from),
            Some(PathBuf::from("store").join("a8c1925cfb72e"))
        );
        let lab = Account {
            account: "a00000000d1ab".into(),
            name: "D1Lab".into(),
            start: None,
        };
        let env = hook_env(&cfg(), "lab", Some(&lab), 1, "orbit", "s1", ip, ip, None);
        assert_eq!(get(&env, "D1R_START"), Some(""));
    }

    #[test]
    fn env_carries_the_activity_or_an_empty_string() {
        let ip: IpAddr = "127.0.0.2".parse().unwrap();
        let env = hook_env(&cfg(), "alice", None, 3, "mission1", "s1", ip, ip, Some(164));
        assert_eq!(get(&env, "D1R_ACTIVITY"), Some("164"));
        let env = hook_env(&cfg(), "alice", None, 3, "mission1", "s1", ip, ip, None);
        assert_eq!(get(&env, "D1R_ACTIVITY"), Some(""));
    }

    #[test]
    fn env_for_account_less_key_unchanged() {
        let ip: IpAddr = "127.0.0.2".parse().unwrap();
        let env = hook_env(&cfg(), "alice", None, 3, "orbit", "s1", ip, ip, None);
        for k in ["D1R_NPID", "D1R_ACCOUNT", "D1R_START"] {
            assert_eq!(get(&env, k), None, "{k}");
        }
        assert_eq!(get(&env, "D1R_TESTER"), Some("alice"));
        assert_eq!(
            get(&env, "D1R_STORE_DIR").map(PathBuf::from),
            Some(PathBuf::from("store").join("alice"))
        );
        assert_eq!(get(&env, "D1R_SLOT"), Some("3"));
    }
}

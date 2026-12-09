// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
use clap::{Parser, Subcommand};
use d1_relay::client::{self, ClientConfig, ClientEvent};
use d1_relay::keys::KeyStore;
use d1_relay::ports::Allowlist;
use d1_relay::server::{self, ServerLimits, ServerState};
use d1_relay::sets::{Manager, SetConfig, Sets};
use std::net::IpAddr;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;

#[derive(Parser)]
#[command(name = "d1-relay", about = "Relay the game's local ports to a hosted per-tester server set")]
struct Cli {
    #[command(subcommand)]
    mode: Mode,
}

#[derive(Subcommand)]
enum Mode {
    /// Listen on the game's local ports and relay them to a relay server.
    Client {
        /// ws:// or wss:// URL of the relay, e.g. wss://host/relay/v1
        #[arg(long)]
        url: String,
        /// File holding the tester key (or set D1_RELAY_KEY).
        #[arg(long)]
        key_file: Option<PathBuf>,
        #[arg(long)]
        install_id: String,
        #[arg(long)]
        release: String,
        /// orbit, mission1 or tower
        #[arg(long)]
        session: String,
        #[arg(long, default_value = env!("CARGO_PKG_VERSION"))]
        launcher_version: String,
        #[arg(long, default_value = "10.77.0.2")]
        lab_addr: IpAddr,
        #[arg(long, default_value = "127.0.0.1")]
        loop_addr: IpAddr,
        /// JSON allowlist override (tests).
        #[arg(long)]
        ports: Option<PathBuf>,
        /// Added to every local listen port (tests).
        #[arg(long, default_value_t = 0)]
        port_offset: u16,
        /// Added to every role 0 port below 1024 (Linux under Wine/Proton refuses those ports to ordinary programs).
        #[arg(long, default_value_t = 0)]
        low_port_offset: u16,
        /// Bind only these TCP ports (and no UDP port) on the loopback address. Default: all of them.
        #[arg(long, value_delimiter = ',')]
        loop_ports: Option<Vec<u16>>,
        /// Ask the server for this activity (56578 activity index); only with --session mission1.
        #[arg(long)]
        activity: Option<u16>,
    },
    /// Accept relay sessions and connect them to each tester's server set.
    Server {
        #[arg(long, default_value = "127.0.0.1:7000")]
        listen: std::net::SocketAddr,
        #[arg(long)]
        keys: PathBuf,
        #[arg(long)]
        ports: Option<PathBuf>,
        #[arg(long, default_value_t = 4)]
        max_sets: usize,
        /// Concurrent connections.
        #[arg(long, default_value_t = 64)]
        max_conns: usize,
        #[arg(long, default_value_t = 2)]
        max_sessions_per_tester: usize,
        /// Seconds a session switch waits for the tester's old sessions before "session busy".
        #[arg(long, default_value_t = 15)]
        busy_wait: u64,
        /// An address no slot uses; allowlisted TCP ports must not answer there.
        #[arg(long, default_value = "127.77.255.254")]
        sentinel_addr: IpAddr,
        /// Shell command that starts a tester's server set (env D1R_*).
        #[arg(long)]
        launch_cmd: Option<String>,
        #[arg(long)]
        stop_cmd: Option<String>,
        #[arg(long, default_value = "store")]
        store_root: PathBuf,
        #[arg(long, default_value = "logs")]
        log_root: PathBuf,
        /// Seconds to wait for D1R_LAB_ADDR:443 after launch.
        #[arg(long, default_value_t = 120)]
        ready_timeout: u64,
        /// Seconds after a tester's last session before their set is stopped.
        #[arg(long, default_value_t = 600)]
        idle_stop: u64,
        /// Lab address per slot; {slot} is replaced by 1..=max-sets.
        #[arg(long, default_value = "127.77.{slot}.2")]
        addr_template: String,
        /// Loopback address per slot.
        #[arg(long, default_value = "127.77.{slot}.1")]
        loop_template: String,
        /// Added to the port when connecting to a set (tests).
        #[arg(long, default_value_t = 0)]
        target_port_offset: u16,
        /// Loopback address for the staff admin routes (POST /admin/end); off when unset.
        #[arg(long)]
        admin_listen: Option<std::net::SocketAddr>,
        /// File with the admin bearer token (one line, at least 32 characters); required with
        /// `--admin-listen`, read once at start.
        #[arg(long)]
        admin_token_file: Option<PathBuf>,
        /// Folder (made by the operator) that gets one small file per session start, named by the
        /// session id, saying which log session's folder that session's set writes to.
        #[arg(long)]
        session_map: Option<PathBuf>,
        /// Text file of the activity indexes testers may ask for (one per line, `#` comments);
        /// or set D1R_ACTIVITIES. Read once at start. Without it every activity request is refused.
        #[arg(long)]
        activities: Option<PathBuf>,
    },
}

fn load_ports(p: &Option<PathBuf>) -> anyhow::Result<Allowlist> {
    match p {
        Some(p) => Allowlist::from_file(p),
        None => Ok(Allowlist::standard()),
    }
}

fn main() {
    tracing_subscriber::fmt()
        .with_writer(std::io::stderr)
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| tracing_subscriber::EnvFilter::new("info")),
        )
        .init();
    let cli = Cli::parse();
    let rt = tokio::runtime::Builder::new_multi_thread().enable_all().build().unwrap();
    let code = match rt.block_on(real_main(cli)) {
        Ok(c) => c,
        Err(e) => {
            eprintln!("d1-relay: {e:#}");
            1
        }
    };
    std::process::exit(code);
}

async fn real_main(cli: Cli) -> anyhow::Result<i32> {
    match cli.mode {
        Mode::Client {
            url, key_file, install_id, release, session, launcher_version, lab_addr, loop_addr, ports, port_offset, low_port_offset, loop_ports, activity,
        } => {
            let allow = load_ports(&ports)?;
            let key = match (key_file, std::env::var("D1_RELAY_KEY")) {
                (Some(p), _) => std::fs::read_to_string(p)?,
                (None, Ok(k)) => k,
                (None, Err(_)) => anyhow::bail!("need --key-file or D1_RELAY_KEY"),
            };
            let cfg = ClientConfig {
                url,
                key: key.trim().to_string(),
                install_id,
                release,
                launcher_version,
                session_name: session,
                busy_retry: Duration::from_secs(60),
                lab_addr,
                loop_addr,
                ports: Arc::new(allow),
                port_offset,
                low_port_offset,
                loop_ports,
                activity,
            };
            let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel();
            tokio::spawn(async move {
                while let Some(ev) = rx.recv().await {
                    match ev {
                        ClientEvent::Ready { session, slot } => {
                            println!("d1-relay: ready session={session} slot={slot}")
                        }
                        ClientEvent::Reconnecting => println!("d1-relay: reconnecting"),
                    }
                }
            });
            tokio::select! {
                e = client::run(cfg, tx) => {
                    // let the event task print anything queued before the exit line
                    tokio::time::sleep(Duration::from_millis(50)).await;
                    if matches!(e.exit_code(), 3 | 4) {
                        println!("{e}");
                    } else {
                        eprintln!("{e}");
                    }
                    Ok(e.exit_code())
                }
                _ = tokio::signal::ctrl_c() => Ok(0),
            }
        }
        Mode::Server {
            listen, keys, ports, max_sets, max_conns, max_sessions_per_tester, busy_wait, sentinel_addr, launch_cmd, stop_cmd, store_root, log_root, ready_timeout,
            idle_stop, addr_template, loop_template, target_port_offset, admin_listen, admin_token_file,
            session_map, activities,
        } => {
            let admin_cfg = match (admin_listen, admin_token_file) {
                (None, None) => None,
                (Some(a), Some(f)) => {
                    server::check_admin_addr(a).map_err(anyhow::Error::msg)?;
                    Some((a, server::read_admin_token(&f).map_err(anyhow::Error::msg)?))
                }
                _ => anyhow::bail!("--admin-listen and --admin-token-file must be given together"),
            };
            for t in [&addr_template, &loop_template] {
                if !t.contains("{slot}") {
                    anyhow::bail!("address template {t:?} must contain {{slot}} so sets cannot share an address");
                }
            }
            let ports = Arc::new(load_ports(&ports)?);
            if let Err(e) = d1_relay::sets::check_exposure(&ports, sentinel_addr).await {
                anyhow::bail!("{e}");
            }
            let sets = Manager::new(SetConfig {
                busy_wait: Duration::from_secs(busy_wait),
                exposure: Some((ports.clone(), sentinel_addr)),
                max_sets,
                launch_cmd,
                stop_cmd,
                store_root,
                log_root,
                ready_timeout: Duration::from_secs(ready_timeout),
                idle_stop: Duration::from_secs(idle_stop),
                lab_template: addr_template,
                loop_template,
                ready_port: 443,
                target_port_offset,
                host_port: 4110,
                check_interval: Duration::from_secs(15),
                check_gap: Duration::from_secs(3),
                check_failures: 3,
                check_fail_delay: Duration::ZERO,
            })
            .map_err(anyhow::Error::msg)?;
            let mut state = ServerState::new(
                KeyStore::open(keys)?,
                ports,
                Sets::Managed(sets),
                ServerLimits { max_conns, max_sessions_per_tester, ..ServerLimits::default() },
            );
            if let Some(dir) = session_map {
                if !dir.is_dir() {
                    tracing::warn!("--session-map folder does not exist; session maps will not be written until it does");
                }
                state = state.with_session_map(dir);
            }
            let activities = activities.or_else(|| std::env::var_os("D1R_ACTIVITIES").filter(|v| !v.is_empty()).map(PathBuf::from));
            if let Some(f) = activities {
                let text = std::fs::read_to_string(&f).map_err(|e| anyhow::anyhow!("activities file: {e}"))?;
                let set = server::parse_activities(&text).map_err(anyhow::Error::msg)?;
                tracing::info!(count = set.len(), "activities offered");
                state = state.with_activities(set);
            }
            let state = Arc::new(state);
            let listener = tokio::net::TcpListener::bind(listen).await?;
            let admin = match admin_cfg {
                Some((a, token)) => {
                    let l = tokio::net::TcpListener::bind(a).await?;
                    tracing::info!("d1-relay admin listening on {a}");
                    let st = state.clone();
                    Some(tokio::spawn(async move {
                        if let Err(e) = server::serve_admin(l, st, token, std::future::pending()).await {
                            tracing::warn!("admin listener ended: {e}");
                        }
                    }))
                }
                None => None,
            };
            tracing::info!("d1-relay server listening on {listen}");
            server::serve(listener, state, shutdown_signal()).await?;
            if let Some(a) = admin {
                a.abort();
            }
            Ok(0)
        }
    }
}

/// Ctrl-C everywhere, and SIGTERM on unix, so running sets are stopped on the way out.
async fn shutdown_signal() {
    #[cfg(unix)]
    {
        use tokio::signal::unix::{signal, SignalKind};
        match signal(SignalKind::terminate()) {
            Ok(mut term) => {
                tokio::select! {
                    _ = tokio::signal::ctrl_c() => {}
                    _ = term.recv() => {}
                }
            }
            Err(_) => {
                let _ = tokio::signal::ctrl_c().await;
            }
        }
    }
    #[cfg(not(unix))]
    {
        let _ = tokio::signal::ctrl_c().await;
    }
}

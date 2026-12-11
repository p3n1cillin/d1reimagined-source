// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later

//! `D1_DISCORD_STATUS_FILE=<path>`: a small JSON file saying what the player is doing, for the
//! emulator's Discord presence. Unset or empty: off, no file and no work. The responder writes the
//! same file for sign-on and orbit (`d1-responder/src/discord_status.rs`: the writer is duplicated,
//! the two crates share no library). The fork reads exactly these keys.
//!
//! The host writes it when it serves an activity: a story mission gives its display name, the Tower
//! its own wording, anything else its display name with the logo. Names are the manifest's, from
//! `ps4/fixtures/56578/worlds/activities.tsv` (`D1_AH_WORLDS`); without that table the generic
//! label "In an activity" is used. The file is written on change only, at most once a second, via
//! `<path>.tmp` renamed over `<path>`; a change held back by that limit is written by a short
//! background timer, so the latest state reaches the file within about a second. When the client
//! leaves the activity the orbit status is written again. A failed write is logged once and never touches serving.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use serde_json::json;

/// The most often the file is rewritten.
pub const MIN_INTERVAL: Duration = Duration::from_secs(1);

/// What the player is doing, as the file shows it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Presence {
    pub details: String,
    pub state: String,
    pub large_image: &'static str,
}

/// The file's contents for `p`, begun at `start` (unix seconds), updated at `updated_ms`.
pub fn render(p: &Presence, start: u64, updated_ms: u64) -> String {
    json!({
        "details": p.details,
        "state": p.state,
        "large_image": p.large_image,
        "large_text": "Project Tiger",
        "small_image": "logo",
        "small_text": "Project Tiger tester build",
        "start": start,
        "updated": updated_ms,
    })
    .to_string()
}

/// Write `text` to `<path>.<pid>.tmp` (each process its own temp file: the responder and the host
/// share the path), then rename it over `path`. A failed rename removes our temp file. A reader
/// holding the file open (a sharing violation, or access denied on Windows) is an error like any
/// other: the writer keeps the change and tries again.
pub fn write_atomic(path: &Path, text: &str) -> std::io::Result<()> {
    let mut tmp = path.as_os_str().to_owned();
    tmp.push(format!(".{}.tmp", std::process::id()));
    let tmp = PathBuf::from(tmp);
    std::fs::write(&tmp, text.as_bytes())?;
    std::fs::rename(&tmp, path).inspect_err(|_| {
        let _ = std::fs::remove_file(&tmp);
    })
}

/// Tries per change (one a second from the timer) before giving up until the next change.
pub const MAX_ATTEMPTS: u32 = 5;

fn unix_now() -> (u64, u64) {
    let d = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default();
    (d.as_secs(), d.as_millis() as u64)
}

/// The throttled, change-only writer.
pub struct Writer {
    path: PathBuf,
    current: Option<Presence>,
    start: u64,
    last_write: Option<Instant>,
    pending: bool,
    warned: bool,
    /// A background timer is waiting to write a held change.
    timer: bool,
    /// Failed tries of the change being written.
    attempts: u32,
    /// The instance generation that last announced an activity (see [`announce_activity`]).
    owner: Option<u64>,
}

impl Writer {
    pub fn new(path: PathBuf) -> Self {
        Self { path, current: None, start: 0, last_write: None, pending: false, warned: false, timer: false, attempts: 0, owner: None }
    }

    /// Show `p`. Nothing happens when it is what is already shown. A change inside
    /// [`MIN_INTERVAL`] of the last write is held; the return value is how long until it may be
    /// written, when the caller must arrange a `flush` then (`set_shared` does).
    pub fn set(&mut self, p: Presence, now: Instant) -> Option<Duration> {
        if self.current.as_ref() != Some(&p) {
            self.start = unix_now().0;
            self.current = Some(p);
            self.pending = true;
            self.attempts = 0;
        }
        self.flush(now)
    }

    /// Write a held change when the interval allows; else say how long to wait.
    pub fn flush(&mut self, now: Instant) -> Option<Duration> {
        if !self.pending {
            return None;
        }
        if let Some(t) = self.last_write {
            let since = now.duration_since(t);
            if since < MIN_INTERVAL {
                return Some(MIN_INTERVAL - since);
            }
        }
        let Some(p) = &self.current else { return None };
        self.last_write = Some(now);
        let text = render(p, self.start, unix_now().1);
        match write_atomic(&self.path, &text) {
            Ok(()) => {
                self.pending = false;
                self.attempts = 0;
                None
            }
            Err(e) => {
                if !self.warned {
                    self.warned = true;
                    tracing::warn!("D1_DISCORD_STATUS_FILE {}: {e} (retried; serving is unaffected)", self.path.display());
                }
                // Keep the change: the next set or flush, or the timer, tries again.
                self.attempts += 1;
                if self.attempts >= MAX_ATTEMPTS {
                    self.pending = false;
                    self.attempts = 0;
                    None
                } else {
                    Some(MIN_INTERVAL)
                }
            }
        }
    }
}

/// Set `p` on the shared writer; a held change is written by a short-lived background thread once
/// the second is up, so the latest state always reaches the file within about [`MIN_INTERVAL`].
pub fn set_shared(w: &'static Mutex<Writer>, p: Presence) {
    let Ok(g) = w.lock() else { return };
    apply(w, g, p);
}

fn apply(w: &'static Mutex<Writer>, mut g: std::sync::MutexGuard<'static, Writer>, p: Presence) {
    let wait = g.set(p, Instant::now());
    if let (Some(d), false) = (wait, g.timer) {
        g.timer = true;
        drop(g);
        std::thread::spawn(move || {
            let mut d = d;
            loop {
                std::thread::sleep(d + Duration::from_millis(5));
                let Ok(mut g) = w.lock() else { return };
                match g.flush(Instant::now()) {
                    Some(again) => d = again,
                    None => {
                        g.timer = false;
                        return;
                    }
                }
            }
        });
    }
}

/// The wording for an activity of `kind` (the manifest's type) named `name`.
pub fn presence_for(name: &str, kind: &str) -> Presence {
    match kind {
        "ACTIVITY_TYPE_SOCIAL" => Presence {
            details: "The Tower".into(),
            state: "Social space \u{b7} The Last City".into(),
            large_image: "tower",
        },
        // The destination's English name is in no committed table (activities.tsv has the
        // activity's name and type only), so the state names the kind alone.
        "ACTIVITY_TYPE_STORY" | "STORY_CINEMATIC" => Presence {
            details: name.to_string(),
            state: "Story mission".into(),
            large_image: "mission",
        },
        _ => Presence { details: name.to_string(), state: "In an activity".into(), large_image: "logo" },
    }
}

/// `activities.tsv`: activity index -> (name, type). Header and `#` lines are skipped.
pub fn parse_activities(tsv: &str) -> HashMap<u16, (String, String)> {
    let mut out = HashMap::new();
    for line in tsv.lines().filter(|l| !l.starts_with('#')) {
        let f: Vec<&str> = line.split('\t').collect();
        if f.len() < 4 {
            continue;
        }
        if let Ok(i) = f[0].parse::<u16>() {
            out.insert(i, (f[2].to_string(), f[3].to_string()));
        }
    }
    out
}

struct Shared {
    writer: Mutex<Writer>,
    names: HashMap<u16, (String, String)>,
}

fn shared() -> Option<&'static Shared> {
    static S: OnceLock<Option<Shared>> = OnceLock::new();
    S.get_or_init(|| {
        let path = std::env::var("D1_DISCORD_STATUS_FILE").ok().filter(|p| !p.trim().is_empty())?;
        let names = std::env::var("D1_AH_WORLDS")
            .ok()
            .and_then(|d| std::fs::read_to_string(Path::new(&d).join("activities.tsv")).ok())
            .map(|t| parse_activities(&t))
            .unwrap_or_default();
        Some(Shared { writer: Mutex::new(Writer::new(PathBuf::from(path))), names })
    })
    .as_ref()
}

/// The host serves activity `index`: show it. Returns the generation to give to
/// [`announce_orbit`] when this instance's client leaves. A no-op (`None`) unless
/// `D1_DISCORD_STATUS_FILE` is set.
pub fn announce_activity(index: u16) -> Option<u64> {
    let s = shared()?;
    let p = presence_of(&s.names, index);
    Some(announce_to(&s.writer, p))
}

fn presence_of(names: &HashMap<u16, (String, String)>, index: u16) -> Presence {
    match names.get(&index) {
        Some((name, kind)) => presence_for(name, kind),
        None => Presence { details: "In an activity".into(), state: "In an activity".into(), large_image: "logo" },
    }
}

fn announce_to(w: &'static Mutex<Writer>, p: Presence) -> u64 {
    static GENERATION: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(1);
    let gen = GENERATION.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
    if let Ok(mut g) = w.lock() {
        g.owner = Some(gen);
        apply(w, g, p);
    }
    gen
}

fn orbit_for(w: &'static Mutex<Writer>, gen: u64) {
    let Ok(mut g) = w.lock() else { return };
    if g.owner != Some(gen) {
        return; // a later activity announced itself, or this leave was already handled
    }
    g.owner = None;
    apply(w, g, Presence { details: "In orbit".into(), state: "Choosing a destination".into(), large_image: "orbit" });
}

/// The client of the instance that announced generation `gen` left its activity (its peer leave or
/// a connectivity failure) and goes back to orbit, or to whatever it launches next. Ignored unless
/// that instance is still the one that last announced, so a late leave from an old instance does
/// not overwrite a newer activity. A no-op unless the knob is set.
pub fn announce_orbit(gen: u64) {
    if let Some(s) = shared() {
        orbit_for(&s.writer, gen);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const TSV: &str = "# GENERATED\nindex\thash\tname\ttype\tworld\n\
        0\t0x8ae8da69\tTower\tACTIVITY_TYPE_SOCIAL\tx\n\
        164\t0x6e0dae89\tA Guardian Rises\tACTIVITY_TYPE_STORY\ty\n\
        93\t0x1\tPatrol the Cosmodrome\tACTIVITY_TYPE_EXPLORE\tz\n";

    fn tmpdir(tag: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("d1-discord-{tag}-{}", std::process::id()));
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn mission_tower_and_other() {
        let names = parse_activities(TSV);
        let (n, k) = &names[&164];
        let m = presence_for(n, k);
        assert_eq!((m.details.as_str(), m.large_image), ("A Guardian Rises", "mission"));
        assert!(m.state.starts_with("Story mission"));
        let (n, k) = &names[&0];
        let t = presence_for(n, k);
        assert_eq!(t.details, "The Tower");
        assert_eq!(t.state, "Social space \u{b7} The Last City");
        assert_eq!(t.large_image, "tower");
        let (n, k) = &names[&93];
        let o = presence_for(n, k);
        assert_eq!((o.details.as_str(), o.large_image), ("Patrol the Cosmodrome", "logo"));
    }

    #[test]
    fn file_has_the_contract_keys_and_is_atomic() {
        let dir = tmpdir("atomic");
        let path = dir.join("status.json");
        let mut w = Writer::new(path.clone());
        let t0 = Instant::now();
        w.set(presence_for("Tower", "ACTIVITY_TYPE_SOCIAL"), t0);
        let v: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        assert_eq!(v["details"], "The Tower");
        assert_eq!(v["large_image"], "tower");
        assert_eq!(v["large_text"], "Project Tiger");
        assert_eq!(v["small_image"], "logo");
        assert_eq!(v["small_text"], "Project Tiger tester build");
        assert!(v["start"].as_u64().unwrap() > 0 && v["updated"].as_u64().unwrap() > 0);
        assert!(!dir.join("status.json.tmp").exists(), "the temp file is renamed away");
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn change_only_and_at_most_once_a_second() {
        let dir = tmpdir("throttle");
        let path = dir.join("s.json");
        let mut w = Writer::new(path.clone());
        let t0 = Instant::now();
        let a = presence_for("A", "STRIKE");
        w.set(a.clone(), t0);
        std::fs::remove_file(&path).unwrap();
        w.set(a, t0 + Duration::from_secs(5)); // unchanged: no write
        assert!(!path.exists());
        w.set(presence_for("B", "STRIKE"), t0 + Duration::from_millis(5100)); // changed, > 1 s since last
        assert!(path.exists());
        std::fs::remove_file(&path).unwrap();
        w.set(presence_for("C", "STRIKE"), t0 + Duration::from_millis(5200)); // changed, within 1 s: held
        assert!(!path.exists());
        assert!(w.flush(t0 + Duration::from_millis(5500)).is_some(), "not yet");
        assert!(!path.exists());
        assert_eq!(w.flush(t0 + Duration::from_millis(6200)), None);
        let v: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        assert_eq!(v["details"], "C");
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn a_failed_write_does_not_panic() {
        let mut w = Writer::new(PathBuf::from("Z:/no/such/dir/never/s.json"));
        let t0 = Instant::now();
        w.set(presence_for("A", "STRIKE"), t0);
        w.set(presence_for("B", "STRIKE"), t0 + Duration::from_secs(2));
        assert!(w.warned);
    }

    #[test]
    fn a_late_leave_from_an_old_instance_changes_nothing() {
        let dir = tmpdir("owner");
        let path = dir.join("s.json");
        let w: &'static Mutex<Writer> = Box::leak(Box::new(Mutex::new(Writer::new(path.clone()))));
        let details = || -> String {
            let v: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
            v["details"].as_str().unwrap().to_string()
        };
        let a = announce_to(w, presence_for("A", "STRIKE"));
        let b = announce_to(w, presence_for("B", "STRIKE")); // within the second: held
        orbit_for(w, a); // A leaves late: B is the owner, so nothing changes
        std::thread::sleep(Duration::from_millis(1500));
        assert_eq!(details(), "B");
        orbit_for(w, b); // B leaves: orbit
        std::thread::sleep(Duration::from_millis(1500));
        assert_eq!(details(), "In orbit");
        std::fs::write(&path, "{}").unwrap();
        orbit_for(w, b); // a repeated leave does nothing
        std::thread::sleep(Duration::from_millis(1300));
        assert_eq!(std::fs::read_to_string(&path).unwrap(), "{}");
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn a_failed_write_is_retried_and_gives_up_after_five_tries() {
        let dir = tmpdir("retry");
        let path = dir.join("sub").join("s.json"); // the folder does not exist yet
        let mut w = Writer::new(path.clone());
        let t0 = Instant::now();
        assert_eq!(w.set(presence_for("A", "STRIKE"), t0), Some(MIN_INTERVAL));
        std::fs::create_dir_all(dir.join("sub")).unwrap();
        assert_eq!(w.flush(t0 + Duration::from_millis(1100)), None);
        assert!(path.exists(), "the retry wrote the kept change");
        let leftovers: Vec<_> = std::fs::read_dir(dir.join("sub")).unwrap().flatten().collect();
        assert_eq!(leftovers.len(), 1, "no temp file is left behind");
        // Never succeeds: five tries, then it gives up until the next change.
        let mut bad = Writer::new(dir.join("missing").join("s.json"));
        let mut t = t0;
        bad.set(presence_for("A", "STRIKE"), t);
        let mut waits = 1;
        loop {
            t += Duration::from_millis(1100);
            if bad.flush(t).is_none() {
                break;
            }
            waits += 1;
            assert!(waits < 10);
        }
        assert_eq!(waits, 4, "five failed tries in all");
        assert!(!bad.pending);
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn a_held_change_reaches_the_file_within_about_a_second() {
        let dir = tmpdir("deferred");
        let path = dir.join("s.json");
        let w: &'static Mutex<Writer> = Box::leak(Box::new(Mutex::new(Writer::new(path.clone()))));
        set_shared(w, presence_for("A", "STRIKE"));
        set_shared(w, presence_for("B", "STRIKE")); // inside the second: held, timer armed
        set_shared(w, presence_for("C", "STRIKE")); // still held: the latest wins
        let v: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        assert_eq!(v["details"], "A");
        let t = Instant::now();
        loop {
            let v: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
            if v["details"] == "C" {
                break;
            }
            assert!(t.elapsed() < Duration::from_millis(2500), "C never arrived");
            std::thread::sleep(Duration::from_millis(20));
        }
        assert!(t.elapsed() < Duration::from_millis(1800));
        std::fs::remove_dir_all(&dir).ok();
    }
}

// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later

//! `D1_DISCORD_STATUS_FILE=<path>`: a small JSON file saying what the player is doing, for the
//! emulator's Discord presence. Unset or empty: off, no file and no work. The responder writes it
//! at sign-on (which is when the client goes on to orbit); the activity host writes the same file
//! when it serves an activity (`d1-activity-host/src/discord_status.rs`: the writer is duplicated,
//! the two crates share no library). Written on change only, at most once a second, via
//! `<path>.tmp` renamed over `<path>`; a change held back by that limit is written by a short
//! background timer. The responder has no hook for the client leaving an activity (its 104 reply is
//! a poll, not a leave), so the activity host writes the orbit status again at that point. A failed write is logged once and never touches serving.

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
}

impl Writer {
    pub fn new(path: PathBuf) -> Self {
        Self { path, current: None, start: 0, last_write: None, pending: false, warned: false, timer: false, attempts: 0 }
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
    let Ok(mut g) = w.lock() else { return };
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

/// What the player sees at sign-on and in orbit.
pub fn orbit() -> Presence {
    Presence { details: "In orbit".into(), state: "Choosing a destination".into(), large_image: "orbit" }
}

fn shared() -> Option<&'static Mutex<Writer>> {
    static S: OnceLock<Option<Mutex<Writer>>> = OnceLock::new();
    S.get_or_init(|| {
        let path = std::env::var("D1_DISCORD_STATUS_FILE").ok().filter(|p| !p.trim().is_empty())?;
        Some(Mutex::new(Writer::new(PathBuf::from(path))))
    })
    .as_ref()
}

/// The client signed on and is heading to orbit. A no-op unless `D1_DISCORD_STATUS_FILE` is set.
pub fn announce_orbit() {
    if let Some(w) = shared() {
        set_shared(w, orbit());
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn orbit_file_has_the_contract_keys_and_is_atomic() {
        let dir = std::env::temp_dir().join(format!("d1-discord-resp-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("status.json");
        let mut w = Writer::new(path.clone());
        w.set(orbit(), Instant::now());
        let v: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
        assert_eq!(v["details"], "In orbit");
        assert_eq!(v["state"], "Choosing a destination");
        assert_eq!(v["large_image"], "orbit");
        assert_eq!(v["large_text"], "Project Tiger");
        assert_eq!(v["small_image"], "logo");
        assert_eq!(v["small_text"], "Project Tiger tester build");
        assert!(v["start"].as_u64().unwrap() > 0 && v["updated"].as_u64().unwrap() > 0);
        assert!(!dir.join("status.json.tmp").exists());
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn unchanged_is_not_rewritten_and_changes_are_throttled() {
        let dir = std::env::temp_dir().join(format!("d1-discord-resp2-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("s.json");
        let mut w = Writer::new(path.clone());
        let t0 = Instant::now();
        w.set(orbit(), t0);
        std::fs::remove_file(&path).unwrap();
        w.set(orbit(), t0 + Duration::from_secs(5));
        assert!(!path.exists());
        let mut other = orbit();
        other.details = "x".into();
        w.set(other, t0 + Duration::from_millis(5100));
        assert!(path.exists());
        std::fs::remove_dir_all(&dir).ok();
    }

    #[test]
    fn a_failed_write_does_not_panic() {
        let mut w = Writer::new(PathBuf::from("Z:/no/such/dir/never/s.json"));
        w.set(orbit(), Instant::now());
        assert!(w.warned);
    }

    #[test]
    fn a_held_change_reaches_the_file_within_about_a_second() {
        let dir = std::env::temp_dir().join(format!("d1-discord-resp3-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("s.json");
        let w: &'static Mutex<Writer> = Box::leak(Box::new(Mutex::new(Writer::new(path.clone()))));
        set_shared(w, orbit());
        let mut other = orbit();
        other.details = "C".into();
        set_shared(w, other); // inside the second: held, timer armed
        let t = Instant::now();
        loop {
            let v: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(&path).unwrap()).unwrap();
            if v["details"] == "C" {
                break;
            }
            assert!(t.elapsed() < Duration::from_millis(2500), "C never arrived");
            std::thread::sleep(Duration::from_millis(20));
        }
        std::fs::remove_dir_all(&dir).ok();
    }
}

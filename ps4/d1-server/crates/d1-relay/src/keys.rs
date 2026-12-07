// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//! Tester keys: a JSON file of SHA-256 digests. The file is re-read whenever its content changes
//! (checked by content hash, so a rewrite that keeps the mtime and size is still noticed).

use serde::Deserialize;
use sha2::{Digest, Sha256};
use std::collections::HashSet;
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{Duration, Instant};

/// Handshakes check the file at most this often; the periodic poll forces a check.
const LOOKUP_THROTTLE: Duration = Duration::from_secs(1);

#[derive(Deserialize)]
struct KeyFile {
    keys: Vec<KeyEntry>,
}

#[derive(Deserialize)]
struct KeyEntry {
    key_sha256: String,
    tester: String,
}

const DEVICE_NAMES: &[&str] = &[
    "con", "prn", "aux", "nul", "com1", "com2", "com3", "com4", "com5", "com6", "com7", "com8",
    "com9", "lpt1", "lpt2", "lpt3", "lpt4", "lpt5", "lpt6", "lpt7", "lpt8", "lpt9",
];

/// Tester ids become directory names: lowercase letters, digits, `.`, `_`, `-` only, and not a
/// Windows device name (with or without an extension).
pub fn valid_tester_id(t: &str) -> bool {
    if t.is_empty() || t.len() > 64 || t.ends_with('.') || t.chars().all(|c| c == '.') {
        return false;
    }
    if !t.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || matches!(c, '.' | '_' | '-')) {
        return false;
    }
    let base = t.split('.').next().unwrap_or("");
    !DEVICE_NAMES.contains(&base)
}

pub fn sha256_hex(key: &str) -> String {
    let d = Sha256::digest(key.as_bytes());
    d.iter().map(|b| format!("{b:02x}")).collect()
}

struct Loaded {
    content_hash: [u8; 32],
    entries: Vec<(String, String)>, // (hex digest, tester)
    checked: Instant,
}

pub struct KeyStore {
    path: PathBuf,
    cur: Mutex<Loaded>,
}

fn parse(bytes: &[u8]) -> anyhow::Result<Vec<(String, String)>> {
    let kf: KeyFile = serde_json::from_slice(bytes)?;
    let mut entries = Vec::new();
    for e in kf.keys {
        if !valid_tester_id(&e.tester) {
            tracing::warn!("keys file: skipping an entry with an invalid tester id");
            continue;
        }
        entries.push((e.key_sha256.to_ascii_lowercase(), e.tester));
    }
    Ok(entries)
}

impl KeyStore {
    pub fn open(path: PathBuf) -> anyhow::Result<Self> {
        let bytes = std::fs::read(&path)?;
        let entries = parse(&bytes)?;
        Ok(KeyStore {
            path,
            cur: Mutex::new(Loaded {
                content_hash: Sha256::digest(&bytes).into(),
                entries,
                checked: Instant::now(),
            }),
        })
    }

    /// Re-read when the content changed. A file that cannot be read or parsed keeps the previous
    /// keys.
    fn refresh(&self, force: bool) {
        let mut cur = self.cur.lock().unwrap();
        if !force && cur.checked.elapsed() < LOOKUP_THROTTLE {
            return;
        }
        cur.checked = Instant::now();
        let Ok(bytes) = std::fs::read(&self.path) else { return };
        let h: [u8; 32] = Sha256::digest(&bytes).into();
        if h == cur.content_hash {
            return;
        }
        cur.content_hash = h; // also for a bad file, so it is not retried and re-logged
        match parse(&bytes) {
            Ok(entries) => {
                tracing::info!("keys file reloaded: {} entries", entries.len());
                cur.entries = entries;
            }
            Err(e) => tracing::warn!("keys file reload failed, keeping old keys: {e}"),
        }
    }

    /// Re-check the file now and return every tester that still has a key.
    pub fn poll(&self) -> HashSet<String> {
        self.refresh(true);
        self.cur.lock().unwrap().entries.iter().map(|(_, t)| t.clone()).collect()
    }

    /// Tester id for a key, or None. A changed file applies to the next handshake.
    pub fn lookup(&self, key: &str) -> Option<String> {
        self.refresh(false);
        let h = sha256_hex(key);
        let cur = self.cur.lock().unwrap();
        let mut found = None;
        for (digest, tester) in &cur.entries {
            // Compare every entry, without early exit on the first differing byte.
            let eq = digest.len() == h.len()
                && digest.bytes().zip(h.bytes()).fold(0u8, |a, (x, y)| a | (x ^ y)) == 0;
            if eq {
                found = Some(tester.clone());
            }
        }
        found
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sha_known_vector() {
        assert_eq!(
            sha256_hex("abc"),
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
    }

    #[test]
    fn lookup_and_reload_even_with_same_size() {
        let dir = std::env::temp_dir().join(format!("d1relay-keys-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let p = dir.join("keys.json");
        let body = |k: &str, t: &str| {
            format!(r#"{{"keys":[{{"key_sha256":"{}","tester":"{}"}}]}}"#, sha256_hex(k), t)
        };
        std::fs::write(&p, body("k1", "alice")).unwrap();
        let ks = KeyStore::open(p.clone()).unwrap();
        assert_eq!(ks.lookup("k1").as_deref(), Some("alice"));
        assert_eq!(ks.lookup("k2"), None);
        // same length, so only the content differs
        std::fs::write(&p, body("k2", "bobby")).unwrap();
        assert!(ks.poll().contains("bobby"));
        assert_eq!(ks.lookup("k1"), None);
        assert_eq!(ks.lookup("k2").as_deref(), Some("bobby"));
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn tester_ids() {
        assert!(valid_tester_id("tester-01_a.b"));
        assert!(!valid_tester_id(".."));
        assert!(!valid_tester_id("a/b"));
        assert!(!valid_tester_id(""));
        assert!(!valid_tester_id("..."), "all dots");
        assert!(!valid_tester_id("name."), "trailing dot");
        assert!(valid_tester_id("a.b"));
        assert!(!valid_tester_id("Alice"), "uppercase is refused");
    }

    #[test]
    fn device_names_refused() {
        for n in ["con", "prn", "aux", "nul", "com1", "com9", "lpt1", "lpt9", "con.txt", "nul.a.b"] {
            assert!(!valid_tester_id(n), "{n}");
        }
        assert!(valid_tester_id("console"));
        assert!(valid_tester_id("com10"));
    }
}

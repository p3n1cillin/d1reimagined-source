// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//! Tester keys: a JSON file of SHA-256 digests, re-read when its mtime changes.

use serde::Deserialize;
use sha2::{Digest, Sha256};
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::SystemTime;

#[derive(Deserialize)]
struct KeyFile {
    keys: Vec<KeyEntry>,
}

#[derive(Deserialize)]
struct KeyEntry {
    key_sha256: String,
    tester: String,
}

/// Tester ids become directory names, so only a conservative alphabet is accepted.
pub fn valid_tester_id(t: &str) -> bool {
    !t.is_empty()
        && t.len() <= 64
        && t != "."
        && t != ".."
        && t.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-'))
}

pub fn sha256_hex(key: &str) -> String {
    let d = Sha256::digest(key.as_bytes());
    d.iter().map(|b| format!("{b:02x}")).collect()
}

struct Loaded {
    mtime: Option<SystemTime>,
    entries: Vec<(String, String)>, // (hex digest, tester)
}

pub struct KeyStore {
    path: PathBuf,
    cur: Mutex<Loaded>,
}

impl KeyStore {
    pub fn open(path: PathBuf) -> anyhow::Result<Self> {
        let loaded = Self::read(&path)?;
        Ok(KeyStore { path, cur: Mutex::new(loaded) })
    }

    fn read(path: &PathBuf) -> anyhow::Result<Loaded> {
        let mtime = std::fs::metadata(path)?.modified().ok();
        let kf: KeyFile = serde_json::from_str(&std::fs::read_to_string(path)?)?;
        let mut entries = Vec::new();
        for e in kf.keys {
            if !valid_tester_id(&e.tester) {
                tracing::warn!("keys file: skipping an entry with an invalid tester id");
                continue;
            }
            entries.push((e.key_sha256.to_ascii_lowercase(), e.tester));
        }
        Ok(Loaded { mtime, entries })
    }

    /// Re-read when the mtime moved. A failed re-read keeps the previous contents.
    fn refresh(&self) {
        let Ok(meta) = std::fs::metadata(&self.path) else { return };
        let mtime = meta.modified().ok();
        let mut cur = self.cur.lock().unwrap();
        if cur.mtime == mtime {
            return;
        }
        match Self::read(&self.path) {
            Ok(l) => {
                tracing::info!("keys file reloaded: {} entries", l.entries.len());
                *cur = l;
            }
            Err(e) => tracing::warn!("keys file reload failed, keeping old keys: {e}"),
        }
    }

    /// Tester id for a key, or None. Checked on every call, so a changed file applies to the
    /// next handshake.
    pub fn lookup(&self, key: &str) -> Option<String> {
        self.refresh();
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
    fn lookup_and_reload() {
        let dir = std::env::temp_dir().join(format!("d1relay-keys-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let p = dir.join("keys.json");
        std::fs::write(
            &p,
            format!(r#"{{"keys":[{{"key_sha256":"{}","tester":"alice"}}]}}"#, sha256_hex("k1")),
        )
        .unwrap();
        let ks = KeyStore::open(p.clone()).unwrap();
        assert_eq!(ks.lookup("k1").as_deref(), Some("alice"));
        assert_eq!(ks.lookup("k2"), None);
        std::thread::sleep(std::time::Duration::from_millis(1100));
        std::fs::write(
            &p,
            format!(r#"{{"keys":[{{"key_sha256":"{}","tester":"bob"}}]}}"#, sha256_hex("k2")),
        )
        .unwrap();
        assert_eq!(ks.lookup("k1"), None);
        assert_eq!(ks.lookup("k2").as_deref(), Some("bob"));
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn tester_ids() {
        assert!(valid_tester_id("tester-01_a.b"));
        assert!(!valid_tester_id(".."));
        assert!(!valid_tester_id("a/b"));
        assert!(!valid_tester_id(""));
    }
}

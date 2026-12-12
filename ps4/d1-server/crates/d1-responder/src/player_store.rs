// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//! The persistent player store: what a Guardian owns and has done, kept across activities and
//! responder restarts, as Bungie's world server kept character data (in memory, persisted, with
//! an immediate save on important events; GDC 2021, "Exploring Services Architecture at Bungie").
//!
//! **Off unless `D1_STORE=1`.** Without it nothing here runs and every object is read from the
//! fixture knobs at each sign-on, as before. With it, the store lives in `D1_STORE_DIR` (outside the
//! repository; default [`default_dir`]):
//!
//! * `identities.json`: player name -> the account, character and profile SOIDs ([`Identity`]),
//!   allocated once and never reused, so a player keeps one identity across sessions (and stream H's
//!   multiplayer sessions name the same one);
//! * `account-<soid:016x>.json`: one account and its characters (schema [`SCHEMA_VERSION`],
//!   documented in notes/ps4-56578-player-store-2026-11-05.md):
//!
//! * the served objects, byte for byte: the profile (`0x80801743` payload), the account, the
//!   character, the family-4/3 item elements and the roster cards;
//! * the decoded profile the server edits (purchases, equips, dismantles, completions), with a
//!   summary read from it: XP and level, equipped items, inventory slots, the current activity,
//!   completion flags;
//! * the account's inventory slots (currencies), the unlock flags served on 503/205, the vendor
//!   state (next item instance, refund records, the last reset seen per vendor);
//! * activity completions, checkpoints, reputation progress, and open `attributes` maps on the
//!   account, each character and each item for later services (the D1-era attribute rows).
//!
//! **Seeding**: the first sign-on with no record reads exactly the files the knobs name
//! (`D1_PROFILE_FILE`, `D1_ACCOUNT_FILE`, `D1_CHARACTER_FILE`, `D1_INVENTORY`, `D1_ROSTER_DIR`,
//! `D1_UNLOCK_FLAGS`, `D1_VENDOR_ACCOUNT_SLOTS`) through the same readers the serving code uses, so
//! an empty store serves what the fixtures serve. From then on the store is the source.
//!
//! **Saving** is Bungie's world-server pattern: the record is held in memory, important events save
//! at once ([`PlayerStore::save_now`]: vendor purchases (901), equips (403), dismantles (402), loot
//! grants, delivered profile and account pushes, completions, unlock-flag changes, checkpoints, the
//! control commands of `D1_STORE_CONTROL`, and the session events: signout (505), the client
//! connection closing and the responder shutting down, each only if something waits), and everything else marks the record dirty
//! ([`PlayerStore::mark_dirty`]) for the periodic save, every `D1_STORE_SAVE_SECS` (300, the five
//! minutes of the GDC talk). A save writes `<file>.tmp`, flushes it to disk, keeps the old file as
//! `.prev` and renames the new one over it, so a crash leaves either the old or the new record,
//! never half of one; an unreadable record (a disk fault) falls back to `.prev` and is kept aside.
//!
//! **The trait** other streams use is [`PlayerStore`] (vendors and inventory, rewards, Light,
//! Grimoire, checkpoints, identity); [`with_store`] lends the responder's store through it.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::progression::{self, layout, Curves, RefundPolicies, Rewards, VendorResets, XpGrant};

/// Bump on any change a version-1 reader would misread, and add the step to [`migrate`].
pub const SCHEMA_VERSION: u32 = 1;
const HISTORY: usize = 200;

// ── the record ──────────────────────────────────────────────────────────────────────────────

#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
pub struct Record {
    pub schema: u32,
    #[serde(with = "hex64")]
    pub account_soid: u64,
    /// Incremented by every save.
    pub revision: u64,
    /// The knobs and values the record was seeded from.
    #[serde(default)]
    pub seeded_from: BTreeMap<String, String>,
    #[serde(default)]
    pub account: Account,
    /// Keyed by character SOID (`0x…`).
    #[serde(default)]
    pub characters: BTreeMap<String, Character>,
    /// The newest changes, oldest first (at most 200).
    #[serde(default)]
    pub history: Vec<Change>,
    /// The player name `identities.json` gives this account under (empty for records made before it).
    #[serde(default)]
    pub player: String,
}

#[derive(Serialize, Deserialize, Debug, Clone, PartialEq, Default)]
pub struct Account {
    /// The account object as served (`D1_ACCOUNT_FILE` form; pushes replace it).
    #[serde(default, with = "b64::opt")]
    pub payload: Option<Vec<u8>>,
    /// Account inventory slots: slot -> (content index, quantity). Glimmer, Silver, Marks.
    #[serde(default)]
    pub slots: BTreeMap<u16, (u16, u32)>,
    /// The item instance an account slot holds (the vault: entry `+8`), slot -> instance SOID.
    /// Stackables have none. Kept beside `slots` so a record written before it reads the same.
    #[serde(default)]
    pub slot_instances: BTreeMap<u16, u64>,
    /// The unlock-flag indices served on 503 and 205 (None: the responder's default set).
    #[serde(default)]
    pub unlock_flags: Option<Vec<u16>>,
    /// The next item instance a purchase mints.
    #[serde(default, with = "hex64::opt")]
    pub next_item_soid: Option<u64>,
    #[serde(default)]
    pub refunds: Vec<Refund>,
    /// Vendor hash -> the latest reset seen (epoch minutes; progression::VendorSchedule).
    #[serde(default)]
    pub vendor_resets: BTreeMap<u32, i64>,
    /// Grimoire cards acquired: card id -> the score it gives (the account-wide Grimoire score is the sum).
    #[serde(default)]
    pub grimoire: BTreeMap<u32, u32>,
    #[serde(default)]
    pub attributes: BTreeMap<String, Value>,
    /// `D1_ACCOUNT_USER_DATA`: the client's account user data as it last saved it with investment
    /// message 701 (the 1,088-byte image of `0x80801716`, account field [5]), served back at the next
    /// sign-in. Opaque: the server reads none of it.
    #[serde(default, with = "b64::opt")]
    pub account_user_data: Option<Vec<u8>>,
    /// When `account_user_data` last changed (unix seconds).
    #[serde(default)]
    pub account_user_data_at: u64,
}

/// A vendor refund record (account field [20]; vendor.rs builds the object from these).
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq, Eq)]
pub struct Refund {
    pub vendor: u8,
    pub sale: u16,
    pub item: u16,
    #[serde(with = "hex64")]
    pub instance: u64,
    pub costs: Vec<(u16, u32)>,
    pub bought: u64,
    pub expires: u64,
}

#[derive(Serialize, Deserialize, Debug, Clone, PartialEq, Default)]
pub struct Character {
    #[serde(with = "hex64")]
    pub profile_soid: u64,
    /// The profile payload the next sign-on serves.
    #[serde(default, with = "b64::opt")]
    pub profile: Option<Vec<u8>>,
    /// Where `profile` came from: `seed:<knob>`, `vendor`, `push`, `loot`, `control`.
    #[serde(default)]
    pub profile_source: String,
    /// `profile` decoded (29,560 bytes), when known: what edits start from.
    #[serde(default, with = "b64::opt")]
    pub profile_object: Option<Vec<u8>>,
    /// The family-3 character payload (`D1_CHARACTER_FILE`).
    #[serde(default, with = "b64::opt")]
    pub character: Option<Vec<u8>>,
    /// Family-4/3 item elements, in serving order.
    #[serde(default)]
    pub items: Vec<Item>,
    /// Roster cards (`f<family>t<type>-<key>.bin`), sorted by name.
    #[serde(default)]
    pub roster: Vec<Card>,
    #[serde(default)]
    pub summary: Option<Summary>,
    /// The activity in progress and the XP when it started.
    #[serde(default)]
    pub current: Option<Current>,
    #[serde(default)]
    pub completions: BTreeMap<u16, Completion>,
    /// The revision each activity last started at (field [6] named it, not completed): a
    /// completion at or after it is this run's (run fg2j: one run's completion is never applied
    /// twice).
    #[serde(default)]
    pub started: BTreeMap<u16, u64>,
    #[serde(default)]
    pub checkpoints: BTreeMap<u16, Checkpoint>,
    /// Weekly loot lockouts: activity index -> encounter id -> the reset week its loot was last paid
    /// (`checkpoints::reset_week` in the activity host). An encounter is locked while that week is
    /// the current one.
    #[serde(default)]
    pub lockouts: BTreeMap<u16, BTreeMap<String, u64>>,
    /// Reputation totals by progression name, including legacy store-only grants.
    #[serde(default)]
    pub progress: BTreeMap<String, u64>,
    /// Grants awaiting a decoded profile. These are deltas, so a seeded profile's existing
    /// reputation is preserved when its codec finishes decoding. Absent in older records.
    #[serde(default)]
    pub reputation_pending: BTreeMap<String, u64>,
    /// The character's Light as the rewards stream last computed it (the client derives the shown
    /// value from the equipped gear; this is the server's copy for matchmaking and gates).
    #[serde(default)]
    pub light: Option<u32>,
    /// Bounties held, by item hash.
    #[serde(default)]
    pub bounties: BTreeMap<u32, Bounty>,
    /// `profile_object` was edited after `profile` was encoded: the payload must be re-encoded
    /// before it is served (the responder does it at sign-on and on [`push_profile`]).
    #[serde(default)]
    pub profile_stale: bool,
    /// ⭐ Stream O2: the activity the story arc hands the character to next (`handoff`): the
    /// cinematic 165's is the Tower, 0. The completion that leads there is in the profile.
    #[serde(default)]
    pub next_activity: Option<HandOff>,
    #[serde(default)]
    pub attributes: BTreeMap<String, Value>,
    /// D1 `D1_CHARACTER_USER_DATA`: the client's character user data as it last saved it with
    /// investment message 702 (the 2,592-byte image of `0x8080193c`, profile +11,328), written into
    /// the profile at the next sign-on. Opaque: the server reads none of it.
    #[serde(default, with = "b64::opt")]
    pub character_user_data: Option<Vec<u8>>,
    /// True once this character was made by the player through character creation (a 501 was answered for it).
    #[serde(default)]
    pub created: bool,
    /// A real play event wrote this character in this store's life (a control command, a vendor,
    /// loot or push profile). What `adopt_object` and seeding write never sets it.
    #[serde(default)]
    pub played: bool,
}

impl Character {
    /// Real play is on this character, so creation is not offered over it. Not `current`,
    /// `completions`, `started`, `summary` or `progress`: `adopt_object` writes them from the seeded
    /// profile at a new account's sign-on. `played` is set by the event paths (`Store::set_profile`
    /// with a vendor, loot, control or push profile, and every control command that succeeded on this
    /// store); a record written before `played` existed gets it at open from
    /// [`Character::legacy_progress`]. The rest are fields only commands and the activity host write.
    pub fn has_progress(&self) -> bool {
        self.played || !self.checkpoints.is_empty() || !self.lockouts.is_empty() || !self.bounties.is_empty()
            || matches!(self.profile_source.as_str(), "vendor" | "loot" | "control" | "push")
    }

    /// A character saved by a responder from before `played`: any sign of play counts, the adopted
    /// fields included, because that responder served this character as the player's own (it never
    /// offered creation over it), so treating it as new would put creation over a played Guardian.
    pub fn legacy_progress(&self) -> bool {
        self.has_progress() || self.current.is_some() || !self.completions.is_empty() || !self.started.is_empty()
            || !(self.profile_source.is_empty() || self.profile_source.starts_with("seed"))
    }
}

/// The character keys of a raw record whose character has no `played` member: saved before it existed.
fn characters_without_played(v: &Value) -> Vec<String> {
    v.get("characters").and_then(Value::as_object).map_or_else(Vec::new, |chars| {
        chars.iter().filter(|(_, c)| c.get("played").is_none()).map(|(k, _)| k.clone()).collect()
    })
}

/// A hand-off the activity host reported: the next activity, and the one that led to it.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq, Eq, Default)]
pub struct HandOff {
    pub activity: u16,
    #[serde(default)]
    pub hash: Option<u32>,
    /// The completed activity's index, when its hash is in the activity table.
    #[serde(default)]
    pub from: Option<u16>,
    pub revision: u64,
}

/// A bounty a character holds: its objectives' progress, in the definition's order.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq, Eq, Default)]
pub struct Bounty {
    pub item_hash: u32,
    #[serde(default)]
    pub objectives: Vec<u32>,
    #[serde(default)]
    pub completed: bool,
    /// Unix seconds.
    #[serde(default)]
    pub acquired: u64,
}

#[derive(Serialize, Deserialize, Debug, Clone, PartialEq, Default)]
pub struct Item {
    #[serde(with = "hex64")]
    pub soid: u64,
    #[serde(with = "b64")]
    pub element: Vec<u8>,
    #[serde(default)]
    pub attributes: BTreeMap<String, Value>,
}

#[derive(Serialize, Deserialize, Debug, Clone, PartialEq, Default)]
pub struct Card {
    pub name: String,
    #[serde(with = "b64")]
    pub payload: Vec<u8>,
}

/// Read from the profile object; never written back.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq, Default)]
pub struct Summary {
    /// character_level + character_prestige progress.
    pub xp: u64,
    pub level: u32,
    pub prestige: u32,
    /// Runtime index -> progress.
    pub progressions: BTreeMap<u16, u32>,
    /// Equipped-array index -> instance.
    pub equipped: BTreeMap<u8, String>,
    /// (slot, content index, instance, quantity) of every occupied profile slot.
    pub inventory: Vec<(u16, u16, String, u32)>,
    pub activity: Option<(u16, bool)>,
    pub completion_subs: BTreeMap<u16, u8>,
}

#[derive(Serialize, Deserialize, Debug, Clone, Copy, PartialEq, Eq)]
pub struct Current {
    pub activity: u16,
    pub xp_at_start: u64,
}

#[derive(Serialize, Deserialize, Debug, Clone, PartialEq, Eq, Default)]
pub struct Completion {
    pub count: u32,
    pub xp_after: u64,
    pub revision: u64,
}

#[derive(Serialize, Deserialize, Debug, Clone, PartialEq, Eq, Default)]
pub struct Checkpoint {
    pub step: String,
    pub revision: u64,
}

#[derive(Serialize, Deserialize, Debug, Clone, PartialEq, Eq)]
pub struct Change {
    pub revision: u64,
    /// Unix seconds.
    pub at: u64,
    pub what: String,
}

/// Read a record of any known schema and bring it to [`SCHEMA_VERSION`]. A record newer than this
/// build, or with no schema, is refused (and left untouched on disk).
pub fn migrate(v: Value) -> anyhow::Result<Record> {
    let schema = v.get("schema").and_then(Value::as_u64)
        .ok_or_else(|| anyhow::anyhow!("the record has no schema version"))?;
    match schema as u32 {
        SCHEMA_VERSION => Ok(serde_json::from_value(v)?),
        s if s > SCHEMA_VERSION => anyhow::bail!("schema {s} is newer than this responder's {SCHEMA_VERSION}"),
        s => anyhow::bail!("schema {s} is unknown (this responder reads {SCHEMA_VERSION})"),
    }
}

fn soid_key(soid: u64) -> String {
    format!("{soid:#018x}")
}

fn unix_now() -> u64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

// ── crash-safe files ────────────────────────────────────────────────────────────────────────

/// Write `bytes` to `path` so that a crash at any point leaves the old file or the new one: write
/// `<path>.tmp` and flush it to the disk, copy the old file to `<path>.prev`, rename the new one
/// over it (an atomic replace on NTFS and POSIX file systems).
pub fn atomic_write(path: &Path, bytes: &[u8]) -> anyhow::Result<()> {
    use std::io::Write;
    let tmp = sidecar(path, "tmp");
    {
        let mut f = std::fs::File::create(&tmp)?;
        f.write_all(bytes)?;
        f.sync_all()?;
    }
    if path.exists() {
        let _ = std::fs::copy(path, sidecar(path, "prev"));
    }
    std::fs::rename(&tmp, path)?;
    Ok(())
}

/// `<path>.<ext>` (`account-….json.tmp`).
pub fn sidecar(path: &Path, ext: &str) -> PathBuf {
    let mut s = path.as_os_str().to_os_string();
    s.push(".");
    s.push(ext);
    PathBuf::from(s)
}

/// Read a JSON file written by [`atomic_write`]. A file that does not parse (a disk fault, or a
/// hand edit gone wrong) is moved aside to `<path>.corrupt-<unix>` and `<path>.prev` is read
/// instead; the second value says so. A leftover `.tmp` (a crash before the rename) is ignored.
pub fn read_json_recovering(path: &Path) -> anyhow::Result<(Value, Option<String>)> {
    let bytes = std::fs::read(path)?;
    match serde_json::from_slice::<Value>(&bytes) {
        Ok(v) => Ok((v, None)),
        Err(e) => {
            let prev = sidecar(path, "prev");
            let v: Value = serde_json::from_slice(&std::fs::read(&prev)
                .map_err(|p| anyhow::anyhow!("{}: {e}, and no {}: {p}", path.display(), prev.display()))?)
                .map_err(|p| anyhow::anyhow!("{}: {e}, and {} too: {p}", path.display(), prev.display()))?;
            let aside = sidecar(path, &format!("corrupt-{}", unix_now()));
            std::fs::rename(path, &aside)?;
            Ok((v, Some(format!("{} did not parse ({e}); moved to {} and read {}", path.display(), aside.display(), prev.display()))))
        }
    }
}

// ── identity ────────────────────────────────────────────────────────────────────────────────

/// A player's SOIDs. The first player's are the responder's knobs (`D1_ACCOUNT_SOID`,
/// `D1_CHARACTER_SOID`, `D1_PROFILE_SOID`), so turning the store on changes no served id; later
/// players get [`Identity::allocated`] ones.
#[derive(Serialize, Deserialize, Debug, Clone, Copy, PartialEq, Eq)]
pub struct Identity {
    #[serde(with = "hex64")]
    pub account: u64,
    #[serde(with = "hex64")]
    pub character: u64,
    #[serde(with = "hex64")]
    pub profile: u64,
}

impl Identity {
    /// The responder's own knobs (and their defaults).
    pub fn from_env() -> Self {
        Identity {
            account: crate::env_soid_raw("D1_ACCOUNT_SOID", 0xD100_0000_0000_0001),
            character: crate::env_soid_raw("D1_CHARACTER_SOID", 0xD100_0000_0000_0101),
            profile: crate::env_soid_raw("D1_PROFILE_SOID", 0xD100_0000_0000_0201),
        }
    }

    /// Whether `soid`, the `+0x18` of a client's 40-byte member identity (or a host's key), names
    /// this player: its character SOID, or its **profile** SOID. Run fg2g (6 November): the
    /// client's `join_request` identity carried `0xD100_0000_0000_0201`, the profile SOID of the
    /// player whose character is `...101`, so the grant and the hand-off for the responder's own
    /// player were refused as a stranger's. The account is matched separately, as before.
    pub fn named_by(&self, soid: u64) -> bool {
        soid == self.character || soid == self.profile
    }

    /// Player `n`'s (n >= 1) identity: `0xD101_0000_nnnn_n001` / `...101` / `...201`, outside the
    /// `0xD100_...` range the knobs, items and purchases use.
    pub fn allocated(n: u32) -> Self {
        let base = 0xD101_0000_0000_0000u64 | (u64::from(n) << 12);
        Identity { account: base | 0x001, character: base | 0x101, profile: base | 0x201 }
    }
}

#[derive(Serialize, Deserialize, Debug, Clone, PartialEq, Eq, Default)]
pub struct Identities {
    pub schema: u32,
    /// How many identities have been allocated (the n-th gets [`Identity::allocated`]`(n)`).
    pub allocated: u32,
    pub players: BTreeMap<String, Identity>,
}

/// `identities.json` in `dir`: the player's identity, allocated (and saved) on first sight. The
/// first player ever seen gets `first`; ids are never reused.
pub fn identity_for(dir: &Path, player: &str, first: Identity) -> anyhow::Result<Identity> {
    anyhow::ensure!(!player.is_empty(), "an empty player name");
    std::fs::create_dir_all(dir)?;
    let path = dir.join("identities.json");
    let mut ids: Identities = if path.exists() {
        let (v, recovered) = read_json_recovering(&path)?;
        if let Some(r) = recovered {
            tracing::warn!("      ⛔ player store: {r}");
        }
        serde_json::from_value(v)?
    } else {
        Identities { schema: 1, ..Default::default() }
    };
    if let Some(id) = ids.players.get(player) {
        return Ok(*id);
    }
    let id = if ids.allocated == 0 { first } else { Identity::allocated(ids.allocated) };
    anyhow::ensure!(!ids.players.values().any(|o| o.account == id.account), "identity {:#x} is already taken", id.account);
    ids.allocated += 1;
    ids.players.insert(player.to_string(), id);
    atomic_write(&path, &serde_json::to_vec_pretty(&ids)?)?;
    Ok(id)
}

// ── seeding: the readers the serving code uses ──────────────────────────────────────────────

/// The fixture knobs a record is seeded from.
#[derive(Debug, Clone, Default)]
pub struct Sources {
    pub profile_file: Option<String>,
    pub account_file: Option<String>,
    pub character_file: Option<String>,
    pub inventory: Option<String>,
    pub item_soid_base: u64,
    pub roster_dir: Option<String>,
    pub unlock_flags: Option<String>,
    pub vendor_account_slots: Option<String>,
}

impl Sources {
    pub fn from_env() -> Self {
        let var = |k: &str| std::env::var(k).ok();
        Sources {
            profile_file: var("D1_PROFILE_FILE"),
            account_file: var("D1_ACCOUNT_FILE"),
            character_file: var("D1_CHARACTER_FILE"),
            inventory: var("D1_INVENTORY"),
            item_soid_base: crate::env_soid("D1_ITEM_SOID_BASE", 0xD100_0000_0000_0301),
            roster_dir: var("D1_ROSTER_DIR").filter(|d| !d.is_empty()),
            unlock_flags: var("D1_UNLOCK_FLAGS").filter(|v| !v.is_empty()),
            vendor_account_slots: var("D1_VENDOR_ACCOUNT_SLOTS"),
        }
    }
}

/// `D1_INVENTORY` (a directory of `*.bin`, sorted, or one file): `(key, element, file name)`, keyed
/// `base + position` (a file that can't be read keeps its position).
pub fn read_inventory(spec: &str, base: u64) -> Vec<(u64, Vec<u8>, String)> {
    let path = Path::new(spec);
    let files: Vec<PathBuf> = if path.is_dir() {
        let mut v: Vec<PathBuf> = std::fs::read_dir(path).map(|rd| rd.filter_map(|e| e.ok().map(|e| e.path()))
            .filter(|p| p.extension().map(|e| e == "bin").unwrap_or(false)).collect()).unwrap_or_default();
        v.sort();
        v
    } else if !spec.is_empty() {
        vec![path.to_path_buf()]
    } else {
        Vec::new()
    };
    files.iter().enumerate().filter_map(|(i, f)| match std::fs::read(f) {
        Ok(raw) => Some((base + i as u64, raw, f.file_name().unwrap_or_default().to_string_lossy().into_owned())),
        Err(e) => {
            tracing::warn!("      ⛔ D1_INVENTORY {}: {e}", f.display());
            None
        }
    }).collect()
}

/// `D1_ROSTER_DIR`: every `*.bin`, sorted by name (filename order is send order).
pub fn read_roster_dir(dir: &str) -> Option<Vec<(String, Vec<u8>)>> {
    let mut files: Vec<PathBuf> = std::fs::read_dir(dir).map_err(|e| tracing::warn!("      ⛔ D1_ROSTER_DIR {dir}: {e}")).ok()?
        .flatten().map(|e| e.path()).filter(|p| p.extension().map(|x| x == "bin").unwrap_or(false)).collect();
    files.sort();
    Some(files.iter().filter_map(|f| match std::fs::read(f) {
        Ok(b) => Some((f.file_name()?.to_string_lossy().into_owned(), b)),
        Err(e) => {
            tracing::warn!("      ⛔ D1_ROSTER_DIR {}: {e}", f.display());
            None
        }
    }).collect())
}

/// `D1_UNLOCK_FLAGS`, parsed as the 503/205 builder parses it.
pub fn parse_unlock_flags(spec: &str) -> Option<Vec<u16>> {
    spec.split(',').map(|s| s.trim().parse::<u16>().ok()).collect()
}

/// `D1_VENDOR_ACCOUNT_SLOTS` (`slot:content:quantity,…`), parsed as vendor.rs parses it.
pub fn parse_account_slots(spec: &str) -> BTreeMap<u16, (u16, u32)> {
    let mut out = BTreeMap::new();
    for s in spec.split(',').filter(|s| !s.is_empty()) {
        let p: Vec<u32> = s.split(':').filter_map(|x| x.parse().ok()).collect();
        if p.len() == 3 {
            out.insert(p[0] as u16, (p[1] as u16, p[2]));
        }
    }
    out
}

fn seed_character(src: &Sources, profile_soid: u64, seeded: &mut BTreeMap<String, String>) -> Character {
    let read = |k: &str, p: &Option<String>, seeded: &mut BTreeMap<String, String>| {
        let p = p.as_ref()?;
        seeded.insert(k.into(), p.clone());
        std::fs::read(p).ok()
    };
    let profile = read("D1_PROFILE_FILE", &src.profile_file, seeded);
    let character = read("D1_CHARACTER_FILE", &src.character_file, seeded);
    let items = src.inventory.as_ref().map(|spec| {
        seeded.insert("D1_INVENTORY".into(), spec.clone());
        read_inventory(spec, src.item_soid_base).into_iter()
            .map(|(soid, element, _)| Item { soid, element, attributes: BTreeMap::new() }).collect()
    }).unwrap_or_default();
    let roster = src.roster_dir.as_ref().and_then(|d| {
        seeded.insert("D1_ROSTER_DIR".into(), d.clone());
        read_roster_dir(d)
    }).unwrap_or_default().into_iter().map(|(name, payload)| Card { name, payload }).collect();
    Character {
        profile_soid,
        profile_source: if profile.is_some() { "seed:D1_PROFILE_FILE".into() } else { "seed:none".into() },
        profile,
        character,
        items,
        roster,
        ..Default::default()
    }
}

/// A new record from the fixture knobs: what the store serves first is what they serve.
pub fn seed(src: &Sources, account: u64, character: u64, profile_soid: u64) -> Record {
    let mut seeded = BTreeMap::new();
    let chr = seed_character(src, profile_soid, &mut seeded);
    let mut acct = Account::default();
    if let Some(p) = &src.account_file {
        seeded.insert("D1_ACCOUNT_FILE".into(), p.clone());
        acct.payload = std::fs::read(p).ok();
    }
    if let Some(spec) = &src.unlock_flags {
        seeded.insert("D1_UNLOCK_FLAGS".into(), spec.clone());
        acct.unlock_flags = parse_unlock_flags(spec);
    }
    if let Some(spec) = &src.vendor_account_slots {
        seeded.insert("D1_VENDOR_ACCOUNT_SLOTS".into(), spec.clone());
        acct.slots = parse_account_slots(spec);
    }
    Record {
        schema: SCHEMA_VERSION,
        account_soid: account,
        revision: 0,
        seeded_from: seeded,
        account: acct,
        characters: BTreeMap::from([(soid_key(character), chr)]),
        history: Vec::new(),
        player: String::new(),
    }
}

// ── a created Guardian ──────────────────────────────────────────────────────────────────────

const CARD_TAG: &str = "0x80801954";
const PEER_TAG: &str = "0x808017FD";

/// Decoded objects by (tag, payload): a codec run takes about two seconds, and the objects a create
/// edits are the same fixtures every time, so they are decoded once, ahead of the 501.
fn decoded_cache() -> &'static Mutex<std::collections::HashMap<(String, u64), Vec<u8>>> {
    static CACHE: OnceLock<Mutex<std::collections::HashMap<(String, u64), Vec<u8>>>> = OnceLock::new();
    CACHE.get_or_init(Default::default)
}

fn decoded(oracle: &str, tag: &str, payload: &[u8]) -> anyhow::Result<Vec<u8>> {
    use std::hash::{Hash, Hasher};
    let cache = decoded_cache();
    let mut h = std::collections::hash_map::DefaultHasher::new();
    payload.hash(&mut h);
    let key = (tag.to_string(), h.finish());
    if let Some(o) = cache.lock().map_err(|_| anyhow::anyhow!("poisoned"))?.get(&key) {
        return Ok(o.clone());
    }
    let object = crate::vendor::decode_object(oracle, tag, payload, "created")?;
    cache.lock().map_err(|_| anyhow::anyhow!("poisoned"))?.insert(key, object.clone());
    Ok(object)
}


/// Live swaps (equips are applied with the vendor state on, `D1_VENDOR_SALES`): look up the carried
/// items' art and decode the peer card and character object at start, in the background, so the
/// first swap waits for neither.
pub fn warm_loadout_cache() {
    if std::env::var_os("D1_VENDOR_SALES").is_none() {
        return;
    }
    let Some(m) = global() else { return };
    let objects: Vec<(&'static str, Vec<u8>)> = match m.lock() {
        Ok(s) => {
            let c = s.chr();
            let mut v: Vec<(&'static str, Vec<u8>)> = c.character.clone().map(|p| (CARD_TAG, p)).into_iter().collect();
            v.extend(c.roster.iter().filter(|r| r.name.starts_with("f0t1-")).map(|r| (PEER_TAG, r.payload.clone())));
            v
        }
        Err(_) => return,
    };
    std::thread::spawn(move || {
        let oracle = crate::vendor::oracle_path();
        for (tag, payload) in objects {
            let _ = decoded(&oracle, tag, &payload);
        }
    });
    warm_art_cache();
}

// ── the store ───────────────────────────────────────────────────────────────────────────────

pub struct Store {
    /// None: in memory only ([`Store::in_memory`], for tests and for streams without a disk).
    path: Option<PathBuf>,
    pub record: Record,
    character: u64,
    pub curves: Curves,
    pub rewards: Rewards,
    pub refund_policies: RefundPolicies,
    /// Changes since the last save that wait for the periodic one.
    dirty: Vec<String>,
    /// A 501 was answered and its look is not saved yet: the gate reports created, the record does not
    /// until the look's save (`D1_CREATE_IF_NEW`). Never written to the file.
    pending_created: bool,
    /// Bumped by a 501 and by `start-over`: a look thread that began under an older one is discarded.
    generation: u64,
}

/// What a vendor change (901, 403, 402) leaves: vendor.rs's state after it, encoded.
pub struct VendorCommit {
    pub profile_payload: Vec<u8>,
    pub profile_object: Vec<u8>,
    pub account_payload: Vec<u8>,
    pub slots: BTreeMap<u16, (u16, u32)>,
    /// The vault's instances (slot -> instance), written with `slots`.
    pub slot_instances: BTreeMap<u16, u64>,
    pub next_item_soid: u64,
    pub refunds: Vec<Refund>,
    pub added: Option<(u64, Vec<u8>)>,
    pub removed: Option<u64>,
    pub what: String,
}

impl Store {
    pub fn file_for(dir: &Path, account: u64) -> PathBuf {
        dir.join(format!("account-{account:016x}.json"))
    }

    /// A store with no file: saves only count revisions. What the other streams' tests can use.
    #[allow(dead_code)] // an entry point for streams I, M, J and H; not called by the responder yet
    pub fn in_memory(id: Identity, src: &Sources) -> Store {
        Store { path: None, record: seed(src, id.account, id.character, id.profile), character: id.character,
                curves: Curves::load(), rewards: Rewards::load(), refund_policies: RefundPolicies::load(), dirty: Vec::new(), pending_created: false, generation: 0 }
    }

    /// [`Store::open`] for a player named in `identities.json` (allocated on first sight).
    pub fn open_player(dir: &Path, player: &str, first: Identity, src: &Sources) -> anyhow::Result<Store> {
        let id = identity_for(dir, player, first)?;
        let mut s = Store::open(dir, id.account, id.character, id.profile, src)?;
        if s.record.player != player {
            s.record.player = player.to_string();
            s.save(&format!("player {player}"))?;
        }
        Ok(s)
    }

    /// Load the account's record, or seed it from `src` (and save) when there is none. A record
    /// without this character gets the character seeded beside the others.
    pub fn open(dir: &Path, account: u64, character: u64, profile_soid: u64, src: &Sources) -> anyhow::Result<Store> {
        std::fs::create_dir_all(dir)?;
        let path = Self::file_for(dir, account);
        let mut seeded = false;
        let record = if path.exists() {
            let (v, recovered) = read_json_recovering(&path)?;
            if let Some(r) = &recovered {
                tracing::warn!("      ⛔⛔ player store: {r}");
            }
            let legacy = characters_without_played(&v);
            let mut r = migrate(v).map_err(|e| anyhow::anyhow!("{}: {e}", path.display()))?;
            anyhow::ensure!(r.account_soid == account, "{} holds account {:#x}, not {account:#x}", path.display(), r.account_soid);
            for key in &legacy {
                if let Some(c) = r.characters.get_mut(key) {
                    c.played = c.legacy_progress();
                }
            }
            r
        } else {
            seeded = true;
            seed(src, account, character, profile_soid)
        };
        let mut s = Store { path: Some(path), record, character, curves: Curves::load(), rewards: Rewards::load(),
                            refund_policies: RefundPolicies::load(), dirty: Vec::new(), pending_created: false, generation: 0 };
        if !s.record.characters.contains_key(&soid_key(character)) {
            let mut extra = BTreeMap::new();
            let chr = seed_character(src, profile_soid, &mut extra);
            s.record.characters.insert(soid_key(character), chr);
            s.save(&format!("character {character:#x} seeded from the fixtures"))?;
        } else if seeded {
            s.save("seeded from the fixtures")?;
        }
        Ok(s)
    }

    /// The record's file (None for an in-memory store).
    pub fn path(&self) -> Option<&Path> {
        self.path.as_deref()
    }

    pub fn chr(&self) -> &Character {
        &self.record.characters[&soid_key(self.character)]
    }

    pub fn chr_mut(&mut self) -> &mut Character {
        self.record.characters.get_mut(&soid_key(self.character)).expect("the character is seeded at open")
    }

    /// The SOID this store keys its character by (the 501 returns it under `D1_CREATE_IF_NEW`).
    pub fn character_soid(&self) -> u64 {
        self.character
    }

    /// Whether the account already has a Guardian: one made through character creation, one whose
    /// 501 is waiting for its look's save, or (a record from before the `created` mark) one with real
    /// progress ([`Character::has_progress`]).
    pub fn any_created(&self) -> bool {
        self.pending_created || self.record.characters.values().any(|c| c.created || c.has_progress())
    }

    pub fn generation(&self) -> u64 {
        self.generation
    }

    /// The 501 was answered: the gate reports created now; the record gets the mark with the look's
    /// save ([`Store::finish_created`]), so a kill between the two leaves no created Guardian with the
    /// fixture look. Returns the generation the look thread must still match.
    pub fn begin_created(&mut self) -> u64 {
        self.pending_created = true;
        self.generation += 1;
        self.generation
    }

    /// The look's save is about to be written (or failed): the mark goes into the same save.
    pub fn finish_created(&mut self) {
        if self.pending_created {
            self.pending_created = false;
            self.chr_mut().created = true;
        }
    }

    /// A 501 answered with no look thread (the D1_INV_BODY_501 path): mark created and save at once.
    /// A no-op when the account already has a Guardian or a 501's look is pending, and it never
    /// bumps the generation.
    pub fn mark_created(&mut self) -> anyhow::Result<()> {
        if self.any_created() {
            return Ok(());
        }
        self.chr_mut().created = true;
        self.save("character created (501)")
    }

    /// A 501 whose look cannot be written (the request did not decode): persist the pending mark now.
    pub fn persist_created(&mut self) -> anyhow::Result<()> {
        self.pending_created = false;
        self.chr_mut().created = true;
        self.save("character created (501, no look)")
    }

    /// `start-over`: every character leaves the record and no created mark remains. The character
    /// slot the store needs to stay valid is re-seeded from the fixtures, uncreated (the state of a
    /// new account, which is not served while creation is offered). Saved twice so `.prev` holds the
    /// cleared record too and a recovery cannot bring the old characters back.
    pub fn start_over(&mut self, src: &Sources) -> anyhow::Result<()> {
        self.pending_created = false;
        self.generation += 1; // a look thread still running is discarded
        let profile_soid = self.chr().profile_soid;
        self.record.characters.clear();
        let mut extra = BTreeMap::new();
        self.record.characters.insert(soid_key(self.character), seed_character(src, profile_soid, &mut extra));
        self.save("start-over: every character removed")?;
        self.save("start-over: cleared record kept as the previous copy")
    }

    /// Persist now (with whatever was waiting for the periodic save): [`atomic_write`].
    pub fn save(&mut self, what: &str) -> anyhow::Result<()> {
        self.record.revision += 1;
        let what = match self.dirty.len() {
            0 => what.to_string(),
            n => format!("{what} (+{n} pending: {})", self.dirty.join("; ")),
        };
        self.record.history.push(Change { revision: self.record.revision, at: unix_now(), what: what.clone() });
        let excess = self.record.history.len().saturating_sub(HISTORY);
        self.record.history.drain(..excess);
        if let Some(path) = &self.path {
            atomic_write(path, &serde_json::to_vec_pretty(&self.record)?)?;
            tracing::warn!("      💾 player store r{}: {what}", self.record.revision);
        }
        self.dirty.clear();
        Ok(())
    }

    /// A change the periodic save picks up.
    pub fn touch(&mut self, what: &str) {
        self.dirty.push(what.to_string());
    }

    #[allow(dead_code)] // tests, and streams checking before a save
    pub fn is_dirty(&self) -> bool {
        !self.dirty.is_empty()
    }

    /// Save for a session event (signout, disconnect, shutdown): only when something is waiting,
    /// so a second event in a row writes nothing. Returns whether it wrote.
    pub fn save_if_dirty(&mut self, what: &str) -> anyhow::Result<bool> {
        if self.dirty.is_empty() {
            return Ok(false);
        }
        self.save(what)?;
        Ok(true)
    }

    /// The periodic save: saves only when something is waiting.
    pub fn flush(&mut self) -> anyhow::Result<bool> {
        if self.dirty.is_empty() {
            return Ok(false);
        }
        self.save("periodic save")?;
        Ok(true)
    }

    /// A profile payload the client now has (or will on the next echo). A new payload makes the
    /// decoded object unknown until [`Store::adopt_object`] supplies it. Returns whether it changed.
    pub fn set_profile(&mut self, payload: &[u8], source: &str) -> bool {
        let c = self.chr_mut();
        if c.profile.as_deref() == Some(payload) {
            return false;
        }
        c.profile = Some(payload.to_vec());
        c.profile_source = source.to_string();
        if matches!(source, "vendor" | "loot" | "control" | "push") {
            c.played = true;
        }
        c.profile_object = None;
        c.profile_stale = false;
        true
    }

    pub fn put_item(&mut self, soid: u64, element: &[u8]) {
        let items = &mut self.chr_mut().items;
        match items.iter_mut().find(|i| i.soid == soid) {
            Some(i) => i.element = element.to_vec(),
            None => items.push(Item { soid, element: element.to_vec(), attributes: BTreeMap::new() }),
        }
    }

    pub fn remove_item(&mut self, soid: u64) {
        self.chr_mut().items.retain(|i| i.soid != soid);
    }

    /// Replace roster cards by name (a loot grant's peer cards), keeping the order sorted.
    pub fn put_cards(&mut self, cards: Vec<(String, Vec<u8>)>) {
        let roster = &mut self.chr_mut().roster;
        for (name, payload) in cards {
            match roster.iter_mut().find(|c| c.name == name) {
                Some(c) => c.payload = payload,
                None => roster.push(Card { name, payload }),
            }
        }
        roster.sort_by(|a, b| a.name.cmp(&b.name));
    }

    pub fn commit_vendor(&mut self, c: VendorCommit) -> anyhow::Result<Vec<String>> {
        self.set_profile(&c.profile_payload, "vendor");
        let events = self.adopt_object(&c.profile_payload, c.profile_object)?;
        if let Some((soid, element)) = &c.added {
            self.put_item(*soid, element);
        }
        if let Some(soid) = c.removed {
            self.remove_item(soid);
        }
        let a = &mut self.record.account;
        a.payload = Some(c.account_payload);
        a.slots = c.slots;
        // Only the slots that still hold something keep an instance.
        a.slot_instances = c.slot_instances.into_iter().filter(|(slot, _)| a.slots.contains_key(slot)).collect();
        a.next_item_soid = Some(c.next_item_soid);
        a.refunds = c.refunds;
        self.save(&c.what)?;
        Ok(events)
    }

    /// Unlock flags: add and clear (the container holds 50). Without a served list (the
    /// responder's default set) there is nothing to change.
    pub fn change_unlock_flags(&mut self, add: &[u16], clear: &[u16]) -> anyhow::Result<String> {
        if add.is_empty() && clear.is_empty() {
            return Ok(String::new());
        }
        let list = self.record.account.unlock_flags.as_mut()
            .ok_or_else(|| anyhow::anyhow!("no served unlock-flag list (D1_UNLOCK_FLAGS) to change"))?;
        let before = list.clone();
        list.retain(|f| !clear.contains(f));
        for f in add {
            if !list.contains(f) {
                list.push(*f);
            }
        }
        if list.len() > 50 {
            *list = before;
            anyhow::bail!("more than 50 unlock flags; unchanged");
        }
        Ok(format!("unlock flags +{add:?} -{clear:?}"))
    }

    /// The decoded image of `payload`: becomes the edit object if `payload` is still the served
    /// profile, refreshes the summary, and reports what the change means: an activity started, or
    /// completed (its reward's unlock flags and reputation then apply). The store's reputation is
    /// then folded into the object ([`Store::sync_reputation`]); if that changed it, the object is
    /// stale and the caller pushes it.
    pub fn adopt_object(&mut self, payload: &[u8], object: Vec<u8>) -> anyhow::Result<Vec<String>> {
        anyhow::ensure!(object.len() == layout::OBJECT_BYTES, "a {}-byte profile object", object.len());
        if self.chr().profile.as_deref() != Some(payload) {
            return Ok(vec!["a decoded profile that is no longer the served one: ignored".into()]);
        }
        let mut object = object;
        // D1_LIGHT_FROM_GEAR: a delivered profile with the override is cleared in the object; the
        // object is then stale, so the next push or serve re-encodes it without the override.
        let light_cleared = light_from_gear() && clear_stat_override(&mut object);
        let new = summarize(&object, &self.curves);
        let revision = self.record.revision + 1;
        let old = self.chr().summary.clone();
        // The new object first, so a completion's reputation lands in it rather than in the
        // object it replaces.
        let c = self.chr_mut();
        c.profile_object = Some(object);
        c.summary = Some(new.clone());
        if light_cleared {
            c.profile_stale = true;
            log_light_override_off();
        }
        let mut events = Vec::new();
        let was = old.as_ref().and_then(|o| o.activity);
        if let Some((activity, completed)) = new.activity {
            if !completed && was != Some((activity, false)) {
                self.chr_mut().current = Some(Current { activity, xp_at_start: new.xp });
                self.chr_mut().started.insert(activity, revision);
                events.push(format!("activity {activity} started at {} XP", new.xp));
            }
            if completed && was != Some((activity, true)) {
                self.chr_mut().current = None;
                events.extend(self.record_completion(activity, new.xp, new.level, revision));
            }
        }
        match self.sync_reputation() {
            Ok(true) => events.push("the store's reputation was folded into the profile (push due)".into()),
            Ok(false) => {}
            Err(e) => events.push(format!("⛔ reputation not folded into the profile: {e}")),
        }
        Ok(events)
    }

    /// One completion of `activity` in the record: its count, its reward row's unlock flags and
    /// reputation. Called when field [6] shows it completed, and for a completion aside
    /// ([`Command::CompleteAside`]), which leaves field [6] alone.
    fn record_completion(&mut self, activity: u16, xp: u64, level: u32, revision: u64) -> Vec<String> {
        let mut events = Vec::new();
        let entry = self.chr_mut().completions.entry(activity).or_default();
        entry.count += 1;
        entry.xp_after = xp;
        entry.revision = revision;
        events.push(format!("activity {activity} completed ({xp} XP, level {level})"));
        if let Some(r) = self.rewards.0.get(&activity).cloned() {
            match self.change_unlock_flags(&r.unlock_add, &r.unlock_clear) {
                Ok(w) if !w.is_empty() => events.push(w),
                Ok(_) => {}
                Err(e) => events.push(format!("⛔ {e}")),
            }
            for (name, amount) in &r.reputation {
                events.push(self.add_reputation(name, *amount));
            }
            if r.status != "sourced" {
                events.push(format!("reward row {activity} is a {}: {}", r.status, r.source));
            }
        }
        events
    }

    /// Whether `activity` was completed in its current run: a completion recorded at or after the
    /// revision it last started at (any completion, when it never started in this record). Run
    /// fg2j: the one-slot field [6] check let the grant complete 165 a second time, with its XP,
    /// once the stand-in's completion of 164 had replaced 165's record.
    pub fn completed_this_run(&self, activity: u16) -> bool {
        let c = self.chr();
        match (c.completions.get(&activity), c.started.get(&activity)) {
            (Some(done), Some(start)) => done.revision >= *start,
            (Some(_), None) => true,
            (None, _) => false,
        }
    }

    /// `D1_LIGHT_FROM_GEAR` at sign-on: the stored profile without its stat override. The decoded
    /// object is edited and marked stale (the caller re-encodes); with only the payload, it is
    /// decoded first. A profile that does not decode is served as stored. Returns whether the
    /// profile changed.
    pub fn clear_light_override_at_signon(&mut self, decode: impl FnOnce(&[u8]) -> anyhow::Result<Vec<u8>>) -> bool {
        if !light_from_gear() {
            return false;
        }
        let mut object = match (self.chr().profile_object.clone(), self.chr().profile.clone()) {
            (Some(o), _) => o,
            (None, Some(p)) => match decode(&p) {
                Ok(o) if o.len() == layout::OBJECT_BYTES => o,
                Ok(o) => {
                    tracing::warn!("      ⛔ player store: the stored profile decoded to {} bytes, not {}; its Light override stays", o.len(), layout::OBJECT_BYTES);
                    return false;
                }
                Err(e) => {
                    tracing::warn!("      ⛔ player store: the stored profile did not decode ({e:#}); its Light override stays");
                    return false;
                }
            },
            (None, None) => return false,
        };
        if !clear_stat_override(&mut object) {
            return false;
        }
        let c = self.chr_mut();
        c.profile_object = Some(object);
        c.profile_stale = true;
        log_light_override_off();
        true
    }

    /// Fold the store's reputation into the decoded profile through each curve's exported runtime
    /// index (#322's `progression-index.tsv`). The store's total is authoritative: an object that
    /// lacks it (an older payload delivered late, a vendor's profile) gets it back. Pending grants,
    /// made while no object was decoded, are deltas on top of what the object already holds, so a
    /// seeded profile's own reputation is kept. Works on a copy, so a full progression table or an
    /// unrepresentable total changes nothing. Returns whether the object changed (it is then
    /// stale). Without a decoded object nothing happens and pending grants keep waiting.
    pub fn sync_reputation(&mut self) -> anyhow::Result<bool> {
        let Some(mut object) = self.chr().profile_object.clone() else { return Ok(false) };
        if self.chr().progress.is_empty() {
            return Ok(false);
        }
        let entries = progression::progressions(&object);
        let mut applied = Vec::new();
        for (name, saved) in &self.chr().progress {
            let Some(index) = self.curves.by_name(name).and_then(|c| c.runtime_index) else { continue };
            let pending = self.chr().reputation_pending.get(name).copied().unwrap_or(0);
            let native = entries.get(&index).map(|p| u64::from(p.0));
            let total = saved.saturating_sub(pending).max(native.unwrap_or(0)).checked_add(pending)
                .and_then(|t| u32::try_from(t).ok())
                .ok_or_else(|| anyhow::anyhow!("{name}: reputation overflow"))?;
            if native != Some(u64::from(total)) {
                progression::set_progress(&mut object, index, total)?;
            }
            applied.push((name.clone(), total));
        }
        let changed = self.chr().profile_object.as_ref() != Some(&object);
        let summary = summarize(&object, &self.curves);
        let c = self.chr_mut();
        c.profile_object = Some(object);
        c.summary = Some(summary);
        c.profile_stale |= changed;
        for (name, total) in applied {
            c.reputation_pending.remove(&name);
            c.progress.insert(name, u64::from(total));
        }
        Ok(changed)
    }

    /// D1 `D1_CHARACTER_USER_DATA`: the kept 702 image into the profile object before it is served
    /// (decoded from the payload when no object is held); flags a re-encode when it changed.
    pub fn apply_character_user_data_at_signon(&mut self, decode: impl FnOnce(&[u8]) -> anyhow::Result<Vec<u8>>) -> bool {
        if !crate::character_user_data::enabled() {
            return false;
        }
        let Some(image) = self.chr().character_user_data.clone() else { return false };
        let mut object = match self.chr().profile_object.clone() {
            Some(o) => o,
            None => {
                let Some(payload) = self.chr().profile.clone() else { return false };
                match decode(&payload) {
                    Ok(o) => o,
                    Err(e) => {
                        tracing::warn!("      ⛔ player store: the stored profile did not decode for the character user data ({e:#})");
                        return false;
                    }
                }
            }
        };
        if object.len() != layout::OBJECT_BYTES || !crate::character_user_data::apply(&mut object, &image) {
            return false;
        }
        let c = self.chr_mut();
        c.profile_object = Some(object);
        c.profile_stale = true;
        tracing::warn!("      💾 D1_CHARACTER_USER_DATA: the kept character user data goes out with the profile");
        true
    }

    /// D1 `D1_UNLOCK_SLOTS=1` (off otherwise): the game's own rule, a weapon slot opens the first time
    /// the character holds a weapon for it ([`crate::vendors::purchase::open_weapon_slot`], #776). A
    /// store saved before the pickup rule existed can hold a special or heavy weapon behind a padlock.
    /// At sign-on the stored inventory is read: a slot whose weapon bucket (0x02 primary, 0x03 special,
    /// 0x04 heavy) holds an item gets its completion sub set to 2 ([`unlock_slots`]); an empty bucket
    /// stays padlocked. Flags a re-encode when one changed.
    pub fn unlock_slots_at_signon(&mut self, decode: impl FnOnce(&[u8]) -> anyhow::Result<Vec<u8>>) -> bool {
        if !unlock_slots_enabled() {
            return false;
        }
        if let Some(m) = self.chr().summary.as_ref() {
            let held = |bucket: u8| weapon_bucket_slots(bucket).is_some_and(|r| m.inventory.iter().any(|(slot, ..)| r.contains(slot)));
            let open = |bucket: u8| {
                crate::vendors::purchase::weapon_slot_sub(bucket).is_some_and(|(sub, _)| m.completion_subs.get(&sub) == Some(&2))
            };
            if WEAPON_BUCKETS.iter().all(|&b| open(b) || !held(b)) {
                return false;
            }
        }
        let mut object = match self.chr().profile_object.clone() {
            Some(o) => o,
            None => {
                let Some(payload) = self.chr().profile.clone() else { return false };
                match decode(&payload) {
                    Ok(o) => o,
                    Err(e) => {
                        tracing::warn!("      ⛔ player store: the stored profile did not decode for the weapon slots ({e:#})");
                        return false;
                    }
                }
            }
        };
        if !unlock_slots(&mut object) {
            return false;
        }
        let c = self.chr_mut();
        c.profile_object = Some(object);
        c.profile_stale = true;
        tracing::warn!("      🔓 D1_UNLOCK_SLOTS: the weapon slots the inventory holds an item for are open");
        true
    }

    /// Sign-on: an emblem the character holds but has not equipped (equipped[12] empty: an emblem
    /// given before emblems could be equipped) is equipped, the first one the emblem bucket holds.
    /// The profile is decoded for it only when the summary shows no emblem equipped and no object is
    /// held; a decode failure leaves everything as it was. The object is then stale (the caller
    /// re-encodes it). Returns whether it equipped one.
    pub fn equip_held_emblem_at_signon(&mut self, decode: impl FnOnce(&[u8]) -> anyhow::Result<Vec<u8>>) -> bool {
        if self.chr().summary.as_ref().is_some_and(|m| m.equipped.iter().any(|(i, _)| *i as usize == EMBLEM_INDEX)) {
            return false;
        }
        // With a summary, the inventory says cheaply whether the emblem bucket holds anything.
        if let (Some(m), Some(slots)) = (self.chr().summary.as_ref(), emblem_slots()) {
            if !m.inventory.iter().any(|(slot, ..)| slots.contains(slot)) {
                return false;
            }
        }
        let mut object = match self.chr().profile_object.clone() {
            Some(o) => o,
            None => {
                let Some(payload) = self.chr().profile.clone() else { return false };
                match decode(&payload) {
                    Ok(o) => o,
                    Err(e) => {
                        tracing::warn!("      ⛔ player store: the stored profile did not decode for the emblem ({e:#}); nothing equipped");
                        return false;
                    }
                }
            }
        };
        if object.len() != layout::OBJECT_BYTES {
            return false;
        }
        let Some((soid, content)) = equip_held_emblem(&mut object) else { return false };
        let summary = summarize(&object, &self.curves);
        let c = self.chr_mut();
        c.profile_object = Some(object);
        c.summary = Some(summary);
        c.profile_stale = true;
        tracing::warn!("      💾 the emblem {content} (instance {soid:#x}) was held, not equipped: equipped at index {EMBLEM_INDEX}");
        true
    }

    /// Sign-on (`D1_ITEMS_MATCH_PROFILE`, on unless "0"): every instance the profile's item slots
    /// hold must have an item element that names the same item. The client takes an item's
    /// definition (equippable, bucket, class) from its element's content (+0x24), so an element that
    /// names another item makes the client refuse to equip that instance and it never sends the
    /// equip; a slot instance with no element at all disappears once swapped out. Both were seen
    /// on a saved Guardian on Our servers (originals staged in file order against a profile that
    /// listed them differently; a loot-granted Khvostov never minted). A mismatched element gets
    /// the slot's content and instance; a missing one is built from the item template, as a
    /// purchase's is. Returns the number of elements written; failures are logged and the stored
    /// elements stay.
    pub fn match_items_to_profile_at_signon(
        &mut self,
        decode_profile: impl FnOnce(&[u8]) -> anyhow::Result<Vec<u8>>,
        decode_item: impl Fn(&[u8]) -> anyhow::Result<Vec<u8>>,
        encode_item: impl Fn(&[u8]) -> anyhow::Result<Vec<u8>>,
        template: Option<&[u8]>,
    ) -> usize {
        if !items_match_profile_enabled() {
            return 0;
        }
        let object = match self.chr().profile_object.clone() {
            Some(o) => o,
            None => {
                let Some(payload) = self.chr().profile.clone() else { return 0 };
                match decode_profile(&payload) {
                    Ok(o) => o,
                    Err(e) => {
                        tracing::warn!("      ⛔ player store: the stored profile did not decode to check its items ({e:#})");
                        return 0;
                    }
                }
            }
        };
        if object.len() != layout::OBJECT_BYTES {
            return 0;
        }
        let items: BTreeMap<u64, Vec<u8>> = self.chr().items.iter().map(|i| (i.soid, i.element.clone())).collect();
        let fixes = items_matching_profile(&object, &items, decode_item, encode_item, template);
        let mut written = 0;
        for fix in fixes {
            match fix {
                Ok((soid, element, note)) => {
                    tracing::warn!("      💾 item {soid:#x}: {note}");
                    self.put_item(soid, &element);
                    written += 1;
                }
                Err(e) => tracing::warn!("      ⛔ item check: {e:#}"),
            }
        }
        written
    }

    /// Sign-on: the store holds only the served bytes (a reputation saved while no profile object
    /// was decoded, p1b/p2), so [`Store::sync_reputation`] has nothing to work on. With reputation
    /// progress or pending grants, decode the stored profile, fold the reputation in and serve the
    /// re-encoded object. A decode or encode failure serves the stored bytes unchanged (⛔ logged,
    /// the sign-on never fails) and the pending grants stay pending. Returns whether the served
    /// profile changed; the caller saves the record.
    pub fn fold_reputation_at_signon(
        &mut self,
        decode: impl FnOnce(&[u8]) -> anyhow::Result<Vec<u8>>,
        encode: impl FnOnce(&[u8]) -> anyhow::Result<Vec<u8>>,
    ) -> bool {
        if self.chr().profile_object.is_some() || (self.chr().progress.is_empty() && self.chr().reputation_pending.is_empty()) {
            return false;
        }
        let Some(payload) = self.chr().profile.clone() else { return false };
        let object = match decode(&payload) {
            Ok(o) if o.len() == layout::OBJECT_BYTES => o,
            Ok(o) => {
                tracing::warn!("      ⛔ player store: the stored profile decoded to {} bytes, not {}; serving it as stored, the reputation waits", o.len(), layout::OBJECT_BYTES);
                return false;
            }
            Err(e) => {
                tracing::warn!("      ⛔ player store: the stored profile did not decode ({e:#}); serving it as stored, the reputation waits");
                return false;
            }
        };
        let (progress, pending, summary, stale) = {
            let c = self.chr();
            (c.progress.clone(), c.reputation_pending.clone(), c.summary.clone(), c.profile_stale)
        };
        let restore = |s: &mut Store| {
            let c = s.chr_mut();
            c.profile_object = None;
            c.progress = progress.clone();
            c.reputation_pending = pending.clone();
            c.summary = summary.clone();
            c.profile_stale = stale;
        };
        self.chr_mut().profile_object = Some(object);
        let changed = match self.sync_reputation() {
            Ok(changed) => changed,
            Err(e) => {
                tracing::warn!("      ⛔ player store: reputation not folded into the stored profile ({e:#}); serving it as stored");
                restore(self);
                return false;
            }
        };
        if !changed {
            return false;
        }
        let object = self.chr().profile_object.clone().unwrap_or_default();
        match encode(&object) {
            Ok(encoded) => {
                let c = self.chr_mut();
                c.profile = Some(encoded);
                c.profile_source = "store".into();
                c.profile_stale = false;
                tracing::warn!("      💾 the stored profile carries the store's reputation at sign-on");
                true
            }
            Err(e) => {
                tracing::warn!("      ⛔ player store: the profile with its reputation did not encode ({e:#}); serving it as stored");
                restore(self);
                false
            }
        }
    }

    /// Reputation into the profile through the curve's exported runtime index; the object is then
    /// stale and [`push_profile`] delivers it. Without a decoded object the grant waits as a
    /// pending delta until one is adopted. A curve without a runtime index stays in the store
    /// only, and says so.
    pub fn add_reputation(&mut self, name: &str, amount: u32) -> String {
        let Some(curve) = self.curves.by_name(name).cloned() else {
            return format!("⛔ no progression curve named {name}");
        };
        if let Err(e) = self.sync_reputation() {
            return format!("⛔ {e}; reputation unchanged");
        }
        let native = curve.runtime_index.and_then(|index| self.chr().profile_object.as_ref()
            .and_then(|o| progression::progressions(o).get(&index).map(|p| u64::from(p.0))))
            .unwrap_or(0);
        let existing = native.max(self.chr().progress.get(name).copied().unwrap_or(0));
        let Some(total) = existing.checked_add(u64::from(amount)).filter(|n| *n <= u64::from(u32::MAX)) else {
            return format!("⛔ {name}: reputation overflow; unchanged");
        };
        let suffix = match (curve.runtime_index, self.chr().profile_object.clone()) {
            (Some(index), Some(mut object)) => {
                if let Err(e) = progression::set_progress(&mut object, index, total as u32) {
                    return format!("⛔ {e}; reputation unchanged");
                }
                let summary = summarize(&object, &self.curves);
                let c = self.chr_mut();
                c.profile_object = Some(object);
                c.summary = Some(summary);
                c.profile_stale = true;
                format!("; profile progression {index} (push due)")
            }
            (Some(index), None) => {
                *self.chr_mut().reputation_pending.entry(name.to_string()).or_default() += u64::from(amount);
                format!("; progression {index} waits for the decoded profile")
            }
            (None, _) => "; kept in the store only (no runtime index)".to_string(),
        };
        self.chr_mut().progress.insert(name.to_string(), total);
        let message = format!("{name} +{amount} = {total} (rank {} -> {}){suffix}", curve.level(existing), curve.level(total));
        self.touch(&message);
        message
    }

    /// Note every vendor reset since the last look (epoch minutes `now`).
    pub fn roll_vendor_resets(&mut self, schedules: &VendorResets, now: i64) -> Vec<String> {
        let mut out = Vec::new();
        for v in &schedules.0 {
            let last = v.last_reset(now);
            match self.record.account.vendor_resets.insert(v.vendor_hash, last) {
                Some(prev) if prev < last => out.push(format!("{} ({}) reset since r{}; next at epoch minute {}",
                                                               v.name, v.vendor_hash, self.record.revision, v.next_reset(now))),
                _ => {}
            }
        }
        out
    }

}

// ── the trait the other streams plug into ───────────────────────────────────────────────────

/// The first item instance a purchase mints when the store has none recorded (vendor.rs's too).
pub const FIRST_ITEM_SOID: u64 = 0xD100_0000_0000_0601;

/// Glimmer's 56578 content index (the account's slot 308 holds it).
pub const GLIMMER_CONTENT: u16 = 869;
/// ⭐ D1's Glimmer cap: 25,000 (the manifest's `maxStackSize`, `rewards::currencies::cap`; the
/// live Tower capture's wallet stopped there, notes/d1-live-captures-patrol-tower-2026-11-06.md).
/// Glimmer beyond it is lost, as in the game.
pub const GLIMMER_CAP: u32 = 25_000;

/// `after` for `content` once its cap holds: a gain stops at the cap (a wallet already above it,
/// from an older record, is not taken down), a spend is never changed.
pub fn capped(content: u16, have: u32, after: i64) -> i64 {
    if content == GLIMMER_CONTENT && after > i64::from(have) {
        after.min(i64::from(GLIMMER_CAP.max(have)))
    } else {
        after
    }
}

/// The persistent player store as the other streams see it: one account and the character signed
/// on. [`Store`] implements it on disk ([`Store::open`]) or in memory ([`Store::in_memory`]);
/// [`with_store`] lends the responder's. Mutators change the in-memory record only: an important
/// event then calls [`PlayerStore::save_now`], anything else [`PlayerStore::mark_dirty`] (the
/// periodic save). Values the client reads from the profile object (XP, completions) are edited
/// there and flagged for re-encoding ([`Character::profile_stale`]).
///
/// Streams: I (vendors, inventory, bounties), M (rewards, Light, Grimoire), J (checkpoints),
/// H (identity). notes/ps4-56578-player-store-2026-11-05.md has the table.
#[allow(dead_code)] // an entry point for streams I, M, J and H; not called by the responder yet
pub trait PlayerStore {
    // ── identity (H) ──
    fn identity(&self) -> Identity;
    /// The player name the identity is filed under (empty for an unnamed store).
    fn player(&self) -> &str;

    // ── persistence ──
    /// Save now (an important event); whatever waited for the periodic save goes with it.
    fn save_now(&mut self, what: &str) -> anyhow::Result<()>;
    /// Note a change for the periodic save.
    fn mark_dirty(&mut self, what: &str);

    // ── inventory and vendors (I) ──
    fn items(&self) -> &[Item];
    /// Add an item instance, or replace its element.
    fn put_item(&mut self, soid: u64, element: &[u8]);
    /// Whether it was there.
    fn remove_item(&mut self, soid: u64) -> bool;
    /// A fresh item instance SOID (never handed out before on this account).
    fn mint_item_soid(&mut self) -> u64;
    /// The quantity of a currency or material held in the account's slots (by content index).
    fn currency(&self, content: u16) -> u32;
    /// Add `delta` (negative: spend). Refuses to go below zero, or to add a content no slot holds.
    fn adjust_currency(&mut self, content: u16, delta: i64) -> anyhow::Result<u32>;
    fn refunds(&self) -> &[Refund];
    fn push_refund(&mut self, r: Refund);
    /// Take back the refund record for `instance` if it hasn't expired at `now` (the 901's clock).
    fn take_refund(&mut self, instance: u64, now: u64) -> Option<Refund>;
    /// How long a purchase from `vendor_hash` can be returned, in seconds (None: never). From the
    /// manifest: Eververse and Silver Dust, 15 minutes.
    fn refund_window(&self, vendor_hash: u32, item_hash: Option<u32>) -> Option<u64>;
    fn bounties(&self) -> &BTreeMap<u32, Bounty>;
    fn put_bounty(&mut self, b: Bounty);
    fn remove_bounty(&mut self, item_hash: u32) -> Option<Bounty>;
    /// Record the resets since the last look (epoch minutes); returns those that happened.
    fn roll_vendor_resets(&mut self, schedules: &VendorResets, now: i64) -> Vec<String>;

    // ── rewards, Light, Grimoire (M) ──
    /// character_level + character_prestige progress (None until the profile is decoded).
    fn xp(&self) -> Option<u64>;
    /// XP through the curves into the profile object (level 40 = 346,000, then prestige).
    fn add_xp(&mut self, amount: u32) -> anyhow::Result<XpGrant>;
    /// Reputation (rank progress) by progression name; returns what changed.
    fn add_reputation(&mut self, progression: &str, amount: u32) -> String;
    /// `(progress, rank)` for a progression the store keeps.
    fn reputation(&self, progression: &str) -> Option<(u64, u32)>;
    fn light(&self) -> Option<u32>;
    fn set_light(&mut self, light: Option<u32>);
    /// The account's Grimoire score (the sum of its cards' scores).
    fn grimoire_score(&self) -> u32;
    /// Whether the card is new.
    fn add_grimoire_card(&mut self, card: u32, score: u32) -> bool;
    fn completions(&self) -> &BTreeMap<u16, Completion>;
    fn unlock_flags(&self) -> Option<&[u16]>;
    fn change_unlock_flags(&mut self, add: &[u16], clear: &[u16]) -> anyhow::Result<String>;

    // ── checkpoints (J) ──
    fn checkpoint(&self, activity: u16) -> Option<&Checkpoint>;
    fn set_checkpoint(&mut self, activity: u16, step: &str);
    fn clear_checkpoint(&mut self, activity: u16) -> bool;
    /// The reset week `encounter`'s loot was last paid in `activity` (None: never).
    fn lockout_week(&self, activity: u16, encounter: &str) -> Option<u64>;
    /// Record that `encounter`'s loot was paid in reset week `week`.
    fn set_lockout(&mut self, activity: u16, encounter: &str, week: u64);

    // ── open attributes (any stream): the character's `attributes` map ──
    fn character_attribute(&self, key: &str) -> Option<&Value>;
    fn set_character_attribute(&mut self, key: &str, value: Value);

    // ── stream O2: delivery into the client's buckets ──
    /// Add `delta` (negative: take) of the stack item `content` in client bucket `bucket` (an
    /// ordinal of `vendor::BUCKETS`): an account bucket's slots (`account.slots`), or a character
    /// bucket's profile slots (the decoded profile object, which is then stale). The slot already
    /// holding `content` first, else the bucket's first free slot. Returns the new quantity.
    fn deliver_stack(&mut self, content: u16, bucket: u8, delta: i64) -> anyhow::Result<u32>;
    /// Put a new instance `soid` of `content` into a free slot of `bucket` and keep its element.
    /// Returns the slot.
    fn deliver_instance(&mut self, content: u16, bucket: u8, soid: u64, element: &[u8]) -> anyhow::Result<u16>;
}

impl PlayerStore for Store {
    fn identity(&self) -> Identity {
        Identity { account: self.record.account_soid, character: self.character, profile: self.chr().profile_soid }
    }

    fn player(&self) -> &str {
        &self.record.player
    }

    fn save_now(&mut self, what: &str) -> anyhow::Result<()> {
        self.save(what)
    }

    fn mark_dirty(&mut self, what: &str) {
        self.touch(what)
    }

    fn items(&self) -> &[Item] {
        &self.chr().items
    }

    fn put_item(&mut self, soid: u64, element: &[u8]) {
        Store::put_item(self, soid, element)
    }

    fn remove_item(&mut self, soid: u64) -> bool {
        let before = self.chr().items.len();
        Store::remove_item(self, soid);
        self.chr().items.len() != before
    }

    fn mint_item_soid(&mut self) -> u64 {
        let next = self.record.account.next_item_soid.unwrap_or(FIRST_ITEM_SOID);
        self.record.account.next_item_soid = Some(next + 1);
        next
    }

    fn currency(&self, content: u16) -> u32 {
        // The account's slots, plus the character's profile stacks (materials, Vanguard and
        // Crucible Marks, Silver Dust: character buckets) when the profile object is decoded.
        let account: u32 = self.record.account.slots.values().filter(|(c, _)| *c == content).map(|(_, q)| *q).sum();
        let profile: u32 = self.chr().profile_object.as_deref().map_or(0, |p| {
            (0..PROFILE_SLOT_COUNT).filter(|s| profile_slot_fits(p, *s)).map(|s| crate::vendor::profile_entry(p, s))
                .filter(|(c, _)| *c == content).map(|(_, q)| q).sum()
        });
        account.saturating_add(profile)
    }

    fn adjust_currency(&mut self, content: u16, delta: i64) -> anyhow::Result<u32> {
        let slot = self.record.account.slots.iter_mut().find(|(_, (c, _))| *c == content)
            .ok_or_else(|| anyhow::anyhow!("no account slot holds content {content}"))?;
        let after = capped(content, slot.1 .1, i64::from(slot.1 .1) + delta);
        anyhow::ensure!((0..=i64::from(u32::MAX)).contains(&after), "content {content}: {} {delta:+} is out of range", slot.1 .1);
        slot.1 .1 = after as u32;
        Ok(after as u32)
    }

    fn refunds(&self) -> &[Refund] {
        &self.record.account.refunds
    }

    fn push_refund(&mut self, r: Refund) {
        self.record.account.refunds.push(r)
    }

    fn take_refund(&mut self, instance: u64, now: u64) -> Option<Refund> {
        let refunds = &mut self.record.account.refunds;
        let i = refunds.iter().position(|r| r.instance == instance && now < r.expires)?;
        Some(refunds.remove(i))
    }

    fn refund_window(&self, vendor_hash: u32, item_hash: Option<u32>) -> Option<u64> {
        self.refund_policies.window_secs(vendor_hash, item_hash)
    }

    fn bounties(&self) -> &BTreeMap<u32, Bounty> {
        &self.chr().bounties
    }

    fn put_bounty(&mut self, b: Bounty) {
        self.chr_mut().bounties.insert(b.item_hash, b);
    }

    fn remove_bounty(&mut self, item_hash: u32) -> Option<Bounty> {
        self.chr_mut().bounties.remove(&item_hash)
    }

    fn roll_vendor_resets(&mut self, schedules: &VendorResets, now: i64) -> Vec<String> {
        Store::roll_vendor_resets(self, schedules, now)
    }

    fn xp(&self) -> Option<u64> {
        self.chr().profile_object.as_ref().map(|o| progression::total_xp(o, &self.curves))
    }

    fn add_xp(&mut self, amount: u32) -> anyhow::Result<XpGrant> {
        let curves = self.curves.clone();
        // On a copy: a refused prestige entry (a full table) must not leave the level part
        // applied, or a caller's retry (bridge_progressions re-queues) would pay it twice.
        let mut obj = self.chr().profile_object.clone().ok_or_else(|| anyhow::anyhow!("the profile is not decoded yet"))?;
        let g = progression::add_xp(&mut obj, &curves, amount)?;
        let summary = summarize(&obj, &curves);
        let c = self.chr_mut();
        c.profile_object = Some(obj);
        c.profile_stale = true;
        c.summary = Some(summary);
        Ok(g)
    }

    fn add_reputation(&mut self, progression: &str, amount: u32) -> String {
        Store::add_reputation(self, progression, amount)
    }

    fn reputation(&self, progression: &str) -> Option<(u64, u32)> {
        let p = *self.chr().progress.get(progression)?;
        Some((p, self.curves.by_name(progression)?.level(p)))
    }

    fn light(&self) -> Option<u32> {
        self.chr().light
    }

    fn set_light(&mut self, light: Option<u32>) {
        self.chr_mut().light = light;
    }

    fn grimoire_score(&self) -> u32 {
        self.record.account.grimoire.values().sum()
    }

    fn add_grimoire_card(&mut self, card: u32, score: u32) -> bool {
        self.record.account.grimoire.insert(card, score).is_none()
    }

    fn completions(&self) -> &BTreeMap<u16, Completion> {
        &self.chr().completions
    }

    fn unlock_flags(&self) -> Option<&[u16]> {
        self.record.account.unlock_flags.as_deref()
    }

    fn change_unlock_flags(&mut self, add: &[u16], clear: &[u16]) -> anyhow::Result<String> {
        Store::change_unlock_flags(self, add, clear)
    }

    fn checkpoint(&self, activity: u16) -> Option<&Checkpoint> {
        self.chr().checkpoints.get(&activity)
    }

    fn set_checkpoint(&mut self, activity: u16, step: &str) {
        let revision = self.record.revision + 1;
        self.chr_mut().checkpoints.insert(activity, Checkpoint { step: step.to_string(), revision });
    }

    fn clear_checkpoint(&mut self, activity: u16) -> bool {
        self.chr_mut().checkpoints.remove(&activity).is_some()
    }

    fn lockout_week(&self, activity: u16, encounter: &str) -> Option<u64> {
        self.chr().lockouts.get(&activity)?.get(encounter).copied()
    }

    fn set_lockout(&mut self, activity: u16, encounter: &str, week: u64) {
        self.chr_mut().lockouts.entry(activity).or_default().insert(encounter.to_string(), week);
    }

    fn character_attribute(&self, key: &str) -> Option<&Value> {
        self.chr().attributes.get(key)
    }

    fn set_character_attribute(&mut self, key: &str, value: Value) {
        self.chr_mut().attributes.insert(key.to_string(), value);
    }

    fn deliver_stack(&mut self, content: u16, bucket: u8, delta: i64) -> anyhow::Result<u32> {
        let (first, n, scope) = crate::vendor::bucket(bucket).ok_or_else(|| anyhow::anyhow!("unknown client bucket {bucket:#x}"))?;
        if scope == 1 {
            let slots = &mut self.record.account.slots;
            let slot = (first..first + n).find(|s| slots.get(s).is_some_and(|e| e.0 == content))
                .or_else(|| (delta > 0).then(|| (first..first + n).find(|s| !slots.contains_key(s))).flatten())
                .ok_or_else(|| anyhow::anyhow!("account bucket {bucket:#x}: no slot holds content {content} and none is free"))?;
            let have = slots.get(&slot).map_or(0, |e| e.1);
            let after = capped(content, have, i64::from(have) + delta);
            anyhow::ensure!((0..=i64::from(u32::MAX)).contains(&after), "content {content}: {have} {delta:+} is out of range");
            slots.insert(slot, (content, after as u32));
            return Ok(after as u32);
        }
        let c = self.chr_mut();
        let obj = c.profile_object.as_mut().ok_or_else(|| anyhow::anyhow!("character bucket {bucket:#x}: no decoded profile to put content {content} in"))?;
        let slot = (first..first + n).filter(|s| profile_slot_fits(obj, *s)).find(|s| crate::vendor::profile_entry(obj, *s).0 == content)
            .or_else(|| (delta > 0).then(|| (first..first + n).filter(|s| profile_slot_fits(obj, *s)).find(|s| crate::vendor::profile_entry(obj, *s).0 == 0xFFFF)).flatten())
            .ok_or_else(|| anyhow::anyhow!("character bucket {bucket:#x}: no slot holds content {content} and none is free"))?;
        let have = crate::vendor::profile_entry(obj, slot).1;
        let after = i64::from(if crate::vendor::profile_entry(obj, slot).0 == content { have } else { 0 }) + delta;
        anyhow::ensure!((0..=i64::from(u32::MAX)).contains(&after), "content {content}: {have} {delta:+} is out of range");
        let e = crate::vendor::PROFILE_SLOTS + 32 * slot as usize;
        if after == 0 {
            // An emptied stack frees its slot, as a purchase's price does (vendor::apply).
            obj[e..e + 2].copy_from_slice(&[0xFF, 0xFF]);
        } else {
            obj[e..e + 2].copy_from_slice(&content.to_le_bytes());
        }
        obj[e + 8..e + 16].fill(0);
        obj[e + 0x10..e + 0x14].copy_from_slice(&(after as u32).to_le_bytes());
        c.profile_stale = true;
        Ok(after as u32)
    }

    fn deliver_instance(&mut self, content: u16, bucket: u8, soid: u64, element: &[u8]) -> anyhow::Result<u16> {
        let (first, n, scope) = crate::vendor::bucket(bucket).ok_or_else(|| anyhow::anyhow!("unknown client bucket {bucket:#x}"))?;
        let slot = if scope == 1 {
            let a = &mut self.record.account;
            let slot = (first..first + n).find(|s| !a.slots.contains_key(s))
                .ok_or_else(|| anyhow::anyhow!("account bucket {bucket:#x} is full"))?;
            a.slots.insert(slot, (content, 1));
            a.slot_instances.insert(slot, soid);
            slot
        } else {
            let c = self.chr_mut();
            let obj = c.profile_object.as_mut().ok_or_else(|| anyhow::anyhow!("character bucket {bucket:#x}: no decoded profile to put {soid:#x} in"))?;
            let slot = (first..first + n).filter(|s| profile_slot_fits(obj, *s)).find(|s| crate::vendor::profile_entry(obj, *s).0 == 0xFFFF)
                .ok_or_else(|| anyhow::anyhow!("character bucket {bucket:#x} is full"))?;
            // The entry a purchase writes (vendor::apply): content, instance, quantity 1.
            let e = crate::vendor::PROFILE_SLOTS + 32 * slot as usize;
            obj[e..e + 2].copy_from_slice(&content.to_le_bytes());
            obj[e + 8..e + 16].copy_from_slice(&soid.to_le_bytes());
            obj[e + 0x10..e + 0x14].copy_from_slice(&1u32.to_le_bytes());
            // F49 (run agr31): a weapon that reaches an empty weapon slot is equipped, as a pickup is
            // in the game: the loot cache's special weapon goes straight to the special slot ("Push
            // Triangle to swap to your special weapon"). Delivered unequipped, it did not show.
            if (0x02..=0x04).contains(&bucket) {
                if let Some(index) = crate::vendor::equipped_index(bucket) {
                    let at = crate::progression::layout::EQUIPPED + 8 * index;
                    if obj.len() >= at + 8 && obj[at..at + 8] == [0u8; 8] {
                        obj[at..at + 8].copy_from_slice(&soid.to_le_bytes());
                        tracing::warn!("      💾 rewards: {soid:#x} equipped at index {index} (its bucket {bucket:#x} had none)");
                    }
                }
                // The first weapon for a slot opens it, as `deliver` does for a purchase or a give:
                // a loot drop is how a player finds their first special or heavy weapon in the game.
                if crate::vendors::purchase::slot_unlock_enabled() {
                    if let Some((sub, name)) = crate::vendors::purchase::weapon_slot_sub(bucket) {
                        let at = crate::progression::layout::COMPLETIONS + usize::from(sub);
                        if usize::from(sub) < crate::progression::layout::COMPLETION_BYTES && obj.len() > at && obj[at] != 2 {
                            obj[at] = 2;
                            tracing::warn!("      ⭐ weapon slot: {name} opened (sub {sub}) by content {content}");
                        }
                    }
                }
            }
            c.profile_stale = true;
            slot
        };
        Store::put_item(self, soid, element);
        Ok(slot)
    }
}

/// The profile's inventory slots (`vendor::BUCKETS`' character buckets end below 340).
const PROFILE_SLOT_COUNT: u16 = 340;

fn profile_slot_fits(obj: &[u8], slot: u16) -> bool {
    crate::vendor::PROFILE_SLOTS + 32 * slot as usize + 0x14 <= obj.len()
}

/// The store's view of a profile object.
pub fn summarize(obj: &[u8], curves: &Curves) -> Summary {
    let prog = progression::progressions(obj);
    let at = |name: &str| curves.by_name(name).and_then(|c| Some((c, prog.get(&c.runtime_index?)?.0)));
    let level = at(progression::CHARACTER_LEVEL);
    let prestige = at(progression::CHARACTER_PRESTIGE);
    let u64_at = |at: usize| u64::from_le_bytes(obj[at..at + 8].try_into().unwrap());
    Summary {
        xp: progression::total_xp(obj, curves),
        level: level.map(|(c, x)| c.level(x.into())).unwrap_or(1),
        prestige: prestige.map(|(c, x)| c.level(x.into())).unwrap_or(0),
        progressions: prog.iter().map(|(k, v)| (*k, v.0)).collect(),
        equipped: (0..layout::EQUIPPED_COUNT).filter_map(|i| {
            let s = u64_at(layout::EQUIPPED + 8 * i);
            (s != 0).then(|| (i as u8, soid_key(s)))
        }).collect(),
        inventory: (0..layout::ITEM_SLOT_COUNT).filter_map(|s| {
            let e = layout::ITEM_SLOTS + layout::ITEM_SLOT_STRIDE * s;
            let content = u16::from_le_bytes([obj[e], obj[e + 1]]);
            (content != 0xFFFF).then(|| (s as u16, content, soid_key(u64_at(e + 8)),
                                         u32::from_le_bytes(obj[e + 0x10..e + 0x14].try_into().unwrap())))
        }).collect(),
        activity: progression::activity_record(obj),
        completion_subs: progression::completion_subs(obj),
    }
}

// ── the responder's store ───────────────────────────────────────────────────────────────────

/// The responder's store settings (`D1_STORE*`); None when the store is off.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Config {
    pub dir: PathBuf,
    pub player: String,
    pub save_every: std::time::Duration,
    pub control: Option<PathBuf>,
}

/// Where the store lives when `D1_STORE_DIR` is unset: `%LOCALAPPDATA%\d1reimagined\player-store`,
/// else `$HOME/.d1reimagined/player-store` (never the repository).
pub fn default_dir() -> PathBuf {
    match std::env::var_os("LOCALAPPDATA") {
        Some(d) => PathBuf::from(d).join("d1reimagined").join("player-store"),
        None => PathBuf::from(std::env::var_os("HOME").unwrap_or_else(|| ".".into())).join(".d1reimagined").join("player-store"),
    }
}

impl Config {
    /// `D1_STORE=1` turns it on; `D1_STORE_DIR`, `D1_STORE_PLAYER` (the identity's name, default
    /// `local`), `D1_STORE_SAVE_SECS` (300) and `D1_STORE_CONTROL` set it up.
    pub fn from_vars(var: impl Fn(&str) -> Option<String>) -> Option<Config> {
        if var("D1_STORE").as_deref().map(str::trim) != Some("1") {
            return None;
        }
        let secs = var("D1_STORE_SAVE_SECS").and_then(|v| v.trim().parse::<u64>().ok()).filter(|&n| n > 0).unwrap_or(300);
        Some(Config {
            dir: var("D1_STORE_DIR").filter(|d| !d.is_empty()).map(PathBuf::from).unwrap_or_else(default_dir),
            player: var("D1_STORE_PLAYER").filter(|p| !p.is_empty()).unwrap_or_else(|| "local".into()),
            save_every: std::time::Duration::from_secs(secs),
            control: var("D1_STORE_CONTROL").filter(|p| !p.is_empty()).map(PathBuf::from),
        })
    }

    pub fn from_env() -> Option<Config> {
        Self::from_vars(|k| std::env::var(k).ok())
    }
}

/// Whether the responder runs with the store (`D1_STORE=1`).
pub fn enabled() -> bool {
    Config::from_env().is_some()
}

fn global() -> Option<&'static Mutex<Store>> {
    static G: OnceLock<Option<Mutex<Store>>> = OnceLock::new();
    G.get_or_init(|| {
        let cfg = Config::from_env()?;
        match Store::open_player(&cfg.dir, &cfg.player, Identity::from_env(), &Sources::from_env()) {
            Ok(mut s) => {
                tracing::warn!("      💾 player store ON: {} (player {}, r{}, schema {}, saved every {:?})",
                               s.path().map(|p| p.display().to_string()).unwrap_or_default(), cfg.player,
                               s.record.revision, s.record.schema, cfg.save_every);
                // ⚠ LAB ONLY: D1_STORE_SEED_COMPLETED (run fg2j). Each listed activity the record
                // has no completion of is completed aside in the profile the client gets at
                // sign-on, so the client launches the next story activity itself (A Guardian Rises
                // done: the reveal, 165, launched for real rather than through a remap).
                for index in seed_completed_from(std::env::var("D1_STORE_SEED_COMPLETED").ok().as_deref()) {
                    if s.chr().completions.contains_key(&index) {
                        continue;
                    }
                    match seed_completion(&mut s, index) {
                        Ok(w) => tracing::warn!("      ⚠ D1_STORE_SEED_COMPLETED (lab only): {w}"),
                        Err(e) => tracing::warn!("      ⛔ D1_STORE_SEED_COMPLETED: activity {index} not completed ({e:#})"),
                    }
                }
                // Reputation granted while the profile was undecoded, or a record from before the
                // profile carried it, is folded in first; then a changed object is re-encoded.
                // At sign-on only the served bytes exist: decode them for this (p1b/p2).
                let oracle = crate::vendor::oracle_path();
                s.fold_reputation_at_signon(
                    |p| crate::vendor::decode_object(&oracle, "0x80801743", p, &crate::vendor::unique_name("signon-profile-in")),
                    |o| crate::vendor::encode(&oracle, "0x80801743", o, &crate::vendor::unique_name("signon-profile-out")).map(|e| e.0),
                );
                if let Err(e) = s.sync_reputation() {
                    tracing::warn!("      ⛔ player store: reputation not folded into the profile ({e:#})");
                }
                s.equip_held_emblem_at_signon(|p| crate::vendor::decode_object(&oracle, "0x80801743", p, &crate::vendor::unique_name("signon-emblem")));
                s.clear_light_override_at_signon(|p| crate::vendor::decode_object(&oracle, "0x80801743", p, &crate::vendor::unique_name("signon-light")));
                let template = std::env::var_os("D1_VENDOR_ITEM_TEMPLATE").and_then(|p| std::fs::read(p).ok());
                s.match_items_to_profile_at_signon(
                    |p| crate::vendor::decode_object(&oracle, "0x80801743", p, &crate::vendor::unique_name("signon-items-profile")),
                    |e| crate::vendor::decode_object(&oracle, "0x80801732", e, &crate::vendor::unique_name("signon-item-in")),
                    |o| Ok(crate::vendor::encode(&oracle, "0x80801732", o, &crate::vendor::unique_name("signon-item-out"))?.0),
                    template.as_deref(),
                );
                s.unlock_slots_at_signon(|p| crate::vendor::decode_object(&oracle, "0x80801743", p, &crate::vendor::unique_name("signon-slots")));
                s.apply_character_user_data_at_signon(|p| crate::vendor::decode_object(&oracle, "0x80801743", p, &crate::vendor::unique_name("signon-user-data")));
                if s.chr().profile_stale {
                    match reencode(&mut s) {
                        Ok(()) => tracing::warn!("      💾 the stored profile was edited since it was encoded: re-encoded"),
                        Err(e) => tracing::warn!("      ⛔ player store: re-encoding the edited profile failed ({e:#}); serving the last encoding"),
                    }
                }
                let now = (unix_now() / 60) as i64;
                let resets = s.roll_vendor_resets(&VendorResets::load(), now);
                for r in &resets {
                    tracing::warn!("      💾 vendor reset: {r}");
                }
                if let Err(e) = s.save(&format!("signed on; {} vendor reset(s) since the last session", resets.len())) {
                    tracing::warn!("      ⛔ player store: {e}");
                }
                if let Some(path) = cfg.control.clone() {
                    start_control(path);
                }
                start_periodic_save(cfg.save_every);
                Some(Mutex::new(s))
            }
            Err(e) => {
                tracing::warn!("      ⛔⛔ player store {} NOT USED ({e:#}): serving the fixtures; the record is left as it is", cfg.dir.display());
                None
            }
        }
    }).as_ref()
}

/// `D1_STORE_SEED_COMPLETED=164[,…]`: the activity indices to seed completed (lab only).
pub fn seed_completed_from(value: Option<&str>) -> Vec<u16> {
    value.unwrap_or("").split(',').filter_map(|v| v.trim().parse().ok()).collect()
}

/// Complete `index` aside in `s`'s served profile (its subs and XP; field [6] left as seeded),
/// re-encoded and adopted, so the next sign-on serves it, and the record notes the completion.
fn seed_completion(s: &mut Store, index: u16) -> anyhow::Result<String> {
    let oracle = crate::vendor::oracle_path();
    let mut obj = match (s.chr().profile_object.clone(), s.chr().profile.clone()) {
        (Some(o), _) => o,
        (None, Some(p)) => crate::vendor::decode_object(&oracle, "0x80801743", &p, "store-seed-in")?,
        (None, None) => anyhow::bail!("no served profile to edit"),
    };
    let what = apply_seed_completion(s, &mut obj, index)?;
    let (encoded, _) = crate::vendor::encode(&oracle, "0x80801743", &obj, &crate::vendor::unique_name("store-seed-out"))?;
    s.set_profile(&encoded, "seed-completed");
    for e in s.adopt_object(&encoded, obj)? {
        tracing::warn!("      💾 {e}");
    }
    s.save(&format!("seed: {what}"))?;
    Ok(what)
}

/// The edit and the record of [`seed_completion`], without the codec: `obj` gains the completion,
/// the record notes it.
pub(crate) fn apply_seed_completion(s: &mut Store, obj: &mut [u8], index: u16) -> anyhow::Result<String> {
    let what = edit_profile(obj, &Command::CompleteAside(index), s)?;
    let summary = summarize(obj, &s.curves);
    let revision = s.record.revision + 1;
    for e in s.record_completion(index, summary.xp, summary.level, revision) {
        tracing::warn!("      💾 {e}");
    }
    Ok(format!("activity {index} seeded completed: {what}"))
}

// ── several players (stream O3) ─────────────────────────────────────────────────────────────

/// The other players' stores, by account: opened on first use from `identities.json`'s identity
/// (integration review, finding 4). The responder's own player is [`global`]'s.
fn other_stores() -> &'static Mutex<BTreeMap<u64, &'static Mutex<Store>>> {
    static O: OnceLock<Mutex<BTreeMap<u64, &'static Mutex<Store>>>> = OnceLock::new();
    O.get_or_init(Default::default)
}

fn others() -> Vec<&'static Mutex<Store>> {
    other_stores().lock().map(|m| m.values().copied().collect()).unwrap_or_default()
}

/// The player `identities.json` in `dir` files under exactly this identity (account, character
/// and profile), if any.
pub fn filed_player(dir: &Path, id: &Identity) -> Option<String> {
    let (v, _) = read_json_recovering(&dir.join("identities.json")).ok()?;
    let ids: Identities = serde_json::from_value(v).ok()?;
    ids.players.into_iter().find(|(_, i)| i == id).map(|(p, _)| p)
}

/// The player filed with this account and character (a grant's identity names both), if any.
pub fn filed_identity(dir: &Path, account: u64, character: u64) -> Option<Identity> {
    let (v, _) = read_json_recovering(&dir.join("identities.json")).ok()?;
    let ids: Identities = serde_json::from_value(v).ok()?;
    ids.players.into_values().find(|i| i.account == account && i.named_by(character))
}

/// The filed player whose character (or profile, [`Identity::named_by`]) is `character` (a grant
/// that names only a key), if exactly one.
pub fn filed_character(dir: &Path, character: u64) -> Option<Identity> {
    let (v, _) = read_json_recovering(&dir.join("identities.json")).ok()?;
    let ids: Identities = serde_json::from_value(v).ok()?;
    let mut found = ids.players.into_values().filter(|i| i.named_by(character));
    let first = found.next()?;
    found.next().is_none().then_some(first)
}

/// The store of the player with identity `id`: the responder's own ([`global`]) for its identity,
/// else that player's record in `dir`, opened (and seeded from the fixtures on first sight) once.
/// None when the store is off, or no player in `identities.json` has exactly this identity: a
/// record is only ever opened for a filed player, so a grant matched by identity can only pay a
/// real one.
pub fn store_of(id: &Identity) -> Option<&'static Mutex<Store>> {
    let primary = global()?;
    if primary.lock().ok().is_some_and(|s| s.identity() == *id) {
        return Some(primary);
    }
    let cfg = Config::from_env()?;
    open_other(&cfg.dir, id)
}

/// [`store_of`] for another player, in `dir`.
fn open_other(dir: &Path, id: &Identity) -> Option<&'static Mutex<Store>> {
    let mut map = other_stores().lock().ok()?;
    if let Some(m) = map.get(&id.account) {
        return m.lock().ok().is_some_and(|s| s.identity() == *id).then_some(*m);
    }
    let Some(player) = filed_player(dir, id) else {
        tracing::warn!("      ⛔ player store: no player in identities.json is {:#x}/{:#x}/{:#x}", id.account, id.character, id.profile);
        return None;
    };
    match Store::open(dir, id.account, id.character, id.profile, &Sources::from_env()) {
        Ok(mut s) => {
            // D1_LIGHT_FROM_GEAR: another player's first serve is cleared too (as global() does).
            let oracle = crate::vendor::oracle_path();
            if s.clear_light_override_at_signon(|p| crate::vendor::decode_object(&oracle, "0x80801743", p, &crate::vendor::unique_name("signon-light-other"))) {
                if let Err(e) = reencode(&mut s) {
                    tracing::warn!("      ⛔ player store: re-encoding '{player}' without the Light override failed ({e:#}); serving the last encoding");
                }
            }
            if s.record.player != player {
                s.record.player = player.clone();
                let _ = s.save(&format!("player {player}"));
            }
            tracing::warn!("      💾 player store: '{player}' ({:#x}) opened beside the responder's own player (D1_MP=1)", id.account);
            let m: &'static Mutex<Store> = Box::leak(Box::new(Mutex::new(s)));
            map.insert(id.account, m);
            Some(m)
        }
        Err(e) => {
            tracing::warn!("      ⛔ player store: '{player}' NOT opened ({e:#})");
            None
        }
    }
}

#[cfg(test)]
thread_local! {
    /// Tests: the store `current_store` answers with on this thread, without `D1_STORE`.
    pub static TEST_STORE: std::cell::Cell<Option<&'static Mutex<Store>>> = const { std::cell::Cell::new(None) };
}

/// Save the given stores for a session event, each only if it has changes waiting; a failure is
/// logged and never returned. Returns how many wrote.
pub fn save_event_in(stores: &[&Mutex<Store>], what: &str) -> usize {
    let mut wrote = 0;
    for m in stores {
        // A poisoned lock still holds the record: save what is there.
        let mut s = m.lock().unwrap_or_else(|e| e.into_inner());
        match s.save_if_dirty(what) {
            Ok(true) => wrote += 1,
            Ok(false) => {}
            Err(e) => tracing::warn!("      ⛔ player store {what} save: {e:#}"),
        }
    }
    wrote
}

/// A session event for the current player ("signout", "disconnect"): save that player's record if
/// anything waits. Nothing happens with `D1_STORE` off.
pub fn save_event(what: &str) {
    if let Some(m) = current_store() {
        save_event_in(&[m], what);
    }
}

/// The process is ending: save every open record that has changes waiting. Nothing with the store off.
pub fn save_all(what: &str) {
    if let Some(m) = global() {
        let all: Vec<&Mutex<Store>> = std::iter::once(m).chain(others()).collect();
        save_event_in(&all, what);
    }
}

/// The store the current work is for (`players::current`): the connection's or thread's player,
/// else the responder's own.
pub fn current_store() -> Option<&'static Mutex<Store>> {
    #[cfg(test)]
    if let Some(m) = TEST_STORE.with(|t| t.get()) {
        return Some(m);
    }
    match crate::players::current() {
        Some(id) if crate::players::current_is_other() => store_of(&id),
        _ => global(),
    }
}

/// A player's own copy of a push file: the knob's path for the responder's own player (`None`),
/// else `<stem>-<account>.<ext>` beside it, which only that player's primary connection delivers.
pub fn player_file(base: &Path, account: Option<u64>) -> PathBuf {
    let Some(account) = account else { return base.to_path_buf() };
    let stem = base.file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default();
    let name = match base.extension() {
        Some(e) => format!("{stem}-{account:016x}.{}", e.to_string_lossy()),
        None => format!("{stem}-{account:016x}"),
    };
    base.with_file_name(name)
}

fn other_account() -> Option<u64> {
    crate::players::current().filter(|_| crate::players::current_is_other()).map(|i| i.account)
}

/// `D1_PROFILE_PUSH_FILE` for the current player ([`player_file`]).
pub fn profile_push_file() -> Option<PathBuf> {
    std::env::var_os("D1_PROFILE_PUSH_FILE").filter(|p| !p.is_empty()).map(|p| player_file(Path::new(&p), other_account()))
}

/// `D1_ACCOUNT_PUSH_FILE` for the current player ([`player_file`]).
pub fn account_push_file() -> Option<PathBuf> {
    std::env::var_os("D1_ACCOUNT_PUSH_FILE").filter(|p| !p.is_empty()).map(|p| player_file(Path::new(&p), other_account()))
}

/// The world server's periodic save: every `every`, save if anything is waiting.
fn start_periodic_save(every: std::time::Duration) {
    std::thread::spawn(move || loop {
        std::thread::sleep(every);
        let Some(m) = global() else { return };
        for m in std::iter::once(m).chain(others()) {
            if let Ok(mut s) = m.lock() {
                if let Err(e) = s.flush() {
                    tracing::warn!("      ⛔ player store periodic save: {e:#}");
                }
            }
        }
    });
}

/// 56578 decoded layout (profile object 0x80801743): the stat-override present byte. Source:
/// notes/ps4-56578-level1-2026-11-02.md (the flag at +0x6FDC, key +0x6FE0, Light 385 at +0x6FE4,
/// edited through the client's codec).
const STAT_OVERRIDE_PRESENT_AT: usize = 0x6FDC;
/// 56578 decoded layout: the first of the stat-override entries.
const STAT_OVERRIDE_ENTRIES_AT: usize = 0x6FE0;
/// 56578 decoded layout: the number of stat-override entries.
const STAT_OVERRIDE_ENTRIES: usize = 7;
/// 56578 decoded layout: bytes per entry, `{ u8 key at +0, i32 LE value at +4 }`.
const STAT_OVERRIDE_STRIDE: usize = 8;
/// 56578 decoded layout: the key of an absent entry.
const STAT_OVERRIDE_ABSENT: u8 = 0xFF;

/// `D1_LIGHT_FROM_GEAR=1`: the served profile carries no Light/stat override, so the client derives
/// Light from the equipped gear.
pub(crate) fn light_from_gear() -> bool {
    std::env::var("D1_LIGHT_FROM_GEAR").is_ok_and(|v| v == "1")
}

/// Clear the profile's stat override: the present byte 0 and every entry `{0xFF, 0}` (the bulk
/// reader 0x281860 applies each non-0xFF entry, and `{0, 0}` would set Light to 0). Every other
/// byte is untouched. Returns whether anything changed; a too-short object is left alone.
pub fn clear_stat_override(obj: &mut [u8]) -> bool {
    let end = STAT_OVERRIDE_ENTRIES_AT + STAT_OVERRIDE_ENTRIES * STAT_OVERRIDE_STRIDE;
    if obj.len() < end {
        return false;
    }
    let before = obj[STAT_OVERRIDE_PRESENT_AT..end].to_vec();
    obj[STAT_OVERRIDE_PRESENT_AT] = 0;
    for i in 0..STAT_OVERRIDE_ENTRIES {
        let at = STAT_OVERRIDE_ENTRIES_AT + i * STAT_OVERRIDE_STRIDE;
        obj[at] = STAT_OVERRIDE_ABSENT;
        obj[at + 4..at + 8].copy_from_slice(&0i32.to_le_bytes());
    }
    obj[STAT_OVERRIDE_PRESENT_AT..end] != before[..]
}

fn log_light_override_off() {
    static ONCE: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
    if !ONCE.swap(true, std::sync::atomic::Ordering::Relaxed) {
        tracing::warn!("      💾 profile: the Light override is off (Light follows the gear)");
    }
}

/// Encode the edited profile object into the served payload (the client's codec).
fn reencode(s: &mut Store) -> anyhow::Result<()> {
    s.sync_reputation()?;
    let mut obj = s.chr().profile_object.clone().ok_or_else(|| anyhow::anyhow!("no profile object"))?;
    if light_from_gear() && clear_stat_override(&mut obj) {
        log_light_override_off();
        s.chr_mut().profile_object = Some(obj.clone());
    }
    let oracle = crate::vendor::oracle_path();
    let (encoded, _) = crate::vendor::encode(&oracle, "0x80801743", &obj, &crate::vendor::unique_name("store-reencode"))?;
    let c = s.chr_mut();
    c.profile = Some(encoded);
    c.profile_source = "store".into();
    c.profile_stale = false;
    Ok(())
}

/// Lend the responder's store to another stream: None when it is off (`D1_STORE` unset).
#[allow(dead_code)] // an entry point for streams I, M, J and H; not called by the responder yet
pub fn with_store<T>(f: impl FnOnce(&mut dyn PlayerStore) -> T) -> Option<T> {
    let m = current_store()?;
    let mut s = m.lock().ok()?;
    Some(f(&mut *s))
}

/// After a [`PlayerStore`] edit to the profile (XP or reputation): re-encode, save, and push
/// (`D1_PROFILE_PUSH_FILE`) as the control commands do. Nothing to do when it isn't stale.
pub fn push_profile(what: &str) -> anyhow::Result<()> {
    let m = current_store().ok_or_else(|| anyhow::anyhow!("the store is off"))?;
    let encoded = {
        let mut s = m.lock().map_err(|_| anyhow::anyhow!("poisoned"))?;
        let Some(encoded) = prepare_profile_push(&mut s, what)? else { return Ok(()) };
        encoded
    };
    write_push(&encoded)
}

/// Equipment entries (20 x 64 B: SOID, content index, pattern, art, dyes) in the peer view and in
/// the character object.
const CHARACTER_EQUIPMENT_AT: usize = 0x250;
const EQUIPMENT_BYTES: usize = 20 * 64;

/// A pickup's equipment change on this character's own objects: the equipment list of `grant_peer`
/// (a peer view, e.g. the `D1_LOOT_GRANT_ROSTER` card with the rifle in the primary slot) written
/// into the stored peer view and the stored character object, which keep everything else (the
/// created Guardian's face among it). Returns (peer view, character), both stored.
///
/// The character's own list is what re-equips the live player: with only the peer cards pushed the
/// rifle reached the HUD and stayed out of hand until the Ghost was summoned and put away.
pub fn grant_equipment(grant_peer: &[u8]) -> anyhow::Result<(Vec<u8>, Vec<u8>)> {
    let m = global().ok_or_else(|| anyhow::anyhow!("the store is off (D1_STORE)"))?;
    let oracle = crate::vendor::oracle_path();
    let source = decoded(&oracle, PEER_TAG, grant_peer)?;
    let list = source
        .get(PEER_EQUIPMENT_AT..PEER_EQUIPMENT_AT + EQUIPMENT_BYTES)
        .ok_or_else(|| anyhow::anyhow!("the grant's peer view is short"))?
        .to_vec();
    let mut s = m.lock().map_err(|_| anyhow::anyhow!("poisoned"))?;
    let peer_at = s.chr().roster.iter().position(|c| c.name.starts_with("f0t1-"));
    let peer = match peer_at {
        Some(i) => s.chr().roster[i].payload.clone(),
        None => grant_peer.to_vec(),
    };
    let (character, stored) = character_or_derived(&s, &oracle)?;
    let mut peer_obj = decoded(&oracle, PEER_TAG, &peer)?;
    write_peer_level(&mut peer_obj, store_level(&s), store_gear_light(&s));
    peer_obj[PEER_EQUIPMENT_AT..PEER_EQUIPMENT_AT + EQUIPMENT_BYTES].copy_from_slice(&list);
    let mut char_obj = decoded(&oracle, CARD_TAG, &character)?;
    write_card_level(&mut char_obj, store_level(&s));
    char_obj
        .get_mut(CHARACTER_EQUIPMENT_AT..CHARACTER_EQUIPMENT_AT + EQUIPMENT_BYTES)
        .ok_or_else(|| anyhow::anyhow!("the character object is short"))?
        .copy_from_slice(&list);
    let (peer, character) = std::thread::scope(|t| {
        let p = t.spawn(|| crate::vendor::encode(&oracle, PEER_TAG, &peer_obj, &crate::vendor::unique_name("grant")));
        let c = t.spawn(|| crate::vendor::encode(&oracle, CARD_TAG, &char_obj, &crate::vendor::unique_name("grant")));
        (p.join(), c.join())
    });
    let peer = peer.map_err(|_| anyhow::anyhow!("peer encode panicked"))??.0;
    let character = character.map_err(|_| anyhow::anyhow!("character encode panicked"))??.0;
    if let Some(i) = peer_at {
        s.chr_mut().roster[i].payload = peer.clone();
    }
    if stored {
        s.chr_mut().character = Some(character.clone());
    }
    s.save("a pickup's equipment")?;
    Ok((peer, character))
}

/// The equipment entry the in-world loadout reads for one item: `+0x00` instance, `+0x08` content
/// index, `+0x0A` weapon object (0 = none), `+0x0C` art arrangement (`0xFFFF` = none). The rest of
/// the entry is kept as it was.
pub fn write_equipment_entry(entry: &mut [u8], soid: u64, content: u16, weapon_object: u16, arrangement: u16) {
    entry[0..8].copy_from_slice(&soid.to_le_bytes());
    entry[8..10].copy_from_slice(&content.to_le_bytes());
    entry[10..12].copy_from_slice(&(if weapon_object == 0xFFFF { 0 } else { weapon_object }).to_le_bytes());
    entry[12..14].copy_from_slice(&arrangement.to_le_bytes());
}

/// `(arrangement, weapon object)` of `content` for `class`, from the game's own definitions
/// (`d1-oracle art-arrangement write` over the item's element, as the dress step and the Khvostov
/// grant's art row were made). Needs `D1_PKGDIR` (the packages) and `D1_ORACLE_WORKDIR` (a folder at
/// or below the one holding `capture-rig/builds/later-56578/item-content-index.tsv`).
fn art_numbers(oracle: &str, element: &[u8], content: u16, class: u8) -> anyhow::Result<(u16, u16)> {
    let cached = || art_cache().lock().ok().and_then(|c| c.get(&(content, class)).copied());
    let found = match cached().or_else(|| art_table_loaded().then(cached).flatten()) {
        Some(a) => a,
        None => art_lookup(oracle, &[element.to_vec()], class)?
            .get(&content)
            .copied()
            .ok_or_else(|| anyhow::anyhow!("no art row for content {content}, class {class}"))?,
    };
    let overrides = std::env::var("D1_WEAPON_OBJECT_OVERRIDES").unwrap_or_default();
    Ok(match weapon_object_override(&overrides, content) {
        Some(object) => (found.0, object),
        None => found,
    })
}

/// A local experiment knob: `D1_WEAPON_OBJECT_OVERRIDES="content=object,..."` replaces the weapon
/// object the definitions give for those items (to test whether a different object record fixes an
/// item's in-hand behaviour). Unset, the definitions' value is used.
fn weapon_object_override(spec: &str, content: u16) -> Option<u16> {
    spec.split(',').find_map(|pair| {
        let (c, o) = pair.trim().split_once('=')?;
        (c.trim().parse::<u16>().ok()? == content).then(|| o.trim().parse::<u16>().ok()).flatten()
    })
}

/// Art numbers already looked up: (content, class) -> (arrangement, weapon object). A lookup starts
/// the codec and reads the packages (seconds), so an equip should not wait for one.
fn art_cache() -> &'static Mutex<std::collections::HashMap<(u16, u8), (u16, u16)>> {
    static C: OnceLock<Mutex<std::collections::HashMap<(u16, u8), (u16, u16)>>> = OnceLock::new();
    C.get_or_init(Default::default)
}

/// Look up every element in one codec run; the rows found are cached. Returns content -> numbers.
fn art_lookup(oracle: &str, elements: &[Vec<u8>], class: u8) -> anyhow::Result<std::collections::HashMap<u16, (u16, u16)>> {
    let dir = std::env::temp_dir().join(crate::vendor::unique_name("d1-art"));
    let inv = dir.join("inv");
    std::fs::create_dir_all(&inv)?;
    for (n, element) in elements.iter().enumerate() {
        std::fs::write(inv.join(format!("{n:03}-item.bin")), element)?;
    }
    let out = dir.join("art.tsv");
    let mut cmd = crate::oracle_proc::Command::new(oracle);
    cmd.args(["art-arrangement", "write", "--inventory"]).arg(&inv).arg("--out").arg(&out);
    if let Some(w) = std::env::var_os("D1_ORACLE_WORKDIR") {
        cmd.current_dir(w);
    }
    let o = cmd.output()?;
    let text = std::fs::read_to_string(&out).map_err(|_| {
        anyhow::anyhow!("art lookup wrote nothing: {}", String::from_utf8_lossy(&o.stderr).lines().last().unwrap_or(""))
    });
    let _ = std::fs::remove_dir_all(&dir);
    absorb_art_rows(&text?, Some(class), false)
}

/// Rows of an art table (`d1-oracle art-arrangement` columns: content, item hash, world tag, class,
/// arrangement, equip slot, curve offset, stats, weapon object) into the art caches. `keep` leaves
/// rows already cached as they are. Returns content -> numbers for `class`.
fn absorb_art_rows(text: &str, class: Option<u8>, keep: bool) -> anyhow::Result<std::collections::HashMap<u16, (u16, u16)>> {
    let mut found = std::collections::HashMap::new();
    let mut cache = art_cache().lock().map_err(|_| anyhow::anyhow!("poisoned"))?;
    for f in text.lines().filter(|l| !l.starts_with('#') && !l.starts_with("content_index")).map(|l| l.split('\t').collect::<Vec<_>>()) {
        let (Some(content), Some(row_class), Some(arrangement), Some(object)) = (
            f.first().and_then(|v| v.parse::<u16>().ok()),
            f.get(3).and_then(|v| v.parse::<u8>().ok()),
            f.get(4).and_then(|v| v.parse::<u16>().ok()),
            f.get(8).and_then(|v| v.parse::<u16>().ok()),
        ) else { continue };
        if keep && cache.contains_key(&(content, row_class)) {
            continue;
        }
        cache.insert((content, row_class), (arrangement, object));
        if let Some(slot) = f.get(5).and_then(|v| v.parse::<u8>().ok()) {
            if let Ok(mut s) = art_slot_cache().lock() {
                if !keep || !s.contains_key(&content) {
                    s.insert(content, slot);
                }
            }
        }
        if let Some(tag) = f.get(2).and_then(|v| u32::from_str_radix(v.trim_start_matches("0x"), 16).ok()) {
            if let Ok(mut w) = world_tag_cache().lock() {
                if !keep || !w.contains_key(&content) {
                    w.insert(content, tag);
                }
            }
        }
        if Some(row_class) == class {
            found.insert(content, (arrangement, object));
        }
    }
    Ok(found)
}

/// A table derived once from the game's own item definitions and committed
/// (`d1-oracle art-arrangement fixtures`, `ps4/fixtures/56578/items/`): `$D1_FIXTURES/items/<name>`
/// (D1_FIXTURES = `ps4/fixtures/56578`, as D1Paths sets it; its parent is accepted too), else found
/// above `D1_ROSTER_DIR`, the working folder or the
/// program's folder. Equips read it first: it holds what the codec lookup reads from the packages,
/// for servers without them (the VPS) and dumps a lookup fails on (a package it cannot find).
fn item_table_file(name: &str) -> Option<PathBuf> {
    let rel = Path::new("56578").join("items").join(name);
    if let Some(root) = std::env::var_os("D1_FIXTURES").filter(|v| !v.is_empty()) {
        let root = PathBuf::from(root);
        for p in [root.join("items").join(name), root.join(&rel)] {
            if p.is_file() {
                return Some(p);
            }
        }
    }
    let mut starts: Vec<PathBuf> = Vec::new();
    if let Some(r) = std::env::var_os("D1_ROSTER_DIR").filter(|v| !v.is_empty()) {
        starts.push(PathBuf::from(r));
    }
    starts.extend(std::env::current_dir().ok());
    starts.extend(std::env::current_exe().ok().and_then(|e| e.parent().map(Path::to_path_buf)));
    for start in starts {
        for dir in start.ancestors() {
            for p in [dir.join(&rel), dir.join("ps4").join("fixtures").join(&rel)] {
                if p.is_file() {
                    return Some(p);
                }
            }
        }
    }
    None
}

/// `content<TAB>a:b,c:d` rows of a committed item table (`-`: an empty list); header lines skip.
fn parse_item_pairs(text: &str) -> std::collections::HashMap<u16, Vec<(u32, u32)>> {
    text.lines()
        .filter(|l| !l.starts_with('#'))
        .filter_map(|l| {
            let (c, rest) = l.split_once('\t')?;
            let c = c.trim().parse::<u16>().ok()?;
            let rest = rest.trim();
            let pairs = if rest == "-" {
                Vec::new()
            } else {
                rest.split(',')
                    .filter_map(|p| {
                        let (a, b) = p.split_once(':')?;
                        Some((a.trim().parse().ok()?, b.trim().parse().ok()?))
                    })
                    .collect()
            };
            Some((c, pairs))
        })
        .collect()
}

fn item_pairs(name: &str) -> std::collections::HashMap<u16, Vec<(u32, u32)>> {
    match item_table_file(name).and_then(|p| std::fs::read_to_string(p).ok()) {
        Some(text) => parse_item_pairs(&text),
        None => Default::default(),
    }
}

/// A weapon's base stats (its definition's +0x50 list, what `d1-oracle character weapon-stats`
/// prints) from the committed table. None: the item is not in it (or the table is not there).
fn fixture_weapon_stats(content: u16) -> Option<Vec<(u8, u32)>> {
    static T: OnceLock<std::collections::HashMap<u16, Vec<(u32, u32)>>> = OnceLock::new();
    let t = T.get_or_init(|| item_pairs("weapon-base-stats.tsv"));
    t.get(&content).map(|v| v.iter().filter_map(|(k, v)| Some((u8::try_from(*k).ok()?, *v))).collect())
}

/// An item's default dyes (its definition's 0x8080101C list) from the committed table; `Some([])`
/// = the item has none. None: not in the table.
fn fixture_default_dyes(content: u16) -> Option<Vec<(u8, u16)>> {
    static T: OnceLock<std::collections::HashMap<u16, Vec<(u32, u32)>>> = OnceLock::new();
    let t = T.get_or_init(|| item_pairs("item-default-dyes.tsv"));
    t.get(&content).map(|v| v.iter().filter_map(|(c, d)| Some((u8::try_from(*c).ok()?, u16::try_from(*d).ok()?))).collect())
}

/// The committed art table in the art caches, read once (rows a codec lookup found stay). Whether it
/// is loaded.
fn art_table_loaded() -> bool {
    static L: OnceLock<bool> = OnceLock::new();
    *L.get_or_init(|| {
        let Some(path) = item_table_file("item-art-arrangement.tsv") else { return false };
        let Ok(text) = std::fs::read_to_string(&path) else { return false };
        let rows = absorb_art_rows(&text, None, true).is_ok() && art_cache().lock().is_ok_and(|c| !c.is_empty());
        if rows {
            tracing::info!("      equip art: the committed item tables are in use ({})", path.display());
        }
        rows
    })
}

/// Fill each of the peer view's weapon stat tables that was never written (all zero; a written table
/// marks its unused entries 0xFF) with the base stats of the weapon its slot holds, from the committed
/// table. The geared roster's tables were all zero, so the held weapons had no Optics (stat 28) and
/// aiming did not zoom, on hosted and local servers alike. Returns how many it filled.
fn fill_empty_weapon_tables(peer_obj: &mut [u8]) -> usize {
    let mut n = 0;
    for (slot, &t) in PEER_WEAPON_TABLES.iter().enumerate() {
        let e = PEER_EQUIPMENT_AT + 64 * (6 + slot);
        let (Some(table), Some(c)) = (peer_obj.get(t..t + WEAPON_TABLE_BYTES), peer_obj.get(e + 8..e + 10)) else { continue };
        if table.iter().any(|b| *b != 0) {
            continue;
        }
        let content = u16::from_le_bytes([c[0], c[1]]);
        if content == 0 || content == 0xFFFF {
            continue;
        }
        let Some(stats) = fixture_weapon_stats(content).filter(|s| !s.is_empty()) else { continue };
        write_weapon_table(&mut peer_obj[t..t + WEAPON_TABLE_BYTES], &stats);
        n += 1;
    }
    n
}

/// Content -> its definition's content tag (the art table's `world_tag`), from the lookups made.
fn world_tag_cache() -> &'static Mutex<std::collections::HashMap<u16, u32>> {
    static C: OnceLock<Mutex<std::collections::HashMap<u16, u32>>> = OnceLock::new();
    C.get_or_init(Default::default)
}

/// The vehicle's equipment entry (the sparrow).
pub const VEHICLE_ENTRY: usize = 10;

/// A sparrow's definition has no weapon object (its client record is shorter than `+0x1C8`), and
/// `+0x0A = 0` names record 0 of the object table: tag `0x80A7E218`, not a vehicle. Summoning it then
/// built that object, asked it for a vehicle component (`0x3090D0`), got NULL and crashed at
/// `0x7423DF` (the D1_SPARROW_PROBE capture, 14 Nov: request `+0x30 = 0x80A7E218`). `0xFFFF` is out of
/// the table's range, so its lookup (`0x54C7B0`) answers "none", which the slot builder handles.
///
/// `D1_VEHICLE_OBJECT=N` (experiment, 14 Nov): use object-table record N instead. The runtime object
/// map (emulator D1_OBJECT_MAP) shows seven objects of one class unlike any weapon (68 structure
/// types, ~39 KB: 0x80A88DA6, ...DA3, 0x80A7F86B, 0x80A7E1E6, 0x80A6A008, 0x80A6A005, 0x80A88D92), named
/// by the non-weapon record families (e.g. 128, 131, 136-148 -> 0x80A88DA6): the vehicle objects.
pub fn keep_vehicle_without_object(entry: &mut [u8], index: usize, weapon_object: u16) {
    if index == VEHICLE_ENTRY && weapon_object == 0xFFFF {
        let object = std::env::var("D1_VEHICLE_OBJECT").ok().and_then(|v| v.trim().parse::<u16>().ok()).unwrap_or(0xFFFF);
        entry[0x0A..0x0C].copy_from_slice(&object.to_le_bytes());
    }
}

/// Equipment entry `+0x28`: six `{u8 channel, u8 pad, u16 dye}` (`0x808046BC` = 6 x `0x80801704`).
/// The client's slot builders (`0x9101F0`, `0x9106F0` on 56578) look one channel up in it and
/// resolve the dye through `investment_globals+0x320`; an unlisted channel gets no dye.
pub const EQUIPMENT_DYES_AT: usize = 0x28;
const DYE_SLOTS: usize = 6;
/// The definition's default-dye list: element tag `0x8080101C`, its count 8 bytes before the tag
/// and its 4-byte elements 8 bytes after (measured on the Lightmail, Vex and Generalist Shell
/// definitions, 13 Nov).
const DEFINITION_DYE_LIST: u32 = 0x8080_101C;

/// The default dyes in an item definition's bytes; empty when it lists none.
pub fn definition_dyes(def: &[u8]) -> Vec<(u8, u16)> {
    let marker = DEFINITION_DYE_LIST.to_le_bytes();
    let Some(at) = def.windows(4).position(|w| w == marker) else { return Vec::new() };
    let Some(count) = at.checked_sub(8).and_then(|c| def.get(c..c + 4)).map(|b| u32::from_le_bytes(b.try_into().unwrap())) else {
        return Vec::new();
    };
    (0..(count as usize).min(DYE_SLOTS))
        .filter_map(|k| {
            let e = at + 8 + 4 * k;
            Some((*def.get(e)?, u16::from_le_bytes(def.get(e + 2..e + 4)?.try_into().ok()?)))
        })
        .collect()
}

/// Write `dyes` into an entry's dye block; unused slots are channel 0xFF (never asked for).
pub fn write_entry_dyes(entry: &mut [u8], dyes: &[(u8, u16)]) {
    for k in 0..DYE_SLOTS {
        let (ch, dye) = dyes.get(k).copied().unwrap_or((0xFF, 0xFFFF));
        let o = EQUIPMENT_DYES_AT + 4 * k;
        entry[o] = ch;
        entry[o + 1] = 0;
        entry[o + 2..o + 4].copy_from_slice(&dye.to_le_bytes());
    }
}

/// An item's default dyes from its own definition (read once per item through `d1-oracle oodle
/// entry`), or `None` when its definition tag is not known or cannot be read.
fn default_dyes(oracle: &str, content: u16) -> Option<Vec<(u8, u16)>> {
    static C: OnceLock<Mutex<std::collections::HashMap<u16, Vec<(u8, u16)>>>> = OnceLock::new();
    let cache = C.get_or_init(Default::default);
    if let Some(d) = cache.lock().ok()?.get(&content) {
        return Some(d.clone());
    }
    if let Some(d) = fixture_default_dyes(content) {
        cache.lock().ok()?.insert(content, d.clone());
        return Some(d);
    }
    let tag = *world_tag_cache().lock().ok()?.get(&content)?;
    let dir = std::env::temp_dir().join(crate::vendor::unique_name("d1-def"));
    std::fs::create_dir_all(&dir).ok()?;
    let out = dir.join("def.bin");
    let mut cmd = crate::oracle_proc::Command::new(oracle);
    cmd.args(["oodle", "entry", "--tag", &format!("{tag:#x}"), "-o"]).arg(&out);
    if let Some(w) = std::env::var_os("D1_ORACLE_WORKDIR") {
        cmd.current_dir(w);
    }
    let _ = cmd.output();
    let def = std::fs::read(&out).ok();
    let _ = std::fs::remove_dir_all(&dir);
    let dyes = definition_dyes(&def?);
    cache.lock().ok()?.insert(content, dyes.clone());
    Some(dyes)
}

/// Content -> its equipped-array entry (the art table's `equip_slot`), from the lookups made.
fn art_slot_cache() -> &'static Mutex<std::collections::HashMap<u16, u8>> {
    static C: OnceLock<Mutex<std::collections::HashMap<u16, u8>>> = OnceLock::new();
    C.get_or_init(Default::default)
}

/// Look up the art of every item the Guardian carries, in the background at start, so a swap to
/// any of them waits for no codec run (an item given later is looked up at its first equip).
pub fn warm_art_cache() {
    let Some(m) = global() else { return };
    let elements: Vec<Vec<u8>> = match m.lock() {
        Ok(s) => s.chr().items.iter().map(|i| i.element.clone()).collect(),
        Err(_) => return,
    };
    if elements.is_empty() || art_table_loaded() {
        return;
    }
    let class = std::env::var("D1_CHARACTER_CLASS").ok().and_then(|v| v.trim().parse().ok()).unwrap_or(0u8);
    let peer = m.lock().ok().and_then(|s| s.chr().roster.iter().find(|c| c.name.starts_with("f0t1-")).map(|c| c.payload.clone()));
    std::thread::spawn(move || {
        let oracle = crate::vendor::oracle_path();
        let found = match art_lookup(&oracle, &elements, class) {
            Ok(found) => {
                tracing::info!("      equip art: {} items looked up ahead of any swap", found.len());
                // And their default dyes, each read once from its definition.
                let dyed = found.keys().filter(|c| default_dyes(&oracle, **c).is_some()).count();
                tracing::info!("      equip dyes: {dyed} items' default dyes read ahead of any swap");
                found
            }
            Err(e) => {
                tracing::warn!("      ⛔ equip art: the lookup ahead of swaps failed ({e:#}); each swap looks its item up");
                return;
            }
        };
        // The carried weapons' stat tables too: each read through a copy of the peer view that names
        // the weapon in its own slot.
        let Some(peer_obj) = peer.and_then(|p| decoded(&oracle, PEER_TAG, &p).ok()) else { return };
        let slots = art_slot_cache().lock().map(|s| s.clone()).unwrap_or_default();
        let mut n = 0;
        for (content, (arrangement, object)) in found {
            let Some(slot) = slots.get(&content).and_then(|e| (*e as usize).checked_sub(6)).filter(|s| *s < 3) else { continue };
            let at = PEER_EQUIPMENT_AT + 64 * (6 + slot);
            let mut copy = peer_obj.clone();
            if copy.len() < at + 64 {
                continue;
            }
            write_equipment_entry(&mut copy[at..at + 64], 1, content, object, arrangement);
            if weapon_stats(&oracle, &copy, slot, content).is_ok() {
                n += 1;
            }
        }
        tracing::info!("      equip stats: {n} carried weapons' stat tables read ahead of any swap");
    });
}

/// Keep an object the store just encoded as the decode cache's answer for its payload, so the next
/// edit of it (the next equip) does not decode it again.
fn remember_decoded(tag: &str, payload: &[u8], object: &[u8]) {
    use std::hash::{Hash, Hasher};
    let mut h = std::collections::hash_map::DefaultHasher::new();
    payload.hash(&mut h);
    if let Ok(mut c) = decoded_cache().lock() {
        c.insert((tag.to_string(), h.finish()), object.to_vec());
    }
}

/// The peer view's three weapon stat tables (primary, special, heavy; `d1_oracle::weapon_stats::
/// PEER_TABLES`): 16 entries of {i8 key, 3 pad, u32 value}, key `0xFF` = absent. The game takes a
/// held weapon's behaviour and HUD from them, not from the model entry: the Vex swapped in with the
/// Khvostov-era table showed a pistol HUD. The character object carries the same block 0x38 further
/// on (its equipment list too: `CHARACTER_EQUIPMENT_AT - PEER_EQUIPMENT_AT`).
const PEER_WEAPON_TABLES: [usize; 3] = [0x8B8, 0x938, 0x9B8];
const WEAPON_TABLE_BYTES: usize = 16 * 8;

/// Write one weapon stat table as `d1_oracle::weapon_stats::patch_peer` does.
pub fn write_weapon_table(table: &mut [u8], stats: &[(u8, u32)]) {
    table.fill(0);
    for i in 0..WEAPON_TABLE_BYTES / 8 {
        table[i * 8] = 0xFF;
    }
    for (i, (key, value)) in stats.iter().take(WEAPON_TABLE_BYTES / 8).enumerate() {
        table[i * 8] = *key;
        table[i * 8 + 4..i * 8 + 8].copy_from_slice(&value.to_le_bytes());
    }
}

fn weapon_stats_cache() -> &'static Mutex<std::collections::HashMap<u16, Vec<(u8, u32)>>> {
    static C: OnceLock<Mutex<std::collections::HashMap<u16, Vec<(u8, u32)>>>> = OnceLock::new();
    C.get_or_init(Default::default)
}

/// A weapon's base stats from its own definition (`d1-oracle character weapon-stats`, which reads
/// them from the item the peer view names in `slot`; its printed `stats` are used, its file not).
/// `peer_obj` must name `content` in that slot. Cached per content.
fn weapon_stats(oracle: &str, peer_obj: &[u8], slot: usize, content: u16) -> anyhow::Result<Vec<(u8, u32)>> {
    if let Some(s) = weapon_stats_cache().lock().ok().and_then(|c| c.get(&content).cloned()) {
        return Ok(s);
    }
    if let Some(s) = fixture_weapon_stats(content).filter(|s| !s.is_empty()) {
        weapon_stats_cache().lock().map_err(|_| anyhow::anyhow!("poisoned"))?.insert(content, s.clone());
        return Ok(s);
    }
    let (encoded, _) = crate::vendor::encode(oracle, PEER_TAG, peer_obj, &crate::vendor::unique_name("wstats"))?;
    let dir = std::env::temp_dir().join(crate::vendor::unique_name("d1-wstats"));
    std::fs::create_dir_all(&dir)?;
    let (input, out) = (dir.join("in.bin"), dir.join("out.bin"));
    std::fs::write(&input, &encoded)?;
    let mut cmd = crate::oracle_proc::Command::new(oracle);
    cmd.args(["character", "weapon-stats", "--input"]).arg(&input).arg("--out").arg(&out)
        .args(["--slot", ["primary", "special", "heavy"][slot]]);
    if let Some(w) = std::env::var_os("D1_ORACLE_WORKDIR") {
        cmd.current_dir(w);
    }
    let o = cmd.output();
    let _ = std::fs::remove_dir_all(&dir);
    let o = o?;
    let text = String::from_utf8_lossy(&o.stdout);
    let json: Value = text.lines().rev().find_map(|l| serde_json::from_str(l.trim()).ok())
        .ok_or_else(|| anyhow::anyhow!("weapon-stats printed no result: {}", String::from_utf8_lossy(&o.stderr).lines().last().unwrap_or("")))?;
    anyhow::ensure!(json["content_index"].as_u64() == Some(u64::from(content)), "weapon-stats read another item: {}", json["content_index"]);
    let stats: Vec<(u8, u32)> = json["stats"].as_array().ok_or_else(|| anyhow::anyhow!("weapon-stats printed no stats"))?
        .iter().filter_map(|p| Some((u8::try_from(p.get(0)?.as_u64()?).ok()?, u32::try_from(p.get(1)?.as_u64()?).ok()?)))
        .collect();
    anyhow::ensure!(!stats.is_empty(), "weapon-stats gave no stats for content {content}");
    weapon_stats_cache().lock().map_err(|_| anyhow::anyhow!("poisoned"))?.insert(content, stats.clone());
    Ok(stats)
}

/// The store character's character object (3/1): the stored one, else the one its own f0t1 roster
/// card describes ([`select_card_from_cards`], at the store's level), and whether it was stored. A
/// created Guardian has none stored, so every equip, grant and talent change stopped at "no stored
/// character object". A derived one is edited and pushed but not stored: the f0t1 card the change
/// stores is what the next serve derives it from again (`D1_CHARACTER_SELECT`), so it keeps following
/// the roster card's level and gear.
fn character_or_derived(s: &Store, oracle: &str) -> anyhow::Result<(Vec<u8>, bool)> {
    if let Some(c) = s.chr().character.clone() {
        return Ok((c, true));
    }
    let soid = s.character_soid();
    anyhow::ensure!(soid != 0, "no stored character object, and no store character to derive one for");
    let cards: Vec<(String, Vec<u8>)> = s.chr().roster.iter().map(|c| (c.name.clone(), c.payload.clone())).collect();
    select_card_from_cards(oracle, soid, &cards, store_level(s))
        .map(|c| (c, false))
        .ok_or_else(|| anyhow::anyhow!("no stored character object, and none derived from the f0t1 card"))
}

/// The character object's level (u32 at +0x68, f32 at +0x70, as [`set_card_level`] writes it).
fn write_card_level(char_obj: &mut [u8], level: Option<u32>) {
    if let (Some(l), Some(w)) = (level, char_obj.get_mut(0x68..0x74)) {
        w[..4].copy_from_slice(&l.to_le_bytes());
        w[8..12].copy_from_slice(&(l as f32).to_le_bytes());
    }
}

/// The peer card and character object an equip changed, waiting for the next echo to push them as
/// family-0 and family-3 deltas: (peer card, its key, character object).
fn loadout_pushes() -> &'static Mutex<Option<(Vec<u8>, u64, Vec<u8>)>> {
    static P: OnceLock<Mutex<Option<(Vec<u8>, u64, Vec<u8>)>>> = OnceLock::new();
    P.get_or_init(|| Mutex::new(None))
}

/// Whether anything waits to be pushed: the profile or account push file, or an equip's loadout.
pub fn push_waiting() -> bool {
    profile_push_file().is_some_and(|p| p.exists())
        || account_push_file().is_some_and(|p| p.exists())
        || loadout_pushes().lock().is_ok_and(|p| p.is_some())
}

/// The loadout an equip changed, for the connection to push (taken once). With
/// `D1_ROSTER_CARDS_PROFILE_SOID=1` the peer card goes under the profile SOID, the key the sign-in
/// served the roster cards with ([`cards_keyed_to_profile`]); pushed under the stored link key it named
/// an object the client did not hold, and the client dropped the connection (error code PONY on an
/// emblem swap, 10 Dec; one observation, unverified in game). The rekey is computed from the profile
/// being pushed (its own profile SOID and the card's link key), not from what was last served. A card
/// that does not rekey, or the knob off, is pushed as before.
pub fn take_loadout_push() -> Option<(Vec<u8>, u64, Vec<u8>)> {
    let (peer, key, character) = loadout_pushes().lock().ok()?.take()?;
    if !roster_cards_profile_soid_enabled() {
        return Some((peer, key, character));
    }
    let profile = view(|s| s.chr().profile_soid).unwrap_or(0);
    if profile == 0 || key == profile {
        return Some((peer, key, character));
    }
    match rekey_peer_card(&peer, key, profile) {
        Ok(p) => Some((p, profile, character)),
        Err(e) => {
            tracing::warn!("      ⛔ loadout push: the peer card was not rekeyed to {profile:#x} ({e:#}); pushed under {key:#x}");
            Some((peer, key, character))
        }
    }
}

/// The peer card (`0x808017FD`) with its key (`+0x00`) changed from `key` to `profile`, read back.
fn rekey_peer_card(peer: &[u8], key: u64, profile: u64) -> anyhow::Result<Vec<u8>> {
    let oracle = crate::vendor::oracle_path();
    let mut obj = crate::vendor::decode_object(&oracle, PEER_VIEW_TAG, peer, "rekey-push")?;
    anyhow::ensure!(obj.len() >= 8 && obj[..8] == key.to_le_bytes(), "the peer card is not keyed {key:#x}");
    obj[..8].copy_from_slice(&profile.to_le_bytes());
    let encoded = crate::vendor::encode(&oracle, PEER_VIEW_TAG, &obj, &crate::vendor::unique_name("rekey-push"))?.0;
    anyhow::ensure!(crate::vendor::decode_object(&oracle, PEER_VIEW_TAG, &encoded, "rekey-push-check")? == obj, "does not read back");
    Ok(encoded)
}

/// An equip in the game: the in-world loadout follows. The character screen reads the profile (the
/// vendor state pushes it), but the Guardian in the world is rebuilt from the peer card's and the
/// character object's equipment lists, which only a loot grant changed: so the game showed the new
/// weapon, then put the old one back in hand. This writes `instance` (`content`, equipped entry
/// `index`) into both stored objects with its art numbers and queues them for the next echo.
pub fn follow_equip(instance: u64, content: u16, index: usize) -> anyhow::Result<String> {
    anyhow::ensure!(index < 20, "equipped entry {index} is out of range");
    let m = global().ok_or_else(|| anyhow::anyhow!("the store is off (D1_STORE)"))?;
    let oracle = crate::vendor::oracle_path();
    let class = std::env::var("D1_CHARACTER_CLASS").ok().and_then(|v| v.trim().parse().ok()).unwrap_or(0u8);
    let (element, peer_at, peer, key, (character, stored)) = {
        let s = m.lock().map_err(|_| anyhow::anyhow!("poisoned"))?;
        let element = s.chr().items.iter().find(|i| i.soid == instance).map(|i| i.element.clone())
            .ok_or_else(|| anyhow::anyhow!("item {instance:#x} has no stored element"))?;
        let peer_at = s.chr().roster.iter().position(|c| c.name.starts_with("f0t1-"))
            .ok_or_else(|| anyhow::anyhow!("no stored peer card (f0t1)"))?;
        let card = &s.chr().roster[peer_at];
        let key = card.name.trim_end_matches(".bin").rsplit('-').next()
            .and_then(|k| u64::from_str_radix(k, 16).ok())
            .ok_or_else(|| anyhow::anyhow!("peer card name {:?} has no key", card.name))?;
        let character = character_or_derived(&s, &oracle)?;
        (element, peer_at, card.payload.clone(), key, character)
    };
    let (arrangement, weapon_object) = art_numbers(&oracle, &element, content, class)?;
    let mut peer_obj = decoded(&oracle, PEER_TAG, &peer)?;
    let (level, light) = m.lock().ok().map(|s| (store_level(&s), store_gear_light(&s))).unwrap_or((None, None));
    write_peer_level(&mut peer_obj, level, light);
    let mut char_obj = decoded(&oracle, CARD_TAG, &character)?;
    write_card_level(&mut char_obj, level);
    let p = PEER_EQUIPMENT_AT + 64 * index;
    let c = CHARACTER_EQUIPMENT_AT + 64 * index;
    anyhow::ensure!(peer_obj.len() >= p + 64 && char_obj.len() >= c + 64, "the stored objects are short");
    write_equipment_entry(&mut peer_obj[p..p + 64], instance, content, weapon_object, arrangement);
    write_equipment_entry(&mut char_obj[c..c + 64], instance, content, weapon_object, arrangement);
    keep_vehicle_without_object(&mut peer_obj[p..p + 64], index, weapon_object);
    keep_vehicle_without_object(&mut char_obj[c..c + 64], index, weapon_object);
    // The item's own default dyes; without them the previous item's (or none) stayed.
    let dyes = default_dyes(&oracle, content);
    if let Some(d) = &dyes {
        write_entry_dyes(&mut peer_obj[p..p + 64], d);
        write_entry_dyes(&mut char_obj[c..c + 64], d);
    }
    let mut table_note = String::new();
    // A subclass: its abilities (the peer view's rows and perks) come from its grid's active nodes,
    // rebuilt by the talent tool in its no-change mode (node -1); without it the old subclass's
    // abilities stayed (item manager, 14 Nov).
    if index == 0 {
        match subclass_abilities_for(&element, &peer_obj) {
            Ok(rebuilt) => {
                let rows = 0x40..0x194; // 5 rows x 68 B (d1-character-fixup.py PEER_ROWS, ROW_SIZE)
                let perks = 0x798..0x7D8;
                peer_obj[rows.clone()].copy_from_slice(&rebuilt[rows]);
                peer_obj[perks.clone()].copy_from_slice(&rebuilt[perks]);
                table_note = ", its abilities".into();
            }
            Err(e) => tracing::warn!("      ⛔ equip: subclass abilities not rebuilt ({e:#})"),
        }
    }
    if let Some(slot) = index.checked_sub(6).filter(|s| *s < 3) {
        match weapon_stats(&oracle, &peer_obj, slot, content) {
            Ok(stats) => {
                let t = PEER_WEAPON_TABLES[slot];
                let shift = CHARACTER_EQUIPMENT_AT - PEER_EQUIPMENT_AT;
                if peer_obj.len() >= t + WEAPON_TABLE_BYTES && char_obj.len() >= t + shift + WEAPON_TABLE_BYTES {
                    write_weapon_table(&mut peer_obj[t..t + WEAPON_TABLE_BYTES], &stats);
                    write_weapon_table(&mut char_obj[t + shift..t + shift + WEAPON_TABLE_BYTES], &stats);
                    table_note = format!(", its stat table ({} stats)", stats.len());
                }
            }
            Err(e) => tracing::warn!("      ⛔ equip: weapon stat table not filled ({e:#}); the old one stays"),
        }
    }
    let (peer, character) = std::thread::scope(|t| {
        let p = t.spawn(|| crate::vendor::encode(&oracle, PEER_TAG, &peer_obj, &crate::vendor::unique_name("equip")));
        let c = t.spawn(|| crate::vendor::encode(&oracle, CARD_TAG, &char_obj, &crate::vendor::unique_name("equip")));
        (p.join(), c.join())
    });
    let peer = peer.map_err(|_| anyhow::anyhow!("peer encode panicked"))??.0;
    let character = character.map_err(|_| anyhow::anyhow!("character encode panicked"))??.0;
    remember_decoded(PEER_TAG, &peer, &peer_obj);
    remember_decoded(CARD_TAG, &character, &char_obj);
    {
        let mut s = m.lock().map_err(|_| anyhow::anyhow!("poisoned"))?;
        s.chr_mut().roster[peer_at].payload = peer.clone();
        if stored {
            s.chr_mut().character = Some(character.clone());
        }
        s.save(&format!("equip {instance:#x}: the loadout follows"))?;
    }
    *loadout_pushes().lock().map_err(|_| anyhow::anyhow!("poisoned"))? = Some((peer, key, character));
    Ok(format!("entry {index}: content {content}, arrangement {arrangement}, weapon object {weapon_object}{table_note}; peer card and character queued"))
}

/// The peer view (decoded) with the abilities of `element`'s grid and active nodes: the talent tool
/// with node -1 (no change), served like the node changes.
fn subclass_abilities_for(element: &[u8], peer_obj: &[u8]) -> anyhow::Result<Vec<u8>> {
    let tool = std::env::var("D1_TALENT_NODE_TOOL").map_err(|_| anyhow::anyhow!("D1_TALENT_NODE_TOOL is unset"))?;
    let python = std::env::var("D1_PYTHON").unwrap_or_else(|_| "python".into());
    let oracle = crate::vendor::oracle_path();
    let (peer, _) = crate::vendor::encode(&oracle, PEER_TAG, peer_obj, &crate::vendor::unique_name("sub-peer"))?;
    let dir = std::env::temp_dir().join(crate::vendor::unique_name("d1-subclass"));
    std::fs::create_dir_all(&dir)?;
    let (el_in, peer_in, el_out, peer_out) = (dir.join("el.bin"), dir.join("peer.bin"), dir.join("el2.bin"), dir.join("peer2.bin"));
    std::fs::write(&el_in, element)?;
    std::fs::write(&peer_in, &peer)?;
    let out = crate::oracle_proc::Command::with_prefix(&python, ["-I", tool.as_str()])
        .arg("--element").arg(&el_in).arg("--peer").arg(&peer_in).arg("--node").arg("-1")
        .arg("--out-element").arg(&el_out).arg("--out-peer").arg(&peer_out)
        .output()?;
    let text = String::from_utf8_lossy(&out.stdout).to_string();
    let result: Value = text.lines().rev().find_map(|l| serde_json::from_str(l.trim()).ok())
        .ok_or_else(|| anyhow::anyhow!("the talent tool printed nothing"))?;
    anyhow::ensure!(result["ok"].as_bool() == Some(true), "the talent tool refused: {}", result["error"]);
    let rebuilt = std::fs::read(&peer_out)?;
    let _ = std::fs::remove_dir_all(&dir);
    decoded(&oracle, PEER_TAG, &rebuilt)
}

/// A talent node the game asked for (investment 801/802 `{u64 item, i8 node}`): the node joins the
/// item's active set, the rest of its exclusive set leaves, and the peer view's ability rows and perks
/// are rebuilt from the active nodes. The grid logic lives in the tools that already read the grid
/// (`d1-talent-grid.py`, `d1-character-fixup.py`), driven by `D1_TALENT_NODE_TOOL` (a script taking
/// `--element --peer --node --out-element --out-peer` and printing one JSON line). The item goes to
/// the client with the next profile push, the peer view with the loadout push.
pub fn apply_talent_node(instance: u64, node: u8) -> anyhow::Result<String> {
    let tool = std::env::var("D1_TALENT_NODE_TOOL").map_err(|_| anyhow::anyhow!("D1_TALENT_NODE_TOOL is unset"))?;
    let python = std::env::var("D1_PYTHON").unwrap_or_else(|_| "python".into());
    let m = global().ok_or_else(|| anyhow::anyhow!("the store is off (D1_STORE)"))?;
    let (element, peer_at, peer, key, character, profile) = {
        let s = m.lock().map_err(|_| anyhow::anyhow!("poisoned"))?;
        let element = s.chr().items.iter().find(|i| i.soid == instance).map(|i| i.element.clone())
            .ok_or_else(|| anyhow::anyhow!("item {instance:#x} has no stored element"))?;
        let peer_at = s.chr().roster.iter().position(|c| c.name.starts_with("f0t1-"))
            .ok_or_else(|| anyhow::anyhow!("no stored peer card (f0t1)"))?;
        let card = &s.chr().roster[peer_at];
        let key = card.name.trim_end_matches(".bin").rsplit('-').next()
            .and_then(|k| u64::from_str_radix(k, 16).ok())
            .ok_or_else(|| anyhow::anyhow!("peer card name {:?} has no key", card.name))?;
        let (character, _) = character_or_derived(&s, &crate::vendor::oracle_path())?;
        let profile = s.chr().profile.clone().ok_or_else(|| anyhow::anyhow!("no stored profile payload"))?;
        (element, peer_at, card.payload.clone(), key, character, profile)
    };
    let dir = std::env::temp_dir().join(crate::vendor::unique_name("d1-talent"));
    std::fs::create_dir_all(&dir)?;
    let (el_in, peer_in, el_out, peer_out) = (dir.join("el.bin"), dir.join("peer.bin"), dir.join("el2.bin"), dir.join("peer2.bin"));
    std::fs::write(&el_in, &element)?;
    std::fs::write(&peer_in, &peer)?;
    // Served (oracle_proc): the tool stays running between changes, so a change does not pay for
    // starting Python and its codec (~0.7 s of the 1.3 s measured on 14 Nov).
    let out = crate::oracle_proc::Command::with_prefix(&python, ["-I", tool.as_str()])
        .arg("--element").arg(&el_in).arg("--peer").arg(&peer_in).arg("--node").arg(node.to_string())
        .arg("--out-element").arg(&el_out).arg("--out-peer").arg(&peer_out)
        .output()?;
    let text = String::from_utf8_lossy(&out.stdout).to_string();
    let result: Value = text.lines().rev().find_map(|l| serde_json::from_str(l.trim()).ok())
        .ok_or_else(|| anyhow::anyhow!("the talent tool printed nothing: {}", String::from_utf8_lossy(&out.stderr).lines().last().unwrap_or("")))?;
    anyhow::ensure!(result["ok"].as_bool() == Some(true), "the talent tool refused: {}", result["error"]);
    let (new_element, new_peer) = (std::fs::read(&el_out)?, std::fs::read(&peer_out)?);
    let _ = std::fs::remove_dir_all(&dir);
    {
        let mut s = m.lock().map_err(|_| anyhow::anyhow!("poisoned"))?;
        s.put_item(instance, &new_element);
        s.chr_mut().roster[peer_at].payload = new_peer.clone();
        s.save(&format!("talent node {node} of {instance:#x}"))?;
    }
    write_push_with_item(&profile, Some((instance, &new_element)))?;
    // The peer view changes only for a subclass (its abilities); a weapon's node is the item alone.
    if result["subclass"].as_bool() != Some(false) {
        *loadout_pushes().lock().map_err(|_| anyhow::anyhow!("poisoned"))? = Some((new_peer, key, character));
    }
    Ok(format!("item {instance:#x} node {node}: grid {}, active {}{}", result["grid"], result["active"],
               if result["subclass"].as_bool() == Some(false) { " (not a subclass: item only)" } else { "" }))
}

/// Whether the store's profile must be pushed: its reputation folded in, and the object edited
/// since it was encoded. Needs no codec, so tests can drive it.
fn profile_push_due(s: &mut Store) -> anyhow::Result<bool> {
    s.sync_reputation()?;
    Ok(s.chr().profile_stale)
}

fn prepare_profile_push(s: &mut Store, what: &str) -> anyhow::Result<Option<Vec<u8>>> {
    if !profile_push_due(s)? {
        return Ok(None);
    }
    reencode(s)?;
    s.save(what)?;
    Ok(s.chr().profile.clone())
}

/// Write a profile push for the responder to deliver, one at a time.
/// Write a push file whole: to `<path>.part`, then renamed over `path`, so the connection (which
/// looks for push files every tick) never reads one half-written.
pub fn write_push_file(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    let part = path.with_extension("part");
    std::fs::write(&part, bytes)?;
    std::fs::rename(&part, path)
}

fn write_push(encoded: &[u8]) -> anyhow::Result<()> {
    write_push_with_item(encoded, None)
}

/// Wait (up to 120 s) until the client took the last profile push (`D1_PROFILE_PUSH_FILE` gone).
pub fn wait_for_push_taken() {
    if let Some(push) = profile_push_file() {
        for _ in 0..1200 {
            if !push.exists() {
                break;
            }
            std::thread::sleep(std::time::Duration::from_millis(100));
        }
    }
}

/// [`write_push`] with one new item: its encoded element and SOID beside the push
/// (`.item`, `.soid`), as a purchase writes them (`vendor::publish`).
fn write_push_with_item(encoded: &[u8], item: Option<(u64, &[u8])>) -> anyhow::Result<()> {
    if let Some(push) = profile_push_file() {
        // One push at a time: wait for the previous one to be delivered.
        wait_for_push_taken();
        if let Some((soid, element)) = item {
            std::fs::write(push.with_extension("item"), element)?;
            std::fs::write(push.with_extension("soid"), format!("{soid:#x}"))?;
        }
        write_push_file(&push, encoded)?;
    }
    Ok(())
}

/// ⭐ Stream O2: push the store's account (its slots, vault instances and refund records) to the
/// client, `D1_ACCOUNT_PUSH_FILE`, encoded as a purchase's account push (`vendor::account_payload`).
/// This is the path for an account change when the vendor state is off (`D1_VENDOR_SALES` unset):
/// with it on, the vendor state publishes instead ([`crate::vendor::adopt_store_state`]).
pub fn push_account(what: &str) -> anyhow::Result<()> {
    let m = current_store().ok_or_else(|| anyhow::anyhow!("the store is off"))?;
    let (slots, instances, refunds) = {
        let s = m.lock().map_err(|_| anyhow::anyhow!("poisoned"))?;
        let a = &s.record.account;
        (a.slots.clone(), a.slot_instances.clone(), a.refunds.clone())
    };
    let payload = crate::vendor::account_payload(&crate::vendor::oracle_path(), &slots, &instances, &refunds)?;
    // Before the player picks a character, the pushed account must not name the profile either (the
    // sign-in settings push at 10:51:01 on 14 Nov resolved the character and left the select screen
    // with no pick). The store keeps the full account.
    let pushed = payload.clone();
    if let Some(p) = account_push_file() {
        write_push_file(&p, &pushed)?;
    } else {
        tracing::warn!("      ⚠ {what}: D1_ACCOUNT_PUSH_FILE is unset: the account is saved but not pushed");
    }
    let mut s = m.lock().map_err(|_| anyhow::anyhow!("poisoned"))?;
    s.record.account.payload = Some(payload);
    s.save(&format!("{what}: account pushed"))
}

/// `D1_ACCOUNT_USER_DATA`: keep the client's account user data (investment 701) in the current
/// player's record, replacing any earlier one, and save when it changed. True when the record holds
/// it; false when the store is off or the save failed (the record is put back, the failure logged
/// with the account id), and the caller keeps it in memory instead.
pub fn set_account_user_data(image: &[u8]) -> bool {
    let Some(m) = current_store() else { return false };
    let Ok(mut s) = m.lock() else { return false };
    set_account_user_data_in(&mut s, image)
}

pub(super) fn set_account_user_data_in(s: &mut Store, image: &[u8]) -> bool {
    if s.record.account.account_user_data.as_deref() == Some(image) {
        return true;
    }
    let old = (s.record.account.account_user_data.take(), s.record.account.account_user_data_at);
    s.record.account.account_user_data = Some(image.to_vec());
    s.record.account.account_user_data_at = unix_now();
    match s.save(&format!("account user data ({} B)", image.len())) {
        Ok(()) => true,
        Err(e) => {
            tracing::warn!("      ⛔ player store: account user data of {:#x} not saved: {e:#}", s.record.account_soid);
            (s.record.account.account_user_data, s.record.account.account_user_data_at) = old;
            false
        }
    }
}

/// D1 `D1_CHARACTER_USER_DATA`: keep the client's character user data (investment 702) on the
/// current character, and write it into the held profile object (flagged for re-encoding) so a push
/// carries it. None: the store is off. Some(true): it changed and was saved. Some(false): unchanged,
/// or the save failed (logged; the record is put back).
pub fn set_character_user_data(image: &[u8]) -> Option<bool> {
    let m = current_store()?;
    let mut s = m.lock().ok()?;
    if s.chr().character_user_data.as_deref() == Some(image) {
        return Some(false);
    }
    let old = s.chr_mut().character_user_data.replace(image.to_vec());
    if let Err(e) = s.save(&format!("character user data ({} B)", image.len())) {
        tracing::warn!("      ⛔ player store: character user data not saved: {e:#}");
        s.chr_mut().character_user_data = old;
        return Some(false);
    }
    let c = s.chr_mut();
    if let Some(o) = c.profile_object.as_mut() {
        if crate::character_user_data::apply(o, image) {
            c.profile_stale = true;
        }
    }
    Some(true)
}

/// The account user data the current player's record keeps (None: the store is off, or none yet).
pub fn account_user_data() -> Option<Vec<u8>> {
    view(|s| s.record.account.account_user_data.clone()).flatten()
}

/// Read from the store: None when it is off (the caller serves the knobs as before).
///
/// Stream O3: the current player's record (`players::current`; the responder's own otherwise).
pub fn view<T>(f: impl FnOnce(&Store) -> T) -> Option<T> {
    current_store().and_then(|m| m.lock().ok().map(|s| f(&s)))
}

fn with(what: &str, f: impl FnOnce(&mut Store) -> anyhow::Result<Vec<String>>) {
    let Some(m) = current_store() else { return };
    let Ok(mut s) = m.lock() else { return };
    match f(&mut s) {
        Ok(events) => events.iter().for_each(|e| tracing::warn!("      💾 {what}: {e}")),
        Err(e) => tracing::warn!("      ⛔ player store ({what}): {e:#}"),
    }
}

/// The served unlock-flag spec: the store's list, or `D1_UNLOCK_FLAGS`.
pub fn unlock_flag_spec() -> Option<String> {
    match view(|s| s.record.account.unlock_flags.clone()) {
        Some(list) => list.map(|l| l.iter().map(u16::to_string).collect::<Vec<_>>().join(",")).filter(|s| !s.is_empty()),
        None => std::env::var("D1_UNLOCK_FLAGS").ok().filter(|v| !v.is_empty()),
    }
}

/// Write a created Guardian's look (`d1_bap::character_lifecycle::CreateCharacterRequest::look_image`)
/// into a decoded peer view or profile object at `LOOK_AT`. Returns false (and leaves it) when the
/// object is too short. Everything past the look stays: the customization's f10 (the profile's
/// last-orbited destination) and f11 (the wear-helmet field).
pub fn write_look(object: &mut [u8], look: &[u8; d1_bap::character_lifecycle::LOOK_BYTES]) -> bool {
    use d1_bap::character_lifecycle::{LOOK_AT, LOOK_BYTES};
    match object.get_mut(LOOK_AT..LOOK_AT + LOOK_BYTES) {
        Some(at) => {
            at.copy_from_slice(look);
            true
        }
        None => false,
    }
}

/// A created Guardian's profile gets the completion progressions (117 character level, 118, 124,
/// 249, 250: `progression::COMPLETION_PROGRESSIONS`), each with zero progress when absent; entries
/// already there are left as they are. The creation profile the store edits (the tutorial fixture,
/// 20764 B) has an empty progression table, and the 56578 client's XP collector (eboot+0x573950,
/// called after an activity) scans that table and crashes at eboot+0x573a73 when the ids are
/// missing; until this, a Guardian created and saved before its first post-game push kept the empty
/// table (VPS tester set 00b5, 11 Dec 2026). The values are not from a captured new character: zero
/// progress is the level-1 state (the client accepted these ids at XP 0 in that set's
/// activity-start profile push), and the ids are the ones the completion path reads.
pub fn seed_created_progressions(obj: &mut [u8]) -> String {
    use crate::progression::{ensure_progressions, layout, progressions, COMPLETION_PROGRESSIONS};
    if obj.len() != layout::OBJECT_BYTES {
        return format!("⛔ created profile: completion progressions not added (the object is {} bytes, not {})", obj.len(), layout::OBJECT_BYTES);
    }
    let before = progressions(obj).len();
    match ensure_progressions(obj, &COMPLETION_PROGRESSIONS) {
        Ok(()) => {
            let after = progressions(obj).len();
            if after > before {
                format!("created profile: {} completion progression(s) added ({before} -> {after})", after - before)
            } else {
                format!("created profile: the completion progressions were already there ({after})")
            }
        }
        Err(e) => format!("⛔ created profile: completion progressions not added ({e:#})"),
    }
}

/// The peer view (`0x808017FD`): the family-0 type-1 roster card.
const PEER_VIEW_TAG: &str = "0x808017FD";

/// The buckets a created Guardian's class kit replaces: helmet, gauntlets, chest, legs, class item,
/// Ghost and the emblem. Weapons stay out (a new Guardian has none until the Khvostov), and so do the
/// ship, vehicle, emote and horn the content list also names (their policy is unverified). The emblem
/// (829) is in the live A Guardian Rises capture's grant for a brand-new Warlock; that retail EQUIPPED
/// it at creation is inferred (a Guardian always shows one emblem), not captured.
const CLASS_KIT_BUCKETS: [u8; 7] = [0x07, 0x08, 0x09, 0x0A, 0x0B, 0x0E, EMBLEM_BUCKET];
/// The starting subclass per class, by content index (56578 item index; the archived manifest names
/// them): Titan Striker 710, Hunter Gunslinger 709, Warlock Voidwalker 713.
const STARTING_SUBCLASS: [u16; 3] = [710, 709, 713];
/// The second subclass a created Guardian holds (locked until level 15), per class: the live A
/// Guardian Rises capture's new Warlock was granted Sunsinger 712 beside Voidwalker 713 (bucket 0x06's
/// second slot). Titan Defender 711 and Hunter Bladedancer 708 by the same pairing (inferred; no
/// capture of their creation).
const SECOND_SUBCLASS: [u16; 3] = [711, 708, 712];

/// Put a second subclass into a decoded profile: a copy of bucket 0x06's first held slot (content
/// and instance replaced) in the bucket's first empty slot. Returns the instance it copied from, so
/// its item element can be copied too; None when the bucket has no held slot or no empty one.
pub fn add_second_subclass(profile: &mut [u8], content: u16, instance: u64) -> Option<u64> {
    let info = crate::store::bucket(SUBCLASS_BUCKET).filter(|i| i.scope == 0)?;
    let slot = |s: u16| crate::store::PROFILE_SLOTS + 32 * s as usize;
    let range = info.first..info.first + info.count;
    let held = range.clone().find(|&s| {
        profile.get(slot(s)..slot(s) + 16).is_some_and(|e| u16::from_le_bytes([e[0], e[1]]) != 0xFFFF && e[8..16] != [0; 8])
    })?;
    if range.clone().any(|s| profile.get(slot(s)..slot(s) + 2).is_some_and(|e| u16::from_le_bytes([e[0], e[1]]) == content)) {
        return None;
    }
    let empty = range.clone().find(|&s| profile.get(slot(s)..slot(s) + 2).is_some_and(|e| u16::from_le_bytes([e[0], e[1]]) == 0xFFFF))?;
    let src: [u8; 32] = profile[slot(held)..slot(held) + 32].try_into().ok()?;
    let from = u64::from_le_bytes(src[8..16].try_into().unwrap());
    let dst = &mut profile[slot(empty)..slot(empty) + 32];
    dst.copy_from_slice(&src);
    dst[0..2].copy_from_slice(&content.to_le_bytes());
    dst[8..16].copy_from_slice(&instance.to_le_bytes());
    Some(from)
}
const SUBCLASS_BUCKET: u8 = 0x06;
/// An item element's content index (`0x80801732` `+0x24`, as vendor.rs writes it).
const ITEM_CONTENT: usize = 0x24;

/// `(bucket, content)` a created Guardian of `class` starts with: `D1_STARTING_KIT`'s entries for
/// [`CLASS_KIT_BUCKETS`] and the class's starting subclass. Empty when the knob is unset. The
/// content's first default-gear list (`D1_STARTING_KIT=content`) is the classic starter gear:
/// Lightmail and the Mark of the Risen (Titan), Prototype 0.9 and the Makeshift Scarf (Hunter),
/// and the Generalist Shell.
pub fn class_kit(class: u8) -> Vec<(u8, u16)> {
    let kit = crate::character_create::kit_from_env();
    let Some(items) = kit.get(&class) else { return Vec::new() };
    let mut wants: Vec<(u8, u16)> = items.iter().copied().filter(|(b, _)| CLASS_KIT_BUCKETS.contains(b)).collect();
    if let Some(&sub) = STARTING_SUBCLASS.get(class as usize) {
        wants.push((SUBCLASS_BUCKET, sub));
    }
    wants
}

/// Put each `(bucket, content)` into the first occupied slot of that character bucket in a decoded
/// profile object, keeping its instance. Returns `(instance, content, bucket)` for each changed
/// instanced slot; an empty bucket is left empty (the served set has nothing equipped there).
pub fn apply_kit_to_profile(profile: &mut [u8], wants: &[(u8, u16)]) -> Vec<(u64, u16, u8)> {
    let mut changed = Vec::new();
    for &(b, content) in wants {
        let Some(info) = crate::store::bucket(b).filter(|i| i.scope == 0) else { continue };
        for slot in info.first..info.first + info.count {
            let e = crate::store::PROFILE_SLOTS + 32 * slot as usize;
            let Some(entry) = profile.get_mut(e..e + 16) else { break };
            if u16::from_le_bytes([entry[0], entry[1]]) == 0xFFFF {
                continue;
            }
            entry[0..2].copy_from_slice(&content.to_le_bytes());
            let instance = u64::from_le_bytes(entry[8..16].try_into().unwrap());
            if instance != 0 {
                changed.push((instance, content, b));
            }
            break;
        }
    }
    changed
}

/// ⭐ The profile flags a created Guardian starts with: build 56578's own creation record for its
/// class and race (investment globals `0x80A58001 +0xE8`, nine 176-byte records; exported by
/// tools/ps4_setup/d1-new-guardian-defaults.py, #338), the entries whose master-table storage is
/// profile field [11] (kind 3). All nine give subs 341, 673, 693, 706 and 826 = 2. Its kind-1
/// entries are account flags (D1_UNLOCK_FLAGS), not profile bytes. Empty when the record is absent.
pub fn creation_profile_flags(class: u8, race: u8) -> Vec<(u16, u8)> {
    static DOC: OnceLock<Value> = OnceLock::new();
    let doc = DOC.get_or_init(|| {
        serde_json::from_str(include_str!("../../../../fixtures/56578/characters/new-guardian-defaults.json")).unwrap_or(Value::Null)
    });
    let Some(rows) = doc.get("data").and_then(Value::as_array) else { return Vec::new() };
    let Some(row) = rows.iter().find(|r| r["character_class"].as_u64() == Some(class as u64) && r["race"].as_u64() == Some(race as u64)) else {
        return Vec::new();
    };
    row["flags"].as_array().map(|f| f.iter()
        .filter(|g| g["kind"].as_u64() == Some(3))
        .filter_map(|g| Some((u16::try_from(g["sub"].as_u64()?).ok()?, u8::try_from(g["value"].as_u64()?).ok()?)))
        .collect()).unwrap_or_default()
}

/// `D1_CREATION_FLAGS=content`: a created Guardian's completion record is its creation record's
/// ([`creation_profile_flags`]) instead of the served profile's (a later save's 94 completions,
/// Restoration's among them). Unset: the served record stays.
pub fn creation_flags_from_env(class: u8, race: u8) -> Option<Vec<(u16, u8)>> {
    match std::env::var("D1_CREATION_FLAGS").ok().as_deref() {
        Some("content") => Some(creation_profile_flags(class, race)),
        _ => None,
    }
}

/// Replace a decoded profile's completion record (field [11], `layout::COMPLETIONS`) with exactly
/// `flags`. False (and nothing written) when the object is too short or a sub is out of range.
pub fn write_completion_record(profile: &mut [u8], flags: &[(u16, u8)]) -> bool {
    let Some(record) = profile.get_mut(layout::COMPLETIONS..layout::COMPLETIONS + layout::COMPLETION_BYTES) else { return false };
    if flags.iter().any(|&(sub, _)| sub as usize >= layout::COMPLETION_BYTES) {
        return false;
    }
    record.fill(0);
    for &(sub, value) in flags {
        record[sub as usize] = value;
    }
    true
}

/// `D1_ITEMS_MATCH_PROFILE`: unset, empty or anything but "0" is on.
pub fn items_match_profile_enabled() -> bool {
    std::env::var("D1_ITEMS_MATCH_PROFILE").map(|v| v.trim() != "0").unwrap_or(true)
}

/// The item elements that must change so each instance in a decoded profile's item slots
/// (`layout::ITEM_SLOTS`: content u16 at +0, instance u64 at +8) has an element naming the slot's
/// content at +0x24 and its own instance at +0. `items` holds the stored (encoded) elements by
/// instance. Each entry is the instance, its new encoded element and what was done, or an error
/// for that instance alone.
pub fn items_matching_profile(
    object: &[u8],
    items: &BTreeMap<u64, Vec<u8>>,
    decode_item: impl Fn(&[u8]) -> anyhow::Result<Vec<u8>>,
    encode_item: impl Fn(&[u8]) -> anyhow::Result<Vec<u8>>,
    template: Option<&[u8]>,
) -> Vec<anyhow::Result<(u64, Vec<u8>, String)>> {
    let mut out = Vec::new();
    let mut seen = std::collections::BTreeSet::new();
    for slot in 0..layout::ITEM_SLOT_COUNT {
        let e = layout::ITEM_SLOTS + layout::ITEM_SLOT_STRIDE * slot;
        let Some(entry) = object.get(e..e + 0x10) else { break };
        let content = u16::from_le_bytes([entry[0], entry[1]]);
        let soid = u64::from_le_bytes(entry[8..16].try_into().unwrap());
        if content == 0xFFFF || soid == 0 || !seen.insert(soid) {
            continue;
        }
        let step = (|| -> anyhow::Result<Option<(Vec<u8>, String)>> {
            match items.get(&soid) {
                Some(encoded) => {
                    let mut item = decode_item(encoded)?;
                    anyhow::ensure!(item.len() >= ITEM_CONTENT + 2, "the decoded element is {} bytes", item.len());
                    let had = u16::from_le_bytes([item[ITEM_CONTENT], item[ITEM_CONTENT + 1]]);
                    let id = u64::from_le_bytes(item[0..8].try_into().unwrap());
                    if had == content && id == soid {
                        return Ok(None);
                    }
                    // The old element's grid and stats belong to the other item (possibly another
                    // bucket), so with a template the element is built fresh, as a purchase's is.
                    if let Some(t) = template {
                        let (_, encoded) = crate::vendor::item_sidecar(t, soid, content, &encode_item)?;
                        return Ok(Some((encoded, format!("its element named content {had} (instance {id:#x}); profile slot {slot} holds content {content}: built from the item template"))));
                    }
                    set_item_content(&mut item, content);
                    item[0..8].copy_from_slice(&soid.to_le_bytes());
                    Ok(Some((encode_item(&item)?, format!("its element named content {had} (instance {id:#x}); profile slot {slot} holds content {content}: content rewritten (no item template)"))))
                }
                None => {
                    let t = template.ok_or_else(|| anyhow::anyhow!("no item template (D1_VENDOR_ITEM_TEMPLATE) to build it from"))?;
                    let (_, encoded) = crate::vendor::item_sidecar(t, soid, content, &encode_item)?;
                    Ok(Some((encoded, format!("profile slot {slot} holds it (content {content}) but the store had no element: built from the item template"))))
                }
            }
        })();
        match step {
            Ok(Some((element, note))) => out.push(Ok((soid, element, note))),
            Ok(None) => {}
            Err(e) => out.push(Err(e.context(format!("instance {soid:#x} (profile slot {slot}, content {content}) kept")))),
        }
    }
    out
}

/// Set a decoded item element's content index. False when the object is too short.
pub fn set_item_content(item: &mut [u8], content: u16) -> bool {
    match item.get_mut(ITEM_CONTENT..ITEM_CONTENT + 2) {
        Some(at) => {
            at.copy_from_slice(&content.to_le_bytes());
            true
        }
        None => false,
    }
}

/// A new emblem instance for a created Guardian: a SOID minted from the store and its item element
/// (the item template as a purchase uses, `D1_VENDOR_ITEM_TEMPLATE`, with the SOID and content),
/// encoded with the client's codec. Nothing is minted unless the template is there.
fn new_emblem_element(content: u16) -> anyhow::Result<(u64, Vec<u8>)> {
    let template = std::env::var_os("D1_VENDOR_ITEM_TEMPLATE").and_then(|p| std::fs::read(p).ok())
        .ok_or_else(|| anyhow::anyhow!("no item template (D1_VENDOR_ITEM_TEMPLATE) to build the element from"))?;
    let soid = current_store().and_then(|m| m.lock().ok().map(|mut s| s.mint_item_soid()))
        .ok_or_else(|| anyhow::anyhow!("no store to mint an instance from"))?;
    let oracle = crate::vendor::oracle_path();
    crate::vendor::item_sidecar(&template, soid, content, |item| Ok(crate::vendor::encode(&oracle, "0x80801732", item, &crate::vendor::unique_name("emblem-item"))?.0))
}

/// `D1_CREATE_IF_NEW`: unset, empty and "0" are off (the rule of `D1_EMPTY_ROSTER`).
pub fn create_if_new_value(v: Option<&str>) -> bool {
    v.is_some_and(|v| !v.is_empty() && v != "0")
}

/// `D1_CREATE_IF_NEW` is on in this process.
pub fn create_if_new() -> bool {
    create_if_new_value(std::env::var("D1_CREATE_IF_NEW").ok().as_deref())
}

/// With `D1_CREATE_IF_NEW` on, a store open and a non-zero store key: whether creation is offered
/// (no character was created). None otherwise: the caller's own rule applies, as it always did.
pub fn offers_creation() -> Option<bool> {
    if !create_if_new() {
        return None;
    }
    let s = current_store()?.lock().unwrap_or_else(|e| e.into_inner());
    if s.character_soid() == 0 {
        return None; // a zero key cannot be the SOID a 501 returns; the knob needs D1_CHARACTER_SOID
    }
    Some(!s.any_created())
}

/// With `D1_CREATE_IF_NEW` on and a store open (non-zero key): the SOID the store keys its
/// character by, which the 501 must return so the store and the client agree.
pub fn created_soid() -> Option<u64> {
    if !create_if_new() {
        return None;
    }
    let s = current_store()?.lock().unwrap_or_else(|e| e.into_inner());
    Some(s.character_soid()).filter(|&c| c != 0)
}

/// A 501 was answered under `D1_CREATE_IF_NEW` for this connection's player, and a look will be
/// written ([`apply_created_look`]): the gate reports created at once, the record gets the mark in the
/// look's save. Returns the generation to pass to `apply_created_look`; None when the knob is off.
pub fn begin_created() -> Option<u64> {
    if !create_if_new() {
        return None;
    }
    let mut s = current_store()?.lock().unwrap_or_else(|e| e.into_inner());
    (s.character_soid() != 0).then(|| s.begin_created())
}

/// A 501 whose look cannot be written: persist the pending mark now.
pub fn persist_created() {
    if !create_if_new() {
        return;
    }
    if let Some(m) = current_store() {
        let mut s = m.lock().unwrap_or_else(|e| e.into_inner());
        if s.character_soid() != 0 {
            if let Err(e) = s.persist_created() {
                tracing::warn!("      ⛔ player store: the created mark was not saved ({e:#})");
            }
        }
    }
}

/// A 501 was answered and no look will follow: mark created and save now.
pub fn mark_created() {
    if !create_if_new() {
        return;
    }
    if let Some(m) = current_store() {
        let mut s = m.lock().unwrap_or_else(|e| e.into_inner());
        if s.character_soid() != 0 {
            if let Err(e) = s.mark_created() {
                tracing::warn!("      ⛔ player store: the created mark was not saved ({e:#})");
            }
        }
    }
}

/// ⭐ 501 `login_create_character`: give the store's character the look the player chose. Until
/// 7 November 2026 the served peer cards and profile kept their fixtures' look (an all-zero
/// customization), so a created Guardian came out as the fixture's, whatever was picked (run new2:
/// an Awoken female chosen). Each family-0 peer card and the profile are decoded with the client's
/// codec, the look written (`write_look`), and re-encoded; the profile is pushed. A card or profile
/// that does not decode or encode is left as it was, and the event says so.
///
/// With `D1_STARTING_KIT` set, the class's starting gear ([`class_kit`]) replaces the content of
/// the served set's equipped armour, Ghost and subclass (run new4: a Hunter was served the Titan
/// set's Oryx Mask and Striker), in the profile slots and those instances' item elements.
pub fn apply_created_look(look: [u8; d1_bap::character_lifecycle::LOOK_BYTES], generation: Option<u64>) {
    let who = crate::players::current();
    // Off the 501 reply: the codec falls back to the oracle (seconds) when the native one refuses.
    std::thread::spawn(move || crate::players::run_as(who, || {
        let oracle = crate::vendor::oracle_path();
        let mut events = Vec::new();
        let cards = view(|s| s.chr().roster.iter().filter(|c| c.name.starts_with("f0t1-"))
            .map(|c| (c.name.clone(), c.payload.clone())).collect::<Vec<_>>()).unwrap_or_default();
        let mut new_cards = Vec::new();
        for (name, payload) in cards {
            let step = crate::vendor::decode_object(&oracle, PEER_VIEW_TAG, &payload, "created-look-card").and_then(|mut obj| {
                anyhow::ensure!(write_look(&mut obj, &look), "the decoded card is too short");
                Ok(crate::vendor::encode(&oracle, PEER_VIEW_TAG, &obj, &crate::vendor::unique_name("created-look-card"))?.0)
            });
            match step {
                Ok(encoded) => {
                    events.push(format!("created look written into {name}"));
                    new_cards.push((name, encoded));
                }
                Err(e) => events.push(format!("⛔ created look: {name} kept as it was ({e:#})")),
            }
        }
        let profile = view(|s| (s.chr().profile_object.clone(), s.chr().profile.clone())).unwrap_or((None, None));
        let object = match profile {
            (Some(obj), _) => Some(Ok(obj)),
            (None, Some(payload)) => Some(crate::vendor::decode_object(&oracle, "0x80801743", &payload, "created-look-profile")),
            (None, None) => None,
        };
        // The class's starting gear (D1_STARTING_KIT): its content into the slots the served set
        // already equips, and into those instances' item elements.
        let wants = class_kit(look[2]);
        // With a kit, the class's second subclass too (a new instance, minted now).
        let second = (!wants.is_empty()).then(|| SECOND_SUBCLASS.get(look[2] as usize).copied()).flatten()
            .and_then(|c| current_store().and_then(|m| m.lock().ok().map(|mut s| (c, s.mint_item_soid()))));
        let mut new_items = Vec::new();
        let mut second_from: Option<(u64, u64)> = None;
        let object = object.map(|o| o.map(|mut obj| {
            if !write_look(&mut obj, &look) {
                events.push("⛔ created look: the profile object is too short; look not written".into());
            } else {
                events.push("created look written into the profile".into());
            }
            events.push(seed_created_progressions(&mut obj));
            let swapped = apply_kit_to_profile(&mut obj, &wants);
            let mut swapped = swapped;
            if let Some((content, instance)) = second {
                match add_second_subclass(&mut obj, content, instance) {
                    // Its element: the first subclass's, with this content (below, with the kit's).
                    Some(from) => {
                        events.push(format!("second subclass: content {content} as instance {instance:#x} (from {from:#x})"));
                        swapped.push((instance, content, SUBCLASS_BUCKET | 0x80));
                        second_from = Some((from, instance));
                    }
                    None => events.push(format!("second subclass {content}: no held subclass slot, or no empty one, or already held; not added")),
                }
            }
            // The kit's emblem (retail granted 829; equipping it is inferred): an emblem the served
            // profile holds takes its content (the loop below swaps its element) and is equipped; with
            // none held, a new instance goes into the emblem bucket, equipped, with an element built
            // from the item template as a given item's is.
            if let Some(&(_, content)) = wants.iter().find(|w| w.0 == EMBLEM_BUCKET) {
                if swapped.iter().any(|s| s.2 & 0x7F == EMBLEM_BUCKET) {
                    if let Some((soid, ci)) = equip_held_emblem(&mut obj) {
                        events.push(format!("emblem {ci} (instance {soid:#x}) equipped"));
                    }
                } else {
                    match new_emblem_element(content) {
                        Ok((instance, element)) => match add_equipped_emblem(&mut obj, content, instance) {
                            Some(slot) => {
                                events.push(format!("emblem: content {content} as instance {instance:#x} in slot {slot}, equipped"));
                                new_items.push((instance, element));
                            }
                            None => events.push(format!("⛔ emblem {content}: no empty slot in the emblem bucket; not added")),
                        },
                        Err(e) => {
                            tracing::warn!("      ⛔ player store: emblem {content} not added to the created Guardian ({e:#})");
                            events.push(format!("⛔ emblem {content} not added ({e:#})"));
                        }
                    }
                }
            }
            // D1_CREATION_FLAGS=content: the creation record's flags, not the served save's.
            if let Some(flags) = creation_flags_from_env(look[2], look[0]) {
                if flags.is_empty() {
                    events.push(format!("⛔ creation flags: no creation record for class {} race {}; the served record stays", look[2], look[0]));
                } else if write_completion_record(&mut obj, &flags) {
                    events.push(format!("creation flags: the completion record is the creation record's {flags:?}"));
                } else {
                    events.push("⛔ creation flags: the profile object is too short; the served record stays".into());
                }
            }
            let items = view(|s| s.chr().items.iter().map(|i| (i.soid, i.element.clone())).collect::<BTreeMap<_, _>>()).unwrap_or_default();
            for (instance, content, bucket) in swapped {
                // The second subclass's element is a copy of the first subclass's.
                let source = match second_from {
                    Some((from, to)) if to == instance => from,
                    _ => instance,
                };
                let bucket = bucket & 0x7F;
                let Some(element) = items.get(&source) else {
                    events.push(format!("⛔ class kit: bucket {bucket:#x}'s instance {instance:#x} has no item element; the profile slot alone changed"));
                    continue;
                };
                let step = crate::vendor::decode_object(&oracle, "0x80801732", element, "class-kit-item").and_then(|mut item| {
                    anyhow::ensure!(set_item_content(&mut item, content), "the decoded item is too short");
                    // A copied element names its own instance at +0: the client refuses a QueueZ
                    // object whose header and payload ids differ (run cf5:
                    // error.investment_server_object_queuez_id_mismatch_in_header_and_rsat_payload).
                    if source != instance {
                        anyhow::ensure!(item.len() >= 8, "the decoded item is too short");
                        item[0..8].copy_from_slice(&instance.to_le_bytes());
                    }
                    Ok(crate::vendor::encode(&oracle, "0x80801732", &item, &crate::vendor::unique_name("class-kit-item"))?.0)
                });
                match step {
                    Ok(encoded) => {
                        events.push(format!("class kit: bucket {bucket:#x} -> content {content} (instance {instance:#x})"));
                        new_items.push((instance, encoded));
                    }
                    Err(e) => events.push(format!("⛔ class kit: item {instance:#x} kept ({e:#})")),
                }
            }
            obj
        }));
        let mut profile_edited = false;
        with("created look", |s| {
            // `D1_CREATE_IF_NEW`: the created mark goes into this save, whether or not the look
            // above succeeded (a failed look is logged, and the character stays created). A
            // `start-over` or a newer 501 since the 501 that began this: nothing is written.
            if let Some(g) = generation {
                if s.generation() != g {
                    events.push("⛔ created look discarded: start-over or a newer 501 happened since".into());
                    return Ok(std::mem::take(&mut events));
                }
                s.finish_created();
            }
            s.put_cards(new_cards);
            for (soid, element) in &new_items {
                s.put_item(*soid, element);
            }
            match object {
                Some(Ok(obj)) => {
                    let c = s.chr_mut();
                    c.profile_object = Some(obj);
                    c.profile_stale = true;
                    profile_edited = true;
                }
                Some(Err(e)) => events.push(format!("⛔ created look: the profile did not decode ({e:#}); kept")),
                None => events.push("created look: no profile to edit".into()),
            }
            s.save("created look")?;
            Ok(std::mem::take(&mut events))
        });
        if profile_edited {
            if let Err(e) = push_profile("created look") {
                tracing::warn!("      ⛔ player store: the created look's profile push failed ({e:#})");
            }
        }
    }));
}

/// The emblem bucket and its equipped-array index (`vendor::equipped_index`): bucket 0x19 is profile
/// slots 210..220, equipped[12] at +0x2BE0.
const EMBLEM_BUCKET: u8 = 0x19;
const EMBLEM_INDEX: usize = 12;
/// A card's "no emblem" content index.
const NO_EMBLEM: u16 = 0xFFFF;
/// The roster card (family 2, type 1, `0x80801810`, 48 B): its emblem content index is the u16 at
/// +0x20. Source: d1-oracle `roster::OFF_CARD_EMBLEM`, the reader `0xA2DF72 movzx esi,word [r15+0x20]`
/// (build 56578) and the descriptor-derived field the oracle's roster decoder names "emblem"; the
/// fixtures' f2t1 cards read 0xFFFF there. (Not re-measured in game by this change.)
const ROSTER_CARD_TAG: &str = "0x80801810";
const ROSTER_CARD_EMBLEM_AT: usize = 0x20;
/// The peer view (`0x808017FD`, family 0 type 1): the shared `0x80801855` block sits at +0x30
/// (d1-oracle `character::PEER_BLOCK`) and its equipment summary is 0x1E8 into the block, i.e. +0x218
/// (the family-3/1 card's +0x250 minus its block at +0x68, `character::OFF_EQUIPMENT`). Elements are
/// 64 B: instance SOID at +0, content index u16 at +8 (`EQUIP_ITEM_SOID`, `EQUIP_CONTENT_INDEX`). The
/// emblem is element 12 (+0x518; fixtures: SOID 0, content 1512), after the Ghost at element 11. The
/// other fields (art arrangement, extras) stay as the card has them: an emblem's arrangement is 0xFFFF
/// (item-art-arrangement: content 1512 -> 65535).
const PEER_BLOCK: usize = 0x30;
const PEER_EQUIPMENT_AT: usize = PEER_BLOCK + (0x250 - 0x68);
const PEER_EQUIPMENT_STRIDE: usize = 64;
const PEER_ELEMENT_SOID: usize = 0;
const PEER_ELEMENT_CONTENT: usize = 8;

fn emblem_slots() -> Option<std::ops::Range<u16>> {
    let info = crate::store::bucket(EMBLEM_BUCKET).filter(|i| i.scope == 0)?;
    Some(info.first..info.first + info.count)
}

fn emblem_equipped_at() -> usize {
    layout::EQUIPPED + 8 * EMBLEM_INDEX
}

/// The emblem a decoded profile has equipped: `(instance, content index)` of the instance
/// equipped[12] names, found in the emblem bucket. None when equipped[12] is empty or names nothing
/// the bucket holds.
pub fn equipped_emblem(profile: &[u8]) -> Option<(u64, u16)> {
    let at = emblem_equipped_at();
    let soid = u64::from_le_bytes(profile.get(at..at + 8)?.try_into().ok()?);
    if soid == 0 {
        return None;
    }
    emblem_slots()?.find_map(|s| {
        let e = crate::store::PROFILE_SLOTS + 32 * s as usize;
        let entry = profile.get(e..e + 16)?;
        let content = u16::from_le_bytes([entry[0], entry[1]]);
        (content != NO_EMBLEM && u64::from_le_bytes(entry[8..16].try_into().ok()?) == soid).then_some((soid, content))
    })
}

/// A held, unequipped emblem becomes the equipped one: when equipped[12] is empty and the emblem
/// bucket holds an instance, equip the first. Returns what it equipped.
pub fn equip_held_emblem(profile: &mut [u8]) -> Option<(u64, u16)> {
    let at = emblem_equipped_at();
    if profile.get(at..at + 8)? != [0u8; 8] {
        return None;
    }
    let held = emblem_slots()?.find_map(|s| {
        let e = crate::store::PROFILE_SLOTS + 32 * s as usize;
        let entry = profile.get(e..e + 16)?;
        let content = u16::from_le_bytes([entry[0], entry[1]]);
        let soid = u64::from_le_bytes(entry[8..16].try_into().ok()?);
        (content != NO_EMBLEM && soid != 0).then_some((soid, content))
    })?;
    profile[at..at + 8].copy_from_slice(&held.0.to_le_bytes());
    Some(held)
}

/// Put an emblem instance in the emblem bucket's first empty slot (content, instance, quantity 0 as
/// an instance is served) and equip it. Returns the slot; None when the bucket is full or the object
/// is too short.
pub fn add_equipped_emblem(profile: &mut [u8], content: u16, instance: u64) -> Option<u16> {
    let slot = emblem_slots()?.find(|&s| {
        let e = crate::store::PROFILE_SLOTS + 32 * s as usize;
        profile.get(e..e + 32).is_some_and(|x| u16::from_le_bytes([x[0], x[1]]) == NO_EMBLEM)
    })?;
    let at = emblem_equipped_at();
    profile.get(at..at + 8)?;
    let e = crate::store::PROFILE_SLOTS + 32 * slot as usize;
    profile[e..e + 2].copy_from_slice(&content.to_le_bytes());
    profile[e + 8..e + 16].copy_from_slice(&instance.to_le_bytes());
    profile[e + 0x10..e + 0x14].fill(0);
    profile[at..at + 8].copy_from_slice(&instance.to_le_bytes());
    Some(slot)
}

/// Write the emblem's content index into a decoded roster card (`0x80801810`).
pub fn write_roster_emblem(card: &mut [u8], content: u16) -> bool {
    match card.get_mut(ROSTER_CARD_EMBLEM_AT..ROSTER_CARD_EMBLEM_AT + 2) {
        Some(at) => {
            at.copy_from_slice(&content.to_le_bytes());
            true
        }
        None => false,
    }
}

/// Write the emblem into element 12 of a decoded peer view's equipment array: its instance and
/// content index.
pub fn write_peer_emblem(card: &mut [u8], (soid, content): (u64, u16)) -> bool {
    let at = PEER_EQUIPMENT_AT + PEER_EQUIPMENT_STRIDE * EMBLEM_INDEX;
    let Some(element) = card.get_mut(at..at + PEER_EQUIPMENT_STRIDE) else { return false };
    element[PEER_ELEMENT_SOID..PEER_ELEMENT_SOID + 8].copy_from_slice(&soid.to_le_bytes());
    element[PEER_ELEMENT_CONTENT..PEER_ELEMENT_CONTENT + 2].copy_from_slice(&content.to_le_bytes());
    true
}

/// A card read back: its emblem as `(instance, content)` (a roster card has no instance: 0).
fn card_emblem(tag: &str, obj: &[u8]) -> Option<(u64, u16)> {
    if tag == ROSTER_CARD_TAG {
        let at = ROSTER_CARD_EMBLEM_AT;
        return Some((0, u16::from_le_bytes(obj.get(at..at + 2)?.try_into().ok()?)));
    }
    let at = PEER_EQUIPMENT_AT + PEER_EQUIPMENT_STRIDE * EMBLEM_INDEX;
    let e = obj.get(at..at + PEER_EQUIPMENT_STRIDE)?;
    Some((
        u64::from_le_bytes(e[PEER_ELEMENT_SOID..PEER_ELEMENT_SOID + 8].try_into().ok()?),
        u16::from_le_bytes(e[PEER_ELEMENT_CONTENT..PEER_ELEMENT_CONTENT + 2].try_into().ok()?),
    ))
}

/// Re-encode a roster card (`f2t1-*`, tag `0x80801810`) or peer view (`f0t1-*`, `0x808017FD`) so it
/// carries `emblem`, the character's equipped emblem. Ok(None) when the card has neither tag or
/// already carries it (it keeps its served bytes). With no emblem equipped the cards stay exactly as
/// served (the fixtures' default is kept). The re-encoded card is decoded again and must read back
/// the same emblem; any failure is an Err and the caller keeps the card as it was.
fn card_with_emblem(oracle: &str, name: &str, payload: &[u8], emblem: Option<(u64, u16)>) -> anyhow::Result<Option<Vec<u8>>> {
    let Some(emblem) = emblem else { return Ok(None) };
    let tag = if name.starts_with("f0t1-") {
        PEER_VIEW_TAG
    } else if name.starts_with("f2t1-") {
        ROSTER_CARD_TAG
    } else {
        return Ok(None);
    };
    let mut obj = crate::vendor::decode_object(oracle, tag, payload, "emblem-card")?;
    let before = obj.clone();
    let wrote = if tag == ROSTER_CARD_TAG { write_roster_emblem(&mut obj, emblem.1) } else { write_peer_emblem(&mut obj, emblem) };
    anyhow::ensure!(wrote, "the decoded card is too short");
    if obj == before {
        return Ok(None);
    }
    let encoded = crate::vendor::encode(oracle, tag, &obj, &crate::vendor::unique_name("emblem-card"))?.0;
    let back = crate::vendor::decode_object(oracle, tag, &encoded, "emblem-card-check")?;
    let want = if tag == ROSTER_CARD_TAG { (0, emblem.1) } else { emblem };
    anyhow::ensure!(card_emblem(tag, &back) == Some(want), "the re-encoded card does not read back the emblem");
    Ok(Some(encoded))
}

/// `(card name, payload hash, emblem)` triples already settled: that payload carries (or needs no
/// change for) that emblem, so a later serve skips the decode and encode.
fn settled() -> &'static Mutex<std::collections::HashSet<(String, u64, Option<(u64, u16)>)>> {
    static S: OnceLock<Mutex<std::collections::HashSet<(String, u64, Option<(u64, u16)>)>>> = OnceLock::new();
    S.get_or_init(Default::default)
}

fn payload_hash(payload: &[u8]) -> u64 {
    use std::hash::{Hash, Hasher};
    let mut h = std::collections::hash_map::DefaultHasher::new();
    payload.hash(&mut h);
    h.finish()
}

/// The store's roster cards with the character's equipped emblem written in and kept in the store,
/// all under the caller's one lock. The emblem is read from the decoded profile object; with none
/// held, the summary says whether any emblem is equipped (none: the cards stay as served), and only
/// otherwise is the served profile decoded. A card or profile that does not decode keeps its bytes.
fn cards_following_emblem(s: &mut Store) -> Vec<(String, Vec<u8>)> {
    let mut cards: Vec<(String, Vec<u8>)> = s.chr().roster.iter().map(|c| (c.name.clone(), c.payload.clone())).collect();
    if !cards.iter().any(|(n, _)| n.starts_with("f0t1-") || n.starts_with("f2t1-")) {
        return cards;
    }
    let emblem = match s.chr().profile_object.as_ref() {
        Some(o) => equipped_emblem(o),
        None if s.chr().summary.as_ref().is_some_and(|m| !m.equipped.contains_key(&(EMBLEM_INDEX as u8))) => None,
        None => {
            let Some(p) = s.chr().profile.clone() else { return cards };
            match crate::vendor::decode_object(&crate::vendor::oracle_path(), "0x80801743", &p, "emblem-profile") {
                Ok(o) if o.len() == layout::OBJECT_BYTES => equipped_emblem(&o),
                Ok(_) => return cards,
                Err(e) => {
                    tracing::warn!("      ⛔ player store: the profile did not decode for the cards' emblem ({e:#}); cards served as stored");
                    return cards;
                }
            }
        }
    };
    let Some(emblem) = emblem else { return cards };
    let oracle = crate::vendor::oracle_path();
    let mut changed = Vec::new();
    for (name, payload) in cards.iter_mut() {
        let key = (name.clone(), payload_hash(payload), Some(emblem));
        if settled().lock().map(|g| g.contains(&key)).unwrap_or(false) {
            continue;
        }
        match card_with_emblem(&oracle, name, payload, Some(emblem)) {
            Ok(Some(encoded)) => {
                tracing::warn!("      💾 roster emblem: {name} now carries the emblem {} (instance {:#x})", emblem.1, emblem.0);
                *payload = encoded.clone();
                changed.push((name.clone(), encoded));
            }
            Ok(None) => {}
            Err(e) => {
                tracing::warn!("      ⛔ roster emblem: {name} kept as it was ({e:#})");
                continue;
            }
        }
        if let Ok(mut g) = settled().lock() {
            g.insert((name.clone(), payload_hash(payload), Some(emblem)));
        }
    }
    if !changed.is_empty() {
        s.put_cards(changed);
        s.touch("roster cards carry the equipped emblem");
    }
    cards
}

/// The level a store character's cards carry: its profile's character_level progression through
/// the game's level curve ([`summarize`]), or that curve at 0 XP before a profile was read. None
/// without the curve (the cards then keep what they carry).
fn store_level(s: &Store) -> Option<u32> {
    s.chr().summary.as_ref().map(|m| m.level)
        .or_else(|| s.curves.by_name(progression::CHARACTER_LEVEL).map(|c| c.level(0)))
}

/// 56578 decoded peer view (`0x808017FD`): the Light stat entry's value (stat table at +0x838, key 0
/// = Light; notes/ps4-56578-level1-2026-11-02.md). The roster fixtures carry 385 here.
const PEER_LIGHT_AT: usize = 0x83C;
/// 56578 decoded roster card (`0x80801810`): Light, after the level at +0x10 (same note: 385 -> 5).
const ROSTER_LIGHT_AT: usize = 0x14;

/// `D1_LIGHT_FROM_GEAR`: the character's Light from its equipped gear, the way the client sums stat 0
/// when the profile carries no override. Each weighted equip index (curve 0's `slot_weights` in the
/// exported stat curves, keyed `index << 8`: weapons 12, armour 10, class item, Ghost and artifact 8,
/// of 100) contributes its item's Light: curve 0 at the element's level (+0x18) plus the quality of
/// its curve offset (+0x20), floored. An empty slot counts 0; the weighted sum is floored. None with
/// the knob off, without a decoded profile, or when an equipped item's element is missing or does
/// not decode (the cards then keep what they carry).
fn store_gear_light(s: &Store) -> Option<u32> {
    if !light_from_gear() {
        return None;
    }
    let profile = s.chr().profile_object.as_ref()?;
    let items = &s.chr().items;
    gear_light(profile, |soid| {
        let wire = &items.iter().find(|i| i.soid == soid)?.element;
        d1_rsat::decode(ITEM_ELEMENT_TAG, wire).ok().map(|d| d.object)
    })
}

/// [`store_gear_light`] on a decoded profile; `element` gives an equipped SOID's decoded element.
fn gear_light(profile: &[u8], element: impl Fn(u64) -> Option<Vec<u8>>) -> Option<u32> {
    use crate::progression::layout::EQUIPPED;
    use crate::investment::snapshot::element as el;
    let curve = crate::content::stat_curves().first()?; // curve 0 = Light (stat key 0)
    let total: u64 = curve.slot_weights.iter().map(|[_, w]| u64::from(*w)).sum();
    if total == 0 {
        return None;
    }
    let mut sum = 0u64;
    for [key, weight] in &curve.slot_weights {
        let at = EQUIPPED + 8 * usize::from(key >> 8);
        let soid = u64::from_le_bytes(profile.get(at..at + 8)?.try_into().ok()?);
        if soid == 0 {
            continue;
        }
        let e = element(soid)?;
        if e.len() < el::CURVE_OFFSET + 2 {
            return None;
        }
        let light = curve.primary(el::i32_at(&e, el::LEVEL), el::i16_at(&e, el::CURVE_OFFSET))?;
        sum += u64::from(*weight) * u64::from(light);
    }
    u32::try_from(sum / total).ok()
}

/// The item element tag (`0x80801732`), for the native codec.
const ITEM_ELEMENT_TAG: u32 = 0x8080_1732;

/// Write `level` into a decoded peer view (u32 at +0x30, f32 at +0x38), and `light` at
/// [`PEER_LIGHT_AT`], so a peer card re-encoded for a push carries the store character's own values
/// even before [`cards_following_level`] ran.
fn write_peer_level(obj: &mut [u8], level: Option<u32>, light: Option<u32>) {
    if let (Some(l), Some(w)) = (level, obj.get_mut(0x30..0x3C)) {
        w[..4].copy_from_slice(&l.to_le_bytes());
        w[8..12].copy_from_slice(&(l as f32).to_le_bytes());
    }
    if let (Some(l), Some(w)) = (light, obj.get_mut(PEER_LIGHT_AT..PEER_LIGHT_AT + 4)) {
        w.copy_from_slice(&l.to_le_bytes());
    }
}

/// A roster file about to be pushed as a delta (`f0t1-*` / `f2t1-*`, e.g. a loot grant's fixture
/// card) with the store character's level written in ([`card_with_level`]). Without a store, a level,
/// or a decodable card, the payload goes out as it is.
pub fn card_at_store_level(name: &str, payload: Vec<u8>) -> Vec<u8> {
    let Some((Some(level), light)) = view(|s| (store_level(s), store_gear_light(s))) else { return payload };
    match card_with_level(&crate::vendor::oracle_path(), name, &payload, level, light) {
        Ok(Some(encoded)) => encoded,
        Ok(None) => payload,
        Err(e) => {
            tracing::warn!("      ⛔ roster level: the pushed {name} keeps its level ({e:#})");
            payload
        }
    }
}

/// Cards already checked for a level and Light: (name, payload hash, level, Light or u32::MAX).
fn level_settled() -> &'static Mutex<std::collections::HashSet<(String, u64, u32, u32)>> {
    static S: OnceLock<Mutex<std::collections::HashSet<(String, u64, u32, u32)>>> = OnceLock::new();
    S.get_or_init(Default::default)
}

/// Re-encode a peer view (`f0t1-*`: level u32 at +0x30, f32 at +0x38, Light at [`PEER_LIGHT_AT`])
/// or roster card (`f2t1-*`: level u32 at +0x10, Light at [`ROSTER_LIGHT_AT`]) so it carries `level`
/// and, when given, `light` (`D1_LIGHT_FROM_GEAR`). Ok(None) when the card has neither tag or already
/// carries them. The re-encoded card must read back what was written; any failure is an Err and the
/// caller keeps the card as it was.
fn card_with_level(oracle: &str, name: &str, payload: &[u8], level: u32, light: Option<u32>) -> anyhow::Result<Option<Vec<u8>>> {
    let (tag, at, float_at, light_at) = if name.starts_with("f0t1-") {
        (PEER_VIEW_TAG, 0x30usize, Some(0x38usize), PEER_LIGHT_AT)
    } else if name.starts_with("f2t1-") {
        (ROSTER_CARD_TAG, 0x10usize, None, ROSTER_LIGHT_AT)
    } else {
        return Ok(None);
    };
    let mut obj = crate::vendor::decode_object(oracle, tag, payload, "level-card")?;
    let need = float_at.unwrap_or(at).max(if light.is_some() { light_at } else { 0 }) + 4;
    anyhow::ensure!(obj.len() >= need, "the decoded card is too short");
    let before = obj.clone();
    obj[at..at + 4].copy_from_slice(&level.to_le_bytes());
    if let Some(f) = float_at {
        obj[f..f + 4].copy_from_slice(&(level as f32).to_le_bytes());
    }
    if let Some(l) = light {
        obj[light_at..light_at + 4].copy_from_slice(&l.to_le_bytes());
    }
    if tag == PEER_VIEW_TAG {
        let filled = fill_empty_weapon_tables(&mut obj);
        if filled > 0 {
            tracing::info!("      ⭐ weapon stats: {filled} empty weapon stat table(s) of {name} filled from the committed table");
        }
    }
    if obj == before {
        return Ok(None);
    }
    let encoded = crate::vendor::encode(oracle, tag, &obj, &crate::vendor::unique_name("level-card"))?.0;
    let back = crate::vendor::decode_object(oracle, tag, &encoded, "level-card-check")?;
    anyhow::ensure!(back.get(at..at + 4) == Some(&level.to_le_bytes()[..]), "the re-encoded card does not read back the level");
    if let Some(l) = light {
        anyhow::ensure!(back.get(light_at..light_at + 4) == Some(&l.to_le_bytes()[..]), "the re-encoded card does not read back the Light");
    }
    Ok(Some(encoded))
}

/// The store's roster cards carrying the character's own level ([`store_level`]), not the level of
/// the fixture they were seeded from (the roster fixtures are level-40 cards), kept in the store,
/// under the caller's one lock. With `D1_LIGHT_FROM_GEAR` the cards also carry the Light of the
/// equipped gear ([`store_gear_light`]), not the fixture's 385; otherwise Light is not touched. A
/// card that does not decode keeps its bytes.
fn cards_following_level(s: &mut Store, mut cards: Vec<(String, Vec<u8>)>) -> Vec<(String, Vec<u8>)> {
    let Some(level) = store_level(s) else { return cards };
    if !cards.iter().any(|(n, _)| n.starts_with("f0t1-") || n.starts_with("f2t1-")) {
        return cards;
    }
    let light = store_gear_light(s);
    if light_from_gear() && light.is_none() {
        tracing::warn!("      ⛔ roster Light: the equipped gear's Light could not be worked out; the cards keep theirs");
    }
    let key_light = light.unwrap_or(u32::MAX);
    let oracle = crate::vendor::oracle_path();
    let mut changed = Vec::new();
    for (name, payload) in cards.iter_mut() {
        if level_settled().lock().map(|g| g.contains(&(name.clone(), payload_hash(payload), level, key_light))).unwrap_or(false) {
            continue;
        }
        match card_with_level(&oracle, name, payload, level, light) {
            Ok(Some(encoded)) => {
                match light {
                    Some(l) => tracing::warn!("      💾 roster level: {name} now carries level {level}, Light {l} (the equipped gear)"),
                    None => tracing::warn!("      💾 roster level: {name} now carries level {level}"),
                }
                *payload = encoded.clone();
                changed.push((name.clone(), encoded));
            }
            Ok(None) => {}
            // Settled too: a card that does not decode is not retried on every serve.
            Err(e) => tracing::warn!("      ⛔ roster level: {name} kept as it was ({e:#})"),
        }
        if let Ok(mut g) = level_settled().lock() {
            g.insert((name.clone(), payload_hash(payload), level, key_light));
        }
    }
    if !changed.is_empty() {
        s.put_cards(changed);
        s.touch("roster cards carry the character's level");
    }
    cards
}

/// `D1_ROSTER_CARDS_PROFILE_SOID`: on only when the value is `1`.
fn roster_cards_profile_soid_enabled() -> bool {
    std::env::var("D1_ROSTER_CARDS_PROFILE_SOID").is_ok_and(|v| v.trim() == "1")
}

/// The roster cards: the store's (carrying the equipped emblem), or `D1_ROSTER_DIR`'s. Without
/// `D1_STORE=1` there is no store and the directory is read untouched. With
/// `D1_ROSTER_CARDS_PROFILE_SOID=1` the store's cards are served under the profile SOID
/// ([`cards_keyed_to_profile`]).
pub fn roster_cards() -> Option<Vec<(String, Vec<u8>)>> {
    if let Some((cards, profile)) = current_store().and_then(|m| m.lock().ok().map(|mut s| {
        let cards = cards_following_emblem(&mut s);
        (cards_following_level(&mut s, cards), s.chr().profile_soid)
    })) {
        return Some(if roster_cards_profile_soid_enabled() { cards_keyed_to_profile(profile, cards) } else { cards });
    }
    read_roster_dir(&std::env::var("D1_ROSTER_DIR").ok().filter(|d| !d.is_empty())?)
}

/// [`roster_cards`] under their stored names and keys (not rekeyed to the profile SOID), for readers that
/// find a card by the character it is stored for.
fn roster_cards_as_stored() -> Option<Vec<(String, Vec<u8>)>> {
    if let Some(cards) = current_store().and_then(|m| m.lock().ok().map(|mut s| {
        let cards = cards_following_emblem(&mut s);
        cards_following_level(&mut s, cards)
    })) {
        return Some(cards);
    }
    read_roster_dir(&std::env::var("D1_ROSTER_DIR").ok().filter(|d| !d.is_empty())?)
}

/// The weapon buckets whose first item opens a slot: primary, special, heavy.
const WEAPON_BUCKETS: [u8; 3] = [0x02, 0x03, 0x04];

/// `D1_UNLOCK_SLOTS`: on only when the value is `1`.
fn unlock_slots_enabled() -> bool {
    std::env::var("D1_UNLOCK_SLOTS").is_ok_and(|v| v.trim() == "1")
}

/// The profile slots of a character weapon bucket.
fn weapon_bucket_slots(bucket: u8) -> Option<std::ops::Range<u16>> {
    let info = crate::store::bucket(bucket).filter(|i| i.scope == 0)?;
    Some(info.first..info.first + info.count)
}

/// Open the weapon slots a decoded profile object holds an item for: the completion sub of a weapon
/// bucket ([`crate::vendors::purchase::weapon_slot_sub`]) becomes 2 when the bucket holds an item
/// (content not `0xFFFF`). An empty bucket and a sub already 2 are left alone. True when one changed.
pub fn unlock_slots(object: &mut [u8]) -> bool {
    if object.len() != layout::OBJECT_BYTES {
        return false;
    }
    let mut changed = false;
    for bucket in WEAPON_BUCKETS {
        let (Some(slots), Some((sub, _))) = (weapon_bucket_slots(bucket), crate::vendors::purchase::weapon_slot_sub(bucket)) else { continue };
        let held = slots.into_iter().any(|s| {
            let e = layout::ITEM_SLOTS + layout::ITEM_SLOT_STRIDE * usize::from(s);
            u16::from_le_bytes([object[e], object[e + 1]]) != 0xFFFF
        });
        let at = crate::store::PROFILE_COMPLETIONS + usize::from(sub);
        if held && object[at] != 2 {
            object[at] = 2;
            changed = true;
        }
    }
    changed
}

/// The contact cards' (family 2/0 and 0/0, `0x808018B7`) link key at `+0x08`.
const CONTACT_TAG: &str = "0x808018B7";
const CONTACT_LINK_AT: usize = 0x08;

/// D1: the cards served under the character's profile SOID. The character screen's top nameplate (build
/// 56578, `0x9A61E3`..`0x9A6202`) looks the peer view (family 0/1) up by the profile SOID (`…0201`, seen live
/// 10 Dec); the stored cards use the fixtures' link key `…0501`, so it found nothing and took its no-data
/// branch (`0x9A6451`): no emblem on the plate, while the roster rows (contact -> link key) drew it. Here the
/// peer view and roster card (0/1, 2/1) take the profile SOID as their key and the contacts link to it, at
/// serve time only (the store keeps its cards). All or nothing: a card that does not decode or encode leaves
/// every card as stored. Each result is kept per (cards, profile SOID), so the codec runs once per change.
/// Behind `D1_ROSTER_CARDS_PROFILE_SOID=1`: one observation (10 Dec), unverified in game.
fn cards_keyed_to_profile(profile: u64, cards: Vec<(String, Vec<u8>)>) -> Vec<(String, Vec<u8>)> {
    let old = cards.iter().find_map(|(n, _)| {
        n.strip_prefix("f0t1-").or_else(|| n.strip_prefix("f2t1-"))
            .and_then(|k| u64::from_str_radix(k.trim_end_matches(".bin"), 16).ok())
    });
    let Some(old) = old.filter(|o| profile != 0 && *o != profile) else { return cards };
    let sig = (cards.iter().map(|(n, p)| (n.clone(), payload_hash(p))).collect::<Vec<_>>(), profile);
    static DONE: OnceLock<Mutex<std::collections::HashMap<(Vec<(String, u64)>, u64), Vec<(String, Vec<u8>)>>>> = OnceLock::new();
    let done = DONE.get_or_init(Default::default);
    if let Some(hit) = done.lock().ok().and_then(|d| d.get(&sig).cloned()) {
        return hit;
    }
    let oracle = crate::vendor::oracle_path();
    let rekey = |name: &str, payload: &[u8]| -> anyhow::Result<(String, Vec<u8>)> {
        let (tag, at, new_name) = if name.starts_with("f0t0-") || name.starts_with("f2t0-") {
            (CONTACT_TAG, CONTACT_LINK_AT, name.to_string())
        } else if name.starts_with("f0t1-") || name.starts_with("f2t1-") {
            let tag = if name.starts_with("f0t1-") { PEER_VIEW_TAG } else { ROSTER_CARD_TAG };
            (tag, 0, format!("{}{profile:016x}.bin", &name[..5]))
        } else {
            return Ok((name.to_string(), payload.to_vec()));
        };
        let mut obj = crate::vendor::decode_object(&oracle, tag, payload, "rekey-card")?;
        let key = obj.get(at..at + 8).map(|b| u64::from_le_bytes(b.try_into().unwrap())).ok_or_else(|| anyhow::anyhow!("{name}: too short"))?;
        if key != old {
            return Ok((name.to_string(), payload.to_vec()));
        }
        obj[at..at + 8].copy_from_slice(&profile.to_le_bytes());
        let encoded = crate::vendor::encode(&oracle, tag, &obj, &crate::vendor::unique_name("rekey-card"))?.0;
        let back = crate::vendor::decode_object(&oracle, tag, &encoded, "rekey-card-check")?;
        anyhow::ensure!(back == obj, "{name}: the re-encoded card does not read back");
        Ok((new_name, encoded))
    };
    let out: anyhow::Result<Vec<_>> = cards.iter().map(|(n, p)| rekey(n, p)).collect();
    match out {
        Ok(out) => {
            tracing::warn!("      ⭐ roster cards: served under the profile SOID {profile:#x} (stored link key {old:#x})");
            if let Ok(mut d) = done.lock() {
                d.insert(sig, out.clone());
            }
            out
        }
        Err(e) => {
            tracing::warn!("      ⛔ roster cards: not rekeyed to the profile SOID ({e:#}); served as stored");
            cards
        }
    }
}

/// The select tile's object: family 3 / type 1, `0x80801954`, 2,688 B.
const SELECT_CARD_TAG: &str = "0x80801954";
// The peer view (`0x808017FD`, 2,632 B) and the select card (2,688 B) carry one shared block; mirrors
// d1-oracle `character::{PEER_BLOCK, OFF_STATS_BLOCK, BLOCK_SIZE, TRAILER_SIZE}` (this crate does not
// depend on d1-oracle).
const PEER_STRUCT: usize = 2632;
const SELECT_CARD_STRUCT: usize = 2688;
const PEER_BLOCK_AT: usize = 0x30;
const CARD_BLOCK_AT: usize = 0x68;
const SHARED_BLOCK: usize = 0xA08;
const SHARED_TRAILER: usize = 0x10;

/// The inverse of d1-oracle `to_peer_object`: the decoded peer view re-laid as the select card. The
/// card-only field at `[0x30, 0x68)` stays zero. None when `peer` is not 2,632 B.
fn select_card_from_peer(peer: &[u8]) -> Option<Vec<u8>> {
    if peer.len() != PEER_STRUCT
        || PEER_BLOCK_AT + SHARED_BLOCK + SHARED_TRAILER != PEER_STRUCT
        || CARD_BLOCK_AT + SHARED_BLOCK + SHARED_TRAILER != SELECT_CARD_STRUCT
    {
        return None;
    }
    let mut c = vec![0u8; SELECT_CARD_STRUCT];
    c[..PEER_BLOCK_AT].copy_from_slice(&peer[..PEER_BLOCK_AT]);
    c[CARD_BLOCK_AT..CARD_BLOCK_AT + SHARED_BLOCK + SHARED_TRAILER]
        .copy_from_slice(&peer[PEER_BLOCK_AT..PEER_BLOCK_AT + SHARED_BLOCK + SHARED_TRAILER]);
    Some(c)
}

/// The store character's own peer card in `cards`: `f0t1-<soid>.bin` when there is one, else the only
/// `f0t1-*` card. A store holds one character, and its seeded cards keep the roster fixture's link
/// key (`f0t1-d100000000000501.bin`, the key its 2/0 contact and 2/1 card also carry), not the SOID
/// the store keys the character by (`D1_CHARACTER_SOID`, 0x...0101). Two or more cards, none named
/// for `soid`: None.
fn own_peer_card(soid: u64, cards: &[(String, Vec<u8>)]) -> Option<&(String, Vec<u8>)> {
    let name = format!("f0t1-{soid:016x}.bin");
    if let Some(c) = cards.iter().find(|(n, _)| n.eq_ignore_ascii_case(&name)) {
        return Some(c);
    }
    let mut peers = cards.iter().filter(|(n, _)| n.starts_with("f0t1-"));
    match (peers.next(), peers.next()) {
        (Some(c), None) => Some(c),
        _ => None,
    }
}

/// The encoded select card (3/1) for the character `soid`, derived from its own peer card in `cards`
/// ([`own_peer_card`]). The derived copy is keyed by `soid` (the roster's cards keep their link key)
/// and, with `level`, carries that level (u32 at +0x68, f32 at +0x70: the peer's +0x30/+0x38 re-laid,
/// the fields [`set_card_level`] writes). None, with a warning naming why, when there is no such card
/// or a step fails.
fn select_card_from_cards(oracle: &str, soid: u64, cards: &[(String, Vec<u8>)], level: Option<u32>) -> Option<Vec<u8>> {
    let Some((name, payload)) = own_peer_card(soid, cards) else {
        let n = cards.iter().filter(|(n, _)| n.starts_with("f0t1-")).count();
        tracing::warn!("      ⛔ character select: no peer card for {soid:#x} ({n} f0t1 card(s), none named for it); the 3/1 card stays as it was");
        return None;
    };
    let step = || -> anyhow::Result<Vec<u8>> {
        let peer = crate::vendor::decode_object(oracle, PEER_VIEW_TAG, payload, "select-card-peer")?;
        let mut card = select_card_from_peer(&peer)
            .ok_or_else(|| anyhow::anyhow!("the decoded peer card is {} B, not {PEER_STRUCT}", peer.len()))?;
        // The card must be the one its file name keys (the roster's link key): a card that decodes
        // to another SOID, or none, is not this character's.
        let at = u64::from_le_bytes(card[..8].try_into().expect("8 bytes"));
        let key = name.trim_end_matches(".bin").rsplit('-').next().and_then(|k| u64::from_str_radix(k, 16).ok());
        anyhow::ensure!(at != 0 && Some(at) == key, "the card's SOID {at:#x} is not the key its name carries ({name})");
        card[..8].copy_from_slice(&soid.to_le_bytes());
        if let Some(l) = level {
            card[0x68..0x6C].copy_from_slice(&l.to_le_bytes());
            card[0x70..0x74].copy_from_slice(&(l as f32).to_le_bytes());
        }
        Ok(crate::vendor::encode(oracle, SELECT_CARD_TAG, &card, &crate::vendor::unique_name("select-card"))?.0)
    };
    match step() {
        Ok(p) => Some(p),
        Err(e) => {
            tracing::warn!("      ⛔ character select: {name} did not become a 3/1 card ({e:#}); the 3/1 card stays as it was");
            None
        }
    }
}

/// The 3/1 card for the CURRENT store character, derived at serve time from its f0t1 roster card
/// (so a character stored before this existed is fixed too, and nothing is cached into
/// `Character.character`). `serving` is the character SOID the family-3 body is keyed by: the card
/// is derived only when it is the store's character. Its level is the store's: the profile's
/// character_level progression through the game's level curve ([`summarize`]), or that curve at
/// 0 XP before a profile was read. None without a store, on a mismatch, or when the derivation fails.
pub fn select_card_from_roster(serving: u64) -> Option<Vec<u8>> {
    let Some(soid) = view(|s| s.character_soid()).filter(|s| *s != 0) else {
        tracing::warn!("      ⛔ character select: no store character; the 3/1 card stays as it was");
        return None;
    };
    if soid != serving {
        tracing::warn!("      ⛔ character select: the store's character is {soid:#x} but family 3 is served for {serving:#x}; the 3/1 card stays as it was");
        return None;
    }
    let level = view(|s| s.chr().summary.as_ref().map(|m| m.level)
        .or_else(|| s.curves.by_name(progression::CHARACTER_LEVEL).map(|c| c.level(0)))).flatten();
    let cards = roster_cards_as_stored()?;
    select_card_from_cards(&crate::vendor::oracle_path(), soid, &cards, level)
}

/// Decode `payload` with the client's codec off the caller's task, then adopt it.
fn decode_later(payload: Vec<u8>) {
    let who = crate::players::current();
    std::thread::spawn(move || crate::players::run_as(who, || {
        let oracle = crate::vendor::oracle_path();
        match crate::vendor::decode_object(&oracle, "0x80801743", &payload, "store-profile") {
            Ok(obj) => with("profile", |s| {
                let events = s.adopt_object(&payload, obj)?;
                if events.iter().any(|e| e.contains("completed") || e.contains("unlock")) {
                    s.save("profile decoded: a completion")?;
                } else {
                    s.touch("profile decoded");
                }
                Ok(events)
            }),
            Err(e) => {
                tracing::warn!("      ⛔ player store: the delivered profile did not decode ({e:#}); its summary waits");
                return;
            }
        }
        // The adopted object may lack the store's reputation (a completion's reward row, a grant
        // made while it was undecoded, an older payload): push the folded profile.
        if let Err(e) = push_profile("profile decoded: reputation folded in") {
            tracing::warn!("      ⛔ player store: the reputation push failed ({e:#})");
        }
    }));
}

/// A profile push the client received (`D1_PROFILE_PUSH_FILE`, with its optional item).
pub fn note_profile_delivered(payload: &[u8], item: Option<(u64, &[u8])>) {
    let mut decode = false;
    with("profile push", |s| {
        decode = s.set_profile(payload, "push");
        if let Some((soid, element)) = item {
            s.put_item(soid, element);
        }
        if decode || item.is_some() {
            s.save(&format!("profile push ({} B{})", payload.len(), item.map(|i| format!(", item {:#x}", i.0)).unwrap_or_default()))?;
        }
        Ok(Vec::new())
    });
    if decode {
        decode_later(payload.to_vec());
    }
    // A new item's art and default dyes, looked up now rather than when it is first equipped
    // (the first equip of a just-given item waited ~1.3 s for them).
    if let Some((_, element)) = item {
        let element = element.to_vec();
        let class = std::env::var("D1_CHARACTER_CLASS").ok().and_then(|v| v.trim().parse().ok()).unwrap_or(0u8);
        std::thread::spawn(move || {
            let oracle = crate::vendor::oracle_path();
            if let Ok(found) = art_lookup(&oracle, &[element], class) {
                for content in found.keys() {
                    let _ = default_dyes(&oracle, *content);
                }
            }
        });
    }
}

/// An account push the client received (`D1_ACCOUNT_PUSH_FILE`).
pub fn note_account_delivered(payload: &[u8]) {
    with("account push", |s| {
        if s.record.account.payload.as_deref() != Some(payload) {
            s.record.account.payload = Some(payload.to_vec());
            s.save(&format!("account push ({} B)", payload.len()))?;
        }
        Ok(Vec::new())
    });
}

/// Store each `(soid, element)` the responder changed as it served it (`D1_ITEM_GRIDS_ON_SERVE`),
/// so the 801/802 handlers read what the client was given, then save once. One save for the whole
/// sign-on serve: a save per item (one fsync each) took 34 s on a busy disk in lab run lg1, past
/// the client's investment timeout. Nothing to store: no save.
pub fn note_served_items(items: &[(u64, Vec<u8>)], why: &str) {
    if items.is_empty() {
        return;
    }
    with(why, |s| {
        put_served_items(s, items, why)?;
        Ok(Vec::new())
    });
}

/// [`note_served_items`] on a given store.
fn put_served_items(s: &mut Store, items: &[(u64, Vec<u8>)], why: &str) -> anyhow::Result<()> {
    for (soid, element) in items {
        s.put_item(*soid, element);
    }
    let keys: Vec<String> = items.iter().map(|(k, _)| format!("{k:#x}")).collect();
    s.save(&format!("{why}: {} item(s) {}", items.len(), keys.join(" ")))
}

/// A loot grant the client received: the item, the profile after it, and the peer cards pushed
/// with it (`D1_LOOT_GRANT_ROSTER`'s type-1 cards).
pub fn note_loot_grant(soid: u64, element: &[u8], profile: Option<&[u8]>) {
    let mut decode = None;
    with("loot grant", |s| {
        s.put_item(soid, element);
        if let Some(p) = profile {
            if s.set_profile(p, "loot") {
                decode = Some(p.to_vec());
            }
        }
        if let Some(dir) = std::env::var("D1_LOOT_GRANT_ROSTER").ok().filter(|d| !d.is_empty()) {
            let cards: Vec<_> = read_roster_dir(&dir).unwrap_or_default().into_iter()
                .filter(|(n, _)| n.split_once('-').map(|(h, _)| h.ends_with("t1")).unwrap_or(false)).collect();
            s.put_cards(cards);
        }
        s.save(&format!("loot grant {soid:#x}"))?;
        Ok(Vec::new())
    });
    if let Some(p) = decode {
        decode_later(p);
    }
}

/// The pickup's change to a profile object, applied to the character's current one: every byte the
/// grant's profile (`after`) changes from the profile it was built against (`base`) is set in
/// `current`, unless the store has changed that byte itself, which it keeps. Returns the object and
/// how many bytes were applied and kept.
pub fn apply_pickup(current: &[u8], base: &[u8], after: &[u8]) -> (Vec<u8>, usize, usize) {
    let mut out = current.to_vec();
    let (mut applied, mut kept) = (0, 0);
    for i in 0..base.len().min(after.len()).min(current.len()) {
        if base[i] != after[i] {
            if current[i] == base[i] {
                out[i] = after[i];
                applied += 1;
            } else {
                kept += 1;
            }
        }
    }
    (out, applied, kept)
}

/// `D1_LIGHT_FROM_GEAR`: an encoded profile about to be served, without its stat override (decode,
/// clear, encode). Off, already clear, or a decode/encode failure: the payload as it is.
pub fn profile_without_override(payload: Vec<u8>) -> Vec<u8> {
    if !light_from_gear() {
        return payload;
    }
    let oracle = crate::vendor::oracle_path();
    let mut obj = match crate::vendor::decode_object(&oracle, "0x80801743", &payload, &crate::vendor::unique_name("light-out-in")) {
        Ok(o) => o,
        Err(e) => {
            tracing::warn!("      ⛔ profile: did not decode ({e:#}); served with its Light override");
            return payload;
        }
    };
    if !clear_stat_override(&mut obj) {
        return payload;
    }
    match crate::vendor::encode(&oracle, "0x80801743", &obj, &crate::vendor::unique_name("light-out")) {
        Ok((encoded, _)) => {
            log_light_override_off();
            encoded
        }
        Err(e) => {
            tracing::warn!("      ⛔ profile: re-encoding without the Light override failed ({e:#}); served as it was");
            payload
        }
    }
}

/// F43 (run agr20): with the store on, a loot grant's fixture profile replaced the character's
/// profile, from which the store had moved on (the started activity's field [6], pushed as the
/// family-4 delta before it), and the client crashed applying it. The pickup is instead the change
/// between the profile the grant's was built against (`D1_PROFILE_FILE`, the seed) and the grant's
/// profile (the pending record cleared, the item in its slot and bucket, the slot's completion),
/// applied to the store's current profile object and re-encoded. None when the store is off or an
/// object is unavailable: the grant then sends its fixture profile as before.
pub fn loot_grant_profile(grant: &[u8]) -> Option<Vec<u8>> {
    let m = current_store()?;
    let seed_path = std::env::var("D1_PROFILE_FILE").ok().filter(|p| !p.trim().is_empty())?;
    let seed = std::fs::read(&seed_path).ok()?;
    let oracle = crate::vendor::oracle_path();
    let decode = |payload: &[u8], name: &str| {
        crate::vendor::decode_object(&oracle, "0x80801743", payload, &crate::vendor::unique_name(name))
    };
    let (base, after) = match (decode(&seed, "grant-base"), decode(grant, "grant-after")) {
        (Ok(a), Ok(b)) if a.len() == b.len() => (a, b),
        (a, b) => {
            tracing::warn!("      ⛔ player store: the loot grant's profile pair did not decode alike ({:?}, {:?}); its fixture profile goes out",
                           a.err().map(|e| e.to_string()), b.err().map(|e| e.to_string()));
            return None;
        }
    };
    let mut s = m.lock().ok()?;
    let current = match s.chr().profile_object.clone() {
        Some(o) => o,
        None => decode(s.chr().profile.as_deref()?, "grant-current").ok()?,
    };
    if current.len() != base.len() {
        tracing::warn!("      ⛔ player store: the character's profile object is {} bytes, the grant's {}; its fixture profile goes out",
                       current.len(), base.len());
        return None;
    }
    let (obj, applied, kept) = apply_pickup(&current, &base, &after);
    s.chr_mut().profile_object = Some(obj);
    if let Err(e) = reencode(&mut s) {
        tracing::warn!("      ⛔ player store: the picked-up profile did not encode ({e:#}); its fixture profile goes out");
        return None;
    }
    s.chr_mut().profile_source = "loot".into();
    tracing::warn!("      💾 player store: the pickup applied to the character's profile ({applied} bytes; {kept} the store had changed kept) (F43)");
    s.chr().profile.clone()
}

/// Write a vendor change through (vendor.rs, after it wrote the pushes).
pub fn note_vendor(c: VendorCommit) {
    with("vendor", |s| s.commit_vendor(c));
}

/// What vendor.rs starts from. None when the store is off; `profile` None means the knob's object
/// (`D1_VENDOR_PROFILE_OBJ`), as before the store, while the served profile is still the seed.
pub struct VendorSeed {
    pub profile: Option<Vec<u8>>,
    pub slots: BTreeMap<u16, (u16, u32)>,
    pub slot_instances: BTreeMap<u16, u64>,
    pub next_item_soid: Option<u64>,
    pub refunds: Vec<Refund>,
}

pub fn vendor_seed() -> Option<VendorSeed> {
    let (object, payload, source, slots, slot_instances, next, refunds) = view(|s| {
        let c = s.chr();
        (c.profile_object.clone(), c.profile.clone(), c.profile_source.clone(), s.record.account.slots.clone(),
         s.record.account.slot_instances.clone(), s.record.account.next_item_soid, s.record.account.refunds.clone())
    })?;
    let profile = match (object, payload) {
        (Some(o), _) => Some(o),
        (None, _) if source.starts_with("seed") => None,
        (None, Some(p)) => match crate::vendor::decode_object(&crate::vendor::oracle_path(), "0x80801743", &p, "store-vendor-seed") {
            Ok(o) => Some(o),
            Err(e) => {
                tracing::warn!("      ⛔ player store: the stored profile did not decode for the vendor state ({e:#})");
                None
            }
        },
        (None, None) => None,
    };
    Some(VendorSeed { profile, slots, slot_instances, next_item_soid: next, refunds })
}

// ── control commands ────────────────────────────────────────────────────────────────────────

/// One `D1_STORE_CONTROL` command.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Command {
    /// The character enters an activity (field [6]).
    Activity(u16),
    /// XP from the server (character_level, then prestige).
    Xp(u32),
    /// `set-xp N`: character_level progress set to N (not added); the peer view's and the character
    /// record's level follow (item manager, 14 Nov).
    SetXp(u32),
    /// `subclass-xp N`: the equipped subclass item's own progression (element +0x38) set to N.
    SubclassXp(u32),
    /// `account-stack SLOT CONTENT N`: an account inventory slot (Glimmer 308, Silver 309, Legendary
    /// Marks 310, ...) holds N of CONTENT (0 empties it); the account is pushed (item manager).
    AccountStack(u16, u16, u32),
    /// The activity completes: field [6], the rewards table's subs and XP.
    Complete(u16),
    /// The activity completes aside: its subs and XP, with field [6] left on the current activity
    /// (the lab's remap stand-in, `D1_STORE_SEED_COMPLETED`).
    CompleteAside(u16),
    /// No current activity: field [6] = `ffff` (the live reset after a cinematic's 8).
    ClearActivity,
    /// The activity's completion subs back to 0 (`progression::uncomplete`).
    Uncomplete(u16),
    /// `uncompleted CHARACTER ACTIVITY_HASH`: the activity no longer completed on the character
    /// (its completion subs cleared, its completion record dropped); XP stays. The patrol launch
    /// uses it so the sign-in launches A Guardian Rises (served as the patrol) instead of orbit.
    Uncompleted(crate::rewards::remote::GrantTarget, u32),
    /// The activity's completion subs set again, with no XP (`complete_aside` without the row's XP).
    Recomplete(u16),
    /// `recompleted CHARACTER ACTIVITY_HASH`: undo `uncompleted` - the completion subs and record
    /// back, with no XP, reputation or unlocks (the first completion paid them). The orbit launch
    /// uses it, so switching between orbit and patrol launches never pays a mission twice.
    Recompleted(crate::rewards::remote::GrantTarget, u32),
    Checkpoint(u16, String),
    /// `checkpoint N -` or `clear-checkpoint N`: a full clear spends the checkpoint.
    ClearCheckpoint(u16),
    /// `lockout N ENCOUNTER week=W`: the encounter's loot was paid in reset week W.
    Lockout(u16, String, u64),
    Reputation(String, u32),
    /// `give HASH [QTY]`: any item, by its manifest hash, into the character's inventory at no
    /// cost, delivered as a purchase is (`vendors::purchase::give`, `vendor::give_item`).
    Give(u32, u32),
    Unlock { add: Vec<u16>, clear: Vec<u16> },
    /// `grant CHARACTER ACTIVITY_HASH OUTCOME ...` from the activity host (`rewards::remote`).
    Grant(crate::rewards::remote::GrantCommand),
    /// `handoff CHARACTER ACTIVITY_INDEX [from=HASH] [hash=HASH]` (stream O2, `rewards::remote`).
    HandOff(crate::rewards::remote::HandOffCommand),
    /// `completed CHARACTER ACTIVITY_HASH [aside]`: the activity host's scripts completed the
    /// activity (`activity_complete`); `complete` for the player the target names, now (run fg2h).
    /// `aside` (the lab's remap stand-in, run fg2i) keeps field [6] on the served activity.
    Completed(crate::rewards::remote::GrantTarget, u32, bool),
    /// `started CHARACTER ACTIVITY_HASH`: the activity host served the activity at the join; field
    /// [6] names it, completed 0, as the live host's profile push at the join did (run fg2j).
    Started(crate::rewards::remote::GrantTarget, u32),
    /// `ended CHARACTER ACTIVITY_HASH`: a cinematic-only activity ended (its 8); field [6] = `ffff`
    /// if it still names that activity, pushed with the reply to the client's next 104 (run fg2j).
    Ended(crate::rewards::remote::GrantTarget, u32),
    /// `start-over`: every character leaves the record and creation is offered again (`D1_CREATE_IF_NEW`).
    StartOver,
    /// D1 `talent SOID NODE`: choose a talent node (a weapon's sight, scope or perk; a subclass's
    /// ability) on a held item, exactly as the game's 802 does ([`apply_talent_node`]).
    Talent(u64, u8),
}

pub fn parse_command(line: &str) -> anyhow::Result<Command> {
    let f: Vec<&str> = line.split_whitespace().collect();
    let num = |i: usize| -> anyhow::Result<u32> {
        f.get(i).ok_or_else(|| anyhow::anyhow!("{line:?}: missing argument {i}"))?.parse().map_err(|e| anyhow::anyhow!("{line:?}: {e}"))
    };
    Ok(match f.first().copied() {
        Some("start-over") => {
            anyhow::ensure!(f.len() == 1, "{line:?}: start-over takes no argument");
            Command::StartOver
        }
        Some("talent") => {
            anyhow::ensure!(f.len() == 3, "{line:?}: talent takes SOID NODE");
            let soid = u64::from_str_radix(f[1].trim_start_matches("0x"), 16).map_err(|e| anyhow::anyhow!("{line:?}: SOID: {e}"))?;
            let node = num(2)?;
            anyhow::ensure!(node < 36, "{line:?}: NODE is 0 to 35");
            Command::Talent(soid, node as u8)
        }
        Some("activity") if f.get(1..) == Some(&["-"][..]) => Command::ClearActivity,
        Some("activity") => Command::Activity(num(1)? as u16),
        Some("set-xp") => Command::SetXp(num(1)?),
        Some("subclass-xp") => Command::SubclassXp(num(1)?),
        Some("account-stack") => {
            anyhow::ensure!(f.len() == 4, "{line:?}: account-stack takes SLOT CONTENT N");
            let (slot, content) = (num(1)?, num(2)?);
            anyhow::ensure!(slot <= u32::from(u16::MAX) && content <= u32::from(u16::MAX), "{line:?}: SLOT and CONTENT are 16-bit");
            Command::AccountStack(slot as u16, content as u16, num(3)?)
        }
        Some("xp") => Command::Xp(num(1)?),
        Some("complete") => Command::Complete(num(1)? as u16),
        Some("checkpoint") if f.get(2..) == Some(&["-"][..]) => Command::ClearCheckpoint(num(1)? as u16),
        Some("checkpoint") => Command::Checkpoint(num(1)? as u16, f.get(2..).map(|r| r.join(" ")).unwrap_or_default()),
        Some("clear-checkpoint") => Command::ClearCheckpoint(num(1)? as u16),
        Some("lockout") => {
            let week = f.get(3).and_then(|w| w.strip_prefix("week=")).and_then(|w| w.parse().ok())
                .filter(|_| f.len() == 4)
                .ok_or_else(|| anyhow::anyhow!("{line:?}: lockout takes N ENCOUNTER week=W"))?;
            Command::Lockout(num(1)? as u16, f[2].to_string(), week)
        }
        Some("grant") => Command::Grant(crate::rewards::remote::parse(&f[1..]).map_err(|e| anyhow::anyhow!("{line:?}: {e:#}"))?),
        Some("handoff") => Command::HandOff(crate::rewards::remote::parse_handoff(&f[1..]).map_err(|e| anyhow::anyhow!("{line:?}: {e:#}"))?),
        Some(word @ ("completed" | "started" | "ended" | "uncompleted" | "recompleted")) => {
            let (who, hash, aside) = match (word, f.as_slice()) {
                (_, [_, who, hash]) => (who, hash, false),
                ("completed", [_, who, hash, "aside"]) => (who, hash, true),
                _ => anyhow::bail!("{line:?}: {word} takes CHARACTER ACTIVITY_HASH{}", if word == "completed" { " [aside]" } else { "" }),
            };
            let target = crate::rewards::remote::parse_target(who).map_err(|e| anyhow::anyhow!("{line:?}: {e:#}"))?;
            let hash = hash.strip_prefix("0x").map_or_else(|| hash.parse::<u32>().ok(), |h| u32::from_str_radix(h, 16).ok())
                .ok_or_else(|| anyhow::anyhow!("{line:?}: {hash:?} is not a 32-bit hash"))?;
            match word {
                "completed" => Command::Completed(target, hash, aside),
                "started" => Command::Started(target, hash),
                "uncompleted" => Command::Uncompleted(target, hash),
                "recompleted" => Command::Recompleted(target, hash),
                _ => Command::Ended(target, hash),
            }
        }
        Some("reputation") => Command::Reputation(f.get(1).ok_or_else(|| anyhow::anyhow!("{line:?}: no progression"))?.to_string(), num(2)?),
        Some("give") => {
            anyhow::ensure!((2..=3).contains(&f.len()), "{line:?}: give takes HASH [QTY]");
            let hash = f[1].strip_prefix("0x").map_or_else(|| f[1].parse::<u32>().ok(), |h| u32::from_str_radix(h, 16).ok())
                .ok_or_else(|| anyhow::anyhow!("{line:?}: {:?} is not a 32-bit item hash", f[1]))?;
            let quantity = if f.len() == 3 { num(2)? } else { 1 };
            let cap = crate::vendors::purchase::GIVE_MAX_QUANTITY;
            anyhow::ensure!((1..=cap).contains(&quantity), "{line:?}: QTY is 1 to {cap}");
            Command::Give(hash, quantity)
        }
        Some("unlock") => {
            let (mut add, mut clear) = (Vec::new(), Vec::new());
            for t in &f[1..] {
                match t.split_at(1) {
                    ("+", n) => add.push(n.parse()?),
                    ("-", n) => clear.push(n.parse()?),
                    _ => anyhow::bail!("{line:?}: unlock takes +N / -N"),
                }
            }
            Command::Unlock { add, clear }
        }
        _ => anyhow::bail!("{line:?}: not a store command (activity, xp, complete, checkpoint, clear-checkpoint, lockout, grant, handoff, completed, started, ended, reputation, unlock, give, set-xp, subclass-xp, account-stack, talent)"),
    })
}

/// Apply a profile-editing command to `obj` (no I/O).
pub fn edit_profile(obj: &mut [u8], cmd: &Command, store: &Store) -> anyhow::Result<String> {
    match cmd {
        Command::Activity(a) => progression::start_activity(obj, *a),
        Command::SetXp(n) => {
            progression::ensure_progressions(obj, &progression::COMPLETION_PROGRESSIONS)?;
            let curve = store.curves.by_name(progression::CHARACTER_LEVEL)
                .ok_or_else(|| anyhow::anyhow!("no {} curve", progression::CHARACTER_LEVEL))?;
            let index = curve.runtime_index.ok_or_else(|| anyhow::anyhow!("{} has no runtime index", progression::CHARACTER_LEVEL))?;
            progression::set_progress(obj, index, *n)?;
            Ok(format!("XP set to {n}: level {}", curve.level(u64::from(*n))))
        }
        Command::Xp(n) => {
            let g = progression::add_xp(obj, &store.curves, *n)?;
            Ok(format!("+{n} XP: level {} -> {}, prestige {} -> {}", g.level_before, g.level_after, g.prestige_before, g.prestige_after))
        }
        Command::Complete(a) => {
            let start = store.chr().current.filter(|c| c.activity == *a).map(|c| c.xp_at_start);
            let reward = store.rewards.0.get(a);
            if reward.is_none() {
                tracing::warn!("      💾 no rewards-table row for activity {a}: completed with no reward");
            }
            progression::complete_activity(obj, &store.curves, *a, reward, start).map(|r| r.0)
        }
        Command::CompleteAside(a) => progression::complete_aside(obj, &store.curves, *a, store.rewards.0.get(a)).map(|r| r.0),
        Command::ClearActivity => progression::clear_activity(obj),
        Command::Uncomplete(a) => progression::uncomplete(obj, *a, store.rewards.0.get(a)),
        Command::Recomplete(a) => {
            let row = store.rewards.0.get(a).ok_or_else(|| anyhow::anyhow!("no rewards-table row for activity {a}: no completion subs to set"))?;
            let no_xp = progression::Reward { xp: None, ..row.clone() };
            progression::complete_aside(obj, &store.curves, *a, Some(&no_xp)).map(|r| format!("{} (no XP: restored)", r.0))
        }
        _ => anyhow::bail!("{cmd:?} does not edit the profile"),
    }
}

/// The store a command plays on: the target player's for the commands that name one, the current
/// player's otherwise, none for `start-over`. Resolved before the command runs, marked after it
/// succeeded, so a refused command and another player's event never mark this player as played.
fn played_store(cmd: &Command) -> Option<&'static Mutex<Store>> {
    match cmd {
        Command::StartOver => None,
        Command::Grant(g) => target_store(&g.target).ok().map(|(m, _)| m),
        Command::HandOff(h) => target_store(&h.target).ok().map(|(m, _)| m),
        Command::Completed(t, ..) | Command::Started(t, ..) | Command::Ended(t, ..) => target_store(t).ok().map(|(m, _)| m),
        _ => current_store(),
    }
}

fn run_command(cmd: Command) -> anyhow::Result<String> {
    let played = played_store(&cmd);
    let out = run_command_inner(cmd)?;
    if let Some(m) = played {
        if let Ok(mut s) = m.lock() {
            if !s.chr().played {
                s.chr_mut().played = true; // a real play event on this store
                s.save("played")?;
            }
        }
    }
    Ok(out)
}

fn run_command_inner(cmd: Command) -> anyhow::Result<String> {
    let m = current_store().ok_or_else(|| anyhow::anyhow!("the store is off"))?;
    match &cmd {
        Command::StartOver => {
            anyhow::ensure!(create_if_new(), "start-over refused: D1_CREATE_IF_NEW is off, nothing changed");
            let mut s = m.lock().map_err(|_| anyhow::anyhow!("poisoned"))?;
            s.start_over(&Sources::from_env())?;
            drop(s);
            crate::reset_created_state();
            return Ok("start-over: every character removed; creation is offered at the next sign-on".into());
        }
        Command::Checkpoint(a, step) => {
            let mut s = m.lock().map_err(|_| anyhow::anyhow!("poisoned"))?;
            s.set_checkpoint(*a, step);
            s.save(&format!("checkpoint {a} {step}"))?;
            return Ok(format!("checkpoint {a}: {step}"));
        }
        Command::ClearCheckpoint(a) => {
            let mut s = m.lock().map_err(|_| anyhow::anyhow!("poisoned"))?;
            let had = s.clear_checkpoint(*a);
            s.save(&format!("checkpoint {a} cleared"))?;
            return Ok(if had { format!("checkpoint {a} cleared") } else { format!("checkpoint {a}: none to clear") });
        }
        Command::Lockout(a, encounter, week) => {
            let mut s = m.lock().map_err(|_| anyhow::anyhow!("poisoned"))?;
            s.set_lockout(*a, encounter, *week);
            s.save(&format!("lockout {a} {encounter} week={week}"))?;
            return Ok(format!("lockout {a}: {encounter} paid in week {week}"));
        }
        Command::Grant(g) => return grant_for_player(g),
        Command::HandOff(h) => {
            let (m, who) = target_store(&h.target)?;
            return crate::players::run_as(who, || run_handoff(m, h));
        }
        Command::Completed(target, hash, aside) => {
            let (m, who) = target_store(target)?;
            return crate::players::run_as(who, || run_completed(m, *hash, *aside));
        }
        Command::Uncompleted(target, hash) => {
            let (m, who) = target_store(target)?;
            return crate::players::run_as(who, || run_uncompleted(m, *hash));
        }
        Command::Recompleted(target, hash) => {
            let (m, who) = target_store(target)?;
            return crate::players::run_as(who, || run_recompleted(m, *hash));
        }
        Command::Started(target, hash) => {
            let (m, who) = target_store(target)?;
            let index = activity_index_of(*hash).ok_or_else(|| anyhow::anyhow!("activity {hash:#010x} is not in the activity table"))?;
            return crate::players::run_as(who, || {
                let shown = m.lock().ok().and_then(|s| s.chr().summary.as_ref().and_then(|x| x.activity));
                if shown == Some((index, false)) {
                    return Ok(format!("activity {index} ({hash:#010x}): the profile already shows it started"));
                }
                run_command(Command::Activity(index)).map(|w| format!("activity {index} ({hash:#010x}) served at the join: {w}"))
            });
        }
        Command::Ended(target, hash) => {
            let (m, who) = target_store(target)?;
            let index = activity_index_of(*hash).ok_or_else(|| anyhow::anyhow!("activity {hash:#010x} is not in the activity table"))?;
            return crate::players::run_as(who, || {
                let shown = m.lock().ok().and_then(|s| s.chr().summary.as_ref().and_then(|x| x.activity));
                if shown.map(|s| s.0) != Some(index) {
                    return Ok(format!("activity {index} ended; field [6] names {shown:?}, not it: left"));
                }
                hold_push_for_104();
                run_command(Command::ClearActivity).map(|w| format!("activity {index} ({hash:#010x}) ended: {w}; pushed with the reply to the client's 104"))
            });
        }
        Command::Reputation(name, n) => {
            let (w, push) = {
                let mut s = m.lock().map_err(|_| anyhow::anyhow!("poisoned"))?;
                let w = s.add_reputation(name, *n);
                let push = prepare_profile_push(&mut s, &w)?;
                if push.is_none() {
                    s.save(&w)?;
                }
                (w, push)
            };
            // Into the profile and pushed now; without a decoded profile it waits (the next
            // decoded delivery folds it in and pushes it).
            if let Some(encoded) = push {
                write_push(&encoded)?;
            }
            return Ok(w);
        }
        Command::Give(hash, quantity) => {
            // The purchase's delivery and push, at no cost (the live client has it at its next push).
            let what = crate::vendor::give_item(*hash, *quantity)?;
            tracing::warn!("      ⭐ give {hash:#010x} x{quantity}: {what}");
            return Ok(what);
        }
        Command::SubclassXp(n) => return set_subclass_xp(*n),
        Command::Talent(soid, node) => {
            let what = apply_talent_node(*soid, *node)?;
            tracing::warn!("      ⭐ talent (item manager): {what}");
            return Ok(what);
        }
        Command::AccountStack(slot, content, n) => {
            {
                let mut s = m.lock().map_err(|_| anyhow::anyhow!("poisoned"))?;
                if *n == 0 {
                    s.record.account.slots.remove(slot);
                } else {
                    s.record.account.slots.insert(*slot, (*content, *n));
                }
            }
            push_account(&format!("account slot {slot}: {n} of {content}"))?;
            return Ok(format!("account slot {slot} = {n} x {content}, pushed"));
        }
        Command::Unlock { add, clear } => {
            let mut s = m.lock().map_err(|_| anyhow::anyhow!("poisoned"))?;
            let w = s.change_unlock_flags(add, clear)?;
            s.save(&format!("{w} (served from the next sign-on)"))?;
            return Ok(w);
        }
        _ => {}
    }
    let oracle = crate::vendor::oracle_path();
    let (object, payload) = {
        let s = m.lock().map_err(|_| anyhow::anyhow!("poisoned"))?;
        (s.chr().profile_object.clone(), s.chr().profile.clone())
    };
    let mut obj = match (object, &payload) {
        (Some(o), _) => o,
        (None, Some(p)) => crate::vendor::decode_object(&oracle, "0x80801743", p, "store-control-in")?,
        (None, None) => anyhow::bail!("no served profile to edit"),
    };
    let what = {
        let s = m.lock().map_err(|_| anyhow::anyhow!("poisoned"))?;
        edit_profile(&mut obj, &cmd, &s)?
    };
    if light_from_gear() && clear_stat_override(&mut obj) {
        log_light_override_off();
    }
    let (encoded, _) = crate::vendor::encode(&oracle, "0x80801743", &obj, &crate::vendor::unique_name("store-control-out"))?;
    let events = {
        let mut s = m.lock().map_err(|_| anyhow::anyhow!("poisoned"))?;
        s.set_profile(&encoded, "control");
        let events = s.adopt_object(&encoded, obj)?;
        s.save(&format!("{cmd:?}: {what}"))?;
        events
    };
    for e in &events {
        tracing::warn!("      💾 {e}");
    }
    write_push(&encoded)?;
    if let Command::SetXp(n) = cmd {
        let level = view(|s| s.curves.by_name(progression::CHARACTER_LEVEL).map(|c| c.level(u64::from(n)))).flatten().unwrap_or(0);
        match set_card_level(level) {
            Ok(w) => return Ok(format!("{what}; {w}")),
            Err(e) => return Ok(format!("{what}; the cards' level not changed ({e:#})")),
        }
    }
    Ok(what)
}

/// The level on the peer view (+0x30 u32, +0x38 f32) and the character record (+0x68, +0x70), as the
/// launch setup writes them, queued as a loadout push.
fn set_card_level(level: u32) -> anyhow::Result<String> {
    let m = global().ok_or_else(|| anyhow::anyhow!("the store is off"))?;
    let oracle = crate::vendor::oracle_path();
    let (peer_at, peer, key, (character, stored)) = {
        let s = m.lock().map_err(|_| anyhow::anyhow!("poisoned"))?;
        let peer_at = s.chr().roster.iter().position(|c| c.name.starts_with("f0t1-"))
            .ok_or_else(|| anyhow::anyhow!("no stored peer card"))?;
        let card = &s.chr().roster[peer_at];
        let key = card.name.trim_end_matches(".bin").rsplit('-').next()
            .and_then(|k| u64::from_str_radix(k, 16).ok()).ok_or_else(|| anyhow::anyhow!("peer card has no key"))?;
        (peer_at, card.payload.clone(), key, character_or_derived(&s, &oracle)?)
    };
    let mut peer_obj = decoded(&oracle, PEER_TAG, &peer)?;
    let mut char_obj = decoded(&oracle, CARD_TAG, &character)?;
    for (o, at) in [(&mut peer_obj, 0x30usize), (&mut char_obj, 0x68usize)] {
        o[at..at + 4].copy_from_slice(&level.to_le_bytes());
        o[at + 8..at + 12].copy_from_slice(&(level as f32).to_le_bytes());
    }
    let (peer, _) = crate::vendor::encode(&oracle, PEER_TAG, &peer_obj, &crate::vendor::unique_name("level"))?;
    let (character, _) = crate::vendor::encode(&oracle, CARD_TAG, &char_obj, &crate::vendor::unique_name("level"))?;
    remember_decoded(PEER_TAG, &peer, &peer_obj);
    remember_decoded(CARD_TAG, &character, &char_obj);
    {
        let mut s = m.lock().map_err(|_| anyhow::anyhow!("poisoned"))?;
        s.chr_mut().roster[peer_at].payload = peer.clone();
        if stored {
            s.chr_mut().character = Some(character.clone());
        }
        s.save(&format!("level {level} on the cards"))?;
    }
    *loadout_pushes().lock().map_err(|_| anyhow::anyhow!("poisoned"))? = Some((peer, key, character));
    Ok(format!("cards at level {level}"))
}

// Mirror d1_oracle::inventory element offsets (d1-responder deliberately avoids depending on d1-oracle).
const OFF_PROGRESS_POINTS: usize = 0x38;
const OFF_PROGRESSION_ORDINAL: usize = 0x44;
const EMPTY_INDEX: u16 = 0xFFFF;

fn set_element_subclass_xp(el: &mut [u8], n: u32) -> anyhow::Result<u16> {
    anyhow::ensure!(el.len() >= OFF_PROGRESSION_ORDINAL + 2, "short element");
    let index = u16::from_le_bytes(el[OFF_PROGRESSION_ORDINAL..OFF_PROGRESSION_ORDINAL + 2].try_into().unwrap());
    anyhow::ensure!(index != EMPTY_INDEX, "the subclass item has no progression index");
    el[OFF_PROGRESS_POINTS..OFF_PROGRESS_POINTS + 4].copy_from_slice(&n.to_le_bytes());
    Ok(index)
}

/// `subclass-xp N`: the equipped subclass item's progression (element +0x38, struct 0x8080176B
/// {u32 progress, u32 daily, u32 weekly, u16 index @+0x44}) set to N, and the item pushed with the
/// profile. The item's progression index must already be set (0xFFFF is refused).
fn set_subclass_xp(n: u32) -> anyhow::Result<String> {
    let m = current_store().ok_or_else(|| anyhow::anyhow!("the store is off"))?;
    let oracle = crate::vendor::oracle_path();
    let (object, payload) = {
        let s = m.lock().map_err(|_| anyhow::anyhow!("poisoned"))?;
        (s.chr().profile_object.clone(), s.chr().profile.clone())
    };
    let payload = payload.ok_or_else(|| anyhow::anyhow!("no served profile"))?;
    let obj = match object {
        Some(o) => o,
        None => crate::vendor::decode_object(&oracle, "0x80801743", &payload, "subclass-xp")?,
    };
    // equipped[0], the subclass, in the profile's equipped array
    let at = crate::progression::layout::EQUIPPED;
    anyhow::ensure!(obj.len() >= at + 8, "short profile");
    let instance = u64::from_le_bytes(obj[at..at + 8].try_into().unwrap());
    anyhow::ensure!(instance != 0, "no subclass equipped");
    let element = {
        let s = m.lock().map_err(|_| anyhow::anyhow!("poisoned"))?;
        s.chr().items.iter().find(|i| i.soid == instance).map(|i| i.element.clone())
    }
    .ok_or_else(|| anyhow::anyhow!("subclass {instance:#x} has no stored element"))?;
    let mut el = crate::vendor::decode_object(&oracle, "0x80801732", &element, "subclass-xp-el")?;
    let index = set_element_subclass_xp(&mut el, n)?;
    let (new_element, _) = crate::vendor::encode(&oracle, "0x80801732", &el, &crate::vendor::unique_name("subclass-xp"))?;
    {
        let mut s = m.lock().map_err(|_| anyhow::anyhow!("poisoned"))?;
        s.put_item(instance, &new_element);
        s.save(&format!("subclass {instance:#x} XP {n}"))?;
    }
    write_push_with_item(&payload, Some((instance, &new_element)))?;
    Ok(format!("subclass {instance:#x} (progression {index}) XP set to {n}"))
}

/// A `grant` from the activity host (`rewards::remote`): stream M's grant on the live store, then
/// the pushes. Needs `D1_REWARDS=1`.
///
/// Stream O2: every item with a 56578 content index and a known bucket is delivered into the
/// client's slots (account buckets in the account's slots, character buckets in the profile
/// object), new instances with their element (`D1_VENDOR_ITEM_TEMPLATE`), and then pushed: through
/// the vendor state when it is on (it serves the account and profile), through the store's own
/// pushes otherwise ([`push_account`], the profile push), so the wallet reaches the client with
/// `D1_VENDOR_SALES` or `D1_SOCIAL` unset.
/// ⭐ Stream O3 (integration review, finding 4): which player's store a command from the activity
/// host is for, matched by the full identity it names.
///
/// * The responder's own player (account and character both its own): its store.
/// * Another player filed in `identities.json` under that account **and** character (an `id:`
///   target), or under that character alone (a `0x` key, when exactly one player has it): that
///   player's store, opened beside the first, with the player it runs as.
/// * Anyone else: with `D1_MP=1` refused (no player of this responder has that identity, so
///   nobody is paid by mistake); with it off, the responder's own player, as before (one player
///   per process: the open world keys characters by the identity's first eight bytes).
pub fn target_store(t: &crate::rewards::remote::GrantTarget) -> anyhow::Result<(&'static Mutex<Store>, Option<Identity>)> {
    let primary = global().ok_or_else(|| anyhow::anyhow!("the store is off"))?;
    let own = primary.lock().map_err(|_| anyhow::anyhow!("poisoned"))?.identity();
    let dir = Config::from_env().map(|c| c.dir);
    target_store_in(t, primary, own, dir.as_deref(), crate::mp::enabled(), &|id| match &dir {
        Some(d) => open_other(d, id),
        None => None,
    })
}

/// [`target_store`] without the environment: `own` is `primary`'s identity, `dir` the store's
/// folder, `open` opens another player's store.
pub(crate) fn target_store_in<'a>(
    t: &crate::rewards::remote::GrantTarget,
    primary: &'a Mutex<Store>,
    own: Identity,
    dir: Option<&Path>,
    strict: bool,
    open: &dyn Fn(&Identity) -> Option<&'a Mutex<Store>>,
) -> anyhow::Result<(&'a Mutex<Store>, Option<Identity>)> {
    use crate::rewards::remote::GrantTarget;
    let (account, character) = match t {
        GrantTarget::Identity(b) => {
            let m = d1_mp::identity::MemberIdentity::parse(b).ok_or_else(|| anyhow::anyhow!("the identity does not parse"))?;
            (Some(m.account.0), m.character.0)
        }
        GrantTarget::Key(k) => (None, *k),
    };
    if own.named_by(character) && account.is_none_or(|a| a == own.account) {
        return Ok((primary, None));
    }
    let other = dir.and_then(|d| match account {
        Some(a) => filed_identity(d, a, character),
        None => filed_character(d, character),
    });
    match other {
        Some(id) if id != own => match open(&id) {
            Some(m) => Ok((m, Some(id))),
            None => anyhow::bail!("player {:#x}'s record could not be opened", id.account),
        },
        _ if strict => anyhow::bail!(
            "no player of this responder is account {} character {character:#018x} (D1_MP=1: refused, so nobody else is paid)",
            account.map(|a| format!("{a:#018x}")).unwrap_or_else(|| "?".into())
        ),
        _ => Ok((primary, None)),
    }
}

/// A `grant` for the player its identity names ([`target_store`]), run as that player, so its
/// pushes go to that player's own push files and connection.
fn grant_for_player(g: &crate::rewards::remote::GrantCommand) -> anyhow::Result<String> {
    let (m, who) = target_store(&g.target)?;
    crate::players::run_as(who, || run_grant(m, g))
}

fn run_grant(m: &Mutex<Store>, g: &crate::rewards::remote::GrantCommand) -> anyhow::Result<String> {
    use crate::rewards::remote;
    anyhow::ensure!(crate::rewards::enabled(), "D1_REWARDS is off: the grant is not applied");
    let class = std::env::var("D1_CHARACTER_CLASS").ok().and_then(|v| v.trim().parse().ok()).unwrap_or(0);
    let template = std::env::var_os("D1_VENDOR_ITEM_TEMPLATE").and_then(|p| std::fs::read(p).ok());
    // The profile object the character buckets are edited in: the store's (the one source of
    // truth for the current profile, integration review finding 3; the vendor state starts each op
    // from it), else the vendor state's while the store has only its seed, else decoded.
    let vendor_on = crate::vendor::active();
    let (have, payload) = {
        let s = m.lock().map_err(|_| anyhow::anyhow!("poisoned"))?;
        (s.chr().profile_object.is_some(), s.chr().profile.clone())
    };
    let mut object = if !have && vendor_on { crate::vendor::current_profile() } else { None };
    if !have && object.is_none() {
        if let Some(p) = payload {
            match crate::vendor::decode_object(&crate::vendor::oracle_path(), "0x80801743", &p, &crate::vendor::unique_name("store-grant-in")) {
                Ok(o) => object = Some(o),
                Err(e) => tracing::warn!("      ⚠ rewards: the served profile did not decode ({e:#}); character-bucket items stay in the overlay"),
            }
        }
    }
    let (summary, wallet, profile, items) = {
        let mut s = m.lock().map_err(|_| anyhow::anyhow!("poisoned"))?;
        if let Some(o) = object {
            s.chr_mut().profile_object = Some(o);
        }
        let before = (s.record.account.slots.clone(), s.record.account.slot_instances.clone());
        let index = remote::ResponderIndex::from_slots(&before.0);
        let summary = remote::execute_with(&mut *s, g, &index, class, crate::mp::enabled(), template.as_deref())?;
        s.save(&format!("rewards: {}", summary.line))?;
        let after = (s.record.account.slots.clone(), s.record.account.slot_instances.clone());
        let wallet = (after != before).then_some(after);
        let profile = s.chr().profile_stale.then(|| s.chr().profile_object.clone()).flatten();
        let items: Vec<(u64, Vec<u8>)> = summary.delivered.iter()
            .filter_map(|id| s.chr().items.iter().find(|i| i.soid == *id).map(|i| (i.soid, i.element.clone())))
            .collect();
        (summary, wallet, profile, items)
    };
    for n in &summary.notes {
        tracing::warn!("      💾 rewards: {n}");
    }
    let what = format!("rewards: {}", summary.line);
    let changed = wallet.is_some() || profile.is_some() || !items.is_empty();
    if changed && vendor_on {
        // The vendor state serves the account and profile: it publishes the new ones (and writes
        // them back to the store through `note_vendor`).
        let had_wallet = wallet.is_some();
        let (slots, instances) = match wallet {
            Some(w) => w,
            None => view(|s| (s.record.account.slots.clone(), s.record.account.slot_instances.clone())).unwrap_or_default(),
        };
        if !crate::vendor::adopt_store_state(slots, instances, profile.clone(), items.clone(), &what) {
            push_store_state(m, had_wallet, profile.is_some(), &items, &what)?;
        }
    } else if changed {
        push_store_state(m, wallet.is_some(), profile.is_some(), &items, &what)?;
    }
    // ⭐ The ONE completion path (integration review, finding 6): a scripted activity's completed
    // grant also runs the store's completion (`complete N`: field [6], the rewards table's
    // completion subs such as 164's CONTINUE gate, its XP topped up since the activity started,
    // unlock flags, reputation). The manifest's XP lines stay out of the grant
    // (`Adapter::xp_from_manifest` is off), so XP is paid once, by the table.
    let completion = match completion_index(g) {
        // Run fg2h: recorded already at activity_complete (`completed`): not twice (run fg2j: per
        // activity, not by the one field [6] record).
        Some(index) if completed_this_run(m, index) => format!("; store completion of {index}: already recorded"),
        Some(index) => match run_command(Command::Complete(index)) {
            Ok(w) => format!("; store completion of {index}: {w}"),
            Err(e) => format!("; store completion of {index} NOT applied: {e:#}"),
        },
        None => String::new(),
    };
    Ok(format!(
        "{} for {:#018x}{}: {} currency line(s), {} item(s) ({} delivered), rules {:?}{completion}",
        summary.line,
        summary.character,
        if summary.retargeted { " (the grant named another key; D1_MP is off, one player per responder: applied to it)" } else { "" },
        summary.currencies.len(),
        summary.items,
        summary.delivered.len(),
        summary.rules
    ))
}

/// The activity index whose store completion a grant runs: a completed grant from a scripted
/// activity or the activity framework (`source=script`) whose hash is in the activity table. Open-
/// world grants (events, patrols, chests) are not activity completions.
pub fn completion_index(g: &crate::rewards::remote::GrantCommand) -> Option<u16> {
    use crate::rewards::remote::GrantOutcome;
    if g.outcome != GrantOutcome::Completed || g.source.as_deref() != Some("script") {
        return None;
    }
    crate::tables::tables().activities.values().find(|a| a.hash == g.activity_hash).map(|a| a.index)
}

/// The store's own pushes for a change the vendor state did not serve: the profile (re-encoded
/// from the edited object; each new item rides its own push) and the account.
fn push_store_state(m: &Mutex<Store>, wallet: bool, profile: bool, items: &[(u64, Vec<u8>)], what: &str) -> anyhow::Result<()> {
    if profile || !items.is_empty() {
        let encoded = {
            let mut s = m.lock().map_err(|_| anyhow::anyhow!("poisoned"))?;
            if s.chr().profile_stale {
                reencode(&mut s)?;
                s.save(what)?;
            }
            s.chr().profile.clone().unwrap_or_default()
        };
        let oracle = crate::vendor::oracle_path();
        if items.is_empty() {
            write_push(&encoded)?;
        }
        for (soid, element) in items {
            let (e, _) = crate::vendor::encode(&oracle, "0x80801732", element, &crate::vendor::unique_name("store-grant-item"))?;
            {
                let mut s = m.lock().map_err(|_| anyhow::anyhow!("poisoned"))?;
                s.put_item(*soid, &e);
            }
            write_push_with_item(&encoded, Some((*soid, &e)))?;
        }
        tracing::warn!("      ⭐ {what}: profile pushed by the player store ({} item(s))", items.len());
    }
    if wallet {
        push_account(what)?;
        tracing::warn!("      ⭐ {what}: account pushed by the player store (vendor state off)");
    }
    Ok(())
}

/// What a hand-off changes in the record (no I/O): the next activity, and whether the completed
/// activity's completion still has to be written into the profile's current-activity field
/// (field [6], `progression::layout::ACTIVITY`). `from` is the completed activity's index.
pub fn note_handoff(s: &mut Store, h: &crate::rewards::remote::HandOffCommand, strict: bool) -> anyhow::Result<(HandOff, Option<u16>)> {
    let (_, retargeted) = crate::rewards::remote::resolve_target(&h.target, &s.identity(), strict)?;
    let t = crate::tables::tables();
    if let (Some(hash), Some(row)) = (h.next_hash, t.activities.get(&h.next)) {
        anyhow::ensure!(row.hash == hash, "activity {} is {:#010x} in the activity table, the hand-off says {hash:#010x}", h.next, row.hash);
    }
    let from = h.from.and_then(|hash| t.activities.values().find(|a| a.hash == hash).map(|a| a.index));
    if let (Some(hash), None) = (h.from, from) {
        tracing::warn!("      ⚠ handoff: the completed activity {hash:#010x} is not in the activity table; only the next activity is recorded");
    }
    let rev = s.record.revision + 1;
    let record = HandOff { activity: h.next, hash: h.next_hash, from, revision: rev };
    s.chr_mut().next_activity = Some(record.clone());
    // The completion goes into field [6] unless the profile already shows it.
    let shown = s.chr().summary.as_ref().and_then(|x| x.activity);
    let complete = from.filter(|f| shown != Some((*f, true)));
    s.save(&format!("handoff: next activity {}{}{}", h.next, from.map(|f| format!(" after {f}")).unwrap_or_default(),
                    if retargeted { " (named another key; one player per responder)" } else { "" }))?;
    Ok((record, complete))
}

/// A `handoff` from the activity host (stream K's `activity_hand_off`; cine_reveal -> the Tower):
/// record the next activity, write the completed activity's completion into the profile the
/// client selects its next activity from (field [6], as the client moved from 164 to 165 once 164
/// was recorded complete there: notes/ps4-56578-continue-tower-2026-10-29.md), and push it.
fn run_handoff(m: &Mutex<Store>, h: &crate::rewards::remote::HandOffCommand) -> anyhow::Result<String> {
    let (record, complete) = {
        let mut s = m.lock().map_err(|_| anyhow::anyhow!("poisoned"))?;
        note_handoff(&mut s, h, crate::mp::enabled())?
    };
    let what = format!("next activity {} ({}){}", record.activity,
                       record.hash.map(|x| format!("{x:#010x}")).unwrap_or_else(|| "hash not given".into()),
                       record.from.map(|f| format!(", after {f}")).unwrap_or_default());
    match complete {
        // The same edit as `complete N`: field [6] completed, the reward row's subs, then the push.
        Some(from) => Ok(format!("{what}; {}", run_command(Command::Complete(from))?)),
        None => {
            push_profile("handoff")?;
            Ok(format!("{what}; the profile already shows the completion"))
        }
    }
}

/// The activity index a completed activity's hash names (the activity table).
pub fn activity_index_of(hash: u32) -> Option<u16> {
    crate::tables::tables().activities.values().find(|a| a.hash == hash).map(|a| a.index)
}

/// A `completed` from the activity host (run fg2h): the scripts' `activity_complete`, recorded at
/// once with the same edit as `complete N` (field [6] completed, the rewards table's subs, XP) and
/// pushed, so the client holds the completion before the activity ends. The grant at the results
/// then finds it done and does not complete it again.
fn run_completed(m: &Mutex<Store>, hash: u32, aside: bool) -> anyhow::Result<String> {
    let index = activity_index_of(hash).ok_or_else(|| anyhow::anyhow!("activity {hash:#010x} is not in the activity table"))?;
    if completed_this_run(m, index) {
        return Ok(format!("activity {index} ({hash:#010x}): already completed in this run"));
    }
    if aside {
        let w = run_command(Command::CompleteAside(index))?;
        // Field [6] did not move, so the record notes the completion itself.
        let events = {
            let mut s = m.lock().map_err(|_| anyhow::anyhow!("poisoned"))?;
            let (xp, level) = s.chr().summary.as_ref().map_or((0, 1), |x| (x.xp, x.level));
            let revision = s.record.revision + 1;
            let e = s.record_completion(index, xp, level, revision);
            s.save(&format!("activity {index} completed aside"))?;
            e
        };
        for e in &events {
            tracing::warn!("      💾 {e}");
        }
        return Ok(format!("activity {index} ({hash:#010x}) completed aside at activity_complete (lab stand-in): {w}"));
    }
    run_command(Command::Complete(index)).map(|w| format!("activity {index} ({hash:#010x}) completed at activity_complete: {w}"))
}

/// `uncompleted`: the profile's completion subs for the activity cleared (and pushed), then its
/// completion record dropped, so neither the client nor the store counts it completed.
fn run_uncompleted(m: &Mutex<Store>, hash: u32) -> anyhow::Result<String> {
    let index = activity_index_of(hash).ok_or_else(|| anyhow::anyhow!("activity {hash:#010x} is not in the activity table"))?;
    let w = run_command(Command::Uncomplete(index))?;
    let mut s = m.lock().map_err(|_| anyhow::anyhow!("poisoned"))?;
    if s.chr_mut().completions.remove(&index).is_some() {
        s.save(&format!("activity {index} completion record dropped"))?;
    }
    Ok(format!("activity {index} ({hash:#010x}) uncompleted: {w}"))
}

/// `recompleted`: the completion subs back (no XP) and a completion record, without the record's
/// rewards (unlocks, reputation), which the first completion already gave. Already completed: left.
fn run_recompleted(m: &Mutex<Store>, hash: u32) -> anyhow::Result<String> {
    let index = activity_index_of(hash).ok_or_else(|| anyhow::anyhow!("activity {hash:#010x} is not in the activity table"))?;
    if m.lock().ok().is_some_and(|s| s.chr().completions.contains_key(&index)) {
        return Ok(format!("activity {index} ({hash:#010x}) is already completed: left"));
    }
    let w = run_command(Command::Recomplete(index))?;
    let mut s = m.lock().map_err(|_| anyhow::anyhow!("poisoned"))?;
    let xp = s.chr().summary.as_ref().map_or(0, |x| x.xp);
    let revision = s.record.revision + 1;
    let entry = s.chr_mut().completions.entry(index).or_default();
    entry.count = entry.count.max(1);
    entry.xp_after = xp;
    entry.revision = revision;
    s.save(&format!("activity {index} completion restored"))?;
    Ok(format!("activity {index} ({hash:#010x}) recompleted: {w}"))
}

/// [`Store::completed_this_run`] on a locked store.
fn completed_this_run(m: &Mutex<Store>, index: u16) -> bool {
    m.lock().ok().is_some_and(|s| s.completed_this_run(index))
}

/// The next profile push goes with the reply to the client's 104 as well as on an echo (the live
/// host's `ffff` reset came in the push answering 104; `main.rs` reads this).
static PUSH_ON_104: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

fn hold_push_for_104() {
    PUSH_ON_104.store(true, std::sync::atomic::Ordering::SeqCst);
}

/// Whether a profile push is waiting for the client's 104 (taken: true once).
pub fn take_push_on_104() -> bool {
    PUSH_ON_104.swap(false, std::sync::atomic::Ordering::SeqCst)
}

/// The file the store writes beside its control file, for the activity host to read back at an
/// activity's launch: `<control>` with the extension `state.json` (`store-control.state.json`).
pub fn state_file_for(control: &Path) -> PathBuf {
    control.with_extension("state.json")
}

/// What the activity host reads back: the signed-on character, its checkpoints (the `step` the
/// host wrote, `checkpoints::parse_step`), its weekly loot lockouts and the last grants.
pub fn state_json(s: &Store) -> Value {
    let c = s.chr();
    serde_json::json!({
        "schema": SCHEMA_VERSION,
        "revision": s.record.revision,
        "player": s.record.player,
        "account": format!("{:#018x}", s.record.account_soid),
        "character": format!("{:#018x}", s.character),
        "checkpoints": c.checkpoints.iter().map(|(a, cp)| (a.to_string(), Value::String(cp.step.clone()))).collect::<serde_json::Map<_, _>>(),
        "lockouts": c.lockouts.iter().map(|(a, l)| (a.to_string(), serde_json::json!(l))).collect::<serde_json::Map<_, _>>(),
        "grants": c.attributes.get(crate::rewards::remote::ATTR_GRANTS).cloned().unwrap_or(Value::Array(Vec::new())),
        "next_activity": c.next_activity.as_ref().map(|h| serde_json::json!({"activity": h.activity, "hash": h.hash, "from": h.from})),
    })
}

fn write_state(control: &Path) {
    let Some(text) = view(|s| serde_json::to_string_pretty(&state_json(s))) else { return };
    let r = text.map_err(anyhow::Error::from).and_then(|t| atomic_write(&state_file_for(control), t.as_bytes()));
    if let Err(e) = r {
        tracing::warn!("      ⛔ player store state file: {e:#}");
    }
}

/// Take the control file's commands: rename it `.taken` first, then read that, so a line another
/// process appends meanwhile goes to a new file and waits for the next poll instead of being lost.
fn take_commands(path: &Path) -> Option<String> {
    let taken = path.with_extension("taken");
    std::fs::rename(path, &taken).ok()?;
    // An append that opened the file just before the rename finishes into `.taken`.
    std::thread::sleep(std::time::Duration::from_millis(50));
    std::fs::read_to_string(&taken).ok()
}

/// Poll the control file once a second: each line is a [`Command`]; the file is renamed `.taken`.
/// After each batch (and at the start) the store's state file is written for the activity host.
fn start_control(path: PathBuf) {
    // `global()` calls this from inside its own `OnceLock` initialiser, so nothing here may touch the
    // store on this thread: `write_state` reads it through `global()`, and that re-entrant
    // initialisation deadlocked the responder before it listened (run fg1b, 6 Nov 2026). The thread
    // writes the first state file instead; its `global()` waits until the initialiser has returned.
    std::thread::spawn(move || {
        write_state(&path);
        control_loop(path)
    });
}

fn control_loop(path: PathBuf) {
    loop {
        if let Some(text) = take_commands(&path) {
            for line in text.lines().map(str::trim).filter(|l| !l.is_empty() && !l.starts_with('#')) {
                match parse_command(line).and_then(run_command) {
                    Ok(w) => tracing::warn!("      💾 control {line:?}: {w}"),
                    Err(e) => tracing::warn!("      ⛔ control {line:?}: {e:#}"),
                }
            }
            write_state(&path);
        }
        std::thread::sleep(std::time::Duration::from_secs(1));
    }
}

// ── serde helpers ───────────────────────────────────────────────────────────────────────────

mod b64 {
    use base64::Engine;
    use serde::{Deserialize, Deserializer, Serializer};
    const E: base64::engine::GeneralPurpose = base64::engine::general_purpose::STANDARD;

    pub fn serialize<S: Serializer>(v: &[u8], s: S) -> Result<S::Ok, S::Error> {
        s.serialize_str(&E.encode(v))
    }

    pub fn deserialize<'de, D: Deserializer<'de>>(d: D) -> Result<Vec<u8>, D::Error> {
        E.decode(String::deserialize(d)?).map_err(serde::de::Error::custom)
    }

    pub mod opt {
        use super::E;
        use base64::Engine;
        use serde::{Deserialize, Deserializer, Serializer};

        pub fn serialize<S: Serializer>(v: &Option<Vec<u8>>, s: S) -> Result<S::Ok, S::Error> {
            match v {
                Some(b) => s.serialize_some(&E.encode(b)),
                None => s.serialize_none(),
            }
        }

        pub fn deserialize<'de, D: Deserializer<'de>>(d: D) -> Result<Option<Vec<u8>>, D::Error> {
            Option::<String>::deserialize(d)?.map(|t| E.decode(t).map_err(serde::de::Error::custom)).transpose()
        }
    }
}

mod hex64 {
    use serde::{Deserialize, Deserializer, Serializer};

    fn parse<E: serde::de::Error>(t: &str) -> Result<u64, E> {
        u64::from_str_radix(t.trim_start_matches("0x"), 16).map_err(E::custom)
    }

    pub fn serialize<S: Serializer>(v: &u64, s: S) -> Result<S::Ok, S::Error> {
        s.serialize_str(&format!("{v:#018x}"))
    }

    pub fn deserialize<'de, D: Deserializer<'de>>(d: D) -> Result<u64, D::Error> {
        parse(&String::deserialize(d)?)
    }

    pub mod opt {
        use serde::{Deserialize, Deserializer, Serializer};

        pub fn serialize<S: Serializer>(v: &Option<u64>, s: S) -> Result<S::Ok, S::Error> {
            match v {
                Some(x) => s.serialize_some(&format!("{x:#018x}")),
                None => s.serialize_none(),
            }
        }

        pub fn deserialize<'de, D: Deserializer<'de>>(d: D) -> Result<Option<u64>, D::Error> {
            Option::<String>::deserialize(d)?.map(|t| super::parse(&t)).transpose()
        }
    }
}

#[cfg(test)]
mod tests {
    /// The gear's Light: each weighted equip index's item at curve 0 (level +0x18 plus the quality
    /// of +0x20), weighted 10 armour / 8 class item, Ghost, artifact / 12 weapons of 100. A level-40
    /// helmet with curve offset 70 is 40 + 7 = 47 -> 270; level-40 items with offset 0 are 200;
    /// special, heavy and artifact are empty: (2700 + 6000 + 1600 + 1600 + 2400) / 100 = 143.
    #[test]
    fn gear_light_weights_the_equipped_items_by_curve_0() {
        use super::*;
        use crate::investment::snapshot::element as el;
        // The decoded profile object (0x80801743) is 29,560 bytes (`Character::profile_object`).
        let mut profile = vec![0u8; 29_560];
        let element = |soid: u64, level: i32, offset: i16| {
            let mut e = vec![0u8; crate::rewards::item_instance::ELEMENT_BYTES];
            e[..8].copy_from_slice(&soid.to_le_bytes());
            e[el::LEVEL..el::LEVEL + 4].copy_from_slice(&level.to_le_bytes());
            e[el::CURVE_OFFSET..el::CURVE_OFFSET + 2].copy_from_slice(&offset.to_le_bytes());
            (soid, e)
        };
        let mut items = Vec::new();
        // equip index: 1 head, 2 arms, 3 chest, 4 legs, 5 class item, 6 primary, 11 Ghost.
        for (index, offset) in [(1usize, 70i16), (2, 0), (3, 0), (4, 0), (5, 0), (6, 0), (11, 0)] {
            let soid = 0xD100_0000_0000_1000 + index as u64;
            let at = crate::progression::layout::EQUIPPED + 8 * index;
            profile[at..at + 8].copy_from_slice(&soid.to_le_bytes());
            items.push(element(soid, 40, offset));
        }
        let lookup = |items: &Vec<(u64, Vec<u8>)>| {
            let items = items.clone();
            move |soid: u64| items.iter().find(|(s, _)| *s == soid).map(|(_, e)| e.clone())
        };
        assert_eq!(gear_light(&profile, lookup(&items)), Some(143));
        // A missing element is not guessed: None, and the cards keep their Light.
        items.pop();
        assert_eq!(gear_light(&profile, lookup(&items)), None);
        // Every weighted index filled (special 7, heavy 8, artifact 16 at level 40, offset 0 = 200):
        // + 2400 + 2400 + 1600 = 20700 / 100 = 207.
        for index in [7usize, 8, 16, 11] {
            let soid = 0xD100_0000_0000_1000 + index as u64;
            let at = crate::progression::layout::EQUIPPED + 8 * index;
            profile[at..at + 8].copy_from_slice(&soid.to_le_bytes());
            items.push(element(soid, 40, 0));
        }
        assert_eq!(gear_light(&profile, lookup(&items)), Some(207));
        // Nothing equipped is Light 0.
        assert_eq!(gear_light(&vec![0u8; 29_560], |_| None), Some(0));
    }

    /// A created look replaces identity and customization f0..f9 and nothing else: the object's
    /// key, the profile's last-orbited destination (f10, +0x28) and the wear-helmet field (+0x2C)
    /// stay.
    #[test]
    fn a_created_look_keeps_the_key_the_destination_and_the_helmet_field() {
        let mut obj = vec![0u8; 0x40];
        obj[..8].copy_from_slice(&0xD100_0000_0000_0201u64.to_le_bytes());
        obj[0x28..0x2C].copy_from_slice(&0x9320_15BBu32.to_le_bytes());
        obj[0x2C] = 1;
        let mut look = [0u8; d1_bap::character_lifecycle::LOOK_BYTES];
        look[..3].copy_from_slice(&[1, 1, 0]); // Awoken, female, Titan
        look[4..6].copy_from_slice(&551i16.to_le_bytes());
        assert!(super::write_look(&mut obj, &look));
        assert_eq!(&obj[8..11], &[1, 1, 0]);
        assert_eq!(i16::from_le_bytes([obj[0x0C], obj[0x0D]]), 551);
        assert_eq!(u64::from_le_bytes(obj[..8].try_into().unwrap()), 0xD100_0000_0000_0201, "the key");
        assert_eq!(u32::from_le_bytes(obj[0x28..0x2C].try_into().unwrap()), 0x9320_15BB, "the destination");
        assert_eq!(obj[0x2C], 1, "the helmet field");
        assert!(!super::write_look(&mut vec![0u8; 0x20], &look), "too short: left alone");
    }

    /// A created profile with an empty progression table gets the five completion progressions at
    /// zero; one that already has some keeps their values and gains only the missing ones.
    #[test]
    fn a_created_profile_gets_the_completion_progressions() {
        use crate::progression::{layout, progressions, set_progress, COMPLETION_PROGRESSIONS};
        let mut obj = vec![0u8; layout::OBJECT_BYTES];
        let msg = super::seed_created_progressions(&mut obj);
        assert!(msg.contains("5 completion progression(s) added (0 -> 5)"), "{msg}");
        let p = progressions(&obj);
        for id in COMPLETION_PROGRESSIONS {
            assert_eq!(p.get(&id), Some(&(0, 0, 0)), "progression {id}");
        }

        let mut obj = vec![0u8; layout::OBJECT_BYTES];
        set_progress(&mut obj, 117, 4_000).unwrap();
        let msg = super::seed_created_progressions(&mut obj);
        assert!(msg.contains("4 completion progression(s) added (1 -> 5)"), "{msg}");
        assert_eq!(progressions(&obj)[&117].0, 4_000, "existing progress kept");
        assert!(super::seed_created_progressions(&mut obj).contains("already there (5)"));

        assert!(super::seed_created_progressions(&mut vec![0u8; 0x40]).starts_with("⛔"), "not a profile object");
    }

    /// The class kit goes into each bucket's first occupied slot and keeps its instance; an empty
    /// bucket and an account bucket are left alone; the item element's content index follows.
    /// Every 56578 creation record gives the same five profile flags; a created Guardian's record
    /// becomes exactly those (the served save's other completions cleared).
    #[test]
    fn a_created_guardian_starts_with_its_creation_records_flags() {
        let want = vec![(341, 2), (673, 2), (693, 2), (706, 2), (826, 2)];
        for class in 0..3 {
            for race in 0..3 {
                let mut got = creation_profile_flags(class, race);
                got.sort();
                assert_eq!(got, want, "class {class} race {race}");
            }
        }
        assert!(creation_profile_flags(3, 0).is_empty());
        let mut obj = vec![0u8; layout::COMPLETIONS + layout::COMPLETION_BYTES + 4];
        obj[layout::COMPLETIONS + 42] = 2; // Restoration, from a later save
        obj[layout::COMPLETIONS + layout::COMPLETION_BYTES] = 9; // past the record: kept
        assert!(write_completion_record(&mut obj, &want));
        assert_eq!(progression::completion_subs(&obj).into_iter().collect::<Vec<_>>(), want);
        assert_eq!(obj[layout::COMPLETIONS + layout::COMPLETION_BYTES], 9);
        assert!(!write_completion_record(&mut obj, &[(2200, 2)]));
        assert!(!write_completion_record(&mut [0u8; 16], &want));
    }

    /// The second subclass is a copy of the held subclass slot in the bucket's next empty slot,
    /// with its own content and instance; once held, it is not added again.
    #[test]
    fn a_second_subclass_copies_the_held_slot_with_its_own_content_and_instance() {
        let info = crate::store::bucket(0x06).expect("the subclass bucket");
        let mut p = vec![0u8; crate::store::PROFILE_SLOTS + 32 * crate::store::PROFILE_SLOT_COUNT];
        for s in info.first..info.first + info.count {
            let e = crate::store::PROFILE_SLOTS + 32 * s as usize;
            p[e..e + 2].copy_from_slice(&0xFFFFu16.to_le_bytes());
        }
        let first = crate::store::PROFILE_SLOTS + 32 * info.first as usize;
        p[first..first + 2].copy_from_slice(&713u16.to_le_bytes());
        p[first + 8..first + 16].copy_from_slice(&0xD1_0301u64.to_le_bytes());
        p[first + 0x10] = 7;
        assert_eq!(add_second_subclass(&mut p, 712, 0xD1_0400), Some(0xD1_0301));
        let second = first + 32;
        assert_eq!(u16::from_le_bytes([p[second], p[second + 1]]), 712);
        assert_eq!(u64::from_le_bytes(p[second + 8..second + 16].try_into().unwrap()), 0xD1_0400);
        assert_eq!(p[second + 0x10], 7, "the rest of the entry is the held slot's");
        assert_eq!(add_second_subclass(&mut p, 712, 0xD1_0401), None, "already held");
    }

    #[test]
    fn a_class_kit_swaps_the_equipped_contents_and_keeps_the_instances() {
        let slot_of = |b: u8| crate::store::bucket(b).unwrap().first as usize;
        let mut profile = vec![0u8; crate::store::PROFILE_SLOTS + 32 * crate::store::PROFILE_SLOT_COUNT];
        for s in 0..crate::store::PROFILE_SLOT_COUNT {
            let e = crate::store::PROFILE_SLOTS + 32 * s;
            profile[e..e + 2].copy_from_slice(&0xFFFFu16.to_le_bytes());
        }
        let put = |p: &mut Vec<u8>, slot: usize, content: u16, instance: u64| {
            let e = crate::store::PROFILE_SLOTS + 32 * slot;
            p[e..e + 2].copy_from_slice(&content.to_le_bytes());
            p[e + 8..e + 16].copy_from_slice(&instance.to_le_bytes());
        };
        put(&mut profile, slot_of(0x06), 710, 0xD100_0000_0000_0301); // Striker
        put(&mut profile, slot_of(0x07), 6514, 0xD100_0000_0000_0303); // Oryx Mask
        let changed = super::apply_kit_to_profile(&mut profile, &[(0x07, 15), (0x06, 709), (0x08, 9)]);
        assert_eq!(changed, vec![(0xD100_0000_0000_0303, 15, 0x07), (0xD100_0000_0000_0301, 709, 0x06)], "gauntlets empty: skipped");
        let e = crate::store::PROFILE_SLOTS + 32 * slot_of(0x07);
        assert_eq!(u16::from_le_bytes([profile[e], profile[e + 1]]), 15, "Prototype 0.9c Helmet");
        assert_eq!(u64::from_le_bytes(profile[e + 8..e + 16].try_into().unwrap()), 0xD100_0000_0000_0303, "same instance");

        let mut item = vec![0u8; 0x40];
        assert!(super::set_item_content(&mut item, 709));
        assert_eq!(u16::from_le_bytes([item[0x24], item[0x25]]), 709);
        assert!(!super::set_item_content(&mut vec![0u8; 0x10], 709));
    }

    #[test]
    fn a_definition_dye_list_is_read_and_written_into_six_slots() {
        // count 3, tag, 4 pad, then {channel, pad, u16 dye} x 3.
        let mut def = vec![0u8; 8];
        def.extend_from_slice(&3u32.to_le_bytes());
        def.extend_from_slice(&[0; 4]);
        def.extend_from_slice(&0x8080_101Cu32.to_le_bytes());
        def.extend_from_slice(&[0; 4]);
        for (ch, dye) in [(0u8, 549u16), (1, 550), (2, 551)] {
            def.extend_from_slice(&[ch, 0]);
            def.extend_from_slice(&dye.to_le_bytes());
        }
        let dyes = super::definition_dyes(&def);
        assert_eq!(dyes, [(0, 549), (1, 550), (2, 551)]);
        assert!(super::definition_dyes(&[0u8; 40]).is_empty());
        let mut entry = [0u8; 64];
        super::write_entry_dyes(&mut entry, &dyes);
        assert_eq!(&entry[0x28..0x2C], &[0, 0, 0x25, 0x02]);
        assert_eq!(&entry[0x34..0x38], &[0xFF, 0, 0xFF, 0xFF], "unused slots are never asked for");
        assert_eq!(&entry[..0x28], &[0u8; 0x28], "nothing before the dyes is touched");
    }

    #[test]
    fn a_weapon_object_override_names_only_its_own_item() {
        assert_eq!(super::weapon_object_override("10=4, 20 = 7", 20), Some(7));
        assert_eq!(super::weapon_object_override("10=4,20=7", 30), None);
        assert_eq!(super::weapon_object_override("", 10), None);
        assert_eq!(super::weapon_object_override("10=x", 10), None);
    }

    #[test]
    fn a_pickup_applies_the_grants_change_and_keeps_the_stores_own() {
        let base = [0xFFu8, 0xFF, 1, 0, 5, 0];
        let after = [0x0E, 0x0E, 0, 0, 5, 2];
        // The store changed byte 4 (field [6]) and byte 5 itself since the seed.
        let current = [0xFF, 0xFF, 1, 0, 9, 7];
        let (obj, applied, kept) = apply_pickup(&current, &base, &after);
        assert_eq!(obj, vec![0x0E, 0x0E, 0, 0, 9, 7]);
        assert_eq!((applied, kept), (3, 1), "byte 5 is the store's own and the grant's change there is not applied");
    }

    use super::*;

    const ACCT: u64 = 0xD100_0000_0000_0001;
    const CHR: u64 = 0xD100_0000_0000_0101;
    const PROF: u64 = 0xD100_0000_0000_0201;
    const LAB_FLAGS: &str = "98,308,419,440,834,2668,3391,5021,5998,6029,433,2539,2549,3558,3587,3520,3527,3531,3533,3534,3535,3536,3544,3568,3594,3595,305,2669,2670,3389";
    const LAB_SLOTS: &str = "308:869:25000,309:873:500,310:4548:200";

    fn fixtures() -> PathBuf {
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../fixtures/56578")
    }

    /// The knobs a lab run sets, at the repository's own fixtures.
    fn lab_sources() -> Sources {
        let f = fixtures();
        let p = |r: &str| Some(f.join(r).to_string_lossy().into_owned());
        Sources {
            profile_file: p("characters/profile-tutorial-t.bin"),
            account_file: p("vendor/account-currencies.bin"),
            character_file: None,
            inventory: p("characters/inventory-tutorial"),
            item_soid_base: 0xD100_0000_0000_0301,
            roster_dir: p("characters/rosters-f0-tutorial"),
            unlock_flags: Some(LAB_FLAGS.into()),
            vendor_account_slots: Some(LAB_SLOTS.into()),
        }
    }

    struct Dir(PathBuf);
    impl Drop for Dir {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }
    fn tempdir(tag: &str) -> Dir {
        static N: std::sync::atomic::AtomicU32 = std::sync::atomic::AtomicU32::new(0);
        let n = N.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
        let d = std::env::temp_dir().join(format!("d1-player-store-test-{}-{tag}-{n}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        Dir(d)
    }

    fn open(dir: &Path, src: &Sources) -> Store {
        Store::open(dir, ACCT, CHR, PROF, src).unwrap()
    }

    /// The family-4 baseline the responder builds from these parts.
    fn family4(account: &[u8], profile: &[u8], items: &[(u64, Vec<u8>)]) -> Vec<u8> {
        let extras: Vec<(u32, u64, Vec<u8>)> = items.iter().map(|(k, e)| (d1_bap::INVENTORY_INSTANCE_TYPE, *k, e.clone())).collect();
        d1_bap::queuez_family4_baseline_body_raw_account_and_profile(ACCT, PROF, account, profile, None, &extras)
    }

    fn stored_items(s: &Store) -> Vec<(u64, Vec<u8>)> {
        s.chr().items.iter().map(|i| (i.soid, i.element.clone())).collect()
    }

    #[test]
    fn the_first_serve_is_the_fixtures_byte_for_byte() {
        let src = lab_sources();
        let d = tempdir("seed");
        let s = open(&d.0, &src);
        let f = fixtures();
        let profile = std::fs::read(f.join("characters/profile-tutorial-t.bin")).unwrap();
        let account = std::fs::read(f.join("vendor/account-currencies.bin")).unwrap();
        assert_eq!(s.chr().profile.as_deref(), Some(&profile[..]));
        assert_eq!(s.record.account.payload.as_deref(), Some(&account[..]));
        // The inventory, in the order and with the keys the responder gives the files.
        let mut files: Vec<_> = std::fs::read_dir(f.join("characters/inventory-tutorial")).unwrap()
            .map(|e| e.unwrap().path()).filter(|p| p.extension().unwrap() == "bin").collect();
        files.sort();
        let expect: Vec<(u64, Vec<u8>)> = files.iter().enumerate()
            .map(|(i, p)| (0xD100_0000_0000_0301 + i as u64, std::fs::read(p).unwrap())).collect();
        assert_eq!(expect.len(), 10);
        assert_eq!(stored_items(&s), expect);
        assert_eq!(family4(s.record.account.payload.as_ref().unwrap(), s.chr().profile.as_ref().unwrap(), &stored_items(&s)),
                   family4(&account, &profile, &expect), "the family-4 baseline is identical");
        let cards: Vec<_> = s.chr().roster.iter().map(|c| (c.name.clone(), c.payload.clone())).collect();
        assert_eq!(Some(cards), read_roster_dir(src.roster_dir.as_ref().unwrap()));
        assert_eq!(s.chr().roster.len(), 4);
        assert_eq!(s.record.account.unlock_flags.as_ref().unwrap().iter().map(u16::to_string).collect::<Vec<_>>().join(","), LAB_FLAGS);
        assert_eq!(s.record.account.slots, parse_account_slots(LAB_SLOTS));
        assert_eq!(s.chr().profile_source, "seed:D1_PROFILE_FILE");
        assert!(s.chr().profile_object.is_none(), "nothing decoded at seeding, so the vendor starts from its knob as before");
    }

    #[test]
    fn a_restart_serves_the_store_not_the_knobs() {
        let d = tempdir("restart");
        let mut s = open(&d.0, &lab_sources());
        s.set_profile(b"profile after the mission", "push");
        s.put_item(0xD100_0000_0000_03F1, b"arcadia");
        s.record.account.payload = Some(b"account with less glimmer".to_vec());
        s.save("test").unwrap();
        let before = s.record.clone();
        drop(s);
        // Restart with different knobs: the record wins.
        let s = open(&d.0, &Sources::default());
        assert_eq!(s.record, before);
        assert_eq!(s.chr().profile.as_deref(), Some(&b"profile after the mission"[..]));
        assert_eq!(s.chr().items.last().unwrap().element, b"arcadia");
        assert_eq!(s.chr().items.len(), 11);
        assert!(d.0.join(format!("account-{ACCT:016x}.json.prev")).exists());
    }

    #[test]
    fn a_new_character_on_an_existing_account_is_seeded() {
        let d = tempdir("chr");
        drop(open(&d.0, &lab_sources()));
        let s = Store::open(&d.0, ACCT, 0xD100_0000_0000_0102, PROF, &lab_sources()).unwrap();
        assert_eq!(s.record.characters.len(), 2);
        assert_eq!(s.chr().items.len(), 10);
    }

    #[test]
    fn schema_versions_are_checked() {
        let d = tempdir("schema");
        let mut s = open(&d.0, &Sources::default());
        s.save("x").unwrap();
        let path = s.path().unwrap().to_path_buf();
        drop(s);
        let mut v: Value = serde_json::from_slice(&std::fs::read(&path).unwrap()).unwrap();
        assert_eq!(v["schema"], SCHEMA_VERSION);
        assert!(migrate(v.clone()).is_ok());
        v["schema"] = (SCHEMA_VERSION + 1).into();
        let future = serde_json::to_vec(&v).unwrap();
        std::fs::write(&path, &future).unwrap();
        let e = Store::open(&d.0, ACCT, CHR, PROF, &lab_sources()).err().unwrap().to_string();
        assert!(e.contains("newer"), "{e}");
        assert_eq!(std::fs::read(&path).unwrap(), future, "a refused record is left untouched");
        v["schema"] = 0.into();
        assert!(migrate(v.clone()).is_err());
        v.as_object_mut().unwrap().remove("schema");
        assert!(migrate(v).is_err());
        // Another account's record is refused too.
        let other = tempdir("schema-acct");
        drop(open(&other.0, &Sources::default()));
        std::fs::rename(Store::file_for(&other.0, ACCT), Store::file_for(&other.0, 0xD1)).unwrap();
        assert!(Store::open(&other.0, 0xD1, CHR, PROF, &Sources::default()).is_err());
    }

    #[test]
    fn unknown_fields_and_attributes_survive() {
        let d = tempdir("attrs");
        let mut s = open(&d.0, &lab_sources());
        s.chr_mut().attributes.insert("grimoire.score".into(), 4200.into());
        s.chr_mut().items[0].attributes.insert("kills".into(), 12.into());
        s.record.account.attributes.insert("crucible.elo".into(), Value::from(1200));
        s.save("attributes").unwrap();
        drop(s);
        let s = open(&d.0, &Sources::default());
        assert_eq!(s.chr().attributes["grimoire.score"], 4200);
        assert_eq!(s.chr().items[0].attributes["kills"], 12);
        assert_eq!(s.record.account.attributes["crucible.elo"], 1200);
    }

    #[test]
    fn account_user_data_is_kept_replaced_and_reloaded() {
        let d = tempdir("user-data");
        let mut s = open(&d.0, &lab_sources());
        assert_eq!(s.record.account.account_user_data, None, "nothing until a 701 brings it");
        s.record.account.account_user_data = Some(vec![7; 1088]);
        s.record.account.account_user_data_at = 5;
        s.save("user data").unwrap();
        s.record.account.account_user_data = Some(vec![9; 1088]);
        s.save("user data again").unwrap();
        drop(s);
        let s = open(&d.0, &Sources::default());
        assert_eq!(s.record.account.account_user_data, Some(vec![9; 1088]), "the later one replaced the first");
        let text = std::fs::read_to_string(Store::file_for(&d.0, ACCT)).unwrap();
        assert!(text.contains("account_user_data"), "stored under its own key");
    }

    fn profile_object() -> Vec<u8> {
        let mut o = vec![0u8; layout::OBJECT_BYTES];
        for slot in 0..layout::ITEM_SLOT_COUNT {
            let e = layout::ITEM_SLOTS + layout::ITEM_SLOT_STRIDE * slot;
            o[e..e + 2].copy_from_slice(&[0xFF, 0xFF]);
        }
        o
    }

    const EMBLEM_SOID: u64 = 0xD100_0000_0000_0601;

    fn emblem_profile(equipped: bool) -> Vec<u8> {
        let mut o = profile_object();
        let e = crate::store::PROFILE_SLOTS + 32 * 210;
        o[e..e + 2].copy_from_slice(&829u16.to_le_bytes());
        o[e + 8..e + 16].copy_from_slice(&EMBLEM_SOID.to_le_bytes());
        if equipped {
            o[layout::EQUIPPED + 96..layout::EQUIPPED + 104].copy_from_slice(&EMBLEM_SOID.to_le_bytes());
        }
        o
    }

    /// The emblem is equipped[12] (+0x2BE0): found in bucket 0x19, equipped when held and bare, and a
    /// new one goes into the first empty emblem slot.
    #[test]
    fn the_equipped_emblem_is_read_equipped_and_added() {
        assert_eq!(equipped_emblem(&profile_object()), None);
        assert_eq!(equipped_emblem(&emblem_profile(false)), None);
        assert_eq!(equipped_emblem(&emblem_profile(true)), Some((EMBLEM_SOID, 829)));
        let mut held = emblem_profile(false);
        assert_eq!(equip_held_emblem(&mut held), Some((EMBLEM_SOID, 829)));
        assert_eq!(&held[0x2BE0..0x2BE8], &EMBLEM_SOID.to_le_bytes());
        assert_eq!(equip_held_emblem(&mut held), None, "already equipped: left alone");
        assert_eq!(equip_held_emblem(&mut profile_object()), None, "nothing held");
        let mut p = profile_object();
        assert_eq!(add_equipped_emblem(&mut p, 829, EMBLEM_SOID), Some(210));
        assert_eq!(equipped_emblem(&p), Some((EMBLEM_SOID, 829)));
        assert_eq!(add_equipped_emblem(&mut p, 830, EMBLEM_SOID + 1), Some(211));
    }

    /// A held, bare emblem is equipped at sign-on, and the object is stale for the re-encode.
    #[test]
    fn a_held_emblem_is_equipped_at_signon() {
        let d = tempdir("emblem-signon");
        let mut s = open(&d.0, &lab_sources());
        s.chr_mut().profile_object = None;
        s.chr_mut().summary = None;
        let held = emblem_profile(false);
        assert!(s.equip_held_emblem_at_signon(|_| Ok(held.clone())));
        let c = s.chr();
        assert!(c.profile_stale);
        assert_eq!(equipped_emblem(c.profile_object.as_ref().unwrap()), Some((EMBLEM_SOID, 829)));
        assert!(c.summary.as_ref().unwrap().equipped.contains_key(&12));
        // Already equipped (the summary says so): no decode.
        assert!(!s.equip_held_emblem_at_signon(|_| panic!("an equipped emblem needs no decode")));
        // Nothing held, or a profile that does not decode: unchanged.
        s.chr_mut().profile_object = None;
        s.chr_mut().summary = None;
        assert!(!s.equip_held_emblem_at_signon(|_| Ok(profile_object())));
        assert!(!s.equip_held_emblem_at_signon(|_| anyhow::bail!("no codec")));
        assert!(s.chr().profile_object.is_none());
        // A summary showing nothing in the emblem bucket: no decode at all.
        let none = profile_object();
        s.chr_mut().summary = Some(summarize(&none, &s.curves));
        assert!(!s.equip_held_emblem_at_signon(|_| panic!("an empty emblem bucket needs no decode")));
    }

    /// D1_UNLOCK_SLOTS=1: a weapon slot opens only for a bucket that holds an item; knob off or unset
    /// changes nothing.
    #[test]
    fn the_weapon_slots_open_at_signon_only_for_held_buckets() {
        use super::*;
        let _env = crate::ENV_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let sub_at = |sub: usize| crate::store::PROFILE_COMPLETIONS + sub;
        let mut object = vec![0u8; layout::OBJECT_BYTES];
        // Every slot empty, then one item in the special bucket (0x03) only.
        for s in 0..layout::ITEM_SLOT_COUNT {
            let e = layout::ITEM_SLOTS + layout::ITEM_SLOT_STRIDE * s;
            object[e..e + 2].copy_from_slice(&0xFFFFu16.to_le_bytes());
        }
        let special = weapon_bucket_slots(0x03).expect("special bucket").start;
        let e = layout::ITEM_SLOTS + layout::ITEM_SLOT_STRIDE * usize::from(special);
        object[e..e + 2].copy_from_slice(&100u16.to_le_bytes());
        assert!(unlock_slots(&mut object));
        assert_eq!(object[sub_at(616)], 2, "special holds an item: open");
        assert_eq!(object[sub_at(615)], 0, "primary is empty: stays padlocked");
        assert_eq!(object[sub_at(614)], 0, "heavy is empty: stays padlocked");
        for sub in [1182usize, 609, 610, 613] {
            assert_eq!(object[sub_at(sub)], 0, "sub {sub} has no game-data citation: untouched");
        }
        assert!(!unlock_slots(&mut object), "a second pass changes nothing");
        assert!(!unlock_slots(&mut vec![0u8; 100]), "a short object is left alone");

        // The sign-on method: off (unset, 0, anything but 1) changes nothing; 1 opens the held bucket.
        let d = tempdir("unlock-signon");
        let mut s = open(&d.0, &lab_sources());
        let mut fresh = object.clone();
        fresh[sub_at(616)] = 0;
        for knob in [None, Some("0"), Some("true")] {
            match knob {
                Some(v) => std::env::set_var("D1_UNLOCK_SLOTS", v),
                None => std::env::remove_var("D1_UNLOCK_SLOTS"),
            }
            s.chr_mut().profile_object = Some(fresh.clone());
            s.chr_mut().summary = None;
            s.chr_mut().profile_stale = false;
            assert!(!s.unlock_slots_at_signon(|_| panic!("knob off: no decode")), "knob {knob:?}");
            assert_eq!(s.chr().profile_object.as_deref(), Some(&fresh[..]));
            assert!(!s.chr().profile_stale);
        }
        std::env::set_var("D1_UNLOCK_SLOTS", "1");
        assert!(s.unlock_slots_at_signon(|_| panic!("an object needs no decode")));
        assert_eq!(s.chr().profile_object.as_ref().unwrap()[sub_at(616)], 2);
        assert!(s.chr().profile_stale);
        // A summary showing no weapon in any bucket: nothing to open, no decode.
        let mut empty = fresh.clone();
        empty[e..e + 2].copy_from_slice(&0xFFFFu16.to_le_bytes());
        s.chr_mut().profile_object = None;
        s.chr_mut().profile = Some(vec![1]);
        s.chr_mut().summary = Some(summarize(&empty, &s.curves));
        assert!(!s.unlock_slots_at_signon(|_| panic!("no held weapon: no decode")));
        std::env::remove_var("D1_UNLOCK_SLOTS");
    }

    /// D1_LIGHT_FROM_GEAR at sign-on: a stored profile with the override is cleared and left stale
    /// for the re-encode; knob off, already clear, or a failed decode: unchanged.
    #[test]
    fn the_light_override_is_cleared_at_signon_only_with_the_knob() {
        let _env = crate::ENV_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let d = tempdir("light-signon");
        let mut s = open(&d.0, &lab_sources());
        let mut with = profile_object();
        with[STAT_OVERRIDE_PRESENT_AT] = 1;
        for i in 0..STAT_OVERRIDE_ENTRIES {
            with[STAT_OVERRIDE_ENTRIES_AT + i * STAT_OVERRIDE_STRIDE] = STAT_OVERRIDE_ABSENT;
        }
        with[STAT_OVERRIDE_ENTRIES_AT..STAT_OVERRIDE_ENTRIES_AT + 8].copy_from_slice(&[0, 0, 0, 0, 0x81, 0x01, 0, 0]);
        std::env::remove_var("D1_LIGHT_FROM_GEAR");
        s.chr_mut().profile_object = Some(with.clone());
        s.chr_mut().profile_stale = false;
        assert!(!s.clear_light_override_at_signon(|_| panic!("knob off: no decode")));
        assert_eq!(s.chr().profile_object.as_deref(), Some(&with[..]), "knob off: unchanged");
        assert!(!s.chr().profile_stale);
        std::env::set_var("D1_LIGHT_FROM_GEAR", "1");
        assert!(s.clear_light_override_at_signon(|_| panic!("an object needs no decode")));
        let cleared = s.chr().profile_object.clone().unwrap();
        assert_eq!(cleared[STAT_OVERRIDE_PRESENT_AT], 0);
        assert!(s.chr().profile_stale);
        assert!(!s.clear_light_override_at_signon(|_| panic!("no decode")), "already clear");
        // Only a payload: decoded first; a decode failure leaves it alone.
        s.chr_mut().profile_object = None;
        s.chr_mut().profile = Some(vec![1, 2, 3]);
        assert!(s.clear_light_override_at_signon(|_| Ok(with.clone())));
        assert_eq!(s.chr().profile_object.as_deref(), Some(&cleared[..]));
        s.chr_mut().profile_object = None;
        assert!(!s.clear_light_override_at_signon(|_| anyhow::bail!("no codec")));
        assert!(s.chr().profile_object.is_none());
        std::env::remove_var("D1_LIGHT_FROM_GEAR");
    }

    /// The card writers set what the client reads: the roster card's u16 at +0x20, the peer view's
    /// element 12 (+0x518: SOID at +0, content at +8). Element 13 and the rest are not touched.
    #[test]
    fn the_card_writers_set_the_emblem_fields() {
        let mut roster = vec![0u8; 48];
        assert!(write_roster_emblem(&mut roster, 829));
        assert_eq!(&roster[0x20..0x22], &829u16.to_le_bytes());
        assert!(!write_roster_emblem(&mut roster[..0x21], 1));
        let mut peer = vec![0u8; 2632];
        assert!(write_peer_emblem(&mut peer, (EMBLEM_SOID, 829)));
        assert_eq!(&peer[0x518..0x520], &EMBLEM_SOID.to_le_bytes());
        assert_eq!(&peer[0x520..0x522], &829u16.to_le_bytes());
        let touched: Vec<usize> = (0..peer.len()).filter(|&i| peer[i] != 0).collect();
        assert!(touched.iter().all(|i| (0x518..0x522).contains(i)), "{touched:x?}");
        assert!(!write_peer_emblem(&mut peer[..0x520], (1, 1)));
        // Nothing equipped leaves a card as served, without a decode.
        assert!(card_with_emblem("unused", "f0t1-d100000000000501.bin", &[1, 2, 3], None).unwrap().is_none());
    }

    /// The fixture cards (level 40) re-encoded with the client's codec to carry a store character's
    /// level decode back with it (peer +0x30 u32 / +0x38 f32, roster card +0x10) and nothing else
    /// changed. Needs the owned eboot (`D1_EBOOT`) for the native codec's schemas.
    #[test]
    fn re_encoded_cards_carry_the_level() {
        assert!(card_with_level("unused", "f2t0-d100000000000001.bin", &[1, 2, 3], 1, None).unwrap().is_none(), "not a card");
        if !std::env::var_os("D1_EBOOT").is_some_and(|p| Path::new(&p).exists()) {
            eprintln!("SKIP: set D1_EBOOT to the owned build 56578 executable (the codec's schemas)");
            return;
        }
        let dir = fixtures().join("characters/rosters-f0-tutorial");
        let read = |n: &str| std::fs::read(dir.join(n)).unwrap();
        let (f0, f2) = (read("f0t1-d100000000000501.bin"), read("f2t1-d100000000000501.bin"));
        let decode = |tag: &str, p: &[u8]| d1_rsat::decode(u32::from_str_radix(&tag[2..], 16).unwrap(), p).expect("native decode").object;
        let (before0, before2) = (decode(PEER_VIEW_TAG, &f0), decode(ROSTER_CARD_TAG, &f2));
        // Observations of these fixture cards, used as test targets, not game constants.
        assert_eq!(&before0[0x30..0x34], &40u32.to_le_bytes(), "fixture peer level");
        assert_eq!(&before2[0x10..0x14], &40u32.to_le_bytes(), "fixture card level");
        let oracle = "unused: the native codec takes these";
        let new0 = card_with_level(oracle, "f0t1-d100000000000501.bin", &f0, 1, None).unwrap().expect("re-encoded");
        let new2 = card_with_level(oracle, "f2t1-d100000000000501.bin", &f2, 1, None).unwrap().expect("re-encoded");
        let (after0, after2) = (decode(PEER_VIEW_TAG, &new0), decode(ROSTER_CARD_TAG, &new2));
        let mut want0 = before0.clone();
        want0[0x30..0x34].copy_from_slice(&1u32.to_le_bytes());
        want0[0x38..0x3C].copy_from_slice(&1f32.to_le_bytes());
        assert_eq!(after0, want0, "peer: only the level words change");
        let mut want2 = before2.clone();
        want2[0x10..0x14].copy_from_slice(&1u32.to_le_bytes());
        assert_eq!(after2, want2, "roster card: only the level word changes");
        assert!(card_with_level(oracle, "f0t1-d100000000000501.bin", &new0, 1, None).unwrap().is_none(), "already at the level");
        assert!(card_with_level(oracle, "f2t1-d100000000000501.bin", &new2, 1, None).unwrap().is_none(), "already at the level");
    }

    /// D1_ROSTER_CARDS_PROFILE_SOID: the knob is on only for `1`; the queued loadout push is returned
    /// unchanged with it off; with a codec, the peer card's 8-byte key is patched and reads back.
    #[test]
    fn the_peer_card_rekey_is_behind_its_knob() {
        let _env = crate::ENV_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        for (v, on) in [(None, false), (Some("0"), false), (Some("true"), false), (Some("1"), true)] {
            match v {
                Some(v) => std::env::set_var("D1_ROSTER_CARDS_PROFILE_SOID", v),
                None => std::env::remove_var("D1_ROSTER_CARDS_PROFILE_SOID"),
            }
            assert_eq!(roster_cards_profile_soid_enabled(), on, "{v:?}");
        }
        std::env::remove_var("D1_ROSTER_CARDS_PROFILE_SOID");
        *loadout_pushes().lock().unwrap() = Some((vec![1, 2, 3], 0x501, vec![4]));
        assert_eq!(take_loadout_push(), Some((vec![1, 2, 3], 0x501, vec![4])), "knob off: pushed as queued");
        assert!(take_loadout_push().is_none(), "taken once");

        if !std::env::var_os("D1_EBOOT").is_some_and(|p| Path::new(&p).exists()) {
            eprintln!("SKIP: set D1_EBOOT to the owned build 56578 executable (the codec's schemas); the rekey itself needs it");
            return;
        }
        let peer = std::fs::read(fixtures().join("characters/rosters-f0-tutorial/f0t1-d100000000000501.bin")).unwrap();
        let before = d1_rsat::decode(0x8080_17FD, &peer).expect("native decode").object;
        let key = u64::from_le_bytes(before[..8].try_into().unwrap());
        let profile = 0xD100_0000_0000_0201u64;
        assert_ne!(key, profile);
        let pushed = rekey_peer_card(&peer, key, profile).unwrap();
        let after = d1_rsat::decode(0x8080_17FD, &pushed).expect("native decode").object;
        assert_eq!(&after[..8], &profile.to_le_bytes(), "the key is the profile SOID");
        assert_eq!(&after[8..], &before[8..], "nothing else changed");
        assert!(rekey_peer_card(&peer, key ^ 1, profile).is_err(), "a card keyed otherwise is refused");
    }

    /// The stat override cleared: present 0, every entry `{0xFF, 0}`, every other byte unchanged.
    #[test]
    fn clear_stat_override_clears_only_the_override() {
        let end = STAT_OVERRIDE_ENTRIES_AT + STAT_OVERRIDE_ENTRIES * STAT_OVERRIDE_STRIDE;
        let mut obj = vec![0x5Au8; end + 16];
        obj[STAT_OVERRIDE_PRESENT_AT] = 1;
        for i in 0..STAT_OVERRIDE_ENTRIES {
            let at = STAT_OVERRIDE_ENTRIES_AT + i * STAT_OVERRIDE_STRIDE;
            obj[at..at + 8].copy_from_slice(&[0xFF, 0x5A, 0x5A, 0x5A, 0, 0, 0, 0]);
        }
        obj[STAT_OVERRIDE_ENTRIES_AT..STAT_OVERRIDE_ENTRIES_AT + 8].copy_from_slice(&[0, 0x5A, 0x5A, 0x5A, 0x81, 0x01, 0, 0]);
        let before = obj.clone();
        assert!(clear_stat_override(&mut obj));
        assert_eq!(obj[STAT_OVERRIDE_PRESENT_AT], 0);
        for i in 0..STAT_OVERRIDE_ENTRIES {
            let at = STAT_OVERRIDE_ENTRIES_AT + i * STAT_OVERRIDE_STRIDE;
            assert_eq!(obj[at], 0xFF, "entry {i} key");
            assert_eq!(&obj[at + 4..at + 8], &[0u8; 4], "entry {i} value");
        }
        // Everything but the present byte, the keys and the values is as it was.
        for (i, (a, b)) in obj.iter().zip(&before).enumerate() {
            let in_entry = i >= STAT_OVERRIDE_ENTRIES_AT && i < end && matches!((i - STAT_OVERRIDE_ENTRIES_AT) % STAT_OVERRIDE_STRIDE, 0 | 4..=7);
            if i != STAT_OVERRIDE_PRESENT_AT && !in_entry {
                assert_eq!(a, b, "byte {i:#x} changed");
            }
        }
        assert!(!clear_stat_override(&mut obj), "already clear");
    }

    #[test]
    fn clear_stat_override_leaves_a_short_object_alone() {
        let mut obj = vec![1u8; STAT_OVERRIDE_ENTRIES_AT + 8];
        assert!(!clear_stat_override(&mut obj));
        assert_eq!(obj, vec![1u8; STAT_OVERRIDE_ENTRIES_AT + 8]);
    }

    /// The fixture profile, cleared and re-encoded with the client's codec, decodes back with the
    /// override cleared and nothing else changed. Needs the owned eboot (`D1_EBOOT`).
    #[test]
    fn re_encoded_profile_has_no_light_override() {
        if !std::env::var_os("D1_EBOOT").is_some_and(|p| Path::new(&p).exists()) {
            eprintln!("SKIP: set D1_EBOOT to the owned build 56578 executable (the codec's schemas)");
            return;
        }
        let Ok(profile) = std::fs::read(fixtures().join("characters/profile-tutorial-t.bin")) else {
            eprintln!("SKIP: no fixture profile (characters/profile-tutorial-t.bin)");
            return;
        };
        let before = d1_rsat::decode(0x8080_1743, &profile).expect("native decode").object;
        let mut cleared = before.clone();
        clear_stat_override(&mut cleared);
        let encoded = d1_rsat::encode(0x8080_1743, &cleared).expect("native encode").payload;
        let after = d1_rsat::decode(0x8080_1743, &encoded).expect("native decode").object;
        assert_eq!(after, cleared, "only the override block changed");
        assert_eq!(after[STAT_OVERRIDE_PRESENT_AT], 0);
        assert!(!clear_stat_override(&mut after.clone()), "the override reads cleared");
    }

    /// The fixture cards, re-encoded with the client's codec to carry an emblem, decode back with it
    /// and nothing else changed. The fixtures' element 12 is SOID 0, content 1512; their f2t1 +0x20 is
    /// 0xFFFF. Needs the owned eboot (`D1_EBOOT`) for the native codec's schemas.
    #[test]
    fn re_encoded_cards_carry_the_emblem() {
        if !std::env::var_os("D1_EBOOT").is_some_and(|p| Path::new(&p).exists()) {
            eprintln!("SKIP: set D1_EBOOT to the owned build 56578 executable (the codec's schemas)");
            return;
        }
        let dir = fixtures().join("characters/rosters-f0-tutorial");
        let read = |n: &str| std::fs::read(dir.join(n)).unwrap();
        let (f0, f2) = (read("f0t1-d100000000000501.bin"), read("f2t1-d100000000000501.bin"));
        // The native codec directly: a failure here panics rather than quietly taking another path.
        let decode = |tag: &str, p: &[u8]| d1_rsat::decode(u32::from_str_radix(&tag[2..], 16).unwrap(), p).expect("native decode").object;
        let before0 = decode(PEER_VIEW_TAG, &f0);
        let before2 = decode(ROSTER_CARD_TAG, &f2);
        assert_eq!(&before0[0x518..0x520], &[0u8; 8], "fixture element 12: no instance");
        assert_eq!(&before0[0x520..0x522], &1512u16.to_le_bytes(), "fixture element 12: content 1512");
        assert_eq!(&before2[0x20..0x22], &[0xFF, 0xFF], "fixture card: no emblem");
        let oracle = "unused: the native codec takes these";
        let emblem = Some((EMBLEM_SOID, 829));
        // Nothing equipped: left as served. Other cards: left alone.
        assert!(card_with_emblem(oracle, "f2t1-d100000000000501.bin", &f2, None).unwrap().is_none());
        assert!(card_with_emblem(oracle, "f2t0-d100000000000001.bin", &f2, emblem).unwrap().is_none());
        let new2 = card_with_emblem(oracle, "f2t1-d100000000000501.bin", &f2, emblem).unwrap().expect("re-encoded");
        let o2 = decode(ROSTER_CARD_TAG, &new2);
        assert_eq!(&o2[0x20..0x22], &829u16.to_le_bytes());
        let d2: Vec<usize> = (0..o2.len()).filter(|&i| o2[i] != before2[i]).collect();
        assert!(d2.iter().all(|i| (0x20..0x22).contains(i)), "{d2:x?}");
        let new0 = card_with_emblem(oracle, "f0t1-d100000000000501.bin", &f0, emblem).unwrap().expect("re-encoded");
        let o0 = decode(PEER_VIEW_TAG, &new0);
        assert_eq!(&o0[0x518..0x520], &EMBLEM_SOID.to_le_bytes());
        assert_eq!(&o0[0x520..0x522], &829u16.to_le_bytes());
        let d0: Vec<usize> = (0..o0.len()).filter(|&i| o0[i] != before0[i]).collect();
        assert!(d0.iter().all(|i| (0x518..0x522).contains(i)), "only element 12's SOID and content changed (13 and the rest identical): {d0:x?}");
        // Already carrying it: no second re-encode.
        assert!(card_with_emblem(oracle, "f0t1-d100000000000501.bin", &new0, emblem).unwrap().is_none());
    }

    /// The family-3 body as served for a store character: knob off is today's bytes, a store
    /// character served under another SOID is never given its card, and (with the eboot) knob on
    /// serves the card its f0t1 roster card describes.
    #[test]
    fn the_family3_body_derives_the_card_only_for_the_stores_character() {
        let _env = crate::ENV_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        crate::reset_created_state();
        std::env::remove_var("D1_CREATE_IF_NEW");
        std::env::remove_var("D1_EMPTY_ROSTER");
        // The store keys its character by D1_CHARACTER_SOID's default, not by the fixture card's
        // link key (f0t1-d100000000000501.bin): the case every VPS store is in.
        const CREATED: u64 = 0xD100_0000_0000_0101;
        let src = lab_sources();
        let d = tempdir("select-card-body");
        let m: &'static Mutex<Store> = Box::leak(Box::new(Mutex::new(Store::open(&d.0, ACCT, CREATED, PROF, &src).unwrap())));
        TEST_STORE.with(|t| t.set(Some(m)));
        assert!(m.lock().unwrap().chr().character.is_none(), "a created character has no stored 3/1 card");
        let body = |chr: u64| crate::build_family_body(d1_bap::QUEUEZ_FAMILY_CHARACTER, ACCT, chr, "");
        let today = body(CREATED);
        std::env::remove_var("D1_CHARACTER_SELECT");
        assert_eq!(body(CREATED), today);
        std::env::set_var("D1_CHARACTER_SELECT", "0");
        assert_eq!(body(CREATED), today, "knob 0");
        // Knob on, family 3 served under a different SOID than the store's: no derived card.
        std::env::set_var("D1_CHARACTER_SELECT", "1");
        assert!(select_card_from_roster(CREATED + 1).is_none());
        if std::env::var_os("D1_EBOOT").is_some_and(|p| Path::new(&p).exists()) {
            let on = body(CREATED);
            assert_ne!(on, today, "knob 1 serves the derived card");
            let objs = d1_bap::queuez_span_objects(&on).unwrap();
            let o = objs.iter().find(|o| o.instance_type == d1_bap::CHARACTER_INSTANCE_TYPE).expect("the 3/1 object");
            let card = d1_rsat::decode(0x8080_1954, &on[o.payload.0..o.payload.1]).expect("native decode").object;
            let f0 = m.lock().unwrap().chr().roster.iter().find(|c| c.name.starts_with("f0t1-")).unwrap().payload.clone();
            let peer = d1_rsat::decode(0x8080_17FD, &f0).expect("native decode").object;
            assert_eq!([card[8], card[9], card[0xA]], [peer[8], peer[9], peer[0xA]], "race, gender, class");
            assert_eq!(u64::from_le_bytes(card[..8].try_into().unwrap()), CREATED, "keyed by the store's character");
        } else {
            eprintln!("SKIP (knob-on half): set D1_EBOOT to the owned build 56578 executable");
        }
        std::env::remove_var("D1_CHARACTER_SELECT");
        TEST_STORE.with(|t| t.set(None));
    }

    #[test]
    fn the_select_card_is_the_peer_card_re_laid() {
        let peer: Vec<u8> = (0..PEER_STRUCT).map(|i| (i % 251) as u8 | 1).collect();
        let card = select_card_from_peer(&peer).unwrap();
        assert_eq!(card.len(), SELECT_CARD_STRUCT);
        assert_eq!(card[..0x30], peer[..0x30]);
        assert!(card[0x30..0x68].iter().all(|b| *b == 0));
        assert_eq!(card[0x68..], peer[0x30..]);
        assert!(select_card_from_peer(&peer[1..]).is_none());
        assert!(select_card_from_peer(&card).is_none());
    }

    /// The character's own peer card: the one named for its SOID, else the store's only f0t1 card;
    /// none among several cards named for others, and none without an f0t1 card.
    #[test]
    fn the_select_card_needs_the_characters_own_f0t1_card() {
        let card = |n: &str| (n.to_string(), vec![1, 2, 3]);
        assert!(own_peer_card(0x101, &[]).is_none());
        assert!(own_peer_card(0x101, &[card("f2t1-0000000000000501.bin")]).is_none());
        let one = vec![card("f2t1-0000000000000501.bin"), card("f0t1-0000000000000501.bin")];
        assert_eq!(own_peer_card(0x101, &one).unwrap().0, "f0t1-0000000000000501.bin", "the only f0t1 card");
        let two = vec![card("f0t1-0000000000000501.bin"), card("f0t1-0000000000000502.bin")];
        assert!(own_peer_card(0x101, &two).is_none(), "several, none named for it");
        assert_eq!(own_peer_card(0x502, &two).unwrap().0, "f0t1-0000000000000502.bin", "the one named for it");
        assert!(select_card_from_cards("unused", 0x501, &[], None).is_none());
        let junk = vec![card("f0t1-0000000000000501.bin")];
        assert!(select_card_from_cards("unused", 0x501, &junk, None).is_none(), "an undecodable card");
    }

    /// The fixture's f0t1 card becomes a 3/1 card whose decoded class/race/gender are the peer's.
    /// Needs the owned eboot (`D1_EBOOT`) for the native codec's schemas.
    #[test]
    fn the_select_card_decodes_to_the_peer_identity() {
        if !std::env::var_os("D1_EBOOT").is_some_and(|p| Path::new(&p).exists()) {
            eprintln!("SKIP: set D1_EBOOT to the owned build 56578 executable (the codec's schemas)");
            return;
        }
        let name = "f0t1-d100000000000501.bin";
        let f0 = std::fs::read(fixtures().join("characters/rosters-f0-tutorial").join(name)).unwrap();
        let decode = |tag: &str, p: &[u8]| d1_rsat::decode(u32::from_str_radix(&tag[2..], 16).unwrap(), p).expect("native decode").object;
        let peer = decode(PEER_VIEW_TAG, &f0);
        let soid = u64::from_le_bytes(peer[..8].try_into().unwrap());
        // Observations of this one fixture card (its SOID, the identity bytes at +8/+9/+0xA, the level
        // word and the emblem slot offsets), used as test targets for the re-lay, not as constants
        // of the game: every value below is compared with what the same card decodes to.
        assert_eq!(soid, 0xD100_0000_0000_0501);
        let cards = vec![(name.to_string(), f0)];
        let payload = select_card_from_cards("unused: native codec", soid, &cards, None).expect("derived");
        let card = decode(SELECT_CARD_TAG, &payload);
        assert_eq!(card.len(), SELECT_CARD_STRUCT);
        assert_eq!([card[8], card[9], card[0xA]], [peer[8], peer[9], peer[0xA]], "race, gender, class");
        assert_eq!(card[..0x30], peer[..0x30]);
        // Level (u32 at +0x68 of the card, the block's first field) and the emblem slot move with it.
        assert_eq!(card[0x68..0x6C], peer[0x30..0x34]);
        assert_eq!(card[0x258 + 64 * 12..0x258 + 64 * 12 + 2], peer[0x258 + 64 * 12 - 0x38..0x258 + 64 * 12 - 0x38 + 2]);
        // The store's character (keyed 0x...0101, not the card's link key) gets the same card keyed by
        // its own SOID, with the store's level written where the level moved to (+0x68 u32, +0x70 f32);
        // identity and emblem slot unchanged.
        const STORE_CHARACTER: u64 = 0xD100_0000_0000_0101;
        let payload = select_card_from_cards("unused: native codec", STORE_CHARACTER, &cards, Some(1)).expect("derived");
        let own = decode(SELECT_CARD_TAG, &payload);
        assert_eq!(u64::from_le_bytes(own[..8].try_into().unwrap()), STORE_CHARACTER);
        assert_eq!(own[8..0x30], card[8..0x30]);
        assert_eq!(u32::from_le_bytes(own[0x68..0x6C].try_into().unwrap()), 1);
        assert_eq!(f32::from_le_bytes(own[0x70..0x74].try_into().unwrap()), 1.0);
        assert_eq!(own[0x74..], card[0x74..]);
        assert_eq!(own[0x6C..0x70], card[0x6C..0x70]);
    }


    /// The store's serve path: a card follows the equipped emblem, once, under one lock.
    #[test]
    fn the_served_cards_follow_the_equipped_emblem() {
        if !std::env::var_os("D1_EBOOT").is_some_and(|p| Path::new(&p).exists()) {
            eprintln!("SKIP: set D1_EBOOT to the owned build 56578 executable (the codec's schemas)");
            return;
        }
        let d = tempdir("emblem-cards");
        let mut s = open(&d.0, &lab_sources());
        let served = |s: &mut Store| cards_following_emblem(s);
        let own = |s: &Store| s.chr().roster.clone();
        // No emblem equipped: cards exactly as stored.
        let stored: Vec<_> = own(&s).iter().map(|c| (c.name.clone(), c.payload.clone())).collect();
        s.chr_mut().profile_object = Some(emblem_profile(false));
        assert_eq!(served(&mut s), stored);
        // Equipped: the f0t1 and f2t1 cards change and are kept in the store.
        s.chr_mut().profile_object = Some(emblem_profile(true));
        let cards = served(&mut s);
        for (name, payload) in &cards {
            let old = &stored.iter().find(|c| &c.0 == name).unwrap().1;
            let carries = name.starts_with("f0t1-") || name.starts_with("f2t1-");
            assert_eq!(payload != old, carries, "{name}");
        }
        assert_eq!(cards, own(&s).iter().map(|c| (c.name.clone(), c.payload.clone())).collect::<Vec<_>>(), "kept in the store");
        // A second serve finds them current.
        assert_eq!(served(&mut s), cards);
    }

    /// The post-game: the mid-mission push starts the activity, the outro's push completes it, and
    /// a completion is recorded once however often the same profile is delivered.
    #[test]
    fn delivered_profiles_record_activity_completions() {
        let d = tempdir("postgame");
        let mut s = open(&d.0, &lab_sources());
        let mut active = profile_object();
        progression::start_activity(&mut active, 164).unwrap();
        s.set_profile(b"active", "push");
        let e = s.adopt_object(b"active", active.clone()).unwrap();
        assert_eq!(e, vec!["activity 164 started at 0 XP"]);
        assert_eq!(s.chr().current, Some(Current { activity: 164, xp_at_start: 0 }));
        let mut done = active.clone();
        let (_, g) = progression::complete_activity(&mut done, &s.curves, 164, s.rewards.0.get(&164), Some(0)).unwrap();
        assert_eq!(g.unwrap().level_xp, 900);
        s.set_profile(b"done", "push");
        let e = s.adopt_object(b"done", done.clone()).unwrap();
        assert!(e[0].starts_with("activity 164 completed (900 XP, level 2)"), "{e:?}");
        assert!(e.iter().any(|x| x.contains("stand-in")), "a stand-in reward is said so: {e:?}");
        assert_eq!(s.chr().completions[&164].count, 1);
        assert!(!s.set_profile(b"done", "push"), "the same payload again changes nothing");
        assert!(s.adopt_object(b"done", done).unwrap().is_empty());
        assert_eq!(s.chr().completions[&164].count, 1);
        let sum = s.chr().summary.clone().unwrap();
        assert_eq!((sum.xp, sum.level, sum.activity), (900, 2, Some((164, true))));
        assert_eq!(sum.completion_subs, BTreeMap::from([(40, 2), (673, 1)]));
        s.save("postgame").unwrap();
        drop(s);
        let mut s = open(&d.0, &Sources::default());
        assert_eq!(s.chr().completions[&164].count, 1);
        assert_eq!(s.chr().profile_object.as_ref().unwrap()[layout::ACTIVITY_COMPLETED], 1);
        assert!(s.adopt_object(b"stale", profile_object()).is_ok_and(|e| e[0].contains("no longer")));
    }

    #[test]
    fn control_commands_edit_the_profile_through_the_curves() {
        let d = tempdir("control");
        let s = open(&d.0, &lab_sources());
        let mut o = profile_object();
        for line in ["activity 164", "xp 900", "complete 164"] {
            edit_profile(&mut o, &parse_command(line).unwrap(), &s).unwrap();
        }
        let sum = summarize(&o, &s.curves);
        assert_eq!((sum.xp, sum.level), (1800, 2), "complete tops up from the activity's start: with no start recorded it adds the full 900");
        let mut o = profile_object();
        edit_profile(&mut o, &Command::Xp(400_000), &s).unwrap();
        let sum = summarize(&o, &s.curves);
        assert_eq!((sum.level, sum.prestige, sum.progressions[&117], sum.progressions[&118]), (40, 2, 346_000, 54_000));
        assert_eq!(parse_command("unlock +2838 -308").unwrap(), Command::Unlock { add: vec![2838], clear: vec![308] });
        assert_eq!(parse_command("checkpoint 164 the divide").unwrap(), Command::Checkpoint(164, "the divide".into()));
        assert!(parse_command("teleport 3").is_err());
        assert!(edit_profile(&mut o, &Command::Checkpoint(1, String::new()), &s).is_err());
    }

    #[test]
    fn unlock_flags_reputation_checkpoints_and_resets_persist() {
        let d = tempdir("unlocks");
        let mut s = open(&d.0, &lab_sources());
        s.change_unlock_flags(&[2838], &[308, 3391]).unwrap();
        let flags = s.record.account.unlock_flags.clone().unwrap();
        assert!(flags.contains(&2838) && !flags.contains(&308) && !flags.contains(&3391));
        assert!(s.change_unlock_flags(&(1000..1030).collect::<Vec<_>>(), &[]).is_err(), "50 at most");
        assert_eq!(s.record.account.unlock_flags.as_ref().unwrap(), &flags, "a refused change changes nothing");
        assert!(s.add_reputation("faction_fotc_vanguard", 1600).contains("rank 0 -> 1"));
        assert!(s.add_reputation("nonsense", 1).starts_with("⛔"));
        s.set_checkpoint(164, "dock 13");
        let resets = VendorResets::parse("vendor_hash\tname\ti\to\tp\n2668878854\tVanguard Quartermaster\t10080\t2340\t0\n");
        let tue = 1_474_372_800 / 60;
        assert!(s.roll_vendor_resets(&resets, tue).is_empty(), "the first look records, it doesn't report");
        assert!(s.roll_vendor_resets(&resets, tue + 60).is_empty(), "same week");
        assert_eq!(s.roll_vendor_resets(&resets, tue + 7 * 1440).len(), 1, "the next Tuesday");
        s.save("x").unwrap();
        drop(s);
        let s = open(&d.0, &Sources::default());
        assert_eq!(s.record.account.unlock_flags.as_ref().unwrap(), &flags);
        assert_eq!(s.chr().progress["faction_fotc_vanguard"], 1600);
        assert_eq!(s.chr().checkpoints[&164].step, "dock 13");
        assert_eq!(s.record.account.vendor_resets[&2668878854], (1_474_362_000 / 60) + 7 * 1440);
        let mut none = open(&tempdir("none").0, &Sources::default());
        assert!(none.change_unlock_flags(&[1], &[]).is_err(), "no served list, nothing to change");
    }

    fn progress_at(s: &Store, index: u16) -> Option<u32> {
        progression::progressions(s.chr().profile_object.as_ref()?).get(&index).map(|p| p.0)
    }

    /// Reputation reaches the profile object at the curve's exported runtime index (#322), and the
    /// push is due; a grant made while the profile is undecoded waits as a delta on top of the
    /// profile's own reputation; the store's total survives an older payload without being
    /// counted twice; a completion's reputation lands in the object that completed it.
    #[test]
    fn reputation_reaches_the_profile_push_through_the_exported_index() {
        let d = tempdir("reputation");
        let mut s = open(&d.0, &Sources::default());
        let vanguard = s.curves.by_name("faction_fotc_vanguard").and_then(|c| c.runtime_index).unwrap();
        let crucible = s.curves.by_name("faction_pvp").and_then(|c| c.runtime_index).unwrap();
        assert_eq!((vanguard, crucible), (133, 134), "progression-index.tsv's ordinals");

        // Undecoded: the grant waits, nothing to push.
        let w = s.add_reputation("faction_fotc_vanguard", 1600);
        assert!(w.contains("waits for the decoded profile"), "{w}");
        assert!(!profile_push_due(&mut s).unwrap());
        assert_eq!(s.chr().reputation_pending["faction_fotc_vanguard"], 1600);

        // The decoded profile already holds 5,000 of its own: the pending 1,600 goes on top.
        let mut o = profile_object();
        progression::set_progress(&mut o, vanguard, 5000).unwrap();
        s.set_profile(b"p1", "push");
        let e = s.adopt_object(b"p1", o).unwrap();
        assert!(e.iter().any(|x| x.contains("folded")), "{e:?}");
        assert_eq!(progress_at(&s, vanguard), Some(6600));
        assert!(s.chr().reputation_pending.is_empty());
        let rank = s.curves.by_name("faction_fotc_vanguard").unwrap().level(6600);
        assert_eq!(PlayerStore::reputation(&s, "faction_fotc_vanguard"), Some((6600, rank)));
        assert!(profile_push_due(&mut s).unwrap(), "the folded object is pushed");
        s.chr_mut().profile_stale = false; // as reencode leaves it

        // Decoded: straight into the object, the push due.
        let w = s.add_reputation("faction_fotc_vanguard", 400);
        assert!(w.contains("= 7000") && w.contains("progression 133 (push due)"), "{w}");
        assert_eq!(progress_at(&s, vanguard), Some(7000));
        assert!(profile_push_due(&mut s).unwrap());

        // The client echoes the pushed total: nothing more to push.
        let mut o = profile_object();
        progression::set_progress(&mut o, vanguard, 7000).unwrap();
        s.set_profile(b"p2", "push");
        assert!(s.adopt_object(b"p2", o).unwrap().is_empty());
        assert!(!profile_push_due(&mut s).unwrap());

        // An older payload delivered late (6,600): the store's 7,000 comes back, not 7,400.
        let mut o = profile_object();
        progression::set_progress(&mut o, vanguard, 6600).unwrap();
        s.set_profile(b"p3", "push");
        s.adopt_object(b"p3", o).unwrap();
        assert_eq!(progress_at(&s, vanguard), Some(7000));
        assert!(profile_push_due(&mut s).unwrap());

        // A completion's reward-row reputation lands in the completing object, once.
        s.rewards = Rewards::parse("activity\tname\tsubs\txp\treputation\tunlock_add\tunlock_clear\tstatus\tsource\n\
                                    164\tt\t-\t-\tfaction_pvp:100\t-\t-\tstand-in\ttest\n");
        assert_eq!(s.rewards.0[&164].reputation, vec![("faction_pvp".to_string(), 100)]);
        let mut done = profile_object();
        progression::set_progress(&mut done, vanguard, 7000).unwrap();
        progression::complete_activity(&mut done, &s.curves, 164, None, Some(0)).unwrap();
        s.set_profile(b"p4", "push");
        let e = s.adopt_object(b"p4", done.clone()).unwrap();
        assert!(e.iter().any(|x| x.starts_with("faction_pvp +100 = 100")), "{e:?}");
        assert_eq!((progress_at(&s, crucible), progress_at(&s, vanguard)), (Some(100), Some(7000)));
        assert!(profile_push_due(&mut s).unwrap());
        let again = s.adopt_object(b"p4", done).unwrap();
        assert!(again.iter().all(|x| !x.starts_with("faction_pvp")), "no second grant: {again:?}");
        assert_eq!(progress_at(&s, crucible), Some(100), "the store's total folded back, once");

        // Totals and pending deltas persist.
        s.chr_mut().profile_object = None;
        s.add_reputation("faction_pvp", 50);
        s.save("reputation").unwrap();
        drop(s);
        let s = open(&d.0, &Sources::default());
        assert_eq!((s.chr().progress["faction_pvp"], s.chr().reputation_pending["faction_pvp"]), (150, 50));
    }

    /// p1b/p2: a reputation saved while no profile object was decoded reaches the profile served
    /// at the next sign-on, and is not counted twice. The codec is injected (the real one is the
    /// client's).
    #[test]
    fn a_pending_reputation_is_in_the_profile_served_at_signon() {
        let d = tempdir("signon-rep");
        let mut s = open(&d.0, &Sources::default());
        let vanguard = s.curves.by_name("faction_fotc_vanguard").and_then(|c| c.runtime_index).unwrap();
        s.set_profile(b"stored", "push");
        assert!(s.add_reputation("faction_fotc_vanguard", 5000).contains("waits for the decoded profile"));
        s.save("reputation").unwrap();
        drop(s);
        // A restart: the record holds the served bytes and the pending grant, no object.
        let mut s = open(&d.0, &Sources::default());
        assert!(s.chr().profile_object.is_none());
        assert_eq!(s.chr().reputation_pending["faction_fotc_vanguard"], 5000);
        let encoded_from = std::cell::RefCell::new(Vec::new());
        let changed = s.fold_reputation_at_signon(
            |p| { assert_eq!(p, b"stored"); Ok(profile_object()) },
            |o| { *encoded_from.borrow_mut() = o.to_vec(); Ok(b"re-encoded".to_vec()) },
        );
        assert!(changed);
        assert_eq!(progression::progressions(&encoded_from.borrow()).get(&vanguard).map(|p| p.0), Some(5000));
        assert_eq!(s.chr().profile.as_deref(), Some(&b"re-encoded"[..]), "the served profile is the re-encoded object");
        assert_eq!(progress_at(&s, vanguard), Some(5000));
        assert!(s.chr().reputation_pending.is_empty(), "cleared once applied");
        assert!(!s.chr().profile_stale);
        s.save("signed on").unwrap();
        drop(s);
        let s = open(&d.0, &Sources::default());
        assert!(s.chr().reputation_pending.is_empty());
        assert_eq!(s.chr().progress["faction_fotc_vanguard"], 5000);
        assert_eq!(s.chr().profile.as_deref(), Some(&b"re-encoded"[..]));
    }

    /// A stored profile that does not decode (or a re-encode that fails) is served as stored; the
    /// reputation stays pending for the next time.
    #[test]
    fn signon_serves_the_stored_bytes_when_the_codec_fails() {
        let d = tempdir("signon-fail");
        let mut s = open(&d.0, &Sources::default());
        s.set_profile(b"stored", "push");
        s.add_reputation("faction_fotc_vanguard", 5000);
        let before = s.chr().clone();
        assert!(!s.fold_reputation_at_signon(|_| anyhow::bail!("no codec"), |_| Ok(Vec::new())));
        assert_eq!(s.chr(), &before, "a decode failure changes nothing");
        assert!(!s.fold_reputation_at_signon(|_| Ok(vec![0; 10]), |_| Ok(Vec::new())));
        assert_eq!(s.chr(), &before, "a wrong-sized object changes nothing");
        assert!(!s.fold_reputation_at_signon(|_| Ok(profile_object()), |_| anyhow::bail!("no codec")));
        assert_eq!(s.chr(), &before, "an encode failure puts the pending grant back");
        assert_eq!(s.chr().profile.as_deref(), Some(&b"stored"[..]));
        assert_eq!(s.chr().reputation_pending["faction_fotc_vanguard"], 5000);
        // Nothing to fold: the codec is not even asked.
        let mut none = open(&tempdir("signon-none").0, &Sources::default());
        none.set_profile(b"stored", "push");
        assert!(!none.fold_reputation_at_signon(|_| panic!("no reputation, no decode"), |_| panic!("no encode")));
    }

    #[test]
    fn give_parses_a_hash_and_a_quantity() {
        assert_eq!(parse_command("give 0x1cba8a98").unwrap(), Command::Give(0x1cba_8a98, 1));
        assert_eq!(parse_command("give 482 3").unwrap(), Command::Give(482, 3));
        assert_eq!(parse_command("talent 0xd10000000001003a 7").unwrap(), Command::Talent(0xd100_0000_0001_003a, 7));
        assert!(parse_command("talent 0xd10000000001003a 36").is_err());
        assert!(parse_command("give").is_err());
        assert_eq!(parse_command("set-xp 120000").unwrap(), Command::SetXp(120_000));
        assert_eq!(parse_command("subclass-xp 5000").unwrap(), Command::SubclassXp(5000));
        assert_eq!(parse_command("account-stack 308 1 25000").unwrap(), Command::AccountStack(308, 1, 25_000));
        assert!(parse_command("account-stack 308 1").is_err());
        assert!(parse_command("account-stack 70000 1 5").is_err());
        assert!(parse_command("give 0xzz").is_err());
        assert!(parse_command("give 1 2 3").is_err());
        assert!(parse_command("give 1 many").is_err());
        assert!(parse_command("give 0x1cba8a98 4294967295").is_err(), "QTY is capped at parse");
        assert!(parse_command("give 0x1cba8a98 0").is_err());
        assert_eq!(parse_command("give 5 9999").unwrap(), Command::Give(5, 9999));
        assert!(parse_command("give 5 10000").is_err());
    }

    #[test]
    fn set_element_subclass_xp_edits_points_when_ordinal_is_set() {
        let mut el = vec![0xAAu8; 0x50];
        el[OFF_PROGRESSION_ORDINAL..OFF_PROGRESSION_ORDINAL + 2].copy_from_slice(&0x0042u16.to_le_bytes());
        let before = el.clone();
        let index = set_element_subclass_xp(&mut el, 5000).unwrap();
        assert_eq!(index, 0x0042);
        assert_eq!(&el[OFF_PROGRESS_POINTS..OFF_PROGRESS_POINTS + 4], &5000u32.to_le_bytes());
        assert_eq!(&el[..OFF_PROGRESS_POINTS], &before[..OFF_PROGRESS_POINTS]);
        assert_eq!(&el[OFF_PROGRESS_POINTS + 4..], &before[OFF_PROGRESS_POINTS + 4..]);

        let mut none = vec![0xBBu8; 0x50];
        none[OFF_PROGRESSION_ORDINAL..OFF_PROGRESSION_ORDINAL + 2].copy_from_slice(&EMPTY_INDEX.to_le_bytes());
        let none_before = none.clone();
        assert!(set_element_subclass_xp(&mut none, 100).is_err());
        assert_eq!(none, none_before);

        let mut short = vec![0u8; 0x45];
        assert!(set_element_subclass_xp(&mut short, 1).is_err());
    }

    /// Stream O: `ps4/profiles/full-game.env`'s `[server]` knobs (#320) through the responder's
    /// parsers. The store, its command file and rewards resolve on, the state file is the one the
    /// activity host reads (`checkpoints::state_file_for`), and every `[server]` knob the responder
    /// reads is in its startup table (`=== d1-responder environment`), so the table shows it SET.
    /// The activity host's side is `d1-activity-host/tests/full_game_profile.rs`.
    #[test]
    fn the_full_game_profile_turns_the_store_seams_on() {
        let repo = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../../..");
        let profile = repo.join("ps4/profiles/full-game.env");
        if !profile.is_file() {
            eprintln!("SKIP: no {} (#320's profile)", profile.display());
            return;
        }
        fn read(path: &Path, server: &mut BTreeMap<String, String>) {
            let mut section = String::new();
            for line in std::fs::read_to_string(path).unwrap().lines().map(str::trim) {
                if line.is_empty() || line.starts_with('#') {
                    continue;
                }
                if let Some(f) = line.strip_prefix("@include ") {
                    read(&path.parent().unwrap().join(f.trim()), server);
                } else if let Some(s) = line.strip_prefix('[').and_then(|l| l.strip_suffix(']')) {
                    section = s.to_string();
                } else if section == "server" {
                    let (k, v) = line.trim_start_matches('?').split_once('=').unwrap();
                    server.insert(k.to_string(), v.replace("${RUN}", "run").replace("${STAGING}", "staging"));
                }
            }
        }
        let mut server = BTreeMap::new();
        read(&profile, &mut server);
        let var = |k: &str| server.get(k).filter(|v| !v.is_empty()).cloned();
        let cfg = Config::from_vars(var).expect("D1_STORE=1 in full-game.env");
        let control = cfg.control.clone().expect("D1_STORE_CONTROL: the activity host's checkpoints and grants");
        assert_eq!(state_file_for(&control), Path::new("run/store-control.state.json"));
        assert_eq!(var("D1_REWARDS").as_deref(), Some("1"), "grants are applied (rewards::enabled)");
        // The responder's own knobs: every one it reads is in its startup table.
        let mut source = String::new();
        // The responder's own source and d1-mp's, whose knobs it reads through `Services::from_env`.
        let src = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("src");
        let mut dirs = vec![src, PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../d1-mp/src")];
        while let Some(d) = dirs.pop() {
            for e in std::fs::read_dir(&d).unwrap().flatten() {
                let p = e.path();
                if p.is_dir() {
                    dirs.push(p);
                } else if p.extension().is_some_and(|x| x == "rs") {
                    source += &std::fs::read_to_string(&p).unwrap();
                }
            }
        }
        let table: Vec<&str> = crate::KNOBS.iter().chain(crate::rewards::KNOBS).map(|(k, _, _)| *k).collect();
        let unlisted: Vec<&String> = server
            .keys()
            .filter(|k| source.contains(&format!("\"{k}\"")) && !table.contains(&k.as_str()))
            .collect();
        assert!(unlisted.is_empty(), "the responder reads these full-game knobs but its startup table does not list them: {unlisted:?}");
    }

    /// Stream O: the commands the activity host writes (checkpoint clears, lockouts, grants).
    #[test]
    fn the_hosts_commands_parse() {
        assert_eq!(parse_command("checkpoint 15 -").unwrap(), Command::ClearCheckpoint(15));
        assert_eq!(parse_command("clear-checkpoint 15").unwrap(), Command::ClearCheckpoint(15));
        assert_eq!(parse_command("checkpoint 15 1 the-bridge week=2965").unwrap(), Command::Checkpoint(15, "1 the-bridge week=2965".into()));
        assert_eq!(parse_command("lockout 15 the-abyss week=2965").unwrap(), Command::Lockout(15, "the-abyss".into(), 2965));
        assert!(parse_command("lockout 15 the-abyss").is_err());
        assert!(parse_command("lockout 15 the-abyss week=x").is_err());
        let Command::Grant(g) = parse_command("grant 0xd100000000000101 0x0bbd0e26 completed source=script").unwrap() else { panic!() };
        assert_eq!(g.activity_hash, 0x0BBD_0E26);
        assert!(parse_command("grant 0x1 0x2 nope").is_err());
    }

    /// #309's gap: a vault item keeps its instance through a vendor commit, a save and a restart.
    #[test]
    fn vault_instances_and_lockouts_persist() {
        let d = tempdir("vault");
        let mut s = open(&d.0, &lab_sources());
        let mut slots = s.record.account.slots.clone();
        slots.insert(20, (1234, 1));
        s.commit_vendor(VendorCommit {
            profile_payload: b"vault".to_vec(),
            profile_object: profile_object(),
            account_payload: vec![1, 2, 3],
            slots,
            slot_instances: BTreeMap::from([(20, 0xD100_0000_0000_030B), (21, 0x999)]),
            next_item_soid: 0x700,
            refunds: Vec::new(),
            added: None,
            removed: None,
            what: "vault move".into(),
        })
        .unwrap();
        s.set_lockout(15, "the-abyss", 2965);
        s.save("x").unwrap();
        drop(s);
        let s = open(&d.0, &Sources::default());
        assert_eq!(s.record.account.slot_instances, BTreeMap::from([(20, 0xD100_0000_0000_030B)]), "slot 21 holds nothing, so no instance");
        assert_eq!(s.lockout_week(15, "the-abyss"), Some(2965));
        assert_eq!(s.lockout_week(15, "the-bridge"), None);
        // A record from before the field reads with no instances.
        let mut v = serde_json::to_value(&s.record).unwrap();
        v["account"].as_object_mut().unwrap().remove("slot_instances");
        v["characters"].as_object_mut().unwrap().values_mut().for_each(|c| { c.as_object_mut().unwrap().remove("lockouts"); });
        let old = migrate(v).unwrap();
        assert!(old.account.slot_instances.is_empty());
    }

    #[test]
    fn the_state_file_carries_checkpoints_lockouts_and_the_character() {
        let mut s = Store::in_memory(Identity::from_env(), &Sources::default());
        s.set_checkpoint(15, "1 the-bridge week=2965");
        s.set_lockout(15, "the-abyss", 2965);
        let v = state_json(&s);
        assert_eq!(v["character"], format!("{:#018x}", s.identity().character));
        assert_eq!(v["checkpoints"]["15"], "1 the-bridge week=2965");
        assert_eq!(v["lockouts"]["15"]["the-abyss"], 2965);
        assert_eq!(state_file_for(Path::new("run/store-control.txt")), Path::new("run/store-control.state.json"));
    }

    #[test]
    fn commands_are_taken_by_renaming_first() {
        let d = tempdir("take");
        let path = d.0.join("store-control.txt");
        assert!(take_commands(&path).is_none(), "no file, nothing to take");
        std::fs::write(&path, "checkpoint 15 -\n").unwrap();
        assert_eq!(take_commands(&path).as_deref(), Some("checkpoint 15 -\n"));
        assert!(!path.exists(), "the next writer starts a new file");
        std::fs::write(&path, "xp 1\n").unwrap();
        assert_eq!(take_commands(&path).as_deref(), Some("xp 1\n"), "a second batch replaces the old .taken");
    }

    #[test]
    fn a_weapon_table_is_written_as_the_oracles_patch_peer_writes_it() {
        // The newer Vex's first stats from its definition (weapon-stats, 12 November): 11:0, 0:0, 28:15.
        let mut t = [0x35u8; WEAPON_TABLE_BYTES];
        write_weapon_table(&mut t, &[(11, 0), (0, 0), (28, 15)]);
        assert_eq!(&t[..24], &[11, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 28, 0, 0, 0, 15, 0, 0, 0]);
        for i in 3..16 {
            assert_eq!(&t[i * 8..i * 8 + 8], &[0xFF, 0, 0, 0, 0, 0, 0, 0], "entry {i}: absent, stat 0 not erased");
        }
    }

    #[test]
    fn an_equipment_entry_names_the_item_and_keeps_the_rest() {
        // The Breach rifle card's entry 6: 0xd100000000000401, 3598, weapon object 19, art 2364.
        let mut e = [0xFFu8; 64];
        e[0x20..].fill(0);
        write_equipment_entry(&mut e, 0xD100_0000_0000_0401, 3598, 19, 2364);
        assert_eq!(&e[..14], &[0x01, 0x04, 0, 0, 0, 0, 0, 0xD1, 0x0E, 0x0E, 0x13, 0x00, 0x3C, 0x09]);
        assert!(e[14..0x20].iter().all(|b| *b == 0xFF) && e[0x20..].iter().all(|b| *b == 0), "the rest is kept");
        // An item with no weapon object (armour, the Ghost) writes 0 there, as the starter cards do.
        write_equipment_entry(&mut e, 1, 203, 0xFFFF, 191);
        assert_eq!(&e[10..14], &[0, 0, 0xBF, 0]);
    }

    /// A saved Guardian's originals: an element naming another item (the client refuses to equip
    /// it) is rewritten to its profile slot's content, a slot instance with no element at all is
    /// built from the template, and a matching element is left alone. The slots, instances and
    /// contents are synthetic test inputs shaped like one saved Guardian's, not constants.
    #[test]
    fn items_are_made_to_match_the_profile_slots() {
        let mut obj = vec![0u8; layout::OBJECT_BYTES];
        let put = |o: &mut Vec<u8>, slot: usize, content: u16, soid: u64| {
            let e = layout::ITEM_SLOTS + layout::ITEM_SLOT_STRIDE * slot;
            o[e..e + 2].copy_from_slice(&content.to_le_bytes());
            o[e + 8..e + 16].copy_from_slice(&soid.to_le_bytes());
        };
        put(&mut obj, 40, 6514, 0xD100_0000_0000_0301); // element says 5263: rewritten
        put(&mut obj, 44, 204, 0xD100_0000_0000_060C); // element says 204: left
        put(&mut obj, 93, 3598, 0xD100_0000_0000_0401); // no element: built
        put(&mut obj, 94, 0xFFFF, 0xD100_0000_0000_0999); // empty slot: skipped
        let element = |soid: u64, content: u16| {
            let mut e = vec![0u8; 0x30];
            e[0..8].copy_from_slice(&soid.to_le_bytes());
            e[0x24..0x26].copy_from_slice(&content.to_le_bytes());
            e
        };
        let items: BTreeMap<u64, Vec<u8>> = [
            (0xD100_0000_0000_0301, element(0xD100_0000_0000_0301, 5263)),
            (0xD100_0000_0000_060C, element(0xD100_0000_0000_060C, 204)),
        ].into_iter().collect();
        let template = vec![0xABu8; 0x30];
        let same = |b: &[u8]| -> anyhow::Result<Vec<u8>> { Ok(b.to_vec()) };
        let fixes: Vec<_> = items_matching_profile(&obj, &items, same, same, Some(&template)).into_iter().map(Result::unwrap).collect();
        assert_eq!(fixes.len(), 2);
        assert_eq!((fixes[0].0, &fixes[0].1[0x24..0x26]), (0xD100_0000_0000_0301, &6514u16.to_le_bytes()[..]));
        assert_eq!(fixes[0].1[0x30 - 1], 0xAB, "a mismatched element is rebuilt from the template");
        assert_eq!(fixes[1].0, 0xD100_0000_0000_0401);
        assert_eq!(&fixes[1].1[0..8], &0xD100_0000_0000_0401u64.to_le_bytes()[..]);
        assert_eq!(&fixes[1].1[0x24..0x26], &3598u16.to_le_bytes()[..]);
        assert_eq!(fixes[1].1[0x30 - 1], 0xAB, "the rest of a built element is the template");
        // Without a template the missing instance is an error for it alone.
        // Without a template: the mismatched element keeps its body with the slot's content, and
        // the missing instance is an error for it alone.
        let r = items_matching_profile(&obj, &items, same, same, None);
        assert_eq!((r.len(), r.iter().filter(|x| x.is_err()).count()), (2, 1));
        let kept = r[0].as_ref().unwrap();
        assert_eq!((&kept.1[0x24..0x26], kept.1[0x30 - 1]), (&6514u16.to_le_bytes()[..], 0));
    }

    #[test]
    fn a_loot_grant_keeps_the_item_and_its_cards() {
        let d = tempdir("loot");
        let mut s = open(&d.0, &lab_sources());
        s.put_item(0xD100_0000_0000_0401, b"khvostov");
        s.set_profile(b"profile with the rifle", "loot");
        let grant = fixtures().join("characters/roster-def1200-helm-saint14");
        let cards: Vec<_> = read_roster_dir(grant.to_str().unwrap()).unwrap().into_iter()
            .filter(|(n, _)| n.contains("t1-")).collect();
        let n = cards.len();
        assert!(n > 0);
        s.put_cards(cards.clone());
        s.save("loot").unwrap();
        drop(s);
        let s = open(&d.0, &Sources::default());
        assert_eq!(s.chr().items.iter().find(|i| i.soid == 0xD100_0000_0000_0401).unwrap().element, b"khvostov");
        for (name, payload) in cards {
            assert_eq!(s.chr().roster.iter().find(|c| c.name == name).unwrap().payload, payload);
        }
        let mut names: Vec<_> = s.chr().roster.iter().map(|c| c.name.clone()).collect();
        let sorted = { let mut v = names.clone(); v.sort(); v };
        assert_eq!(names, sorted);
        names.dedup();
        assert_eq!(names.len(), s.chr().roster.len(), "replaced by name, not duplicated");
    }

    /// A loot drop is how a player finds their first special or heavy weapon: delivered into an
    /// empty weapon bucket, it opens that slot's padlock (completion sub 616 special, 614 heavy).
    #[test]
    fn a_dropped_special_or_heavy_weapon_opens_its_slot() {
        let _knob = crate::vendors::purchase::KNOB_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let d = tempdir("slot-loot");
        let mut s = open(&d.0, &lab_sources());
        let mut obj = vec![0xFFu8; 29_560];
        let c0 = crate::progression::layout::COMPLETIONS;
        obj[c0..c0 + crate::progression::layout::COMPLETION_BYTES].fill(0);
        let e0 = crate::progression::layout::EQUIPPED;
        obj[e0..e0 + 8 * 16].fill(0);
        s.chr_mut().profile_object = Some(obj);
        s.deliver_instance(3598, 0x03, 0xD100_0000_0000_0A01, b"special").unwrap();
        s.deliver_instance(3598, 0x04, 0xD100_0000_0000_0A02, b"heavy").unwrap();
        let obj = s.chr().profile_object.as_ref().unwrap();
        assert_eq!((obj[c0 + 616], obj[c0 + 614]), (2, 2), "special and heavy slots open");
        assert_eq!(obj[c0 + 615], 0, "the primary slot is untouched");
    }

    // ── crash safety ──

    /// A crash after the `.tmp` is written but before the rename: the old record loads, whole, and
    /// the next save replaces the leftover.
    #[test]
    fn a_crash_before_the_rename_leaves_the_old_record() {
        let d = tempdir("crash-tmp");
        let mut s = open(&d.0, &lab_sources());
        s.save("before the crash").unwrap();
        let path = s.path().unwrap().to_path_buf();
        let on_disk = std::fs::read(&path).unwrap();
        let before = s.record.clone();
        // What a crash mid-save leaves: a half-written .tmp beside the old file.
        std::fs::write(sidecar(&path, "tmp"), &on_disk[..on_disk.len() / 2]).unwrap();
        drop(s);
        let mut s = open(&d.0, &Sources::default());
        assert_eq!(s.record, before, "the old record, untouched by the half-written one");
        s.save("after").unwrap();
        assert!(!sidecar(&path, "tmp").exists(), "the next save renames its own .tmp over the file");
        let v: Value = serde_json::from_slice(&std::fs::read(&path).unwrap()).unwrap();
        assert_eq!(v["revision"], before.revision + 1);
    }

    /// A record that doesn't parse (a torn write on a failing disk, a bad hand edit) falls back to
    /// the `.prev` copy, and the bad file is kept aside rather than overwritten.
    #[test]
    fn an_unreadable_record_falls_back_to_the_previous_one() {
        let d = tempdir("crash-prev");
        let mut s = open(&d.0, &lab_sources());
        s.record.account.slots.insert(308, (869, 1234));
        s.save("first").unwrap();
        s.record.account.slots.insert(308, (869, 999));
        s.save("second").unwrap();
        let path = s.path().unwrap().to_path_buf();
        drop(s);
        std::fs::write(&path, b"{\"schema\": 1, \"account_so").unwrap();
        let s = open(&d.0, &Sources::default());
        assert_eq!(s.record.account.slots[&308], (869, 1234), "the record before the last save");
        let aside: Vec<_> = std::fs::read_dir(&d.0).unwrap().map(|e| e.unwrap().file_name().to_string_lossy().into_owned())
            .filter(|n| n.contains(".corrupt-")).collect();
        assert_eq!(aside.len(), 1, "the unreadable file is kept: {aside:?}");
        // With neither readable, the store refuses rather than seeding over them.
        std::fs::write(&path, b"x").unwrap();
        std::fs::write(sidecar(&path, "prev"), b"y").unwrap();
        assert!(Store::open(&d.0, ACCT, CHR, PROF, &lab_sources()).is_err());
        assert_eq!(std::fs::read(&path).unwrap(), b"x");
    }

    #[test]
    fn served_items_are_stored_with_one_save() {
        let d = tempdir("served-items");
        let mut s = open(&d.0, &lab_sources());
        let before = s.record.revision;
        let mut items = stored_items(&s);
        items.truncate(3);
        for (_, e) in &mut items {
            e[0] ^= 0xFF;
        }
        put_served_items(&mut s, &items, "item grid on serve").unwrap();
        assert_eq!(s.record.revision, before + 1, "one save for all three items");
        let stored = stored_items(&s);
        for (k, e) in &items {
            assert_eq!(stored.iter().find(|(sk, _)| sk == k).map(|(_, se)| se), Some(e));
        }
        let last = s.record.history.last().unwrap();
        assert!(last.what.starts_with("item grid on serve: 3 item(s)"), "{}", last.what);
        let saved: serde_json::Value = serde_json::from_slice(&std::fs::read(s.path.as_ref().unwrap()).unwrap()).unwrap();
        assert_eq!(saved["revision"], serde_json::json!(before + 1), "the file on disk has the change");
    }

    #[test]
    fn atomic_write_replaces_and_keeps_the_previous() {
        let d = tempdir("atomic");
        let f = d.0.join("x.json");
        atomic_write(&f, b"1").unwrap();
        assert!(!sidecar(&f, "prev").exists());
        atomic_write(&f, b"2").unwrap();
        assert_eq!((std::fs::read(&f).unwrap(), std::fs::read(sidecar(&f, "prev")).unwrap()), (b"2".to_vec(), b"1".to_vec()));
        assert!(!sidecar(&f, "tmp").exists());
    }

    // ── saving ──

    #[test]
    fn small_changes_wait_for_the_periodic_save() {
        let d = tempdir("periodic");
        let mut s = open(&d.0, &lab_sources());
        let path = s.path().unwrap().to_path_buf();
        let saved = |p: &Path| -> u64 { serde_json::from_slice::<Value>(&std::fs::read(p).unwrap()).unwrap()["revision"].as_u64().unwrap() };
        let r0 = saved(&path);
        assert!(!s.flush().unwrap(), "nothing waiting, nothing written");
        s.set_light(Some(5));
        s.mark_dirty("light 5");
        assert!(s.is_dirty());
        assert_eq!(saved(&path), r0, "not yet on disk");
        assert!(s.flush().unwrap());
        assert_eq!(saved(&path), r0 + 1);
        assert!(!s.is_dirty());
        s.mark_dirty("bounty progress");
        s.save_now("purchase").unwrap();
        assert!(s.record.history.last().unwrap().what.contains("bounty progress"), "an important save carries what waited");
        assert!(!s.flush().unwrap());
    }

    #[test]
    fn session_events_save_only_what_waits() {
        let d = tempdir("session-events");
        let m: &'static Mutex<Store> = Box::leak(Box::new(Mutex::new(open(&d.0, &lab_sources()))));
        let path = m.lock().unwrap().path().unwrap().to_path_buf();
        let saved = |p: &Path| -> u64 { serde_json::from_slice::<Value>(&std::fs::read(p).unwrap()).unwrap()["revision"].as_u64().unwrap() };
        let r0 = saved(&path);
        assert_eq!(save_event_in(&[m], "signout"), 0, "clean: nothing written");
        for (i, what) in ["signout", "disconnect", "shutdown"].into_iter().enumerate() {
            m.lock().unwrap().mark_dirty("bounty progress");
            assert_eq!(save_event_in(&[m], what), 1);
            assert_eq!(saved(&path), r0 + 1 + i as u64);
            assert!(m.lock().unwrap().record.history.last().unwrap().what.starts_with(what));
            assert_eq!(save_event_in(&[m], what), 0, "not twice in a row");
            assert_eq!(saved(&path), r0 + 1 + i as u64);
        }
    }

    #[test]
    fn session_events_do_nothing_with_the_store_off() {
        // D1_STORE is not set in the test environment: no store, no panic, no file.
        assert!(!enabled());
        save_event("signout");
        save_event("disconnect");
        save_all("shutdown");
    }

    #[test]
    fn the_store_is_off_unless_d1_store_is_1() {
        let vars = |pairs: &'static [(&'static str, &'static str)]| move |k: &str| pairs.iter().find(|(n, _)| *n == k).map(|(_, v)| v.to_string());
        assert_eq!(Config::from_vars(vars(&[])), None);
        assert_eq!(Config::from_vars(vars(&[("D1_STORE", "0"), ("D1_STORE_DIR", "x")])), None);
        let c = Config::from_vars(vars(&[("D1_STORE", "1"), ("D1_STORE_DIR", "F:/store")])).unwrap();
        assert_eq!((c.dir, c.player.as_str(), c.save_every.as_secs(), c.control), (PathBuf::from("F:/store"), "local", 300, None));
        let c = Config::from_vars(vars(&[("D1_STORE", "1"), ("D1_STORE_SAVE_SECS", "30"), ("D1_STORE_PLAYER", "p2"),
                                         ("D1_STORE_CONTROL", "c.txt")])).unwrap();
        assert_eq!((c.player.as_str(), c.save_every.as_secs(), c.control), ("p2", 30, Some(PathBuf::from("c.txt"))));
        assert_eq!(c.dir, default_dir());
        assert!(!default_dir().starts_with(env!("CARGO_MANIFEST_DIR")), "never inside the repository");
    }

    // ── identity ──

    /// Stream O3: each player has its own push files beside the knob's, and a record is opened
    /// only for a player `identities.json` files under that exact identity.
    #[test]
    fn each_player_has_its_own_push_files_and_record() {
        let base = Path::new("run").join("profile-push.bin");
        assert_eq!(player_file(&base, None), base, "the responder's own player: the knob's file");
        assert_eq!(player_file(&base, Some(0xD101_0000_0000_1001)), Path::new("run").join("profile-push-d101000000001001.bin"));
        assert_eq!(player_file(&base, Some(1)).with_extension("item"), Path::new("run").join("profile-push-0000000000000001.item"));
        let d = tempdir("o3-filed");
        let first = Identity::from_env();
        identity_for(&d.0, "local", first).unwrap();
        let b = identity_for(&d.0, "friend", first).unwrap();
        assert_eq!(filed_player(&d.0, &b).as_deref(), Some("friend"));
        assert_eq!(filed_identity(&d.0, b.account, b.character), Some(b));
        assert_eq!(filed_identity(&d.0, first.account, b.character), None, "account and character must both match");
        assert_eq!(filed_character(&d.0, b.character), Some(b));
        assert_eq!(filed_player(&d.0, &Identity { profile: 1, ..b }), None, "the whole identity");
        let m = open_other(&d.0, &b).expect("a filed player's record opens");
        assert_eq!(m.lock().unwrap().record.player, "friend");
        assert!(std::ptr::eq(m, open_other(&d.0, &b).unwrap()), "opened once");
        assert!(open_other(&d.0, &Identity::allocated(77)).is_none(), "never for an unfiled identity");
    }

    #[test]
    fn identities_are_stable_and_never_reused() {
        let d = tempdir("ids");
        let first = Identity { account: ACCT, character: CHR, profile: PROF };
        let a = identity_for(&d.0, "local", first).unwrap();
        assert_eq!(a, first, "the first player keeps the knobs' ids");
        let b = identity_for(&d.0, "guardian2", first).unwrap();
        assert_eq!(b, Identity::allocated(1));
        assert_eq!((b.account, b.character, b.profile), (0xD101_0000_0000_1001, 0xD101_0000_0000_1101, 0xD101_0000_0000_1201));
        assert_eq!(identity_for(&d.0, "local", Identity::allocated(9)).unwrap(), a, "a known player keeps theirs");
        assert_eq!(identity_for(&d.0, "guardian2", first).unwrap(), b);
        assert_eq!(identity_for(&d.0, "guardian3", first).unwrap(), Identity::allocated(2));
        assert!(identity_for(&d.0, "", first).is_err());
        // Each identity opens its own record.
        let s = Store::open_player(&d.0, "guardian2", first, &Sources::default()).unwrap();
        assert_eq!((s.identity(), s.player()), (b, "guardian2"));
        assert!(Store::file_for(&d.0, b.account).exists());
        drop(s);
        let s = Store::open_player(&d.0, "guardian2", first, &Sources::default()).unwrap();
        assert_eq!(s.identity(), b);
    }

    // ── the trait ──

    /// What the other streams do through [`PlayerStore`], on the in-memory store.
    fn exercise(st: &mut dyn PlayerStore) {
        // I: inventory, currencies, refunds, bounties.
        let soid = st.mint_item_soid();
        assert_eq!(soid, FIRST_ITEM_SOID);
        assert_eq!(st.mint_item_soid(), FIRST_ITEM_SOID + 1);
        st.put_item(soid, b"gjallarhorn");
        assert!(st.items().iter().any(|i| i.soid == soid));
        assert!(st.remove_item(soid) && !st.remove_item(soid));
        assert_eq!(st.currency(869), 25_000);
        assert_eq!(st.adjust_currency(869, -570).unwrap(), 24_430);
        assert!(st.adjust_currency(869, -100_000).is_err(), "no debt");
        assert!(st.adjust_currency(1, 5).is_err(), "no slot holds it");
        assert_eq!(st.refund_window(3917130357, None), Some(900));
        assert_eq!(st.refund_window(1990950, None), None);
        st.push_refund(Refund { vendor: 12, sale: 0, item: 4604, instance: 0x77, costs: vec![(873, 1000)], bought: 100, expires: 1000 });
        assert!(st.take_refund(0x77, 1000).is_none(), "expired");
        assert_eq!(st.take_refund(0x77, 999).unwrap().costs, vec![(873, 1000)]);
        assert!(st.refunds().is_empty());
        st.put_bounty(Bounty { item_hash: 2874376956, objectives: vec![1], completed: false, acquired: 5 });
        assert_eq!(st.bounties()[&2874376956].objectives, vec![1]);
        assert!(st.remove_bounty(2874376956).is_some());
        // M: XP, reputation, Light, Grimoire, completions, unlocks.
        assert!(st.add_xp(10).is_err(), "no decoded profile yet");
        assert!(st.add_reputation("faction_pvp", 2000).contains("rank 0 -> 1"));
        assert_eq!(st.reputation("faction_pvp"), Some((2000, 1)));
        st.set_light(Some(400));
        assert_eq!(st.light(), Some(400));
        assert!(st.add_grimoire_card(700_100, 40) && st.add_grimoire_card(700_200, 10) && !st.add_grimoire_card(700_100, 40));
        assert_eq!(st.grimoire_score(), 50);
        assert!(st.completions().is_empty());
        st.change_unlock_flags(&[2838], &[]).unwrap();
        assert!(st.unlock_flags().unwrap().contains(&2838));
        // J: checkpoints.
        st.set_checkpoint(164, "the wall");
        assert_eq!(st.checkpoint(164).unwrap().step, "the wall");
        assert!(st.clear_checkpoint(164) && st.checkpoint(164).is_none());
        // H: identity.
        assert_eq!(st.identity(), Identity { account: ACCT, character: CHR, profile: PROF });
        st.mark_dirty("exercised");
        st.save_now("exercised").unwrap();
    }

    #[test]
    fn the_trait_works_in_memory_and_on_disk() {
        let id = Identity { account: ACCT, character: CHR, profile: PROF };
        let mut m = Store::in_memory(id, &lab_sources());
        exercise(&mut m);
        assert_eq!(m.path(), None);
        let d = tempdir("trait");
        let mut s = open(&d.0, &lab_sources());
        exercise(&mut s);
        drop(s);
        let s = open(&d.0, &Sources::default());
        assert_eq!((s.currency(869), s.grimoire_score(), s.light()), (24_430, 50, Some(400)), "what the streams wrote persists");
        assert_eq!(s.record.account.next_item_soid, Some(FIRST_ITEM_SOID + 2));
    }

    /// XP through the trait edits the decoded profile and marks it for re-encoding.
    #[test]
    fn xp_through_the_trait_follows_the_curve() {
        let id = Identity { account: ACCT, character: CHR, profile: PROF };
        let mut s = Store::in_memory(id, &Sources::default());
        s.chr_mut().profile_object = Some(profile_object());
        let g = s.add_xp(346_000).unwrap();
        assert_eq!((g.level_before, g.level_after, g.prestige_after), (1, 40, 0), "level 40 = 346,000 XP");
        let g = s.add_xp(25_000).unwrap();
        assert_eq!((g.level_xp, g.prestige_xp, g.prestige_after), (346_000, 25_000, 1));
        assert_eq!(s.xp(), Some(371_000));
        assert!(s.chr().profile_stale);
        assert_eq!(s.chr().summary.as_ref().unwrap().level, 40);
        assert!(s.set_profile(b"re-encoded", "store"));
        assert!(!s.chr().profile_stale, "a new payload is the profile again");
    }

    /// Integration review, finding 6: a scripted completion also runs the store's completion;
    /// an open-world grant, an incomplete run and an unknown hash do not.
    #[test]
    fn a_scripted_completed_grant_names_its_store_completion() {
        use crate::rewards::remote::{GrantCommand, GrantOutcome, GrantTarget};
        let g = |hash: u32, outcome, source: &str| GrantCommand {
            target: GrantTarget::Key(1), activity_hash: hash, outcome, page: None, engrams: false, seed: None, source: Some(source.into()), reputation: Vec::new(), item: None,
        };
        assert_eq!(completion_index(&g(0x6E0D_AE89, GrantOutcome::Completed, "script")), Some(164), "A Guardian Rises");
        assert_eq!(completion_index(&g(0x6E0D_AE89, GrantOutcome::Incomplete, "script")), None);
        assert_eq!(completion_index(&g(0x6E0D_AE89, GrantOutcome::Completed, "event:12:gold")), None);
        assert_eq!(completion_index(&g(0xDEAD_BEEF, GrantOutcome::Completed, "script")), None);
    }

    /// Run fg2j: a completion is this run's when it comes at or after the activity's start; the
    /// stand-in's completion aside never moves field [6]; the seed completes 164 aside, once.
    #[test]
    fn completions_are_per_activity_and_per_run() {
        let mut s = Store::in_memory(Identity::from_env(), &Sources::default());
        let mut obj = vec![0u8; progression::layout::OBJECT_BYTES];
        // The join: field [6] names 165, completed 0.
        edit_profile(&mut obj, &Command::Activity(165), &s).unwrap();
        s.chr_mut().profile = Some(vec![1]);
        s.adopt_object(&[1], obj.clone()).unwrap();
        s.save("step 1").unwrap();
        assert!(s.chr().started.contains_key(&165));
        assert!(!s.completed_this_run(165));
        // activity_complete: 165 completed.
        edit_profile(&mut obj, &Command::Complete(165), &s).unwrap();
        s.chr_mut().profile = Some(vec![2]);
        s.adopt_object(&[2], obj.clone()).unwrap();
        s.save("step 2").unwrap();
        assert!(s.completed_this_run(165));
        // The stand-in: 164 aside; field [6] stays 165 completed, so 165 stays this run's.
        let w = apply_seed_completion(&mut s, &mut obj, 164).unwrap();
        s.save("aside").unwrap();
        assert!(w.contains("aside"), "{w}");
        assert_eq!(progression::activity_record(&obj), Some((165, true)), "field [6] never moves to 164");
        assert!(s.completed_this_run(164) && s.completed_this_run(165), "both recorded, neither to repeat");
        assert_eq!(s.chr().completions[&165].count, 1);
        assert_eq!(s.chr().completions[&164].count, 1);
        // A later run of 165 starts again, and its completion is due again.
        edit_profile(&mut obj, &Command::Activity(165), &s).unwrap();
        s.chr_mut().profile = Some(vec![3]);
        s.adopt_object(&[3], obj.clone()).unwrap();
        s.save("step 3").unwrap();
        assert!(!s.completed_this_run(165), "a new run");
        // The end of a cinematic: field [6] = ffff, no current activity.
        edit_profile(&mut obj, &Command::ClearActivity, &s).unwrap();
        assert_eq!(progression::activity_record(&obj), None);
        assert_eq!(seed_completed_from(Some("164, 165,x")), vec![164, 165]);
        assert!(seed_completed_from(None).is_empty());
    }

    /// Run fg2h: the activity host's `completed TARGET HASH` line (the scripts' activity_complete)
    /// parses, names its player as the grant does, and maps the reveal's hash to 165.
    #[test]
    fn a_completed_line_names_its_player_and_activity() {
        const FG2G: &str = "e0d55e272f90000098ac2c43570fceb201000000000000d101020000000000d1f7bd728e56f51b90";
        let Command::Completed(target, hash, false) = parse_command(&format!("completed id:{FG2G} 0x6eaf0959")).unwrap() else { panic!() };
        assert_eq!(hash, 0x6EAF_0959);
        assert_eq!(target.character(), Some(0xD100_0000_0000_0201), "the profile SOID, matched by named_by");
        assert_eq!(activity_index_of(hash), Some(165));
        assert!(matches!(parse_command("completed 0xd100000000000101 0x6eaf0959").unwrap(), Command::Completed(_, 0x6EAF_0959, false)));
        assert!(matches!(parse_command("completed 0xd100000000000101 0x6e0dae89 aside").unwrap(), Command::Completed(_, 0x6E0D_AE89, true)));
        assert!(matches!(parse_command("started 0xd100000000000101 0x6eaf0959").unwrap(), Command::Started(_, 0x6EAF_0959)));
        assert!(matches!(parse_command("ended 0xd100000000000101 0x6eaf0959").unwrap(), Command::Ended(_, 0x6EAF_0959)));
        assert!(matches!(parse_command("uncompleted 0xd100000000000101 0x6e0dae89").unwrap(), Command::Uncompleted(_, 0x6E0D_AE89)));
        assert!(parse_command("uncompleted 0xd100000000000101 0x6e0dae89 aside").is_err());
        assert!(matches!(parse_command("recompleted 0xd100000000000101 0x6e0dae89").unwrap(), Command::Recompleted(_, 0x6E0D_AE89)));
        assert!(parse_command("started 0xd100000000000101 0x6eaf0959 aside").is_err(), "aside is for completed only");
        assert!(parse_command("completed 0x1").is_err());
        assert!(parse_command("completed 0x1 nothash").is_err());
        // The own player's store takes it (the identity's account and profile are its own).
        let own = Identity::from_env();
        let dir = std::env::temp_dir().join(format!("d1-completed-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let primary = Mutex::new(Store::in_memory(own, &Sources::default()));
        let (m, who) = target_store_in(&target, &primary, own, Some(&dir), true, &|_| None).unwrap();
        assert!(std::ptr::eq(m, &primary) && who.is_none());
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// Stream O2, wire 8: the hand-off line records the next activity, names the completion to
    /// write into field [6], and is in the state file the activity host reads.
    #[test]
    fn a_handoff_records_the_next_activity_and_the_completion_to_write() {
        let t = crate::tables::tables();
        let (Some(reveal), Some(tower)) = (t.activities.get(&165), t.activities.get(&0)) else {
            panic!("the activity table has 165 and 0");
        };
        assert_eq!((reveal.hash, tower.hash), (0x6EAF_0959, 0x8AE8_DA69), "cine_reveal and the Tower (the story-missions note)");
        let mut s = Store::in_memory(Identity::from_env(), &Sources::default());
        let me = s.identity().character;
        let line = format!("handoff {me:#018x} 0 from=0x6eaf0959 hash=0x8ae8da69");
        let Command::HandOff(h) = parse_command(&line).unwrap() else { panic!("not a hand-off") };
        let (record, complete) = note_handoff(&mut s, &h, true).unwrap();
        assert_eq!((record.activity, record.from, complete), (0, Some(165), Some(165)));
        assert_eq!(s.chr().next_activity.as_ref().map(|n| n.activity), Some(0));
        assert_eq!(state_json(&s)["next_activity"]["activity"], 0);
        // A profile that already shows 165 completed is not edited again.
        s.chr_mut().summary = Some(Summary { activity: Some((165, true)), ..Summary::default() });
        assert_eq!(note_handoff(&mut s, &h, true).unwrap().1, None);
        // A wrong hash for the next activity, and another player's hand-off with MP on, are refused.
        let Command::HandOff(bad) = parse_command(&format!("handoff {me:#018x} 0 hash=0x1")).unwrap() else { panic!() };
        assert!(note_handoff(&mut s, &bad, true).is_err());
        let Command::HandOff(other) = parse_command("handoff 0x1234 0").unwrap() else { panic!() };
        assert!(note_handoff(&mut s, &other, true).is_err());
        assert!(note_handoff(&mut s, &other, false).is_ok(), "single player: applied to the signed-on character");
    }

    // ── D1_CREATE_IF_NEW: a created Guardian persists ───────────────────────────────────────────

    #[test]
    fn the_created_flag_round_trips_and_an_old_record_reads_false() {
        let src = lab_sources();
        let d = tempdir("created-flag");
        let mut s = open(&d.0, &src);
        assert!(!s.chr().created && !s.any_created());
        s.mark_created().unwrap();
        assert!(Store::open(&d.0, ACCT, CHR, PROF, &src).unwrap().chr().created);
        // A record written before the field: no "created" key at all.
        let mut v: Value = serde_json::from_slice(&std::fs::read(Store::file_for(&d.0, ACCT)).unwrap()).unwrap();
        v["characters"][soid_key(CHR)].as_object_mut().unwrap().remove("created");
        let r: Record = serde_json::from_value(v).unwrap();
        assert!(!r.characters[&soid_key(CHR)].created);
        assert_eq!(r.schema, SCHEMA_VERSION);
    }

    #[test]
    fn a_created_character_survives_a_restart_and_is_not_rewritten() {
        let src = lab_sources();
        let d = tempdir("created-restart");
        let mut s = open(&d.0, &src);
        assert!(!s.any_created(), "an empty store offers creation");
        // What the 501 leaves: the created look in the profile, the mark, saved at once.
        s.chr_mut().profile = Some(vec![7; 64]);
        s.mark_created().unwrap();
        let (soid, profile) = (s.character_soid(), s.chr().profile.clone());
        drop(s);
        let s = open(&d.0, &src); // the restart
        assert!(s.any_created(), "creation is not offered again");
        assert_eq!(s.character_soid(), soid, "the same SOID is served");
        assert_eq!(s.chr().profile, profile, "the creation record is not rewritten at sign-on");
        assert_eq!(s.record.characters.len(), 1);
    }

    #[test]
    fn start_over_offers_creation_again_and_prev_does_not_resurrect() {
        let src = lab_sources();
        let d = tempdir("start-over");
        let mut s = open(&d.0, &src);
        s.chr_mut().profile = Some(vec![7; 64]);
        s.mark_created().unwrap();
        s.start_over(&src).unwrap();
        assert!(!s.any_created());
        let path = Store::file_for(&d.0, ACCT);
        for p in [path.clone(), sidecar(&path, "prev")] {
            let r: Record = serde_json::from_slice(&std::fs::read(&p).unwrap()).unwrap();
            assert!(r.characters.values().all(|c| !c.created), "{} holds no created character", p.display());
        }
        // A damaged current file falls back to `.prev`: still the cleared record.
        std::fs::write(&path, b"{ not json").unwrap();
        assert!(!open(&d.0, &src).any_created());
        assert_eq!(parse_command("start-over").unwrap(), Command::StartOver);
        assert!(parse_command("start-over now").is_err());
    }

    #[test]
    fn the_knob_decides_creation_from_the_store_and_off_changes_nothing() {
        let _env = crate::ENV_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        assert!(!create_if_new_value(None) && !create_if_new_value(Some("")) && !create_if_new_value(Some("0")));
        assert!(create_if_new_value(Some("1")));
        let src = lab_sources();
        let d = tempdir("knob");
        let m: &'static Mutex<Store> = Box::leak(Box::new(Mutex::new(open(&d.0, &src))));
        TEST_STORE.with(|t| t.set(Some(m)));
        std::env::remove_var("D1_EMPTY_ROSTER");
        crate::reset_created_state();
        // Off: the rule is the old one, whatever the record holds.
        std::env::remove_var("D1_CREATE_IF_NEW");
        assert_eq!((offers_creation(), created_soid()), (None, None));
        assert!(!crate::serves_no_characters(CHR) && crate::serves_no_characters(0));
        m.lock().unwrap().mark_created().unwrap();
        assert!(!crate::serves_no_characters(CHR) && crate::serves_no_characters(0));
        // On: the record decides.
        m.lock().unwrap().start_over(&src).unwrap();
        std::env::set_var("D1_CREATE_IF_NEW", "1");
        assert_eq!(created_soid(), Some(CHR), "the 501 returns the store's key");
        assert!(crate::serves_no_characters(CHR), "a new account is offered creation");
        mark_created();
        assert!(!crate::serves_no_characters(CHR), "a created account is not");
        assert!(m.lock().unwrap().any_created());
        // The process statics do not override the record: after start-over it is offered again.
        crate::CHARACTER_CREATED.store(true, std::sync::atomic::Ordering::Relaxed);
        m.lock().unwrap().start_over(&src).unwrap();
        crate::reset_created_state();
        assert!(crate::serves_no_characters(CHR));
        std::env::remove_var("D1_CREATE_IF_NEW");
        TEST_STORE.with(|t| t.set(None));
    }

    /// The knob on, a store open for this test: the guard keeps the env and latch to this test.
    struct KnobOn(#[allow(dead_code)] std::sync::MutexGuard<'static, ()>);
    impl KnobOn {
        fn new(m: &'static Mutex<Store>) -> KnobOn {
            let g = crate::ENV_LOCK.lock().unwrap_or_else(|e| e.into_inner());
            std::env::remove_var("D1_EMPTY_ROSTER");
            std::env::remove_var("D1_CHARACTER_SOID");
            std::env::set_var("D1_CREATE_IF_NEW", "1");
            crate::reset_created_state();
            TEST_STORE.with(|t| t.set(Some(m)));
            KnobOn(g)
        }
    }
    impl Drop for KnobOn {
        fn drop(&mut self) {
            std::env::remove_var("D1_CREATE_IF_NEW");
            crate::reset_created_state();
            TEST_STORE.with(|t| t.set(None));
        }
    }

    #[test]
    fn the_created_mark_lands_in_the_looks_save_not_before() {
        let src = lab_sources();
        let d = tempdir("race");
        let mut s = open(&d.0, &src);
        let g = s.begin_created();
        assert!(s.any_created(), "the gate reports created at the 501");
        assert!(!Store::open(&d.0, ACCT, CHR, PROF, &src).unwrap().any_created(),
                "a kill before the look's save leaves a never-created account on disk");
        // The look's save: the mark and the look in one write.
        assert_eq!(s.generation(), g);
        s.finish_created();
        s.chr_mut().profile = Some(vec![9; 16]);
        s.save("created look").unwrap();
        let r = Store::open(&d.0, ACCT, CHR, PROF, &src).unwrap();
        assert!(r.chr().created && r.chr().profile == Some(vec![9; 16]));
        // start-over between the 501 and the look: the look thread's generation no longer matches.
        let mut s = open(&d.0, &src);
        let g = s.begin_created();
        s.start_over(&src).unwrap();
        assert_ne!(s.generation(), g, "the look is discarded");
        assert!(!s.any_created(), "and the pending mark is gone");
    }

    #[test]
    fn a_record_with_progress_counts_as_created_and_a_fresh_one_does_not() {
        let src = lab_sources();
        let d = tempdir("progress");
        let mut s = open(&d.0, &src);
        assert!(!s.chr().has_progress() && !s.any_created());
        s.set_checkpoint(164, "step");
        assert!(s.any_created(), "an old record with play on it is not offered creation");
        s.start_over(&src).unwrap();
        s.set_profile(b"p", "control");
        assert!(s.any_created(), "a control edit is play");
        s.start_over(&src).unwrap();
        s.chr_mut().played = true;
        assert!(s.any_created());
        s.start_over(&src).unwrap();
        assert!(!s.any_created());
    }

    #[test]
    fn start_over_is_refused_with_the_knob_off() {
        let _env = crate::ENV_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        std::env::remove_var("D1_CREATE_IF_NEW");
        let src = lab_sources();
        let d = tempdir("refuse");
        let m: &'static Mutex<Store> = Box::leak(Box::new(Mutex::new(open(&d.0, &src))));
        m.lock().unwrap().chr_mut().created = true;
        TEST_STORE.with(|t| t.set(Some(m)));
        let r = run_command(Command::StartOver);
        TEST_STORE.with(|t| t.set(None));
        assert!(r.unwrap_err().to_string().contains("refused"));
        assert!(m.lock().unwrap().chr().created, "nothing changed");
    }

    #[test]
    fn roster_and_account_agree_in_both_states() {
        let src = lab_sources();
        let d = tempdir("agree");
        let m: &'static Mutex<Store> = Box::leak(Box::new(Mutex::new(open(&d.0, &src))));
        let _k = KnobOn::new(m);
        let (acct, prof) = (ACCT, PROF);
        // Offered: the account lists zero characters and the roster is empty, together.
        assert!(crate::serves_no_characters(CHR));
        assert_eq!(crate::build_family_body(d1_bap::QUEUEZ_FAMILY_CHARACTER, acct, CHR, ""),
                   d1_bap::queuez_family3_empty_roster_body(acct));
        assert_eq!(crate::build_family_body(d1_bap::QUEUEZ_FAMILY_ACCOUNT, acct, CHR, ""),
                   d1_bap::queuez_family4_account_only_body(acct));
        // Created: one character in both, the pinned key, exactly what the knob-off path serves.
        m.lock().unwrap().mark_created().unwrap();
        assert!(!crate::serves_no_characters(CHR));
        let created = (crate::build_family_body(d1_bap::QUEUEZ_FAMILY_CHARACTER, acct, CHR, ""),
                       crate::build_family_body(d1_bap::QUEUEZ_FAMILY_ACCOUNT, acct, CHR, ""));
        std::env::remove_var("D1_CREATE_IF_NEW");
        assert_eq!(created, (crate::build_family_body(d1_bap::QUEUEZ_FAMILY_CHARACTER, acct, CHR, ""),
                             crate::build_family_body(d1_bap::QUEUEZ_FAMILY_ACCOUNT, acct, CHR, "")));
        let _ = prof;
    }

    #[test]
    fn a_second_players_501_does_not_change_the_own_players_served_soid() {
        let src = lab_sources();
        let d = tempdir("second-player");
        let m: &'static Mutex<Store> = Box::leak(Box::new(Mutex::new(open(&d.0, &src))));
        let _k = KnobOn::new(m);
        let other = Identity { account: 0xD101_0000_0001_0001, character: 0xD101_0000_0001_0101, profile: 0xD101_0000_0001_0201 };
        crate::players::run_as(Some(other), || crate::latch_created(Some(other.character)));
        assert!(!crate::CHARACTER_CREATED.load(std::sync::atomic::Ordering::Relaxed));
        assert_eq!(crate::effective_character_soid(CHR), CHR);
        assert!(crate::serves_no_characters(CHR), "the own player is still offered creation");
        // Knob off: the latch stays process-wide, as before.
        std::env::remove_var("D1_CREATE_IF_NEW");
        crate::players::run_as(Some(other), || crate::latch_created(Some(other.character)));
        assert!(crate::CHARACTER_CREATED.load(std::sync::atomic::Ordering::Relaxed));
    }
    /// A new account's sign-on adopts the seeded profile; one that carries an activity record sets
    /// `current`, `started` and a completion, and none of that is play.
    #[test]
    fn adopting_the_seeded_profile_is_not_progress() {
        let _env = crate::ENV_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let src = lab_sources();
        let d = tempdir("adopt");
        let mut s = open(&d.0, &src);
        let mut active = profile_object();
        progression::start_activity(&mut active, 164).unwrap();
        s.set_profile(b"seed", "seed:D1_PROFILE_FILE");
        s.adopt_object(b"seed", active.clone()).unwrap();
        assert!(s.chr().current.is_some(), "the real adopt path recorded an activity in progress");
        let mut done = active;
        progression::complete_activity(&mut done, &s.curves, 164, s.rewards.0.get(&164), Some(0)).unwrap();
        s.set_profile(b"seed2", "seed:D1_PROFILE_FILE");
        s.adopt_object(b"seed2", done).unwrap();
        assert!(!s.chr().completions.is_empty());
        assert!(!s.chr().has_progress() && !s.any_created());
        s.save("signon").unwrap();
        let reopened = open(&d.0, &src);
        assert!(!reopened.any_created(), "still a new account after a restart");
        let m: &'static Mutex<Store> = Box::leak(Box::new(Mutex::new(reopened)));
        std::env::set_var("D1_CREATE_IF_NEW", "1");
        std::env::remove_var("D1_EMPTY_ROSTER");
        TEST_STORE.with(|t| t.set(Some(m)));
        let offered = offers_creation();
        TEST_STORE.with(|t| t.set(None));
        std::env::remove_var("D1_CREATE_IF_NEW");
        assert_eq!(offered, Some(true));
    }

    /// A record saved before `played` existed: the same adopted fields that are not play on a new
    /// record are play on a legacy one (that responder served the character as the player's own).
    #[test]
    fn a_record_from_before_played_with_play_counts_as_created() {
        let src = lab_sources();
        let d = tempdir("legacy");
        let mut s = open(&d.0, &src);
        let mut active = profile_object();
        progression::start_activity(&mut active, 164).unwrap();
        s.set_profile(b"seed", "seed:D1_PROFILE_FILE");
        s.adopt_object(b"seed", active).unwrap();
        s.save("signon").unwrap();
        let path = s.path().unwrap().to_path_buf();
        assert!(!open(&d.0, &src).any_created(), "a new-format record: adopted fields are not play");
        let mut v: Value = serde_json::from_slice(&std::fs::read(&path).unwrap()).unwrap();
        for c in v["characters"].as_object_mut().unwrap().values_mut() {
            c.as_object_mut().unwrap().remove("played");
        }
        std::fs::write(&path, serde_json::to_vec(&v).unwrap()).unwrap();
        assert!(open(&d.0, &src).any_created(), "a legacy record with an activity on it was played");
        // A legacy record that only ever held its seed is still a new account.
        let d2 = tempdir("legacy-fresh");
        let mut fresh = open(&d2.0, &src);
        fresh.save("seeded").unwrap();
        let p2 = fresh.path().unwrap().to_path_buf();
        let mut v2: Value = serde_json::from_slice(&std::fs::read(&p2).unwrap()).unwrap();
        for c in v2["characters"].as_object_mut().unwrap().values_mut() {
            c.as_object_mut().unwrap().remove("played");
        }
        std::fs::write(&p2, serde_json::to_vec(&v2).unwrap()).unwrap();
        assert!(!open(&d2.0, &src).any_created());
    }

    /// `played` is set after a command succeeded, never by one that was refused.
    #[test]
    fn only_a_command_that_succeeded_marks_the_store_played() {
        let src = lab_sources();
        let d = tempdir("played-after");
        let m: &'static Mutex<Store> = Box::leak(Box::new(Mutex::new(open(&d.0, &src))));
        TEST_STORE.with(|t| t.set(Some(m)));
        let refused = run_command(Command::Started(crate::rewards::remote::GrantTarget::Key(CHR), 0xDEAD_BEEF));
        let after_refused = m.lock().unwrap().chr().played;
        let ok = run_command(Command::Checkpoint(164, "step".into()));
        TEST_STORE.with(|t| t.set(None));
        assert!(refused.is_err());
        assert!(!after_refused, "a refused command is not play");
        ok.unwrap();
        assert!(m.lock().unwrap().chr().played, "a checkpoint is play");
    }

    #[test]
    fn the_no_look_mark_is_a_no_op_when_created_or_pending() {
        let src = lab_sources();
        let d = tempdir("noop");
        let mut s = open(&d.0, &src);
        let g = s.begin_created();
        let rev = s.record.revision;
        s.mark_created().unwrap();
        assert_eq!((s.generation(), s.record.revision), (g, rev), "pending: nothing saved, generation kept");
        assert!(!s.chr().created);
        s.persist_created().unwrap();
        assert!(s.chr().created);
        let rev = s.record.revision;
        s.mark_created().unwrap();
        assert_eq!(s.record.revision, rev, "already created: no save");
    }
    #[test]
    fn item_pairs_parse_the_committed_table_format() {
        let t = parse_item_pairs("# provenance
content_index	stats
4	1:0,0:0
9	-
12	28:40, 21:50
");
        assert_eq!(t.get(&4), Some(&vec![(1, 0), (0, 0)]));
        assert_eq!(t.get(&9), Some(&vec![]), "- is an empty list");
        assert_eq!(t.get(&12), Some(&vec![(28, 40), (21, 50)]));
        assert_eq!(t.len(), 3, "the header line is skipped");
    }

    #[test]
    fn the_committed_tables_give_the_definitions_values() {
        // Thousand Yard Stare (content 5263): its +0x50 list carries Optics (28) = 40.
        let stats = fixture_weapon_stats(5263).expect("Thousand Yard Stare is in weapon-base-stats.tsv");
        assert!(stats.contains(&(28, 40)), "{stats:?}");
        assert!(stats.len() <= 16);
        // Khvostov (content 3598): dyes 5:6036, 6:6037; art 2364, weapon object 19 for every class.
        assert_eq!(fixture_default_dyes(3598), Some(vec![(5, 6036), (6, 6037)]));
        assert!(art_table_loaded(), "item-art-arrangement.tsv found from the crate folder");
        for class in 0..3u8 {
            assert_eq!(art_cache().lock().unwrap().get(&(3598, class)).copied(), Some((2364, 19)), "class {class}");
        }
        assert_eq!(art_slot_cache().lock().unwrap().get(&3598).copied(), Some(6), "a primary");
    }

    #[test]
    fn only_never_written_weapon_tables_are_filled() {
        let mut peer = vec![0u8; PEER_STRUCT];
        let entry = |slot: usize| PEER_EQUIPMENT_AT + 64 * (6 + slot) + 8;
        peer[entry(0)..entry(0) + 2].copy_from_slice(&3598u16.to_le_bytes()); // Khvostov, primary
        peer[entry(1)..entry(1) + 2].copy_from_slice(&5263u16.to_le_bytes()); // Thousand Yard Stare, special
        peer[entry(2)..entry(2) + 2].copy_from_slice(&5263u16.to_le_bytes());
        // The heavy table was written before (one entry, the rest 0xFF): it stays.
        let heavy = PEER_WEAPON_TABLES[2];
        write_weapon_table(&mut peer[heavy..heavy + WEAPON_TABLE_BYTES], &[(1, 7)]);
        let heavy_before = peer[heavy..heavy + WEAPON_TABLE_BYTES].to_vec();
        assert_eq!(fill_empty_weapon_tables(&mut peer), 2);
        let special = PEER_WEAPON_TABLES[1];
        let t = &peer[special..special + WEAPON_TABLE_BYTES];
        let pairs: Vec<(u8, u32)> = t.chunks(8).filter(|e| e[0] != 0xFF).map(|e| (e[0], u32::from_le_bytes(e[4..8].try_into().unwrap()))).collect();
        assert_eq!(pairs, fixture_weapon_stats(5263).unwrap(), "the special table is the definition's list, in order");
        assert_eq!(&peer[heavy..heavy + WEAPON_TABLE_BYTES], &heavy_before[..]);
        assert_eq!(fill_empty_weapon_tables(&mut peer), 0, "filled once");
    }
    #[test]
    fn the_geared_roster_cards_weapon_tables_are_filled_from_the_committed_table() {
        if !std::env::var_os("D1_EBOOT").is_some_and(|p| Path::new(&p).exists()) {
            eprintln!("SKIP: set D1_EBOOT to the owned build 56578 executable (the codec's schemas)");
            return;
        }
        let card = std::fs::read(fixtures().join("characters/rosters-f0-geared/f0t1-d100000000000501.bin")).unwrap();
        let tag = u32::from_str_radix(&PEER_VIEW_TAG[2..], 16).unwrap();
        let mut peer = d1_rsat::decode(tag, &card).expect("native decode").object;
        // Observations of this fixture card, used as test targets: three weapons, three unwritten tables.
        for (slot, &t) in PEER_WEAPON_TABLES.iter().enumerate() {
            let e = PEER_EQUIPMENT_AT + 64 * (6 + slot) + 8;
            let content = u16::from_le_bytes([peer[e], peer[e + 1]]);
            assert!(content != 0 && content != 0xFFFF, "slot {slot} holds a weapon");
            assert!(fixture_weapon_stats(content).is_some_and(|s| !s.is_empty()), "content {content} is in the table");
            assert!(peer[t..t + WEAPON_TABLE_BYTES].iter().all(|b| *b == 0), "slot {slot} table unwritten");
        }
        assert_eq!(fill_empty_weapon_tables(&mut peer), 3);
        let special = PEER_WEAPON_TABLES[1];
        assert!(
            peer[special..special + WEAPON_TABLE_BYTES].chunks(8).any(|e| e[0] == 28 && e[4..8] != [0, 0, 0, 0]),
            "the special weapon carries Optics (28)"
        );
        let oracle = "unused: the native codec takes these";
        let served = card_with_level(oracle, "f0t1-d100000000000501.bin", &card, 1, None).unwrap().expect("re-encoded");
        let back = d1_rsat::decode(tag, &served).expect("native decode").object;
        assert_eq!(&back[special..special + WEAPON_TABLE_BYTES], &peer[special..special + WEAPON_TABLE_BYTES], "served filled");
    }

    #[test]
    fn activity_dash_clears_the_current_activity() {
        assert_eq!(parse_command("activity -").unwrap(), Command::ClearActivity);
        assert_eq!(parse_command("activity 164").unwrap(), Command::Activity(164));
    }
}

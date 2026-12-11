// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//! Vendor purchases (investment 901) applied by the server.
//!
//! A purchase names only `{u8 vendor, i16 sale, u64}` (`0x80801777`). `D1_VENDOR_SALES`
//! (`d1-oracle vendor-sales write`) says what that sale is: the item, its bucket and instanced flag,
//! and each cost with its bucket. This module keeps the account's inventory slots and the profile,
//! deducts the cost from the cost item's own bucket slot (the rule the client's price check
//! `0x26D6E0` uses), puts the item in a free slot of its bucket (a new instance when instanced), and
//! writes the new account and profile to `D1_ACCOUNT_PUSH_FILE` / `D1_PROFILE_PUSH_FILE`, where the
//! existing echo-time pushes deliver them.
//!
//! Variables: `D1_VENDOR_SALES` (enables it), `D1_VENDOR_PROFILE_OBJ` (the served profile as a
//! decoded C object, `d1-oracle object --tag 0x80801743 --decode-file … --out-obj`),
//! `D1_VENDOR_ITEM_TEMPLATE` (a decoded `0x80801732` item element), `D1_VENDOR_ACCOUNT_SLOTS`
//! (`slot:content:quantity,…`, the slots `D1_ACCOUNT_FILE` serves), `D1_ORACLE`.
//!
//! Encoding goes through `d1-oracle` (the client's own codec), as `stage_loadout` does.

use std::collections::{BTreeMap, HashMap};
use std::sync::{Mutex, OnceLock};

/// The client's bucket table (`investment_globals->vfunc[0x98]`, read live): ordinal ->
/// (first slot, slot count, scope 0 = profile / 1 = account).
pub(crate) const BUCKETS: &[(u8, u16, u16, u8)] = &[
    (0x05, 0, 20, 0), (0x01, 20, 20, 0), (0x06, 40, 3, 0), (0x07, 43, 10, 0), (0x08, 53, 10, 0),
    (0x09, 63, 10, 0), (0x0a, 73, 10, 0), (0x0b, 83, 10, 0), (0x02, 93, 10, 0), (0x03, 103, 10, 0),
    (0x04, 113, 10, 0), (0x0c, 123, 10, 0), (0x0f, 133, 10, 0), (0x0d, 143, 10, 0), (0x0e, 153, 10, 0),
    (0x11, 163, 5, 0), (0x12, 168, 1, 0), (0x10, 169, 20, 0), (0x14, 189, 20, 0), (0x15, 0, 20, 1),
    (0x16, 20, 108, 1), (0x17, 128, 72, 1), (0x18, 200, 108, 1), (0x13, 209, 1, 0), (0x19, 210, 10, 0),
    (0x1b, 220, 10, 0), (0x1c, 230, 10, 0), (0x1e, 240, 10, 0), (0x1d, 250, 12, 0), (0x1a, 262, 16, 0),
    (0x1f, 308, 1, 1), (0x20, 278, 1, 0), (0x21, 279, 1, 0), (0x22, 309, 1, 1), (0x23, 310, 1, 1),
    (0x24, 280, 10, 0), (0x25, 290, 32, 0), (0x26, 311, 1, 1), (0x27, 312, 6, 1),
];

pub(crate) const PROFILE_SLOTS: usize = 0x38;
const ACCOUNT_ENTRIES: usize = 326;

/// One sale: item content index, its bucket and instanced flag, and `(content, quantity, bucket)` costs.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Sale {
    /// The vendor's manifest hash (`DestinyVendorDefinition`), which the refund policies key on.
    pub vendor_hash: u32,
    pub item: u16,
    pub bucket: u8,
    pub instanced: bool,
    pub costs: Vec<(u16, u32, u8)>,
}

/// Parse `vendor-sales.tsv` (the bucket-column format).
pub fn parse_sales(text: &str) -> HashMap<(u8, u16), Sale> {
    let mut out = HashMap::new();
    for line in text.lines() {
        if line.starts_with('#') || line.starts_with("vendor") {
            continue;
        }
        let f: Vec<&str> = line.split('\t').collect();
        if f.len() != 7 {
            continue;
        }
        let hex = |s: &str| u8::from_str_radix(s.trim_start_matches("0x"), 16).ok();
        let (Ok(v), Ok(s), Ok(item), Some(bucket)) = (f[0].parse::<u8>(), f[1].parse::<u16>(), f[3].parse(), hex(f[4])) else {
            continue;
        };
        let costs = if f[6] == "-" {
            Vec::new()
        } else {
            f[6].split(',').filter_map(|c| {
                let p: Vec<&str> = c.split(':').collect();
                Some((p.first()?.parse().ok()?, p.get(1)?.parse().ok()?, hex(p.get(2)?)?))
            }).collect()
        };
        let vendor_hash = u32::from_str_radix(f[2].trim_start_matches("0x"), 16).unwrap_or(0);
        out.insert((v, s), Sale { vendor_hash, item, bucket, instanced: f[5] == "1", costs });
    }
    out
}

/// A profile slot's `(content index, stack quantity at +0x10)`.
pub(crate) fn profile_entry(profile: &[u8], slot: u16) -> (u16, u32) {
    let e = PROFILE_SLOTS + 32 * slot as usize;
    (u16::from_le_bytes([profile[e], profile[e + 1]]), u32::from_le_bytes(profile[e + 0x10..e + 0x14].try_into().unwrap()))
}

pub(crate) fn bucket(ordinal: u8) -> Option<(u16, u16, u8)> {
    BUCKETS.iter().find(|b| b.0 == ordinal).map(|b| (b.1, b.2, b.3))
}

struct State {
    sales: HashMap<(u8, u16), Sale>,
    account: BTreeMap<u16, (u16, u32)>,
    profile: Vec<u8>,
    template: Vec<u8>,
    next_soid: u64,
    oracle: String,
    /// Refund records sent as account field [20] (newest last, at most [`REFUND_RECORDS`]).
    refunds: Vec<RefundRecord>,
    /// Stream I: the item instance of an account entry (the vault), written at entry `+8`. The
    /// player store keeps it (`VendorCommit.slot_instances`, the record's `slot_instances`).
    account_instances: BTreeMap<u16, u64>,
}

/// Account field [20] (`0x8080174F`, 6248 bytes): a u32, then 30 records of 208 bytes
/// (`0x80801781`). The vendor refund screen (`0xA205E0`) shows the records whose type (`+0x98`, 2 bits)
/// is 2 and whose expiry (`+0xC0`) is later than the client's time (the u64 a 901 or 905 request
/// carries). Each holds the costs to give back (`+0x00`: 3-bit count, up to six `{u16 content @0, u64
/// @8, u32 quantity @0x10}` from `+0x08`) and the item (`+0xA0`, same shape). `+0xB8` (u16), `+0xBC`
/// (u32) and `+0xC8` (u64) are filled with the vendor, the sale index and the purchase time as a guess.
const REFUND_RECORDS: usize = 30;
const REFUND_FIELD_BYTES: usize = 6248;
const REFUND_RECORD_BYTES: usize = 208;

/// The records persist with the player store (`D1_STORE=1`), so they are its type.
use crate::player_store::Refund as RefundRecord;

/// The 6248-byte `0x8080174F` object for `records` (oldest first).
fn refund_object(records: &[RefundRecord]) -> Vec<u8> {
    let mut o = vec![0u8; REFUND_FIELD_BYTES];
    let records = &records[records.len().saturating_sub(REFUND_RECORDS)..];
    o[0..4].copy_from_slice(&(records.len() as u32).to_le_bytes());
    for (i, r) in records.iter().enumerate() {
        let at = 8 + REFUND_RECORD_BYTES * i;
        let costs = &r.costs[..r.costs.len().min(6)];
        o[at] = costs.len() as u8;
        for (j, (content, quantity)) in costs.iter().enumerate() {
            let c = at + 8 + 24 * j;
            o[c..c + 2].copy_from_slice(&content.to_le_bytes());
            o[c + 0x10..c + 0x14].copy_from_slice(&quantity.to_le_bytes());
        }
        o[at + 0x98] = 2;
        o[at + 0xA0..at + 0xA2].copy_from_slice(&r.item.to_le_bytes());
        o[at + 0xA8..at + 0xB0].copy_from_slice(&r.instance.to_le_bytes());
        o[at + 0xB0..at + 0xB4].copy_from_slice(&1u32.to_le_bytes());
        o[at + 0xB8..at + 0xBA].copy_from_slice(&u16::from(r.vendor).to_le_bytes());
        o[at + 0xBC..at + 0xC0].copy_from_slice(&u32::from(r.sale).to_le_bytes());
        o[at + 0xC0..at + 0xC8].copy_from_slice(&r.expires.to_le_bytes());
        o[at + 0xC8..at + 0xD0].copy_from_slice(&r.bought.to_le_bytes());
    }
    o
}

fn state() -> &'static Mutex<Option<State>> {
    static S: OnceLock<Mutex<Option<State>>> = OnceLock::new();
    S.get_or_init(|| Mutex::new(load().map_err(|e| tracing::warn!("      vendor purchases off: {e}")).ok()))
}

/// The first item instance a purchase mints, when the player store has no later one.
const FIRST_PURCHASE_SOID: u64 = crate::player_store::FIRST_ITEM_SOID;

fn load() -> anyhow::Result<State> {
    let sales_path = std::env::var("D1_VENDOR_SALES")?;
    let sales = parse_sales(&std::fs::read_to_string(&sales_path)?);
    let template = std::fs::read(std::env::var("D1_VENDOR_ITEM_TEMPLATE")?)?;
    // With the player store on, start from what it kept (the profile and account as last served,
    // the next instance, the refund records). Its first boot gives the knobs' values, as without it.
    let seed = crate::player_store::vendor_seed();
    let profile = match seed.as_ref().and_then(|s| s.profile.clone()) {
        Some(p) => p,
        None => std::fs::read(std::env::var("D1_VENDOR_PROFILE_OBJ")?)?,
    };
    let account = match &seed {
        Some(s) => s.slots.clone(),
        None => crate::player_store::parse_account_slots(&std::env::var("D1_VENDOR_ACCOUNT_SLOTS").unwrap_or_default()),
    };
    let next_soid = seed.as_ref().and_then(|s| s.next_item_soid).unwrap_or(FIRST_PURCHASE_SOID);
    let account_instances = seed.as_ref().map(|s| s.slot_instances.clone()).unwrap_or_default();
    let refunds = seed.map(|s| s.refunds).unwrap_or_default();
    let oracle = oracle_path();
    tracing::warn!("      vendor purchases on: {} sales from {sales_path}, account {account:?}", sales.len());
    Ok(State { sales, account, profile, template, next_soid, oracle, refunds, account_instances })
}

/// `D1_ORACLE`, the client's codec.
pub(crate) fn oracle_path() -> String {
    std::env::var("D1_ORACLE").unwrap_or_else(|_| "d1-server/target/release/d1-oracle".into())
}

/// A scratch-file name no other caller uses at the same time.
pub(crate) fn unique_name(prefix: &str) -> String {
    static N: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
    format!("{prefix}-{}-{}", std::process::id(), N.fetch_add(1, std::sync::atomic::Ordering::SeqCst))
}

/// The client's codec in process (`d1-rsat`, schemas read from the owned eboot once), unless
/// `D1_RSAT_NATIVE=0`. User report, run agr30 (7 Nov): "Contacting Destiny Servers" now and then.
/// Each `d1-oracle` start took 2.2 s (loading the eboot under Unicorn), and a loot pickup ran three
/// (7 s with the client's request unanswered). Natively a decode or encode takes milliseconds. A
/// schema the native walk does not cover, or a native failure, goes to the oracle as before.
fn native_codec() -> bool {
    std::env::var("D1_RSAT_NATIVE").map(|v| v.trim() != "0").unwrap_or(true)
}

fn tag_u32(tag: &str) -> Option<u32> {
    u32::from_str_radix(tag.trim_start_matches("0x").trim_start_matches("0X"), 16).ok()
}

fn native_fallback(what: &str, tag: &str, e: &d1_rsat::RsatError) {
    static SEEN: std::sync::Mutex<Vec<String>> = std::sync::Mutex::new(Vec::new());
    let key = format!("{what} {tag}");
    if let Ok(mut seen) = SEEN.lock() {
        if !seen.contains(&key) {
            tracing::warn!("      ⚠ native codec: {what} {tag} goes to the oracle: {e}");
            seen.push(key);
        }
    }
}

/// Decode a client-encoded payload into its C object (`d1-oracle object --decode-file ... --out-obj`).
pub(crate) fn decode_object(oracle: &str, tag: &str, payload: &[u8], name: &str) -> anyhow::Result<Vec<u8>> {
    if native_codec() {
        if let Some(t) = tag_u32(tag) {
            match d1_rsat::decode(t, payload) {
                Ok(d) => return Ok(d.object),
                Err(e) => native_fallback("decode", tag, &e),
            }
        }
    }
    let dir = std::env::temp_dir().join("d1-vendor");
    std::fs::create_dir_all(&dir)?;
    let name = unique_name(name);
    let src = dir.join(format!("{name}.bin"));
    let obj = dir.join(format!("{name}.obj"));
    std::fs::write(&src, payload)?;
    let _ = std::fs::remove_file(&obj);
    crate::oracle_proc::Command::new(oracle).args(["object", "--tag", tag, "--decode-file"]).arg(&src)
        .arg("--out-obj").arg(&obj).output()?;
    let o = std::fs::read(&obj).map_err(|e| anyhow::anyhow!("{tag}: the client's codec wrote no object: {e}"));
    let _ = std::fs::remove_file(&src);
    let _ = std::fs::remove_file(&obj);
    o
}

/// Run `d1-oracle object --tag TAG --obj-file …`; returns the payload and its bit count.
pub(crate) fn encode(oracle: &str, tag: &str, obj: &[u8], name: &str) -> anyhow::Result<(Vec<u8>, usize)> {
    if native_codec() {
        if let Some(t) = tag_u32(tag) {
            match d1_rsat::encode(t, obj) {
                Ok(e) => return Ok((e.payload, e.bits as usize)),
                Err(e) => native_fallback("encode", tag, &e),
            }
        }
    }
    let dir = std::env::temp_dir().join("d1-vendor");
    std::fs::create_dir_all(&dir)?;
    let src = dir.join(format!("{name}.obj"));
    let out = dir.join(format!("{name}.bin"));
    std::fs::write(&src, obj)?;
    let _ = std::fs::remove_file(&out);
    let o = crate::oracle_proc::Command::new(oracle)
        .args(["object", "--tag", tag, "--obj-file"]).arg(&src).arg("--out").arg(&out).output()?;
    let text = String::from_utf8_lossy(&o.stdout);
    if !text.contains("IDENTICAL") {
        anyhow::bail!("{name}: the client's codec refused it: {}", text.lines().last().unwrap_or(""));
    }
    let bits = text.split("/ ").nth(1).and_then(|t| t.split(' ').next()).and_then(|n| n.parse().ok())
        .ok_or_else(|| anyhow::anyhow!("{name}: no bit count in the oracle's output"))?;
    Ok((std::fs::read(&out)?, bits))
}

/// Decode the 901 request with the client's codec: (vendor, sale, the client's time stamp at +8).
fn decode_request(oracle: &str, req: &[u8]) -> anyhow::Result<(u8, u16, u64)> {
    let hex: String = req.iter().map(|b| format!("{b:02x}")).collect();
    let o = crate::oracle_proc::Command::new(oracle).args(["object", "--tag", "0x80801777", "--decode", &hex]).output()?;
    let text = String::from_utf8_lossy(&o.stdout);
    let w0 = text.lines().find_map(|l| {
        let l = l.trim();
        l.strip_prefix("+0x0000").map(|v| u64::from_str_radix(v.trim().trim_start_matches("0x"), 16))
    });
    let w0 = match w0 {
        Some(Ok(w)) => w,
        _ => 0, // all-zero object: vendor 0, sale 0
    };
    let stamp = text.lines().find_map(|l| {
        l.trim().strip_prefix("+0x0008").and_then(|v| u64::from_str_radix(v.trim().trim_start_matches("0x"), 16).ok())
    }).unwrap_or(0);
    Ok(((w0 & 0xFF) as u8, ((w0 >> 16) & 0xFFFF) as u16, stamp))
}

/// A 903 `vendor_sell_item` request (`0x80801734`, 32 bytes): an item reference `{bool @0, u64 @8,
/// i16 @0x10}`, then `i32 @0x18` and `u8 @0x1C`. The offsets are the client codec's (a round trip of
/// every field is identical, 121 bits). The client's builder (`0x27F7D0`, called from the vendor
/// screen's action `0xA29D30` through `0x552FC0`) sets: the bool = the item has an instance, the u64 =
/// that instance, the i16 = the content index (-1 when instanced), the u8 = the vendor (the same
/// screen field 901's vendor comes from), and the i32 = the screen's `+0x6C`, likely the quantity. No
/// run has sent one yet.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct SellRequest {
    pub instanced: bool,
    pub instance: u64,
    pub content: i16,
    pub quantity: i32,
    pub vendor: u8,
}

/// Read a decoded 903 object.
pub fn sell_request(obj: &[u8]) -> Option<SellRequest> {
    if obj.len() < 0x1D {
        return None;
    }
    Some(SellRequest {
        instanced: obj[0] != 0,
        instance: u64::from_le_bytes(obj[8..16].try_into().ok()?),
        content: i16::from_le_bytes([obj[0x10], obj[0x11]]),
        quantity: i32::from_le_bytes(obj[0x18..0x1C].try_into().ok()?),
        vendor: obj[0x1C],
    })
}

/// Decode a 903 request body with the client's codec and log its fields (no state change yet).
pub fn on_sell(req: Vec<u8>) {
    let oracle = std::env::var("D1_ORACLE").unwrap_or_else(|_| "d1-server/target/release/d1-oracle".into());
    spawn_as_player(move || {
        let decoded = (|| -> anyhow::Result<SellRequest> {
            let dir = std::env::temp_dir().join("d1-vendor");
            std::fs::create_dir_all(&dir)?;
            let src = dir.join("sell-request.bin");
            let obj = dir.join("sell-request.obj");
            std::fs::write(&src, &req)?;
            let _ = std::fs::remove_file(&obj);
            crate::oracle_proc::Command::new(&oracle)
                .args(["object", "--tag", "0x80801734", "--decode-file"]).arg(&src)
                .arg("--out-obj").arg(&obj).output()?;
            sell_request(&std::fs::read(&obj)?).ok_or_else(|| anyhow::anyhow!("short object"))
        })();
        match decoded {
            Ok(s) => tracing::warn!("      ⭐ VENDOR SELL (903) decoded: {s:?} (not applied: the fields are unconfirmed)"),
            Err(e) => tracing::warn!("      ⛔ vendor sell (903) not decoded: {e}"),
        }
    });
}

/// The investment codec's bitstream, read most significant bit first. Integers the schema marks
/// signed (and the "u8" of 903) are written biased, with their top bit flipped. Worked out from 903's
/// round trip: `{1, 0x1122334455667788, 0x348}, 0x55667, 6` encodes to
/// `889119a22ab33bc441a44002ab33c300`, where bits 65, 81 and 113 (the top bits of the i16, i32 and u8)
/// are set.
struct Bits<'a> {
    data: &'a [u8],
    at: usize,
}

impl Bits<'_> {
    fn take(&mut self, width: usize) -> Option<u64> {
        let mut v = 0u64;
        for _ in 0..width {
            let byte = *self.data.get(self.at / 8)?;
            v = (v << 1) | u64::from((byte >> (7 - self.at % 8)) & 1);
            self.at += 1;
        }
        Some(v)
    }

    fn biased(&mut self, width: usize) -> Option<i64> {
        let v = self.take(width)? ^ (1 << (width - 1));
        Some(((v << (64 - width)) as i64) >> (64 - width))
    }
}

/// A 905 `vendor_refund_item` request. The client's builder (`0x27F6F0`, through `0x552F60` from
/// the vendor screen's action 2) writes the same item reference as 903 (`{bool @0, u64 @8, i16
/// @0x10}`) and a u64 at `+0x18` from `0x265100(...)`, the same value 901 sends as its u64 (`0xB11`
/// in run sense69's purchase). The vendor refund screen (`0xA205E0`) compares that value with each
/// refund record's expiry (`+0x5B18`), so it is most likely the client's current time.
/// Decoded from the bitstream directly, since its schema tag isn't known yet.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct RefundRequest {
    pub instanced: bool,
    pub instance: u64,
    pub content: i16,
    pub stamp: u64,
}

pub fn refund_request(req: &[u8]) -> Option<RefundRequest> {
    let mut b = Bits { data: req, at: 0 };
    Some(RefundRequest {
        instanced: b.take(1)? != 0,
        instance: b.take(64)?,
        content: b.biased(16)? as i16,
        stamp: b.take(64)?,
    })
}

/// Log a 905 request's fields (no state change yet).
pub fn on_refund(req: &[u8]) {
    match refund_request(req) {
        Some(r) => tracing::warn!("      ⭐ VENDOR REFUND (905) decoded: {r:?} (not applied yet)"),
        None => tracing::warn!("      ⛔ vendor refund (905): {} bytes is too short to decode", req.len()),
    }
}

/// Apply one purchase to the state. Returns (description, new account slots changed, item sidecar).
fn apply(st: &mut State, vendor: u8, sale_index: u16) -> anyhow::Result<(String, Option<(u64, Vec<u8>)>)> {
    let sale = st.sales.get(&(vendor, sale_index)).cloned()
        .ok_or_else(|| anyhow::anyhow!("vendor {vendor} has no sale {sale_index} in D1_VENDOR_SALES"))?;
    // Costs: from the slots of the cost item's own bucket, where the client's price check
    // (0x26D6E0) sums them: the stack quantity at +0x10 of every slot holding that content index.
    let mut account = st.account.clone();
    let mut profile = st.profile.clone();
    for (ci, q, b) in &sale.costs {
        let (first, n, scope) = bucket(*b).ok_or_else(|| anyhow::anyhow!("unknown bucket {b:#x}"))?;
        let slots: Vec<u16> = (first..first + n).filter(|s| if scope == 1 {
            account.get(s).map(|e| e.0) == Some(*ci)
        } else {
            profile_entry(&profile, *s).0 == *ci
        }).collect();
        let quantity = |s: u16, a: &BTreeMap<u16, (u16, u32)>, p: &[u8]| if scope == 1 { a[&s].1 } else { profile_entry(p, s).1 };
        let have: u64 = slots.iter().map(|s| quantity(*s, &account, &profile) as u64).sum();
        anyhow::ensure!(have >= *q as u64, "{ci} (bucket {b:#x}): {have} < price {q}");
        let mut owed = *q;
        for s in slots {
            if owed == 0 {
                break;
            }
            let take = owed.min(quantity(s, &account, &profile));
            owed -= take;
            if scope == 1 {
                let e = account.get_mut(&s).unwrap();
                e.1 -= take;
            } else {
                let left = profile_entry(&profile, s).1 - take;
                let e = PROFILE_SLOTS + 32 * s as usize;
                if left == 0 {
                    profile[e..e + 2].copy_from_slice(&[0xFF, 0xFF]);
                    profile[e + 8..e + 16].fill(0);
                }
                profile[e + 0x10..e + 0x14].copy_from_slice(&left.to_le_bytes());
            }
        }
    }
    // The item: a free slot of its own bucket.
    let (first, n, scope) = bucket(sale.bucket).ok_or_else(|| anyhow::anyhow!("unknown bucket {:#x}", sale.bucket))?;
    let mut sidecar = None;
    let mut next_soid = st.next_soid;
    if scope == 0 {
        let slot = (first..first + n).find(|s| profile_entry(&profile, *s).0 == 0xFFFF)
            .ok_or_else(|| anyhow::anyhow!("bucket {:#x} is full", sale.bucket))?;
        let e = PROFILE_SLOTS + 32 * slot as usize;
        let mut soid = 0u64;
        if sale.instanced {
            soid = next_soid;
            next_soid += 1;
            let mut item = st.template.clone();
            item[0..8].copy_from_slice(&soid.to_le_bytes());
            item[0x24..0x26].copy_from_slice(&sale.item.to_le_bytes());
            sidecar = Some((soid, encode(&st.oracle, "0x80801732", &item, "item")?.0));
        }
        profile[e..e + 2].copy_from_slice(&sale.item.to_le_bytes());
        profile[e + 8..e + 16].copy_from_slice(&soid.to_le_bytes());
        profile[e + 0x10..e + 0x14].copy_from_slice(&1u32.to_le_bytes());
    } else {
        let slot = (first..first + n).find(|s| !account.contains_key(s) || account[s].0 == sale.item)
            .ok_or_else(|| anyhow::anyhow!("account bucket {:#x} is full", sale.bucket))?;
        let have = account.get(&slot).map(|e| e.1).unwrap_or(0);
        account.insert(slot, (sale.item, have + 1));
    }
    st.account = account;
    st.profile = profile;
    st.next_soid = next_soid;
    Ok((format!("vendor {vendor} sale {sale_index}: item {} -> bucket {:#x}; costs {:?}", sale.item, sale.bucket, sale.costs), sidecar))
}

/// ⭐ Integration review findings 3, 14 and 25: with the player store on, the store is the one
/// source of truth for the current profile, wallet, refund records and next item SOID. Every vendor
/// op starts from it (a grant, an XP push or a completion may have changed it since this state's
/// last publish), so an op never publishes a profile that lacks them, and an instance SOID the
/// rewards minted is never minted again. The store's profile object is used when it is decoded.
fn sync_from_store(st: &mut State) -> anyhow::Result<()> {
    let Some((object, payload, slots, instances, next, refunds)) = crate::player_store::view(|s| {
        let a = &s.record.account;
        (s.chr().profile_object.clone(), s.chr().profile.clone(), a.slots.clone(), a.slot_instances.clone(), a.next_item_soid, a.refunds.clone())
    }) else {
        anyhow::ensure!(
            !crate::players::current_is_other(),
            "another player's op, and the player store is off (D1_MP=1 serves each player's vendor ops from their own record)"
        );
        return Ok(());
    };
    // Stream O3: another player's op must start from their own profile, never from the state's
    // last one (the responder's own player's): decode their served profile when the store has
    // no object yet.
    let object = match object {
        None if crate::players::current_is_other() => Some(
            crate::player_store::vendor_seed()
                .and_then(|v| v.profile)
                .ok_or_else(|| anyhow::anyhow!("this player's profile is not decoded yet"))?,
        ),
        // A profile just delivered (a grant) is decoded in the background; an op now must not
        // start from the state's older profile, so decode the store's current one here.
        None => match payload {
            Some(p) => Some(decode_object(&st.oracle, "0x80801743", &p, "sync-profile")?),
            None => None,
        },
        o => o,
    };
    if let Some(o) = object.filter(|o| o.len() == st.profile.len()) {
        st.profile = o;
    }
    st.account = slots;
    st.account_instances = instances;
    if let Some(n) = next {
        st.next_soid = st.next_soid.max(n);
    }
    st.refunds = refunds;
    Ok(())
}

/// Stream O3: run `f` on a thread as the current player (the connection's own under `D1_MP=1`,
/// `players.rs`), so the op reads, edits and pushes that player's record.
fn spawn_as_player(f: impl FnOnce() + Send + 'static) {
    let who = crate::players::current();
    std::thread::spawn(move || crate::players::run_as(who, f));
}

/// Encode the account (only the intended fields, plus the inventory) and write both push files,
/// then write the change through to the player store (when on): `what` is the change, `removed` a
/// destroyed instance.
fn publish(st: &State, sidecar: Option<(u64, Vec<u8>)>, what: &str, removed: Option<u64>) -> anyhow::Result<()> {
    let account = account_payload(&st.oracle, &st.account, &st.account_instances, &st.refunds)?;
    // D1_LIGHT_FROM_GEAR: the pushed profile carries no stat override (Light follows the gear).
    let mut object = st.profile.clone();
    if crate::player_store::light_from_gear() {
        crate::player_store::clear_stat_override(&mut object);
    }
    let (profile, _) = encode(&st.oracle, "0x80801743", &object, "profile")?;
    // Stream O3: the player's own push files (player_store::player_file).
    if let Some(p) = crate::player_store::account_push_file() {
        // An equip changes no account field: an account equal to the last one pushed is not sent
        // again (it cost a codec run and a push per swap).
        static LAST: Mutex<Option<Vec<u8>>> = Mutex::new(None);
        let mut last = LAST.lock().map_err(|_| anyhow::anyhow!("poisoned"))?;
        if last.as_deref() != Some(account.as_slice()) {
            crate::player_store::write_push_file(&p, &account)?;
            *last = Some(account.clone());
        }
    }
    if let Some(p) = crate::player_store::profile_push_file() {
        // One profile push at a time: a store push not yet delivered is not overwritten
        // (integration review, finding 3).
        crate::player_store::wait_for_push_taken();
        if let Some((soid, element)) = &sidecar {
            std::fs::write(p.with_extension("item"), element)?;
            std::fs::write(p.with_extension("soid"), format!("{soid:#x}"))?;
        }
        crate::player_store::write_push_file(&p, &profile)?;
    }
    crate::player_store::note_vendor(crate::player_store::VendorCommit {
        profile_payload: profile,
        profile_object: st.profile.clone(),
        account_payload: account,
        slots: st.account.clone(),
        slot_instances: st.account_instances.clone(),
        next_item_soid: st.next_soid,
        refunds: st.refunds.clone(),
        added: sidecar,
        removed,
        what: what.to_string(),
    });
    Ok(())
}

/// The account object's inventory (`0x80800FE6`, field [6]) for `slots` and their instances: every
/// entry empty (`0xFFFF`) but the slots that hold something.
pub(crate) fn account_inventory(slots: &BTreeMap<u16, (u16, u32)>, instances: &BTreeMap<u16, u64>) -> Vec<u8> {
    let mut inv = vec![0u8; 10_440];
    for s in 0..ACCOUNT_ENTRIES {
        inv[8 + 32 * s..8 + 32 * s + 2].copy_from_slice(&[0xFF, 0xFF]);
    }
    for (slot, (ci, q)) in slots {
        let e = 8 + 32 * *slot as usize;
        if e + 0x14 > inv.len() {
            continue;
        }
        inv[e..e + 2].copy_from_slice(&ci.to_le_bytes());
        inv[e + 0x10..e + 0x14].copy_from_slice(&q.to_le_bytes());
        if let Some(i) = instances.get(slot) {
            inv[e + 8..e + 16].copy_from_slice(&i.to_le_bytes());
        }
    }
    inv
}

/// ⭐ The account push for a wallet: the inventory (field [6]) and the refund records (field [20])
/// encoded with the client's codec, in the account RSAT a purchase pushes. The vendor state's
/// [`publish`] and the player store's own account push (`player_store::push_account`, stream O2:
/// the store on, the vendor state off) both build it here.
pub(crate) fn account_payload(oracle: &str, slots: &BTreeMap<u16, (u16, u32)>, instances: &BTreeMap<u16, u64>, refunds: &[RefundRecord]) -> anyhow::Result<Vec<u8>> {
    // The same wallet encodes to the same payload: keep the last one (a codec run is seconds).
    static LAST: Mutex<Option<(String, Vec<u8>)>> = Mutex::new(None);
    let key = format!("{slots:?}|{instances:?}|{refunds:?}");
    if let Some((k, payload)) = LAST.lock().map_err(|_| anyhow::anyhow!("poisoned"))?.as_ref() {
        if *k == key {
            return Ok(payload.clone());
        }
    }
    let payload = account_payload_uncached(oracle, slots, instances, refunds)?;
    *LAST.lock().map_err(|_| anyhow::anyhow!("poisoned"))? = Some((key, payload.clone()));
    Ok(payload)
}

fn account_payload_uncached(oracle: &str, slots: &BTreeMap<u16, (u16, u32)>, instances: &BTreeMap<u16, u64>, refunds: &[RefundRecord]) -> anyhow::Result<Vec<u8>> {
    let (bits, n) = encode(oracle, "0x80800fe6", &account_inventory(slots, instances), &unique_name("account-inventory"))?;
    let acct = crate::env_soid("D1_ACCOUNT_SOID", 0xD100_0000_0000_0001);
    let chr = crate::env_soid("D1_CHARACTER_SOID", 0xD100_0000_0000_0101);
    let prof = crate::env_soid("D1_PROFILE_SOID", 0xD100_0000_0000_0201);
    let refunds = if refunds.is_empty() {
        None
    } else {
        Some(encode(oracle, "0x8080174f", &refund_object(refunds), &unique_name("account-refunds"))?)
    };
    let mut fields: Vec<(u32, &[u8], usize)> = vec![(6, &bits, n)];
    if let Some((rb, rn)) = &refunds {
        fields.push((20, rb, *rn));
    }
    Ok(d1_bap::account_rsat_with_fields(acct, &[chr], prof, &fields))
}

/// Whether the vendor state is on (`D1_VENDOR_SALES` and its inputs loaded).
pub fn active() -> bool {
    state().lock().map(|s| s.is_some()).unwrap_or(false)
}

/// The profile object the vendor state serves (None when it is off).
pub fn current_profile() -> Option<Vec<u8>> {
    state().lock().ok()?.as_ref().map(|s| s.profile.clone())
}

/// Keep the purchase state's profile equal to the profile the client last received: decode each
/// pushed profile payload (`D1_PROFILE_PUSH_FILE`, e.g. the post-mission completion) with the client's
/// codec and adopt it, so `D1_VENDOR_PROFILE_OBJ` only has to match the profile served at boot.
pub fn note_profile_pushed(payload: Vec<u8>) {
    if state().lock().map(|s| s.is_none()).unwrap_or(true) {
        return;
    }
    spawn_as_player(move || {
        let Ok(mut guard) = state().lock() else { return };
        let Some(st) = guard.as_mut() else { return };
        let decoded = (|| -> anyhow::Result<Vec<u8>> {
            let o = decode_object(&st.oracle, "0x80801743", &payload, "pushed-profile")?;
            anyhow::ensure!(o.len() == st.profile.len(), "decoded {} bytes, expected {}", o.len(), st.profile.len());
            Ok(o)
        })();
        match decoded {
            Ok(o) => {
                st.profile = o;
                tracing::warn!("      vendor purchases: profile state follows the pushed profile");
            }
            Err(e) => tracing::warn!("      ⛔ vendor purchases: could not adopt the pushed profile: {e}"),
        }
    });
}

/// The player store's wallet changed outside a vendor request (a reward grant from the activity
/// host, `player_store::run_grant`): take its slots and vault instances, its edited profile object
/// (stacks and items a grant put in character buckets, stream O2) and the new instances' decoded
/// elements, and publish the account and profile the way a purchase does, so the client receives
/// them and the next purchase starts from them. Each instance goes out as its own push (a push
/// carries one item, `D1_PROFILE_PUSH_FILE`'s `.item` / `.soid`), the next once the client took the
/// last. Returns false when the vendor state is off (`D1_VENDOR_SALES` unset): the caller pushes
/// through the player store instead (`player_store::push_account`).
pub fn adopt_store_state(slots: BTreeMap<u16, (u16, u32)>, instances: BTreeMap<u16, u64>, profile: Option<Vec<u8>>, items: Vec<(u64, Vec<u8>)>, what: &str) -> bool {
    let Ok(mut guard) = state().lock() else { return false };
    let Some(st) = guard.as_mut() else {
        return false;
    };
    // Stream O3: start from this player's own record (a grant for another player runs as them),
    // so an unchanged profile is theirs, not the state's last one.
    if let Err(e) = sync_from_store(st) {
        tracing::warn!("      ⛔ {what}: {e:#}; the store pushes instead");
        return false;
    }
    st.account = slots;
    st.account_instances = instances;
    if let Some(p) = profile.filter(|p| p.len() == st.profile.len()) {
        st.profile = p;
    }
    if let Some(max) = items.iter().map(|(soid, _)| *soid + 1).max() {
        st.next_soid = st.next_soid.max(max);
    }
    let mut sidecars: Vec<Option<(u64, Vec<u8>)>> = Vec::new();
    for (soid, element) in items {
        match encode(&st.oracle, "0x80801732", &element, &unique_name("grant-item")) {
            Ok((e, _)) => sidecars.push(Some((soid, e))),
            Err(e) => tracing::warn!("      ⛔ {what}: item {soid:#x} did not encode ({e:#}); it reaches the client with the next profile only"),
        }
    }
    if sidecars.is_empty() {
        sidecars.push(None);
    }
    for (i, sidecar) in sidecars.into_iter().enumerate() {
        if i > 0 {
            crate::player_store::wait_for_push_taken();
        }
        let soid = sidecar.as_ref().map(|s| s.0);
        match publish(st, sidecar, what, None) {
            Ok(()) => tracing::warn!("      ⭐ {what}: account and profile pushed{}", soid.map(|s| format!(" with item {s:#x}")).unwrap_or_default()),
            Err(e) => tracing::warn!("      ⛔ {what}: the push failed: {e:#}"),
        }
    }
    true
}

/// Handle a 901 request body off the conversation's task: the oracle calls take seconds.
pub fn on_buy(req: Vec<u8>) {
    if state().lock().map(|s| s.is_none()).unwrap_or(true) {
        return;
    }
    spawn_as_player(move || {
        let mut guard = match state().lock() {
            Ok(g) => g,
            Err(_) => return,
        };
        let Some(st) = guard.as_mut() else { return };
        if let Err(e) = sync_from_store(st) {
            tracing::warn!("      ⛔ vendor op NOT applied: {e:#}");
            return;
        }
        let result = (|| -> anyhow::Result<String> {
            let (vendor, sale, stamp) = decode_request(&st.oracle, &req)?;
            // ⭐ Stream I (D1_SOCIAL=1): the manifest's rules, decodes, bounties and Armsday.
            if crate::social_hooks::enabled() {
                return social_buy(st, vendor, sale, stamp);
            }
            let (what, sidecar) = apply(st, vendor, sale)?;
            // The refund record the client's refund screen needs (account field [20]).
            let s = &st.sales[&(vendor, sale)];
            let window = refund_window_for_item(s.vendor_hash, Some(s.item));
            let note = match window {
                Some(window) => {
                    st.refunds.push(RefundRecord {
                        vendor, sale, item: s.item, instance: sidecar.as_ref().map(|x| x.0).unwrap_or(0),
                        costs: s.costs.iter().map(|&(content, quantity, _)| (content, quantity)).collect(),
                        bought: stamp, expires: stamp.saturating_add(window),
                    });
                    format!("refund record until {:#x} (bought at {stamp:#x})", stamp.saturating_add(window))
                }
                None => format!("vendor {:#x} refunds nothing (refund-policies.tsv): no refund record", s.vendor_hash),
            };
            publish(st, sidecar, &format!("purchase: {what}"), None)?;
            Ok(format!("{what}; {note}"))
        })();
        match result {
            Ok(what) => tracing::warn!("      ⭐⭐ VENDOR PURCHASE APPLIED: {what}; pushes written"),
            Err(e) => tracing::warn!("      ⛔ vendor purchase NOT applied: {e}"),
        }
    });
}

/// How long a purchase from `vendor_hash` can be returned (seconds of the 901's clock), or None.
/// `D1_REFUND_WINDOW` (seconds) sets its length (finding 15: not which purchases). With the player store on
/// (`D1_STORE=1`), D1's rule from the manifest: Eververse and its Silver Dust store only, 15 minutes
/// (progression::RefundPolicies). With it off, every purchase gets 1,800, as the lab has run since
/// #167, so the lab's behaviour is unchanged.
fn refund_window(vendor_hash: u32) -> Option<u64> {
    refund_window_for_item(vendor_hash, None)
}

fn refund_window_for_item(vendor_hash: u32, content: Option<u16>) -> Option<u64> {
    let forced = std::env::var("D1_REFUND_WINDOW").ok().and_then(|v| v.parse().ok());
    let store = crate::player_store::enabled().then(crate::progression::RefundPolicies::load);
    refund_window_for_item_with(vendor_hash, content, forced, store.as_ref())
}

/// [`refund_window_for_item`] without the environment.
///
/// Integration review, finding 15: `D1_REFUND_WINDOW` is the window's **length**, and which
/// purchases are refundable is the game's rule, the same with `D1_SOCIAL` on and off. With the
/// store on that rule is the manifest's refund policy (Eververse and its Silver Dust store, per
/// item), and a purchase it does not refund gets no record whatever the knob says, as the social
/// path (`vendors::purchase::buy`, which keeps a receipt only for a refundable rule) always did.
/// With the store off there is no policy and every purchase is refundable, as the lab has run
/// since #167 (1,800 s, or the knob's).
fn refund_window_for_item_with(vendor_hash: u32, content: Option<u16>, forced: Option<u64>, policies: Option<&crate::progression::RefundPolicies>) -> Option<u64> {
    let policy = match (policies, content) {
        (Some(p), Some(ci)) => Some(p.window_secs(vendor_hash, Some(crate::content::item_hash(ci)?))),
        (Some(p), None) => Some(p.window_secs(vendor_hash, None)),
        (None, _) => None,
    };
    match (policy, forced) {
        (Some(None), _) => None,
        (_, Some(w)) => Some(w),
        (Some(w), None) => w,
        (None, None) => Some(1800),
    }
}

/// The refund window of one sale: its vendor's policy, narrowed to the sold item when the store
/// is on (`refund_window_for_item`). An unknown sale has its vendor's (none) window.
fn sale_refund_window(sale: Option<&Sale>) -> Option<u64> {
    match sale {
        Some(s) => refund_window_for_item(s.vendor_hash, Some(s.item)),
        None => refund_window(0),
    }
}

/// [`refund_window`] without the environment: `policies` is Some when the store is on.
#[cfg(test)]
fn refund_window_with(vendor_hash: u32, forced: Option<u64>, policies: Option<&crate::progression::RefundPolicies>) -> Option<u64> {
    refund_window_for_item_with(vendor_hash, None, forced, policies)
}

/// The profile's equipped item SOIDs: 20 x u64 at +0x2B80 (`d1-oracle profile layout`).
const EQUIPPED: usize = 0x2B80;

/// The equipped-array index of a bucket, read from the geared fixture (each equipped instance's
/// inventory slot gives its bucket): subclass, the five armour pieces, the three weapons, the vehicle
/// and the ghost. The emblem bucket (0x19) is index 12: the build's item-art-arrangement table gives
/// the emblem (content 1512) equip slot 12, "character+0x2B80+slot*8" (capture-rig item-art-arrangement
/// header), and the client's emblem reader takes equipment slot 12 (d1-oracle `EMBLEM_SLOT`). Other
/// buckets are not known yet.
pub(crate) fn equipped_index(ordinal: u8) -> Option<usize> {
    Some(match ordinal {
        0x06 => 0,
        0x07..=0x0B => 1 + (ordinal - 0x07) as usize,
        0x02..=0x04 => 6 + (ordinal - 0x02) as usize,
        0x0D => 10,
        0x0E => 11,
        // The items' own definitions name these (the `equip_slot` column of `d1-oracle
        // art-arrangement write`, which is also the peer card's equipment entry): every ship
        // tested reads 9, emblem 12, shader 13, emote 14, horn 15, artifact 16 (13 Nov, 56578).
        0x0C => 9,
        0x19 => 12,
        0x1B => 13,
        0x1C => 14,
        0x1E => 15,
        0x24 => 16,
        _ => return None,
    })
}

/// Apply a 403 `inventory_equip_item`: point the equipped entry of the item's bucket at it.
fn apply_equip(profile: &mut [u8], instance: u64) -> anyhow::Result<String> {
    let slot = (0..340u16).find(|s| {
        let e = PROFILE_SLOTS + 32 * *s as usize;
        u64::from_le_bytes(profile[e + 8..e + 16].try_into().unwrap()) == instance
    }).ok_or_else(|| anyhow::anyhow!("instance {instance:#x} is in no profile slot"))?;
    let ordinal = BUCKETS.iter().find(|b| b.3 == 0 && b.1 <= slot && slot < b.1 + b.2).map(|b| b.0)
        .ok_or_else(|| anyhow::anyhow!("slot {slot} is in no character bucket"))?;
    let index = equipped_index(ordinal).ok_or_else(|| anyhow::anyhow!("bucket {ordinal:#x} has no known equipped index"))?;
    let at = EQUIPPED + 8 * index;
    let old = u64::from_le_bytes(profile[at..at + 8].try_into().unwrap());
    profile[at..at + 8].copy_from_slice(&instance.to_le_bytes());
    Ok(format!("{instance:#x} (slot {slot}, bucket {ordinal:#x}) equipped at index {index}, replacing {old:#x}"))
}

/// Decode a 403 request (`0x80801942`, one u64) with the client's codec.
fn decode_instance(oracle: &str, req: &[u8]) -> anyhow::Result<u64> {
    let hex: String = req.iter().map(|b| format!("{b:02x}")).collect();
    let o = crate::oracle_proc::Command::new(oracle).args(["object", "--tag", "0x80801942", "--decode", &hex]).output()?;
    let text = String::from_utf8_lossy(&o.stdout);
    text.lines().find_map(|l| l.trim().strip_prefix("+0x0000").map(|v| u64::from_str_radix(v.trim().trim_start_matches("0x"), 16)))
        .ok_or_else(|| anyhow::anyhow!("no +0x0000 in the decoded 403 request"))?
        .map_err(Into::into)
}

/// A 403 body read without the codec: the requests seen carry the instance as the first 8 bytes,
/// big-endian, then one zero byte (`d10000000001000a00` = `0xd10000000001000a`). Taken only when
/// that instance is in one of `profile`'s slots, so a body of another shape falls back to the codec.
fn quick_instance(req: &[u8], profile: &[u8]) -> Option<u64> {
    if req.len() != 9 || req[8] != 0 {
        return None;
    }
    let instance = u64::from_be_bytes(req[..8].try_into().ok()?);
    (instance != 0 && (0..340u16).any(|s| {
        let e = PROFILE_SLOTS + 32 * s as usize;
        profile.get(e + 8..e + 16).is_some_and(|b| u64::from_le_bytes(b.try_into().unwrap()) == instance)
    }))
    .then_some(instance)
}

/// The newest 403 taken: an equip that a newer one overtook while it waited is applied to the
/// profile but not pushed, so rapid swaps push once (the newest), not each in turn.
static LATEST_EQUIP: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
/// The newest 403 already applied: an older one that reaches the state after it is dropped, so a
/// late equip never puts back the weapon the player swapped away from.
static DONE_EQUIP: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);

/// Marks an equip applied however its handler ends.
struct DoneOnDrop(u64);
impl Drop for DoneOnDrop {
    fn drop(&mut self) {
        DONE_EQUIP.fetch_max(self.0, std::sync::atomic::Ordering::SeqCst);
    }
}

/// Handle a 403 request body: equip the item in the purchase state's profile and push it.
pub fn on_equip(req: Vec<u8>) {
    if state().lock().map(|s| s.is_none()).unwrap_or(true) {
        return;
    }
    let ticket = LATEST_EQUIP.fetch_add(1, std::sync::atomic::Ordering::SeqCst) + 1;
    spawn_as_player(move || {
        // A profile push already waiting for the client (e.g. the item manager's grant) goes first:
        // reading the store before it lands would push a profile without it after it (a grant that
        // appeared and then vanished, 13 November).
        crate::player_store::wait_for_push_taken();
        let Ok(mut guard) = state().lock() else { return };
        let Some(st) = guard.as_mut() else { return };
        if let Err(e) = sync_from_store(st) {
            tracing::warn!("      ⛔ vendor op NOT applied: {e:#}");
            return;
        }
        let superseded = || LATEST_EQUIP.load(std::sync::atomic::Ordering::SeqCst) != ticket;
        if DONE_EQUIP.load(std::sync::atomic::Ordering::SeqCst) > ticket {
            tracing::warn!("      equip #{ticket} dropped: a newer equip was applied first");
            return;
        }
        let _done = DoneOnDrop(ticket);
        let result = (|| -> anyhow::Result<(String, u64)> {
            let instance = match quick_instance(&req, &st.profile) {
                Some(i) => i,
                None => decode_instance(&st.oracle, &req)?,
            };
            if superseded() && !crate::social_hooks::enabled() {
                let mut profile = st.profile.clone();
                let what = apply_equip(&mut profile, instance)?;
                st.profile = profile;
                anyhow::bail!("{what}: overtaken by a newer equip, which pushes the profile");
            }
            // ⭐ Stream I (D1_SOCIAL=1): the game's equip rules (one exotic, class gear).
            if crate::social_hooks::enabled() {
                let what = with_wire_store(st, |w, _| { let chr = w.character.id; crate::inventory_ops::equip(w, crate::tables::tables(), chr, instance).map_err(|e| e.to_string()) })?;
                publish(st, None, &format!("equip: {what}"), None)?;
                return Ok((what, instance));
            }
            let mut profile = st.profile.clone();
            let what = apply_equip(&mut profile, instance)?;
            st.profile = profile;
            publish(st, None, &format!("equip: {what}"), None)?;
            Ok((what, instance))
        })();
        match result {
            Ok((what, instance)) => {
                tracing::warn!("      ⭐⭐ EQUIP APPLIED: {what}; profile push written");
                // The Guardian in the world follows the peer card and character object, not the
                // profile: with the store on, they follow the equip too (pushed on the next echo).
                if crate::player_store::enabled() && !superseded() {
                    if let Some((content, index)) = equipped_entry(&st.profile, instance) {
                        spawn_as_player(move || match crate::player_store::follow_equip(instance, content, index) {
                            Ok(w) => tracing::warn!("      ⭐⭐ EQUIP LOADOUT: {w}"),
                            Err(e) => tracing::warn!("      ⛔ equip: the in-world loadout did not follow ({e:#}); it follows at the next sign-on"),
                        });
                    }
                }
            }
            Err(e) => tracing::warn!("      ⛔ equip NOT applied: {e}"),
        }
    });
}

/// The content index and equipped-array entry of `instance` in a decoded profile, when it sits in a
/// character bucket with a known entry.
fn equipped_entry(profile: &[u8], instance: u64) -> Option<(u16, usize)> {
    if instance == 0 {
        return None;
    }
    let slot = (0..340u16).find(|s| {
        let e = PROFILE_SLOTS + 32 * *s as usize;
        profile.get(e + 8..e + 16).is_some_and(|b| u64::from_le_bytes(b.try_into().unwrap()) == instance)
    })?;
    let ordinal = BUCKETS.iter().find(|b| b.3 == 0 && b.1 <= slot && slot < b.1 + b.2).map(|b| b.0)?;
    Some((profile_entry(profile, slot).0, equipped_index(ordinal)?))
}

/// Decode a 402 `inventory_perform_item_action` request (`0x80801767`: {bool, u64 instance, i16
/// content index} + i32) with the client's codec: `(instanced, instance, content, quantity)`.
/// Holding Square on an unequipped Khvostov in the character screen (sense118, 2 November) sent
/// `e880000000000185c7074000000000` = {1, 0xd10000000000030b, 3598} + 0.
fn decode_item_action(oracle: &str, req: &[u8]) -> anyhow::Result<(bool, u64, u16, u32)> {
    let hex: String = req.iter().map(|b| format!("{b:02x}")).collect();
    let o = crate::oracle_proc::Command::new(oracle).args(["object", "--tag", "0x80801767", "--decode", &hex]).output()?;
    let text = String::from_utf8_lossy(&o.stdout);
    let field = |at: &str| text.lines().find_map(|l| l.trim().strip_prefix(at).map(|v| u64::from_str_radix(v.trim().trim_start_matches("0x"), 16)));
    let first = field("+0x0000").ok_or_else(|| anyhow::anyhow!("no +0x0000 in the decoded 402 request"))??;
    let instance = field("+0x0008").ok_or_else(|| anyhow::anyhow!("no +0x0008 in the decoded 402 request"))??;
    let third = field("+0x0010").ok_or_else(|| anyhow::anyhow!("no +0x0010 in the decoded 402 request"))??;
    Ok((first & 1 == 1, instance, (third & 0xFFFF) as u16, (third >> 32) as u32))
}

/// What dismantling one item gives back: `content_index -> [(content, quantity, bucket)]`, from
/// `D1_DISMANTLE_YIELDS` (`content_index content:quantity:bucket,...`, `#` comments). The yields
/// were the original servers' rules, not client data, so each row must cite its source; an item
/// with no row gives nothing back (logged), never an invented amount.
fn dismantle_yields() -> HashMap<u16, Vec<(u16, u32, u8)>> {
    let Some(path) = std::env::var_os("D1_DISMANTLE_YIELDS") else { return HashMap::new() };
    let text = std::fs::read_to_string(&path).unwrap_or_default();
    parse_yields(&text)
}

fn parse_yields(text: &str) -> HashMap<u16, Vec<(u16, u32, u8)>> {
    let hex = |s: &str| u8::from_str_radix(s.trim_start_matches("0x"), 16).ok();
    text.lines().map(|l| l.split('#').next().unwrap_or("").trim()).filter(|l| !l.is_empty()).filter_map(|l| {
        let (ci, rest) = l.split_once(char::is_whitespace)?;
        let ys = rest.split(',').filter_map(|y| {
            let p: Vec<&str> = y.trim().split(':').collect();
            Some((p.first()?.parse().ok()?, p.get(1)?.parse().ok()?, hex(p.get(2)?)?))
        }).collect();
        Some((ci.trim().parse().ok()?, ys))
    }).collect()
}

/// Apply a dismantle (a 402 for one instanced item): empty its profile slot and credit its yields.
/// An equipped item can't be dismantled (the game offers no Dismantle on it).
fn apply_dismantle(st: &mut State, instance: u64, content: u16, yields: &[(u16, u32, u8)]) -> anyhow::Result<String> {
    anyhow::ensure!(instance != 0, "a 402 without an instance (a stack) is not handled yet");
    let mut profile = st.profile.clone();
    let mut account = st.account.clone();
    let slot = (0..340u16).find(|s| {
        let e = PROFILE_SLOTS + 32 * *s as usize;
        u64::from_le_bytes(profile[e + 8..e + 16].try_into().unwrap()) == instance
    }).ok_or_else(|| anyhow::anyhow!("instance {instance:#x} is in no profile slot"))?;
    let held = profile_entry(&profile, slot).0;
    anyhow::ensure!(held == content, "slot {slot} holds content {held}, the request names {content}");
    let equipped = (0..20).any(|i| u64::from_le_bytes(profile[EQUIPPED + 8 * i..EQUIPPED + 8 * i + 8].try_into().unwrap()) == instance);
    anyhow::ensure!(!equipped, "{instance:#x} is equipped");
    let e = PROFILE_SLOTS + 32 * slot as usize;
    profile[e..e + 2].copy_from_slice(&[0xFF, 0xFF]);
    profile[e + 8..e + 16].fill(0);
    profile[e + 0x10..e + 0x14].fill(0);
    for (ci, q, b) in yields {
        let (first, n, scope) = bucket(*b).ok_or_else(|| anyhow::anyhow!("unknown bucket {b:#x}"))?;
        if scope == 1 {
            let at = (first..first + n).find(|s| account.get(s).map(|x| x.0) == Some(*ci))
                .or_else(|| (first..first + n).find(|s| !account.contains_key(s)))
                .ok_or_else(|| anyhow::anyhow!("account bucket {b:#x} is full"))?;
            let have = account.get(&at).map(|x| x.1).unwrap_or(0);
            // The Glimmer cap (player_store::GLIMMER_CAP): what is over it is lost.
            let after = crate::player_store::capped(*ci, have, i64::from(have) + i64::from(*q)) as u32;
            account.insert(at, (*ci, after));
        } else {
            let at = (first..first + n).find(|s| profile_entry(&profile, *s).0 == *ci)
                .or_else(|| (first..first + n).find(|s| profile_entry(&profile, *s).0 == 0xFFFF))
                .ok_or_else(|| anyhow::anyhow!("bucket {b:#x} is full"))?;
            let have = profile_entry(&profile, at).1;
            let x = PROFILE_SLOTS + 32 * at as usize;
            profile[x..x + 2].copy_from_slice(&ci.to_le_bytes());
            profile[x + 0x10..x + 0x14].copy_from_slice(&(have + q).to_le_bytes());
        }
    }
    st.profile = profile;
    st.account = account;
    Ok(format!("{instance:#x} (content {content}, slot {slot}) dismantled; yields {yields:?}"))
}

/// Handle a 402 request body: dismantle the item in the purchase state's profile and push it.
pub fn on_item_action(req: Vec<u8>) {
    if state().lock().map(|s| s.is_none()).unwrap_or(true) {
        return;
    }
    spawn_as_player(move || {
        let Ok(mut guard) = state().lock() else { return };
        let Some(st) = guard.as_mut() else { return };
        if let Err(e) = sync_from_store(st) {
            tracing::warn!("      ⛔ vendor op NOT applied: {e:#}");
            return;
        }
        let result = (|| -> anyhow::Result<String> {
            let (instanced, instance, content, quantity) = decode_item_action(&st.oracle, &req)?;
            anyhow::ensure!(instanced && quantity == 0, "only an instanced item's dismantle is handled (instanced {instanced}, quantity {quantity})");
            let table = dismantle_yields();
            let yields = table.get(&content).cloned()
                .or_else(|| crate::social_hooks::placeholder_yields(content)) // Stream I, labelled stand-ins
                .unwrap_or_default();
            let mut what = apply_dismantle(st, instance, content, &yields)?;
            if !table.contains_key(&content) && !yields.is_empty() {
                what.push_str(" (PLACEHOLDER yields, D1_DISMANTLE_PLACEHOLDER=1: not sourced)");
            } else if !table.contains_key(&content) {
                what.push_str(" (no D1_DISMANTLE_YIELDS row for this item: nothing given back)");
            }
            publish(st, None, &format!("dismantle: {what}"), Some(instance))?;
            Ok(what)
        })();
        match result {
            Ok(what) => tracing::warn!("      ⭐⭐ DISMANTLE APPLIED: {what}; pushes written"),
            Err(e) => tracing::warn!("      ⛔ dismantle NOT applied: {e}"),
        }
    });
}

// ═══════════════════════════════════════════════════════════════════════════════════════════════
//  ⭐ Stream I (2026-11-05): the social services on the purchase state. The services
//  (`crate::vendors`, `crate::inventory_ops`, ...) act on a `store::WireStore` built from this
//  state; the result is written back and published like a purchase, so the player store (#307)
//  persists it through `note_vendor`. Only with `D1_SOCIAL=1`.
// ═══════════════════════════════════════════════════════════════════════════════════════════════

/// Run `f` on the state as a `WireStore` (with the receipts as the store's), and adopt the result
/// only when `f` succeeds.
fn with_wire_store<T>(st: &mut State, f: impl FnOnce(&mut crate::store::WireStore, &HashMap<(u8, u16), Sale>) -> Result<T, String>) -> anyhow::Result<T> {
    let mut w = crate::social_hooks::wire_store(st.account.clone(), st.account_instances.clone(), st.profile.clone(), st.next_soid);
    let chr = w.character.id;
    let receipts = st.refunds.iter().map(|r| crate::social_hooks::receipt_from(r, &st.sales)).collect();
    crate::store::PlayerStore::set_receipts(&mut w, chr, receipts);
    // Integration review, finding 12: a refused op changes nothing, so the side store it took
    // (bounty progress, Armsday counters, XP waiting for the store) goes back as it was.
    let before = w.side.clone();
    let out = match f(&mut w, &st.sales) {
        Ok(out) => out,
        Err(e) => {
            crate::social_hooks::keep_side(before);
            anyhow::bail!(e);
        }
    };
    st.refunds = crate::store::PlayerStore::receipts(&w, chr).iter().map(crate::social_hooks::refund_from).collect();
    st.account = w.account.clone();
    st.account_instances = w.account_instances.clone();
    st.profile = w.profile.clone();
    st.next_soid = w.next_soid;
    crate::social_hooks::keep_side(w.side);
    Ok(out)
}

/// A 901 through `vendors::purchase::buy`: the sold item's element (an instance) is built from the
/// item template as `apply` does.
fn social_buy(st: &mut State, vendor: u8, sale: u16, stamp: u64) -> anyhow::Result<String> {
    // The refund window of this sale's item (stream O2: per sale, as the manifest's refund
    // policy lists items, not per vendor; `refund_window_for_item`).
    let opts = crate::social_hooks::buy_options(sale_refund_window(st.sales.get(&(vendor, sale))));
    // All or nothing: the same shape as `give_item`, so a failed element encode or push leaves no
    // ghost item and no spent SOID. (TODO: the side store `with_wire_store` hands back, bounty and
    // Armsday counters, is not put back by this.)
    let before = Snapshot::of(st);
    let r = social_buy_apply(st, vendor, sale, stamp, opts);
    if r.is_err() {
        before.restore(st);
    }
    r
}

fn social_buy_apply(st: &mut State, vendor: u8, sale: u16, stamp: u64, opts: crate::vendors::purchase::BuyOptions) -> anyhow::Result<String> {
    let p = with_wire_store(st, |w, sales| {
        let m = crate::social_hooks::market(sales);
        let chr = w.character.id;
        crate::vendors::purchase::buy(w, &m, chr, vendor, sale, crate::social_hooks::clock(stamp), opts).map_err(|e| e.to_string())
    })?;
    let sidecar = if p.item.instance != 0 {
        Some(item_sidecar(&st.template, p.item.instance, p.item.content, |item| Ok(encode(&st.oracle, "0x80801732", item, "item")?.0))?)
    } else {
        None
    };
    publish(st, sidecar, &format!("purchase: {}", p.what), None)?;
    crate::social_hooks::bridge_progressions();
    Ok(p.what)
}

/// `give HASH [QTY]` on the purchase state: the item is delivered by `vendors::purchase::give` (the
/// delivery a purchase makes, without the sale, price or receipt). Returns what happened and the new
/// instance's SOID and content, whose element [`give_item`] builds from the item template as a
/// purchase does. A refusal changes nothing.
fn apply_give(st: &mut State, hash: u32, quantity: u32) -> anyhow::Result<(String, Option<(u64, u16)>)> {
    let p = with_wire_store(st, |w, _| {
        let chr = w.character.id;
        crate::vendors::purchase::give(w, crate::tables::tables(), chr, hash, quantity).map_err(|e| e.to_string())
    })?;
    Ok((p.what, (p.item.instance != 0).then_some((p.item.instance, p.item.content))))
}

/// What an op changes in the purchase state before it is published, to put back when a later step
/// fails (an item element that does not encode, a push that cannot be written): no ghost item and
/// no spent SOID.
struct Snapshot {
    account: BTreeMap<u16, (u16, u32)>,
    account_instances: BTreeMap<u16, u64>,
    profile: Vec<u8>,
    next_soid: u64,
    refunds: Vec<RefundRecord>,
}

impl Snapshot {
    fn of(st: &State) -> Self {
        Snapshot { account: st.account.clone(), account_instances: st.account_instances.clone(), profile: st.profile.clone(),
                   next_soid: st.next_soid, refunds: st.refunds.clone() }
    }

    fn restore(self, st: &mut State) {
        st.account = self.account;
        st.account_instances = self.account_instances;
        st.profile = self.profile;
        st.next_soid = self.next_soid;
        st.refunds = self.refunds;
    }
}

/// The item element a new instance is pushed with: the item template with its SOID and content
/// index, through `enc` (the client's codec). `enc` is injected so a failure can be tested.
pub(crate) fn item_sidecar(template: &[u8], soid: u64, content: u16, enc: impl FnOnce(&[u8]) -> anyhow::Result<Vec<u8>>) -> anyhow::Result<(u64, Vec<u8>)> {
    let mut item = template.to_vec();
    anyhow::ensure!(item.len() >= 0x26, "the item template is {} bytes", item.len());
    item[0..8].copy_from_slice(&soid.to_le_bytes());
    item[0x24..0x26].copy_from_slice(&content.to_le_bytes());
    Ok((soid, enc(&item)?))
}

/// [`apply_give`] and its element, all or nothing: on any error the state is as it was.
fn build_give(st: &mut State, hash: u32, quantity: u32, enc: impl FnOnce(&[u8]) -> anyhow::Result<Vec<u8>>) -> anyhow::Result<(String, Option<(u64, Vec<u8>)>)> {
    let before = Snapshot::of(st);
    let built = (|| {
        let (what, instance) = apply_give(st, hash, quantity)?;
        let sidecar = instance.map(|(soid, content)| item_sidecar(&st.template, soid, content, enc)).transpose()?;
        Ok((what, sidecar))
    })();
    if built.is_err() {
        before.restore(st);
    }
    built
}

/// The `give` control command (`player_store`, `D1_STORE=1`): [`build_give`], then the push a
/// purchase queues ([`publish`]: the profile and account push files, and the store's save, whose
/// history entry is `give HASH`). Needs the purchase state (`D1_VENDOR_SALES`). Nothing is kept in
/// the state unless the element encoded and the push was written.
pub fn give_item(hash: u32, quantity: u32) -> anyhow::Result<String> {
    let mut guard = state().lock().map_err(|_| anyhow::anyhow!("poisoned"))?;
    let st = guard.as_mut().ok_or_else(|| anyhow::anyhow!("the purchase state is off (D1_VENDOR_SALES): give delivers the way a purchase does"))?;
    sync_from_store(st)?;
    let oracle = st.oracle.clone();
    let before = Snapshot::of(st);
    let (what, sidecar) = build_give(st, hash, quantity, |item| Ok(encode(&oracle, "0x80801732", item, "item")?.0))?;
    if let Err(e) = publish(st, sidecar, &format!("give {hash}"), None) {
        before.restore(st);
        return Err(e);
    }
    Ok(what)
}

/// The 404/405/902/903/905 services: decode, apply, publish.
pub(crate) fn on_social(id: u16, req: Vec<u8>) {
    if state().lock().map(|s| s.is_none()).unwrap_or(true) {
        return;
    }
    spawn_as_player(move || {
        let Ok(mut guard) = state().lock() else { return };
        let Some(st) = guard.as_mut() else { return };
        if let Err(e) = sync_from_store(st) {
            tracing::warn!("      ⛔ vendor op NOT applied: {e:#}");
            return;
        }
        let oracle = st.oracle.clone();
        let result = (|| -> anyhow::Result<String> {
            let op = crate::social_hooks::decode(id, &oracle, &req)?;
            let what = with_wire_store(st, |w, sales| crate::social_hooks::apply(w, sales, op))?;
            publish(st, None, &what, None)?;
            crate::social_hooks::bridge_progressions();
            Ok(what)
        })();
        match result {
            Ok(what) => tracing::warn!("      ⭐⭐ SOCIAL ({id}) APPLIED: {what}; pushes written"),
            Err(e) => tracing::warn!("      ⛔ social ({id}) NOT applied: {e}"),
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_equip_request_is_read_without_the_codec_only_when_it_names_a_carried_item() {
        // The 403 of the Khvostov swap (the responder log of 12 November): `d10000000001000a00`.
        let req = [0xD1, 0, 0, 0, 0, 0x01, 0, 0x0A, 0];
        let mut profile = vec![0u8; PROFILE_SLOTS + 32 * 340];
        let e = PROFILE_SLOTS + 32 * 94;
        profile[e + 8..e + 16].copy_from_slice(&0xD100_0000_0001_000Au64.to_le_bytes());
        assert_eq!(quick_instance(&req, &profile), Some(0xD100_0000_0001_000A));
        assert_eq!(quick_instance(&req, &vec![0u8; PROFILE_SLOTS + 32 * 340]), None, "not carried: the codec decides");
        assert_eq!(quick_instance(&req[..8], &profile), None, "another shape: the codec decides");
        let mut odd = req;
        odd[8] = 1;
        assert_eq!(quick_instance(&odd, &profile), None);
    }

    const TSV: &str = "# x\n# y\n# z\nvendor\tsale\tvendor_hash\tcontent_index\tbucket\tinstanced\tcosts\n\
                       6\t23\t0x080760b4\t840\t0x19\t1\t869:570:0x1f\n";

    fn st(glimmer: u32) -> State {
        let mut profile = vec![0u8; 29_560];
        for s in 0..340 {
            profile[PROFILE_SLOTS + 32 * s..PROFILE_SLOTS + 32 * s + 2].copy_from_slice(&[0xFF, 0xFF]);
        }
        let mut account = BTreeMap::new();
        account.insert(308, (869, glimmer));
        State { sales: parse_sales(TSV), account, profile, template: vec![0; 184], next_soid: 0x601, oracle: String::new(), refunds: Vec::new(), account_instances: BTreeMap::new() }
    }

    fn with_rifle(s: &mut State, slot: usize, instance: u64, equipped: bool) {
        let e = PROFILE_SLOTS + 32 * slot;
        s.profile[e..e + 2].copy_from_slice(&3598u16.to_le_bytes());
        s.profile[e + 8..e + 16].copy_from_slice(&instance.to_le_bytes());
        if equipped {
            s.profile[EQUIPPED + 8 * 6..EQUIPPED + 8 * 7].copy_from_slice(&instance.to_le_bytes());
        }
    }

    /// `give` on the purchase state: the instance lands in the primary-weapon bucket of the profile
    /// (slots 93-102), the next SOID moves on, and the sidecar names the instance to publish.
    /// An element that does not encode leaves the state exactly as it was: no ghost item, no spent SOID.
    #[test]
    fn a_give_whose_element_does_not_encode_changes_nothing() {
        let mut s = st(7);
        let hash = crate::content::item_hash(3598).unwrap();
        let (profile, soid, account, instances, refunds) = (s.profile.clone(), s.next_soid, s.account.clone(), s.account_instances.clone(), s.refunds.clone());
        let e = build_give(&mut s, hash, 1, |_| anyhow::bail!("codec refused")).unwrap_err();
        assert!(e.to_string().contains("codec refused"));
        assert_eq!((&s.profile, s.next_soid, &s.account, &s.account_instances, &s.refunds), (&profile, soid, &account, &instances, &refunds));
        // A later give still works, and gets the SOID the failed one did not spend.
        let (_, sidecar) = build_give(&mut s, hash, 1, |i| Ok(i.to_vec())).unwrap();
        assert_eq!(sidecar.unwrap().0, 0x601);
        // A refused give (overflow-sized, unknown hash) changes nothing either.
        let after = s.profile.clone();
        assert!(build_give(&mut s, 0xDEAD_BEEF, 1, |i| Ok(i.to_vec())).is_err());
        assert!(build_give(&mut s, hash, u32::MAX, |i| Ok(i.to_vec())).is_err());
        assert_eq!((s.profile, s.next_soid), (after, 0x602));
    }

    #[test]
    fn a_give_fills_the_profile_and_mints_an_instance() {
        let mut s = st(0);
        let hash = crate::content::item_hash(3598).unwrap();
        let (what, sidecar) = apply_give(&mut s, hash, 1).unwrap();
        assert_eq!(sidecar, Some((0x601, 3598)), "{what}");
        assert_eq!(s.next_soid, 0x602);
        let slot = (93..103).find(|x| profile_entry(&s.profile, *x).0 == 3598).expect("a primary-weapon slot");
        let e = PROFILE_SLOTS + 32 * slot as usize;
        assert_eq!(u64::from_le_bytes(s.profile[e + 8..e + 16].try_into().unwrap()), 0x601);
        assert!(apply_give(&mut s, 0xDEAD_BEEF, 1).is_err());
        assert_eq!(s.next_soid, 0x602, "a refused give mints nothing");
    }

    #[test]
    fn a_dismantle_empties_the_slot_and_credits_its_yields() {
        let mut s = st(100);
        with_rifle(&mut s, 94, 0xd100_0000_0000_030b, false);
        apply_dismantle(&mut s, 0xd100_0000_0000_030b, 3598, &[(869, 5, 0x1f)]).unwrap();
        assert_eq!(profile_entry(&s.profile, 94).0, 0xFFFF);
        assert_eq!(s.account[&308], (869, 105));
    }

    /// The 25,000 Glimmer cap: a dismantle's Glimmer over it is lost.
    #[test]
    fn a_dismantle_stops_glimmer_at_the_cap() {
        let mut s = st(24_990);
        with_rifle(&mut s, 94, 0xd100_0000_0000_030b, false);
        apply_dismantle(&mut s, 0xd100_0000_0000_030b, 3598, &[(869, 31, 0x1f)]).unwrap();
        assert_eq!(s.account[&308], (869, 25_000));
        assert_eq!(crate::player_store::capped(869, 30_000, 30_031), 30_000, "an older wallet over the cap is not taken down");
        assert_eq!(crate::player_store::capped(869, 25_000, 24_000), 24_000, "a spend is a spend");
        assert_eq!(crate::player_store::capped(4548, 199, 230), 230, "other caps are the rewards' own");
    }

    #[test]
    fn an_equipped_item_is_not_dismantled() {
        let mut s = st(100);
        with_rifle(&mut s, 93, 0xd100_0000_0000_0401, true);
        assert!(apply_dismantle(&mut s, 0xd100_0000_0000_0401, 3598, &[]).is_err());
        assert_eq!(profile_entry(&s.profile, 93).0, 3598);
    }

    #[test]
    fn the_yields_table_parses() {
        let y = parse_yields("# source: ...
3598	869:5:0x1f, 1043:1:0x24
");
        assert_eq!(y[&3598], vec![(869, 5, 0x1f), (1043, 1, 0x24)]);
    }

    #[test]
    fn the_table_parses() {
        let s = parse_sales(TSV);
        assert_eq!(s[&(6, 23)], Sale { vendor_hash: 0x080760b4, item: 840, bucket: 0x19, instanced: true, costs: vec![(869, 570, 0x1F)] });
    }

    /// With the store on, D1's rule: Tess's purchases are refundable for 15 minutes, Eva's are not.
    /// With it off, every purchase keeps the lab's 1,800.
    #[test]
    fn refund_records_follow_the_manifest_with_the_store() {
        let p = crate::progression::RefundPolicies::load();
        let (eververse, eva) = (0xe97a_aa75, 0x0807_60b4);
        assert_eq!(refund_window_with(eververse, None, Some(&p)), Some(900));
        assert_eq!(refund_window_with(eva, None, Some(&p)), None);
        assert_eq!(refund_window_with(eva, None, None), Some(1800), "store off: as before");
        // Finding 15: D1_REFUND_WINDOW sets the length; it does not make Eva's purchases refundable.
        assert_eq!(refund_window_with(eververse, Some(60), Some(&p)), Some(60), "D1_REFUND_WINDOW is the length");
        assert_eq!(refund_window_with(eva, Some(60), Some(&p)), None, "and the game's rule says which");
        assert_eq!(refund_window_with(eva, Some(60), None), Some(60), "store off: every purchase, as before");
        let real = parse_sales(&std::fs::read_to_string(concat!(env!("CARGO_MANIFEST_DIR"),
            "/../../../fixtures/56578/vendor/vendor-sales.tsv")).unwrap());
        assert_eq!(real[&(12, 0)].vendor_hash, eververse, "client vendor 12 is Eververse");
        assert_eq!(real[&(6, 23)].vendor_hash, eva);
    }

    /// Stream O2: a sale's refund window is its item's, not its vendor's. Eververse refunds 67 of
    /// its 123 manifest sales; the others get no refund record.
    #[test]
    fn refunds_are_per_sale_not_per_vendor() {
        let p = crate::progression::RefundPolicies::load();
        let real = parse_sales(&std::fs::read_to_string(concat!(env!("CARGO_MANIFEST_DIR"),
            "/../../../fixtures/56578/vendor/vendor-sales.tsv")).unwrap());
        let eververse: Vec<&Sale> = real.values().filter(|s| s.vendor_hash == 0xe97a_aa75).collect();
        let windows: Vec<Option<u64>> = eververse.iter().map(|s| refund_window_for_item_with(s.vendor_hash, Some(s.item), None, Some(&p))).collect();
        assert!(windows.iter().any(|w| *w == Some(900)), "some Eververse sales refund for 15 minutes");
        assert!(windows.iter().any(Option::is_none), "and some do not, though the vendor does");
        assert_eq!(refund_window_with(0xe97a_aa75, None, Some(&p)), Some(900), "the per-vendor answer");
        // Finding 15: the knob changes a refundable sale's length and leaves the others unrefundable,
        // as the social path does.
        let refundable = eververse.iter().find(|s| refund_window_for_item_with(s.vendor_hash, Some(s.item), None, Some(&p)).is_some()).unwrap();
        let not = eververse.iter().find(|s| refund_window_for_item_with(s.vendor_hash, Some(s.item), None, Some(&p)).is_none()).unwrap();
        assert_eq!(refund_window_for_item_with(refundable.vendor_hash, Some(refundable.item), Some(60), Some(&p)), Some(60));
        assert_eq!(refund_window_for_item_with(not.vendor_hash, Some(not.item), Some(60), Some(&p)), None);
    }

    /// The account inventory the store's own account push encodes (stream O2, vendor state off).
    #[test]
    fn the_account_inventory_holds_the_slots_and_their_instances() {
        let slots = BTreeMap::from([(308, (869, 25_000)), (310, (4548, 7)), (20, (1234, 1))]);
        let instances = BTreeMap::from([(20, 0xD100_0000_0000_7777u64)]);
        let inv = account_inventory(&slots, &instances);
        assert_eq!(inv.len(), 10_440);
        let at = |s: usize| 8 + 32 * s;
        assert_eq!(&inv[at(0)..at(0) + 2], &[0xFF, 0xFF], "an empty entry");
        assert_eq!(u16::from_le_bytes([inv[at(308)], inv[at(308) + 1]]), 869);
        assert_eq!(u32::from_le_bytes(inv[at(308) + 0x10..at(308) + 0x14].try_into().unwrap()), 25_000);
        assert_eq!(u32::from_le_bytes(inv[at(310) + 0x10..at(310) + 0x14].try_into().unwrap()), 7);
        assert_eq!(u64::from_le_bytes(inv[at(20) + 8..at(20) + 16].try_into().unwrap()), 0xD100_0000_0000_7777);
    }

    #[test]
    fn a_purchase_without_enough_glimmer_changes_nothing() {
        let mut s = st(500);
        assert!(apply(&mut s, 6, 23).is_err());
        assert_eq!(s.account[&308], (869, 500));
    }

    /// With the owned inputs: apply the Outfitter's sale 23 through the real codec and write the
    /// pushes. `D1_TEST_PROFILE_OBJ`, `D1_TEST_ITEM_TEMPLATE`, `D1_ORACLE` (+ `D1_BUILDS`/`D1_BUILD`),
    /// `D1_ACCOUNT_PUSH_FILE`, `D1_PROFILE_PUSH_FILE`. Run with `--ignored`.
    #[test]
    #[ignore]
    fn a_purchase_through_the_real_codec() {
        let mut s = st(25_000);
        s.profile = std::fs::read(std::env::var("D1_TEST_PROFILE_OBJ").unwrap()).unwrap();
        s.template = std::fs::read(std::env::var("D1_TEST_ITEM_TEMPLATE").unwrap()).unwrap();
        s.oracle = std::env::var("D1_ORACLE").unwrap();
        let (what, sidecar) = apply(&mut s, 6, 23).unwrap();
        assert_eq!(s.account[&308], (869, 24_430), "{what}");
        assert_eq!(&s.profile[PROFILE_SLOTS + 32 * 210..PROFILE_SLOTS + 32 * 210 + 2], &840u16.to_le_bytes());
        assert!(sidecar.is_some());
        publish(&s, sidecar, "test purchase", None).unwrap();
    }

    /// A price paid in a character-held material comes out of the profile's slots of its bucket,
    /// across stacks, and an emptied stack is freed. (No instance, so no codec call.)
    #[test]
    fn a_profile_held_cost_is_taken_from_its_stacks() {
        let mut s = st(0);
        s.sales.insert((5, 0), Sale { vendor_hash: 0, item: 900, bucket: 0x05, instanced: false, costs: vec![(872, 30, 0x05)] });
        let put = |p: &mut Vec<u8>, slot: usize, ci: u16, q: u32| {
            let e = PROFILE_SLOTS + 32 * slot;
            p[e..e + 2].copy_from_slice(&ci.to_le_bytes());
            p[e + 0x10..e + 0x14].copy_from_slice(&q.to_le_bytes());
        };
        put(&mut s.profile, 0, 872, 20);
        put(&mut s.profile, 1, 872, 15);
        apply(&mut s, 5, 0).unwrap();
        // The first stack is used up and freed, so the item takes that first free Materials slot.
        assert_eq!(profile_entry(&s.profile, 0), (900, 1));
        assert_eq!(profile_entry(&s.profile, 1), (872, 5));
        let mut poor = st(0);
        poor.sales = s.sales.clone();
        put(&mut poor.profile, 0, 872, 29);
        assert!(apply(&mut poor, 5, 0).is_err());
        assert_eq!(profile_entry(&poor.profile, 0), (872, 29), "a refused purchase changes nothing");
    }

    /// The layout the client's codec round-trips (d1-oracle object --tag 0x80801734).
    #[test]
    fn a_sell_request_reads_at_the_codec_offsets() {
        let obj = hex("0100000000000000887766554433221148030000000000006756050006000000");
        assert_eq!(sell_request(&obj), Some(SellRequest {
            instanced: true, instance: 0x1122_3344_5566_7788, content: 0x348, quantity: 0x55667, vendor: 6,
        }));
        assert_eq!(sell_request(&obj[..0x1C]), None);
    }

    /// The bit reader reproduces 903's round trip through the client codec.
    #[test]
    fn the_bitstream_reads_903s_known_encoding() {
        let wire = hex("889119a22ab33bc441a44002ab33c300");
        let mut b = Bits { data: &wire, at: 0 };
        assert_eq!(b.take(1), Some(1));
        assert_eq!(b.take(64), Some(0x1122_3344_5566_7788));
        assert_eq!(b.biased(16), Some(0x348));
        assert_eq!(b.biased(32), Some(0x55667));
        assert_eq!(b.biased(8), Some(6));
        assert_eq!(b.take(1), Some(0), "121 bits, then padding");
    }

    /// A 905 built the same way: an instanced item and the time stamp; a negative content index (-1)
    /// round-trips through the bias.
    #[test]
    fn a_refund_request_decodes() {
        let mut bits = String::new();
        bits += "1";
        bits += &format!("{:064b}", 0xD100_0000_0000_0601u64);
        bits += &format!("{:016b}", (-1i16 as u16) ^ 0x8000);
        bits += &format!("{:064b}", 0x1234_5678_9ABC_DEF0u64);
        while bits.len() % 8 != 0 {
            bits.push('0');
        }
        let bytes: Vec<u8> = (0..bits.len()).step_by(8).map(|i| u8::from_str_radix(&bits[i..i + 8], 2).unwrap()).collect();
        assert_eq!(refund_request(&bytes), Some(RefundRequest {
            instanced: true, instance: 0xD100_0000_0000_0601, content: -1, stamp: 0x1234_5678_9ABC_DEF0,
        }));
        assert_eq!(refund_request(&bytes[..10]), None);
    }

    fn hex(s: &str) -> Vec<u8> {
        (0..s.len()).step_by(2).map(|i| u8::from_str_radix(&s[i..i + 2], 16).unwrap()).collect()
    }

    /// Equipping the second rifle (sense81's 403) moves the primary entry (index 6) to it.
    #[test]
    fn an_equip_points_the_bucket_entry_at_the_item() {
        let mut p = st(0).profile;
        let put = |p: &mut Vec<u8>, slot: usize, ci: u16, soid: u64| {
            let e = PROFILE_SLOTS + 32 * slot;
            p[e..e + 2].copy_from_slice(&ci.to_le_bytes());
            p[e + 8..e + 16].copy_from_slice(&soid.to_le_bytes());
        };
        put(&mut p, 93, 3598, 0xD100_0000_0000_0401);
        put(&mut p, 94, 3598, 0xD100_0000_0000_030B);
        p[EQUIPPED + 48..EQUIPPED + 56].copy_from_slice(&0xD100_0000_0000_0401u64.to_le_bytes());
        apply_equip(&mut p, 0xD100_0000_0000_030B).unwrap();
        assert_eq!(&p[EQUIPPED + 48..EQUIPPED + 56], &0xD100_0000_0000_030Bu64.to_le_bytes());
        assert!(apply_equip(&mut p, 0xD100_0000_0000_0999).is_err(), "an instance in no slot is refused");
        put(&mut p, 0, 872, 0xD100_0000_0000_0500);
        assert!(apply_equip(&mut p, 0xD100_0000_0000_0500).is_err(), "Materials have no equipped entry");
    }

    /// The emblem bucket (0x19) is equipped-array index 12 (+0x2BE0), and an emblem's equip writes it.
    #[test]
    fn an_emblem_equips_at_index_12() {
        assert_eq!(equipped_index(0x19), Some(12));
        let mut p = st(0).profile;
        let e = PROFILE_SLOTS + 32 * 210;
        p[e..e + 2].copy_from_slice(&1512u16.to_le_bytes());
        p[e + 8..e + 16].copy_from_slice(&0xD100_0000_0000_0601u64.to_le_bytes());
        apply_equip(&mut p, 0xD100_0000_0000_0601).unwrap();
        assert_eq!(&p[0x2B80 + 96..0x2B80 + 104], &0xD100_0000_0000_0601u64.to_le_bytes());
    }

    /// A refund record lands where the client's refund screen reads it: type 2 at +0x98, the item at
    /// +0xA0, the expiry at +0xC0, the costs from +0x08, with the count in front.
    #[test]
    fn a_refund_record_has_the_screens_layout() {
        let r = RefundRecord { vendor: 6, sale: 23, item: 840, instance: 0xD100_0000_0000_0601,
                               costs: vec![(869, 570)], bought: 0xB11, expires: 0xB11 + 1800 };
        let o = refund_object(&[r.clone()]);
        assert_eq!(o.len(), REFUND_FIELD_BYTES);
        assert_eq!(&o[0..4], &1u32.to_le_bytes());
        let at = 8;
        assert_eq!(o[at], 1, "one cost");
        assert_eq!(&o[at + 8..at + 10], &869u16.to_le_bytes());
        assert_eq!(&o[at + 0x18..at + 0x1C], &570u32.to_le_bytes());
        assert_eq!(o[at + 0x98], 2);
        assert_eq!(&o[at + 0xA0..at + 0xA2], &840u16.to_le_bytes());
        assert_eq!(&o[at + 0xA8..at + 0xB0], &0xD100_0000_0000_0601u64.to_le_bytes());
        assert_eq!(&o[at + 0xC0..at + 0xC8], &(0xB11u64 + 1800).to_le_bytes());
        let many: Vec<_> = (0..35).map(|i| RefundRecord { sale: i, ..r.clone() }).collect();
        let o = refund_object(&many);
        assert_eq!(&o[0..4], &30u32.to_le_bytes(), "only the newest 30");
        assert_eq!(&o[8 + 0xBC..8 + 0xC0], &5u32.to_le_bytes(), "the oldest kept is the sixth");
    }

    #[test]
    fn an_unknown_sale_is_refused() {
        let mut s = st(25_000);
        assert!(apply(&mut s, 6, 99).is_err());
    }
}

// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later

//! # The public bubble's own host (stream G)
//!
//! Bungie's "bubble activity host" (GDC 2015): one per public instance, beside each player's
//! mission host. In the live captures every public instance is an activity-host connection of its
//! own, and the client tells it apart from its mission host in its very first message
//! (`notes/ps4-56578-public-instances-2026-11-05.md`):
//!
//! | join request | mission host | public instance |
//! |---|---|---|
//! | `+0x38` session type | 3 (starts) | 3 if the client starts it, 2 if it joins one |
//! | `+0xC8` | 0 | **the mission host's id** |
//! | `+0xD8` fireteam id | the fireteam | 0 |
//!
//! (Social spaces look like mission hosts here: `+0xC8 = 0`, with the fireteam. The Tower was
//! joined, type 2; the Reef started, type 3.)
//!
//! A connection whose join names a mission host is served as that region's public instance:
//!
//! * **no region records.** Every one of the membership's 40 region slots carries region id
//!   `0xFFFFFFFF`, as every live public instance's did (our mission host's "no record" is zeros);
//! * **no mission steps**: by Bungie's rules the mission host does not script a public bubble;
//! * **the region's own sensor list**: player group `0xEAAF16E2` (16 player objects) first, then
//!   the region's bundles (ambient layer, events, chests, resource nodes), as the region's fixture
//!   lists them (`ps4/fixtures/56578/public`). The live list carries **no lifetime-phase record**,
//!   so the frame is an entry-only one ([`FrameEncoder`]);
//! * **the entity-slot handover answered** (udt 25 → 23, 26 → 24), as every live public instance
//!   did when the player left its bubble.
//!
//! Which region the instance is for, the join does not say. The client reports it in its first
//! udt 21 (the slice-set records, CURRENT `+0xB8` and TARGET `+0x158`), 0.7 s after the join in
//! Restoration, and the live host sent the region's full list 1.5 s after that.
//!
//! The hooks in `state.rs` are marked `stream G` and do nothing unless the instance was given a
//! [`PublicHost`] (`D1_AH_PUBLIC_HOST=1` in `main.rs`).

use std::collections::{BTreeMap, BTreeSet, HashMap};
use std::path::Path;
use std::sync::{Arc, Mutex};
use std::time::Instant;

use d1_oracle::sensor::SensorClientRef;

use crate::open_world::{
    bundle_role, ActivityRewards, BundleRole, Destination, LootField, LootKind, PatrolBoard, SocialSpace,
    PLACEHOLDER_BEACONS, PUBLIC_PLAYERS_GROUP,
};
use crate::public_events::{schedule_for, BubbleScriptBridge, EventNotice, EventResult, PublicEventRunner};
use crate::public_registry::{InstanceKey, JoinKind, PublicRegistry};
use crate::rows::{reshape, Row, RowKey};
use crate::script_bridge::{public_row_links, PublicInbox, PublicInboxRef};

/// `join_request +0x38`: the session type (3 starts an instance, 2 joins one).
pub const JOIN_SESSION_TYPE: usize = 0x38;
/// `join_request +0xC8`: on a public instance, the mission host's id; 0 on a mission host.
pub const JOIN_MISSION_HOST: usize = 0xC8;
/// `join_request +0xD8`: the fireteam id (0 on a public instance).
pub const JOIN_FIRETEAM: usize = 0xD8;
/// `join_request +0x10`: the client's 40-byte identity, which keys the character here (stream O2).
pub const JOIN_IDENTITY: usize = 0x10;
/// The identity's size.
pub const JOIN_IDENTITY_SIZE: usize = 40;

/// What a connection is, read from its join request.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum HostRole {
    /// A mission host (or a social space): `+0xC8 = 0`.
    Mission { kind: JoinKind, fireteam: u64 },
    /// A public instance beside `mission_host`.
    PublicInstance { kind: JoinKind, mission_host: u64 },
}

impl HostRole {
    pub fn is_public_instance(self) -> bool {
        matches!(self, Self::PublicInstance { .. })
    }
}

fn u64_at(image: &[u8], at: usize) -> u64 {
    image.get(at..at + 8).map_or(0, |b| u64::from_le_bytes(b.try_into().unwrap()))
}

/// The role a join request asks for.
pub fn role_of_join(image: &[u8]) -> HostRole {
    let kind = if image.get(JOIN_SESSION_TYPE) == Some(&2) { JoinKind::Joins } else { JoinKind::Starts };
    match u64_at(image, JOIN_MISSION_HOST) {
        0 => HostRole::Mission { kind, fireteam: u64_at(image, JOIN_FIRETEAM) },
        mission_host => HostRole::PublicInstance { kind, mission_host },
    }
}

/// The character key for the open world: the first 8 bytes of the join's identity.
pub fn character_of_join(image: &[u8]) -> u64 {
    u64_at(image, JOIN_IDENTITY)
}

/// ⭐ Stream O2: the character for the registry and for rewards: the join's whole 40-byte
/// identity, as stream K's [`crate::rewards::CharacterRef`] (a short image gives what it has).
pub fn identity_of_join(image: &[u8]) -> crate::rewards::CharacterRef {
    let end = (JOIN_IDENTITY + JOIN_IDENTITY_SIZE).min(image.len());
    crate::rewards::CharacterRef { identity: image.get(JOIN_IDENTITY..end).unwrap_or_default().to_vec() }
}

/// The two slice-set records of a udt 21 image: `(CURRENT, TARGET)` region ids. A record is absent
/// when it is all zeros (the update is a delta) or its index is `0x3FF`. Its name hash may be the
/// FNV-1 of the empty name (`0x811C9DC5`): on its new public instance the client's TARGET was
/// region 56 with that hash (run fg6c: `0x38`/`0x811c9dc5`, CURRENT still zero), and treating it as
/// unset left the instance with no list to serve.
pub fn slice_regions(image: &[u8]) -> (Option<u32>, Option<u32>) {
    let rec = |base: usize| {
        let index = image.get(base..base + 4).map(|b| u32::from_le_bytes(b.try_into().unwrap()) & 0x3FF)?;
        let hash = image.get(base + 4..base + 8).map(|b| u32::from_le_bytes(b.try_into().unwrap()))?;
        (hash != 0 && index != 0x3FF).then_some(index)
    };
    (rec(0xB8), rec(0x158))
}

/// Make every region slot of a `replicate_membership` image say "no region" (`0xFFFFFFFF`), as a
/// live public instance's membership does.
pub fn clear_region_records(image: &mut [u8]) {
    use crate::messages::ReplicateMembership as M;
    for slot in 0..M::PAH_REGION_CAPACITY {
        let o = M::PAH_REGIONS + slot * M::PAH_REGION_STRIDE;
        let Some(rec) = image.get_mut(o..o + M::PAH_REGION_STRIDE) else { return };
        rec.fill(0);
        rec[0..4].copy_from_slice(&u32::MAX.to_le_bytes());
    }
}

/// The union of entity-slot sets (udt 25's set at `+0x04..+0x604`). The live host answered two 25s
/// that arrived together with one 23 carrying their union (A Guardian Rises, 772 s).
pub fn merge_slot_sets(sets: &[&[u8]]) -> Vec<u8> {
    let len = sets.iter().map(|s| s.len()).max().unwrap_or(0);
    let mut out = vec![0u8; len];
    for s in sets {
        for (o, b) in out.iter_mut().zip(s.iter()) {
            *o |= b;
        }
    }
    out
}

/// One public region's served list, parsed from its fixture.
#[derive(Debug, Clone)]
pub struct PublicRegionList {
    pub key: InstanceKey,
    pub file: String,
    /// The first full list, in served order.
    pub clients: Vec<SensorClientRef>,
    /// Records that appeared later on the live host (event and loot records), not served yet.
    pub later: usize,
    /// Records whose kind no native list has yet, commented out of the fixture.
    pub unread_kinds: usize,
    /// `D1_AH_PUBLIC_GROW`: the list the instance regenerates when the client's CURRENT slice set
    /// becomes this region (empty until [`attach_grown`] fills it from the world tables).
    pub grown: Vec<SensorClientRef>,
}

impl PublicRegionList {
    pub fn parse(key: InstanceKey, file: &str, text: &str) -> Self {
        let mut clients = Vec::new();
        let (mut later, mut unread_kinds) = (0, 0);
        for line in text.lines() {
            let t = line.trim();
            if t.starts_with("# later") {
                later += 1;
            } else if t.starts_with("# kind") {
                unread_kinds += 1;
            } else if let Some(c) = SensorClientRef::parse_line(t) {
                clients.push(c);
            }
        }
        Self { key, file: file.to_string(), clients, later, unread_kinds, grown: Vec::new() }
    }

    /// The sensor groups in order of first appearance, with their record counts.
    pub fn groups(&self) -> Vec<(u32, usize)> {
        let mut out: Vec<(u32, usize)> = Vec::new();
        for c in &self.clients {
            match out.iter_mut().find(|(h, _)| *h == c.name_hash) {
                Some((_, n)) => *n += 1,
                None => out.push((c.name_hash, 1)),
            }
        }
        out
    }
}

/// Load `public-table.txt` (`destination region kind list records` per line) and every list it
/// names, from the table's folder.
pub fn load_public_table(path: &Path) -> Result<Vec<PublicRegionList>, String> {
    let text = std::fs::read_to_string(path).map_err(|e| format!("{}: {e}", path.display()))?;
    let dir = path.parent().unwrap_or(Path::new("."));
    let mut out = Vec::new();
    for line in text.lines().map(|l| l.split('#').next().unwrap_or("").trim()).filter(|l| !l.is_empty()) {
        let f: Vec<&str> = line.split_whitespace().collect();
        let [place, region, kind, file, ..] = f.as_slice() else {
            return Err(format!("{}: want `destination region kind list`: {line:?}", path.display()));
        };
        let key = match *kind {
            "public" => InstanceKey::Bubble {
                destination: Destination::parse(place).ok_or_else(|| format!("unknown destination {place:?}"))?,
                region: region.parse().map_err(|_| format!("bad region {region:?}"))?,
            },
            "social" => InstanceKey::Social(match *place {
                "tower" => SocialSpace::Tower,
                "reef" => SocialSpace::Reef,
                "felwinter" => SocialSpace::FelwinterPeak,
                other => return Err(format!("unknown social space {other:?}")),
            }),
            other => return Err(format!("unknown kind {other:?}")),
        };
        let list = std::fs::read_to_string(dir.join(file)).map_err(|e| format!("{file}: {e}"))?;
        out.push(PublicRegionList::parse(key, file, &list));
    }
    Ok(out)
}

/// `D1_AH_PUBLIC_GROW=1`: when the client's CURRENT slice set becomes the instance's region, serve
/// the region's grown full list (by our rule from the 56578 fixtures: Venus 224 17 -> 95 rows; Earth 48's
/// fixture is already 341 rows, so nothing grows there).
pub fn grow_knob() -> bool {
    std::env::var("D1_AH_PUBLIC_GROW").is_ok_and(|v| v.trim() == "1")
}

/// The group of the mission's own rows, which a public instance never lists.
pub const MISSION_GROUP: u32 = 0x4786_c0e0;

/// The world a destination's public regions are slice sets of (`slice-sets.tsv`).
pub fn ambient_world_of(d: Destination) -> Option<&'static str> {
    match d {
        Destination::Earth => Some("ambient_cosmo"),
        Destination::Moon => Some("ambient_moon"),
        Destination::Venus => Some("ambient_venus"),
        Destination::Mars => Some("ambient_mars"),
        Destination::Dreadnaught => Some("ambient_hiveship"),
        Destination::Plaguelands => None,
    }
}

/// The region's grown list: the first list's rows (their records unchanged), then the rows of the
/// slice set's authoritative bundle tags (the tags after its global ones) that name this bubble or
/// every bubble (`lookup_bubble` -1) and carry an A value type (`:10` or `:11`), the mission group
/// left out, no row twice. `None` for a social space, a destination with no ambient world, or a
/// region the tables do not have.
pub fn grown_list(list: &PublicRegionList, worlds: &crate::generated::GeneratedWorlds) -> Option<Vec<SensorClientRef>> {
    let InstanceKey::Bubble { destination, region } = list.key else { return None };
    let world = ambient_world_of(destination)?;
    let set = worlds.slices.get(&(world.to_string(), region))?;
    let bubble = (region / 8) as i32;
    let mut out = list.clients.clone();
    let mut seen: BTreeSet<RowKey> = out.iter().map(key_of).collect();
    for tag in set.bundles.iter().skip(set.global_count) {
        for (group, lookup_bubble, clients) in worlds.bundles.get(tag).map(Vec::as_slice).unwrap_or_default() {
            if *group == MISSION_GROUP || (*lookup_bubble != -1 && *lookup_bubble != bubble) {
                continue;
            }
            for c in clients.iter().filter(|c| c.has_a) {
                let key = RowKey { group: *group, kind: c.kind, index: c.index };
                if seen.insert(key) {
                    out.push(SensorClientRef {
                        name_hash: key.group,
                        name_i8: key.kind,
                        name_sub: key.index,
                        has_a: c.has_a,
                        has_b: c.has_b,
                        a_value: None,
                        b_value: None,
                    });
                }
            }
        }
    }
    Some(out)
}

/// Fill every bubble list's [`PublicRegionList::grown`] from the world tables. Returns how many
/// lists got a grown list longer than their first one.
pub fn attach_grown(lists: &mut [PublicRegionList], worlds: &crate::generated::GeneratedWorlds) -> usize {
    let mut n = 0;
    for l in lists.iter_mut() {
        if let Some(g) = grown_list(l, worlds) {
            if g.len() > l.clients.len() {
                n += 1;
            }
            l.grown = g;
        }
    }
    n
}

/// Builds a region's sensor frame from its list. The live public lists have no lifetime-phase
/// record, so this must be an **entry-only** frame: stream A2's `d1_oracle::sensor::SensorEntryFrame`
/// (gen, no authority, `init = 1`, the entries) once it is merged. Built once at setup, never on
/// the send path.
pub type FrameEncoder = Arc<dyn Fn(&[SensorClientRef]) -> Result<Vec<u8>, String> + Send + Sync>;

/// Builds one joining client's frame: an authority table and the entries (run fg6d, F32). The
/// live public instance granted the client its authority blocks and named it in its player
/// record; both depend on the join, so this frame is built when the region is picked.
pub type PersonalEncoder =
    Arc<dyn Fn(Option<d1_oracle::sensor::SensorAuthority>, &[SensorClientRef]) -> Result<Vec<u8>, String> + Send + Sync>;

/// [`entry_frame_encoder`] with an authority table.
pub fn personal_frame_encoder(codec: Arc<dyn crate::codec::AhWireCodec>, gen: u8) -> PersonalEncoder {
    Arc::new(move |authority, clients: &[SensorClientRef]| {
        let frame = d1_oracle::sensor::SensorEntryFrame { gen, authority, init: true, entries: clients.to_vec() };
        codec.encode_sensor_entries(&frame).map(|(bytes, _)| bytes).map_err(|e| format!("personal frame: {e}"))
    })
}

/// A region's list for one joining client: its player record (the players group's record
/// `slot`) names the client's key, as the live instance's did (records 1-15 stayed default).
pub fn personal_clients(list: &[SensorClientRef], identity: &[u8], slot: i16) -> Vec<SensorClientRef> {
    use crate::row_encoders as re;
    let key = re::player_key_of_identity(identity);
    list.iter()
        .cloned()
        .map(|mut c| {
            if let Some(key) = key {
                if c.name_hash == re::PUBLIC_PLAYERS_GROUP && c.name_i8 == re::KIND_PLAYER_BUNDLE && c.name_sub == slot && c.has_a {
                    c.a_value = Some((re::TAG_PLAYER_BUNDLE, re::player_bundle_image(key, false)));
                }
            }
            c
        })
        .collect()
}

/// How many player records a public instance's players group has (`0xEAAF16E2` kind `0xC`, 0..15).
pub const PUBLIC_PLAYER_RECORDS: usize = 16;

/// One player record of a shared public instance: its current A image, and when it last changed.
#[derive(Debug, Clone)]
struct SlotRecord {
    image: Vec<u8>,
    version: u64,
    /// A member holds the slot (false: the record went back to its default when it left).
    present: bool,
}

#[derive(Debug, Default)]
struct HostRecords {
    slots: BTreeMap<usize, SlotRecord>,
}

/// The players group's records of every shared public instance, by host id, shared by every
/// connection. The live host kept one list per instance: record N is the member in peer slot N,
/// naming it at `A+0x40`, and a leave put the record's A back to the default. Each connection
/// keeps its own cursor (`PublicHost::seen`) and sends the others' changes as A-only deltas.
#[derive(Debug, Default)]
pub struct PublicRecords {
    hosts: HashMap<u64, HostRecords>,
    /// One counter for every host, never reset: a cursor left over from a host entry that was
    /// removed (every member left) can never shadow a newer record of a re-created entry.
    next_version: u64,
}

pub type SharedRecords = Arc<Mutex<PublicRecords>>;

impl PublicRecords {
    /// Put `image` into record `slot` of `host`'s list. True when it changed.
    fn set(&mut self, host: u64, slot: usize, image: Vec<u8>) -> bool {
        let h = self.hosts.entry(host).or_default();
        if h.slots.get(&slot).is_some_and(|r| r.present && r.image == image) {
            return false;
        }
        self.next_version += 1;
        let version = self.next_version;
        self.hosts.entry(host).or_default().slots.insert(slot, SlotRecord { image, version, present: true });
        true
    }

    /// The member in `slot` left: its record goes back to the default image (identity zero).
    /// Only if the record still names `key`: a later member that already took the slot keeps it.
    fn leave(&mut self, host: u64, slot: usize, key: Option<[u8; 8]>) -> bool {
        // A member with no player key named no record, so it never resets one (it could be a
        // later member's that took the freed slot).
        let Some(key) = key else { return false };
        let Some(h) = self.hosts.get(&host) else { return false };
        if !h.slots.get(&slot).is_some_and(|r| r.present && r.image.get(0x40..0x48) == Some(&key[..])) {
            return false;
        }
        self.next_version += 1;
        let version = self.next_version;
        let Some(h) = self.hosts.get_mut(&host) else { return false };
        let image = crate::row_encoders::player_bundle_image([0; 8], false);
        h.slots.insert(slot, SlotRecord { image, version, present: false });
        if h.slots.values().all(|r| !r.present) {
            self.hosts.remove(&host);
        }
        true
    }

    /// Every record a member holds except `own`'s: what a joiner's full list carries. Marks every
    /// record (the defaults too) as seen.
    fn snapshot(&self, host: u64, own: Option<usize>, seen: &mut BTreeMap<usize, u64>) -> Vec<(usize, Vec<u8>)> {
        let Some(h) = self.hosts.get(&host) else { return Vec::new() };
        let mut out = Vec::new();
        for (&slot, r) in &h.slots {
            seen.insert(slot, r.version);
            if r.present && Some(slot) != own {
                out.push((slot, r.image.clone()));
            }
        }
        out
    }

    /// The records other than `own`'s that changed since `seen`, marked seen.
    fn changed(&self, host: u64, own: Option<usize>, seen: &mut BTreeMap<usize, u64>) -> Vec<(usize, Vec<u8>)> {
        let Some(h) = self.hosts.get(&host) else { return Vec::new() };
        let mut out = Vec::new();
        for (&slot, r) in &h.slots {
            if Some(slot) != own && seen.get(&slot).is_none_or(|&v| v < r.version) {
                seen.insert(slot, r.version);
                out.push((slot, r.image.clone()));
            }
        }
        out
    }

    /// Record `slot`'s current image, if a member holds it.
    pub fn image(&self, host: u64, slot: usize) -> Option<Vec<u8>> {
        self.hosts.get(&host)?.slots.get(&slot).filter(|r| r.present).map(|r| r.image.clone())
    }
}

/// The players group record a peer slot is (record N for slot N). None for a slot beyond the 16
/// records (logged once through `logged`).
fn record_slot_of(peer_slot: Option<usize>, host: u64, logged: &mut bool) -> Option<usize> {
    let slot = peer_slot.unwrap_or(0);
    if slot < PUBLIC_PLAYER_RECORDS {
        return Some(slot);
    }
    if !std::mem::replace(logged, true) {
        tracing::warn!("⚠ public instance {host:#018x}: peer slot {slot} has no player record (the players group has {PUBLIC_PLAYER_RECORDS})");
    }
    None
}

fn is_player_record(c: &SensorClientRef, slot: usize) -> bool {
    use crate::row_encoders as re;
    c.name_hash == re::PUBLIC_PLAYERS_GROUP && c.name_i8 == re::KIND_PLAYER_BUNDLE && c.name_sub as usize == slot && c.has_a
}

/// Lay other members' player records over a joiner's list (their current A; B stays the list's).
pub fn overlay_member_records(clients: &mut [SensorClientRef], others: &[(usize, Vec<u8>)]) {
    for (slot, image) in others {
        if let Some(c) = clients.iter_mut().find(|c| is_player_record(c, *slot)) {
            c.a_value = Some((crate::row_encoders::TAG_PLAYER_BUNDLE, image.clone()));
        }
    }
}

/// ⚠ **PLACEHOLDER**: how long after an instance starts its chests and resource nodes show. The
/// restored scripts' notes put the Cosmodrome's at about a minute; nothing here was measured by us.
pub const PLACEHOLDER_LOOT_DELAY: std::time::Duration = std::time::Duration::from_secs(60);

/// What a region's instance runs besides its sensor list: its bundles and its chests and resource
/// nodes, read from the region's list.
#[derive(Debug, Clone)]
pub struct RegionPlan {
    pub bundles: Vec<(u32, BundleRole)>,
    pub loot: Vec<(u32, i16, LootKind)>,
}

impl RegionPlan {
    /// The plan for a list: every group after the players is a bundle; every kind-`0x4` record of a
    /// chest or resource-node bundle is one loot object. Loot inferred only from its shape
    /// ([`BundleRole::LootInferred`]) is left out: whether it is a chest or a node is not known.
    pub fn from_list(list: &PublicRegionList) -> Self {
        let mut kinds: Vec<(u32, BTreeMap<u8, usize>)> = Vec::new();
        for c in &list.clients {
            match kinds.iter_mut().find(|(h, _)| *h == c.name_hash) {
                Some((_, k)) => *k.entry(c.name_i8).or_insert(0) += 1,
                None => kinds.push((c.name_hash, BTreeMap::from([(c.name_i8, 1)]))),
            }
        }
        let bundles: Vec<(u32, BundleRole)> = kinds
            .iter()
            .map(|(h, k)| (*h, bundle_role(*h, k)))
            .filter(|(_, r)| *r != BundleRole::Players)
            .collect();
        let loot = list
            .clients
            .iter()
            .filter(|c| c.name_i8 == 0x4)
            .filter_map(|c| match bundles.iter().find(|(h, _)| *h == c.name_hash)?.1 {
                BundleRole::Chests => Some((c.name_hash, c.name_sub, LootKind::Chest)),
                BundleRole::ResourceNodes => Some((c.name_hash, c.name_sub, LootKind::ResourceNode)),
                _ => None,
            })
            .collect();
        Self { bundles, loot }
    }
}

/// The services an instance's open world calls: stream A2's script bridge and stream M's rewards.
#[derive(Clone)]
pub struct OpenWorldServices {
    pub bridge: Arc<Mutex<dyn BubbleScriptBridge + Send>>,
    pub rewards: Arc<Mutex<dyn ActivityRewards + Send>>,
}

/// One running instance's open world: its event rotations, its loot and its patrol beacons.
#[derive(Debug, Clone)]
pub struct InstanceWorld {
    pub key: InstanceKey,
    pub events: Vec<PublicEventRunner>,
    pub loot: LootField,
    pub patrol: PatrolBoard,
    /// Stream O3: every completed event's incident set, in order
    /// (`public_events::completion_incidents`), for each connection to send its client once.
    pub completions: Vec<&'static [u32]>,
}

/// The completion incidents of the `Ended` notices in `notices`.
fn completions_of(notices: &[EventNotice]) -> impl Iterator<Item = &'static [u32]> + '_ {
    notices.iter().filter_map(|n| match n {
        EventNotice::Ended { result, .. } => Some(crate::public_events::completion_incidents(*result)).filter(|s| !s.is_empty()),
        _ => None,
    })
}

/// `D1_AH_SCRIPTS_INTERACTABLE`: what the mission bridge routes to this public instance, and what
/// the instance holds of it. The live mission host did not name the public bubble's rows: the
/// region's public host served them (the placements already configured, the filters with their flag
/// predicates) and carried the activity flag in its own player row. Our mission script writes those
/// rows on the mission host, where the list does not name them; the bridge routes them here
/// ([`crate::script_bridge::PublicRowLinks`]) and this instance serves them as its own udt 5 deltas.
///
/// Our mechanism, not the live one: the live public host set the flag about 0.6 s after the client
/// echoed its mission player row to it (udt 6), which we do not decode; the flag here follows the
/// mission bridge's own flag state, so the timing differs by about that much.
///
/// One per connection: a clone starts empty.
#[derive(Debug, Default)]
pub struct PublicRows {
    on: bool,
    inbox: PublicInboxRef,
    mission_host: u64,
    /// The list's shape (has A, has B) for each key it names: only these are served.
    shape: HashMap<RowKey, (bool, bool)>,
    /// Current routed values (and the client's player row once seeded).
    values: BTreeMap<RowKey, Row>,
    dirty: BTreeSet<RowKey>,
    /// The keys the bridge actually routed (a re-send repeats these, not the seeded player row).
    routed: BTreeSet<RowKey>,
    flags: Vec<u32>,
    flags_pending: bool,
    /// The client's own player row: the players group's record at its membership peer slot.
    player: Option<RowKey>,
    logged: BTreeSet<RowKey>,
    /// `D1_AH_PUBLIC_GROW`: routed rows the served list did not name when they arrived; they are
    /// taken again when a grown list names them.
    unlisted: BTreeMap<RowKey, Row>,
    /// `D1_AH_PUBLIC_GROW` is on: park unlisted routed rows (off: they are dropped, as before).
    park: bool,
}

impl Clone for PublicRows {
    fn clone(&self) -> Self {
        Self { on: self.on, park: self.park, ..Self::default() }
    }
}

/// The region a bubble key names.
fn region_of(key: InstanceKey) -> Option<u32> {
    match key {
        InstanceKey::Bubble { region, .. } => Some(region),
        InstanceKey::Social(_) => None,
    }
}

fn key_of(c: &SensorClientRef) -> RowKey {
    RowKey { group: c.name_hash, kind: c.name_i8, index: c.name_sub }
}

impl PublicRows {
    fn register(&mut self, mission_host: u64, list: &[SensorClientRef], slot: i16) {
        self.mission_host = mission_host;
        self.unlisted.clear();
        self.shape = list.iter().map(|c| (key_of(c), (c.has_a, c.has_b))).collect();
        self.player = Some(RowKey { group: PUBLIC_PLAYERS_GROUP, kind: crate::row_encoders::KIND_PLAYER_BUNDLE, index: slot })
            .filter(|k| self.shape.contains_key(k));
        public_row_links().register(mission_host, &self.inbox);
    }

    fn registered(&self) -> bool {
        self.on && self.mission_host != 0
    }

    /// `D1_AH_PUBLIC_GROW`: the served list changed (grown, or back to the first one): only its rows
    /// are served. Routed rows it no longer names wait in `unlisted` for a list that names them.
    fn set_shape(&mut self, list: &[SensorClientRef]) {
        self.shape = list.iter().map(|c| (key_of(c), (c.has_a, c.has_b))).collect();
        let gone: Vec<RowKey> = self.values.keys().filter(|k| !self.shape.contains_key(k)).copied().collect();
        for k in gone {
            if let Some(r) = self.values.remove(&k) {
                if self.routed.remove(&k) {
                    self.unlisted.insert(k, r);
                }
            }
            self.dirty.remove(&k);
        }
    }

    /// A grown list could not be built: back to `list`'s shape, with every routed row still listed due again.
    fn rollback_shape(&mut self, list: &[SensorClientRef]) {
        self.set_shape(list);
        let due: Vec<RowKey> = self.routed.iter().filter(|k| self.values.contains_key(k)).copied().collect();
        self.dirty.extend(due);
        // The failed frame's overlay consumed a pending flag update: it is due again.
        if !self.flags.is_empty() && self.player.is_some_and(|k| self.values.contains_key(&k)) {
            self.flags_pending = true;
            self.dirty.extend(self.player);
        }
    }

    /// Take what the bridge routed since the last call.
    fn drain(&mut self, host_id: u64) {
        let (rows, flags) = {
            let mut i = self.inbox.lock().unwrap_or_else(|e| e.into_inner());
            let PublicInbox { rows, flags } = &mut *i;
            (std::mem::take(rows), flags.take())
        };
        let held = std::mem::take(&mut self.unlisted);
        for (key, mut row) in held.into_iter().chain(rows) {
            let Some(&(has_a, has_b)) = self.shape.get(&key) else {
                if self.park {
                    self.unlisted.insert(key, row);
                }
                continue;
            };
            reshape(&mut row, has_a, has_b);
            if self.values.get(&key) == Some(&row) {
                continue;
            }
            if self.logged.insert(key) {
                tracing::info!("⭐ public instance {host_id:#x}: serves the mission's {key} (D1_AH_SCRIPTS_INTERACTABLE)");
            } else {
                tracing::debug!("public instance {host_id:#x}: serves the mission's {key} (D1_AH_SCRIPTS_INTERACTABLE)");
            }
            self.values.insert(key, row);
            self.dirty.insert(key);
            self.routed.insert(key);
        }
        if let Some(f) = flags {
            self.flags = f;
            self.flags_pending = true;
        }
        self.apply_flags(host_id);
    }

    /// Put the flag list into the player row (`+0x4C` count, `+0x50` hashes, capacity 8).
    fn apply_flags(&mut self, host_id: u64) {
        if !self.flags_pending {
            return;
        }
        let Some(key) = self.player else { return };
        let Some(mut row) = self.values.get(&key).cloned() else { return };
        self.flags_pending = false;
        let Some((_, image)) = row.a.as_mut() else { return };
        let Some(n) = crate::row_encoders::set_player_flags(image, &self.flags) else { return };
        if self.values.get(&key) == Some(&row) {
            return;
        }
        tracing::info!("⭐ public instance {host_id:#x}: player row flags {n} (mission host {:#x})", self.mission_host);
        self.values.insert(key, row);
        self.dirty.insert(key);
    }

    /// The first full list: seed the player row from the client's own record, then lay every
    /// routed value over `clients` (the instance's list for this client).
    fn overlay(&mut self, host_id: u64, clients: &mut [SensorClientRef]) {
        if let Some(c) = self.player.and_then(|k| clients.iter().find(|c| key_of(c) == k)) {
            if c.a_value.is_some() {
                self.values.entry(key_of(c)).or_insert_with(|| Row::from_client(c).1);
            }
        }
        self.drain(host_id);
        for c in clients.iter_mut() {
            if let Some(r) = self.values.get(&key_of(c)) {
                c.a_value = r.a.clone();
                c.b_value = r.b.clone();
            }
        }
        self.dirty.clear();
    }

    /// The client's own player record's A image as this connection holds it (flags applied).
    fn own_image(&self) -> Option<Vec<u8>> {
        let row = self.values.get(&self.player?)?;
        row.a.as_ref().map(|(_, image)| image.clone())
    }

    /// The rows that changed since the last frame, as list entries.
    fn take_delta(&mut self, host_id: u64) -> Vec<SensorClientRef> {
        self.drain(host_id);
        let dirty = std::mem::take(&mut self.dirty);
        dirty.into_iter().filter_map(|k| Some(self.values.get(&k)?.to_client(k))).collect()
    }

    fn requeue(&mut self, clients: &[SensorClientRef]) {
        self.dirty.extend(clients.iter().map(key_of));
    }

    /// The client's replica was just reset to the list's defaults by a full re-send: every routed
    /// value (and the player row, when it carries flags) is due again. Returns how many rows are
    /// due; with nothing routed and no flags it is a no-op.
    fn mark_resend(&mut self) -> usize {
        let flagged = !self.flags.is_empty() && self.player.is_some_and(|k| self.values.contains_key(&k));
        if self.routed.is_empty() && !flagged {
            return 0;
        }
        self.dirty.extend(self.routed.iter().filter(|k| self.values.contains_key(k)).copied());
        if flagged {
            self.flags_pending = true;
            self.dirty.extend(self.player);
        }
        self.dirty.len()
    }
}

/// The public-host state one activity-host connection carries.
#[derive(Clone)]
pub struct PublicHost {
    /// Every public region's frame, built once at setup (an `Err` names why one could not be).
    frames: Arc<HashMap<InstanceKey, Result<Vec<u8>, String>>>,
    /// Shared by every connection (and, later, by matchmaking).
    registry: Arc<Mutex<PublicRegistry>>,
    role: Option<HostRole>,
    /// The joined client's identity (the registry's key), and its 8-byte key (the open world's).
    identity: crate::rewards::CharacterRef,
    character: u64,
    selected: Option<InstanceKey>,
    /// The open-world layer, when the host was given one ([`Self::with_open_world`]).
    plans: Arc<HashMap<InstanceKey, RegionPlan>>,
    services: Option<OpenWorldServices>,
    /// Every running instance's open world, by host id, shared by every connection.
    worlds: Arc<Mutex<HashMap<u64, InstanceWorld>>>,
    host_id: u64,
    /// Each world's PUBLIC checksum (`worlds.tsv`, stream E), published by a public instance.
    public_checksums: Arc<HashMap<String, u32>>,
    /// Stream O3: how many of the instance's event completions this connection has sent.
    completions_seen: usize,
    /// The last (CURRENT, TARGET) regions a udt 21 named while no list was picked, so each new
    /// pair is logged once (run fg6: the instance picked nothing and said nothing).
    last_report: Option<(Option<u32>, Option<u32>)>,
    /// Each region's list and the per-client encoder ([`Self::with_personal_frames`]); without
    /// them the prebuilt entry-only frame is served.
    lists: Arc<HashMap<InstanceKey, Vec<SensorClientRef>>>,
    personal: Option<PersonalEncoder>,
    /// `D1_AH_SCRIPTS_INTERACTABLE`: the mission bridge's rows and flags served here.
    routed: PublicRows,
    /// Every shared instance's player records, shared by every connection.
    records: SharedRecords,
    /// This connection's membership peer slot in the shared instance (None: not shared, slot 0).
    peer_slot: Option<usize>,
    /// The record versions this connection has sent or been given, by slot.
    seen: BTreeMap<usize, u64>,
    /// Whether this connection has joined the shared records (it sends and takes record deltas).
    record_held: bool,
    slot_overflow_logged: bool,
    /// `D1_AH_PUBLIC_GROW`: each region's grown list ([`Self::with_grown`]); empty = knob off.
    grown: Arc<HashMap<InstanceKey, Vec<SensorClientRef>>>,
    /// The CURRENT region of the client's last udt 21 that named one.
    last_current: Option<u32>,
    /// The grown list is the one being served now.
    serving_grown: bool,
    /// The bubble count the join grant covers, kept for the re-sent lists.
    join_bubbles: Option<usize>,
}

impl std::fmt::Debug for PublicHost {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("PublicHost")
            .field("regions", &self.frames.len())
            .field("role", &self.role)
            .field("selected", &self.selected)
            .finish()
    }
}

impl PublicHost {
    /// Build every list's frame now (see [`FrameEncoder`]).
    pub fn build_frames(lists: &[PublicRegionList], encode: &FrameEncoder) -> HashMap<InstanceKey, Result<Vec<u8>, String>> {
        lists.iter().map(|l| (l.key, encode(&l.clients))).collect()
    }

    pub fn new(frames: Arc<HashMap<InstanceKey, Result<Vec<u8>, String>>>, registry: Arc<Mutex<PublicRegistry>>) -> Self {
        Self {
            frames,
            registry,
            role: None,
            identity: crate::rewards::CharacterRef { identity: Vec::new() },
            character: 0,
            selected: None,
            plans: Arc::new(HashMap::new()),
            services: None,
            worlds: Arc::new(Mutex::new(HashMap::new())),
            host_id: 0,
            public_checksums: Arc::new(HashMap::new()),
            last_report: None,
            completions_seen: 0,
            lists: Arc::new(HashMap::new()),
            personal: None,
            routed: PublicRows { on: crate::script_bridge::interactable_knob(), ..PublicRows::default() },
            records: Arc::new(Mutex::new(PublicRecords::default())),
            peer_slot: None,
            seen: BTreeMap::new(),
            record_held: false,
            slot_overflow_logged: false,
            grown: Arc::new(HashMap::new()),
            last_current: None,
            serving_grown: false,
            join_bubbles: None,
        }
    }

    /// The membership peer slot the shared instance gave this connection at its join
    /// (`group::GroupLink::slot`). Without shared instances it stays unset and the slot is 0.
    pub fn set_peer_slot(&mut self, slot: Option<usize>) {
        self.peer_slot = slot;
    }

    /// Put this connection's record back to the default and tell the shared list, once: a leave
    /// message, a connectivity failure or the connection ending ([`Drop`]), whichever comes first.
    fn release_record(&mut self) {
        if !std::mem::take(&mut self.record_held) {
            return;
        }
        let slot = self.peer_slot.unwrap_or(0);
        let key = crate::row_encoders::player_key_of_identity(&self.identity.identity);
        if let Ok(mut r) = self.records.lock() {
            if r.leave(self.host_id, slot, key) {
                tracing::info!("⭐ public instance {:#018x}: player record {slot} back to the default (the member left)", self.host_id);
            }
        }
        self.seen.clear();
    }

    /// This connection's own record changed here (the mission's flags): tell the shared list.
    fn publish_own(&mut self) {
        let slot = self.peer_slot.unwrap_or(0);
        if !self.record_held || slot >= PUBLIC_PLAYER_RECORDS {
            return;
        }
        if let Some(image) = self.routed.own_image() {
            if let Ok(mut r) = self.records.lock() {
                r.set(self.host_id, slot, image);
            }
        }
    }

    /// Other members' record changes since this connection last sent them, as A-only entries.
    fn take_records_delta(&mut self) -> Vec<SensorClientRef> {
        let (Some(key), true) = (self.selected, self.record_held) else { return Vec::new() };
        let Some(list) = self.lists.get(&key) else { return Vec::new() };
        let own = self.peer_slot.unwrap_or(0);
        let changed = match self.records.lock() {
            Ok(r) => r.changed(self.host_id, Some(own), &mut self.seen),
            Err(_) => return Vec::new(),
        };
        let mut out = Vec::new();
        for (slot, image) in changed {
            let Some(template) = list.iter().find(|c| is_player_record(c, slot)) else { continue };
            let named = image.get(0x40..0x48).is_some_and(|k| k.iter().any(|b| *b != 0));
            let mut c = template.clone();
            c.a_value = Some((crate::row_encoders::TAG_PLAYER_BUNDLE, image));
            c.b_value = None;
            tracing::info!(
                "⭐ public instance {:#018x}: player record {slot} {} (A-only delta to the member at peer slot {own})",
                self.host_id,
                if named { "names a joined member" } else { "reset to the default (the member left)" }
            );
            out.push(c);
        }
        out
    }

    /// Tests: replaces the knob (`D1_AH_SCRIPTS_INTERACTABLE`) for the mission rows served here.
    pub fn set_interactable(&mut self, on: bool) {
        self.routed.on = on;
    }

    /// `D1_AH_SCRIPTS_INTERACTABLE`: the changed mission rows (and the player row's flags), as
    /// entries for one udt 5 delta; empty until this is a registered public instance.
    pub fn take_routed_delta(&mut self) -> Vec<SensorClientRef> {
        let mut out = if self.routed.registered() {
            let host = self.host_id;
            self.routed.take_delta(host)
        } else {
            Vec::new()
        };
        // The player record's flags (applied by the drain above) reach the other members too, and
        // the other members' record changes reach this client.
        self.publish_own();
        out.extend(self.take_records_delta());
        out
    }

    /// A full udt 5 list just went out, which put the client's copy of every row back to the
    /// list's defaults: the mission's rows and the player row's flags are due again as the next
    /// routed delta. Returns how many rows are due (0: nothing routed, nothing to send).
    pub fn mark_routed_resend(&mut self) -> usize {
        if !self.routed.registered() {
            return 0;
        }
        self.routed.mark_resend()
    }

    /// A delta's entries that could not be built or sent: due again.
    pub fn requeue_routed(&mut self, clients: &[SensorClientRef]) {
        self.routed.requeue(clients);
        for c in clients.iter().filter(|c| c.name_hash == PUBLIC_PLAYERS_GROUP && c.name_i8 == crate::row_encoders::KIND_PLAYER_BUNDLE) {
            self.seen.remove(&(c.name_sub as usize));
        }
    }

    /// The entries as one frame (no authority table), through the personal encoder; the caller
    /// stamps it (`init = 0`).
    pub fn encode_routed_delta(&self, clients: &[SensorClientRef]) -> Result<Vec<u8>, String> {
        let encode = self.personal.as_ref().ok_or("no encoder on this public host")?;
        encode(None, clients)
    }

    /// Serve each joining client its own frame (F32): the join grant and its player record, from
    /// `lists` through `encode`.
    pub fn with_personal_frames(mut self, lists: &[PublicRegionList], encode: PersonalEncoder) -> Self {
        self.lists = Arc::new(lists.iter().map(|l| (l.key, l.clients.clone())).collect());
        self.personal = Some(encode);
        self
    }

    /// The worlds' PUBLIC checksums (`scenario_record+0x10`, `worlds.tsv`'s `public_checksum`).
    /// A public instance of a listed world publishes it at `global_activity_state+0x5C` instead of
    /// the mission's PRIVATE one: the activity client of a public bubble is `[AC PUBLIC ...]`
    /// (notes/ps4-56578-public-instances-2026-11-05.md). Not measured on the wire yet.
    pub fn with_public_checksums(mut self, checksums: HashMap<String, u32>) -> Self {
        self.public_checksums = Arc::new(checksums);
        self
    }

    /// The PUBLIC checksum of `world`, when the table has it.
    pub fn public_checksum(&self, world: &str) -> Option<u32> {
        self.public_checksums.get(world).copied()
    }

    /// Run each instance's open world: start its bundles through the bridge, rotate its public
    /// events, and keep its loot and patrol beacons, reporting rewards to `services.rewards`. The
    /// worlds are kept per instance and shared by every connection to it.
    pub fn with_open_world(mut self, lists: &[PublicRegionList], services: OpenWorldServices) -> Self {
        self.plans = Arc::new(lists.iter().map(|l| (l.key, RegionPlan::from_list(l))).collect());
        self.services = Some(services);
        self
    }

    /// Look at this connection's instance's open world.
    pub fn with_world<R>(&self, f: impl FnOnce(&InstanceWorld) -> R) -> Option<R> {
        self.worlds.lock().ok()?.get(&self.host_id).map(f)
    }

    fn world_mut<R>(&self, f: impl FnOnce(&mut InstanceWorld, &OpenWorldServices) -> Result<R, String>) -> Result<R, String> {
        let services = self.services.as_ref().ok_or("no open world on this host")?;
        let mut worlds = self.worlds.lock().map_err(|e| e.to_string())?;
        let world = worlds.get_mut(&self.host_id).ok_or("no instance running")?;
        f(world, services)
    }

    /// Start the instance's open world once its place is known (once per instance: a second
    /// connection to the same instance finds it running).
    fn start_world(&mut self, key: InstanceKey, host_id: u64, now: Instant) {
        self.host_id = host_id;
        let (Some(services), Some(plan)) = (self.services.clone(), self.plans.get(&key).cloned()) else { return };
        let Ok(mut worlds) = self.worlds.lock() else { return };
        // Stream O3: a connection that arrives later is sent only the events that end from now on.
        self.completions_seen = worlds.get(&host_id).map_or(0, |w| w.completions.len());
        if worlds.contains_key(&host_id) {
            return;
        }
        let bundles: Vec<u32> = plan.bundles.iter().map(|(h, _)| *h).collect();
        if let Ok(mut b) = services.bridge.lock() {
            if let Err(e) = b.start_bundles(host_id, &bundles) {
                tracing::warn!("⚠ public instance {host_id:#018x}: bundles not started: {e}");
            }
        }
        let events = bundles
            .iter()
            .filter_map(|&b| schedule_for(b))
            .map(|s| PublicEventRunner::new(host_id, s, now))
            .collect();
        let loot = LootField::new(now, plan.loot.iter().map(|&(b, i, k)| (b, i, k, PLACEHOLDER_LOOT_DELAY)));
        let patrol = match key {
            InstanceKey::Bubble { destination, region } => PatrolBoard::new(
                &PLACEHOLDER_BEACONS
                    .iter()
                    .copied()
                    .filter(|&(d, r, _, _)| d == destination && r == region)
                    .collect::<Vec<_>>(),
            ),
            InstanceKey::Social(_) => PatrolBoard::default(),
        };
        worlds.insert(host_id, InstanceWorld { key, events, loot, patrol, completions: Vec::new() });
    }

    /// Advance the instance's event rotations. Called from the host's tick; any connection to the
    /// instance may call it, and a second call at the same time does nothing more.
    pub fn tick(&self, now: Instant) {
        let host = self.host_id;
        let _ = self.world_mut(|world, services| {
            let mut bridge = services.bridge.lock().map_err(|e| e.to_string())?;
            let mut rewards = services.rewards.lock().map_err(|e| e.to_string())?;
            let mut ended = Vec::new();
            for run in &mut world.events {
                for n in run.tick(now, &mut *bridge, &mut *rewards) {
                    tracing::info!("⭐ public instance {host:#018x}: {n:?}");
                    ended.push(n);
                }
            }
            world.completions.extend(completions_of(&ended));
            Ok(())
        });
    }

    /// The bridge reports that `character` engaged a running event of `bundle`.
    pub fn report_engagement(&self, bundle: u32, character: u64) {
        let _ = self.world_mut(|world, _| {
            if let Some(run) = world.events.iter_mut().find(|r| r.bundle() == bundle) {
                run.on_engagement(character);
            }
            Ok(())
        });
    }

    /// The bridge reports that `bundle`'s running event ended.
    pub fn report_event_finished(&self, bundle: u32, result: EventResult, now: Instant) -> Vec<EventNotice> {
        self.world_mut(|world, services| {
            let run = world.events.iter_mut().find(|r| r.bundle() == bundle).ok_or("no such bundle")?;
            let mut rewards = services.rewards.lock().map_err(|e| e.to_string())?;
            let notices = run.on_script_finished(result, now, &mut *rewards);
            world.completions.extend(completions_of(&notices));
            Ok(notices)
        })
        .unwrap_or_default()
    }

    /// Stream O3: the completion incidents of events that ended since this connection last asked
    /// (gold 1918, 3077, 732; silver 1918, 3076), for its client.
    pub fn take_completion_incidents(&mut self) -> Vec<u32> {
        let seen = self.completions_seen;
        let Ok(new) = self.world_mut(|world, _| Ok(world.completions.get(seen..).unwrap_or_default().to_vec())) else { return Vec::new() };
        self.completions_seen += new.len();
        new.into_iter().flatten().copied().collect()
    }

    /// A character opens a chest or harvests a node in this instance.
    pub fn open_loot(&self, character: u64, bundle: u32, index: i16, now: Instant) -> Result<(), String> {
        self.world_mut(|world, services| {
            let mut rewards = services.rewards.lock().map_err(|e| e.to_string())?;
            world.loot.open(character, bundle, index, now, 0, &mut *rewards)
        })
    }

    /// Accept a patrol beacon's mission in this instance.
    pub fn patrol_accept(&self, character: u64, beacon: u32) -> Result<(), String> {
        self.world_mut(|world, _| world.patrol.accept(character, beacon))
    }

    /// A character's patrol progress (a kill, a scan, an item). Returns whether it completed.
    pub fn patrol_progress(&self, character: u64, amount: u32) -> Result<bool, String> {
        self.world_mut(|world, services| {
            let mut rewards = services.rewards.lock().map_err(|e| e.to_string())?;
            world.patrol.progress(character, amount, &mut *rewards)
        })
    }

    pub fn role(&self) -> Option<HostRole> {
        self.role
    }

    /// The mission host this public instance's join named.
    pub fn mission_host(&self) -> Option<u64> {
        match self.role {
            Some(HostRole::PublicInstance { mission_host, .. }) => Some(mission_host),
            _ => None,
        }
    }

    pub fn is_public_instance(&self) -> bool {
        self.role.is_some_and(HostRole::is_public_instance)
    }

    pub fn selected(&self) -> Option<InstanceKey> {
        self.selected
    }

    pub fn registry(&self) -> &Arc<Mutex<PublicRegistry>> {
        &self.registry
    }

    /// The client's join: note what this connection is.
    ///
    /// A mission-type join to a social space's world (`world`, the activity's world name) is that
    /// space's shared instance: it is registered under [`InstanceKey::Social`] and its open world
    /// starts, while the world itself is still served by the world table (the Tower's lists).
    pub fn on_join(&mut self, join_request: &[u8], world: &str, host_id: u64, now: Instant) -> HostRole {
        let role = role_of_join(join_request);
        self.role = Some(role);
        self.character = character_of_join(join_request);
        self.identity = identity_of_join(join_request);
        crate::rewards::remember_identity(&self.identity);
        self.selected = None;
        self.host_id = host_id;
        match role {
            HostRole::PublicInstance { kind, mission_host } => tracing::info!(
                "⭐ public instance: the join names mission host {mission_host:#018x} ({kind:?}); serving no region                  records and no mission steps, and waiting for the client's slice set to pick the region's list"
            ),
            HostRole::Mission { kind, .. } => {
                // Stream O3: the player's destination, for the responder's bubble placement.
                if let Some(d) = Destination::from_world_name(world) {
                    if let Ok(mut r) = self.registry.lock() {
                        r.note_mission(&self.identity, d);
                        crate::public_registry::sync_with_responder(&mut r);
                    }
                }
                if let Some(space) = SocialSpace::from_world_name(world) {
                    let key = InstanceKey::Social(space);
                    self.selected = Some(key);
                    let joined = self.registry.lock().ok().map(|mut r| {
                        crate::public_registry::sync_with_responder(&mut r);
                        let j = r.attach(host_id, key, self.identity.clone(), now);
                        crate::public_registry::sync_with_responder(&mut r);
                        j
                    });
                    tracing::info!("⭐ social space {space:?} on host {host_id:#018x} (session {kind:?}, {joined:?})");
                    self.start_world(key, host_id, now);
                }
            }
        }
        role
    }

    /// [`Self::personal_frame`], undone when it fails: the members' record cursor is put back and the
    /// routed rows go back to `rollback_to`'s shape (the list the client still holds), due again.
    fn try_frame(&mut self, list: &[SensorClientRef], host_id: u64, bubbles: Option<usize>, rollback_to: &[SensorClientRef]) -> Option<Vec<u8>> {
        let seen = self.seen.clone();
        let frame = self.personal_frame(list, host_id, bubbles);
        if frame.is_none() {
            self.seen = seen;
            self.routed.rollback_shape(rollback_to);
        }
        frame
    }

    /// The joining client's own frame of `list`: the join grant, its key in its player record, the
    /// other members' records as they stand and the mission's routed rows, through the personal
    /// encoder. `None` without an encoder, or when the frame could not be built (the caller falls
    /// back to the shared one).
    fn personal_frame(&mut self, list: &[SensorClientRef], host_id: u64, bubbles: Option<usize>) -> Option<Vec<u8>> {
        let encode = self.personal.clone()?;
        let identity = self.identity.identity.clone();
        let authority = crate::row_encoders::machine_of_identity(&identity)
            .zip(bubbles)
            .map(|(m, n)| d1_oracle::sensor::SensorAuthority::join_grant(m, n));
        let record = record_slot_of(self.peer_slot, host_id, &mut self.slot_overflow_logged);
        let slot = self.peer_slot.unwrap_or(0).min(i16::MAX as usize) as i16;
        let mut clients = personal_clients(list, &identity, slot);
        let own_image = record.and_then(|own| {
            clients
                .iter()
                .find(|c| is_player_record(c, own))
                .and_then(|c| c.a_value.as_ref().map(|(_, i)| i.clone()))
                .filter(|_| crate::row_encoders::player_key_of_identity(&identity).is_some())
        });
        if let Ok(mut r) = self.records.lock() {
            // The other members' records as they stand, also for a member with no record of its own.
            let others = r.snapshot(host_id, record, &mut self.seen);
            overlay_member_records(&mut clients, &others);
            if let (Some(own), Some(image)) = (record, own_image) {
                r.set(host_id, own, image);
                tracing::info!(
                    "⭐ public instance {host_id:#018x}: player record {own} names the client (peer slot {own}); {} other member record(s) in its list",
                    others.len()
                );
            }
            self.record_held = true;
        }
        if self.routed.registered() {
            self.routed.overlay(host_id, &mut clients);
        }
        match encode(authority.clone(), &clients) {
            Ok(frame) => {
                tracing::info!(
                    "⭐ public instance {host_id:#018x}: the client's own frame: {}, and its player record (F32)",
                    if authority.is_some() { "the join grant" } else { "no grant (no bubble count)" }
                );
                Some(frame)
            }
            Err(e) => {
                tracing::warn!("⚠ public instance {host_id:#018x}: the client's own frame not built ({e}); the shared one is served");
                None
            }
        }
    }

    /// The client's udt 21 on a public instance: once it names a public region of `world`'s
    /// destination this host has a list for, register the instance and return the region's frame
    /// (once). `Err` is a region with a list whose frame could not be built.
    pub fn on_slice_report(
        &mut self,
        world: &str,
        udt21: &[u8],
        host_id: u64,
        bubbles: Option<usize>,
        now: Instant,
    ) -> Option<Result<(InstanceKey, Vec<u8>), String>> {
        if !self.is_public_instance() || self.selected.is_some() {
            return None;
        }
        let (current, target) = slice_regions(udt21);
        let Some(destination) = Destination::from_world_name(world) else {
            if self.last_report.replace((current, target)) != Some((current, target)) {
                tracing::warn!("⚠ public instance {host_id:#018x}: world {world:?} names no destination; no list for CURRENT {current:?} / TARGET {target:?}");
            }
            return None;
        };
        let found = [target, current].into_iter().flatten().map(|region| InstanceKey::Bubble { destination, region })
            .find(|k| self.frames.contains_key(k));
        let Some(key) = found else {
            if self.last_report.replace((current, target)) != Some((current, target)) {
                let word = |o: usize| udt21.get(o..o + 4).map(|b| u32::from_le_bytes(b.try_into().unwrap()));
                tracing::info!(
                    "public instance {host_id:#018x}: the client's slice sets are CURRENT {current:?} / TARGET {target:?} \
                     ({destination:?}); no public list for either yet. Raw records (index word, name hash): \
                     CURRENT +0xB8 {:x?}/{:x?}, TARGET +0x158 {:x?}/{:x?}, image {} bytes",
                    word(0xB8), word(0xBC), word(0x158), word(0x15C), udt21.len()
                );
            }
            return None;
        };
        self.selected = Some(key);
        let joined = self.registry.lock().ok().map(|mut r| {
            crate::public_registry::sync_with_responder(&mut r);
            let j = r.attach(host_id, key, self.identity.clone(), now);
            crate::public_registry::sync_with_responder(&mut r);
            j
        });
        tracing::info!("⭐ public instance {host_id:#018x} is {key:?} ({joined:?})");
        self.start_world(key, host_id, now);
        self.join_bubbles = bubbles;
        self.last_current = current;
        // D1_AH_PUBLIC_GROW: the client's CURRENT is already this region, so its grown list is the
        // first one served (one capture's live host did that, Siege's Earth 48).
        let (grown_map, lists) = (self.grown.clone(), self.lists.clone());
        let grown = grown_map.get(&key).filter(|_| region_of(key).is_some() && current == region_of(key));
        self.serving_grown = grown.is_some();
        let served = grown.or_else(|| lists.get(&key));
        let first = lists.get(&key);
        // D1_AH_SCRIPTS_INTERACTABLE: the mission bridge's rows and flags for this instance's list.
        if let (true, Some(mh), Some(list), true) = (self.routed.on, self.mission_host(), served, self.personal.is_some()) {
            self.routed.register(mh, list, self.peer_slot.unwrap_or(0).min(i16::MAX as usize) as i16);
        }
        // F32: the joining client's own frame, as the live instance served it: the join grant
        // (blocks 0..bubbles and 64 to its machine, seq 1) and its key in the players group's
        // record at its membership peer slot (record 0 for the first or only member), with the
        // other members' records as they stand.
        let built = match (served, grown.is_some()) {
            (Some(list), true) => self.try_frame(list, host_id, bubbles, first.map_or(list.as_slice(), |f| f.as_slice())),
            (Some(list), false) => self.personal_frame(list, host_id, bubbles),
            (None, _) => None,
        };
        if grown.is_some() && built.is_none() {
            // The shared frame below is the first list: the shape and the flag say so, and the next
            // report with CURRENT in the region tries the grown list again.
            self.serving_grown = false;
            self.last_current = None;
        }
        if let Some(frame) = built {
            if grown.is_some() {
                tracing::info!(
                    "⭐ public instance {host_id:#018x}: the client is already in region {}: its grown list is served first (D1_AH_PUBLIC_GROW)",
                    region_of(key).unwrap_or_default()
                );
            }
            return Some(Ok((key, frame)));
        }
        Some(match &self.frames[&key] {
            Ok(frame) => Ok((key, frame.clone())),
            Err(e) => Err(format!("{key:?}: {e}")),
        })
    }

    /// `D1_AH_PUBLIC_GROW`: every bubble list's grown list ([`attach_grown`]), served once the
    /// client's CURRENT slice set becomes the instance's region. Without it nothing grows.
    pub fn with_grown(mut self, lists: &[PublicRegionList]) -> Self {
        self.grown = Arc::new(lists.iter().filter(|l| l.grown.len() > l.clients.len()).map(|l| (l.key, l.grown.clone())).collect());
        self.routed.park = !self.grown.is_empty();
        self
    }

    /// The grown list is the one being served now.
    pub fn serving_grown(&self) -> bool {
        self.serving_grown
    }

    /// The selected instance's region, its grown list's length and its first list's length.
    pub fn grow_counts(&self) -> Option<(u32, usize, usize)> {
        let key = self.selected?;
        Some((region_of(key)?, self.grown.get(&key)?.len(), self.lists.get(&key)?.len()))
    }

    /// `D1_AH_PUBLIC_GROW`: the client's udt 21 on a selected public instance. When its CURRENT slice
    /// set becomes the instance's region (and was not before), the live host regenerated its full
    /// list with the region's encounter rows: the grown list is returned as the client's own frame
    /// (init set, the join grant, its player record, the other members'). When CURRENT leaves the
    /// region, the first list comes back, as live. A report without a CURRENT record (a delta) changes
    /// nothing. `None` when the knob is off ([`Self::with_grown`] not called) or nothing changes.
    pub fn on_current_entered(&mut self, udt21: &[u8], _now: Instant) -> Option<Result<Vec<u8>, String>> {
        let (current, _) = slice_regions(udt21);
        let current = current?;
        let before = self.last_current.replace(current);
        let key = self.selected?;
        let region = region_of(key)?;
        if !self.is_public_instance() {
            return None;
        }
        let grown = self.grown.get(&key)?.clone();
        let host_id = self.host_id;
        let bubbles = self.join_bubbles;
        if current == region && before != Some(region) && !self.serving_grown {
            // The shape and the flag change only once the frame is built: a failed one leaves the client
            // with the first list, so no delta may name a row that list does not.
            let first = self.lists.get(&key)?.clone();
            self.routed.set_shape(&grown);
            return Some(match self.try_frame(&grown, host_id, bubbles, &first) {
                Some(frame) => {
                    self.serving_grown = true;
                    Ok(frame)
                }
                None => {
                    self.last_current = before;
                    Err(format!("{key:?}: the grown list's frame was not built"))
                }
            });
        }
        if current != region && self.serving_grown {
            // Committed only once a frame is found: until then the client still holds the grown list.
            let first = self.lists.get(&key)?.clone();
            self.routed.set_shape(&first);
            let frame = match self.try_frame(&first, host_id, bubbles, &grown) {
                Some(frame) => Ok(frame),
                None => match self.frames.get(&key) {
                    Some(Ok(frame)) => {
                        self.routed.set_shape(&first);
                        Ok(frame.clone())
                    }
                    Some(Err(e)) => Err(format!("{key:?}: {e}")),
                    None => Err(format!("{key:?}: no frame")),
                },
            };
            if frame.is_ok() {
                self.serving_grown = false;
            } else {
                self.last_current = before;
            }
            return Some(frame);
        }
        None
    }

    /// The client left this instance (peer leave or lost connection).
    pub fn on_leave(&mut self, now: Instant) {
        if self.selected.take().is_some() {
            self.serving_grown = false;
            self.last_current = None;
            self.routed.unlisted.clear();
            self.release_record();
            if let Ok(mut r) = self.registry.lock() {
                r.leave(self.identity.clone(), now);
                crate::public_registry::sync_with_responder(&mut r);
            }
            // The character's patrol ends with its visit; the instance's world runs on.
            let character = self.character;
            let _ = self.world_mut(|world, _| {
                world.patrol.abandon(character);
                Ok(())
            });
        }
    }
}

/// A connection that ends without a leave message (socket closed, timeout) frees its record the
/// same way. The template the listener clones never joins, so its clones only release their own.
impl Drop for PublicHost {
    fn drop(&mut self) {
        self.release_record();
    }
}

/// ⭐ **The entry-only encoder** (#319, stream O): a region's list as a
/// `d1_oracle::sensor::SensorEntryFrame` (gen, no authority, `init = 1`, the entries), through the
/// host's wire codec's `encode_sensor_entries`: d1-rsat under `D1_RSAT_NATIVE=1` where it covers
/// the schemas, the client's own codec otherwise. `gen` must equal the client's `world+0x1D`, as
/// for every udt 5 frame (`D1_AH_SENSOR_GEN`, default 0).
pub fn entry_frame_encoder(codec: Arc<dyn crate::codec::AhWireCodec>, gen: u8) -> FrameEncoder {
    Arc::new(move |clients: &[SensorClientRef]| {
        let frame = d1_oracle::sensor::SensorEntryFrame { gen, authority: None, init: true, entries: clients.to_vec() };
        codec.encode_sensor_entries(&frame).map(|(bytes, _)| bytes).map_err(|e| format!("entry-only frame: {e}"))
    })
}

/// The frames a host with no entry-only encoder serves: none, each named.
pub fn encoder_pending() -> FrameEncoder {
    Arc::new(|_| {
        Err("an entry-only sensor frame (no lifetime record) needs stream A2's \
             d1_oracle::sensor::SensorEntryFrame, not merged yet"
            .to_string())
    })
}

/// The players group must lead every public list, as it did on every live public instance.
pub fn players_group_leads(list: &PublicRegionList) -> bool {
    list.groups().first() == Some(&(PUBLIC_PLAYERS_GROUP, 16))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::open_world::{bundle_role, BundleRole};
    use std::collections::BTreeMap;
    use std::path::PathBuf;

    /// F32: only the joining client's peer-slot player record gets its key; the rest of the list
    /// is untouched, as on the live instance (records 1-15 stayed default).
    #[test]
    fn the_personal_list_names_the_client_in_its_player_record_only() {
        let list: Vec<SensorClientRef> = [
            "0xeaaf16e2 0xc 0 1 1",
            "0xeaaf16e2 0xc 1 1 1",
            "0x12345678 0xc 0 1 1",
        ]
        .iter()
        .map(|l| SensorClientRef::parse_line(l).unwrap())
        .collect();
        let mut identity = vec![0u8; 40];
        identity[0x18..0x20].copy_from_slice(&0xD100_0000_0000_0201u64.to_le_bytes());
        let out = personal_clients(&list, &identity, 0);
        let (tag, image) = out[0].a_value.clone().unwrap();
        assert_eq!(tag, crate::row_encoders::TAG_PLAYER_BUNDLE);
        assert_eq!(&image[0x40..0x48], &[0xD1, 0, 0, 0, 0, 0, 2, 1]);
        assert!(out[1].a_value.is_none() && out[2].a_value.is_none());
        assert_eq!(personal_clients(&list, &[], 0), list, "no identity: nothing changes");
    }

    /// The live join grant: blocks 0..bubbles and 64, each the machine id, seq 1, not applied.
    #[test]
    fn the_join_grant_covers_the_bubbles_and_the_domain_block() {
        let g = d1_oracle::sensor::SensorAuthority::join_grant([1, 0x22, 3, 4, 5, 6, 7, 8], 22);
        assert_eq!(g.changed, (1u128 << 64) | ((1u128 << 22) - 1));
        let e = |i: usize| &g.image[4 + 12 * i..4 + 12 * i + 12];
        assert_eq!(&e(21)[..8], &[1, 0x22, 3, 4, 5, 6, 7, 8]);
        assert_eq!((e(64)[8], e(64)[9], e(64)[0xA]), (1, 0, 0));
        assert!(e(22).iter().all(|&b| b == 0));
    }

    fn fixtures() -> PathBuf {
        PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../../fixtures/56578/public")
    }

    /// Stream O: a public list goes through the client's own codec as an entry-only frame: gen
    /// first, no authority table, the init bit set.
    #[test]
    fn a_public_list_encodes_as_an_entry_only_frame() {
        if !crate::eboot_or_skip("a_public_list_encodes_as_an_entry_only_frame") {
            return;
        }
        let lists = load_public_table(&fixtures().join("public-table.txt")).unwrap();
        let encode = entry_frame_encoder(Arc::new(crate::codec::SchemaCodec), 0);
        let frames = PublicHost::build_frames(&lists[..1], &encode);
        let frame = frames[&lists[0].key].as_ref().expect("the client's codec encodes the list");
        assert_eq!(frame[0], 0, "gen");
        assert_eq!(d1_oracle::sensor::known_stamp_bit(frame), Some(9), "no authority table: the stamp follows gen and its bit");
        assert!(frame.len() > lists[0].clients.len(), "{} bytes for {} entries", frame.len(), lists[0].clients.len());
    }

    #[test]
    fn a_public_instance_knows_its_worlds_public_checksum() {
        let lists = load_public_table(&fixtures().join("public-table.txt")).unwrap();
        let host = PublicHost::new(Arc::new(PublicHost::build_frames(&lists, &encoder_pending())), Arc::new(Mutex::new(PublicRegistry::new(1))))
            .with_public_checksums(HashMap::from([("act_cosmo_m1_dome_a".to_string(), 0xe354_f1ea)]));
        assert_eq!(host.public_checksum("act_cosmo_m1_dome_a"), Some(0xe354_f1ea));
        assert_eq!(host.public_checksum("pvp_moonbase"), None, "an unlisted world keeps the mission's");
    }

    fn join(kind: u8, mission_host: u64, fireteam: u64, character: u64) -> Vec<u8> {
        let mut img = vec![0u8; 0x100];
        img[JOIN_IDENTITY..JOIN_IDENTITY + 8].copy_from_slice(&character.to_le_bytes());
        img[JOIN_SESSION_TYPE] = kind;
        img[JOIN_MISSION_HOST..JOIN_MISSION_HOST + 8].copy_from_slice(&mission_host.to_le_bytes());
        img[JOIN_FIRETEAM..JOIN_FIRETEAM + 8].copy_from_slice(&fireteam.to_le_bytes());
        img
    }

    /// The live join requests' three fields, as the Restoration capture's four joins carry them
    /// (synthetic values, live layout).
    #[test]
    fn a_join_that_names_a_mission_host_is_a_public_instance() {
        let pah = 0xD1A0_0000_0000_0001;
        assert_eq!(role_of_join(&join(3, 0, 0xF1, 1)), HostRole::Mission { kind: JoinKind::Starts, fireteam: 0xF1 });
        assert_eq!(role_of_join(&join(3, pah, 0, 1)), HostRole::PublicInstance { kind: JoinKind::Starts, mission_host: pah });
        assert_eq!(role_of_join(&join(2, pah, 0, 1)), HostRole::PublicInstance { kind: JoinKind::Joins, mission_host: pah });
        // The Tower: a join (type 2) with no mission host is a social space, served as a host of its own.
        assert_eq!(role_of_join(&join(2, 0, 0xF1, 1)), HostRole::Mission { kind: JoinKind::Joins, fireteam: 0xF1 });
        assert_eq!(character_of_join(&join(3, pah, 0, 0xABCD)), 0xABCD);
    }

    #[test]
    fn no_region_records_is_every_slot_terminated() {
        use crate::messages::ReplicateMembership as M;
        let mut img = vec![0u8; M::PAH_REGIONS + M::PAH_REGION_CAPACITY * M::PAH_REGION_STRIDE];
        img[M::PAH_REGIONS..M::PAH_REGIONS + 4].copy_from_slice(&56u32.to_le_bytes());
        img[M::PAH_REGIONS + 0x38] = 1;
        clear_region_records(&mut img);
        for slot in 0..M::PAH_REGION_CAPACITY {
            let o = M::PAH_REGIONS + slot * M::PAH_REGION_STRIDE;
            assert_eq!(&img[o..o + 4], &[0xFF; 4]);
            assert!(img[o + 4..o + M::PAH_REGION_STRIDE].iter().all(|&b| b == 0));
        }
    }

    #[test]
    fn slot_sets_merge_as_a_union() {
        let a = [0b0001u8, 0, 0x80];
        let b = [0b0100u8, 1, 0];
        assert_eq!(merge_slot_sets(&[&a, &b]), vec![0b0101, 1, 0x80]);
    }

    /// ⭐ Every fixture loads, leads with the 16 player objects, and carries no lifetime record
    /// (kind `0x10`), as the live public lists did; Restoration's region 56 has the live groups.
    #[test]
    fn the_public_fixtures_load_with_the_live_groups() {
        let lists = load_public_table(&fixtures().join("public-table.txt")).unwrap();
        let bubbles: Vec<_> = lists.iter().filter(|l| matches!(l.key, InstanceKey::Bubble { .. })).collect();
        assert!(bubbles.len() >= 20, "{} public lists", bubbles.len());
        for d in [Destination::Earth, Destination::Moon, Destination::Venus, Destination::Mars, Destination::Dreadnaught] {
            assert!(bubbles.iter().any(|l| matches!(l.key, InstanceKey::Bubble { destination, .. } if destination == d)), "{d:?}");
        }
        for l in &bubbles {
            assert!(players_group_leads(l), "{}: {:?}", l.file, l.groups().first());
            assert!(l.clients.iter().all(|c| c.name_i8 != 0x10), "{}: a lifetime record", l.file);
            let InstanceKey::Bubble { destination, region } = l.key else { unreachable!() };
            assert!(destination.public_regions_seen().contains(&region), "{}: region {region} never marked public", l.file);
        }
        let steppes = bubbles
            .iter()
            .find(|l| l.key == InstanceKey::Bubble { destination: Destination::Earth, region: 56 })
            .unwrap();
        assert_eq!(
            steppes.groups(),
            vec![(0xEAAF_16E2, 16), (0xD7F6_8DA0, 74), (0xED3C_5B0A, 183), (0x70C1_FC84, 6), (0xF55C_57E4, 6)]
        );
        let social: Vec<_> = lists.iter().filter(|l| matches!(l.key, InstanceKey::Social(_))).collect();
        assert_eq!(social.len(), 2);
        for l in social {
            let players = l.clients.iter().filter(|c| c.name_hash == 0x40AE_BF90 && c.name_i8 == 0xC).count();
            assert_eq!(players, SocialSpace::PLAYER_OBJECTS, "{}", l.file);
        }
        // Region 48's bundles are the ones the restored scripts name.
        let mothyards = bubbles
            .iter()
            .find(|l| l.key == InstanceKey::Bubble { destination: Destination::Earth, region: 48 })
            .unwrap();
        let roles: Vec<BundleRole> = mothyards.groups().iter().map(|&(h, _)| bundle_role(h, &BTreeMap::new())).collect();
        assert_eq!(
            roles,
            vec![BundleRole::Players, BundleRole::Ambient, BundleRole::PublicEvents, BundleRole::ResourceNodes, BundleRole::Chests]
        );
    }

    fn udt21(current: Option<u32>, target: Option<u32>) -> Vec<u8> {
        let mut img = vec![0u8; 0x220];
        for (base, r) in [(0xB8, current), (0x158, target)] {
            if let Some(r) = r {
                img[base..base + 4].copy_from_slice(&r.to_le_bytes());
                img[base + 4..base + 8].copy_from_slice(&0x2EA8_FB98u32.to_le_bytes());
            }
        }
        img
    }

    /// Run fg6c's first udt 21 on the client's new public instance: CURRENT all zeros, TARGET
    /// region 56 (`0x38`) with the empty-name hash. The TARGET counts; the zeroed CURRENT does not.
    #[test]
    fn a_target_with_the_empty_name_hash_still_names_its_region() {
        let mut img = vec![0u8; 0x220];
        img[0x158..0x15C].copy_from_slice(&0x38u32.to_le_bytes());
        img[0x15C..0x160].copy_from_slice(&0x811C_9DC5u32.to_le_bytes());
        assert_eq!(slice_regions(&img), (None, Some(56)));
        img[0x158..0x15C].copy_from_slice(&0x3FFu32.to_le_bytes());
        assert_eq!(slice_regions(&img), (None, None), "0x3FF is no region");
    }

    fn host_with(keys: &[(InstanceKey, Result<Vec<u8>, String>)]) -> PublicHost {
        let frames = keys.iter().cloned().collect::<HashMap<_, _>>();
        PublicHost::new(Arc::new(frames), Arc::new(Mutex::new(PublicRegistry::new(0xD1A0_0000_0000_0100))))
    }

    #[test]
    fn a_public_instance_picks_its_regions_list_from_the_clients_slice_set() {
        let steppes = InstanceKey::Bubble { destination: Destination::Earth, region: 56 };
        let array = InstanceKey::Bubble { destination: Destination::Earth, region: 0 };
        let mut p = host_with(&[(steppes, Ok(vec![0x56])), (array, Err("no encoder".into()))]);
        let now = Instant::now();
        let host = 0xD1A0_0000_0000_0002;
        // A mission host never picks a public list.
        p.on_join(&join(3, 0, 0xF1, 7), "act_cosmo_m1_dome_a", host, now);
        assert!(p.on_slice_report("act_cosmo_m1_dome_a", &udt21(None, Some(56)), host, None, now).is_none());
        // A public instance: an empty report, or one for a region with no list, picks nothing.
        p.on_join(&join(3, 0xD1A0_0000_0000_0001, 0, 7), "act_cosmo_m1_dome_a", host, now);
        assert!(p.on_slice_report("act_cosmo_m1_dome_a", &udt21(None, None), host, None, now).is_none());
        assert!(p.on_slice_report("act_cosmo_m1_dome_a", &udt21(Some(104), None), host, None, now).is_none());
        // The target names region 56: its frame, once, and the registry knows the instance.
        let (key, frame) = p.on_slice_report("act_cosmo_m1_dome_a", &udt21(Some(104), Some(56)), host, None, now).unwrap().unwrap();
        assert_eq!((key, frame), (steppes, vec![0x56]));
        assert!(p.on_slice_report("act_cosmo_m1_dome_a", &udt21(Some(56), Some(56)), host, None, now).is_none());
        assert_eq!(p.registry().lock().unwrap().get(host).unwrap().key, steppes);
        p.on_leave(now);
        assert_eq!(p.registry().lock().unwrap().get(host).unwrap().player_count(), 0);
        // Another world's destination does not match Earth's lists, and a list without a frame is named.
        let mut q = host_with(&[(array, Err("no encoder".into()))]);
        q.on_join(&join(3, 0xD1A0_0000_0000_0001, 0, 8), "act_cosmo_m1_dome_a", host + 1, now);
        assert!(q.on_slice_report("act_mars_m01_valley", &udt21(None, Some(0)), host + 1, None, now).is_none());
        assert!(q.on_slice_report("act_cosmo_m1_dome_a", &udt21(None, Some(0)), host + 1, None, now).unwrap().is_err());
    }

    // ---- per-player records of a shared public instance (offline: unit tests, no client) ----

    type Frames = Arc<Mutex<Vec<Vec<SensorClientRef>>>>;

    /// A template host for region 56 of Earth whose list is the 16 player records (with a B part)
    /// and whose encoder logs the entries it is asked for. Clones share the records, as the
    /// listener's per-connection clones do.
    fn records_template(interactable: bool) -> (PublicHost, Frames) {
        let key = InstanceKey::Bubble { destination: Destination::Earth, region: 56 };
        let text: String = (0..16).map(|i| format!("0xeaaf16e2 0xc {i} 1 1\n")).collect();
        let list = PublicRegionList::parse(key, "t", &text);
        let log: Frames = Arc::default();
        let l = log.clone();
        let encode: PersonalEncoder = Arc::new(move |_, clients| {
            l.lock().unwrap().push(clients.to_vec());
            Ok(vec![0x56])
        });
        let mut p = host_with(&[(key, Ok(vec![0x56]))]).with_personal_frames(&[list], encode);
        p.set_interactable(interactable);
        (p, log)
    }

    fn key_join(mission_host: u64, last: u8) -> (Vec<u8>, [u8; 8]) {
        let mut img = join(3, mission_host, 0, 1);
        img[JOIN_IDENTITY + 0x18..JOIN_IDENTITY + 0x20].copy_from_slice(&[0x11, 0, 0, 0, 0, 0, 0, last]);
        let key = crate::row_encoders::player_key_of_identity(&img[JOIN_IDENTITY..JOIN_IDENTITY + 40]).unwrap();
        (img, key)
    }

    /// Join `p` to `host` at `slot` and take its first frame's entries.
    fn enter(p: &mut PublicHost, log: &Frames, mission_host: u64, last: u8, host: u64, slot: usize) -> ([u8; 8], Vec<SensorClientRef>) {
        let (img, key) = key_join(mission_host, last);
        let now = Instant::now();
        p.set_peer_slot(Some(slot));
        p.on_join(&img, "act_cosmo_m1_dome_a", host, now);
        let mut udt21 = vec![0u8; 0x220];
        udt21[0x158..0x15C].copy_from_slice(&56u32.to_le_bytes());
        udt21[0x15C..0x160].copy_from_slice(&0x811C_9DC5u32.to_le_bytes());
        assert!(matches!(p.on_slice_report("act_cosmo_m1_dome_a", &udt21, host, None, now), Some(Ok(_))));
        let frame = log.lock().unwrap().last().unwrap().clone();
        (key, frame)
    }

    fn record(entries: &[SensorClientRef], slot: i16) -> &SensorClientRef {
        entries.iter().find(|c| c.name_hash == PUBLIC_PLAYERS_GROUP && c.name_sub == slot).expect("listed")
    }

    fn named(c: &SensorClientRef) -> [u8; 8] {
        c.a_value.as_ref().expect("an A value").1[0x40..0x48].try_into().unwrap()
    }

    #[test]
    fn each_member_gets_its_own_record_and_the_others_see_it_come_and_go() {
        let (template, log) = records_template(false);
        let host = 0xD1A0_0000_0000_0A00;
        let (mut a, mut b, mut c) = (template.clone(), template.clone(), template.clone());

        // The first member: slot 0, record 0, as a single client has always been served.
        let (ka, fa) = enter(&mut a, &log, 0xD1A0_0000_0000_0A01, 1, host, 0);
        assert_eq!(named(record(&fa, 0)), ka);
        assert!(fa.iter().filter(|c| c.name_sub != 0).all(|c| c.a_value.is_none()), "no other record named");
        assert!(a.take_routed_delta().is_empty());

        // The second: slot 1, record 1; its full list carries record 0 as it stands.
        let (kb, fb) = enter(&mut b, &log, 0xD1A0_0000_0000_0A02, 2, host, 1);
        assert_eq!((named(record(&fb, 0)), named(record(&fb, 1))), (ka, kb));
        assert!(fb.iter().filter(|c| c.name_sub > 1).all(|c| c.a_value.is_none()));
        assert!(b.take_routed_delta().is_empty(), "the joiner has been told everything");

        // The first is told once, A only, naming the joiner.
        let d = a.take_routed_delta();
        assert_eq!(d.len(), 1);
        assert_eq!((d[0].name_sub, named(&d[0])), (1, kb));
        assert!(d[0].b_value.is_none(), "A only");
        assert!(a.take_routed_delta().is_empty(), "once");

        // The second leaves: the first gets record 1 back at the default, and the slot is free.
        b.on_leave(Instant::now());
        let d = a.take_routed_delta();
        assert_eq!(d.len(), 1);
        assert_eq!((d[0].name_sub, named(&d[0])), (1, [0; 8]));
        assert_eq!(d[0].a_value.as_ref().unwrap().1, crate::row_encoders::player_bundle_image([0; 8], false));
        assert!(template.records.lock().unwrap().image(host, 1).is_none());
        assert!(a.take_routed_delta().is_empty());

        // A third takes the freed slot 1 and record 1; the first is told.
        let (kc, fc) = enter(&mut c, &log, 0xD1A0_0000_0000_0A03, 3, host, 1);
        assert_eq!((named(record(&fc, 0)), named(record(&fc, 1))), (ka, kc));
        let d = a.take_routed_delta();
        assert_eq!((d.len(), d[0].name_sub, named(&d[0])), (1, 1, kc));
    }

    #[test]
    fn a_slot_beyond_the_sixteen_records_has_none() {
        let (template, log) = records_template(false);
        let host = 0xD1A0_0000_0000_0A10;
        let (mut a, mut z) = (template.clone(), template.clone());
        let (ka, _) = enter(&mut a, &log, 0xD1A0_0000_0000_0A11, 1, host, 0);
        let (_, fz) = enter(&mut z, &log, 0xD1A0_0000_0000_0A12, 2, host, 16);
        assert_eq!(named(record(&fz, 0)), ka, "record 0 is the first member's");
        assert!(fz.iter().all(|c| c.name_sub != 16));
        assert!(a.take_routed_delta().is_empty(), "no record to tell the first about");
        z.on_leave(Instant::now());
        assert!(a.take_routed_delta().is_empty());
    }

    #[test]
    fn the_flag_mirror_lands_in_the_records_of_the_missions_players() {
        let (template, log) = records_template(true);
        let host = 0xD1A0_0000_0000_0A20;
        let (ma, mb) = (0xD1A0_0000_0000_7E01, 0xD1A0_0000_0000_7E02);
        let (mut a, mut b) = (template.clone(), template.clone());
        enter(&mut a, &log, ma, 1, host, 0);
        enter(&mut b, &log, mb, 2, host, 1);
        let _ = a.take_routed_delta();
        let flags_in = |c: &SensorClientRef| {
            let image = &c.a_value.as_ref().unwrap().1;
            (u32::from_le_bytes(image[0x4C..0x50].try_into().unwrap()), u32::from_le_bytes(image[0x50..0x54].try_into().unwrap()))
        };
        // B's mission sets a flag: B's own frame gets it in record 1 (not record 0, not the rest) ...
        crate::script_bridge::public_row_links().route_flags(mb, 1, &[0x1234_0001]);
        let d = b.take_routed_delta();
        assert_eq!(d.len(), 1);
        assert_eq!((d[0].name_sub, flags_in(&d[0])), (1, (1, 0x1234_0001)));
        // ... and A, in the same instance, sees record 1 carry it and record 0 untouched.
        let d = a.take_routed_delta();
        assert_eq!(d.len(), 1);
        assert_eq!((d[0].name_sub, flags_in(&d[0])), (1, (1, 0x1234_0001)));
        assert!(d[0].b_value.is_none());
        // A's mission sets one: A's record 0 gets it, and B is told.
        crate::script_bridge::public_row_links().route_flags(ma, 2, &[0x1234_0002]);
        let d = a.take_routed_delta();
        assert_eq!((d.len(), d[0].name_sub, flags_in(&d[0])), (1, 0, (1, 0x1234_0002)));
        let d = b.take_routed_delta();
        assert_eq!((d.len(), d[0].name_sub, flags_in(&d[0])), (1, 0, (1, 0x1234_0002)));
    }

    /// A connection that ends with no leave message frees its record like a leave: the first
    /// member gets the reset delta, once, and a third takes the slot.
    #[test]
    fn a_dropped_connection_resets_its_record_once() {
        let (template, log) = records_template(false);
        let host = 0xD1A0_0000_0000_0A30;
        let (mut a, mut b, mut c) = (template.clone(), template.clone(), template.clone());
        enter(&mut a, &log, 0xD1A0_0000_0000_0A31, 1, host, 0);
        let (kb, _) = enter(&mut b, &log, 0xD1A0_0000_0000_0A32, 2, host, 1);
        assert_eq!(named(&a.take_routed_delta()[0]), kb);
        drop(b);
        let d = a.take_routed_delta();
        assert_eq!((d.len(), d[0].name_sub, named(&d[0])), (1, 1, [0; 8]));
        assert!(a.take_routed_delta().is_empty(), "once");
        let (kc, fc) = enter(&mut c, &log, 0xD1A0_0000_0000_0A33, 3, host, 1);
        assert_eq!(named(record(&fc, 1)), kc);
        assert_eq!(named(&a.take_routed_delta()[0]), kc);
        // A leave message and then the drop: no second reset, and the third's record is kept.
        c.on_leave(Instant::now());
        assert_eq!(named(&a.take_routed_delta()[0]), [0; 8]);
        let mut d4 = template.clone();
        let (kd, _) = enter(&mut d4, &log, 0xD1A0_0000_0000_0A34, 4, host, 1);
        let _ = a.take_routed_delta();
        drop(c);
        assert!(a.take_routed_delta().is_empty(), "the leave already reset it; the drop does nothing");
        let held = template.records.lock().unwrap().image(host, 1).expect("the fourth still holds slot 1");
        assert_eq!(&held[0x40..0x48], &kd[..]);
    }

    /// The reset image is the client's default for an unoccupied record: the fixtures' players
    /// records carry no A value (the client's default applies), and the default image is the one
    /// the join-instance notes give (`+0 = -1`, `+4 = 0x811C9DC5`, `+0x38 = -1`, `+0x72 = 0xBC00`,
    /// `+0x74 = -1`, the rest 0), with no player named.
    #[test]
    fn the_reset_image_is_the_served_default() {
        let lists = load_public_table(&fixtures().join("public-table.txt")).unwrap();
        for l in &lists {
            for c in l.clients.iter().filter(|c| c.name_hash == PUBLIC_PLAYERS_GROUP && c.name_sub > 0) {
                assert!(c.a_value.is_none(), "{}: record {} serves no explicit A, so the client's default applies", l.file, c.name_sub);
            }
        }
        let mut want = vec![0u8; crate::row_encoders::PLAYER_BUNDLE_LEN];
        want[0..4].copy_from_slice(&(-1i32).to_le_bytes());
        want[4..8].copy_from_slice(&0x811C_9DC5u32.to_le_bytes());
        want[0x38..0x3C].copy_from_slice(&(-1i32).to_le_bytes());
        want[0x72..0x74].copy_from_slice(&0xBC00u16.to_le_bytes());
        want[0x74..0x78].copy_from_slice(&(-1i32).to_le_bytes());
        assert_eq!(crate::row_encoders::player_bundle_image([0; 8], false), want);
        let (template, log) = records_template(false);
        let (mut a, mut b) = (template.clone(), template.clone());
        enter(&mut a, &log, 0xD1A0_0000_0000_0A41, 1, 0xD1A0_0000_0000_0A40, 0);
        enter(&mut b, &log, 0xD1A0_0000_0000_0A42, 2, 0xD1A0_0000_0000_0A40, 1);
        let _ = a.take_routed_delta();
        b.on_leave(Instant::now());
        assert_eq!(a.take_routed_delta()[0].a_value.as_ref().unwrap().1, want);
    }

    /// A full re-send resets the client's copy to the list's defaults, so the routed values and
    /// the player row's flags go out again as the next delta; with nothing routed, nothing does.
    #[test]
    fn a_full_resend_makes_the_routed_rows_due_again() {
        let (template, log) = records_template(true);
        let host = 0xD1A0_0000_0000_0A50;
        let mission = 0xD1A0_0000_0000_7E50;
        let mut a = template.clone();
        enter(&mut a, &log, mission, 1, host, 0);
        // Nothing routed yet: the resend is a no-op and no delta follows.
        let _ = a.take_routed_delta();
        assert_eq!(a.mark_routed_resend(), 0, "the seeded player row alone is not re-sent");
        assert!(a.take_routed_delta().is_empty());
        let _ = a.take_routed_delta();
        crate::script_bridge::public_row_links().route_flags(mission, 1, &[0x1234_0050]);
        let first = a.take_routed_delta();
        assert_eq!(first.len(), 1, "the player row with its flag");
        assert!(a.take_routed_delta().is_empty(), "once");
        // The full list went out again: the same rows (and the flag) are due on the next poll.
        assert_eq!(a.mark_routed_resend(), 1, "the player row with its flag");
        let again = a.take_routed_delta();
        assert_eq!(again, first, "the same entries, flags included");
        assert!(a.take_routed_delta().is_empty(), "once more");
        // Another resend repeats it.
        a.mark_routed_resend();
        assert_eq!(a.take_routed_delta(), first);
    }

    /// An instance that holds no routed rows (and one with the knob off) has nothing to re-send.
    #[test]
    fn a_full_resend_with_nothing_routed_sends_nothing() {
        let (template, _log) = records_template(true);
        let mut fresh = template.clone();
        assert_eq!(fresh.mark_routed_resend(), 0, "not registered, no values");
        assert!(fresh.take_routed_delta().is_empty());
        let (off, log) = records_template(false);
        let mut b = off.clone();
        enter(&mut b, &log, 0xD1A0_0000_0000_7E51, 2, 0xD1A0_0000_0000_0A51, 0);
        assert_eq!(b.mark_routed_resend(), 0, "knob off");
        assert!(b.take_routed_delta().is_empty());
    }

    // ---- D1_AH_PUBLIC_GROW: the grown full list when CURRENT becomes the region (offline) ----

    fn worlds_dir() -> PathBuf {
        PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../../fixtures/56578/worlds")
    }

    /// A host over every fixture list; `grow` gives it the grown lists. Its encoder logs the
    /// entries each frame was asked for, and answers with their count as the frame's one byte.
    fn grow_host(grow: bool, interactable: bool) -> (PublicHost, Frames, Vec<PublicRegionList>) {
        let mut lists = load_public_table(&fixtures().join("public-table.txt")).unwrap();
        let worlds = crate::generated::GeneratedWorlds::load(&worlds_dir()).unwrap();
        attach_grown(&mut lists, &worlds);
        let log: Frames = Arc::default();
        let l = log.clone();
        let encode: PersonalEncoder = Arc::new(move |_, clients| {
            l.lock().unwrap().push(clients.to_vec());
            Ok(vec![0x56])
        });
        let frames: HashMap<_, _> = lists.iter().map(|l| (l.key, Ok(vec![0x11]))).collect();
        let mut p = PublicHost::new(Arc::new(frames), Arc::new(Mutex::new(PublicRegistry::new(0xD1A0_0000_0000_0100))))
            .with_personal_frames(&lists, encode);
        if grow {
            p = p.with_grown(&lists);
        }
        p.set_interactable(interactable);
        (p, log, lists)
    }

    const VENUS: &str = "ambient_venus";

    fn join_public(p: &mut PublicHost, mission: u64, host: u64) {
        let (img, _) = key_join(mission, 1);
        p.on_join(&img, VENUS, host, Instant::now());
    }

    fn last(log: &Frames) -> Vec<SensorClientRef> {
        log.lock().unwrap().last().unwrap().clone()
    }

    #[test]
    fn the_grown_lists_have_the_live_row_counts() {
        let (_, _, lists) = grow_host(true, false);
        let size = |d, r| {
            let l = lists.iter().find(|l| l.key == InstanceKey::Bubble { destination: d, region: r }).unwrap();
            (l.clients.len(), l.grown.len(), l.grown.iter().filter(|c| c.name_hash == PUBLIC_PLAYERS_GROUP).count())
        };
        // The sizes our rule derives from the 56578 fixtures: Venus 224 17 -> 95.
        assert_eq!(size(Destination::Venus, 224), (17, 95, 16));
        // Earth 48's fixture is the Siege capture's first list, which was already the 341-row one:
        // the rule reproduces it exactly (no growth for this fixture).
        assert_eq!(size(Destination::Earth, 48).0, 341);
        assert_eq!(size(Destination::Earth, 48).1, 341);
        let g = &lists.iter().find(|l| l.key == InstanceKey::Bubble { destination: Destination::Venus, region: 224 }).unwrap().grown;
        assert!(g.iter().all(|c| c.name_hash != MISSION_GROUP), "no mission group");
        let mut keys: Vec<_> = g.iter().map(key_of).collect();
        keys.sort();
        keys.dedup();
        assert_eq!(keys.len(), g.len(), "no duplicates");
        let altar = RowKey { group: 0x726e_51de, kind: 0x4, index: 24 };
        assert!(g.iter().any(|c| key_of(c) == altar));
    }

    #[test]
    fn current_becoming_the_region_serves_the_grown_list_and_leaving_the_first() {
        let (mut p, log, _) = grow_host(true, false);
        let (host, now) = (0xD1A0_0000_0000_0B00, Instant::now());
        join_public(&mut p, 0xD1A0_0000_0000_0B01, host);
        let (key, _) = p.on_slice_report(VENUS, &udt21(Some(80), Some(224)), host, None, now).unwrap().unwrap();
        assert_eq!(key, InstanceKey::Bubble { destination: Destination::Venus, region: 224 });
        assert_eq!(last(&log).len(), 17, "the first list");
        assert!(!p.serving_grown());
        // The same report again, or one that still has CURRENT 80: nothing new.
        assert!(p.on_current_entered(&udt21(Some(80), Some(224)), now).is_none());
        // CURRENT becomes 224: the grown list, once.
        let frame = p.on_current_entered(&udt21(Some(224), None), now).unwrap().unwrap();
        assert_eq!(frame, vec![0x56]);
        assert_eq!(last(&log).len(), 95);
        assert_eq!(last(&log).iter().filter(|c| c.name_hash == PUBLIC_PLAYERS_GROUP).count(), 16);
        assert_eq!(p.grow_counts(), Some((224, 95, 17)));
        assert!(p.serving_grown());
        assert!(p.on_current_entered(&udt21(Some(224), None), now).is_none(), "once");
        // A delta with no CURRENT record changes nothing.
        assert!(p.on_current_entered(&udt21(None, Some(224)), now).is_none());
        // CURRENT leaves: the 17-row list comes back.
        assert!(p.on_current_entered(&udt21(Some(80), None), now).unwrap().is_ok());
        assert_eq!(last(&log).len(), 17);
        assert!(!p.serving_grown());
        // And it grows again on the way back.
        assert!(p.on_current_entered(&udt21(Some(224), None), now).unwrap().is_ok());
        assert_eq!(last(&log).len(), 95);
    }

    #[test]
    fn a_first_report_already_in_the_region_serves_the_grown_list_directly() {
        let (mut p, log, _) = grow_host(true, false);
        let (host, now) = (0xD1A0_0000_0000_0B10, Instant::now());
        join_public(&mut p, 0xD1A0_0000_0000_0B11, host);
        p.on_slice_report(VENUS, &udt21(Some(224), Some(224)), host, None, now).unwrap().unwrap();
        assert_eq!(last(&log).len(), 95);
        assert!(p.serving_grown());
        assert!(p.on_current_entered(&udt21(Some(224), None), now).is_none(), "already served");
    }

    #[test]
    fn with_the_knob_off_nothing_grows() {
        let (mut p, log, _) = grow_host(false, false);
        let (host, now) = (0xD1A0_0000_0000_0B20, Instant::now());
        join_public(&mut p, 0xD1A0_0000_0000_0B21, host);
        p.on_slice_report(VENUS, &udt21(Some(80), Some(224)), host, None, now).unwrap().unwrap();
        assert!(p.on_current_entered(&udt21(Some(224), None), now).is_none());
        assert!(p.on_current_entered(&udt21(Some(80), None), now).is_none());
        assert_eq!(log.lock().unwrap().len(), 1);
        assert_eq!(last(&log).len(), 17);
        // Joining already in the region serves the short list too.
        let (mut q, log, _) = grow_host(false, false);
        join_public(&mut q, 0xD1A0_0000_0000_0B22, host + 1);
        q.on_slice_report(VENUS, &udt21(Some(224), Some(224)), host + 1, None, now).unwrap().unwrap();
        assert_eq!(last(&log).len(), 17);
    }

    /// A routed mission row the first list does not name is dropped; the grown list names it, so it
    /// is served with that full list.
    #[test]
    fn a_routed_row_is_served_once_the_grown_list_names_it() {
        let (mut p, log, _) = grow_host(true, true);
        let (host, now) = (0xD1A0_0000_0000_0B30, Instant::now());
        let mission = 0xD1A0_0000_0000_7E30;
        join_public(&mut p, mission, host);
        p.on_slice_report(VENUS, &udt21(Some(80), Some(224)), host, None, now).unwrap().unwrap();
        let altar = RowKey { group: 0x726e_51de, kind: 0x4, index: 24 };
        let row = Row { has_a: true, has_b: true, a: Some((0x1234, vec![1, 2, 3])), b: None };
        crate::script_bridge::public_row_links().route_row(mission, 7, altar, &row);
        assert!(p.take_routed_delta().iter().all(|c| key_of(c) != altar), "not listed: dropped");
        assert!(last(&log).iter().all(|c| key_of(c) != altar));
        p.on_current_entered(&udt21(Some(224), None), now).unwrap().unwrap();
        let served = last(&log);
        let c = served.iter().find(|c| key_of(c) == altar).expect("listed now");
        assert_eq!(c.a_value.as_ref().map(|(t, _)| *t), Some(0x1234), "carries the routed value");
        assert!(p.mark_routed_resend() >= 1, "due again after the full list");
        assert!(p.take_routed_delta().iter().any(|c| key_of(c) == altar));
        crate::script_bridge::public_row_links().forget_if(mission, 7);
    }

    /// A grown list whose frame cannot be built changes nothing: the client keeps the first list, so
    /// no delta may name a row only the grown list has, and the next report retries.
    #[test]
    fn a_grown_frame_that_fails_leaves_the_shape_and_the_flag_alone() {
        use std::sync::atomic::{AtomicBool, Ordering};
        let lists = {
            let mut l = load_public_table(&fixtures().join("public-table.txt")).unwrap();
            attach_grown(&mut l, &crate::generated::GeneratedWorlds::load(&worlds_dir()).unwrap());
            l
        };
        let fail = Arc::new(AtomicBool::new(false));
        let f = fail.clone();
        let encode: PersonalEncoder = Arc::new(move |_, clients| {
            if f.load(Ordering::SeqCst) {
                return Err("no frame".into());
            }
            Ok(vec![clients.len() as u8])
        });
        let frames: HashMap<_, _> = lists.iter().map(|l| (l.key, Ok(vec![0x11]))).collect();
        let mut p = PublicHost::new(Arc::new(frames), Arc::new(Mutex::new(PublicRegistry::new(0xD1A0_0000_0000_0100))))
            .with_personal_frames(&lists, encode)
            .with_grown(&lists);
        p.set_interactable(true);
        let (host, now, mission) = (0xD1A0_0000_0000_0B40, Instant::now(), 0xD1A0_0000_0000_7E40);
        join_public(&mut p, mission, host);
        p.on_slice_report(VENUS, &udt21(Some(80), Some(224)), host, None, now).unwrap().unwrap();
        let altar = RowKey { group: 0x726e_51de, kind: 0x4, index: 24 };
        let row = Row { has_a: true, has_b: true, a: Some((0x1234, vec![1])), b: None };
        crate::script_bridge::public_row_links().route_row(mission, 9, altar, &row);
        fail.store(true, Ordering::SeqCst);
        assert!(p.on_current_entered(&udt21(Some(224), None), now).unwrap().is_err());
        assert!(!p.serving_grown());
        assert!(p.take_routed_delta().iter().all(|c| key_of(c) != altar), "no delta names a row the client's list lacks");
        assert!(p.mark_routed_resend() == 0 || p.take_routed_delta().iter().all(|c| key_of(c) != altar));
        // The same report again retries, and the grown list then serves the row.
        fail.store(false, Ordering::SeqCst);
        assert!(p.on_current_entered(&udt21(Some(224), None), now).unwrap().is_ok());
        assert!(p.serving_grown());
        assert!(p.mark_routed_resend() >= 1);
        assert!(p.take_routed_delta().iter().any(|c| key_of(c) == altar));
        crate::script_bridge::public_row_links().forget_if(mission, 9);
    }

    /// With the knob off a routed row the list does not name is dropped, as before: nothing is parked
    /// to be replayed by a later list. With it on, a leave clears what was parked.
    #[test]
    fn unlisted_rows_are_parked_only_with_the_knob_and_cleared_on_leave() {
        let altar = RowKey { group: 0x726e_51de, kind: 0x4, index: 24 };
        let row = Row { has_a: true, has_b: true, a: Some((0x1234, vec![1])), b: None };
        let (host, now) = (0xD1A0_0000_0000_0B50, Instant::now());
        let (mut off, _, _) = grow_host(false, true);
        let mission = 0xD1A0_0000_0000_7E50;
        join_public(&mut off, mission, host);
        off.on_slice_report(VENUS, &udt21(Some(80), Some(224)), host, None, now).unwrap().unwrap();
        crate::script_bridge::public_row_links().route_row(mission, 5, altar, &row);
        assert!(off.take_routed_delta().iter().all(|c| key_of(c) != altar));
        assert!(off.routed.unlisted.is_empty(), "dropped, not parked");
        let (mut on, _, _) = grow_host(true, true);
        join_public(&mut on, mission, host + 1);
        on.on_slice_report(VENUS, &udt21(Some(80), Some(224)), host + 1, None, now).unwrap().unwrap();
        let _ = on.take_routed_delta();
        assert!(on.routed.unlisted.contains_key(&altar), "parked for the grown list");
        on.on_leave(now);
        assert!(on.routed.unlisted.is_empty(), "a leave clears it");
        crate::script_bridge::public_row_links().forget_if(mission, 5);
    }

    /// Keeping only the rows with an A type loses nothing here: no authoritative row of these two regions is
    /// B-only or typeless, so the `:10`/`:11` rule and "all kinds" give the same lists.
    #[test]
    fn no_authoritative_row_of_these_regions_is_b_only_or_typeless() {
        let lists = load_public_table(&fixtures().join("public-table.txt")).unwrap();
        let w = crate::generated::GeneratedWorlds::load(&worlds_dir()).unwrap();
        for (d, r) in [(Destination::Venus, 224u32), (Destination::Earth, 48)] {
            let l = lists.iter().find(|l| l.key == InstanceKey::Bubble { destination: d, region: r }).unwrap();
            let set = w.slices.get(&(ambient_world_of(d).unwrap().to_string(), r)).unwrap();
            let (mut a, mut bonly, mut none) = (0, 0, 0);
            let mut seen: BTreeSet<RowKey> = l.clients.iter().map(key_of).collect();
            for tag in set.bundles.iter().skip(set.global_count) {
                for (g, lb, cs) in w.bundles.get(tag).map(Vec::as_slice).unwrap_or_default() {
                    if *g == MISSION_GROUP || (*lb != -1 && *lb != (r / 8) as i32) { continue; }
                    for c in cs {
                        if !seen.insert(RowKey { group: *g, kind: c.kind, index: c.index }) { continue; }
                        if c.has_a { a += 1 } else if c.has_b { bonly += 1 } else { none += 1 }
                    }
                }
            }
            assert_eq!((bonly, none), (0, 0), "{d:?} {r}: first {} a {a}", l.clients.len());
        }
    }

    /// The same on the first report: CURRENT is already the region, the grown frame cannot be built,
    /// the shared first-list frame is served, and no delta may name a grown-only row. The next report
    /// tries the grown list again; a leave whose frames cannot be built keeps the grown flag.
    #[test]
    fn a_failed_grown_first_frame_serves_the_first_list_and_retries() {
        use std::sync::atomic::{AtomicBool, Ordering};
        let mut lists = load_public_table(&fixtures().join("public-table.txt")).unwrap();
        attach_grown(&mut lists, &crate::generated::GeneratedWorlds::load(&worlds_dir()).unwrap());
        let fail = Arc::new(AtomicBool::new(true));
        let f = fail.clone();
        let encode: PersonalEncoder = Arc::new(move |_, clients| {
            if f.load(Ordering::SeqCst) {
                return Err("no frame".into());
            }
            Ok(vec![clients.len() as u8])
        });
        let frames: HashMap<_, _> = lists.iter().map(|l| (l.key, Ok(vec![0x11]))).collect();
        let mut p = PublicHost::new(Arc::new(frames), Arc::new(Mutex::new(PublicRegistry::new(0xD1A0_0000_0000_0100))))
            .with_personal_frames(&lists, encode)
            .with_grown(&lists);
        p.set_interactable(true);
        let (host, now, mission) = (0xD1A0_0000_0000_0B60, Instant::now(), 0xD1A0_0000_0000_7E60);
        join_public(&mut p, mission, host);
        let (_, frame) = p.on_slice_report(VENUS, &udt21(Some(224), Some(224)), host, None, now).unwrap().unwrap();
        assert_eq!(frame, vec![0x11], "the shared first-list frame");
        assert!(!p.serving_grown());
        let altar = RowKey { group: 0x726e_51de, kind: 0x4, index: 24 };
        let row = Row { has_a: true, has_b: true, a: Some((0x1234, vec![1])), b: None };
        crate::script_bridge::public_row_links().route_row(mission, 11, altar, &row);
        assert!(p.take_routed_delta().iter().all(|c| key_of(c) != altar), "the client holds the first list");
        fail.store(false, Ordering::SeqCst);
        assert_eq!(p.on_current_entered(&udt21(Some(224), None), now).unwrap().unwrap(), vec![95]);
        assert!(p.serving_grown());
        assert!(p.mark_routed_resend() >= 1);
        assert!(p.take_routed_delta().iter().any(|c| key_of(c) == altar));
        // Leaving with no frame to give (encoder failing, no shared frame): the host still says "grown".
        fail.store(true, Ordering::SeqCst);
        let mut q = p.clone();
        q.frames = Arc::new(HashMap::new());
        assert!(q.on_current_entered(&udt21(Some(80), None), now).unwrap().is_err());
        assert!(q.serving_grown(), "the client still holds the grown list");
        crate::script_bridge::public_row_links().forget_if(mission, 11);
    }
}

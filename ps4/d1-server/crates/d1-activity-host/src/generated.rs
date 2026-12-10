// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later

//! ⭐ **The generated world tables: a world for any activity, from the client's own content.**
//!
//! `tools/ps4_setup/d1-world-table.py` writes five identifier tables to
//! `ps4/fixtures/56578/worlds/` (format: `ps4/fixtures/56578/README.md` and
//! `notes/ps4-56578-worlds-2026-11-05.md`). This module reads four of them and plans, per activity
//! index, what the hand-built `D1_AH_WORLD_TABLE` row would say: the world's rung-33 values
//! (PRIVATE checksum, bubble count, choosable bubbles), the start slice set, the sensor group and
//! the sensor-client list of the start slice set.
//!
//! The list is the union of the start slice set's bundle rows whose lookup group names its bubble
//! or every bubble (`-1`) and that carry an A or B value type. That rule reproduces the client's
//! own pending lists (Tower set 0, cine_reveal 25, cine_speaker 1, The Dark Within 8, Highway 113,
//! First Light 0; `tests/test_world_table.py`). Values are left at their defaults: a list that
//! needs served values (squad states, spawn bundles) still needs its hand-built file.
//!
//! ⭐ Knob: `D1_AH_WORLDS=<folder>` (main.rs). Unset = no change. Rows from `D1_AH_WORLD_TABLE`
//! win over generated ones for the same index.

use std::collections::{BTreeMap, HashMap};
use std::path::Path;

use anyhow::{anyhow, bail, Context, Result};

/// The lifetime record's row type: the group holding it is the frame's name group.
pub const LIFETIME_TYPE: u8 = 0x10;

/// One world's scenario facts (`worlds.tsv`).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WorldFacts {
    pub name: String,
    pub scenario_tag: u32,
    /// `scenario_record+0x0C`, the PRIVATE checksum rung 33 compares.
    pub checksum: u32,
    pub bubble_count: u32,
    /// Bubbles with a valid state, which may be marked chosen.
    pub chosen: Vec<usize>,
}

/// One slice set's bundle tags (`slice-sets.tsv`), global, authoritative, private.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SliceSet {
    pub public: bool,
    pub bundles: Vec<u32>,
    /// How many of `bundles` (the first ones) are the `global` column's.
    pub global_count: usize,
    /// The bubble's region name hash (FNV-1 of the slice the scripts name, `plaza`), when the
    /// table has the column.
    pub region_hash: Option<u32>,
    pub valid: bool,
    /// The scenario state's name hash: the FNV-1 of the mission phase the state belongs to
    /// (`ps4/fixtures/56578/scripts/slice-states.tsv`, [`GeneratedWorlds::load_slice_states`]).
    pub state_hash: Option<u32>,
}

/// One sensor client of a bundle: row type, row index, A and B value types present.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Client {
    pub kind: u8,
    pub index: i16,
    pub has_a: bool,
    pub has_b: bool,
}

/// One activity's binding (`activities.tsv`).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ActivityWorld {
    pub index: u16,
    pub hash: u32,
    pub name: String,
    pub world: Option<String>,
    pub start_region: Option<u32>,
    pub start_public: bool,
    pub private_start: Option<u32>,
    pub status: String,
}

/// What the host serves for one activity: the inputs of a `ServedWorld`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Plan {
    pub index: u16,
    pub world: WorldFacts,
    pub start_region: u32,
    pub group: u32,
    /// A sensor-client list (`hash i8 sub has_a has_b` per line), for `sensor_list::params_for_list`.
    pub list: String,
    pub status: String,
}

#[derive(Debug, Default)]
pub struct GeneratedWorlds {
    pub worlds: HashMap<String, WorldFacts>,
    /// `worlds.tsv`'s `public_checksum` (`scenario_record+0x10`), by world: what a public
    /// instance of the world publishes (stream O; `public_host::PublicHost::public_checksum`).
    pub public_checksums: HashMap<String, u32>,
    pub slices: HashMap<(String, u32), SliceSet>,
    /// Per bundle tag: (group, lookup bubble, clients), in file order.
    pub bundles: HashMap<u32, Vec<(u32, i32, Vec<Client>)>>,
    pub activities: BTreeMap<u16, ActivityWorld>,
}

fn num(s: &str) -> Result<u32> {
    let r = match s.strip_prefix("0x") {
        Some(h) => u32::from_str_radix(h, 16),
        None => s.parse(),
    };
    r.map_err(|_| anyhow!("bad number {s:?}"))
}

fn opt(s: &str) -> Result<Option<u32>> {
    if s == "-" {
        Ok(None)
    } else {
        num(s).map(Some)
    }
}

fn list(s: &str) -> Result<Vec<u32>> {
    if s == "-" {
        return Ok(Vec::new());
    }
    s.split(',').map(num).collect()
}

/// The rows of one generated TSV: `# comment` lines, a header, then tab-separated rows.
fn rows<'a>(text: &'a str, want: &[&str]) -> Result<Vec<HashMap<&'a str, &'a str>>> {
    let mut lines = text
        .lines()
        .map(|l| l.trim_end_matches('\r'))
        .filter(|l| !l.is_empty() && !l.starts_with('#'));
    let header: Vec<&str> = lines
        .next()
        .ok_or_else(|| anyhow!("no header"))?
        .split('\t')
        .collect();
    for w in want {
        if !header.contains(w) {
            bail!("no column {w:?} (have {header:?})");
        }
    }
    lines
        .map(|l| {
            let f: Vec<&str> = l.split('\t').collect();
            if f.len() != header.len() {
                bail!("{} fields, want {}: {l:?}", f.len(), header.len());
            }
            Ok(header.iter().copied().zip(f).collect())
        })
        .collect()
}

/// Only `worlds.tsv`'s PUBLIC checksums, by world (what `GeneratedWorlds::public_checksums` holds),
/// for a host that serves public instances without loading the other tables.
pub fn read_public_checksums(dir: &Path) -> Result<HashMap<String, u32>> {
    let text = std::fs::read_to_string(dir.join("worlds.tsv")).with_context(|| format!("{}", dir.join("worlds.tsv").display()))?;
    let mut out = HashMap::new();
    for r in rows(&text, &["world", "public_checksum"]).context("worlds.tsv")? {
        if let Some(c) = opt(r["public_checksum"])?.filter(|c| *c != 0) {
            out.insert(r["world"].to_string(), c);
        }
    }
    Ok(out)
}

/// `D1_AH_WORLDS_ACTIVITIES`: the activity indexes to serve. `all` (or `*`) serves every activity
/// with a world, as an unset knob does; otherwise a comma list (`166,167,0`), unparsable items
/// dropped.
pub fn parse_activities(value: &str) -> Option<Vec<u16>> {
    let v = value.trim();
    if v.eq_ignore_ascii_case("all") || v == "*" {
        return None;
    }
    Some(v.split(',').filter_map(|s| s.trim().parse().ok()).collect())
}

impl GeneratedWorlds {
    /// Read `worlds.tsv`, `slice-sets.tsv`, `bundles.tsv` and `activities.tsv` from `dir`.
    pub fn load(dir: &Path) -> Result<Self> {
        let read = |n: &str| {
            std::fs::read_to_string(dir.join(n))
                .with_context(|| format!("{}", dir.join(n).display()))
        };
        Self::parse(
            &read("worlds.tsv")?,
            &read("slice-sets.tsv")?,
            &read("bundles.tsv")?,
            &read("activities.tsv")?,
        )
    }

    pub fn parse(worlds: &str, slices: &str, bundles: &str, activities: &str) -> Result<Self> {
        let mut g = GeneratedWorlds::default();
        for r in rows(
            worlds,
            &[
                "world",
                "scenario_tag",
                "private_checksum",
                "bubble_count",
                "chosen",
            ],
        )
        .context("worlds.tsv")?
        {
            let w = WorldFacts {
                name: r["world"].to_string(),
                scenario_tag: num(r["scenario_tag"])?,
                checksum: num(r["private_checksum"])?,
                bubble_count: num(r["bubble_count"])?,
                chosen: list(r["chosen"])?.into_iter().map(|b| b as usize).collect(),
            };
            if let Some(c) = r.get("public_checksum").copied().map(opt).transpose()?.flatten().filter(|c| *c != 0) {
                g.public_checksums.insert(w.name.clone(), c);
            }
            g.worlds.insert(w.name.clone(), w);
        }
        for r in rows(
            slices,
            &[
                "world",
                "slice_set",
                "public",
                "global",
                "authoritative",
                "private",
            ],
        )
        .context("slice-sets.tsv")?
        {
            let mut tags = list(r["global"])?;
            let global_count = tags.len();
            tags.extend(list(r["authoritative"])?);
            tags.extend(list(r["private"])?);
            g.slices.insert(
                (r["world"].to_string(), num(r["slice_set"])?),
                SliceSet {
                    public: r["public"] == "1",
                    bundles: tags,
                    global_count,
                    region_hash: r.get("region_hash").map(|v| num(v)).transpose()?,
                    valid: r.get("valid").is_none_or(|v| *v == "1"),
                    state_hash: None,
                },
            );
        }
        for r in rows(
            bundles,
            &["bundle_tag", "group", "lookup_bubble", "clients"],
        )
        .context("bundles.tsv")?
        {
            let mut clients = Vec::new();
            for tok in r["clients"].split_whitespace() {
                let f: Vec<&str> = tok.split(':').collect();
                let ab = f.get(2).map(|s| s.as_bytes()).unwrap_or_default();
                if f.len() != 3 || ab.len() != 2 {
                    bail!("bundles.tsv: bad client {tok:?} (want TYPE:INDEX:AB)");
                }
                clients.push(Client {
                    kind: f[0].parse()?,
                    index: f[1].parse()?,
                    has_a: ab[0] == b'1',
                    has_b: ab[1] == b'1',
                });
            }
            g.bundles.entry(num(r["bundle_tag"])?).or_default().push((
                num(r["group"])?,
                r["lookup_bubble"].parse()?,
                clients,
            ));
        }
        for r in rows(
            activities,
            &[
                "index",
                "hash",
                "name",
                "world",
                "start_region",
                "start_public",
                "private_start",
                "status",
            ],
        )
        .context("activities.tsv")?
        {
            let index: u16 = r["index"].parse()?;
            g.activities.insert(
                index,
                ActivityWorld {
                    index,
                    hash: num(r["hash"])?,
                    name: r["name"].to_string(),
                    world: (r["world"] != "-").then(|| r["world"].to_string()),
                    start_region: opt(r["start_region"])?,
                    start_public: r["start_public"] == "1",
                    private_start: opt(r["private_start"])?,
                    status: r["status"].to_string(),
                },
            );
        }
        Ok(g)
    }

    /// Read `slice-states.tsv` (`world slice_set bubble valid state_hash region_hash`, written by
    /// `tools/script-host/tools/export-bundles.mjs --tables`): each slice set's state name hash.
    /// A slice set the world tables do not have is skipped.
    pub fn load_slice_states(&mut self, text: &str) -> Result<usize> {
        let mut n = 0;
        for r in rows(text, &["world", "slice_set", "state_hash"]).context("slice-states.tsv")? {
            if let Some(s) = self.slices.get_mut(&(r["world"].to_string(), num(r["slice_set"])?)) {
                s.state_hash = Some(num(r["state_hash"])?);
                n += 1;
            }
        }
        Ok(n)
    }

    /// The bundle groups `slice_set` loads, in the client's registration order (global,
    /// authoritative, private), each once: what a slice change makes active.
    pub fn slice_groups(&self, world: &str, slice_set: u32) -> Vec<u32> {
        let mut out: Vec<u32> = Vec::new();
        for tag in self.slices.get(&(world.to_string(), slice_set)).map(|s| s.bundles.as_slice()).unwrap_or_default() {
            for (group, _, _) in self.bundles.get(tag).map(Vec::as_slice).unwrap_or_default() {
                if !out.contains(group) {
                    out.push(*group);
                }
            }
        }
        out
    }

    /// Every slice set of `world`, in order.
    pub fn slice_sets(&self, world: &str) -> Vec<u32> {
        let mut v: Vec<u32> = self.slices.keys().filter(|(w, _)| w == world).map(|(_, s)| *s).collect();
        v.sort_unstable();
        v
    }

    /// The slice sets of `world` that `slice-sets.tsv` marks public, in order: the regions whose
    /// PAH record the host marks public (`+0x04`) and whose ambassador it releases to start a
    /// public session (`+0x19`, [`crate::messages::ReplicateMembership::PAH_REGION_THRESHOLD`]).
    pub fn public_slice_sets(&self, world: &str) -> Vec<u32> {
        let mut v: Vec<u32> = self
            .slices
            .iter()
            .filter(|((w, _), s)| w == world && s.public)
            .map(|((_, id), _)| *id)
            .collect();
        v.sort_unstable();
        v
    }

    /// The slice set a mission phase runs in: the valid state whose name hash is the phase's
    /// (`cine_107_twr_phase` → cine_reveal's 26); else, by the slice the phase names, the bubble's
    /// first valid private state (`plaza` → 24). `None` when neither is known.
    pub fn phase_slice_set(&self, world: &str, phase_hash: u32, slice_hash: Option<u32>) -> Option<u32> {
        let sets = self.slice_sets(world);
        let get = |s: &u32| self.slices.get(&(world.to_string(), *s));
        sets.iter()
            .find(|s| get(s).is_some_and(|x| x.valid && x.state_hash == Some(phase_hash)))
            .or_else(|| {
                let h = slice_hash?;
                sets.iter().find(|s| get(s).is_some_and(|x| x.valid && !x.public && x.region_hash == Some(h)))
            })
            .copied()
    }

    /// The valid PUBLIC slice set of `world` with the same region hash as `slice`, if exactly one
    /// exists (A Stranger's Call: 161, the intro's private variant, -> 160, where phase 2 runs).
    pub fn public_twin(&self, world: &str, slice: u32) -> Option<u32> {
        let h = self.slices.get(&(world.to_string(), slice))?.region_hash?;
        let mut twins = self
            .slice_sets(world)
            .into_iter()
            .filter(|s| *s != slice)
            .filter(|s| self.slices.get(&(world.to_string(), *s)).is_some_and(|x| x.valid && x.public && x.region_hash == Some(h)));
        let first = twins.next()?;
        twins.next().is_none().then_some(first)
    }

    /// The sensor clients `slice_set` registers: (group, type, index, has_a, has_b), deduplicated.
    pub fn sensor_clients(&self, world: &str, slice_set: u32) -> Vec<(u32, Client)> {
        let Some(s) = self.slices.get(&(world.to_string(), slice_set)) else {
            return Vec::new();
        };
        let bubble = (slice_set / 8) as i32;
        let mut out: Vec<(u32, Client)> = Vec::new();
        for tag in &s.bundles {
            for (group, lb, clients) in self.bundles.get(tag).map(Vec::as_slice).unwrap_or_default()
            {
                if *lb != -1 && *lb != bubble {
                    continue;
                }
                for c in clients {
                    if !out
                        .iter()
                        .any(|(g, o)| g == group && o.kind == c.kind && o.index == c.index)
                    {
                        out.push((*group, *c));
                    }
                }
            }
        }
        out
    }

    /// The list file text for `slice_set`, as `sensor_list::params_for_list` reads it.
    pub fn sensor_list(&self, world: &str, slice_set: u32) -> String {
        Self::clients_text(&format!("{world} slice set {slice_set}: generated (D1_AH_WORLDS)"), &self.sensor_clients(world, slice_set))
    }

    /// A list file text for `clients` under the comment `title`.
    pub fn clients_text(title: &str, clients: &[(u32, Client)]) -> String {
        let mut text = format!("# {title}\n");
        for (g, c) in clients {
            text += &format!(
                "{g:#010x} {:#x} {} {} {}\n",
                c.kind,
                c.index,
                u8::from(c.has_a),
                u8::from(c.has_b)
            );
        }
        text
    }

    /// `D1_AH_SCRIPTS_PUBLIC_START_LIST`: the sensor clients of `slice_set`'s GLOBAL bundle tags
    /// only (none of its authoritative or private bundles), with the usual `lookup_bubble` filter
    /// for that slice set's bubble.
    pub fn globals_only(&self, world: &str, slice_set: u32) -> Vec<(u32, Client)> {
        let Some(s) = self.slices.get(&(world.to_string(), slice_set)) else {
            return Vec::new();
        };
        let mut out = Vec::new();
        self.add_clients(&mut out, &s.bundles[..s.global_count.min(s.bundles.len())], Some((slice_set / 8) as i32));
        out
    }

    /// The private bubbles' shared rows: for every NON-public slice set of `world`, in slice-set
    /// order, the clients of its authoritative and private bundle tags whose `lookup_bubble` is -1.
    pub fn negative_union(&self, world: &str) -> Vec<(u32, Client)> {
        let mut out = Vec::new();
        for id in self.slice_sets(world) {
            let s = &self.slices[&(world.to_string(), id)];
            if !s.public {
                self.add_clients(&mut out, &s.bundles[s.global_count.min(s.bundles.len())..], None);
            }
        }
        out
    }

    /// What the live mission host of a story mission that starts in a public slice set served at
    /// the join: [`Self::globals_only`] of the activity's `private_start` slice set, then
    /// [`Self::negative_union`]. Fails when the lifetime record is not among the rows.
    pub fn mission_host_clients(&self, world: &str, private_start: u32) -> Result<Vec<(u32, Client)>> {
        let mut out = self.globals_only(world, private_start);
        self.add_clients_from(&mut out, self.negative_union(world));
        if !out.iter().any(|(_, c)| c.kind == LIFETIME_TYPE) {
            bail!("{world}: the mission host's list has no lifetime record (slice set {private_start}'s globals)");
        }
        Ok(out)
    }

    /// The mission host's full relist when the client reports it is in the activity's public START
    /// slice set: that set's globals (its own bubble's rows, and its player-bundle variant), then
    /// [`Self::negative_union`].
    pub fn mission_host_start_clients(&self, world: &str, start: u32) -> Vec<(u32, Client)> {
        let mut out = self.globals_only(world, start);
        self.add_clients_from(&mut out, self.negative_union(world));
        out
    }

    /// The mission host's list after the client moves into the PRIVATE slice set `slice_set`:
    /// its own list, then [`Self::negative_union`].
    pub fn mission_host_relist_clients(&self, world: &str, slice_set: u32) -> Vec<(u32, Client)> {
        let mut out = self.sensor_clients(world, slice_set);
        self.add_clients_from(&mut out, self.negative_union(world));
        out
    }

    /// Append the clients of `tags` not yet in `out` (by group, kind, index). With `Some(bubble)`
    /// the usual filter applies (`lookup_bubble` -1 or `bubble`); with `None` only -1 rows.
    fn add_clients(&self, out: &mut Vec<(u32, Client)>, tags: &[u32], bubble: Option<i32>) {
        for tag in tags {
            for (group, lb, clients) in self.bundles.get(tag).map(Vec::as_slice).unwrap_or_default() {
                let keep = match bubble {
                    Some(b) => *lb == -1 || *lb == b,
                    None => *lb == -1,
                };
                if !keep {
                    continue;
                }
                self.add_clients_from(out, clients.iter().map(|c| (*group, *c)));
            }
        }
    }

    fn add_clients_from(&self, out: &mut Vec<(u32, Client)>, more: impl IntoIterator<Item = (u32, Client)>) {
        for (group, c) in more {
            if !out.iter().any(|(g, o)| *g == group && o.kind == c.kind && o.index == c.index) {
                out.push((group, c));
            }
        }
    }

    /// What to serve for activity `index`, or why not. With `private_start`, a public start slice set
    /// (which needs a public session the host cannot serve yet) is replaced by the world's first
    /// private one. A world with no private slice set at all (the Lighthouse's social space) keeps
    /// its public start: there is nothing private to stand in.
    pub fn plan(&self, index: u16, private_start: bool) -> Result<Plan> {
        let a = self
            .activities
            .get(&index)
            .ok_or_else(|| anyhow!("activity {index}: no row"))?;
        let name = a
            .world
            .as_deref()
            .ok_or_else(|| anyhow!("activity {index} ({}): no world ({})", a.name, a.status))?;
        let world = self
            .worlds
            .get(name)
            .ok_or_else(|| anyhow!("activity {index}: world {name:?} not in worlds.tsv"))?;
        let mut start = a
            .start_region
            .ok_or_else(|| anyhow!("activity {index}: no start slice set"))?;
        if private_start && a.start_public {
            if let Some(private) = a.private_start {
                start = private;
            }
        }
        let clients = self.sensor_clients(name, start);
        let group = clients
            .iter()
            .find(|(_, c)| c.kind == LIFETIME_TYPE)
            .map(|(g, _)| *g)
            .ok_or_else(|| {
                anyhow!("activity {index}: {name} slice set {start} has no lifetime record")
            })?;
        Ok(Plan {
            index,
            world: world.clone(),
            start_region: start,
            group,
            list: self.sensor_list(name, start),
            status: a.status.clone(),
        })
    }

    /// Plans for `only` (or every activity with a world), and the indexes left out with the reason.
    pub fn plans(
        &self,
        only: Option<&[u16]>,
        private_start: bool,
    ) -> (Vec<Plan>, Vec<(u16, String)>) {
        let (mut ok, mut skipped) = (Vec::new(), Vec::new());
        let all: Vec<u16> = self.activities.keys().copied().collect();
        for &i in only.unwrap_or(&all) {
            match self.plan(i, private_start) {
                Ok(p) => ok.push(p),
                Err(e) => skipped.push((i, e.to_string())),
            }
        }
        (ok, skipped)
    }
}

/// `D1_AH_WORLDS_PLAYER_BUNDLE`: whether the knob is on (`1`; unset or anything else is off).
pub fn player_bundle_enabled() -> bool {
    std::env::var("D1_AH_WORLDS_PLAYER_BUNDLE").is_ok_and(|v| v == "1")
}

/// The group of the game's global sensor bundle (`0x80ffb01c` in `bundles.tsv`). It is the lifetime
/// group of the story missions, and the patrol worlds' start sets have their private players in it.
const GLOBAL_GROUP: u32 = 0x4786_C0E0;

/// The index of the record a generated world's player bundle goes on: `group`'s kind-12 record with
/// the lowest sub (the Tower's hand list and A Guardian Rises' both value the lowest). When `group`
/// (the world's lifetime group) has none, the same in [`GLOBAL_GROUP`]: of the committed worlds only
/// the patrols are like that. `None` when neither group has a kind-12 record.
pub fn player_bundle_index(clients: &[d1_oracle::sensor::SensorClientRef], group: u32) -> Option<usize> {
    let lowest = |g: u32| {
        clients
            .iter()
            .enumerate()
            .filter(|(_, c)| c.name_hash == g && c.name_i8 == crate::row_encoders::KIND_PLAYER_BUNDLE)
            .min_by_key(|(_, c)| c.name_sub)
            .map(|(i, _)| i)
    };
    lowest(group).or_else(|| lowest(GLOBAL_GROUP))
}

/// Serve the joining player's bundle (`D1_AH_WORLDS_PLAYER_BUNDLE`): value the record
/// [`player_bundle_index`] names in `params` (whose `name_hash` is the world's lifetime group) with
/// the mission-form bundle for `key` and spawn `team` (A `+0x38`, as `params_for_list` patches it).
/// An existing value (a hand row, the script bridge's) is never overwritten. True when valued.
pub fn apply_player_bundle(params: &mut d1_oracle::sensor::SensorPhaseUpdate, key: [u8; 8], team: i32) -> bool {
    use crate::row_encoders as re;
    let Some(i) = player_bundle_index(&params.clients, params.name_hash) else {
        return false;
    };
    let c = &mut params.clients[i];
    if c.a_value.is_some() {
        return false;
    }
    let mut image = re::player_bundle_image(key, true);
    if image.len() >= 0x3C {
        image[0x38..0x3C].copy_from_slice(&team.to_le_bytes());
    }
    c.has_a = true;
    c.a_value = Some((re::TAG_PLAYER_BUNDLE, image));
    true
}


/// The `personal` builder of one generated world (`ServedWorld::personal`): `None` when `enabled`
/// is false (the knob, `player_bundle_enabled()`: the frames are then exactly the startup ones) or
/// when the world's list has no player bundle record (logged once at info). Otherwise a closure
/// that, for a join's identity, builds the world's `(team0, team_minus1)` frames with that
/// client's bundle valued. It returns `None` (the startup frames stand) after a warning when it
/// cannot: no key in the identity (warned once per world), or a list or encode error.
pub fn personal_frames(
    enabled: bool,
    world: &str,
    base: &d1_oracle::sensor::SensorPhaseUpdate,
    group: u32,
    list: &str,
) -> Option<crate::state::PersonalFrames> {
    if !enabled {
        return None;
    }
    let probe = crate::sensor_list::params_for_list(base, group, 0, list).ok()?;
    if player_bundle_index(&probe.clients, group).is_none() {
        tracing::info!("generated world {world}: no player bundle record");
        return None;
    }
    let (base, list, world) = (base.clone(), list.to_string(), world.to_string());
    let key_warned = std::sync::atomic::AtomicBool::new(false);
    Some(crate::state::PersonalFrames(std::sync::Arc::new(move |identity: &[u8]| {
        let Some(key) = crate::row_encoders::player_key_of_identity(identity) else {
            if !key_warned.swap(true, std::sync::atomic::Ordering::Relaxed) {
                tracing::warn!("D1_AH_WORLDS_PLAYER_BUNDLE: generated world {world}: the join carries no player key; serving it without a bundle value");
            }
            return None;
        };
        let build = |team: i32| {
            let mut q = crate::sensor_list::params_for_list(&base, group, team, &list)
                .map_err(|e| tracing::warn!("D1_AH_WORLDS_PLAYER_BUNDLE: generated world {world} team {team}: {e:#}"))
                .ok()?;
            apply_player_bundle(&mut q, key, team);
            crate::codec::SchemaCodec::build_sensor(&q)
                .map_err(|e| tracing::warn!("D1_AH_WORLDS_PLAYER_BUNDLE: generated world {world} team {team}: {e:#}"))
                .ok()
        };
        Some((build(0)?, build(-1)?))
    })))
}
#[cfg(test)]
mod tests {
    use super::*;

    const WORLDS: &str = "# GENERATED\nworld\tscenario_tag\tfamily\tprivate_checksum\tpublic_checksum\tbubble_count\tchosen\tpublic_slice_sets\tdestination\tstatic_world\n\
        test_world\t0x80cb800d\t0x1\t0x8fe07299\t0x2\t3\t0,2\t0\tcosmo\t0x19971ce8\n";
    const SLICES: &str = "world\tslice_set\tbubble\tvalid\tpublic\tregion_hash\tdescriptor\tstatic_world\tstatic_bubble\tglobal\tauthoritative\tprivate\n\
        test_world\t0\t0\t1\t1\t0x1\t0x2\t0x3\t0\t0x80000001\t-\t-\n\
        test_world\t16\t2\t1\t0\t0x1\t0x2\t0x3\t2\t0x80000001\t0x80000002\t-\n";
    const BUNDLES: &str = "bundle_tag\tgroup\tlookup_bubble\tclients\n\
        0x80000001\t0x4786c0e0\t-1\t15:0:10 16:3:10 12:5:11\n\
        0x80000002\t0x99999999\t-1\t6:0:10\n\
        0x80000002\t0x99999999\t2\t4:2:11\n\
        0x80000002\t0x99999999\t1\t4:9:11\n";
    const ACTIVITIES: &str = "index\thash\tname\ttype\tworld\tstart_region\tstart_source\tstart_public\tprivate_start\tsensor_group\tstatus\tevidence\n\
        7\t0x6e0dae89\tA Test\tSTORY\ttest_world\t0\tcapture\t1\t16\t0x4786c0e0\tcross-checked\tlive capture\n\
        8\t0xfb5d13a3\tSkirmish\tPVP\t-\t-\t-\t-\t-\t-\tmissing evidence\tno binding\n";

    fn synthetic() -> GeneratedWorlds {
        GeneratedWorlds::parse(WORLDS, SLICES, BUNDLES, ACTIVITIES).unwrap()
    }

    #[test]
    fn public_slice_sets_are_the_rows_marked_public() {
        let g = synthetic();
        assert_eq!(g.public_slice_sets("test_world"), vec![0], "slice set 0 is public, 16 is not");
        assert!(g.public_slice_sets("no_such_world").is_empty());
    }

    #[test]
    fn a_plan_carries_the_worlds_values_and_the_start_sets_clients() {
        let g = synthetic();
        let p = g.plan(7, false).unwrap();
        assert_eq!(
            (
                p.world.checksum,
                p.world.bubble_count,
                p.world.chosen.clone()
            ),
            (0x8FE0_7299, 3, vec![0, 2])
        );
        assert_eq!((p.start_region, p.group), (0, 0x4786_C0E0));
        assert_eq!(
            p.list.lines().skip(1).collect::<Vec<_>>(),
            [
                "0x4786c0e0 0xf 0 1 0",
                "0x4786c0e0 0x10 3 1 0",
                "0x4786c0e0 0xc 5 1 1"
            ]
        );
        // A public start, served privately: the first private slice set, and its bubble's rows only.
        let p = g.plan(7, true).unwrap();
        assert_eq!(p.start_region, 16);
        assert!(
            p.list.contains("0x99999999 0x4 2 1 1") && !p.list.contains(" 9 1 1"),
            "{}",
            p.list
        );
        // Every list line parses as the host's own reader does.
        assert!(p
            .list
            .lines()
            .skip(1)
            .all(|l| d1_oracle::sensor::SensorClientRef::parse_line(l).is_some()));
    }

    #[test]
    fn activities_without_a_world_are_skipped_with_the_reason() {
        let g = synthetic();
        let (ok, skipped) = g.plans(None, false);
        assert_eq!(ok.iter().map(|p| p.index).collect::<Vec<_>>(), [7]);
        assert_eq!(skipped.len(), 1);
        assert!(
            skipped[0].1.contains("no world (missing evidence)"),
            "{}",
            skipped[0].1
        );
        assert!(g.plans(Some(&[9]), false).1[0].1.contains("no row"));
    }

    #[test]
    fn a_public_only_world_keeps_its_public_start() {
        let acts = format!("{ACTIVITIES}10\t0x1\tPublic Only\tSOCIAL\ttest_world\t0\tstand-in\t1\t-\t0x4786c0e0\tgenerated\tx\n");
        let g = GeneratedWorlds::parse(WORLDS, SLICES, BUNDLES, &acts).unwrap();
        assert_eq!(g.plan(10, true).unwrap().start_region, 0, "nothing private to stand in");
        assert_eq!(g.plan(7, true).unwrap().start_region, 16, "the private stand-in");
    }

    #[test]
    fn malformed_rows_are_refused() {
        assert!(GeneratedWorlds::parse(
            WORLDS,
            SLICES,
            "bundle_tag\tgroup\tlookup_bubble\tclients\n0x1\t0x2\t-1\t15:0\n",
            ACTIVITIES
        )
        .is_err());
        assert!(GeneratedWorlds::parse("world\n", SLICES, BUNDLES, ACTIVITIES).is_err());
        assert!(
            GeneratedWorlds::parse(WORLDS, SLICES, BUNDLES, "index\thash\n1\t0x1\t3\n").is_err()
        );
    }

    fn committed() -> GeneratedWorlds {
        let dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../fixtures/56578/worlds");
        GeneratedWorlds::load(&dir).expect("committed tables")
    }

    /// A Stranger's Call: the intro's private variant 161 and the public 160 share a region hash.
    #[test]
    fn a_private_variant_has_its_public_twin() {
        let g = committed();
        assert_eq!(g.public_twin("act_venus_m01_engineering", 161), Some(160));
        assert_eq!(g.public_twin("act_venus_m01_engineering", 999), None, "no such set");
        assert_eq!(g.public_twin("no_such_world", 161), None);
    }

    /// Stream O: every world's PUBLIC checksum is read; a destination's worlds share one.
    #[test]
    fn committed_worlds_carry_their_public_checksums() {
        let g = committed();
        assert_eq!(g.public_checksums.get("act_cosmo_m1_dome_a"), Some(&0xe354_f1ea));
        assert_eq!(g.public_checksums.get("act_cosmo_m0_highway"), Some(&0xe354_f1ea));
        assert_eq!(g.public_checksums.get("act_mars_m01_valley"), Some(&0x325c_4bed));
        assert!(g.public_checksums.len() >= g.worlds.len() / 2, "{} of {}", g.public_checksums.len(), g.worlds.len());
        let dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../fixtures/56578/worlds");
        assert_eq!(read_public_checksums(&dir).unwrap(), g.public_checksums);
    }

    /// The committed tables agree with every world the host measured or read before them.
    #[test]
    fn committed_worlds_match_the_known_worlds() {
        let g = committed();
        for k in crate::worlds::KNOWN_WORLDS {
            let w = g
                .worlds
                .get(k.name)
                .unwrap_or_else(|| panic!("{} not generated", k.name));
            assert_eq!(
                (w.checksum, w.bubble_count),
                (k.checksum, k.bubble_count),
                "{}",
                k.name
            );
            if k.scenario_tag != 0 {
                assert_eq!(w.scenario_tag, k.scenario_tag, "{}", k.name);
            }
            assert!(
                k.chosen.iter().all(|b| w.chosen.contains(b)),
                "{}: {:?} vs {:?}",
                k.name,
                k.chosen,
                w.chosen
            );
        }
    }

    /// The hand-built rows' worlds and starts, as the generated tables give them.
    #[test]
    fn committed_plans_cover_the_hand_built_activities() {
        let g = committed();
        let p = g.plan(164, false).unwrap();
        assert_eq!(
            (p.world.name.as_str(), p.start_region, p.group),
            ("act_cosmo_m0_highway", 113, 0x4786_C0E0)
        );
        let p = g.plan(165, false).unwrap();
        assert_eq!((p.world.name.as_str(), p.start_region), ("cine_reveal", 25));
        assert_eq!(
            p.list.lines().count() - 1,
            22,
            "the client's own cine_reveal list has 22 records"
        );
        assert_eq!(g.plan(0, false).unwrap().world.name, "city_tower_default1");
        let (ok, _) = g.plans(None, false);
        assert!(ok.len() > 250, "{} plans", ok.len());
        for p in &ok {
            let mut params = d1_oracle::sensor::SensorPhaseUpdate {
                gen: 0,
                name_hash: 0,
                name_i8: LIFETIME_TYPE,
                name_sub: 3,
                phase: 3,
                tail: None,
                clients: Vec::new(),
                authority: None,
            };
            params = crate::sensor_list::params_for_list(&params, p.group, -1, &p.list).unwrap();
            assert!(!params.clients.is_empty(), "activity {}", p.index);
        }
    }
    fn keys(v: &[(u32, Client)]) -> Vec<(u32, u8, i16)> {
        v.iter().map(|(g, c)| (*g, c.kind, c.index)).collect()
    }

    /// `D1_AH_SCRIPTS_PUBLIC_START_LIST` (offline, the committed tables): Restoration starts in
    /// public slice set 56; the live mission host served the globals of its private start (8) and
    /// the private bubbles' shared rows, not the 285 public rows of slice set 56.
    #[test]
    fn a_public_start_mission_host_lists_globals_and_shared_private_rows() {
        let g = committed();
        let world = "act_cosmo_m0_5_hangar";
        let a = &g.activities[&166];
        assert!(a.start_public && a.private_start == Some(8));
        assert_eq!(g.sensor_clients(world, 56).len(), 351, "today's list: the public start's whole list");
        let list = g.mission_host_clients(world, 8).unwrap();
        let k = keys(&list);
        let unique: std::collections::HashSet<_> = k.iter().collect();
        assert_eq!(k.len(), unique.len(), "no duplicates");
        eprintln!("mission host join list: {} unique rows", k.len());
        assert_eq!(k.len(), 67, "globals of slice set 8 (63) + 4 shared -1 rows of the private slice sets");
        for want in [(0x51f6_65ba, 0x21, 30), (0x6071_a5f0, 0x11, 17), (0xbdf3_e29c, 0x11, 26), (0xbdf3_e29c, 0x11, 30)] {
            assert!(k.contains(&want), "{want:x?}");
        }
        assert!(k.iter().any(|(g, t, _)| *g == 0x4786_c0e0 && *t == LIFETIME_TYPE), "the lifetime record");
        assert!(k.iter().all(|(g, _, _)| ![0xd7f6_8da0, 0xed3c_5b0a, 0xeaaf_16e2].contains(g)), "no public slice 56 group");
        // The player bundle's rows are slice set 8's (0x80cb8041), not slice set 56's variant (0x80cb92c9).
        assert!(g.slices[&(world.to_string(), 8)].bundles[..g.slices[&(world.to_string(), 8)].global_count].contains(&0x80cb_8041));
        let player: Vec<_> = list.iter().filter(|(g, _)| *g == 0x1200_a031).map(|(_, c)| (c.kind, c.index)).collect();
        let from = |tag: u32| -> Vec<(u8, i16)> {
            g.bundles[&tag].iter().filter(|(grp, lb, _)| *grp == 0x1200_a031 && *lb == -1).flat_map(|(_, _, c)| c.iter().map(|c| (c.kind, c.index))).collect()
        };
        assert_eq!(player, from(0x80cb_8041));
        // 0x80cb92c9 adds bubble 7's rows (4:0, 29:22, 28:23) for group 0x1200a031; the mission host never carried them.
        assert!(!player.contains(&(4, 0)) && !player.contains(&(29, 22)) && !player.contains(&(28, 23)));
    }

    #[test]
    fn a_mission_hosts_relist_into_a_private_slice_set_adds_the_shared_rows() {
        let g = committed();
        let list = g.mission_host_relist_clients("act_cosmo_m0_5_hangar", 104);
        let k = keys(&list);
        let unique: std::collections::HashSet<_> = k.iter().collect();
        assert_eq!(k.len(), unique.len());
        eprintln!("mission host relist into 104: {} unique rows", k.len());
        assert_eq!(k.len(), 100, "generated(104) + the shared -1 rows of the private slice sets");
    }

    // ── D1_AH_WORLDS_PLAYER_BUNDLE (offline, the committed tables) ──────────────────────────────

    fn launch_base() -> d1_oracle::sensor::SensorPhaseUpdate {
        d1_oracle::sensor::SensorPhaseUpdate {
            gen: 0,
            name_hash: 0,
            name_i8: LIFETIME_TYPE,
            name_sub: 3,
            phase: 3,
            tail: None,
            clients: Vec::new(),
            authority: None,
        }
    }

    fn lab_identity() -> Vec<u8> {
        let mut identity = vec![0u8; 40];
        identity[0..8].copy_from_slice(&[9, 8, 7, 6, 5, 4, 3, 2]);
        identity[0x18..0x20].copy_from_slice(&0xD100_0000_0000_0201u64.to_le_bytes());
        identity
    }

    fn queen_params(team: i32) -> (d1_oracle::sensor::SensorPhaseUpdate, u32) {
        let plan = committed().plan(2, false).unwrap();
        assert_eq!(plan.world.name, "city_tower_queen");
        // The Tower's lifetime group: activities.tsv row 2 (city_tower_queen), committed worlds tables.
        assert_eq!(plan.group, 0x40ae_bf90);
        (crate::sensor_list::params_for_list(&launch_base(), plan.group, team, &plan.list).unwrap(), plan.group)
    }

    #[test]
    fn the_player_bundle_goes_on_the_lowest_kind_12_record_only() {
        use crate::row_encoders as re;
        let key = re::player_key_of_identity(&lab_identity()).unwrap();
        assert_eq!(u64::from_be_bytes(key), 0xD100_0000_0000_0201);
        let (plain, group) = queen_params(-1);
        let min_sub = plain.clients.iter().filter(|c| c.name_hash == group && c.name_i8 == 12).map(|c| c.name_sub).min().unwrap();
        let mut served = plain.clone();
        assert!(apply_player_bundle(&mut served, key, -1));
        assert_eq!(served.clients.len(), plain.clients.len());
        let mut valued = 0;
        for (a, b) in served.clients.iter().zip(&plain.clients) {
            if a.a_value.is_some() {
                valued += 1;
                assert_eq!((a.name_hash, a.name_i8, a.name_sub), (group, 12, min_sub));
                assert!(a.has_a);
                assert_eq!(a.a_value, Some((re::TAG_PLAYER_BUNDLE, re::player_bundle_image(key, true))));
            } else {
                assert_eq!(a, b, "every other record is unchanged");
            }
        }
        assert_eq!(valued, 1);
    }

    /// Knob off (`enabled = false`, what `player_bundle_enabled()` gives main.rs when the variable
    /// is unset): no `personal` builder, so the join serves the startup frames, which main.rs builds
    /// with `params_for_list` + `build_sensor` and no `apply_player_bundle`. Independent of the
    /// process environment.
    #[test]
    fn with_the_knob_off_there_is_no_personal_builder_and_no_value() {
        let plan = committed().plan(2, false).unwrap();
        assert!(personal_frames(false, &plan.world.name, &launch_base(), plan.group, &plan.list).is_none());
        let (startup, _) = queen_params(-1);
        assert!(startup.clients.iter().all(|c| c.a_value.is_none()), "generated lists carry no values");
    }

    #[test]
    fn the_personal_builder_serves_the_bundle_per_join_and_warns_not_panics_without_a_key() {
        if !crate::eboot_or_skip("the_personal_builder_serves_the_bundle_per_join") {
            return;
        }
        let plan = committed().plan(2, false).unwrap();
        let base = launch_base();
        let personal = personal_frames(true, &plan.world.name, &base, plan.group, &plan.list).expect("queen has a bundle record");
        let startup = |team: i32| {
            let q = crate::sensor_list::params_for_list(&base, plan.group, team, &plan.list).unwrap();
            crate::codec::SchemaCodec::build_sensor(&q).unwrap()
        };
        let (t0, tm1) = (personal.0)(&lab_identity()).expect("frames");
        assert_ne!(t0, startup(0));
        assert_ne!(tm1, startup(-1));
        assert_ne!(t0, tm1);
        // The same join, twice: the same bytes. Another key: other bytes.
        assert_eq!((personal.0)(&lab_identity()), Some((t0.clone(), tm1.clone())));
        let mut other = lab_identity();
        other[0x18] ^= 0xFF;
        assert_ne!((personal.0)(&other).unwrap().1, tm1);
        // No key in the identity: nothing built (the startup frames stand), every time.
        assert!((personal.0)(&[0u8; 8]).is_none());
        assert!((personal.0)(&[0u8; 8]).is_none());
    }

    #[test]
    fn a_world_without_a_bundle_record_gets_no_personal_builder() {
        let plan = committed().plan(2, false).unwrap();
        let no12: String = plan.list.lines().filter(|l| l.split_whitespace().nth(1) != Some("0xc")).map(|l| format!("{l}\n")).collect();
        assert_ne!(no12, plan.list);
        assert!(personal_frames(true, &plan.world.name, &launch_base(), plan.group, &no12).is_none());
    }

    /// The patrol worlds' lifetime groups have no kind-12 record: the bundle goes on the global
    /// group's lowest one. Every other activity keeps its own lifetime group's record.
    #[test]
    fn only_the_patrols_take_the_bundle_from_the_global_group() {
        let key = [0xD1, 0, 0, 0, 0, 0, 2, 1];
        let (plans, _) = committed().plans(None, false);
        let mut global = Vec::new();
        for plan in &plans {
            let mut p = crate::sensor_list::params_for_list(&launch_base(), plan.group, -1, &plan.list).unwrap();
            let i = player_bundle_index(&p.clients, plan.group).unwrap_or_else(|| panic!("activity {}", plan.index));
            let (group, sub) = (p.clients[i].name_hash, p.clients[i].name_sub);
            if group == plan.group {
                continue;
            }
            assert_eq!((group, sub), (GLOBAL_GROUP, 5), "activity {}", plan.index);
            assert!(apply_player_bundle(&mut p, key, -1));
            assert_eq!(p.clients.iter().filter(|c| c.a_value.is_some()).count(), 1);
            global.push(plan.index);
        }
        global.sort_unstable();
        assert_eq!(global, [9, 10, 11, 93, 94, 95, 96, 97, 424]);
    }

    /// The lifetime record a frame names must be one the world has, or the client drops the frame.
    /// The patrols' groups have two lifetime records and no sub 3: the lower one carries the phase.
    #[test]
    fn every_generated_world_names_a_lifetime_record_it_has() {
        let (plans, _) = committed().plans(None, false);
        let mut several = Vec::new();
        for plan in &plans {
            let p = crate::sensor_list::params_for_list(&launch_base(), plan.group, -1, &plan.list).unwrap();
            let mut subs: Vec<i16> = plan
                .list
                .lines()
                .filter_map(d1_oracle::sensor::SensorClientRef::parse_line)
                .filter(|c| c.name_hash == plan.group && c.name_i8 == p.name_i8)
                .map(|c| c.name_sub)
                .collect();
            subs.sort_unstable();
            assert_eq!(Some(&p.name_sub), subs.first(), "activity {}", plan.index);
            if subs.len() > 1 {
                several.push((plan.index, p.name_sub));
            }
        }
        several.sort_unstable();
        assert_eq!(
            several,
            [(9, 181), (10, 203), (11, 176), (93, 180), (94, 147), (95, 176), (96, 181), (97, 203), (424, 84)]
        );
    }

    #[test]
    fn an_existing_value_is_not_overwritten() {
        let key = [1u8; 8];
        let (mut p, group) = queen_params(-1);
        let i = player_bundle_index(&p.clients, group).unwrap();
        p.clients[i].has_a = true;
        p.clients[i].a_value = Some((0x8080_22A5, vec![0xEE; 0x78]));
        let before = p.clone();
        assert!(!apply_player_bundle(&mut p, key, 0));
        assert_eq!(p.clients, before.clients);
    }

    #[test]
    fn a_group_without_a_bundle_record_changes_nothing() {
        let (mut p, _) = queen_params(0);
        p.clients.retain(|c| c.name_i8 != 12);
        let before = p.clone();
        assert!(!apply_player_bundle(&mut p, [1; 8], 0));
        assert_eq!(p.clients, before.clients);
    }

    #[test]
    fn the_two_team_frames_differ_only_at_the_team_field() {
        let key = [0xD1, 0, 0, 0, 0, 0, 2, 1];
        let image = |team: i32| {
            let (mut p, _) = queen_params(team);
            assert!(apply_player_bundle(&mut p, key, team));
            p.clients.iter().find_map(|c| c.a_value.clone()).unwrap().1
        };
        let (t0, tm1) = (image(0), image(-1));
        assert_eq!(&t0[0x38..0x3C], &0i32.to_le_bytes());
        assert_eq!(&tm1[0x38..0x3C], &(-1i32).to_le_bytes());
        assert_eq!(&t0[..0x38], &tm1[..0x38]);
        assert_eq!(&t0[0x3C..], &tm1[0x3C..]);
    }
}

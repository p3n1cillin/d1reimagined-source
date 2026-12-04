// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later

//! `D1_AH_STATUS_FILE=<path>`: a small JSON file describing the live mission state, for the lab
//! player bot (it reads the file every tick). Unset or empty: off, no file and no work.
//!
//! The writer only observes. The script bridge hands it each script row change it applies, the
//! mission phase, the lifetime, the client's incidents and the squads' live counts; nothing it
//! holds goes on the wire. Rows are named as the scripts name them (`bundle/typeId/typeIndex`,
//! formatted `0x%08X/0x%X/%u`), not by the live group the wire uses.
//!
//! The file is written on every phase, objective-stage or lifetime change, and otherwise at most
//! every [`MIN_INTERVAL`] while anything changed. Each write goes to `<path>.tmp` and is renamed
//! over `<path>`, so a reader never sees a partial file.
//!
//! Fields the host does not know are `null`, never a guess: a squad's `combat` (the sense's
//! state byte has no established meaning), and a cinematic's state is only `playing` or `idle`
//! (the scripts' `playing` field, present or not).

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

use serde_json::{json, Value};

/// The most often the file is rewritten for changes other than a phase, objective stage or lifetime.
pub const MIN_INTERVAL: Duration = Duration::from_millis(250);

/// The most assist lines the file lists (the last ones); `assist_count` is the total.
pub const MAX_ASSISTS_LISTED: usize = 200;

/// A script row reference: bundle, type id, type index (the scripts' own numbering).
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub struct Ref {
    pub bundle: u32,
    pub type_id: u8,
    pub type_index: u32,
}

impl Ref {
    pub fn new(bundle: u32, type_id: u8, type_index: i16) -> Self {
        Self {
            bundle,
            type_id,
            type_index: u32::from(type_index as u16),
        }
    }

    fn from_value(v: &Value) -> Option<Self> {
        Some(Self::new(
            u32::try_from(v.get("bundle")?.as_u64()?).ok()?,
            u8::try_from(v.get("typeId")?.as_u64()?).ok()?,
            i16::try_from(v.get("typeIndex")?.as_i64()?).ok()?,
        ))
    }
}

impl std::fmt::Display for Ref {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(
            f,
            "0x{:08X}/0x{:X}/{}",
            self.bundle, self.type_id, self.type_index
        )
    }
}

fn ref_json(r: Option<Ref>) -> Value {
    r.map_or(Value::Null, |r| Value::String(r.to_string()))
}

fn stage_name(stage: u64) -> &'static str {
    match stage {
        1 => "incoming",
        2 => "active",
        3 => "complete",
        4 => "failed",
        _ => "cleared",
    }
}

#[derive(Clone, Debug, PartialEq)]
struct Objective {
    stage: &'static str,
    nav: Option<Ref>,
}

#[derive(Clone, Debug, PartialEq)]
struct Interactable {
    enabled: bool,
    used: bool,
    filter: Option<Ref>,
}

#[derive(Clone, Debug, PartialEq)]
struct Incident {
    index: u32,
    name: Option<String>,
    t_ms: u64,
}

type UrgentKey = (Option<u32>, Option<u32>, Vec<(Ref, &'static str)>);

/// The status file's state and writer.
#[derive(Debug)]
pub struct StatusFile {
    path: PathBuf,
    started: Instant,
    activity: Option<(u32, String)>,
    phase: Option<(u32, Option<String>)>,
    lifetime: Option<u32>,
    objectives: BTreeMap<Ref, Objective>,
    triggers: BTreeMap<Ref, (bool, Option<f64>)>,
    interactables: BTreeMap<Ref, Interactable>,
    cinematics: BTreeMap<Ref, &'static str>,
    squads: std::collections::BTreeSet<Ref>,
    squad_alive: BTreeMap<Ref, u32>,
    last_incident: Option<Incident>,
    /// `D1_AH_SCRIPTS_ASSIST` (lab, synthetic): the sidecar's assist lines, in order.
    assists: Vec<String>,
    assist_total: usize,
    dirty: bool,
    last_write: Option<Instant>,
    /// What the last write's "write at once" fields were: phase index, lifetime, objective stages.
    last_key: Option<UrgentKey>,
    warned: bool,
}

impl StatusFile {
    pub fn new(path: PathBuf, now: Instant) -> Self {
        Self {
            path,
            started: now,
            activity: None,
            phase: None,
            lifetime: None,
            objectives: BTreeMap::new(),
            triggers: BTreeMap::new(),
            interactables: BTreeMap::new(),
            cinematics: BTreeMap::new(),
            squads: std::collections::BTreeSet::new(),
            squad_alive: BTreeMap::new(),
            last_incident: None,
            assists: Vec::new(),
            assist_total: 0,
            dirty: false,
            last_write: None,
            last_key: None,
            warned: false,
        }
    }

    /// `D1_AH_STATUS_FILE`: `None` when unset or empty.
    pub fn from_env(now: Instant) -> Option<Self> {
        Self::from_value(std::env::var("D1_AH_STATUS_FILE").ok().as_deref(), now)
    }

    pub fn from_value(value: Option<&str>, now: Instant) -> Option<Self> {
        let v = value?.trim();
        (!v.is_empty()).then(|| Self::new(PathBuf::from(v), now))
    }

    pub fn path(&self) -> &Path {
        &self.path
    }

    fn ms(&self, now: Instant) -> u64 {
        now.saturating_duration_since(self.started).as_millis() as u64
    }

    /// The running activity (a different one starts the file's rows over).
    pub fn set_activity(&mut self, index: u32, script: &str) {
        if self
            .activity
            .as_ref()
            .is_some_and(|(i, s)| *i == index && s == script)
        {
            return;
        }
        // The first activity seen keeps what was observed before it (the bridge hands rows over
        // as they arrive, the activity at the next poll); only a change of activity starts over.
        if self.activity.is_none() {
            self.activity = Some((index, script.to_string()));
            self.dirty = true;
            return;
        }
        self.objectives.clear();
        self.triggers.clear();
        self.interactables.clear();
        self.cinematics.clear();
        self.squads.clear();
        self.squad_alive.clear();
        self.phase = None;
        self.last_incident = None;
        self.activity = Some((index, script.to_string()));
        self.dirty = true;
    }

    pub fn set_phase(&mut self, index: u32, name: Option<&str>) {
        let new = Some((index, name.filter(|n| !n.is_empty()).map(String::from)));
        if self.phase != new {
            self.phase = new;
            self.dirty = true;
        }
    }

    /// The lifetime's wire value; a negative one is unknown (`null`).
    pub fn set_lifetime(&mut self, state: i8) {
        let new = u32::try_from(state).ok();
        if self.lifetime != new {
            self.lifetime = new;
            self.dirty = true;
        }
    }

    /// A client incident (by catalogue index, with its name when the catalogue has one).
    pub fn note_incident(&mut self, index: u32, name: Option<&str>, now: Instant) {
        self.last_incident = Some(Incident {
            index,
            name: name.map(String::from),
            t_ms: self.ms(now),
        });
        self.dirty = true;
    }

    /// `D1_AH_SCRIPTS_ASSIST` (lab, synthetic): the sidecar released a wait no player met. The file
    /// then carries `assists` (the sidecar's last 200 lines) and `assist_count` (the total), so no run that used it can
    /// be read as a played mission; without any assist neither key is written.
    pub fn note_assist(&mut self, text: &str) {
        self.assist_total += 1;
        self.assists.push(text.to_string());
        if self.assists.len() > MAX_ASSISTS_LISTED {
            self.assists.remove(0);
        }
        self.dirty = true;
    }

    /// A squad's live count from the client's sense (listed only for a row the scripts hold).
    pub fn set_squad_alive(&mut self, row: Ref, live: u32) {
        if self.squad_alive.insert(row, live) != Some(live) && self.squads.contains(&row) {
            self.dirty = true;
        }
    }

    /// Rows the scripts cleared: a cleared objective stays, as `cleared`; any other row goes.
    pub fn observe_cleared(&mut self, items: &[Ref]) {
        for r in items {
            if let Some(o) = self.objectives.get_mut(r) {
                o.stage = "cleared";
                o.nav = None;
            }
            self.triggers.remove(r);
            self.interactables.remove(r);
            self.cinematics.remove(r);
            self.squads.remove(r);
            self.squad_alive.remove(r);
        }
        self.dirty = true;
    }

    /// One script row change (`ItemChange`: the row, its kind and the script's state).
    pub fn observe_change(&mut self, row: Ref, kind: &str, state: &Value) {
        match kind {
            "playerObjective" => {
                let stage = stage_name(state.get("state").and_then(Value::as_u64).unwrap_or(0));
                let nav = state
                    .get("navPoints")
                    .and_then(Value::as_array)
                    .and_then(|a| a.first())
                    .and_then(|p| p.get("ref"))
                    .and_then(Ref::from_value);
                self.objectives.insert(row, Objective { stage, nav });
            }
            "playerTrigger" => {
                let enabled = state
                    .get("enabled")
                    .and_then(Value::as_bool)
                    .unwrap_or(false);
                self.triggers
                    .insert(row, (enabled, state.get("armedAt").and_then(Value::as_f64)));
            }
            "object" => match state.get("interactable").filter(|i| !i.is_null()) {
                Some(i) => {
                    self.interactables.insert(
                        row,
                        Interactable {
                            enabled: i.get("enabled").and_then(Value::as_bool).unwrap_or(false),
                            used: i
                                .get("used")
                                .and_then(|u| u.get("value"))
                                .and_then(Value::as_bool)
                                .unwrap_or(false),
                            filter: i.get("filter").and_then(Ref::from_value),
                        },
                    );
                }
                None => {
                    self.interactables.remove(&row);
                }
            },
            "cinematic" => {
                let playing = state.get("playing").is_some_and(|p| !p.is_null());
                self.cinematics
                    .insert(row, if playing { "playing" } else { "idle" });
            }
            "squad" => {
                self.squads.insert(row);
            }
            _ => return,
        }
        self.dirty = true;
    }

    /// The JSON the file holds at `now`.
    pub fn snapshot(&self, now: Instant) -> Value {
        let mut snapshot = self.snapshot_base(now);
        if !self.assists.is_empty() {
            snapshot["assists"] = json!(self.assists);
            snapshot["assist_count"] = json!(self.assist_total);
        }
        snapshot
    }

    fn snapshot_base(&self, now: Instant) -> Value {
        json!({
            "schema": 1,
            "t_ms": self.ms(now),
            "activity": {
                "index": self.activity.as_ref().map(|(i, _)| *i),
                "script": self.activity.as_ref().map(|(_, s)| s.as_str()),
            },
            "phase": {
                "index": self.phase.as_ref().map(|(i, _)| *i),
                "name": self.phase.as_ref().and_then(|(_, n)| n.as_deref()),
            },
            "lifetime": self.lifetime,
            "objectives": self.objectives.iter().map(|(r, o)| json!({
                "row": r.to_string(), "stage": o.stage, "nav": ref_json(o.nav),
            })).collect::<Vec<_>>(),
            "triggers": self.triggers.iter().map(|(r, (enabled, armed))| json!({
                "row": r.to_string(), "enabled": enabled, "armed_at": armed,
            })).collect::<Vec<_>>(),
            "interactables": self.interactables.iter().map(|(r, i)| json!({
                "row": r.to_string(), "enabled": i.enabled, "used": i.used, "filter": ref_json(i.filter),
            })).collect::<Vec<_>>(),
            "cinematics": self.cinematics.iter().map(|(r, s)| json!({
                "row": r.to_string(), "state": s,
            })).collect::<Vec<_>>(),
            "squads": self.squads.iter().map(|r| json!({
                "row": r.to_string(), "alive": self.squad_alive.get(r), "combat": Value::Null,
            })).collect::<Vec<_>>(),
            "last_incident": self.last_incident.as_ref().map(|i| json!({
                "index": i.index, "name": i.name, "t_ms": i.t_ms,
            })),
        })
    }

    /// Write the file if something changed: at once for a phase, objective stage or lifetime
    /// change, else when [`MIN_INTERVAL`] has passed since the last write. Call it often.
    pub fn flush(&mut self, now: Instant) {
        if !self.dirty {
            return;
        }
        let key: UrgentKey = (
            self.phase.as_ref().map(|(i, _)| *i),
            self.lifetime,
            self.objectives.iter().map(|(r, o)| (*r, o.stage)).collect(),
        );
        let urgent = self.last_key.as_ref() != Some(&key);
        if !urgent
            && self
                .last_write
                .is_some_and(|t| now.saturating_duration_since(t) < MIN_INTERVAL)
        {
            return;
        }
        self.dirty = false;
        self.last_write = Some(now);
        self.last_key = Some(key);
        let text = self.snapshot(now).to_string();
        if let Err(e) = write_atomic(&self.path, text.as_bytes()) {
            if !std::mem::replace(&mut self.warned, true) {
                tracing::warn!(
                    "D1_AH_STATUS_FILE {}: {e} (further failures are not logged)",
                    self.path.display()
                );
            }
        }
    }
}

/// `<path>.tmp`, written in full, then renamed over `<path>`.
pub fn write_atomic(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    let mut tmp = path.as_os_str().to_owned();
    tmp.push(".tmp");
    let tmp = PathBuf::from(tmp);
    std::fs::write(&tmp, bytes)?;
    std::fs::rename(&tmp, path)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn dir(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("d1-status-file-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    fn read(path: &Path) -> Value {
        serde_json::from_str(&std::fs::read_to_string(path).unwrap()).unwrap()
    }

    fn rf(bundle: u32, type_id: u8, index: i16) -> Ref {
        Ref::new(bundle, type_id, index)
    }

    #[test]
    fn assists_list_the_last_200_and_count_them_all() {
        let mut f = StatusFile::new(PathBuf::from("x.json"), Instant::now());
        for i in 0..250 {
            f.note_assist(&format!("assist {i}"));
        }
        let v = f.snapshot(Instant::now());
        assert_eq!(v["assist_count"], 250);
        let list = v["assists"].as_array().unwrap();
        assert_eq!(list.len(), MAX_ASSISTS_LISTED);
        assert_eq!(list[0], "assist 50");
        assert_eq!(list[199], "assist 249");
    }

    #[test]
    fn unset_or_empty_is_off() {
        let now = Instant::now();
        assert!(StatusFile::from_value(None, now).is_none());
        assert!(StatusFile::from_value(Some(""), now).is_none());
        assert!(StatusFile::from_value(Some("  "), now).is_none());
        assert!(StatusFile::from_value(Some("x.json"), now).is_some());
    }

    #[test]
    fn refs_format_as_the_contract() {
        assert_eq!(rf(0x992B, 0x2C, 52).to_string(), "0x0000992B/0x2C/52");
        assert_eq!(rf(0xDEADBEEF, 3, 4).to_string(), "0xDEADBEEF/0x3/4");
    }

    #[test]
    fn an_empty_snapshot_has_every_key() {
        let t = Instant::now();
        let s = StatusFile::new(PathBuf::from("unused"), t);
        let v = s.snapshot(t + Duration::from_millis(1500));
        assert_eq!(
            v,
            json!({
                "schema": 1, "t_ms": 1500,
                "activity": {"index": null, "script": null},
                "phase": {"index": null, "name": null},
                "lifetime": null,
                "objectives": [], "triggers": [], "interactables": [], "cinematics": [], "squads": [],
                "last_incident": null,
            })
        );
    }

    #[test]
    fn the_snapshot_describes_the_rows() {
        let t = Instant::now();
        let mut s = StatusFile::new(PathBuf::from("unused"), t);
        s.set_activity(7, "cine_reveal");
        s.set_phase(3, Some("phase_three"));
        s.set_lifetime(3);
        // Objectives sort by ref, not arrival.
        s.observe_change(
            rf(0x992B, 0x2B, 9),
            "playerObjective",
            &json!({"state": 3, "navPoints": []}),
        );
        s.observe_change(
            rf(0x992B, 0x2B, 2),
            "playerObjective",
            &json!({"state": 2, "navPoints": [{"ref": {"bundle": 0x992B, "typeId": 0x2C, "typeIndex": 52}, "x": 0, "y": 0, "z": 0}]}),
        );
        s.observe_change(rf(0x992B, 0x2B, 5), "playerObjective", &json!({"state": 1}));
        s.observe_change(
            rf(0x992B, 0x1D, 34),
            "playerTrigger",
            &json!({"enabled": true, "armedAt": 120.5}),
        );
        s.observe_change(
            rf(0x992B, 0x1D, 35),
            "playerTrigger",
            &json!({"enabled": false}),
        );
        s.observe_change(
            rf(0x992B, 0x04, 71),
            "object",
            &json!({"incarnation": 1, "present": true, "interactable": {
                "enabled": true, "filter": {"bundle": 7, "typeId": 33, "typeIndex": 71}, "used": {"stamp": 0, "value": true}}}),
        );
        s.observe_change(
            rf(0x992B, 0x04, 72),
            "object",
            &json!({"incarnation": 1, "present": true}),
        );
        s.observe_change(
            rf(0x992B, 0x08, 1),
            "cinematic",
            &json!({"playing": {"startedAt": 9000}}),
        );
        s.observe_change(rf(0x992B, 0x08, 2), "cinematic", &json!({}));
        s.observe_change(
            rf(0x992B, 0x01, 6),
            "squad",
            &json!({"carried": false, "wave": 1}),
        );
        s.observe_change(
            rf(0x992B, 0x01, 7),
            "squad",
            &json!({"carried": false, "wave": 0}),
        );
        s.set_squad_alive(rf(0x992B, 0x01, 6), 4);
        s.set_squad_alive(rf(0x992B, 0x01, 99), 2); // no row held: not listed
        s.note_incident(3403, Some("player_trigger"), t + Duration::from_millis(900));
        let v = s.snapshot(t + Duration::from_millis(1000));
        assert_eq!(v["activity"], json!({"index": 7, "script": "cine_reveal"}));
        assert_eq!(v["phase"], json!({"index": 3, "name": "phase_three"}));
        assert_eq!(v["lifetime"], json!(3));
        assert_eq!(
            v["objectives"],
            json!([
                {"row": "0x0000992B/0x2B/2", "stage": "active", "nav": "0x0000992B/0x2C/52"},
                {"row": "0x0000992B/0x2B/5", "stage": "incoming", "nav": null},
                {"row": "0x0000992B/0x2B/9", "stage": "complete", "nav": null},
            ])
        );
        assert_eq!(
            v["triggers"],
            json!([
                {"row": "0x0000992B/0x1D/34", "enabled": true, "armed_at": 120.5},
                {"row": "0x0000992B/0x1D/35", "enabled": false, "armed_at": null},
            ])
        );
        assert_eq!(
            v["interactables"],
            json!([{"row": "0x0000992B/0x4/71", "enabled": true, "used": true, "filter": "0x00000007/0x21/71"}])
        );
        assert_eq!(
            v["cinematics"],
            json!([
                {"row": "0x0000992B/0x8/1", "state": "playing"},
                {"row": "0x0000992B/0x8/2", "state": "idle"},
            ])
        );
        assert_eq!(
            v["squads"],
            json!([
                {"row": "0x0000992B/0x1/6", "alive": 4, "combat": null},
                {"row": "0x0000992B/0x1/7", "alive": null, "combat": null},
            ])
        );
        assert_eq!(
            v["last_incident"],
            json!({"index": 3403, "name": "player_trigger", "t_ms": 900})
        );
    }

    #[test]
    fn cleared_rows_go_but_an_objective_keeps_its_last_stage() {
        let t = Instant::now();
        let mut s = StatusFile::new(PathBuf::from("unused"), t);
        let (o, trig) = (rf(1, 0x2B, 1), rf(1, 0x1D, 2));
        s.observe_change(o, "playerObjective", &json!({"state": 2}));
        s.observe_change(trig, "playerTrigger", &json!({"enabled": true}));
        s.observe_cleared(&[o, trig]);
        let v = s.snapshot(t);
        assert_eq!(
            v["objectives"],
            json!([{"row": "0x00000001/0x2B/1", "stage": "cleared", "nav": null}])
        );
        assert_eq!(v["triggers"], json!([]));
    }

    #[test]
    fn a_new_activity_starts_the_rows_over() {
        let t = Instant::now();
        let mut s = StatusFile::new(PathBuf::from("unused"), t);
        s.observe_change(rf(1, 0x2B, 1), "playerObjective", &json!({"state": 2}));
        s.set_activity(1, "a");
        assert_eq!(
            s.snapshot(t)["objectives"].as_array().unwrap().len(),
            1,
            "rows seen before the first activity stay"
        );
        s.observe_change(rf(1, 0x1D, 1), "playerTrigger", &json!({"enabled": true}));
        s.set_activity(1, "a");
        assert_eq!(s.snapshot(t)["triggers"].as_array().unwrap().len(), 1);
        s.set_activity(2, "b");
        assert!(s.snapshot(t)["triggers"].as_array().unwrap().is_empty());
    }

    #[test]
    fn the_write_is_atomic_and_leaves_no_temp_file() {
        let d = dir("atomic");
        let p = d.join("status.json");
        write_atomic(&p, b"{\"a\":1}").unwrap();
        write_atomic(&p, b"{\"a\":2}").unwrap();
        assert_eq!(read(&p), json!({"a": 2}));
        assert!(
            !d.join("status.json.tmp").exists(),
            "the temp file is renamed away"
        );
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn writes_at_once_for_stage_phase_lifetime_else_every_250_ms() {
        let d = dir("timing");
        let p = d.join("status.json");
        let t = Instant::now();
        let mut s = StatusFile::new(p.clone(), t);
        s.flush(t);
        assert!(!p.exists(), "nothing changed: no file");
        s.set_activity(1, "a");
        s.flush(t);
        assert_eq!(read(&p)["activity"]["script"], json!("a"));
        // A trigger change inside the interval waits.
        s.observe_change(rf(1, 0x1D, 1), "playerTrigger", &json!({"enabled": true}));
        s.flush(t + Duration::from_millis(100));
        assert_eq!(read(&p)["triggers"], json!([]));
        s.flush(t + Duration::from_millis(250));
        assert_eq!(read(&p)["triggers"].as_array().unwrap().len(), 1);
        assert_eq!(read(&p)["t_ms"], json!(250));
        // A phase, a lifetime and an objective stage each go out at once.
        s.set_phase(2, Some("p"));
        s.flush(t + Duration::from_millis(260));
        assert_eq!(read(&p)["phase"]["index"], json!(2));
        s.set_lifetime(3);
        s.flush(t + Duration::from_millis(270));
        assert_eq!(read(&p)["lifetime"], json!(3));
        s.observe_change(rf(1, 0x2B, 1), "playerObjective", &json!({"state": 2}));
        s.flush(t + Duration::from_millis(280));
        assert_eq!(read(&p)["objectives"][0]["stage"], json!("active"));
        // The same stage again is not urgent; an incident waits for the interval.
        s.observe_change(rf(1, 0x2B, 1), "playerObjective", &json!({"state": 2}));
        s.note_incident(5, None, t + Duration::from_millis(290));
        s.flush(t + Duration::from_millis(300));
        assert_eq!(read(&p)["last_incident"], Value::Null);
        s.flush(t + Duration::from_millis(530));
        assert_eq!(
            read(&p)["last_incident"],
            json!({"index": 5, "name": null, "t_ms": 290})
        );
        // Unchanged: no rewrite.
        let before = std::fs::read_to_string(&p).unwrap();
        s.flush(t + Duration::from_millis(2000));
        assert_eq!(std::fs::read_to_string(&p).unwrap(), before);
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn an_unwritable_path_does_not_panic() {
        let d = dir("bad");
        let t = Instant::now();
        let mut s = StatusFile::new(d.join("no-such-dir").join("status.json"), t);
        s.set_activity(1, "a");
        s.flush(t);
        s.set_phase(1, None);
        s.flush(t);
        let _ = std::fs::remove_dir_all(&d);
    }
}

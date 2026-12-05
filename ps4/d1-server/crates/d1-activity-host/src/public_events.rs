// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later

//! # Public events on a bubble host (stream G)
//!
//! A public bubble's events are its own scripts, not the mission's: by Bungie's rules (GDC 2015) a
//! mission host may not create or change networked objects in a public bubble, and anything that
//! happens there for everyone is written into the bubble's script. In the live captures the event
//! bundles are sensor groups on the public instance's host: in the Cosmodrome `0x358EBAE1` (region
//! 48) and `0xD2C22DCF` (region 0, the Array, where The Dark Within's Defend the Warsat ran on the
//! instance the client joined at +746 s).
//!
//! What this module owns is the **structure**: which event runs when ([`EventSchedule`], one at a
//! time per bundle, with a quiet spell before each), the event's lifecycle ([`EventPhase`]), who
//! took part ([`Participation`]: a player is engaged by killing or damaging the event's enemies, as
//! the restored scripts' shared event globals bind it), and the reward call at the end
//! ([`crate::open_world::ActivityRewards`]). The event's own behaviour (its squads, objectives and
//! how it scores bronze, silver or gold) is its script, run by the mission-script bridge stream A2
//! is building, reached through [`BubbleScriptBridge`]. Until that bridge lands, [`RecordingBridge`]
//! stands in.
//!
//! ⚠ **Bungie's schedules were never published.** [`PLACEHOLDER_SCHEDULE`] is a labelled stand-in:
//! its windows are not the game's, and its event names are the kinds of public event D1 had, not
//! a list read from content.

use std::collections::BTreeMap;
use std::time::{Duration, Instant};

use crate::open_world::{ActivityOutcome, ActivityRewards, EventTier};

/// The kinds of public event Destiny 1 ran.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum EventKind {
    /// Hold a point until a countdown ends (Warsat Down and its defence).
    Defend,
    /// Kill one powerful enemy before time runs out.
    Elimination,
    /// Kill waves of enemies against a clock.
    Skirmish,
    /// Destroy a Fallen Walker.
    Walker,
    /// A Taken invasion (The Taken King).
    TakenInvasion,
}

/// One event a bundle can run.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ScheduledEvent {
    /// The event's index in its bundle's rotation (the script's variation).
    pub id: u32,
    pub kind: EventKind,
    /// The event's activity hash, for the reward call. 0 until read from content.
    pub activity_hash: u32,
    /// How long it runs before it fails, if the script does not end it first.
    pub time_limit: Duration,
}

/// One bundle's rotation: a quiet spell drawn from `quiet`, then one event picked from `events`.
#[derive(Debug, Clone, Copy)]
pub struct EventSchedule {
    pub bundle: u32,
    pub quiet_min: Duration,
    pub quiet_max: Duration,
    pub events: &'static [ScheduledEvent],
}

const fn ev(id: u32, kind: EventKind, limit_s: u64) -> ScheduledEvent {
    ScheduledEvent { id, kind, activity_hash: 0, time_limit: Duration::from_secs(limit_s) }
}

/// ⚠ **PLACEHOLDER SCHEDULE - NOT BUNGIE'S.** The schedules were server-side and never public. The
/// one live event start on the wire (The Dark Within, region 0) shows an event running on the
/// bubble's host, not when the next would have come. These windows (10-15 minutes quiet, 5 minutes
/// to finish) are stand-ins chosen to be plausible, and the rotations list the kinds of event D1
/// ran in those bubbles, not entries read from content.
///
/// What the 5 November patrol capture adds (`notes/d1-live-captures-patrol-tower-2026-11-06.md`,
/// "Public events"):
/// - **The first quiet spell is live**: both events captured started 485 s (region 0) and 494 s
///   (region 56) after their instance started (from the instances' own 10 Hz stamps), so the
///   windows below are 480-500 s. ⚠ Whether later spells are as long is not in any capture (the
///   client never stayed for a second event), so the same window stands in for them.
/// - Each event's objective record was armed 13 and 31 s before it started.
/// - The two events ran 121 s (Drill Site, on region 56's `0xED3C5B0A`, gold) and 265 s (the triple
///   on region 0's `0xD2C22DCF`, silver), inside the 300 s limits here; no event was seen to fail,
///   so the limits are still stand-ins.
/// - Region 0's Taken spawns ran beside its event on the same host in a cycle of their own
///   (177-178 s), so "one event at a time" holds for the events bundle.
///
/// Region 56 has no row yet: its event's kind is not known.
pub const PLACEHOLDER_SCHEDULE: &[EventSchedule] = &[
    // Cosmodrome region 48 (around dome A).
    EventSchedule {
        bundle: 0x358E_BAE1,
        quiet_min: Duration::from_secs(480),
        quiet_max: Duration::from_secs(500),
        events: &[ev(0, EventKind::Defend, 300), ev(1, EventKind::Defend, 300)],
    },
    // Cosmodrome region 0 (the Array): where Defend the Warsat ran live (twice: The Dark Within in
    // October, and the 5 November triple, with Taken Corruption and Urzok the Hated beside it).
    EventSchedule {
        bundle: 0xD2C2_2DCF,
        quiet_min: Duration::from_secs(480),
        quiet_max: Duration::from_secs(500),
        events: &[ev(0, EventKind::Defend, 300), ev(1, EventKind::Skirmish, 300)],
    },
];

/// The schedule for a bundle, if it has one.
pub fn schedule_for(bundle: u32) -> Option<&'static EventSchedule> {
    PLACEHOLDER_SCHEDULE.iter().find(|s| s.bundle == bundle)
}

/// The Court of Oryx's own rows in the 56578 export of `hiveship_patrols_1` (activity 94, Patrol the
/// Dreadnaught): one bundle, whose groups are named `ring_of_blood_*` (the encounter variants, with
/// `court_t1_t2_music` / `court_t3_music` sequences and `thrall_t1_squad` / `ogre_t1..t3_squad`
/// rows), `statue_a`..`statue_d` (each with a `rune_object`) and `gateway`. Read from the export's
/// row names only: that these are the Court is the names' reading (court / rune / tier), and what
/// the scripts do is not read here.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct CourtOfOryxStub {
    /// The world the bundle is in.
    pub world: &'static str,
    /// The bundle's hash, as the export gives it.
    pub bundle: u32,
    /// The group names holding the encounter variants, as the export gives them.
    pub encounter_groups: &'static [&'static str],
    /// The group names holding the rune statues.
    pub rune_groups: &'static [&'static str],
}

pub const COURT_OF_ORYX_STUB: CourtOfOryxStub = CourtOfOryxStub {
    world: "hiveship_patrols_1",
    bundle: 3_233_183_187,
    encounter_groups: &[
        "ring_of_blood_core", "ring_of_blood_general", "ring_of_blood_3wizards", "ring_of_blood_taken_friends",
        "ring_of_blood_taken_shields", "ring_of_blood_teleporter", "ring_of_blood_teleporter_general",
        "ring_of_blood_teleporter_taken_friends", "ring_of_blood_tough_ogre", "ring_of_blood_turret_ogre",
        "ring_of_blood_ogre_3wizards", "ring_of_blood_ogre_general", "ring_of_blood_ogre_taken_friends",
        "ring_of_blood_shields_3wizards", "ring_of_blood_shields_general", "ring_of_blood_shields_taken_friends",
        "ring_of_blood_mini_crota", "ring_of_blood_vestige", "ring_of_blood_aod_floor",
    ],
    rune_groups: &["statue_a", "statue_b", "statue_c", "statue_ab", "statue_abc", "statue_d"],
};

/// `D1_AH_COURT_OF_ORYX_STUB=1`: declared, not wired. Nothing calls [`note_court_of_oryx_stub`] yet;
/// once the host calls it where a public instance's bundles start, it will recognise the Court of
/// Oryx bundle and say what is not built. Off by default; with it off [`court_of_oryx_stub_for`]
/// finds nothing and no schedule or event changes.
pub fn court_of_oryx_stub_enabled() -> bool {
    std::env::var("D1_AH_COURT_OF_ORYX_STUB").is_ok_and(|v| v == "1")
}

/// The stub entry for a bundle, only while the knob is on.
pub fn court_of_oryx_stub_for(bundle: u32) -> Option<&'static CourtOfOryxStub> {
    (court_of_oryx_stub_enabled() && bundle == COURT_OF_ORYX_STUB.bundle).then_some(&COURT_OF_ORYX_STUB)
}

/// The `stub:` line for the entry.
pub fn court_of_oryx_stub_line(s: &CourtOfOryxStub) -> String {
    format!(
        "stub: Court of Oryx bundle {:#010x} of world {} ({} encounter groups, {} rune groups) - rune summons and tier bosses not built",
        s.bundle, s.world, s.encounter_groups.len(), s.rune_groups.len()
    )
}

/// Log the stub line if `bundle` is the Court's and the knob is on. For the host to call where it
/// starts a public instance's bundles.
pub fn note_court_of_oryx_stub(bundle: u32) -> bool {
    match court_of_oryx_stub_for(bundle) {
        Some(s) => {
            tracing::warn!("{}", court_of_oryx_stub_line(s));
            true
        }
        None => false,
    }
}

/// ⭐ **The interface to the mission-script bridge (stream A2).** A bubble host asks the bridge to
/// run its bundles' scripts and to start or stop an event; the bridge reports back through
/// [`PublicEventRunner::on_script_finished`] and [`PublicEventRunner::on_engagement`]. Kept here as
/// a trait so this stream does not depend on the bridge's module, which may not exist yet.
pub trait BubbleScriptBridge {
    /// Load and start a public instance's bundles (its ambient layer, events, chests, nodes).
    fn start_bundles(&mut self, host: u64, bundles: &[u32]) -> Result<(), String>;
    /// Start one event of a bundle's rotation.
    fn start_event(&mut self, host: u64, bundle: u32, event: &ScheduledEvent) -> Result<(), String>;
    /// Stop an event (its time ran out, or the instance is going away).
    fn stop_event(&mut self, host: u64, bundle: u32, event_id: u32) -> Result<(), String>;
}

/// What a bridge was asked to do, recorded in order.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum BridgeCall {
    StartBundles { host: u64, bundles: Vec<u32> },
    StartEvent { host: u64, bundle: u32, event: u32 },
    StopEvent { host: u64, bundle: u32, event: u32 },
}

/// A bridge that records every call and runs nothing: the stand-in until stream A2's bridge exists.
#[derive(Debug, Default)]
pub struct RecordingBridge {
    pub calls: Vec<BridgeCall>,
}

impl BubbleScriptBridge for RecordingBridge {
    fn start_bundles(&mut self, host: u64, bundles: &[u32]) -> Result<(), String> {
        self.calls.push(BridgeCall::StartBundles { host, bundles: bundles.to_vec() });
        Ok(())
    }
    fn start_event(&mut self, host: u64, bundle: u32, event: &ScheduledEvent) -> Result<(), String> {
        self.calls.push(BridgeCall::StartEvent { host, bundle, event: event.id });
        Ok(())
    }
    fn stop_event(&mut self, host: u64, bundle: u32, event_id: u32) -> Result<(), String> {
        self.calls.push(BridgeCall::StopEvent { host, bundle, event: event_id });
        Ok(())
    }
}

/// The bridge a host runs with until stream A2's exists: every call is refused and named, so no
/// event starts (the rotation goes quiet again) and nothing pretends to run a script.
#[derive(Debug, Default)]
pub struct PendingBridge;

impl BubbleScriptBridge for PendingBridge {
    fn start_bundles(&mut self, _host: u64, _bundles: &[u32]) -> Result<(), String> {
        Err("no mission-script bridge yet (stream A2)".to_string())
    }
    fn start_event(&mut self, _host: u64, _bundle: u32, _event: &ScheduledEvent) -> Result<(), String> {
        Err("no mission-script bridge yet (stream A2)".to_string())
    }
    fn stop_event(&mut self, _host: u64, _bundle: u32, _event_id: u32) -> Result<(), String> {
        Err("no mission-script bridge yet (stream A2)".to_string())
    }
}

/// Where a bundle's rotation is.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum EventPhase {
    /// Nothing running until then.
    Quiet { until: Instant },
    /// An event is running.
    Running { event: ScheduledEvent, since: Instant },
}

/// 56578 incident ids of a public event's completion (PR #328's patrol capture, "Public events";
/// 51539 → 56578 by `incidents-51539-to-56578.tsv`): `public_event_complete` (1554 → 1918),
/// `event_completion_reward2` (2413 → 3076), `event_completion_reward3` (2414 → 3077) and
/// `public_event_complete_gold_tier` (604 → 732).
pub const INCIDENT_PUBLIC_EVENT_COMPLETE: u32 = 1918;
pub const INCIDENT_EVENT_REWARD2: u32 = 3076;
pub const INCIDENT_EVENT_REWARD3: u32 = 3077;
pub const INCIDENT_EVENT_GOLD_TIER: u32 = 732;

/// The completion incidents the bubble's host sends for `result`, in the live order. **Gold** is
/// 1918, 3077, 732 (Drill Site, 5 November; October's Warsat added 2217 beside them); **silver**
/// is 1918, 3076 (the region-0 triple). ⚠ **Bronze was never captured**: it is the completion
/// alone (1918), a labelled stand-in. A failed event sends none.
pub fn completion_incidents(result: EventResult) -> &'static [u32] {
    match result {
        EventResult::Completed(EventTier::Gold) => &[INCIDENT_PUBLIC_EVENT_COMPLETE, INCIDENT_EVENT_REWARD3, INCIDENT_EVENT_GOLD_TIER],
        EventResult::Completed(EventTier::Silver) => &[INCIDENT_PUBLIC_EVENT_COMPLETE, INCIDENT_EVENT_REWARD2],
        EventResult::Completed(EventTier::Bronze) => &[INCIDENT_PUBLIC_EVENT_COMPLETE],
        EventResult::Failed => &[],
    }
}

/// The tier a completion incident set names (the inverse of [`completion_incidents`], for reading
/// captures and replays): None when it is not a completion.
pub fn tier_of_completion(types: &[u32]) -> Option<EventTier> {
    if !types.contains(&INCIDENT_PUBLIC_EVENT_COMPLETE) {
        return None;
    }
    Some(if types.contains(&INCIDENT_EVENT_GOLD_TIER) || types.contains(&INCIDENT_EVENT_REWARD3) {
        EventTier::Gold
    } else if types.contains(&INCIDENT_EVENT_REWARD2) {
        EventTier::Silver
    } else {
        EventTier::Bronze
    })
}

/// How an event ended.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum EventResult {
    /// The script completed it, at this tier.
    Completed(EventTier),
    /// It failed or ran out of time.
    Failed,
}

/// Who took part in the running event: a character is engaged once it kills or damages the
/// event's enemies (the event's script reports each one).
#[derive(Debug, Default, Clone)]
pub struct Participation {
    engaged: BTreeMap<u64, u32>,
}

impl Participation {
    pub fn engage(&mut self, character: u64) {
        *self.engaged.entry(character).or_insert(0) += 1;
    }
    pub fn characters(&self) -> impl Iterator<Item = u64> + '_ {
        self.engaged.keys().copied()
    }
    pub fn is_engaged(&self, character: u64) -> bool {
        self.engaged.contains_key(&character)
    }
}

/// A notice for the host's log and for the instance's players.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum EventNotice {
    Started { bundle: u32, event: u32 },
    Ended { bundle: u32, event: u32, result: EventResult, rewarded: usize },
}

/// One bundle's events on one bubble host.
#[derive(Debug, Clone)]
pub struct PublicEventRunner {
    host: u64,
    schedule: &'static EventSchedule,
    phase: EventPhase,
    participation: Participation,
    rng: u64,
}

impl PublicEventRunner {
    /// Start the rotation: a quiet spell from `now`. The draw is seeded by the host id, so a run is
    /// reproducible.
    pub fn new(host: u64, schedule: &'static EventSchedule, now: Instant) -> Self {
        let mut r = Self {
            host,
            schedule,
            phase: EventPhase::Quiet { until: now },
            participation: Participation::default(),
            rng: host ^ 0x9E37_79B9_7F4A_7C15 ^ u64::from(schedule.bundle),
        };
        r.phase = EventPhase::Quiet { until: now + r.quiet() };
        r
    }

    /// The bundle whose events this runs.
    pub fn bundle(&self) -> u32 {
        self.schedule.bundle
    }

    pub fn phase(&self) -> EventPhase {
        self.phase
    }

    pub fn participation(&self) -> &Participation {
        &self.participation
    }

    fn next(&mut self) -> u64 {
        // xorshift64*
        let mut x = self.rng.max(1);
        x ^= x >> 12;
        x ^= x << 25;
        x ^= x >> 27;
        self.rng = x;
        x.wrapping_mul(0x2545_F491_4F6C_DD1D)
    }

    fn quiet(&mut self) -> Duration {
        let (lo, hi) = (self.schedule.quiet_min.as_secs(), self.schedule.quiet_max.as_secs());
        Duration::from_secs(lo + self.next() % (hi.saturating_sub(lo) + 1))
    }

    /// Advance the clock: start the next event when the quiet spell ends, fail one whose time ran
    /// out. Returns what happened.
    pub fn tick(
        &mut self,
        now: Instant,
        bridge: &mut dyn BubbleScriptBridge,
        rewards: &mut dyn ActivityRewards,
    ) -> Vec<EventNotice> {
        match self.phase {
            EventPhase::Quiet { until } if now >= until && !self.schedule.events.is_empty() => {
                let pick = (self.next() % self.schedule.events.len() as u64) as usize;
                let event = self.schedule.events[pick];
                if let Err(e) = bridge.start_event(self.host, self.schedule.bundle, &event) {
                    tracing::warn!("public event {} of bundle {:#010x} not started: {e}", event.id, self.schedule.bundle);
                    self.phase = EventPhase::Quiet { until: now + self.quiet() };
                    return Vec::new();
                }
                self.participation = Participation::default();
                self.phase = EventPhase::Running { event, since: now };
                vec![EventNotice::Started { bundle: self.schedule.bundle, event: event.id }]
            }
            EventPhase::Running { event, since } if now.saturating_duration_since(since) >= event.time_limit => {
                let _ = bridge.stop_event(self.host, self.schedule.bundle, event.id);
                self.finish(EventResult::Failed, now, rewards)
            }
            _ => Vec::new(),
        }
    }

    /// The event's script reports a kill or damage by `character` on the event's enemies.
    pub fn on_engagement(&mut self, character: u64) {
        if matches!(self.phase, EventPhase::Running { .. }) {
            self.participation.engage(character);
        }
    }

    /// The event's script ended it.
    pub fn on_script_finished(
        &mut self,
        result: EventResult,
        now: Instant,
        rewards: &mut dyn ActivityRewards,
    ) -> Vec<EventNotice> {
        self.finish(result, now, rewards)
    }

    /// End the running event: report every engaged character's outcome, then go quiet again.
    fn finish(&mut self, result: EventResult, now: Instant, rewards: &mut dyn ActivityRewards) -> Vec<EventNotice> {
        let EventPhase::Running { event, .. } = self.phase else { return Vec::new() };
        let (completed, tier) = match result {
            EventResult::Completed(t) => (true, Some(t)),
            EventResult::Failed => (false, None),
        };
        let outcome = ActivityOutcome::PublicEvent { event_id: event.id, completed, tier };
        let mut rewarded = 0;
        for c in self.participation.characters().collect::<Vec<_>>() {
            match rewards.grant_activity_rewards(&crate::rewards::CharacterRef::for_key(c), event.activity_hash, &outcome) {
                Ok(()) => rewarded += 1,
                Err(e) => tracing::warn!("public event {} reward for {c:#x} not granted: {e}", event.id),
            }
        }
        self.phase = EventPhase::Quiet { until: now + self.quiet() };
        vec![EventNotice::Ended { bundle: self.schedule.bundle, event: event.id, result, rewarded }]
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::open_world::RecordingRewards;

    /// PR #328: the tier is the completion incident set, both ways.
    #[test]
    fn an_events_tier_is_its_completion_incident_set() {
        assert_eq!(completion_incidents(EventResult::Completed(EventTier::Gold)), [1918, 3077, 732]);
        assert_eq!(completion_incidents(EventResult::Completed(EventTier::Silver)), [1918, 3076]);
        assert!(completion_incidents(EventResult::Failed).is_empty());
        assert_eq!(tier_of_completion(&[1918, 3077, 732]), Some(EventTier::Gold), "Drill Site");
        assert_eq!(tier_of_completion(&[1918, 3076]), Some(EventTier::Silver), "the region-0 triple");
        assert_eq!(tier_of_completion(&[1918, 3077, 732, 2217]), Some(EventTier::Gold), "October's Warsat");
        assert_eq!(tier_of_completion(&[3076]), None, "no completion without 1918");
        for t in [EventTier::Bronze, EventTier::Silver, EventTier::Gold] {
            assert_eq!(tier_of_completion(completion_incidents(EventResult::Completed(t))), Some(t));
        }
    }

    const HOST: u64 = 0xD1A0_0000_0000_0002;

    #[test]
    fn the_court_of_oryx_stub_is_named_and_only_found_with_its_knob() {
        // The knob is read from the environment: this test only runs the off case in-process.
        let line = court_of_oryx_stub_line(&COURT_OF_ORYX_STUB);
        assert!(line.starts_with("stub: Court of Oryx"), "{line}");
        assert!(line.contains("rune summons and tier bosses not built"), "{line}");
        assert!(line.contains("0xc0b675d3") && line.contains("hiveship_patrols_1"), "{line}");
        assert!(COURT_OF_ORYX_STUB.encounter_groups.iter().all(|g| g.starts_with("ring_of_blood")));
        assert!(COURT_OF_ORYX_STUB.rune_groups.iter().all(|g| g.starts_with("statue_")));
        if std::env::var_os("D1_AH_COURT_OF_ORYX_STUB").is_none() {
            assert!(court_of_oryx_stub_for(COURT_OF_ORYX_STUB.bundle).is_none(), "default off");
            assert!(!note_court_of_oryx_stub(COURT_OF_ORYX_STUB.bundle));
        }
        assert!(schedule_for(COURT_OF_ORYX_STUB.bundle).is_none(), "the stub adds no schedule: nothing runs");
    }

    #[test]
    fn the_placeholder_schedule_covers_the_captured_event_bundles() {
        assert!(schedule_for(0x358E_BAE1).is_some());
        assert!(schedule_for(0xD2C2_2DCF).is_some());
        assert!(schedule_for(0xEAAF_16E2).is_none());
        for s in PLACEHOLDER_SCHEDULE {
            assert!(s.quiet_min <= s.quiet_max && !s.events.is_empty());
        }
    }

    #[test]
    fn an_event_starts_after_the_quiet_spell_and_rewards_whoever_engaged() {
        let t0 = Instant::now();
        let s = schedule_for(0xD2C2_2DCF).unwrap();
        let mut run = PublicEventRunner::new(HOST, s, t0);
        let mut bridge = RecordingBridge::default();
        let mut rewards = RecordingRewards::default();
        let EventPhase::Quiet { until } = run.phase() else { panic!("starts quiet") };
        let wait = until - t0;
        assert!(wait >= s.quiet_min && wait <= s.quiet_max);
        assert!(run.tick(t0, &mut bridge, &mut rewards).is_empty());
        run.on_engagement(1); // nothing running: not counted
        let started = run.tick(until, &mut bridge, &mut rewards);
        let [EventNotice::Started { bundle, event }] = started.as_slice() else { panic!("{started:?}") };
        assert_eq!(*bundle, 0xD2C2_2DCF);
        assert_eq!(bridge.calls, vec![BridgeCall::StartEvent { host: HOST, bundle: 0xD2C2_2DCF, event: *event }]);
        run.on_engagement(1);
        run.on_engagement(2);
        run.on_engagement(1);
        let ended = run.on_script_finished(EventResult::Completed(EventTier::Gold), until, &mut rewards);
        assert!(matches!(ended.as_slice(), [EventNotice::Ended { rewarded: 2, .. }]));
        assert_eq!(rewards.grants.len(), 2);
        assert!(rewards.grants.iter().all(|(_, _, o)| matches!(
            o,
            ActivityOutcome::PublicEvent { completed: true, tier: Some(EventTier::Gold), .. }
        )));
        assert!(matches!(run.phase(), EventPhase::Quiet { .. }));
    }

    #[test]
    fn an_event_that_runs_out_of_time_fails_and_is_stopped() {
        let t0 = Instant::now();
        let s = schedule_for(0x358E_BAE1).unwrap();
        let mut run = PublicEventRunner::new(HOST, s, t0);
        let mut bridge = RecordingBridge::default();
        let mut rewards = RecordingRewards::default();
        let EventPhase::Quiet { until } = run.phase() else { panic!() };
        run.tick(until, &mut bridge, &mut rewards);
        run.on_engagement(5);
        let EventPhase::Running { event, .. } = run.phase() else { panic!("running") };
        let ended = run.tick(until + event.time_limit, &mut bridge, &mut rewards);
        assert!(matches!(ended.as_slice(), [EventNotice::Ended { result: EventResult::Failed, rewarded: 1, .. }]));
        assert!(matches!(bridge.calls.last(), Some(BridgeCall::StopEvent { .. })));
        assert_eq!(
            rewards.grants[0].2,
            ActivityOutcome::PublicEvent { event_id: event.id, completed: false, tier: None }
        );
    }

    #[test]
    fn the_draw_is_reproducible_per_host() {
        let t0 = Instant::now();
        let s = schedule_for(0x358E_BAE1).unwrap();
        let a = PublicEventRunner::new(HOST, s, t0).phase();
        let b = PublicEventRunner::new(HOST, s, t0).phase();
        assert_eq!(a, b);
    }
}

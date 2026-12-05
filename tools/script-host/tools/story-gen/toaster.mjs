// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY } from "../strike-gen/build.mjs";
import { buildBatch6 } from "./batch6_common.mjs";

export const W = "mission_toaster";
// No name was found for the mission's two encounter bundles: each is a file named for its group id.
const HOLD = "bundle_438dbb7b";
const DECK = "bundle_14ea3af7";

// The squads of the hold in the four steps one run of the live capture shows them change on the entry to slice 96.
const HOLD_STEPS = [
  ["guard01_squad", "minion_hive01_squad", "minion_hive02_squad", "minion_hive03_squad", "anchor_hive01_squad"],
  ["guard02_squad"],
  ["officer01_squad", "officer02_squad", "guard03_squad"],
  ["minion_hive04_squad", "minion_hive05_squad", "minion_hive06_squad", "anchor_hive02_squad"],
];
// The squads of the deck in the eleven steps that run shows them change on the entry to slice 88.
const DECK_STEPS = [
  ["guard1_squad", "intruder1_squad"],
  ["guard2_squad", "guard7_squad", "intruder2_squad"],
  ["guard3_squad", "guard4_squad"],
  ["guard5_squad", "guard6_squad"],
  ["taken_ultra_squad"],
  ["wave1_fallen1_squad", "wave1_fallen2_squad", "wave1_fallen3_squad"],
  ["wave1_fallen4_squad", "wave1_fallen5_squad", "wave1_fallen6_squad"],
  ["wave2_cabal1_squad", "wave2_cabal3_squad", "wave2_cabal4_squad"],
  ["wave2_cabal2_squad", "wave2_cabal5_squad", "wave2_cabal6_squad", "wave3_hive1_squad", "wave3_hive1_summon_squad"],
  ["wave3_hive2_squad"],
  ["wave3_hive3_squad"],
];

const steps = (e, list) => list.map((s) => `    ${e.P(...s)}\n    sleep_until(${e.D(...s)})`).join("\n");

export const spec = {
  world: W,
  phaseBundle: W,
  start: ["breech", "infiltrate_breech_phase"],
  pad: 28,
  encountersComment: `The encounters are the mission's own bundles; none has a name found, so each is a file named for its group id. Which phase and objective a squad belongs to is ours; that one run of the live capture serves it, and in which order, is capture (see the README). Public-instance content that the same slices serve is not part of the mission script and is not written. The dialogue and trigger bundle (0x24360d4c) is not written.`,
  rootComment: `Outbound Signal (world ${W}; activity 270 and the activities that name the same world). The root starts nothing of its own: it declares the five phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export; the start slice, the objective order and the slice sequence come from one run of the live capture (Xbox 360, build 51539) of this same world (provenance label capture); the places of the breech phase (first) and the outro phase (last) are inferred; the flow inside a phase is read from row names and is ours or inferred wherever it says so. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences, its cinematics and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: breech is slice set 8, hold 96 and deck 88). One run of the live capture (Xbox 360, build 51539; label capture) shows the party start in slice 8 (the fixture's) and move 8, 96, 88. A phase's region here is the slice its first objective is served in: the first two phases in breech (8), the deck phase's goto in hold (96) and the last two in deck (88). The capture is of one run: it gives the order and the slices, not timings, and no timing is taken from it.`,
  sliceNote: "# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants",
  phases: [
    {
      name: "infiltrate_breech_phase",
      region: "breech",
      short: "the breech (inferred first, the start)",
      comment: `the start, so once the party is ready the activity goes live here. The phase's one objective, breech_hold, never activates in one run of the live capture (Xbox 360, build 51539) and is not scripted (open); the phase is placed first and ends at once (inferred: it is the first type-60 row by its name and the capture shows the hold phase's objective first; trigger firing is never on the wire). The phase's three triggers (hold, stern door, door approach), its navigation and its stern door point are not written.`,
      objectives: [],
      body: `${READY}`,
    },
    {
      name: "assassinate_hold_phase",
      region: "breech",
      short: "go to the hold, kill the officers",
      comment: `the hold. Two objectives in the order one run of the live capture shows them: goto_volume_hold (a volume with its own trigger; active in slice 8 and then in 96: done when the party is in the volume is inferred from the row names) and kill_ai (active in slice 96). The hold's bundle (${HOLD}, served on the entry to slice 96) places its squads in the four steps that run shows them change, each once the one before is dead (ours: that the steps are sequential is not observed), as the second objective starts; it is done once the last step is dead (ours: what counts is not observed). The phase's hold trigger and navigation and the hold location are not written.`,
      objectives: ["goto_volume_hold", "kill_ai"],
      encs: [HOLD],
      body: `goto_volume_hold.announce()
sleep_until(goto_volume_hold.reached())
goto_volume_hold.finish()
kill_ai.announce()
${HOLD}.begin_hold()
sleep_until(${HOLD}.hold_cleared())
kill_ai.finish()`,
    },
    {
      name: "infiltrate_deck_phase",
      region: "hold",
      short: "go to the deck",
      comment: `the way to the deck. One objective, goto_volume_deck (a volume with its own trigger), active in slice 96 and then in 88: that it is done when the party is in the volume is inferred from the row names. The phase's deck trigger, navigation, deck location, console object and terminal ghost link are not written.`,
      objectives: ["goto_volume_deck"],
      body: `goto_volume_deck.announce()
sleep_until(goto_volume_deck.reached())
goto_volume_deck.finish()`,
    },
    {
      name: "defend_deck_phase",
      region: "deck",
      short: "defend the Ghost on the deck",
      comment: `the deck. One objective, defend_ghost (no trigger of its own), active in slice 88. The deck's bundle (${DECK}, served on the entry to slice 88) places its squads in the eleven steps that run shows them change (the guards and intruders, the Taken ultra, then three waves of Fallen, Cabal and Hive), each once the one before is dead (ours: that the steps are sequential is not observed); the objective is done once the last is dead (ours: what counts as defending is not observed). The phase's navigation point is not written.`,
      objectives: ["defend_ghost"],
      encs: [DECK],
      body: `defend_ghost.announce()
${DECK}.begin_defence()
sleep_until(${DECK}.defence_cleared())
defend_ghost.finish()`,
    },
    {
      name: "phase_toaster_outro",
      region: "deck",
      short: "the end (inferred last)",
      outro: true,
      comment: `the end of the mission. Inferred: the phase row has no objective and no other row, and one run of the live capture shows the activity complete after the last objective; it is placed last. The phase waits a short time and completes the activity. The lifetime then ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder).`,
      objectives: [],
      body: `sleep(3)  # open value: ours
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: HOLD,
      id: 0x438dbb7b,
      header: `The hold: the bundle 0x438dbb7b (slice set 96; no name found for it). Written: the squads one run of the live capture shows change after the party enters slice 96, in four steps in that order (the first guard and the first Hive minions and anchor; the second guard; the two officers and the third guard; the other Hive minions and anchor). Not written: the third anchor, the assassinate objective, the monitors of the bundle, the hold trigger, the assassinate kickoff, shortcut and shift triggers: one run of the live capture does not show them change and what places them is not in the rows.`,
      body(e) {
        e.bools.push("hold_done = false");
        return `def begin_hold():
    sc_hold.wake()

# The squads in the four steps one run of the live capture shows them change; the placement and the wait between steps are ours, the order is capture.
script sc_hold():
${steps(e, HOLD_STEPS)}
    hold_done = true

def hold_cleared():
    return hold_done`;
      },
    },
    {
      bundle: DECK,
      id: 0x14ea3af7,
      header: `The deck: the bundle 0x14ea3af7 (slice set 88; no name found for it). Written: the squads one run of the live capture shows change after the party enters slice 88, in eleven steps in that order (the guards and intruders in four steps, the Taken ultra, the first Fallen wave in two steps, the second wave's Cabal in two steps with the first Hive wave and its summon, then the second and third Hive waves). Not written: the blight objects and spawn points, the Taken effect object, the immune hop-on and filter, the defend objective and the kickoff, fallback and deck triggers, the summon squads of the second and third Hive waves: one run of the live capture does not show them change and what places them is not in the rows.`,
      body(e) {
        e.bools.push("defence_done = false");
        return `def begin_defence():
    sc_defence.wake()

# The squads in the eleven steps one run of the live capture shows them change; the placement and the wait between steps are ours, the order is capture.
script sc_defence():
${steps(e, DECK_STEPS)}
    defence_done = true

def defence_cleared():
    return defence_done`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("toaster.mjs")) console.log(JSON.stringify(buildBatch6(spec)));

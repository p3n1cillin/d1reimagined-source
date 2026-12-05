// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY, build } from "../strike-gen/build.mjs";
import { HDR, comment } from "../strike-gen/lib.mjs";
import { CUTSCENE_CLASS } from "./batch4_common.mjs";
import { INTERACT_CLASS } from "./common.mjs";

export const W = "act_moon_m5_strength";
const STR = "enc_strength_m5";
// No name was found for these two bundles: each is a file named for its group id (ours).
const TUBES = "bundle_43f9e8c3";
const RITUAL = "bundle_d53aaa20";

const TUBE_SQUADS = [
  "sq_court_low_b", "sq_court_high_b", "sq_tube_shuttle", "sq_tube_thrall_a", "sq_tube_front", "sq_tube_rear", "sq_tube_thrall_b",
  "sq_tube_rear_upper", "sq_tube_thrall_c", "sq_end_center_thrall", "sq_end_exit_thrall",
];
// The ritual's waves in the order one run of the live capture shows them change (sq_dark_ritual first, listed apart).
const WAVES = [
  ["sq_thrall_exploders_a1", "sq_knights_a", "sq_troopers_a"],
  ["sq_thrall_exploders_b1", "sq_thrall_exploders_b2", "sq_knights_b", "sq_troopers_b"],
  ["sq_minibosses", "sq_troopers_c", "sq_thrall_miniboss"],
];
const LATER = ["sq_m5_thrall_a", "sq_m5_thrall_b", "sq_annex_troopers", "sq_cave_floor", "sq_tower", "sq_bridge"];

const ANOMALY = `${HDR.trim()}
#
# es\\${W}\\${W}_anomaly.esu
#
${comment(`The ritual's anomaly prefab as the bundle keeps it (rows specops_moon_anomaly.o_darkness, .o_traveler_shard and .o_wizard_aura, with a wizard-cast hop-on and its filter): the three objects one run of the live capture shows change during the ritual. The script places them; the hop-on and the filter are not written. Our name for the class.`)}

object o_darkness
object o_traveler_shard
object o_wizard_aura

def arm():
    o_darkness.create()
    o_traveler_shard.create()
    o_wizard_aura.create()
`;

export const spec = {
  world: W,
  phaseBundle: W,
  start: ["hellmouth", "phase_2_hellmouth"],
  pad: 26,
  extraClasses: [
    [`${W}_interact`, INTERACT_CLASS(W, "Used by the button placement at the end of the mission.")],
    [`${W}_cutscene`, CUTSCENE_CLASS(W)],
    [`${W}_anomaly`, ANOMALY],
  ],
  encountersComment: `The encounters are the mission's own bundles: ${STR} in the file named for its bundle (the FNV-1 of the file name is the bundle's group id; the name was recovered by hashing candidates against the export's group ids, see the README) and two without a name found, each a file named for its group id. Which phase and objective a squad belongs to is ours; that one run of the live capture serves it, and in which order, is capture (see the README).`,
  rootComment: `Chamber of Night (world ${W}; activity 180 and the activities that name the same world). The root starts nothing of its own: it declares the eight phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export; the start slice, the objective order and the slice sequence come from one run of the live capture (Xbox 360, build 51539) of this same world (provenance label capture); the place of the cinematic phase (phase_cinematic) is inferred from the slice that run shows; the flow inside a phase is read from row names and is ours or inferred wherever it says so. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: accelerator is slice set 8, hellmouth 16, launchtubes 24 and 25 (one hash for both), strength 88). One run of the live capture (Xbox 360, build 51539; label capture) shows the party start in slice 16 and move 16, 48, 24, 25 (the cinematic), 24, 88. A phase's region here is the slice its first objective is served in in that run. The capture is of one run: it gives the order and the slices, not timings, and no timing is taken from it.`,
  sliceNote: "# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants",
  phases: [
    {
      name: "phase_2_hellmouth",
      region: "hellmouth",
      short: "the Hellmouth interactions (the start)",
      comment: `the start, so once the party is ready the activity goes live here. One objective, a multiple interaction (four binding rows of its own, not written; it has no trigger): active in slice 16. What the four interactions are and what completes the objective are not observed: the 10 s wait is an open value, a placeholder of ours.`,
      objectives: ["obj_m5_multi_interact"],
      decls: [["location", "hellmouth"]],
      body: `${READY}
obj_m5_multi_interact.announce()
sleep(10)  # open value: ours, nothing observed says what the interactions are
obj_m5_multi_interact.finish()`,
    },
    {
      name: "phase_goto_launchtubes",
      region: "hellmouth",
      short: "goto the launch tubes",
      comment: `the walk to the launch tubes. One objective, goto (the trigger has no volume row and is bound to the phase's location row, launchtubes): one run of the live capture shows it served in slices 16, 48 and 24.`,
      objectives: ["pf_objective_goto"],
      areas: { pf_objective_goto: "launchtubes" },
      decls: [["location", "launchtubes"]],
      body: `pf_objective_goto.announce()
sleep_until(pf_objective_goto.reached())
pf_objective_goto.finish()`,
    },
    {
      name: "phase_3_launchtubes",
      region: "launchtubes",
      short: "the cinematic trigger",
      comment: `the launch tubes. One objective, the cinematic trigger (a volume with its own trigger), active in slice 24 in one run of the live capture; the party then enters slice 25, the cinematic.`,
      objectives: ["pf_obj_cine_trigger"],
      body: `pf_obj_cine_trigger.announce()
sleep_until(pf_obj_cine_trigger.reached())
pf_obj_cine_trigger.finish()`,
    },
    {
      name: "phase_cinematic",
      region: "launchtubes",
      short: "the cinematic (inferred)",
      comment: `the cinematic. Inferred: one run of the live capture shows the party in slice 25, a slice of the same region as 24 that holds the door device (o_door_device) changing and returns to 24; this phase row holds the door device and the cinematic (pf_cine_110a_mrt) and no objective, so it is placed here. The cinematic plays and the phase ends when it is done (a player watching or skipping it). What the door device does is not written.`,
      objectives: [],
      decls: [["object", "o_door_device"]],
      instances: [[`${W}_cutscene`, "pf_cine_110a_mrt"]],
      body: `pf_cine_110a_mrt.play()
sleep_until(pf_cine_110a_mrt.done())`,
    },
    {
      name: "phase_goto_strength",
      region: "launchtubes",
      short: "goto Strength",
      comment: `the way to Strength, back in slice 24. One objective, goto (the trigger has no volume row and is bound to the phase's location row, strength): active in 24 and done after the party enters 88. The launch tubes squads of ${TUBES} that one run of the live capture shows activate in slice 24 during it (the court, the tube and the end squads, in the order that run shows) are placed as the objective starts (ours: that they belong to it, and whether they must die, is not observed).`,
      objectives: ["pf_objective_goto"],
      areas: { pf_objective_goto: "strength" },
      decls: [["location", "strength"]],
      encs: [TUBES],
      body: `pf_objective_goto.announce()
${TUBES}.place_tubes()
sleep_until(pf_objective_goto.reached())
pf_objective_goto.finish()`,
    },
    {
      name: "phase_strength_start",
      region: "strength",
      short: "the ritual trigger",
      comment: `the entry to Strength. One objective, the ritual trigger (a volume with its own trigger), active in slice 88. The two squads of ${STR} that one run of the live capture serves on the entry to 88 (sq_cave_ledge and sq_hall) are placed as the objective starts (ours; whether they must die is not observed).`,
      objectives: ["pf_obj_ritual_trigger"],
      encs: [STR],
      body: `pf_obj_ritual_trigger.announce()
${STR}.place_entry()
sleep_until(pf_obj_ritual_trigger.reached())
pf_obj_ritual_trigger.finish()`,
    },
    {
      name: "phase_4_strength",
      region: "strength",
      short: "kill, the jammer",
      comment: `the ritual. Two objectives that one run of the live capture shows overlapping: kill (announced first) and the jammer (it appears while the kill is still counting); here the jammer is announced after the first wave is dead and both are done once the ritual's squads are dead (ours: how the two end is not observed). The phase's own trigger (pt_obj_4) is declared and waited on before the fight (ours: what it is for is not observed). The ritual bundle ${RITUAL} (no name found) is placed in the order one run of the live capture shows it change: the rush gate, the dark ritual squad, the anomaly, the intro and selection gates, the waves, the swords gate (the Void hop-on and the anomaly's wizard-cast hop-on are not written). The later squads of ${STR} (the Strength thralls, then the annex troopers, the cave floor, the tower and the bridge) are placed after the first wave (ours). The damage action point and the climax trigger group are not written.`,
      objectives: ["pf_objective_kill", "pf_gen_obj_jammer"],
      trigs: ["pt_obj_4"],
      encs: [STR, RITUAL],
      body: `pf_objective_kill.announce()
sleep_until(pt_obj_4.is_triggered())
${RITUAL}.begin_ritual()
sleep_until(${RITUAL}.first_wave_cleared())
pf_gen_obj_jammer.announce()
${STR}.begin_later()
sleep_until(${RITUAL}.ritual_cleared() and ${STR}.later_cleared())
pf_gen_obj_jammer.finish()
pf_objective_kill.finish()`,
    },
    {
      name: "phase_strength_complete",
      region: "strength",
      short: "the button (the end)",
      outro: true,
      comment: `the end. One objective, the button (the objective has no trigger): the button's placement object (pf_placement_button_a, an object with its filter; one run of the live capture shows its row change after the objective starts) is placed as it starts (ours) and the objective is done once a player has used it. The phase waits a short time and completes the activity. The lifetime then ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder).`,
      objectives: ["pf_objective_button_a"],
      instances: [[`${W}_interact`, "pf_placement_button_a"]],
      body: `pf_objective_button_a.announce()
pf_placement_button_a.arm()
sleep_until(pf_placement_button_a.used())
pf_objective_button_a.finish()
sleep(3)  # open value: ours
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: TUBES,
      id: 0x43f9e8c3,
      header: `The launch tubes: the bundle 0x43f9e8c3 (slice set 24; no name found for it). Written: the eleven squads one run of the live capture shows activate in slice 24, in that order (the low and high court squads, the tube shuttle, front, rear and thralls, and the end squads). Not written: the other court, hold-point, gate and end squads, the gate objects, the triggers and the monitor, the squad groups (the rows list no children) and the ogre roar sequence: one run of the live capture does not show them change and what places them is not in the rows.`,
      body(e) {
        return `def place_tubes():
${TUBE_SQUADS.map((n) => `    ${e.P(n)}`).join("\n")}`;
      },
    },
    {
      bundle: STR,
      header: `Strength: the bundle ${STR} (slice set 88). Written: sq_cave_ledge and sq_hall (served on the entry to 88), then the squads one run of the live capture shows later (sq_m5_thrall_a and sq_m5_thrall_b, sq_annex_troopers, sq_cave_floor, sq_tower and sq_bridge). Not written: the cave thrall, the annex ogre, the cutter, the gate objects, the triggers and the squad groups: one run of the live capture does not show them change and what places them is not in the rows.`,
      body(e) {
        e.bools.push("later_done = false");
        return `def place_entry():
    ${e.P("sq_cave_ledge")}
    ${e.P("sq_hall")}

def begin_later():
    sc_later.wake()

script sc_later():
${LATER.map((n) => `    ${e.P(n)}`).join("\n")}
    sleep_until(${e.D(...LATER)})
    later_done = true

def later_cleared():
    return later_done`;
      },
    },
    {
      bundle: RITUAL,
      id: 0xd53aaa20,
      header: `The ritual: the bundle 0xd53aaa20 (slice set 88; no name found for it). Written: the four gate objects (o_gate_rush, o_gate_intro, o_gate_selection, o_gate_swords), the dark ritual squad (sq_dark_ritual) and the anomaly prefab (specops_moon_anomaly: o_darkness, o_traveler_shard, o_wizard_aura), and the waves one run of the live capture shows change, in that order: the first exploders, knights and troopers, the second exploders, knights and troopers, the minibosses, the third troopers and the thrall miniboss. Not written: sq_thrall, sq_thrall_intro, sq_thrall_exploders_a2 and _b3, sq_minibosses_tier2, the lasers, ghosts and the damage void, the Void hop-on (ho_void_t01) and the anomaly's wizard-cast hop-on and filter, the hazard filter, the wave announcement sequences and action points, the gate triggers and the squad groups: one run of the live capture does not show them change and what places them is not in the rows.`,
      extraDecls: [`${W}_anomaly specops_moon_anomaly`],
      body(e) {
        e.bools.push("first_wave_done = false", "ritual_done = false");
        e.obj("o_gate_rush", "o_gate_intro", "o_gate_selection", "o_gate_swords");
        return `def begin_ritual():
    sc_ritual.wake()

# The order one run of the live capture shows the rows change; the placement is ours, the order is capture.
script sc_ritual():
    o_gate_rush.create()
    ${e.P("sq_dark_ritual")}
    specops_moon_anomaly.arm()
    o_gate_intro.create()
    o_gate_selection.create()
    ${e.F(...WAVES[0])}
    first_wave_done = true
    ${e.F(...WAVES[1])}
    ${e.F(...WAVES[2])}
    o_gate_swords.create()
    sleep_until(${e.D("sq_dark_ritual")})
    ritual_done = true

def first_wave_cleared():
    return first_wave_done

def ritual_cleared():
    return ritual_done`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("moon_m5.mjs")) console.log(JSON.stringify(build(spec)));

// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY, build } from "../strike-gen/build.mjs";
import { INTERACT_CLASS } from "./common.mjs";

export const W = "act_moon_m3_lowercitadel";
const WIS = "enc_wisdom_amb1";
const LOW = "enc_lowercitadel_amb1";
const STR = "enc_strength_m3";

// The squads of the Strength bundle, in the order one run of the live capture lists them (the kill phase places all of them
// but sq_m3_rear, which the interaction phase places).
const KILL_SQUADS = [
  "sq_cave_thrall", "sq_cave_floor", "sq_m3_guard_front", "sq_m3_guard_rear", "sq_m3_thrall_intro", "sq_m3_guard_entry",
  "sq_m3_thrall_stairs", "sq_m3_trooper_stairs", "sq_m3_thrall_a", "sq_m3_push_a_a", "sq_m3_push_a_b", "sq_m3_push_a_c",
  "sq_m3_exploder1", "sq_m3_exploder2", "sq_m3_push_b_a", "sq_m3_push_b_b",
];
// The Lower Citadel squads, in the order one run of the live capture shows them activate.
const CITADEL_STEPS = [
  ["sq_drop_wisdom_cutter"], ["sq_strength_trans"], ["sq_drop_wisdom"], ["sq_drop_strength"], ["sq_arena", "sq_arena_minions"],
  ["sq_wisdom_trans"], ["sq_arena_minions_2"], ["sq_strength_wave2"],
];
// The transports and the cutter leave on dropship control-point paths we do not script, so they never reach 0 live members;
// the clear waits only on the six combat squads (a stand-in until the paths are written; ours).
const CITADEL_UNWAITED = ["sq_drop_wisdom_cutter", "sq_strength_trans", "sq_wisdom_trans"];
const CITADEL_WAITED = CITADEL_STEPS.flat().filter((n) => !CITADEL_UNWAITED.includes(n));

export const spec = {
  world: W,
  phaseBundle: W,
  start: ["accelerator", "phase_wisdom"],
  pad: 26,
  extraClasses: [[`${W}_interact`, INTERACT_CLASS(W, "Used by the Strength interaction (the placement of the console).")]],
  encountersComment: `The encounters are the mission's own bundles, each in the file named for its bundle (the FNV-1 of the file name is the bundle's group id; the names were recovered by hashing candidates against the export's group ids, see the README). Which phase and objective a squad belongs to is ours; that one run of the live capture serves it, and in which order, is capture (see the README).`,
  rootComment: `The World's Grave (world ${W}; activity 176 and the activities that name the same world). The root starts nothing of its own: it declares the five phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export; the start slice, the objective order and the slice sequence come from one run of the live capture (Xbox 360, build 51539) of this same world (provenance label capture); the place of the last phase (phase_strength_complete) is inferred; the flow inside a phase is read from row names and is ours or inferred wherever it says so. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences, its cinematics and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: accelerator is slice set 8, lowercitadel 40, strength 88, wisdom 104). One run of the live capture (Xbox 360, build 51539; label capture) shows the party start in slice 8 (the activity table's private_start of 24 is never seen) and move 8, 104, 40, 88. A phase's region here is the slice its first objective is served in in that run. The capture is of one run: it gives the order and the slices, not timings, and no timing is taken from it.`,
  sliceNote: "# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants",
  phases: [
    {
      name: "phase_wisdom",
      region: "accelerator",
      short: "goto the Lower Citadel (the start)",
      comment: `the walk out of the start slice; the first phase, so once the party is ready the activity goes live here. One objective, goto, whose trigger has no volume row and is bound to the phase's location row (lowercitadel): one run of the live capture shows it served in slices 8 and 104 and again in 40. The bridge's thrall and wizard squads of ${WIS} (sq_bridge_thrall, then sq_bridge_wizard: the order one run of the live capture shows them activate, in slice 104) are placed as the objective starts (ours: that they belong to this objective, and whether they must die, is not observed).`,
      objectives: ["pf_objective_goto"],
      areas: { pf_objective_goto: "lowercitadel" },
      decls: [["location", "lowercitadel"]],
      encs: [WIS],
      body: `${READY}
pf_objective_goto.announce()
${WIS}.place_bridge()
sleep_until(pf_objective_goto.reached())
pf_objective_goto.finish()`,
    },
    {
      name: "phase_lowercitadel",
      region: "lowercitadel",
      short: "the ultra trigger, the loot",
      comment: `the Lower Citadel. Two objectives in the order one run of the live capture shows them, both active in slice 40: the ultra trigger (a volume with its own trigger) and the loot. The loot's own rows (its loot row, its squad binding) are not written and what completes the objective is not observed: ours, it is done once the encounter's combat squads (${LOW}: the drops, the wave squads and the arena, placed in the order one run of the live capture shows them activate) are dead; the cutter and the transports are placed too but not waited on (they leave on dropship paths we do not script).`,
      objectives: ["pf_obj_ultra_trigger", "pf_objective_loot"],
      encs: [LOW],
      body: `pf_obj_ultra_trigger.announce()
sleep_until(pf_obj_ultra_trigger.reached())
pf_obj_ultra_trigger.finish()
pf_objective_loot.announce()
${LOW}.begin_citadel()
sleep_until(${LOW}.citadel_cleared())
pf_objective_loot.finish()`,
    },
    {
      name: "phase_strength",
      region: "lowercitadel",
      short: "goto Strength, kill",
      comment: `the way to Strength and the first fight. Two objectives in the order one run of the live capture shows them: goto (the trigger has no volume row and is bound to the phase's location row, strength; active in slice 40 and again in 88) and kill (active in 88). The two music triggers (pt_music_str_start, pt_music_str_alt) are declared; the music is not written. The Strength bundle's squads (${STR}: the cave, the guards, the stairs, the pushes and the exploders, placed in the order one run of the live capture lists them, served on the entry to slice 88) are placed as the kill starts and it is done once they are dead (ours: which squads it counts is not observed).`,
      objectives: ["pf_objective_goto", "pf_objective_kill"],
      areas: { pf_objective_goto: "strength" },
      decls: [["location", "strength"]],
      trigs: ["pt_music_str_start", "pt_music_str_alt"],
      encs: [STR],
      body: `pf_objective_goto.announce()
sleep_until(pf_objective_goto.reached())
pf_objective_goto.finish()
pf_objective_kill.announce()
${STR}.begin_kill()
sleep_until(${STR}.kill_cleared())
pf_objective_kill.finish()`,
    },
    {
      name: "phase_strength_b",
      region: "strength",
      short: "interact, defend",
      comment: `the second half of Strength. Two objectives in the order one run of the live capture shows them, both in slice 88: the interaction and the defence. The placement object of the interaction (pf_obj_strength_interact_place, an object with its filter; one run of the live capture shows its row change while the kill objective runs) is placed as the interaction starts (ours) and the objective is done once a player has used it. The console, door, cage and spec-ops objects of ${STR} (o_m3_console_scan, o_m3_doors, o_m3_console_cage, o_m3_spec_ops) and its rear squad (sq_m3_rear) are placed with it, the rear squad being what the defence waits on (ours; the capture shows the objects and the squad during the interaction and the defence). The wave announcement (seq_wave_announce1), the climax trigger group and its volume are not written.`,
      objectives: ["pf_obj_strength_interact", "pf_obj_strength_defend"],
      instances: [[`${W}_interact`, "pf_obj_strength_interact_place"]],
      encs: [STR],
      body: `pf_obj_strength_interact.announce()
pf_obj_strength_interact_place.arm()
${STR}.begin_interact()
sleep_until(pf_obj_strength_interact_place.used())
pf_obj_strength_interact.finish()
pf_obj_strength_defend.announce()
sleep_until(${STR}.rear_cleared())
pf_obj_strength_defend.finish()`,
    },
    {
      name: "phase_strength_complete",
      region: "strength",
      short: "the end (inferred last)",
      outro: true,
      comment: `the end of the mission. Inferred: the phase row has no objective and no other row; it is placed last (one run of the live capture shows the activity completing after the defence). The phase waits a short time and completes the activity. The lifetime then ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder).`,
      objectives: [],
      body: `sleep(3)  # open value: ours
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: WIS,
      header: `The Wisdom landing and bridge: the bundle ${WIS} (slice set 104). Written: the bridge's thrall and wizard squads (sq_bridge_thrall, sq_bridge_wizard), the two squads one run of the live capture shows activate, in that order. Not written: the landing, hub and reactor squads, the rest of the bridge (thrall_b, trooper, nightmask), the cutter, the spawn triggers and the reactor despawn monitor and filter, the firing areas and the squad groups (the rows list no children): one run of the live capture does not show them change and what places them is not in the rows.`,
      body(e) {
        return `def place_bridge():
    ${e.P("sq_bridge_thrall")}
    ${e.P("sq_bridge_wizard")}`;
      },
    },
    {
      bundle: LOW,
      header: `The Lower Citadel: the bundle ${LOW} (slice set 40). Written: the eight steps one run of the live capture shows activate, in order: the Wisdom drop's cutter (sq_drop_wisdom_cutter, with its pilot), the Strength transport, the Wisdom drop, the Strength drop, the arena with its minions, the Wisdom transport, the second arena minions and the second Strength wave. Not written: the wormway, the halls, the first waves, the Strength cutter's drop, the loot, the triggers and monitors, the dynamic objects, the control point paths of the dropships (so the cutter and the two transports are placed but the clear does not wait on them: a stand-in of ours until the paths are written) and the kill volumes: one run of the live capture does not show them change and what places them is not in the rows.`,
      body(e) {
        e.bools.push("citadel_done = false");
        const steps = CITADEL_STEPS.map((s) => `    ${e.P(...s)}`).join("\n");
        const all = e.D(...CITADEL_WAITED);
        return `def begin_citadel():
    sc_citadel.wake()

# The squads in the order one run of the live capture shows them activate; the placement is ours, the order is capture.
script sc_citadel():
${steps}
    # Stand-in (ours): the cutter and the two transports (${CITADEL_UNWAITED.join(", ")}) are placed but not waited on, as
    # they leave on dropship control-point paths that are not scripted and would never reach 0 live members.
    sleep_until(${all})
    citadel_done = true

def citadel_cleared():
    return citadel_done`;
      },
    },
    {
      bundle: STR,
      header: `Strength: the bundle ${STR} (slice set 88). Written: the squads one run of the live capture lists on the entry to slice 88, in that order (the cave, the guards, the stairs, the pushes, the two first exploders and sq_m3_rear), and the four objects it shows during the interaction and the defence (o_m3_console_scan, o_m3_doors, o_m3_console_cage, o_m3_spec_ops). Not written: the squads that run does not list (sq_cave_ledge, sq_hall, sq_annex_ogre, sq_annex_troopers, sq_tower, sq_bridge, sq_m3_push_b_c, the exploders 3 and 4 and the shrieker), the gate objects, the bubble, intro, guard-entry, objective and rush triggers, the firing areas and squad groups: what places them is not in the rows.`,
      body(e) {
        e.bools.push("kill_done = false", "rear_done = false");
        e.obj("o_m3_console_scan", "o_m3_doors", "o_m3_console_cage", "o_m3_spec_ops");
        const kill = KILL_SQUADS.map((n) => `    ${e.P(n)}`).join("\n");
        return `def begin_kill():
    sc_kill.wake()

# The squads in the order one run of the live capture lists them; the placement is ours, the order is capture.
script sc_kill():
${kill}
    sleep_until(${e.D(...KILL_SQUADS)})
    kill_done = true

def kill_cleared():
    return kill_done

def begin_interact():
    o_m3_console_scan.create()
    o_m3_doors.create()
    o_m3_console_cage.create()
    o_m3_spec_ops.create()
    sc_rear.wake()

script sc_rear():
    ${e.F("sq_m3_rear")}
    rear_done = true

def rear_cleared():
    return rear_done`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("moon_m3.mjs")) console.log(JSON.stringify(build(spec)));

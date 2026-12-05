// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY, build } from "../strike-gen/build.mjs";
import { INTERACT_CLASS } from "./common.mjs";

export const W = "act_mars_m06_subway";
const LOB = "enc_lobby_m06";
const SUB = "enc_subway_m06";
const GA = "enc_gatehouse_amb1";

// The squads of the lobby bundle, in the order one run of the live capture shows them activate on the entry to slice 96.
const SOUTH_FIRST = ["sq_s_cloud1", "sq_s_cloud2_support2"];
const SOUTH_STEPS = [["sq_s_cloud1_support1"], ["sq_s_cloud2"], ["sq_s_cloud2_support1"]];
const SOUTH_BACK = ["sq_s_back_support1", "sq_s_back_support2"];
const NORTH_STEPS = [["sq_n_plat_support1"], ["sq_n_mezz_support1"]];
const NORTH_PIT = [["sq_n_pit_turret"], ["sq_n_cloud1", "sq_n_cloud1_support1", "sq_n_cloud1_support2", "sq_n_cloud1_support3"], ["sq_n_cloud2", "sq_n_cloud2_support3", "sq_n_cloud2_support4"]];
// The subway's squads, in that order (slice 176).
const PLAT_WIDE = ["sq_plat_wide_support1", "sq_plat_wide_support2", "sq_plat_wide_support3", "sq_plat_wide_support4", "sq_plat_wide_cloud"];
const PLAT_THIN = ["sq_plat_thin_support1", "sq_plat_thin_support2"];
const GATE1 = ["sq_warpgate1_support1", "sq_warpgate1_support3", "sq_warpgate1_support4"];
const GATE2 = [["sq_warpgate2_support1", "sq_warpgate2_support4"], ["sq_warpgate2_support2", "sq_warpgate2_support3"]];
const GATES345 = [
  ["sq_warpgate3_support1", "sq_warpgate4_major_anchor1", "sq_warpgate4_support1", "sq_warpgate5_support1"],
  ["sq_warpgate3_support2", "sq_warpgate5_support2"],
  ["sq_warpgate4_support2"],
];
const INFINITE = "sq_warpgate5_support_infinite";

export const spec = {
  world: W,
  phaseBundle: W,
  start: ["plains", "phase_m06_battleground_goto"],
  pad: 32,
  extraClasses: [[`${W}_interact`, INTERACT_CLASS(W, "Used by the subway's closing interaction.")]],
  encountersComment: `The encounters are the mission's own bundles, each in the file named for its bundle (the FNV-1 of the file name is the bundle's group id; the names were recovered by hashing candidates against the export's group ids, see the README). Which phase and objective a squad belongs to is ours; that one run of the live capture serves it, and in which order, is capture (see the README).`,
  rootComment: `A Rising Tide (world ${W}; activity 202 and the activities that name the same world). The root starts nothing of its own: it declares the eight phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export; the start slice, the objective order and the slice sequence come from one run of the live capture (Xbox 360, build 51539) of this same world (provenance label capture); the two lobby objectives overlap in that run and are run one after the other here; the flow inside a phase is read from row names and is ours or inferred wherever it says so. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: plains is slice set 144, battleground 8, lobby 96 and subway 176; slices 16 (bg_ruin) and 192 (transit) are passed through and are no phase's region). One run of the live capture (Xbox 360, build 51539; label capture) shows the party start in slice 144 and move 144, 8, 16, 192, 96, 176. A phase's region here is the slice its first objective is served in in that run. The capture is of one run: it gives the order and the slices, not timings, and no timing is taken from it.`,
  sliceNote: "# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants",
  phases: [
    {
      name: "phase_m06_battleground_goto",
      region: "plains",
      short: "goto the battleground (the start)",
      comment: `the start, so once the party is ready the activity goes live here. One objective, goto the battleground, whose trigger has no volume row and is bound to the phase's location row (battleground): one run of the live capture shows it served in slice 144 and then 8.`,
      objectives: ["pf_objective_battleground_goto"],
      areas: { pf_objective_battleground_goto: "battleground" },
      decls: [["location", "battleground"]],
      body: `${READY}
pf_objective_battleground_goto.announce()
sleep_until(pf_objective_battleground_goto.reached())
pf_objective_battleground_goto.finish()`,
    },
    {
      name: "phase_m06_battleground",
      region: "battleground",
      short: "the battleground interaction",
      comment: `the battleground. One objective, an interaction (no trigger, and no placement row of its own in the phase): one run of the live capture shows it served in slice 8. What completes it is not observed: the 10 s wait is an open value, a placeholder of ours.`,
      objectives: ["pf_objective_battleground_interact"],
      body: `pf_objective_battleground_interact.announce()
sleep(10)  # open value: ours, nothing observed says what the interaction needs
pf_objective_battleground_interact.finish()`,
    },
    {
      name: "phase_m06_lobby_goto",
      region: "battleground",
      short: "goto the lobby",
      comment: `the way to the lobby. One objective, goto (the trigger has no volume row and is bound to the phase's location row, lobby): one run of the live capture shows it served in slice 8 and then 96. The gatehouse ambush bundle's lights trigger (pt_lights, ${GA}) never changed a squad in that run and which phase it belongs to is not observed: it is declared here and not waited on (ours).`,
      objectives: ["pf_objective_lobby_goto"],
      areas: { pf_objective_lobby_goto: "lobby" },
      decls: [["location", "lobby"]],
      encs: [GA],
      body: `pf_objective_lobby_goto.announce()
sleep_until(pf_objective_lobby_goto.reached())
pf_objective_lobby_goto.finish()`,
    },
    {
      name: "phase_m06_lobby_s",
      region: "lobby",
      short: "the south trigger",
      comment: `the lobby's south side. One objective (a volume with its own trigger). In one run of the live capture this objective and the north one (the next phase) are active at once in slice 96; here they run one after the other, south first (ours). The south squads of ${LOB} (served on the entry to 96, in the order that run shows) are placed as it starts, behind the south triggers (read from the names, ours).`,
      objectives: ["pf_objective_lobby_s_trigger"],
      encs: [LOB],
      body: `pf_objective_lobby_s_trigger.announce()
${LOB}.begin_south()
sleep_until(pf_objective_lobby_s_trigger.reached())
pf_objective_lobby_s_trigger.finish()`,
    },
    {
      name: "phase_m06_lobby_n",
      region: "lobby",
      short: "the north trigger",
      comment: `the lobby's north side. One objective (a volume with its own trigger), active together with the south one in one run of the live capture and run after it here (ours). The north squads of ${LOB} (the platform, the mezzanine, the pit turret and the two clouds with their supports, in the order that run shows) are placed as it starts, behind the north triggers (read from the names, ours).`,
      objectives: ["pf_objective_lobby_n_trigger"],
      encs: [LOB],
      body: `pf_objective_lobby_n_trigger.announce()
${LOB}.begin_north()
sleep_until(pf_objective_lobby_n_trigger.reached())
pf_objective_lobby_n_trigger.finish()`,
    },
    {
      name: "phase_m06_subway_goto",
      region: "lobby",
      short: "goto the subway",
      comment: `the way to the subway. One objective, goto (a volume with its own trigger): one run of the live capture shows it served in slices 96 and then 176. The phase's bubble monitor (pm_subway_bubble) is declared and not waited on.`,
      objectives: ["pf_objective_subway_goto"],
      monitors: ["pm_subway_bubble"],
      body: `pf_objective_subway_goto.announce()
sleep_until(pf_objective_subway_goto.reached())
pf_objective_subway_goto.finish()`,
    },
    {
      name: "phase_m06_subway",
      region: "subway",
      short: "the warp gates, the clear",
      comment: `the subway, slice 176. Two objectives in the order one run of the live capture shows them: kill the warp gates and a generic clear (neither has a trigger of its own). The platform and warp gate squads of ${SUB} (served in that run on the entry to 176, in that order) are placed as the first starts, behind the bundle's triggers (read from the names, ours); the objective is done once they are dead (ours: the gates' own squads, pf_warp_gate1 to 5, never changed in that run and are not written). The last squad that run shows (sq_warpgate5_support_infinite) is placed as the clear starts and the clear is done once it is dead (ours).`,
      objectives: ["pf_objective_kill_warp_gates", "pf_objective_generic_clear"],
      encs: [SUB],
      body: `pf_objective_kill_warp_gates.announce()
${SUB}.begin_gates()
sleep_until(${SUB}.gates_cleared())
pf_objective_kill_warp_gates.finish()
pf_objective_generic_clear.announce()
${SUB}.begin_clear()
sleep_until(${SUB}.clear_cleared())
pf_objective_generic_clear.finish()`,
    },
    {
      name: "phase_m06_subway_close",
      region: "subway",
      short: "the subway interaction (the end)",
      outro: true,
      comment: `the end of the mission. One objective, an interaction (no trigger): its placement (pf_placement_subway_interact, an object with its filter in this phase) is placed as it starts and the objective is done once a player has used it (ours); one run of the live capture shows it served in slice 176, after which the activity completes. The phase then waits a short time and completes the activity. The lifetime then ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder).`,
      objectives: ["pf_objective_subway_interact"],
      instances: [[`${W}_interact`, "pf_placement_subway_interact"]],
      body: `pf_objective_subway_interact.announce()
pf_placement_subway_interact.arm()
sleep_until(pf_placement_subway_interact.used())
pf_objective_subway_interact.finish()
sleep(3)  # open value: ours
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: LOB,
      header: `The lobby: the bundle ${LOB} (slice set 96). Written: the south and north squads one run of the live capture shows activate on the entry to 96, in that order, and the seven triggers (pt_s_cloud_spawn, pt_s_mid_spawn, pt_s_back_spawn, pt_n_plat_spawn, pt_n_plat_entered, pt_n_pit_approach, pt_n_pit_mid, each behind a volume; the cloud, back, platform and pit-approach triggers start groups, read from the names, ours; the rest are declared and not waited on). Not written: the squads that never changed in that run (sq_s_cloud3 and its support), the clouds' members, the squad groups, the firing areas and the lobby objectives' encounter rows.`,
      body(e) {
        e.trig("pt_s_cloud_spawn", "pt_s_mid_spawn", "pt_s_back_spawn", "pt_n_plat_spawn", "pt_n_plat_entered", "pt_n_pit_approach", "pt_n_pit_mid");
        const south = SOUTH_STEPS.map((s) => `    ${e.P(...s)}`).join("\n");
        const north = NORTH_STEPS.map((s) => `    ${e.P(...s)}`).join("\n");
        const pit = NORTH_PIT.map((s) => `    ${e.P(...s)}`).join("\n");
        return `def begin_south():
    sc_south.wake()

# The squads in the order one run of the live capture shows them activate; the triggers are read from the names (ours).
script sc_south():
    sleep_until(pt_s_cloud_spawn.is_triggered())
    ${e.P(...SOUTH_FIRST)}
${south}
    sleep_until(pt_s_back_spawn.is_triggered())
    ${e.P(...SOUTH_BACK)}

def begin_north():
    sc_north.wake()

script sc_north():
    sleep_until(pt_n_plat_spawn.is_triggered())
${north}
    sleep_until(pt_n_pit_approach.is_triggered())
${pit}`;
      },
    },
    {
      bundle: SUB,
      header: `The subway: the bundle ${SUB} (slice set 176). Written: the squads one run of the live capture shows activate on the entry to 176, in that order (the wide platform's supports and cloud, the thin platform's supports, the first gate's supports, the second gate's supports, the squads of gates 3 to 5, the second wave of 3 and 5, the second support of 4, and the infinite support of 5), and the triggers (pt_entry, pt_tracks_slope_enter, pt_plat_thin_despawn, pt_warpgate1, pt_warpgate2, pt_warpgate3and4and5resident, pt_warpgate3and4and5, each behind a volume; the entry, slope, gate 1, gate 2 and gates 3 to 5 triggers start groups, read from the names, ours; the others are declared and not waited on). Not written: the warp gate prefabs (pf_warp_gate1 to 5 with their squads), the warp gate hop-on (ho_warpgate_invincible) and filter, the objectives' rows and the squad groups.`,
      body(e) {
        e.bools.push("gates_done = false", "clear_done = false");
        e.trig("pt_entry", "pt_tracks_slope_enter", "pt_plat_thin_despawn", "pt_warpgate1", "pt_warpgate2", "pt_warpgate3and4and5resident", "pt_warpgate3and4and5");
        const placed = [...PLAT_WIDE, ...PLAT_THIN, ...GATE1, ...GATE2.flat(), ...GATES345.flat()];
        return `def begin_gates():
    sc_gates.wake()

# The squads in the order one run of the live capture shows them activate; the triggers are read from the names (ours).
script sc_gates():
    sleep_until(pt_entry.is_triggered())
    ${e.P(...PLAT_WIDE)}
    sleep_until(pt_tracks_slope_enter.is_triggered())
    ${e.P(...PLAT_THIN)}
    sleep_until(pt_warpgate1.is_triggered())
    ${e.P(...GATE1)}
    sleep_until(pt_warpgate2.is_triggered())
    ${e.P(...GATE2[0])}
    ${e.P(...GATE2[1])}
    sleep_until(pt_warpgate3and4and5.is_triggered())
    ${e.P(...GATES345[0])}
    ${e.P(...GATES345[1])}
    ${e.P(...GATES345[2])}
    sleep_until(${e.D(...placed)})
    gates_done = true

def gates_cleared():
    return gates_done

def begin_clear():
    sc_clear.wake()

script sc_clear():
    ${e.P(INFINITE)}
    sleep_until(${e.D(INFINITE)})
    clear_done = true

def clear_cleared():
    return clear_done`;
      },
    },
    {
      bundle: GA,
      header: `The gatehouse ambush bundle: ${GA} (71 rows). Written: the lights trigger (pt_lights, behind tv_lights), which one run of the live capture lists; none of its squads changed in that run and none is written. pt_bubble has no volume of its own name in this bundle and is not written. The doors, the lights device, the dynamics, the monitor and the location are not written.`,
      body(e) {
        e.trig("pt_lights");
        return `def lights_on():
    return pt_lights.is_triggered()`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("mars_m06.mjs")) console.log(JSON.stringify(build(spec)));

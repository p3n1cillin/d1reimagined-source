// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY } from "../strike-gen/build.mjs";
import { NO_CAPTURE, buildBatch10, sections } from "./batch10_common.mjs";

export const W = "mission_beagle";
// The mission's own bundles (served in one slice set each; the other slice bundles are shared with the other Plaguelands worlds or public
// and are not written). None has a name found: each is a file named for its group id (ours).
const HIGHWAY = "bundle_d7bf1a45"; // slice 88 (highway)
const BREACH = "bundle_e5211e7b"; // slice 16 (breach)
const CUTTERS = "bundle_2abcc44b"; // slice 56 (graveyard)
const ROCKETYARD = "bundle_9cf102d4"; // slice 112 (rocketyard)

const OBJ = (name) => ({ objectives: [name] });

export const spec = {
  world: W,
  phaseBundle: W,
  start: ["highway", "phase_highway_intro"],
  pad: 28,
  encountersComment: `The encounters are the mission's own bundles (each served in one slice set only); none has a name found, so each is a file named for its group id. Which phase and objective a squad belongs to is ours (inferred from the row names and the slice sets the bundles are served in; see the README). The other slice bundles are shared with the other Plaguelands worlds or public and are not written.`,
  rootComment: `The Walls Come Down (world ${W}; activities 389 and 390 and the activities that name the same world). The root starts nothing of its own: it declares the seven phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export. ${NO_CAPTURE("each phase's name says where it goes (highway, breach, graveyard, rocketyard) and each phase's objective rows name that place, and the mission's own bundles are served in the slice set of the same name")}. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences, its cinematics and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: highway is slice set 88, breach 16, graveyard 56 and rocketyard 112). A phase's region is the slice set its first objective's destination or bundle is served in (inferred). The world's table has other slice sets whose bundles are shared with other worlds; they are not part of the script.`,
  sliceNote: "# slices: inferred from the row names (no capture); test targets, not constants",
  phases: [
    {
      name: "phase_highway_intro",
      region: "highway",
      short: "the highway intro (the start, inferred)",
      comment: `the start (inferred from its name), so once the party is ready the activity goes live here. The phase has no objective or other row and ends at once; the intro's cinematic and dialogue are not written.`,
      objectives: [],
      body: READY,
    },
    {
      name: "phase_highway_gameplay",
      region: "highway",
      short: "go to the breach",
      comment: `the highway. One objective, obj_goto_breach (a trigger of its own with no volume row, bound to the phase's breach location): done when its trigger has fired (inferred from the row names; trigger firing is never on the wire, so in game this wait would stall if the trigger never fires). The highway bundle (${HIGHWAY}, slice 88) places its squads as the objective starts, one after the other, not waited on (ours): the fodder squads, the sniper, the skiff and the two ketch squads. The phase's dialogue trigger is not written (no volume row of its own name is bound).`,
      ...OBJ("obj_goto_breach"),
      areas: { obj_goto_breach: "breach" },
      decls: [["location", "breach"]],
      encs: [HIGHWAY],
      body: `obj_goto_breach.announce()
${HIGHWAY}.begin_highway()
sleep_until(obj_goto_breach.reached())
obj_goto_breach.finish()`,
    },
    {
      name: "phase_goto_graveyard",
      region: "breach",
      short: "through the breach to the graveyard",
      comment: `the breach. One objective, obj_goto_graveyard (a trigger of its own, bound to the phase's graveyard location): done when its trigger has fired (inferred; in game this wait would stall if the trigger never fires). The breach bundle (${BREACH}, slice 16) places its squads as it starts (ours): the dropship and its dudes and the two garage Vandal squads. The phase's audio trigger (pt_audio_fallen) is declared and not waited on.`,
      ...OBJ("obj_goto_graveyard"),
      areas: { obj_goto_graveyard: "graveyard" },
      decls: [["location", "graveyard"]],
      trigs: ["pt_audio_fallen"],
      encs: [BREACH],
      body: `obj_goto_graveyard.announce()
${BREACH}.begin_breach()
sleep_until(obj_goto_graveyard.reached())
obj_goto_graveyard.finish()`,
    },
    {
      name: "phase_scan_graveyard",
      region: "graveyard",
      short: "scan the bodies",
      comment: `the graveyard. One objective, obj_scannables (no trigger of its own): the scan-body and hacked-ghost objects are created with it; it is done once the phase's scan trigger (pt_scan_body) has fired (inferred from the names; in game this wait would stall if the trigger never fires). The graveyard bundle (${CUTTERS}, slice 56) places its three cutter squads and their dudes as it starts (ours).`,
      ...OBJ("obj_scannables"),
      decls: [["object", "o_scan_body"], ["object", "o_invisible_ghost_hack"]],
      trigs: ["pt_scan_body"],
      encs: [CUTTERS],
      body: `obj_scannables.announce()
o_scan_body.create()
o_invisible_ghost_hack.create()
${CUTTERS}.begin_cutters()
sleep_until(pt_scan_body.is_triggered())
obj_scannables.finish()`,
    },
    {
      name: "phase_goto_rocketyard",
      region: "graveyard",
      short: "go to the rocketyard",
      comment: `the walk to the rocketyard. One objective, obj_goto_rocketyard (a trigger of its own, bound to the phase's rocketyard location): done when its trigger has fired (inferred; in game this wait would stall if the trigger never fires). The phase's going-to-the-rocketyard trigger is declared and not waited on.`,
      ...OBJ("obj_goto_rocketyard"),
      areas: { obj_goto_rocketyard: "rocketyard" },
      decls: [["location", "rocketyard"]],
      trigs: ["pt_going_to_rocketyard"],
      body: `obj_goto_rocketyard.announce()
sleep_until(obj_goto_rocketyard.reached())
obj_goto_rocketyard.finish()`,
    },
    {
      name: "phase_rocketyard_boss",
      region: "rocketyard",
      short: "kill the Hive",
      comment: `the rocketyard. One objective, obj_kill_hive (no trigger of its own): the rocketyard bundle (${ROCKETYARD}, slice 112) places the initial Hive squads and then the other Hive squads (ours: the order of the names), and the objective is done once they are dead (inferred from the names).`,
      ...OBJ("obj_kill_hive"),
      encs: [ROCKETYARD],
      body: `obj_kill_hive.announce()
${ROCKETYARD}.begin_hive()
sleep_until(${ROCKETYARD}.hive_cleared())
obj_kill_hive.finish()`,
    },
    {
      name: "phase_siva_reveal",
      region: "rocketyard",
      short: "the sensor grid, clear out the hostiles (inferred last)",
      outro: true,
      comment: `the end of the rocketyard (inferred last: its name says reveal). Two objectives in the order of the names (ours): obj_sensor_grid (no trigger of its own; what completes it is not known: an open value of ours) and obj_clear_out_hostiles (done once the rocketyard bundle's Fallen squads, the Vandals, the three Fallen groups, the reinforcements and the ambush Vandals, are dead, each group once the one before is dead; ours). The activity is completed once they are dead: the phase waits a short time and completes the activity, and the lifetime then ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder).`,
      objectives: ["obj_sensor_grid", "obj_clear_out_hostiles"],
      encs: [ROCKETYARD],
      body: `obj_sensor_grid.announce()
sleep(10)  # open value: ours, nothing observed says what completes the sensor grid
obj_sensor_grid.finish()
obj_clear_out_hostiles.announce()
${ROCKETYARD}.begin_hostiles()
sleep_until(${ROCKETYARD}.hostiles_cleared())
obj_clear_out_hostiles.finish()
sleep(3)  # open value: ours
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: HIGHWAY,
      id: 0xd7bf1a45,
      header: `The highway: the bundle 0xd7bf1a45 (slice set 88; no name found for it). Written: its seven squads (the three fodder squads, the sniper, the skiff and the two ketch squads) and its two triggers (pt_approach_wall and pt_landing, with volumes), declared and not waited on. Not written: the highway objective: nothing says what places it.`,
      body(e) {
        e.trig("pt_approach_wall", "pt_landing");
        return sections(e, { highway: [{ p: ["sq_fodder", "sq_sniper"] }, { p: ["sq_skiff", "sq_ketch"] }] });
      },
    },
    {
      bundle: BREACH,
      id: 0xe5211e7b,
      header: `The breach: the bundle 0xe5211e7b (slice set 16; no name found for it). Written: its four single squads (the dropship and its dudes and the two garage Vandal squads) and its two triggers (pt_hallway and pt_fallen_vandal_spawn, with volumes), declared and not waited on. Not written: the seven sniper squads and the five hall squads (their names are also rows of public bundles of the world, 0xbadc6729 and 0xbd4c32bf, which the offline host cannot tell apart: open), the breach objective: nothing says what places it.`,
      body(e) {
        e.trig("pt_hallway", "pt_fallen_vandal_spawn");
        return sections(e, { breach: [{ p: ["dropship", "dropship_dudes"] }, { p: ["sq_fallen_garage_vandals_2", "sq_fallen_garage_vandals_3"] }] });
      },
    },
    {
      bundle: CUTTERS,
      id: 0x2abcc44b,
      header: `The graveyard: the bundle 0x2abcc44b (slice set 56; no name found for it). Written: its six squads (three cutter squads and their dudes). Not written: the graveyard objective: nothing says what places it.`,
      body(e) {
        return sections(e, { cutters: [{ p: ["sq_cutter_1", "sq_cutter_1_dudes"] }, { p: ["sq_cutter_2", "sq_cutter_2_dudes"] }, { p: ["sq_cutter_3", "sq_cutter_3_dudes"] }] });
      },
    },
    {
      bundle: ROCKETYARD,
      id: 0x9cf102d4,
      header: `The rocketyard: the bundle 0x9cf102d4 (slice set 112; no name found for it). Written: its 19 squads (two initial Hive squads and two Hive squads; the Fallen Vandal squad, the three Fallen squads, the Vandal reinforcement squad, the five Fallen reinforcement squads and the five ambush Vandal squads) and its welder-area trigger (pt_welderarea, with volume), declared and not waited on. Which of them the Hive objective and which the hostiles objective counts is inferred from the names (ours). Not written: the laser wall and blocker, the Hive attack object, the two objectives: nothing says what places them.`,
      body(e) {
        e.trig("pt_welderarea");
        e.bools.push("hive_done = false", "hostiles_done = false");
        const st = (list) => list.map((s) => `    ${e.P(...s)}\n    sleep_until(${e.D(...s)})`).join("\n");
        return `def begin_hive():
    sc_hive.wake()

script sc_hive():
${st([["sq_initial_hive"], ["sq_hive"]])}
    hive_done = true

def hive_cleared():
    return hive_done

def begin_hostiles():
    sc_hostiles.wake()

script sc_hostiles():
${st([["sq_fallen_vandals_1", "sq_fallen"], ["sq_fallen_vandals_reinforce_1", "sq_fallen_reinforce"], ["sq_fallen_ambush_vandal_1", "sq_fallen_ambush_vandal_2", "sq_fallen_ambush_vandal_3", "sq_fallen_ambush_vandal_4", "sq_fallen_ambush_vandal_5"]])}
    hostiles_done = true

def hostiles_cleared():
    return hostiles_done`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("beagle.mjs")) console.log(JSON.stringify(buildBatch10(spec)));

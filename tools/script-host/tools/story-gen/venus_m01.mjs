// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY, build } from "../strike-gen/build.mjs";
import { CUTSCENE_CLASS } from "./batch4_common.mjs";
import { INTERACT_CLASS } from "./common.mjs";

export const W = "act_venus_m01_engineering";
const ENT = "enc_entrance_m01";

// The waves of the entrance in the order one run of the live capture shows them activate, grouped by the objective they line up with.
const MARCH = ["sq_cloud01", "sq_march01", "sq_march02", "sq_march03"];
const MID = ["sq_mid_snipers", "sq_mid_goblins", "sq_cloud05", "sq_anchor", "sq_center01", "sq_cloud02"];
const DEFENCE = [
  ["sq_def_center01", "sq_def_center02", "sq_right_ledge_sniper", "sq_cloud03", "sq_right_ledge_cloud"],
  ["sq_left_ledge_sniper", "sq_left_ledge_cloud"],
  ["sq_def_anchor01", "sq_def_anchor02", "sq_cloud04"],
];

export const spec = {
  world: W,
  phaseBundle: W,
  start: ["shattered_coast", "phase_shattered_coast_intro"],
  pad: 32,
  extraClasses: [
    [`${W}_cutscene`, CUTSCENE_CLASS(W)],
    [`${W}_interact`, INTERACT_CLASS(W, "Used by the Vex block (the conflux) of the entrance.")],
  ],
  encountersComment: `The encounter is the mission's own bundle, in the file named for its bundle (the FNV-1 of the file name is the bundle's group id; the name was recovered by hashing candidates against the export's group ids, see the README). Which phase and objective a squad belongs to is ours; that one run of the live capture serves it, and in which order, is capture (see the README).`,
  rootComment: `A Stranger's Call (world ${W}; activity 184 and the activities that name the same world). The root starts nothing of its own: it declares the six phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export; the start slice, the objective order and the slice sequence come from one run of the live capture (Xbox 360, build 51539) of this same world (provenance label capture); the places of the intro phase (phase_shattered_coast_intro, the cinematic of the start slice) and the outro phase (phase_engineering_outro) are inferred; the flow inside a phase is read from row names and is ours or inferred wherever it says so. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: shattered_coast is slice sets 160 and 161 (one hash for both) and entrance 64 and 65 (one hash for both); slice set 24 is written by its region hash). One run of the live capture (Xbox 360, build 51539; label capture) shows the party start in slice 161 (the intro cinematic) and move 161, 24, 160, 64, 65 (the outro). A phase's region here is the slice its first objective is served in in that run. The capture is of one run: it gives the order and the slices, not timings, and no timing is taken from it.`,
  sliceNote: "# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants",
  phases: [
    {
      name: "phase_shattered_coast_intro",
      region: "shattered_coast",
      short: "the intro cinematic (inferred first)",
      comment: `the start (inferred: one run of the live capture starts in slice 161, the intro cinematic, and the phase row holds only the cinematic, pf_112_vnr). Once the party is ready the activity goes live and the cinematic plays; the phase ends when it is done (a player watching or skipping it). What the cinematic shows is not written.`,
      objectives: [],
      instances: [[`${W}_cutscene`, "pf_112_vnr"]],
      body: `${READY}
pf_112_vnr.play()
sleep_until(pf_112_vnr.done())`,
    },
    {
      name: "phase_shattered_coast_sensors",
      region: "0x8E80D8BE",
      short: "the two sensors",
      comment: `the shattered coast. Two objectives in the order one run of the live capture shows them: the first sensor (active in slice 24) and the second (active in slice 160). Neither has a trigger of its own and each has an encounter binding row of its own (not written). Each sensor completes after a wait, 54 s for the first and 40 s for the second (the 56578 reference script's timing, one reference; nothing in it ends a scan earlier, and whether a player could is not observed); each wait starts once the objective's incoming line has finished (up to 15 s, so a little later than the reference, whose wait is not held by that line); each completion plays the objective's completion line and the phase waits for it, as the reference waits for its Ghost line. An optional reminder line before the second sensor and a closing line are not rows of this bundle and are not written.`,
      objectives: ["pf_sensor01", "pf_sensor02"],
      body: `pf_sensor01.announce()
sleep(54)  # the 56578 reference script's wait for the first scan
pf_sensor01.finish()
pf_sensor02.announce()
sleep(40)  # the 56578 reference script's wait for the second scan
pf_sensor02.finish()`,
    },
    {
      name: "phase_entrance_goto",
      region: "shattered_coast",
      short: "enter the academy",
      comment: `the way into the academy. One objective (it has no trigger of its own): active in slice 160 and done after the party enters 64. The phase's own trigger (pt_entrance, volume tv_entrance) is what the script waits on (ours, read from the names: that the trigger completes the objective is not observed).`,
      objectives: ["pf_enter_academy"],
      trigs: ["pt_entrance"],
      body: `pf_enter_academy.announce()
sleep_until(pt_entrance.is_triggered())
pf_enter_academy.finish()`,
    },
    {
      name: "phase_entrance_vex_conflux",
      region: "entrance",
      short: "the Vex block, kill the Vex",
      comment: `the academy entrance, slice 64. Two objectives in the order one run of the live capture shows them: the Vex block and kill the Vex. The block's object, filter and interactable (pf_vex_block of ${ENT}; one run of the live capture shows its object change with the objective) are armed as the objective starts, and the objective is done when a player uses the conflux, as the 56578 reference completes it on the block's interactable; the activity-flag filter form is ours (the form the activity host can encode). The target dummies, the first cloud and the three marching squads (the order one run of the live capture shows them activate, with the block) are placed with it and march on (ours: that the dummies need not die, and what the squads do, are not observed). Kill the Vex places the middle snipers and goblins, the fifth cloud, the anchor, the centre squad and the second cloud (the same order) and is done once they are dead (ours). The phase's kill volume and action point are not written.`,
      objectives: ["pf_vex_block", "pf_kill_vex"],
      encs: [ENT],
      body: `pf_vex_block.announce()
${ENT}.arm_block()
${ENT}.begin_march()
sleep_until(${ENT}.block_used())
pf_vex_block.finish()
pf_kill_vex.announce()
${ENT}.begin_mid()
sleep_until(${ENT}.mid_cleared())
pf_kill_vex.finish()`,
    },
    {
      name: "phase_entrance_resist_vex",
      region: "entrance",
      short: "resist the Vex",
      comment: `the defence of the entrance. One objective (it has no trigger of its own): one run of the live capture shows it turn on as kill the Vex winds down, the two overlapping and ending together; here it starts when the previous phase ends and is done once the defensive waves are dead, the centre and the right ledge, the left ledge and the anchors, in the order that run shows them activate (ours). The phase's volume and action point are not written.`,
      objectives: ["pf_resist_vex"],
      encs: [ENT],
      body: `pf_resist_vex.announce()
${ENT}.begin_defence()
sleep_until(${ENT}.defence_cleared())
pf_resist_vex.finish()`,
    },
    {
      name: "phase_engineering_outro",
      region: "entrance",
      short: "the outro cinematic (inferred last)",
      outro: true,
      comment: `the end of the mission (inferred: the phase row holds only the cinematic, pf_113_str, and one run of the live capture shows the party in slice 65 before the activity completes). The cinematic plays and the phase waits for it, then a short time, and completes the activity. The lifetime then ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder).`,
      objectives: [],
      instances: [[`${W}_cutscene`, "pf_113_str"]],
      body: `pf_113_str.play()
sleep_until(pf_113_str.done())
sleep(3)  # open value: ours
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: ENT,
      header: `The entrance: the bundle ${ENT} (slice set 64). Written: the Vex block prefab (pf_vex_block: an object and its filter), the target dummies and the squads one run of the live capture shows activate, in that order (the first cloud and the three marching squads, the middle snipers and goblins and the fifth cloud, the anchor, centre and second cloud, the defensive centre squads, the right and left ledge snipers and clouds, the defensive anchors and the fourth cloud), and the three monitors of the defensive front. Not written: the Vex block network object (o_vex_block_network_a), the door hack prefab, the minotaur, the tier 2 anchors, the squad members, the marchers' control point paths, the spawn volumes and the action point, the squad groups (the rows list no children), the candy objects and the loot: one run of the live capture does not show them change and what places them is not in the rows.`,
      extraDecls: [`${W}_interact pf_vex_block`],
      body(e) {
        e.bools.push("march_done = false", "mid_done = false", "defence_done = false");
        e.mon("pm_spawn02", "pm_top_left", "pm_top_right");
        const defence = DEFENCE.map((g) => `    ${e.P(...g)}`).join("\n");
        return `def arm_block():
    pf_vex_block.arm()

def block_used():
    return pf_vex_block.used()

def begin_march():
    sc_march.wake()

# The target dummies are placed and not waited on (ours); the cloud and the marchers are the squads the Vex block waits on.
script sc_march():
    ${e.P("sq_dummies")}
    ${e.F(...MARCH)}
    march_done = true

def march_cleared():
    return march_done

def begin_mid():
    sc_mid.wake()

script sc_mid():
    ${e.F(...MID)}
    mid_done = true

def mid_cleared():
    return mid_done

def begin_defence():
    sc_defence.wake()

script sc_defence():
${defence}
    sleep_until(${e.D(...DEFENCE.flat())})
    defence_done = true

def defence_cleared():
    return defence_done`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("venus_m01.mjs")) console.log(JSON.stringify(build(spec)));

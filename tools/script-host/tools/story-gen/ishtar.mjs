// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY, build } from "../strike-gen/build.mjs";
import { INTERACT_CLASS } from "./common.mjs";

export const W = "act_venus_m02_southern_tides";
const ST = "enc_southern_tides_m02";
const START = "0x8E80D8BE"; // the region hash of slice set 24, a public slice whose name was not found

export const spec = {
  world: W,
  phaseBundle: W,
  start: [START, "phase00"],
  pad: 28,
  extraClasses: [[`${W}_interact`, INTERACT_CLASS(W, "Used by the analyze interaction.")]],
  encountersComment: `The encounter is the mission's own bundle, in the file named for its bundle (the FNV-1 of the file name is the bundle's group id; the name was recovered by hashing candidates against the export's group ids, see the README).`,
  rootComment: `Ishtar Collective (world ${W}; activity 187 and the activities that name the same world). The root starts nothing of its own: it declares the five phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export; the start slice, the objective order and the slice sequence come from the live capture (Xbox 360, build 51539) of this same world (provenance label capture); the place of the last phase (phase_southern_tides_outro) is inferred; the flow inside a phase is read from row names and is ours or inferred wherever it says so. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences, its cinematics and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: headlands is slice set 80, southern_tides 168; the public slice set 24 the mission starts in has no name found, so the script writes its region hash). The live capture (Xbox 360, build 51539; label capture) shows the party start in slice 24 (agreeing with the activity table) and move 24, 160, 80, 224, 168 (160 and 224 are transit slices). The first objective is active in slice 24 and done when the party enters the headlands; a phase's region here is the slice its own name carries, the first phase the start slice (the goto to the tides plays in 80 and 224 and is done on entering 168). The capture is of one run: it gives the order and the slices, not timings, and no timing is taken from it.`,
  sliceNote: "# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants",
  phases: [
    {
      name: "phase00",
      region: START,
      short: "enter the bubble, collect loot",
      comment: `the first phase, so once the party is ready the activity goes live here. Two objectives in the capture's order: enter the bubble (a trigger with no volume row, bound to the phase's location row, headlands: active in slice 24 and done when the party enters slice 80) and collect loot (slice 80; the objective's loot row, type 35, and squad row, type 61, are not written). What completes the loot objective is not observed: the 10 s wait is an open value, a placeholder of ours.`,
      objectives: ["ch2m2_enter_bubble", "ch2m2_collect_loot"],
      areas: { ch2m2_enter_bubble: "headlands" },
      decls: [["location", "headlands"]],
      body: `${READY}
ch2m2_enter_bubble.announce()
sleep_until(ch2m2_enter_bubble.reached())
ch2m2_enter_bubble.finish()
ch2m2_collect_loot.announce()
sleep(10)  # open value: ours, nothing observed says what completes the loot objective
ch2m2_collect_loot.finish()`,
    },
    {
      name: "phase_goto_tides",
      region: "southern_tides",
      short: "go to the tides",
      comment: `the walk to Southern Tides. One objective whose trigger has no volume row and is bound to the phase's location row (southern_tides): active in slice 80 (and the transit slice 224 after it) and done when the party enters slice 168.`,
      objectives: ["southern_tides_objective"],
      areas: { southern_tides_objective: "southern_tides" },
      decls: [["location", "southern_tides"]],
      body: `southern_tides_objective.announce()
sleep_until(southern_tides_objective.reached())
southern_tides_objective.finish()`,
    },
    {
      name: "phase01",
      region: "southern_tides",
      short: "follow Vex, secure",
      comment: `the first phase in Southern Tides. Two objectives in the capture's order: objective01 (a volume with its own trigger; the Vex cloud squads of the encounter are placed with it, ours) and secure (the Fallen of the encounter and their two dropships, ours). The phase's elimination volume (tv_eliminate) and action point are not written.`,
      objectives: ["southern_tides_objective01", "pf_po_secure"],
      encs: [ST],
      body: `southern_tides_objective01.announce()
${ST}.begin_follow()
sleep_until(southern_tides_objective01.reached())
southern_tides_objective01.finish()
pf_po_secure.announce()
${ST}.begin_secure()
sleep_until(${ST}.secured())
pf_po_secure.finish()`,
    },
    {
      name: "phase02",
      region: "southern_tides",
      short: "analyze, defend, return",
      comment: `the dome. Three objectives in the capture's order: analyze (the dome's trigger, then the analyze interaction, an object with an interactable bound to it; that the objective is done by using it is inferred from the rows), defend (the encounter's four waves, ours) and return (a volume with its own trigger). The terminal cage object (o_m02_terminal_cage), the objectives' phase-side objects (row type 61) and the nav points are not written.`,
      objectives: ["pf_po_analyze", "pf_po_defend", "pf_po_return"],
      instances: [[`${W}_interact`, "pf_ia_analyze"]],
      trigs: ["pt_dome"],
      encs: [ST],
      body: `pf_po_analyze.announce()
sleep_until(pt_dome.is_triggered())
pf_ia_analyze.arm()
sleep_until(pf_ia_analyze.used())
pf_po_analyze.finish()
pf_po_defend.announce()
${ST}.begin_defend()
sleep_until(${ST}.defended())
pf_po_defend.finish()
pf_po_return.announce()
sleep_until(pf_po_return.reached())
pf_po_return.finish()`,
    },
    {
      name: "phase_southern_tides_outro",
      region: "southern_tides",
      short: "the end (inferred: the outro)",
      outro: true,
      comment: `the end of the mission. The phase row carries no objective and the capture never shows what it does; its place (last) is inferred from its name. The lifetime ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder).`,
      objectives: [],
      body: `sleep(3)  # open value: ours
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: ST,
      header: `Southern Tides: the encounter of phase01 and phase02, in the bundle ${ST} (slice set 168). Nine Fallen squads and two dropships (with pilots), eight Vex cloud squads (with pilots), and four waves of Vex (the fourth with a hydra). Authored from the row names; the order, and which squads belong to which objective, are ours (the rows say neither). Not written: the dynamic and explosive candy objects, the firing areas and their influencers, the squad groups (the rows list no children), the follow task (obj_southern_tides_m02__follow_vex_task), the bubble and drop monitors, the dropships' control-point sets and the kill volumes.`,
      body(e) {
        e.bools.push("secure_done = false", "defend_done = false");
        e.trig("pt_fallen_fallback01", "pt_fallen_fallback02");
        return `def begin_follow():
    sc_follow.wake()

script sc_follow():
    ${e.P(/^sq_vexcloud_/)}

def begin_secure():
    sc_secure.wake()

# The Fallen in three groups, the second and third once the party is at a fallback volume.
script sc_secure():
    ${e.F(/^sq_fallen0[1-4]$/, "sq_fallen_dropship1")}
    sleep_until(pt_fallen_fallback01.is_triggered())
    ${e.F(/^sq_fallen0[5-7]$/)}
    sleep_until(pt_fallen_fallback02.is_triggered())
    ${e.F(/^sq_fallen0[89]$/, "sq_fallen_dropship2")}
    secure_done = true

def secured():
    return secure_done

def begin_defend():
    sc_defend.wake()

script sc_defend():
    ${e.F(/^sq_wave1_/)}
    ${e.F(/^sq_wave2_/)}
    ${e.F(/^sq_wave3_/)}
    ${e.F(/^sq_wave4_/)}
    defend_done = true

def defended():
    return defend_done`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("ishtar.mjs")) console.log(JSON.stringify(build(spec)));

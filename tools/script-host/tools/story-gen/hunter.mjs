// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY } from "../strike-gen/build.mjs";
import { INTERACT_CLASS } from "./common.mjs";
import { CUTSCENE_CLASS, NO_CAPTURE, buildBatch11, sections } from "./batch12_common.mjs";

export const W = "mission_marathon_hunter";
// The mission's two encounter bundles (both served in slice set 0 only; slice set 1 serves the phase bundle, a dialogue bundle and the
// world's group). No name was found for either: each is a file named for its group id (ours).
const PUSH = "bundle_def1e620";
const FINAL = "bundle_df881839";
const REGION = "pvp_longshot";

export const spec = {
  world: W,
  phaseBundle: W,
  start: [REGION, "phase_longshot_goto"],
  pad: 30,
  extraClasses: [
    [`${W}_cutscene`, CUTSCENE_CLASS(W)],
    [`${W}_interact`, INTERACT_CLASS(W, "Used by Tevis's interaction (pf_placement_tevis_interact).")],
  ],
  encountersComment: `The encounters are the mission's own bundles (both served in slice set 0; slice set 1 serves the phase bundle, a dialogue bundle and the world's group); no name was found for either, so each is a file named for its group id. Which phase and objective a squad belongs to is ours (inferred from the row names; see the README). The mission's dialogue bundle (0xf6c84b0c) is not written.`,
  rootComment: `A Ranger Found (world ${W}; activity 247). The root starts nothing of its own: it declares the four phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export. ${NO_CAPTURE("the phase rows are longshot_goto (the interaction with Tevis), longshot_cinematic (the bow), longshot_kill and longshot_end, and the export lists them in that order")}. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences and checkpoints are not written.`,
  regionsComment: `The world's two slice sets, 0 and 1, share one region, pvp_longshot (the FNV-1 of that name equals the region hash). Slice set 0 also serves the two encounter bundles; slice set 1 serves the phase bundle, a dialogue bundle and the world's group only. Every phase is in the one region (the world table's start, slice set 0, is not changed here, see the README).`,
  sliceNote: "# slices: inferred from the row names (no capture); test targets, not constants",
  phases: [
    {
      name: "phase_longshot_goto",
      region: REGION,
      short: "push through to Tevis, the interaction (the start)",
      comment: `the start (inferred from its name, goto, and the order of the export's rows), so once the party is ready the activity goes live here. One objective, pf_obj_tevis_interact (an incoming and a completion line, no trigger of its own). The push bundle (${PUSH}) places the squads between the party and Tevis in the order of their names (ours), each group after the one before is dead; nine of them wait for the spawn trigger of the same name (pt_push_<name>_spawn, inferred from the names; in game these waits would stall if the triggers never fire) and the last two wait for pt_tevis_guards01. The disable triggers are not written. Once the push is dead Tevis's interaction (an object with an interactable) is armed and the objective is done when a player has used it (ours).`,
      objectives: ["pf_obj_tevis_interact"],
      encs: [PUSH],
      body: `${READY}
pf_obj_tevis_interact.announce()
${PUSH}.begin_push()
sleep_until(${PUSH}.push_cleared())
${PUSH}.arm_tevis()
sleep_until(${PUSH}.tevis_used())
pf_obj_tevis_interact.finish()`,
    },
    {
      name: "phase_longshot_cinematic",
      region: REGION,
      short: "the bow (cinematic)",
      comment: `the cinematic after Tevis (inferred from its place in the export's rows, between goto and kill). The phase holds only the cinematic pf_135d_bow and no objective. Tevis's cinematic object and the bow orb are raised, the cinematic is played and waited on; what it shows is not written (the playback is not observable).`,
      objectives: [],
      instances: [[`${W}_cutscene`, "pf_135d_bow"]],
      encs: [PUSH],
      body: `${PUSH}.raise_bow()
pf_135d_bow.play()
sleep_until(pf_135d_bow.done())`,
    },
    {
      name: "phase_longshot_kill",
      region: REGION,
      short: "kill the Vex",
      comment: `kill the Vex (inferred from the objective's name, pf_obj_kill_vex; an incoming and a completion line, no trigger of its own). The final bundle (${FINAL}) places Tevis's ambush squads, then the anchors, the second and the third ambush as the phase's spawn monitors (pm_final_*_spawn, bound to the volumes of the same name; inferred from the names; in game these waits would stall if nobody enters) see a player inside, each group after the one before is dead (ours). The objective is done when every squad is dead. The two action points, the three ambush announcement sequences and the infinite super hop-on are not written.`,
      objectives: ["pf_obj_kill_vex"],
      encs: [FINAL],
      body: `pf_obj_kill_vex.announce()
${FINAL}.begin_final()
sleep_until(${FINAL}.final_cleared())
pf_obj_kill_vex.finish()`,
    },
    {
      name: "phase_longshot_end",
      region: REGION,
      short: "the end (inferred last)",
      outro: true,
      comment: `the end of the mission (inferred: the phase row has no objective and no other row; it is last in the export's rows). The phase waits a short time and completes the activity. The lifetime then ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder).`,
      objectives: [],
      body: `sleep(3)  # open value: ours
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: PUSH,
      id: 0xdef1e620,
      header: `The push to Tevis: the bundle 0xdef1e620 (slice set 0; no name found for it). Written: the 19 squads (sq_push_*), Tevis's interaction (pf_placement_tevis_interact, an object with an interactable), the objects o_tavis_cinematic, o_tavis_interact and o_hunter_bow_orb and the nine spawn triggers and the guards trigger with their volumes. The order of the squads, the groups and which squad waits for which trigger (the one of its own name) are ours (inferred from the names). Not written: the disable triggers and volumes, the three enemy objectives (obj_push_*), the squad group, the firing areas and influencer sets, the kill volume and the globals: nothing says what places them.`,
      extraDecls: [`${W}_interact pf_placement_tevis_interact`],
      body(e) {
        e.trig(
          "pt_push_snipers01_spawn", "pt_push_mid01_spawn", "pt_push_ledge04_spawn", "pt_push_ledge05_spawn", "pt_push_gate_b_front01_spawn",
          "pt_push_gate_b_back01_spawn", "pt_push_back01_spawn", "pt_push_back02_spawn", "pt_push_back04_spawn", "pt_tevis_guards01"
        );
        e.obj("o_tavis_cinematic", "o_tavis_interact", "o_hunter_bow_orb");
        const s = (...n) => n.map((x) => `sq_push_${x}`);
        const text = sections(e, {
          push: [
            { pw: s("gate_a01", "ledge01", "ledge02", "ledge03") },
            { g: "pt_push_snipers01_spawn" }, { pw: [...s("snipers01", "snipers_cloud01")] },
            { g: "pt_push_mid01_spawn" }, { pw: s("mid01", "mid_cloud01") },
            { g: "pt_push_ledge04_spawn" }, { pw: s("ledge04") },
            { g: "pt_push_ledge05_spawn" }, { pw: s("ledge05") },
            { g: "pt_push_gate_b_front01_spawn" }, { pw: s("gate_b_front01") },
            { g: "pt_push_gate_b_back01_spawn" }, { pw: s("gate_b_back01") },
            { g: "pt_push_back01_spawn" }, { pw: s("back01") },
            { g: "pt_push_back02_spawn" }, { pw: s("back02", "back03") },
            { g: "pt_push_back04_spawn" }, { pw: s("back04", "back05") },
            { g: "pt_tevis_guards01" }, { pw: s("tevis01", "tevis02") },
          ],
        });
        return `${text}

def arm_tevis():
    o_tavis_interact.create()
    pf_placement_tevis_interact.arm()

def tevis_used():
    return pf_placement_tevis_interact.used()

def raise_bow():
    o_tavis_cinematic.create()
    o_hunter_bow_orb.create()`;
      },
    },
    {
      bundle: FINAL,
      id: 0xdf881839,
      header: `The final: the bundle 0xdf881839 (slice set 0; no name found for it). Written: the 17 squads of the final (Tevis's five ambush squads, the six anchor squads and the six cloud squads) and the three spawn monitors with their volumes. The order, the groups and which group waits for which monitor (the one of its own name) are ours (inferred from the names). Not written: the final objective (obj_final and its trigger), the three ambush announcement sequences and their action points, the restrict monitors and volumes, the infinite super hop-on, the squad groups, the firing areas and influencer sets, the kill volume and the globals: nothing says what places them.`,
      extraDecls: [
        "trigger_volume tv_final_anchors01_spawn", "player_monitor pm_final_anchors01_spawn bind(tv_final_anchors01_spawn)",
        "trigger_volume tv_final_ambush02_spawn", "player_monitor pm_final_ambush02_spawn bind(tv_final_ambush02_spawn)",
        "trigger_volume tv_final_ambush03_spawn", "player_monitor pm_final_ambush03_spawn bind(tv_final_ambush03_spawn)",
      ],
      body(e) {
        e.bools.push("final_done = false");
        const s = (...n) => n.map((x) => `sq_final_${x}`);
        return `def begin_final():
    sc_final.wake()

script sc_final():
    ${e.F(...s("tevis_ambush01a", "tevis_ambush01b", "cloud01a", "cloud01b"))}
    sleep_until(pm_final_anchors01_spawn.test_any_inside())
    ${e.F(...s("anchors01", "anchors02", "anchor_cloud01"))}
    sleep_until(pm_final_ambush02_spawn.test_any_inside())
    ${e.F(...s("tevis_ambush02a", "tevis_ambush02b", "cloud02a", "cloud02b"))}
    sleep_until(pm_final_ambush03_spawn.test_any_inside())
    ${e.F(...s("tevis_ambush03", "anchors03_right", "anchors03_mid", "anchors03_left", "anchors04", "cloud03"))}
    final_done = true

def final_cleared():
    return final_done`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("hunter.mjs")) console.log(JSON.stringify(buildBatch11(spec)));

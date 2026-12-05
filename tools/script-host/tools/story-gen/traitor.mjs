// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY } from "../strike-gen/build.mjs";
import { buildBatch7, sections } from "./batch7_common.mjs";

export const W = "mission_traitor";
// The regions are slice sets' own names (warp_ruins 224, lower_tower 96, tower 192). No name was found for the mission's two script
// bundles: each is a file named for its group id (ours). The bundle served in slice 192 on entry that holds only objects (0x4c527387) is
// not written.
const START = "warp_ruins";
const LOWER = "bundle_253d3c66";
const TOWER = "bundle_8a595800";

const G = (o) => `${o}.announce()\nsleep_until(${o}.reached())\n${o}.finish()`;

export const spec = {
  world: W,
  phaseBundle: W,
  start: [START, "phase_lower_tower_main"],
  pad: 26,
  encountersComment: `The encounters are the mission's own bundles; neither has a name found, so each is a file named for its group id. Which phase and objective a squad belongs to is ours; that one run of the live capture serves it, and in which order, is capture (see the README). The bundle served on the entry to slice 192 that holds only blocks and a volume (0x4c527387) is not written.`,
  rootComment: `Queen's Ransom (world ${W}; activity 218 and the activities that name the same world). The root starts nothing of its own: it declares the six phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export; the start slice, the objective order and the slice sequence come from one run of the live capture (Xbox 360, build 51539) of this same world (provenance label capture); the flow inside a phase is read from row names and is ours or inferred wherever it says so. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order; the order here is the one that run shows them in, and the last phase (tower_outro) is inferred. The start slice and the slice after it (224 and 32) are served by public hosts and are not part of the mission script. The mission's dialogue and music sequences, its cinematics and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: warp_ruins is slice set 224, lower_tower 96 and tower 192). One run of the live capture (Xbox 360, build 51539; label capture) shows the party start in slice 224 and move 224, 32, 96, 192. A phase's region here is the slice its first objective is served in: the first phase in warp_ruins, the elevator and ascent phases in lower_tower and the rest in tower. The capture is of one run: it gives the order and the slices, not timings, and no timing is taken from it.`,
  sliceNote: "# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants",
  phases: [
    {
      name: "phase_lower_tower_main",
      region: START,
      short: "enter the lower tower (the start)",
      comment: `the start, so once the party is ready the activity goes live here. One objective, pf_enter_lower_tower (a goto: done once its own trigger has fired; trigger firing is never on the wire), active in the start slice. The phase's warp-ruins location and player monitor and the bundle's music-cue trigger (pt_venus_m09_cue1_alt2, with its volume; its row carries no phase prefix) are declared; what they gate is not observed. The bridge guardian filter and the dialogue and music sequences are not written.`,
      objectives: ["pf_enter_lower_tower"],
      decls: [["location", "warp_ruins"]],
      monitors: ["warp_ruins_player_monitor"],
      instances: [["trigger_volume", "tv_venus_m09_cue1_alt2"], ["player_trigger", "pt_venus_m09_cue1_alt2 bind(tv_venus_m09_cue1_alt2)"]],
      body: `${READY}
${G("pf_enter_lower_tower")}`,
    },
    {
      name: "phase_lower_tower_elevator",
      region: "lower_tower",
      short: "eliminate the vanguard, the tower elevator",
      comment: `the lower tower. Two objectives, active in slice 96 in the order one run of the live capture shows them: pf_eliminate_vanguard first, then pf_tower_elevator (the latter has the lower index in the rows). Neither has a trigger of its own. The lower tower's bundle (${LOWER}, served on the entry to slice 96) holds the squads, in the order that run shows them: the first Vex squad; the Fallen sniper and the two Fallen reinforcement squads, the second Vex squad and the cloud squad; the major Vandal blade squad. The first Vex squad and the three Fallen squads are placed as the vanguard objective starts and it is done once they are dead (ours: that the Fallen are the vanguard is inferred from the phase's kill-Fallen volume); the second Vex squad and the cloud squad are placed as the elevator objective starts and it is done once they are dead (ours: nothing observed says what completes the elevator). The elevator's object and device, the kill-Fallen action point and the bundle's other rows are not written.`,
      objectives: ["pf_eliminate_vanguard", "pf_tower_elevator"],
      encs: [LOWER],
      body: `pf_eliminate_vanguard.announce()
${LOWER}.begin_vanguard()
sleep_until(${LOWER}.vanguard_cleared())
pf_eliminate_vanguard.finish()
pf_tower_elevator.announce()
${LOWER}.begin_elevator()
sleep_until(${LOWER}.elevator_cleared())
pf_tower_elevator.finish()`,
    },
    {
      name: "phase_tower_cross",
      region: "lower_tower",
      short: "ascend the tower, cross the chasm",
      comment: `the ascent. Two objectives in the order one run of the live capture shows them: pf_ascend_tower (a goto, active in slice 96 and then 192) and pf_cross_chasm (a goto, active in slice 192). The lower tower's last squad (the major Vandal blade squad) is placed as the first objective starts. The tower's bundle (${TOWER}, served on the entry to slice 192) holds the squads of the chasm, in the order that run shows them: the top front squad with the bridge cloud squad, the top side squad with the neck cloud squad, the top anchor, and the back platform squad with the bend cloud squad. They are placed as the second objective starts (ours: that they belong to the chasm is read from the cloud squads' names). The phase's lower-tower location and its monitor are declared; the monitor's use is not observed.`,
      objectives: ["pf_ascend_tower", "pf_cross_chasm"],
      decls: [["location", "lower_tower"]],
      monitors: ["pm_lower_tower"],
      encs: [LOWER, TOWER],
      body: `pf_ascend_tower.announce()
${LOWER}.begin_ascend()
sleep_until(pf_ascend_tower.reached())
pf_ascend_tower.finish()
pf_cross_chasm.announce()
${TOWER}.begin_chasm()
sleep_until(pf_cross_chasm.reached())
pf_cross_chasm.finish()`,
    },
    {
      name: "phase_tower_find",
      region: "tower",
      short: "find the boss",
      comment: `the top. One objective, pf_find_boss (a goto), active in slice 192. The boss squad and the end cloud squad (the next the tower's bundle shows change in that run) are placed as it starts (ours); it is done once its trigger has fired (trigger firing is never on the wire).`,
      objectives: ["pf_find_boss"],
      encs: [TOWER],
      body: `pf_find_boss.announce()
${TOWER}.begin_find()
sleep_until(pf_find_boss.reached())
pf_find_boss.finish()`,
    },
    {
      name: "phase_tower_kill",
      region: "tower",
      short: "kill the boss",
      comment: `the boss. One objective, pf_kill_boss (no trigger of its own), active in slice 192. The tower's remaining squads, in the order one run of the live capture shows them change (the servitors with the boss skiffs, the boss's adds, the top Shanks, the mid Shanks with the mid cloud squad, the captain's reinforcement, the captain with his Vandals, the bottom Shanks), are placed one step at a time, each once the one before is dead (ours: that the steps are sequential is not observed); the objective is done once the boss squad is dead (ours: that this is what it counts is inferred from the row names). The phase's defend-ghost action point is not written. The skiff triggers and the third spawn trigger of the bundle (pt_skiff01 to pt_skiff03, pt_spawn03) are declared; what they gate is not observed.`,
      objectives: ["pf_kill_boss"],
      encs: [TOWER],
      body: `pf_kill_boss.announce()
${TOWER}.begin_kill()
sleep_until(${TOWER}.kill_cleared())
pf_kill_boss.finish()`,
    },
    {
      name: "phase_tower_outro",
      region: "tower",
      short: "the end (inferred last)",
      outro: true,
      comment: `the end of the mission. Inferred: the phase row has no objective and no other row, and nothing observable says what it does; it is placed last because its name says so (the order of the other five is what one run of the live capture shows). The phase waits a short time and completes the activity. The lifetime then ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder).`,
      objectives: [],
      body: `sleep(3)  # open value: ours
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: LOWER,
      id: 0x253d3c66,
      header: `The lower tower: the bundle 0x253d3c66 (slice set 96; no name found for it). Written: the squads one run of the live capture shows change, in that order: the Vex bottom squad 2; the Fallen sniper, the two Fallen reinforcement squads, the Vex bottom squad 3 and the cloud squad; the major Vandal blade squad. Not written: the other Vex and Fallen bottom squads, the major captain and the entrance squad, the gravity lift shield, the bridge lock cage, the dynamic and explosive objects, the elevator's object and filter, the three triggers, the blade-vandal monitor and the volumes and the firing areas: one run of the live capture does not show them change and what places them is not in the rows.`,
      body(e) {
        return sections(e, {
          vanguard: [{ p: ["sq_vex_btm02"] }, { p: ["sq_fallen_sniper", "sq_fallen_reinf_left", "sq_fallen_reinf_right"] }, { w: ["sq_vex_btm02", "sq_fallen_sniper", "sq_fallen_reinf_left", "sq_fallen_reinf_right"] }],
          elevator: [{ pw: ["sq_vex_btm03", "sq_cloud"] }],
          ascend: [{ p: ["sq_major_vandal_blade"] }],
        });
      },
    },
    {
      bundle: TOWER,
      id: 0x8a595800,
      header: `The tower: the bundle 0x8a595800 (slice set 192; no name found for it). Written: the squads one run of the live capture shows change, in that order: the top front, top side, top anchor and back platform squads with the bridge, neck and bend cloud squads; the boss with the end cloud squad; the two servitors with the two boss skiffs; the two boss adds; the top Shanks; the mid Shanks with the mid cloud squad; the captain's reinforcement, the captain and his Vandals; the bottom Shanks; and the four triggers with volumes it crosses (pt_skiff01 to pt_skiff03 and pt_spawn03), declared. Not written: the other skiffs, the second-tier add squads, the warp gate prefabs, the escort prefab, the monitors, the boss capture performance, the captain's announce sequence and action point, the kill volumes, the skiff entry and exit points, the dynamic and explosive objects and the squad groups: one run of the live capture does not show them change and what places them is not in the rows.`,
      body(e) {
        e.trig("pt_skiff01", "pt_skiff02", "pt_skiff03", "pt_spawn03");
        return sections(e, {
          chasm: [
            { p: ["sq_top_front01", "cloud_bridge_squad"] },
            { p: ["sq_top_side01", "cloud_neck_squad"] },
            { p: ["sq_top_anchor"] },
            { p: ["sq_back_platform", "cloud_bend_squad"] },
          ],
          find: [{ p: ["sq_boss", "cloud_end_squad"] }],
          kill: [
            { pw: ["sq_servitor01", "sq_servitor02", "sq_boss_skiff01", "sq_boss_skiff02"] },
            { pw: ["sq_boss_adds01", "sq_boss_adds02"] },
            { pw: ["sq_shanks_top"] },
            { pw: ["sq_shanks_mid", "cloud_mid_squad"] },
            { pw: ["sq_cap_reinf01"] },
            { pw: ["sq_captain", "sq_cap_vandals"] },
            { pw: ["sq_shanks_btm"] },
            { w: ["sq_boss"] },
          ],
        });
      },
    },
  ],
};

if (process.argv[1]?.endsWith("traitor.mjs")) console.log(JSON.stringify(buildBatch7(spec)));

// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY } from "../strike-gen/build.mjs";
import { INTERACT_CLASS } from "./common.mjs";
import { CUTSCENE_CLASS, NO_CAPTURE, buildBatch11, sections, squadSetClass } from "./batch14_common.mjs";

export const W = "quest_rock";
// The mission's two encounter bundles: the engineering bundle is served in slice set 56 (region engineering) and the dig site's in slice set 40
// (region dig_site); neither is served by another world. No name was found for either: each is a file named for its group id (ours).
const ENG = "bundle_7e4ce41d";
const DIG = "bundle_ff87b71e";

// The dig site's three Vex clouds keep their squad in rows vex_cloud[i]._cloud_squad. Our name for the class.
const CLOUD = squadSetClass(
  W,
  "cloud",
  ["_cloud_squad"],
  "A Vex cloud as the bundle keeps it (rows vex_cloud[i]._cloud_squad). The script places the squad; the cloud's own members are not written.",
  "def place_all():\n    _cloud_squad.place()\n\ndef dead():\n    return _cloud_squad.alive_count() == 0"
);

export const spec = {
  world: W,
  phaseBundle: W,
  start: ["plaza", "phase_opening_cri"],
  pad: 30,
  extraClasses: [
    [`${W}_cutscene`, CUTSCENE_CLASS(W)],
    [`${W}_interact`, INTERACT_CLASS(W, "Used by the antenna and the dead Titan (pf_placement_find_antenna and pf_placement_dead_titan).")],
    CLOUD,
  ],
  mbinds: { 3: [["pm_apex", "tv_apex"]] },
  encountersComment: `The encounters are the mission's own bundles (the engineering bundle is served in slice set 56 and the dig site's in slice set 40; no other world serves either); no name was found for either, so each is a file named for its group id. Which phase and objective a squad belongs to is ours (inferred from the row names; see the README). The mission's dialogue and music bundle (0xaaaa42df) is not written, nor are the bundles the world's other slice sets serve.`,
  rootComment: `A March of Fire (world ${W}; activity 264). The root starts nothing of its own: it declares the six phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export. ${NO_CAPTURE("the phase rows are opening_cri, engineering_goto, engineering_get_cache, dig_site_goto, dig_site_kill_vex and dig_site_scan; the export lists the dig site's phases in the order kill_vex, scan, goto, so their order is read from the objectives' names (find the Sunbreakers, kill the Vex, scan the Titan) and is ours")}. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. There is no end phase row: the last phase completes the activity. The mission's dialogue and music sequences and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the name equals the region hash: engineering is slice set 56, dig_site 40 and plaza 120 and 121). The world has 28 slice sets: the others are served by none of the phases and are not written. The first phase starts in plaza, the region of slice set 121, whose state hash is the FNV-1 of phase_opening_cri (inferred: a state belongs to the mission phase it is named for); the world table's start (slice set 0, a stand-in) is not changed here, see the README.`,
  sliceNote: "# slices: inferred from the row names and the slice state hashes (no capture); test targets, not constants",
  phases: [
    {
      name: "phase_opening_cri",
      region: "plaza",
      short: "the opening cinematic (the start)",
      comment: `the start (inferred: its name has no goto, and its state hash names slice set 121), so once the party is ready the activity goes live here. The phase holds only the cinematic pf_135b_wal and no objective. The cinematic is played and waited on; what it shows is not written (the playback is not observable).`,
      objectives: [],
      instances: [[`${W}_cutscene`, "pf_135b_wal"]],
      body: `${READY}
pf_135b_wal.play()
sleep_until(pf_135b_wal.done())`,
    },
    {
      name: "phase_engineering_goto",
      region: "engineering",
      short: "travel to engineering",
      comment: `engineering (inferred from its name, goto, and the order of the export's rows). One objective, pf_obj_travel_to_st (an incoming and a completion line, no trigger of its own). The phase's own trigger pt_engineering is bound to the phase's engineering location and the objective is done when it has fired (inferred from the names; in game this wait would stall if the trigger never fires). The action point ap_travel is not written.`,
      objectives: ["pf_obj_travel_to_st"],
      decls: [["location", "engineering"], ["player_trigger", "pt_engineering"]],
      userImport: ["pt_engineering.import_only_bind(engineering)"],
      body: `pf_obj_travel_to_st.announce()
sleep_until(pt_engineering.is_triggered())
pf_obj_travel_to_st.finish()`,
    },
    {
      name: "phase_engineering_get_cache",
      region: "engineering",
      short: "find the antenna",
      comment: `the antenna (inferred from the objective's name, pf_obj_find_antenna; an incoming and a completion line, no trigger of its own). The engineering bundle (${ENG}, slice set 56) raises the antenna and its light, places the antenna's three squads, the upstairs squads (on the spawn trigger pt_eng_upstairs_spawn, inferred from the name) and arms the antenna's interaction (pf_placement_find_antenna, an object with an interactable): the objective is done once a player has used it and the squads that leave (on pt_eng_leaving_spawn, inferred) are dead. The order is ours. The nav point is not written.`,
      objectives: ["pf_obj_find_antenna"],
      encs: [ENG],
      body: `pf_obj_find_antenna.announce()
${ENG}.raise_antenna()
${ENG}.begin_antenna()
sleep_until(${ENG}.antenna_cleared())
${ENG}.begin_upstairs()
sleep_until(${ENG}.upstairs_cleared())
${ENG}.arm_antenna()
sleep_until(${ENG}.antenna_used())
${ENG}.begin_leaving()
sleep_until(${ENG}.leaving_cleared())
pf_obj_find_antenna.finish()`,
    },
    {
      name: "phase_dig_site_goto",
      region: "dig_site",
      short: "find the Sunbreakers",
      comment: `the dig site (inferred: the objective's name, pf_obj_find_sunbreakers, and the phase's name, goto; an incoming and a completion line, no trigger of its own). The dig site bundle (${DIG}, slice set 40) places the squads of the way in (the hallways, the staircase on pt_staircase_spawn and the downstairs squads and balcony on pt_downstairs_spawn; the triggers' roles are inferred from their names), each group after the one before is dead (ours). The objective is done when the phase's monitor pm_apex, bound to the volume tv_apex (inferred from the names; in game this wait would stall if nobody enters the volume), sees a player inside and the squads are dead. The phase's second monitor (pm_dig_site) and the action point are not written.`,
      objectives: ["pf_obj_find_sunbreakers"],
      decls: [["trigger_volume", "tv_apex"], ["player_monitor", "pm_apex"]],
      encs: [DIG],
      body: `pf_obj_find_sunbreakers.announce()
${DIG}.begin_approach()
sleep_until(pm_apex.test_any_inside())
sleep_until(${DIG}.approach_cleared())
pf_obj_find_sunbreakers.finish()`,
    },
    {
      name: "phase_dig_site_kill_vex",
      region: "dig_site",
      short: "kill the Vex",
      comment: `kill the Vex (inferred from the objective's name, pf_obj_kill_vex; an incoming and a completion line, no trigger of its own). The dig site bundle places the pit (the pit squad, the hydra, the two first ambush squads and the second ambush) in groups, each once the one before is dead, and then the three Vex clouds (ours). The objective is done when they are dead. The phase's volume tv_apex and action point are not written.`,
      objectives: ["pf_obj_kill_vex"],
      encs: [DIG],
      body: `pf_obj_kill_vex.announce()
${DIG}.begin_pit()
sleep_until(${DIG}.pit_cleared())
${DIG}.place_clouds()
sleep_until(${DIG}.clouds_dead())
pf_obj_kill_vex.finish()`,
    },
    {
      name: "phase_dig_site_scan",
      region: "dig_site",
      short: "scan the Titan, the end (inferred last)",
      outro: true,
      comment: `scan the dead Titan, the end of the mission (inferred last: nothing follows it by name; the export has no end phase row). One objective, pf_obj_scan_titan (an incoming and a completion line, no trigger of its own), done once a player has used the dead Titan's interaction (pf_placement_dead_titan, an object with an interactable; ours). The activity is completed after it: the phase waits a short time and completes the activity, and the lifetime then ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder).`,
      objectives: ["pf_obj_scan_titan"],
      encs: [DIG],
      body: `pf_obj_scan_titan.announce()
${DIG}.arm_titan()
sleep_until(${DIG}.titan_used())
pf_obj_scan_titan.finish()
sleep(3)  # open value: ours
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: ENG,
      id: 0x7e4ce41d,
      header: `The engineering: the bundle 0x7e4ce41d (slice set 56; no name found for it). Written: the eight squads (the antenna's three, the upstairs three and the two that leave), the antenna and its light and the antenna's interaction (pf_placement_find_antenna, an object with an interactable), and the two spawn triggers with their volumes. The groups, their order and which trigger each waits for (the one of its own name) are ours (inferred from the names). Not written: the engineering door and its monitor, the leaving despawn trigger, the enemy objective (obj_engineering_main), the goblin actor row, the squad members, the 15 dynamic and five explosive objects, the cover point set, the firing areas and influencer sets: nothing says what places them.`,
      extraDecls: [`${W}_interact pf_placement_find_antenna`],
      body(e) {
        e.trig("pt_eng_upstairs_spawn", "pt_eng_leaving_spawn");
        e.obj("o_antenna", "o_antenna_light");
        const text = sections(e, {
          antenna: [{ pw: ["sq_eng_antenna_anchor01", "sq_eng_antenna_back01", "sq_eng_antenna_left01"] }],
          upstairs: [{ g: "pt_eng_upstairs_spawn" }, { pw: ["sq_eng_upstairs_main", "sq_eng_upstairs_balcony", "sq_eng_upstairs_flank"] }],
          leaving: [{ g: "pt_eng_leaving_spawn" }, { pw: ["sq_eng_leaving01", "sq_eng_leaving02"] }],
        });
        return `def raise_antenna():
    o_antenna.create()
    o_antenna_light.create()

def arm_antenna():
    pf_placement_find_antenna.arm()

def antenna_used():
    return pf_placement_find_antenna.used()

${text}`;
      },
    },
    {
      bundle: DIG,
      id: 0xff87b71e,
      header: `The dig site: the bundle 0xff87b71e (slice set 40; no name found for it). Written: the nine squads (the hallways, staircase, downstairs, balcony and pit squads, the hydra and the three pit ambush squads), the three Vex clouds (static_array of ${W}_cloud: rows vex_cloud[i]._cloud_squad), the dead Titan and its interaction (pf_placement_dead_titan, an object with an interactable) and the two spawn triggers with their volumes. The groups, their order and which trigger each waits for (the one of its own name) are ours (inferred from the names). Not written: the vex block and the dig site door objects, the enemy objective (obj_dig_site), the squad members (the hydra and the clouds' members), the teleport point set, the four squad groups (the rows list no children), the firing areas and influencer sets.`,
      extraDecls: [`${W}_interact pf_placement_dead_titan`, `static_array<${W}_cloud, 3> vex_cloud`],
      body(e) {
        e.trig("pt_staircase_spawn", "pt_downstairs_spawn");
        e.obj("o_dead_titan");
        const text = sections(e, {
          approach: [
            { pw: ["sq_hallways01"] },
            { g: "pt_staircase_spawn" }, { pw: ["sq_staircase01"] },
            { g: "pt_downstairs_spawn" }, { pw: ["sq_downstairs01", "sq_balcony01"] },
          ],
          pit: [{ pw: ["sq_pit01"] }, { pw: ["sq_pit_hydra"] }, { pw: ["sq_pit_ambush01a", "sq_pit_ambush01b"] }, { pw: ["sq_pit_ambush02"] }],
        });
        return `def place_clouds():
    for cloud in vex_cloud:
        cloud.place_all()

def clouds_dead():
    for cloud in vex_cloud:
        if not cloud.dead():
            return false
    return true

def arm_titan():
    o_dead_titan.create()
    pf_placement_dead_titan.arm()

def titan_used():
    return pf_placement_dead_titan.used()

${text}`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("rock.mjs")) console.log(JSON.stringify(buildBatch11(spec)));

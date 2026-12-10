// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY } from "../strike-gen/build.mjs";
import { INTERACT_CLASS } from "./common.mjs";
import { CUTSCENE_CLASS, NO_CAPTURE, buildBatch11, sections } from "./batch14_common.mjs";

export const W = "quest_scissors";
// The mission's own encounter bundle is served in slice set 104 (region northern_tides); no other world serves it. No name was found for it:
// it is a file named for its group id (ours). The world's second own bundle (0xc9a43ed: six dialogue sequences, the music, two triggers with
// volumes and a monitor) is served in every slice set and is not written.
const TIDES = "bundle_e33925e9";

export const spec = {
  world: W,
  phaseBundle: W,
  start: ["southern_tides", "phase_opening_cri"],
  pad: 30,
  extraClasses: [
    [`${W}_cutscene`, CUTSCENE_CLASS(W)],
    [`${W}_interact`, INTERACT_CLASS(W, "Used by the dead Ghost (pf_placement_gate_ghost).")],
  ],
  encountersComment: `The encounter is the mission's own bundle (0xe33925e9, served in slice set 104; no other world serves it); no name was found for it, so it is a file named for its group id. Which phase and objective a squad belongs to is ours (inferred from the row names; see the README). The mission's second bundle (0x0c9a43ed), the dialogue and music, and the bundles the world's other slice sets serve are not written.`,
  rootComment: `A Ranger Lost (world ${W}; activity 265). The root starts nothing of its own: it declares the five phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export. ${NO_CAPTURE("the phase rows are opening_cri, northerntides_goto, northerntides_track, northerntides_kill and northerntides_gate, and their objectives are named goto, tvo, kill and ghost; the order is ours, read from the names (the export's row order is kill, goto, track, gate, opening, and its objective rows are kill, ghost, tvo, goto)")}. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. There is no end phase row: the last phase completes the activity. The mission's dialogue and music sequences and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the name equals the region hash: southern_tides is slice sets 168 and 169 and northern_tides 104). The world has 28 slice sets: the others are served by none of the phases and are not written. The first phase starts in southern_tides, the region of slice set 169, whose state hash is the FNV-1 of phase_opening_cri (inferred: a state belongs to the mission phase it is named for); the world table's start (slice set 0, a stand-in) is not changed here, see the README.`,
  sliceNote: "# slices: inferred from the row names and the slice state hashes (no capture); test targets, not constants",
  phases: [
    {
      name: "phase_opening_cri",
      region: "southern_tides",
      short: "the opening cinematic (the start)",
      comment: `the start (inferred: its name has no goto, and its state hash names slice set 169), so once the party is ready the activity goes live here. The phase holds only the cinematic pf_135a_wil and no objective. The cinematic is played and waited on; what it shows is not written (the playback is not observable).`,
      objectives: [],
      instances: [[`${W}_cutscene`, "pf_135a_wil"]],
      body: `${READY}
pf_135a_wil.play()
sleep_until(pf_135a_wil.done())`,
    },
    {
      name: "phase_northerntides_goto",
      region: "northern_tides",
      short: "go to the Northern Tides",
      comment: `the Northern Tides (inferred from its name, goto). One objective, pf_obj_northerntides_goto (an incoming and a completion line and a trigger of its own with no volume row, bound to the phase's northern_tides location): done when its trigger has fired (inferred from the names; trigger firing is never on the wire, so in game this wait would stall if the trigger never fires). The nav point is not written.`,
      objectives: ["pf_obj_northerntides_goto"],
      areas: { pf_obj_northerntides_goto: "northern_tides" },
      decls: [["location", "northern_tides"]],
      body: `pf_obj_northerntides_goto.announce()
sleep_until(pf_obj_northerntides_goto.reached())
pf_obj_northerntides_goto.finish()`,
    },
    {
      name: "phase_northerntides_track",
      region: "northern_tides",
      short: "track (a trigger volume objective)",
      comment: `the track (inferred from its name, track, and the objective's, tvo: a trigger volume objective). One objective, pf_obj_northerntides_tvo (an incoming and a completion line and a trigger with its volume): done when its trigger has fired (inferred; in game this wait would stall if the trigger never fires). The phase's monitor pm_northern_tides and the nav point are not written.`,
      objectives: ["pf_obj_northerntides_tvo"],
      body: `pf_obj_northerntides_tvo.announce()
sleep_until(pf_obj_northerntides_tvo.reached())
pf_obj_northerntides_tvo.finish()`,
    },
    {
      name: "phase_northerntides_kill",
      region: "northern_tides",
      short: "kill the Vex",
      comment: `the fight (inferred from the objective's name, pf_obj_northerntides_kill; an incoming and a completion line, no trigger of its own). The Northern Tides bundle (${TIDES}, slice set 104) places the four steps squads in two groups and then the ambush: the first four ambush squads with their clouds, the fifth with its cloud and, once the bundle's monitor pm_ambush06_spawn, bound to the volume tv_ambush06_spawn (inferred from the names; in game this wait would stall if nobody enters), sees a player inside, the sixth with its cloud, each group after the one before is dead (ours). The objective is done when every squad is dead.`,
      objectives: ["pf_obj_northerntides_kill"],
      encs: [TIDES],
      body: `pf_obj_northerntides_kill.announce()
${TIDES}.begin_steps()
sleep_until(${TIDES}.steps_cleared())
${TIDES}.begin_ambush()
sleep_until(${TIDES}.ambush_cleared())
pf_obj_northerntides_kill.finish()`,
    },
    {
      name: "phase_northerntides_gate",
      region: "northern_tides",
      short: "the Ghost at the gate, the end (inferred last)",
      outro: true,
      comment: `the gate and the end of the mission (inferred last: nothing follows it by name; the export has no end phase row). One objective, pf_obj_northerntides_ghost (an incoming and a completion line, no trigger of its own), done once a player has used the dead Ghost's interaction (pf_placement_gate_ghost, an object with an interactable; ours). The activity is completed after it: the phase waits a short time and completes the activity, and the lifetime then ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder). The phase's own object row (pf_obj_northerntides_ghost._object) and nav point are not written.`,
      objectives: ["pf_obj_northerntides_ghost"],
      encs: [TIDES],
      body: `pf_obj_northerntides_ghost.announce()
${TIDES}.arm_ghost()
sleep_until(${TIDES}.ghost_used())
pf_obj_northerntides_ghost.finish()
sleep(3)  # open value: ours
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: TIDES,
      id: 0xe33925e9,
      header: `The Northern Tides: the bundle 0xe33925e9 (slice set 104; no name found for it). Written: the 4 steps squads, the six ambush squads with their six cloud squads, the dead Ghost and its interaction (pf_placement_gate_ghost, an object with an interactable) and the monitor pm_ambush06_spawn with its volume. The groups, their order and which monitor the last waits for (the one of its own name) are ours (inferred from the names). Not written: the enemy objective (obj_main and its side gate), the Vex warpgate prefab (vex_mega_warpgate: a squad, its gate squad and an animated object), the guards fallback volume, the kill volumes, the clouds' members, the firing areas and influencer sets.`,
      extraDecls: [`${W}_interact pf_placement_gate_ghost`, "trigger_volume tv_ambush06_spawn", "player_monitor pm_ambush06_spawn bind(tv_ambush06_spawn)"],
      body(e) {
        e.obj("o_dead_ghost");
        e.bools.push("ambush_done = false");
        const text = sections(e, {
          steps: [{ pw: ["sq_steps_alt01", "sq_steps_alt02"] }, { pw: ["sq_steps_fork01", "sq_steps_choke01"] }],
        });
        const a = (...n) => n.map((x) => `sq_ambush${x}`);
        const c = (...n) => n.map((x) => `sq_ambush_cloud${x}`);
        return `def arm_ghost():
    o_dead_ghost.create()
    pf_placement_gate_ghost.arm()

def ghost_used():
    return pf_placement_gate_ghost.used()

${text}

def begin_ambush():
    sc_ambush.wake()

script sc_ambush():
    ${e.F(...a("01", "02", "03", "04"), ...c("01", "02", "03", "04"))}
    ${e.F(...a("05"), ...c("05"))}
    sleep_until(pm_ambush06_spawn.test_any_inside())
    ${e.F(...a("06"), ...c("06"))}
    ambush_done = true

def ambush_cleared():
    return ambush_done`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("scissors.mjs")) console.log(JSON.stringify(buildBatch11(spec)));

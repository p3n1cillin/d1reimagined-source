// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { HELPERS } from "../strike-gen/lib.mjs";
import { READY } from "../strike-gen/build.mjs";
import { CUTSCENE_CLASS, NO_CAPTURE, buildBatch10, sections } from "./batch10_common.mjs";

export const W = "mission_pug";
// The mission's squads are mostly rows of the phase bundle itself (named <phase>.<squad>); the one other bundle that holds squads has no
// name found, so it is a file named for its group id (ours). Both are served in every slice set of the world (0, 8, 9 and 10).
const SET = "bundle_85519f31";

const sq = (...names) => names.map((n) => ["squad", n]);
const G = (...names) => `[${names.join(", ")}]`;

export const spec = {
  world: W,
  phaseBundle: W,
  start: ["peak", "phase_landing_cinematic"],
  pad: 28,
  extraClasses: [[`${W}_cutscene`, CUTSCENE_CLASS(W)]],
  encountersComment: `The encounters: the squads of the phases are rows of the phase bundle itself and are declared by the phase files; the one other bundle that holds squads (0x85519f31) has no name found, so it is a file named for its group id. Which phase and objective a squad belongs to is ours (inferred from the row names; see the README). The bundle of the mission's dialogue and music sequences (0x67755624) is not written.`,
  rootComment: `King of the Mountain (world ${W}; activities 387 and 388 and the activities that name the same world). The root starts nothing of its own: it declares the seven phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export. ${NO_CAPTURE("the phases' names say what each does (landing, intro to the gondola, the gondola, the mountain climb, the mountain top, the boss fight and the cave after the mountain is clear), and their rows name the one location, peak")}. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences and checkpoints are not written; its two cinematics are played by the first and the last phase (inferred from their names).`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the name equals the region hash: peak is slice sets 8, 9 and 10, which share one hash). The world's table has four slice sets (0, 8, 9 and 10) and every one serves the same bundles, so there is one region and the start is a reading of ours.`,
  sliceNote: "# slices: inferred from the row names (no capture); test targets, not constants",
  phases: [
    {
      name: "phase_landing_cinematic",
      region: "peak",
      short: "the landing cinematic (the start)",
      comment: `the start (inferred: the phase holds only a cinematic, bookened_cine_220_lnd, and its name says landing), so once the party is ready the activity goes live here. The cinematic is played and waited on; what it shows is not written (the playback is not observable).`,
      objectives: [],
      instances: [[`${W}_cutscene`, "bookened_cine_220_lnd"]],
      body: `${READY}
bookened_cine_220_lnd.play()
sleep_until(bookened_cine_220_lnd.done())`,
    },
    {
      name: "phase_intro_to_gondola",
      region: "peak",
      short: "go to the gondola",
      comment: `the walk to the gondola. One objective, obj_goto_gondola (no trigger of its own); done when the phase's gondola trigger (pt_gondola) has fired (inferred from the names; trigger firing is never on the wire, so in game this wait would stall if the trigger never fires). The phase's shank squad and four study dreg squads are placed as the objective starts and its gondola defence squad once the approach trigger has fired (ours: inferred from the names). The phase's other triggers (intro, broken, fallback and the two dialogue triggers) are declared and not waited on. The gondola's AI objective and the gondola power box are not written.`,
      objectives: ["obj_goto_gondola"],
      decls: sq("sq_intro_shanks", "sq_study_dreg01", "sq_study_dreg02", "sq_study_dreg03", "sq_study_dreg04", "sq_gondola_defense"),
      trigs: ["pt_gondola", "pt_intro", "pt_gondola_approach", "pt_gondola_broken", "pt_fallback", "pt_intro_dialog_030_10", "pt_intro_dialog_040_10"],
      defs: HELPERS,
      body: `obj_goto_gondola.announce()
place_group(${G("sq_intro_shanks", "sq_study_dreg01", "sq_study_dreg02", "sq_study_dreg03", "sq_study_dreg04")})
sleep_until(pt_gondola_approach.is_triggered())
place_group(${G("sq_gondola_defense")})
sleep_until(pt_gondola.is_triggered())
obj_goto_gondola.finish()`,
    },
    {
      name: "phase_gondola",
      region: "peak",
      short: "start, ride and escape the gondola",
      comment: `the gondola. Three objectives, obj_start_gondola, obj_ride_the_gondola (neither has a trigger of its own) and obj_escape_gondola (a volume with its own trigger), in that order (ours: inferred from the names and from the interactable object o_gondola_interactable). The interactable is created with the first; what completes the first and the second is not known: each wait is an open value of ours. The ridgeline squads (1 to 8, with the two parts of the third) are placed as the ride starts, one after the other, not waited on (ours: the order of the names), and the two gondola squads and the gondola's destroyer dropship of the other bundle (${SET}) as the escape starts. The escape is done when its trigger has fired (inferred; in game this wait would stall if the trigger never fires). The phase's end trigger is declared and not waited on; the gondola object, its shoot objects and the AI objective are not written.`,
      objectives: ["obj_start_gondola", "obj_ride_the_gondola", "obj_escape_gondola"],
      decls: [["object", "o_gondola_interactable"], ...sq("sq_ridgeline_1", "sq_ridgeline_2", "sq_ridgeline_3", "sq_ridgeline_3_a", "sq_ridgeline_3_b", "sq_ridgeline_4", "sq_ridgeline_5", "sq_ridgeline_6", "sq_ridgeline_7", "sq_ridgeline_8")],
      trigs: ["pt_gondola_end"],
      encs: [SET],
      defs: HELPERS,
      body: `obj_start_gondola.announce()
o_gondola_interactable.create()
sleep(10)  # open value: ours, nothing observed says what completes the start of the gondola
obj_start_gondola.finish()
obj_ride_the_gondola.announce()
place_group(${G("sq_ridgeline_1")})
place_group(${G("sq_ridgeline_2")})
place_group(${G("sq_ridgeline_3", "sq_ridgeline_3_a", "sq_ridgeline_3_b")})
place_group(${G("sq_ridgeline_4")})
place_group(${G("sq_ridgeline_5")})
place_group(${G("sq_ridgeline_6")})
place_group(${G("sq_ridgeline_7")})
place_group(${G("sq_ridgeline_8")})
sleep(10)  # open value: ours, nothing observed says how long the ride takes
obj_ride_the_gondola.finish()
obj_escape_gondola.announce()
${SET}.begin_gondola()
sleep_until(obj_escape_gondola.reached())
obj_escape_gondola.finish()`,
    },
    {
      name: "phase_mountain_climb",
      region: "peak",
      short: "ascend the mountain",
      comment: `the climb. One objective, obj_ascend_mountain (a volume with its own trigger): done when its trigger has fired (inferred; in game this wait would stall if the trigger never fires). The four campfire squads are placed as it starts, one after the other, not waited on, and the climb dropship squad of the other bundle (${SET}) once its trigger (pt_climb_dropship) has fired (ours: inferred from the names). The phase's campsite, climbing and dialogue triggers are declared and not waited on.`,
      objectives: ["obj_ascend_mountain"],
      decls: sq("sq_campfire_0", "sq_campfire_1", "sq_campfire_2", "sq_campfire_3"),
      trigs: ["pt_campsite", "pt_climbing", "pt_climbing_end", "pt_climb_040_25", "pt_climb_050_30"],
      encs: [SET],
      defs: HELPERS,
      body: `obj_ascend_mountain.announce()
place_group(${G("sq_campfire_0", "sq_campfire_1")})
place_group(${G("sq_campfire_2", "sq_campfire_3")})
${SET}.begin_climb()
sleep_until(obj_ascend_mountain.reached())
obj_ascend_mountain.finish()`,
    },
    {
      name: "phase_mountain_top",
      region: "peak",
      short: "clear the top, kill the worshippers, kill Sepiks",
      comment: `the top. Four objectives in the order of their names (ours): obj_mountain_clear (no trigger of its own; done once the stealth intro squads and the mid squads are dead), obj_sepiks_investigate (a volume with its own trigger; done when it has fired, inferred; in game this wait would stall if the trigger never fires), obj_kill_worshippers (done once the reinforcement, dropship and top squads and the worshippers of the other bundle (${SET}) are dead) and obj_sepiks_kill (done once Sepiks's squad is dead). The three AI objectives of the phase (the top, the reinforcements and the mid) are not written. The phase's nine triggers are declared and not waited on.`,
      objectives: ["obj_mountain_clear", "obj_sepiks_investigate", "obj_kill_worshippers", "obj_sepiks_kill"],
      decls: sq(
        "sq_intro_stealth", "sq_intro_stealth_1", "sq_intro_stealth_2", "sq_intro_stealth_3", "sq_intro_stealth_4", "sq_intro_stealth_5", "sq_reinforce_intro", "sq_reinforce_intro_2",
        "sq_dropship_top_1", "sq_dropship_top_2", "sq_dropship_top_3", "sq_dropship_top_4", "sq_mountain_top_1", "sq_mountain_top_2", "sq_mountain_mid_1", "sq_mountain_mid_2", "sq_mountain_mid_3", "sq_mountain_mid_4"
      ),
      trigs: ["pt_mountain", "pt_ambush", "pt_post_ambush", "pt_top_fallen_start", "pt_mountain_sepiks_intro", "pt_sepiks_event", "pt_mountain_top_cleanup", "pt_top_060_20", "pt_top_070_10"],
      encs: [SET],
      defs: HELPERS,
      body: `obj_mountain_clear.announce()
place_group(${G("sq_intro_stealth", "sq_intro_stealth_1", "sq_intro_stealth_2", "sq_intro_stealth_3", "sq_intro_stealth_4", "sq_intro_stealth_5")})
place_group(${G("sq_mountain_mid_1", "sq_mountain_mid_2", "sq_mountain_mid_3", "sq_mountain_mid_4")})
sleep_until(group_dead(${G("sq_intro_stealth", "sq_intro_stealth_1", "sq_intro_stealth_2", "sq_intro_stealth_3", "sq_intro_stealth_4", "sq_intro_stealth_5", "sq_mountain_mid_1", "sq_mountain_mid_2", "sq_mountain_mid_3", "sq_mountain_mid_4")}))
obj_mountain_clear.finish()
obj_sepiks_investigate.announce()
sleep_until(obj_sepiks_investigate.reached())
obj_sepiks_investigate.finish()
obj_kill_worshippers.announce()
place_group(${G("sq_reinforce_intro", "sq_reinforce_intro_2")})
place_group(${G("sq_dropship_top_1", "sq_dropship_top_2", "sq_dropship_top_3", "sq_dropship_top_4")})
place_group(${G("sq_mountain_top_1", "sq_mountain_top_2")})
${SET}.begin_worshippers()
sleep_until(group_dead(${G("sq_reinforce_intro", "sq_reinforce_intro_2", "sq_dropship_top_1", "sq_dropship_top_2", "sq_dropship_top_3", "sq_dropship_top_4", "sq_mountain_top_1", "sq_mountain_top_2")}))
sleep_until(${SET}.worshippers_cleared())
obj_kill_worshippers.finish()
obj_sepiks_kill.announce()
${SET}.begin_sepiks()
sleep_until(${SET}.sepiks_cleared())
obj_sepiks_kill.finish()`,
    },
    {
      name: "phase_boss_fight",
      region: "peak",
      short: "the boss fight",
      comment: `the boss fight. One objective, obj_kill_sepiks (no trigger of its own), done once the last Sepiks squad is dead (ours: inferred from the names). The boss dropships and the four pairs of reinforcement squads of the other bundle (${SET}) are placed in the order of their names, each group once the one before is dead (ours), as it starts. The phase's boss-fight trigger, its volumes and its upper-ground monitor are not written (the trigger is declared).`,
      objectives: ["obj_kill_sepiks"],
      trigs: ["pt_boss_fight"],
      encs: [SET],
      body: `obj_kill_sepiks.announce()
${SET}.begin_boss()
sleep_until(${SET}.boss_cleared())
obj_kill_sepiks.finish()`,
    },
    {
      name: "phase_post_mountain_clear",
      region: "peak",
      short: "the cave cinematic, the end (inferred last)",
      outro: true,
      comment: `the end of the mission. Inferred: the phase holds only a cinematic (bookend_cine_230_cav) and its name says it follows the mountain; it is placed last. The activity is completed as the phase starts and the cinematic then plays (the order the earlier outro phases use; ours), and the lifetime ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder). What the cinematic shows is not written.`,
      objectives: [],
      instances: [[`${W}_cutscene`, "bookend_cine_230_cav"]],
      body: `set_activity_complete()
bookend_cine_230_cav.play()
sleep_until(bookend_cine_230_cav.done())`,
    },
  ],
  encounters: [
    {
      bundle: SET,
      id: 0x85519f31,
      header: `The other squads: the bundle 0x85519f31 (served in every slice set of the world; no name found for it). Written: the 27 squads of it (the dropships, the Sepiks and worshipper squads, the boss dropships and reinforcement squads and the two gondola squads) and the climb and the Sepiks intro triggers (pt_climb_dropship, pt_sepiks_intro_front and pt_sepiks_intro_side), declared. Which phase each belongs to is inferred from the names (ours). Not written: the siva clouds, the gondola and boss door objects, the stim and signal objects, the iron tower gate and the two objectives: nothing says what places them.`,
      body(e) {
        e.trig("pt_climb_dropship", "pt_sepiks_intro_front", "pt_sepiks_intro_side");
        e.bools.push("worshippers_done = false", "sepiks_done = false", "boss_done = false");
        const st = (list) => list.map((s) => `    ${e.P(...s)}\n    sleep_until(${e.D(...s)})`).join("\n");
        return `def begin_gondola():
    sc_gondola.wake()

script sc_gondola():
    ${e.P("sq_gondola_1", "sq_gondola_2")}
    ${e.P("sq_dropship_gondola_destroy")}

def begin_climb():
    sc_climb.wake()

script sc_climb():
    sleep_until(pt_climb_dropship.is_triggered())
    ${e.P("sq_dropship_mtn_climb_1")}

def begin_worshippers():
    sc_worshippers.wake()

script sc_worshippers():
${st([["sq_worshippers_intro"], ["sq_dropship_1", "sq_dropship_2", "sq_dropship_3", "sq_dropship_4", "sq_dropship_5"], ["sq_worshippers", "sq_worshippers_reinforce"]])}
    worshippers_done = true

def worshippers_cleared():
    return worshippers_done

def begin_sepiks():
    sc_sepiks.wake()

script sc_sepiks():
${st([["sq_sepiks"]])}
    sepiks_done = true

def sepiks_cleared():
    return sepiks_done

def begin_boss():
    sc_boss.wake()

script sc_boss():
${st([["sq_boss_dropship_1", "sq_boss_dropship_2", "sq_boss_dropship_3", "sq_boss_dropship_4"], ["sq_boss_reinforce_1", "sq_boss_reinforce_1b"], ["sq_boss_reinforce_2", "sq_boss_reinforce_2b"], ["sq_boss_reinforce_3", "sq_boss_reinforce_3b"], ["sq_boss_reinforce_4", "sq_boss_reinforce_4b"], ["sq_worshippers_final", "sq_sepiks_final"]])}
    boss_done = true

def boss_cleared():
    return boss_done`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("pug.mjs")) console.log(JSON.stringify(buildBatch10(spec)));

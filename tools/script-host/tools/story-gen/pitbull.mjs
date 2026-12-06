// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { HDR, comment } from "../strike-gen/lib.mjs";
import { READY } from "../strike-gen/build.mjs";
import { NO_CAPTURE, buildBatch10, sections } from "./batch10_common.mjs";

export const W = "mission_pitbull";
// No name was found for the phase bundle (0xaf720cf5; the world's name is not its group id): the root names it by id (ours). No name was
// found for the mission's three encounter bundles either: each is a file named for its group id.
const PHASES = 0xaf720cf5;
const COURTYARD = "bundle_b3107af0"; // slice 40
const PENTHOUSE = "bundle_88fb49f0"; // slice 136 (penthouse)
const ATRIUM = "bundle_e45dbdc3"; // slice 0
const COURT_REGION = "0x1fe2db2a"; // 534960938, slice 40 (no name found)
const ATRIUM_REGION = "0x92a9921f"; // 2460586527, slice 0 (no name found)

// The mission's placements keep their object in a row <name>._object (our name for the class).
const PLACEMENT = `${HDR.trim()}
#
# es\\${W}\\${W}_placement.esu
#
${comment("A placement as the bundle keeps it (row <name>._object): the one object the script creates. Our name for the class.")}

object _object

def place():
    _object.create()
`;

export const spec = {
  world: W,
  phaseBundle: PHASES,
  rootBundle: PHASES,
  start: [COURT_REGION, "pitbull_penthouse_goto_phase"],
  pad: 34,
  binds: { 0: [["dialog_030_010_start_trigger", "dialog_030_010_start_volume"]] },
  extraClasses: [[`${W}_placement`, PLACEMENT]],
  encountersComment: `The encounters are the mission's own bundles (each served in one slice set only); none has a name found, so each is a file named for its group id. Which phase and objective a squad belongs to is ours (inferred from the row names and the slice sets the bundles are served in; see the README). The other slice bundles are shared with other worlds or public and are not written. The bundle of the mission's dialogue and music sequences (0x3c1908b9) is not written.`,
  rootComment: `Download Complete (world ${W}; activities 393 and 394 and the activities that name the same world). The root starts nothing of its own: it declares the six phase rows of its bundle (0xaf720cf5, no name found for it) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export. ${NO_CAPTURE("each phase's name says where it is and what it asks (the penthouse: go there, interact; the atrium: open the door, get the data, defend it; then the end), and the mission's own bundles are served in one slice set each")}. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the name equals the region hash: penthouse is slice set 136; the names of slice sets 40 and 0 were not found, so a phase there is in the region's hash: 0x1fe2db2a and 0x92a9921f). The first phase starts at the courtyard (slice 40) because its objective walks to the penthouse and the courtyard bundle is the mission's only other bundle before it (inferred); the atrium phases are in slice 0, where the atrium bundle is served. The world's table has other slice sets whose bundles are public or shared with other worlds; they are not part of the script.`,
  sliceNote: "# slices: inferred from the row names (no capture); test targets, not constants",
  phases: [
    {
      name: "pitbull_penthouse_goto_phase",
      region: COURT_REGION,
      short: "go to the penthouse (the start)",
      comment: `the start (inferred), so once the party is ready the activity goes live here. One objective, pitbull_penthouse_goto_objective (no trigger of its own): done when the phase's penthouse monitor has a player inside it (inferred from the names: the phase names the penthouse as its location). The courtyard bundle (${COURTYARD}, slice 40) places its eight squads as the objective starts, in the order of the names, not waited on (ours). The phase's dialogue trigger is declared with its volume and not waited on.`,
      objectives: ["pitbull_penthouse_goto_objective"],
      decls: [["player_monitor", "penthouse_monitor"], ["trigger_volume", "dialog_030_010_start_volume"], ["player_trigger", "dialog_030_010_start_trigger"]],
      encs: [COURTYARD],
      body: `${READY}
pitbull_penthouse_goto_objective.announce()
${COURTYARD}.begin_courtyard()
sleep_until(penthouse_monitor.test_any_inside())
pitbull_penthouse_goto_objective.finish()`,
    },
    {
      name: "pitbull_penthouse_interact_phase",
      region: "penthouse",
      short: "the interactable, the terminal",
      comment: `the penthouse. Two objectives in the order of their names (ours): pitbull_penthouse_interactable_objective and pitbull_penthouse_terminal_objective (neither has a trigger of its own). The penthouse bundle (${PENTHOUSE}, slice 136) places the interactable's placement object and the breadcrumb, upper chokepoint, middle and courtyard squads with the first, and the terminal's placement object and the lower squads with the second (ours: inferred from the names). What completes each is not known: each wait is an open value of ours.`,
      objectives: ["pitbull_penthouse_interactable_objective", "pitbull_penthouse_terminal_objective"],
      encs: [PENTHOUSE],
      body: `pitbull_penthouse_interactable_objective.announce()
${PENTHOUSE}.begin_upper()
sleep(10)  # open value: ours, nothing observed says what completes the interaction
pitbull_penthouse_interactable_objective.finish()
pitbull_penthouse_terminal_objective.announce()
${PENTHOUSE}.begin_lower()
sleep(10)  # open value: ours, nothing observed says what completes the terminal
pitbull_penthouse_terminal_objective.finish()`,
    },
    {
      name: "pitbull_atrium_open_door_phase",
      region: ATRIUM_REGION,
      short: "open the door, drop down",
      comment: `the atrium door. Two objectives in the order of their names (ours): pitbull_atrium_open_door_objective (no trigger of its own; the open-door placement object is created with it; an open value of ours completes it) and pitbull_atrium_drop_down_objective (a volume with its own trigger; done when it has fired, inferred; in game this wait would stall if the trigger never fires). The atrium bundle (${ATRIUM}, slice 0) places the surprise squad and the top squad with the first and the centre platform and door defence squads with the second (ours).`,
      objectives: ["pitbull_atrium_open_door_objective", "pitbull_atrium_drop_down_objective"],
      encs: [ATRIUM],
      body: `pitbull_atrium_open_door_objective.announce()
${ATRIUM}.begin_door()
sleep(10)  # open value: ours, nothing observed says what completes the opening of the door
pitbull_atrium_open_door_objective.finish()
pitbull_atrium_drop_down_objective.announce()
${ATRIUM}.begin_platform()
sleep_until(pitbull_atrium_drop_down_objective.reached())
pitbull_atrium_drop_down_objective.finish()`,
    },
    {
      name: "pitbull_atrium_get_data_phase",
      region: ATRIUM_REGION,
      short: "clear the atrium",
      comment: `the atrium. One objective, pitbull_atrium_clear_objective (no trigger of its own; the phase's clear volume is not written), done once the engineering squads (the front, heavy, lower and anchor squads) are dead (ours: inferred from the names).`,
      objectives: ["pitbull_atrium_clear_objective"],
      encs: [ATRIUM],
      body: `pitbull_atrium_clear_objective.announce()
${ATRIUM}.begin_clear()
sleep_until(${ATRIUM}.clear_cleared())
pitbull_atrium_clear_objective.finish()`,
    },
    {
      name: "pitbull_atrium_defend_phase",
      region: ATRIUM_REGION,
      short: "get the data, clear again",
      comment: `the defence. Two objectives in the order of their names (ours): pitbull_atrium_get_data_objective (no trigger of its own; the get-data placement object is created with it; an open value of ours completes it) and pitbull_atrium_clear_again_objective (done once the three waves of engineering squads, one wave after the other, each once the one before is dead, are dead; ours). The phase's archive ghost link and clear volume are not written.`,
      objectives: ["pitbull_atrium_get_data_objective", "pitbull_atrium_clear_again_objective"],
      encs: [ATRIUM],
      body: `pitbull_atrium_get_data_objective.announce()
${ATRIUM}.arm_data()
sleep(10)  # open value: ours, nothing observed says what completes the get-data objective
pitbull_atrium_get_data_objective.finish()
pitbull_atrium_clear_again_objective.announce()
${ATRIUM}.begin_waves()
sleep_until(${ATRIUM}.waves_cleared())
pitbull_atrium_clear_again_objective.finish()`,
    },
    {
      name: "pitbull_end_phase",
      region: ATRIUM_REGION,
      short: "the end (inferred last)",
      outro: true,
      comment: `the end of the mission. Inferred: the phase row has no objective and no other row and its name says end. The phase waits a short time and completes the activity. The lifetime then ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder).`,
      objectives: [],
      body: `sleep(3)  # open value: ours
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: COURTYARD,
      id: 0xb3107af0,
      header: `The courtyard: the bundle 0xb3107af0 (slice set 40; no name found for it). Written: its eight squads (the two legionary ambush squads, the helipad psions, the two first-contact squads and the three transition squads). Not written: the dummy door and control-panel objects, the spawn-ambush monitor and volume and the objective.`,
      body(e) {
        return sections(e, {
          courtyard: [
            { p: ["ambush_legionary1_squad", "ambush_legionary2_squad"] },
            { p: ["helipad_psions_squad"] },
            { p: ["first_contact1_squad", "first_contact2_squad"] },
            { p: ["transition_entrance_squad", "transition_entrance_anchor_squad", "transition_phalanx_squad"] },
          ],
        });
      },
    },
    {
      bundle: PENTHOUSE,
      id: 0x88fb49f0,
      header: `The penthouse: the bundle 0x88fb49f0 (slice set 136; no name found for it). Written: its 15 squads (the breadcrumb squads, the upper chokepoint squads, the middle anchor, the courtyard dummy and the lower anchor, front and window squads) and the two placements (pitbull_penthouse_interactable_placement and pitbull_penthouse_terminal_placement). The split into upper and lower is inferred from the names (ours). Not written: the dummy door, door interactable and control-panel objects, the spawn trigger and the five fallback volumes, the two objectives.`,
      extraDecls: [`${W}_placement pitbull_penthouse_interactable_placement`, `${W}_placement pitbull_penthouse_terminal_placement`],
      body(e) {
        const sec = sections(e, {
          upper_squads: [
            { p: [/^breadcrumbs_/] },
            { p: [/^upper_chokepoint_/, "middle_anchor01_squad", "courtyard_dummy_squad"] },
          ],
          lower_squads: [{ p: ["lower_anchor01_squad", /^lower_front_/, /^lower_windows_/] }],
        });
        return `${sec}

def begin_upper():
    pitbull_penthouse_interactable_placement.place()
    begin_upper_squads()

def begin_lower():
    pitbull_penthouse_terminal_placement.place()
    begin_lower_squads()`;
      },
    },
    {
      bundle: ATRIUM,
      id: 0xe45dbdc3,
      header: `The atrium: the bundle 0xe45dbdc3 (slice set 0; no name found for it). Written: its 16 squads (the surprise squad, the top, centre platform and door defence squads and the engineering squads, in the order of the names) and the two placements (pitbull_atrium_open_door_placement and pitbull_atrium_get_data_placement). The split into the phases' steps is inferred from the names (ours). Not written: the elevator door devices, the three screens, the alert trigger and the fallback and quarantine volumes, the two objectives.`,
      extraDecls: [`${W}_placement pitbull_atrium_open_door_placement`, `${W}_placement pitbull_atrium_get_data_placement`],
      body(e) {
        e.bools.push("clear_done = false", "waves_done = false");
        const st = (list) => list.map((s) => `    ${e.P(...s)}\n    sleep_until(${e.D(...s)})`).join("\n");
        return `def begin_door():
    pitbull_atrium_open_door_placement.place()
    sc_door.wake()

script sc_door():
    ${e.P("surprise_squad", "top_inf01_squad")}

def begin_platform():
    sc_platform.wake()

script sc_platform():
    ${e.P("center_platform_inf01_squad", "door_defence_inf01_squad", "door_defence_anchor01_squad")}

def arm_data():
    pitbull_atrium_get_data_placement.place()

def begin_clear():
    sc_clear.wake()

script sc_clear():
${st([["engineering_front_ffc1_squad", "engineering_front_heavy1_squad"], ["engineering_lower_inf1_squad", "engineering_lower_inf2_squad"], ["engineering_anchor_squad"]])}
    clear_done = true

def clear_cleared():
    return clear_done

def begin_waves():
    sc_waves.wake()

script sc_waves():
${st([["engineering_wave1_inf1_squad", "engineering_wave1_inf2_squad", "engineering_wave1_inf3_squad"], ["engineering_wave2_inf1_squad"], ["engineering_wave3_inf1_squad", "engineering_wave3_inf2_squad"]])}
    waves_done = true

def waves_cleared():
    return waves_done`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("pitbull.mjs")) console.log(JSON.stringify(buildBatch10(spec)));

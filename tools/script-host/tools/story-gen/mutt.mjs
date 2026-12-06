// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY } from "../strike-gen/build.mjs";
import { NO_CAPTURE, buildBatch10, sections } from "./batch10_common.mjs";

export const W = "mission_mutt";
// The mission's own bundles (each served in one slice set; the other slice bundles are shared with the other Plaguelands worlds or public
// and are not written). None has a name found: each is a file named for its group id (ours).
const COAST = "bundle_71eb65ee"; // slice 40
const SHIP = "bundle_5ea85051"; // slice 136
const FORTRESS = "bundle_87934d52"; // slice 48 (fortress)
const PIT = "bundle_e1dfab35"; // slice 64
const DOME = "bundle_d13d9c8f"; // slice 144
const TOMB = "bundle_eff29b22"; // slice 152 (tomb)
// The slice sets of the coast, the ship, the pit and the thunderdome have no region name found: a phase there is in the region's hash.
const COAST_REGION = "0x93f6c89d"; // 2482423965, slice 40
const SHIP_REGION = "0xb1ccc4a0"; // 2982986912, slice 136

export const spec = {
  world: W,
  phaseBundle: W,
  start: [COAST_REGION, "mission_mutt_tanker_goto_phase"],
  pad: 40,
  binds: { 0: [["mutt_tanker_goto_trigger", "mutt_tanker_goto_volume"]] },
  encountersComment: `The encounters are the mission's own bundles (each served in one slice set only); none has a name found, so each is a file named for its group id. Which phase and objective a squad belongs to is ours (inferred from the row names and the slice sets the bundles are served in; see the README). The other slice bundles are shared with the other Plaguelands worlds or public and are not written.`,
  rootComment: `The Iron Tomb (world ${W}; activities 395 and 396 and the activities that name the same world). The root starts nothing of its own: it declares the nine phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export. ${NO_CAPTURE("each phase's name says where it is and what it asks (the tanker, the fortress, then the tomb: find the elevator, enter the elevator, enter the chamber, the boss, the escape, the end), and the mission's own bundles are served in one slice set each")}. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: fortress is slice set 48 and tomb 152; the names of slice sets 40 and 136 were not found, so a phase there is in the region's hash: 0x93f6c89d and 0xb1ccc4a0). A phase's region is the slice set the bundle of its objectives is served in (inferred). The world's table has other slice sets whose bundles are shared with other worlds; they are not part of the script.`,
  sliceNote: "# slices: inferred from the row names (no capture); test targets, not constants",
  phases: [
    {
      name: "mission_mutt_tanker_goto_phase",
      region: COAST_REGION,
      short: "go to the tanker (the start)",
      comment: `the start (inferred from its name), so once the party is ready the activity goes live here. One objective, mutt_tanker_goto_generic_objective (no trigger of its own): done when the phase's tanker trigger (mutt_tanker_goto_trigger, bound to its volume) has fired (inferred from the names; trigger firing is never on the wire, so in game this wait would stall if the trigger never fires). The coast bundle (${COAST}, slice 40) places its two squads as the objective starts (ours).`,
      objectives: ["mutt_tanker_goto_generic_objective"],
      decls: [["trigger_volume", "mutt_tanker_goto_volume"], ["player_trigger", "mutt_tanker_goto_trigger"]],
      encs: [COAST],
      body: `${READY}
mutt_tanker_goto_generic_objective.announce()
${COAST}.begin_coast()
sleep_until(mutt_tanker_goto_trigger.is_triggered())
mutt_tanker_goto_generic_objective.finish()`,
    },
    {
      name: "mission_mutt_tanker_interact_phase",
      region: SHIP_REGION,
      short: "destroy the tanker",
      comment: `the tanker. One objective, mutt_tanker_destroy_generic_objective (no trigger of its own): done once the ship's squads are dead (inferred from the names). The ship bundle (${SHIP}, slice 136) places the two tanker objects and its squads in three steps by the names (the exterior, the halls and the engines), each once the one before is dead (ours). The phase's objective volume, the ship doors, the terminals' carry objects and the cable object are not written.`,
      objectives: ["mutt_tanker_destroy_generic_objective"],
      encs: [SHIP],
      body: `mutt_tanker_destroy_generic_objective.announce()
${SHIP}.begin_ship()
sleep_until(${SHIP}.ship_cleared())
mutt_tanker_destroy_generic_objective.finish()`,
    },
    {
      name: "mission_mutt_fortress_goto_phase",
      region: "fortress",
      short: "go to the fortress, through the thunderdome",
      comment: `the fortress. One objective, mutt_fortress_goto_generic_objective (no trigger of its own): done when the phase's fortress trigger (mutt_fortress_goto_trigger, which has no volume of its own: it is bound to the phase's fortress location) has fired (inferred; in game this wait would stall if the trigger never fires). The fortress bundle (${FORTRESS}, slice 48), the pit bundle (${PIT}, slice 64) and the thunderdome bundle (${DOME}, slice 144) place their squads as it starts, in that order, on their own threads, not waited on (ours: which phase they belong to is inferred from their names, the pit's and the thunderdome's from the walk the phase's name asks).`,
      objectives: ["mutt_fortress_goto_generic_objective"],
      decls: [["location", "fortress"], ["player_trigger", "mutt_fortress_goto_trigger"]],
      userImport: ["mutt_fortress_goto_trigger.import_only_bind(fortress)"],
      encs: [FORTRESS, PIT, DOME],
      body: `mutt_fortress_goto_generic_objective.announce()
${FORTRESS}.begin_fortress()
${PIT}.begin_pit()
${DOME}.begin_dome()
sleep_until(mutt_fortress_goto_trigger.is_triggered())
mutt_fortress_goto_generic_objective.finish()`,
    },
    {
      name: "mission_mutt_tomb_find_elevator_phase",
      region: "tomb",
      short: "find the elevator",
      comment: `the way to the elevator. Two objectives in the order of their names (ours): mutt_tomb_goto_generic_objective (done once the tomb's duct squads, the dropdown, mid-level, defence and anchor squads, are dead; inferred) and mutt_tomb_find_elev_interact_objective (an interaction; what completes it is not known: an open value of ours). The tomb bundle (${TOMB}, slice 152) places the duct squads as the first starts. The phase's monitor ghost link is not written.`,
      objectives: ["mutt_tomb_goto_generic_objective", "mutt_tomb_find_elev_interact_objective"],
      encs: [TOMB],
      body: `mutt_tomb_goto_generic_objective.announce()
${TOMB}.begin_hvac()
sleep_until(${TOMB}.hvac_cleared())
mutt_tomb_goto_generic_objective.finish()
mutt_tomb_find_elev_interact_objective.announce()
sleep(10)  # open value: ours, nothing observed says what completes the interaction
mutt_tomb_find_elev_interact_objective.finish()`,
    },
    {
      name: "mission_mutt_tomb_enter_elevator_phase",
      region: "tomb",
      short: "enter the elevator",
      comment: `the elevator. One objective, mutt_tomb_enter_elevator_trigger_objective (a volume with its own trigger): done when its trigger has fired (inferred; in game this wait would stall if the trigger never fires). The tomb bundle places the elevator squads (the dummies, the left, right and anchor squads and the two back reinforcements) as it starts (ours: not waited on).`,
      objectives: ["mutt_tomb_enter_elevator_trigger_objective"],
      encs: [TOMB],
      body: `mutt_tomb_enter_elevator_trigger_objective.announce()
${TOMB}.begin_elevator()
sleep_until(mutt_tomb_enter_elevator_trigger_objective.reached())
mutt_tomb_enter_elevator_trigger_objective.finish()`,
    },
    {
      name: "mission_mutt_tomb_enter_chamber_phase",
      region: "tomb",
      short: "enter the chamber, find the button",
      comment: `the chamber. Two objectives in the order of their names (ours): mutt_tomb_enter_chamber_trigger_objective (a volume with its own trigger; done when it has fired, inferred; in game this wait would stall if the trigger never fires) and mutt_tomb_find_button_objective (no trigger of its own; done once the chamber's squads are dead, inferred). The tomb bundle places the chamber's front squads as the first starts and the interior, bridge and door squads as the second starts (ours).`,
      objectives: ["mutt_tomb_enter_chamber_trigger_objective", "mutt_tomb_find_button_objective"],
      encs: [TOMB],
      body: `mutt_tomb_enter_chamber_trigger_objective.announce()
${TOMB}.begin_chamber_front()
sleep_until(mutt_tomb_enter_chamber_trigger_objective.reached())
mutt_tomb_enter_chamber_trigger_objective.finish()
mutt_tomb_find_button_objective.announce()
${TOMB}.begin_chamber()
sleep_until(${TOMB}.chamber_cleared())
mutt_tomb_find_button_objective.finish()`,
    },
    {
      name: "mission_mutt_tomb_boss_phase",
      region: "tomb",
      short: "the button, the axe, the Iron Lords",
      comment: `the boss. Three objectives in the order of their names (ours): mutt_tomb_press_button_objective (what completes it is not known: an open value of ours), mutt_tomb_pick_up_axe_objective (the four axe artifact objects are created with it; what completes it is an open value of ours) and mutt_tomb_boss_generic_objective (done once the three Iron Lord squads and the three waves of adds, one wave after the other, each once the one before is dead, are dead; inferred from the names). The phase's replicator ghost link is not written.`,
      objectives: ["mutt_tomb_press_button_objective", "mutt_tomb_pick_up_axe_objective", "mutt_tomb_boss_generic_objective"],
      encs: [TOMB],
      body: `mutt_tomb_press_button_objective.announce()
sleep(10)  # open value: ours, nothing observed says what completes the button
mutt_tomb_press_button_objective.finish()
mutt_tomb_pick_up_axe_objective.announce()
${TOMB}.arm_axes()
sleep(10)  # open value: ours, nothing observed says what completes the pick-up of the axe
mutt_tomb_pick_up_axe_objective.finish()
mutt_tomb_boss_generic_objective.announce()
${TOMB}.begin_boss()
sleep_until(${TOMB}.boss_cleared())
mutt_tomb_boss_generic_objective.finish()`,
    },
    {
      name: "mission_mutt_tomb_escape_phase",
      region: "tomb",
      short: "start the destruct, escape",
      comment: `the escape. Two objectives in the order of their names (ours): mutt_tomb_start_destruct_objective (what completes it is not known: an open value of ours) and mutt_tomb_escape_objective (done once the escape squads, the two initial squads and the five escape infantry squads, are dead; ours). The tomb bundle places them as the second starts. The phase's door-close and tomb-escape monitors and volumes are not written.`,
      objectives: ["mutt_tomb_start_destruct_objective", "mutt_tomb_escape_objective"],
      encs: [TOMB],
      body: `mutt_tomb_start_destruct_objective.announce()
sleep(10)  # open value: ours, nothing observed says what completes the destruct start
mutt_tomb_start_destruct_objective.finish()
mutt_tomb_escape_objective.announce()
${TOMB}.begin_escape()
sleep_until(${TOMB}.escape_cleared())
mutt_tomb_escape_objective.finish()`,
    },
    {
      name: "mission_mutt_tomb_end_phase",
      region: "tomb",
      short: "the end (inferred last)",
      outro: true,
      comment: `the end of the mission (inferred last: its name says end). The phase holds only a cinematic, black_screen_cinematic. The activity is completed as the phase starts and the cinematic then plays (the order the earlier outro phases use; ours), and the lifetime ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder). What the cinematic shows is not written.`,
      objectives: [],
      decls: [["cinematic", "black_screen_cinematic"]],
      body: `set_activity_complete()
black_screen_cinematic.start()
sleep_until(black_screen_cinematic.is_done())`,
    },
  ],
  encounters: [
    {
      bundle: COAST,
      id: 0x71eb65ee,
      header: `The coast: the bundle 0x71eb65ee (slice set 40; no name found for it). Written: its two squads (a front and a back infantry squad). Not written: the coast objective.`,
      body(e) {
        return sections(e, { coast: [{ p: ["coast_front_inf01_squad", "coast_back_inf01_squad"] }] });
      },
    },
    {
      bundle: SHIP,
      id: 0x5ea85051,
      header: `The ship: the bundle 0x5ea85051 (slice set 136; no name found for it). Written: its 16 squads (the exterior ground, sniper, ship infantry and anchor squads; the halls' two squads; the engines' front, mid, anchor, shank, crawler and swinger squads), in three steps by the names, and its two tanker objects (mutt_tanker_destroy_object[0] and [1]). Not written: the ship doors, the terminals' holder, carry, receptacle and interact objects, the cable object, the three triggers and the three objectives: nothing says what places them.`,
      body(e) {
        e.bools.push("ship_done = false");
        e.obj("mutt_tanker_destroy_object");
        const st = (list) => list.map((s) => `    ${e.P(...s)}\n    sleep_until(${e.D(...s)})`).join("\n");
        return `def begin_ship():
    sc_ship.wake()

script sc_ship():
    for o in mutt_tanker_destroy_object:
        o.create()
${st([[/^exterior_/], [/^halls_/], [/^engines_/]])}
    ship_done = true

def ship_cleared():
    return ship_done`;
      },
    },
    {
      bundle: FORTRESS,
      id: 0x87934d52,
      header: `The fortress: the bundle 0x87934d52 (slice set 48; no name found for it). Written: its 12 squads (the outside infantry and pike squads, the thunderdome entrance squads, the three fleeing and the waiting dropship squads and the entrance sniper), in the order of the names, one after the other, not waited on. Not written: the cable object, the two objectives and the three triggers (the explosion and music triggers): nothing says what places them.`,
      body(e) {
        return sections(e, { fortress: [{ p: [/^outside_/] }, { p: [/^thunderdome_entrance_/] }, { p: [/^fleeing_dropship/, "waiting_dropship01_squad"] }, { p: ["entrance_sniper01_squad"] }] });
      },
    },
    {
      bundle: PIT,
      id: 0xe1dfab35,
      header: `The pit: the bundle 0xe1dfab35 (slice set 64; no name found for it). Written: its four squads (the pit captain, infantry and two Vandal drop squads) and its alert trigger is not written (its volume carries another name). Not written: the grotto objective.`,
      body(e) {
        return sections(e, { pit: [{ p: ["pit_inf01_squad", "pit_captain01_squad"] }, { p: ["pit_vandal_drop01_squad", "pit_vandal_drop02_squad"] }] });
      },
    },
    {
      bundle: DOME,
      id: 0xd13d9c8f,
      header: `The thunderdome: the bundle 0xd13d9c8f (slice set 144; no name found for it). Written: its four squads (the top infantry squad, the two bowl infantry squads and the bowl anchor). Not written: the two spawn triggers and the interior objective.`,
      body(e) {
        return sections(e, { dome: [{ p: ["thunderdome_int_top_inf01_squad"] }, { p: ["thunderdome_int_bowl_inf01_squad", "thunderdome_int_bowl_inf02_squad", "thunderdome_int_bowl_anchor01_squad"] }] });
      },
    },
    {
      bundle: TOMB,
      id: 0xeff29b22,
      header: `The tomb: the bundle 0xeff29b22 (slice set 152; no name found for it). Written: its 46 squads, in the groups the phases place (the duct squads, the elevator squads, the chamber squads, the three Iron Lord squads, the three waves of adds and the escape squads, among them the array of five escape infantry squads), in the order of the names, and the four axe artifact objects. Which phase each group belongs to and that the groups are waited on are ours. Not written: the doors, the signal flare, the urns, the Siva objects, the lights, the console screen and the escape audio, the seven triggers and the six objectives: nothing says what places them.`,
      body(e) {
        for (const o of ["axe_artifact_object", "axe_artifact2_object", "axe_artifact3_object", "axe_artifact4_object"]) e.obj(o);
        e.bools.push("hvac_done = false", "chamber_done = false", "boss_done = false", "escape_done = false");
        const st = (list) => list.map((s) => `    ${e.P(...s)}\n    sleep_until(${e.D(...s)})`).join("\n");
        return `def arm_axes():
    axe_artifact_object.create()
    axe_artifact2_object.create()
    axe_artifact3_object.create()
    axe_artifact4_object.create()

def begin_hvac():
    sc_hvac.wake()

script sc_hvac():
${st([[/^hvac_/]])}
    hvac_done = true

def hvac_cleared():
    return hvac_done

def begin_elevator():
    sc_elevator.wake()

script sc_elevator():
    ${e.P(/^elevator_/)}

def begin_chamber_front():
    sc_chamber_front.wake()

script sc_chamber_front():
    ${e.P(/^chamber_front_/)}

def begin_chamber():
    sc_chamber.wake()

script sc_chamber():
${st([[/^chamber_interior_/, /^chamber_bridge_/, /^chamber_door_/]])}
    chamber_done = true

def chamber_cleared():
    return chamber_done

def begin_boss():
    sc_boss.wake()

script sc_boss():
${st([["tomb_iron_lord1_squad", "tomb_iron_lord2_squad", "tomb_iron_lord3_squad"], [/^tomb_wave1_/], [/^tomb_wave2_/], [/^tomb_wave3_/]])}
    boss_done = true

def boss_cleared():
    return boss_done

def begin_escape():
    sc_escape.wake()

script sc_escape():
${st([["escape_initial01_squad", "escape_initial02_squad"], ["escape_inf_squad"]])}
    escape_done = true

def escape_cleared():
    return escape_done`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("mutt.mjs")) console.log(JSON.stringify(buildBatch10(spec)));

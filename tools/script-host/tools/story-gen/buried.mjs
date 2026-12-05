// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY, build } from "../strike-gen/build.mjs";
import { INTERACT_CLASS } from "./common.mjs";

export const W = "act_mars_m03_penthouse";
const AT = "enc_atrium_m03";
const PH = "enc_penthouse_m03";

export const spec = {
  world: W,
  phaseBundle: W,
  start: ["plains", "phase_m03_downtown_goto"],
  pad: 32,
  extraClasses: [[`${W}_interact`, INTERACT_CLASS(W, "Used by the penthouse's close interaction.")]],
  encountersComment: `The encounters are the mission's own bundles, each in the file named for its bundle (the FNV-1 of the file name is the bundle's group id; the names were recovered by hashing candidates against the export's group ids, see the README).`,
  rootComment: `The Buried City (world ${W}; activity 198 and the activities that name the same world). The root starts nothing of its own: it declares the eight phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export; the start slice, the objective order and the slice sequence come from the live capture (Xbox 360, build 51539) of this same world (provenance label capture); every phase row carries an objective in the capture's order, the last one (phase_m03_penthouse_close) ends the mission by our choice; the flow inside a phase is read from row names and is ours or inferred wherever it says so. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences, its cinematics and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: plains is slice set 144, downtown 48, atrium 0, penthouse 136). The live capture (Xbox 360, build 51539; label capture) shows the party start in slice 144 (agreeing with the activity table) and move 144, 48, then slice 0 for the atrium and office stretch (the capture reads 0; that this is the atrium is inferred from the region name matching slice set 0 and the encounter bundle ${AT} being in it) and 136. A phase's region here is the slice its own name carries, the first phase the start slice. The capture is of one run: it gives the order and the slices, not timings, and no timing is taken from it.`,
  sliceNote: "# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants",
  phases: [
    {
      name: "phase_m03_downtown_goto",
      region: "plains",
      short: "go to downtown",
      comment: `the walk out of the start slice; the first phase, so once the party is ready the activity goes live here. One objective whose trigger has no volume row and is bound to the phase's location row (downtown): done when the party enters downtown (slice 48).`,
      objectives: ["pf_objective_downtown_goto"],
      areas: { pf_objective_downtown_goto: "downtown" },
      decls: [["location", "downtown"]],
      body: `${READY}
pf_objective_downtown_goto.announce()
sleep_until(pf_objective_downtown_goto.reached())
pf_objective_downtown_goto.finish()`,
    },
    {
      name: "phase_m03_downtown",
      region: "downtown",
      short: "trigger, interact",
      comment: `downtown. Two objectives in the capture's order: trigger (a volume with its own trigger) and interact (the objective's phase-side object, row type 61, is not written and no interactable row is in the phase). What completes the interact objective is not observed: the 10 s wait is an open value, a placeholder of ours. The overlook trigger, volume and monitor (pt_downtown_overlook) are not written.`,
      objectives: ["pf_objective_downtown_trigger", "pf_objective_downtown_interact"],
      body: `pf_objective_downtown_trigger.announce()
sleep_until(pf_objective_downtown_trigger.reached())
pf_objective_downtown_trigger.finish()
pf_objective_downtown_interact.announce()
sleep(10)  # open value: ours, nothing observed says what completes the interact objective
pf_objective_downtown_interact.finish()`,
    },
    {
      name: "phase_m03_atrium_goto",
      region: "atrium",
      short: "go to the atrium",
      comment: `the walk to the atrium. One objective whose trigger has no volume row and is bound to the phase's location row (atrium): active in slice 48 and done when the party enters the atrium. The office squads of the encounter are placed meanwhile (ours).`,
      objectives: ["pf_objective_atrium_goto"],
      areas: { pf_objective_atrium_goto: "atrium" },
      decls: [["location", "atrium"]],
      encs: [AT],
      body: `${AT}.begin_office()
pf_objective_atrium_goto.announce()
sleep_until(pf_objective_atrium_goto.reached())
pf_objective_atrium_goto.finish()`,
    },
    {
      name: "phase_m03_atrium",
      region: "atrium",
      short: "the atrium",
      comment: `the atrium. One objective, trigger (a volume with its own trigger); the atrium's squads of the encounter are placed meanwhile (ours). The penthouse bubble monitor and the phase's location row (penthouse) are not written.`,
      objectives: ["pf_objective_atrium_trigger"],
      encs: [AT],
      body: `pf_objective_atrium_trigger.announce()
${AT}.begin_atrium()
sleep_until(pf_objective_atrium_trigger.reached())
pf_objective_atrium_trigger.finish()`,
    },
    {
      name: "phase_m03_penthouse_goto",
      region: "penthouse",
      short: "go to the penthouse",
      comment: `the walk to the penthouse. One objective whose trigger has no volume row and is bound to the phase's location row (penthouse): done when the party enters slice 136.`,
      objectives: ["pf_objective_penthouse_goto"],
      areas: { pf_objective_penthouse_goto: "penthouse" },
      decls: [["location", "penthouse"]],
      body: `pf_objective_penthouse_goto.announce()
sleep_until(pf_objective_penthouse_goto.reached())
pf_objective_penthouse_goto.finish()`,
    },
    {
      name: "phase_m03_penthouse",
      region: "penthouse",
      short: "the penthouse's rooms",
      comment: `the penthouse. One objective, trigger (a volume with its own trigger); the penthouse's first three rooms are placed meanwhile (ours).`,
      objectives: ["pf_objective_penthouse_trigger"],
      encs: [PH],
      body: `pf_objective_penthouse_trigger.announce()
${PH}.begin_rooms()
sleep_until(pf_objective_penthouse_trigger.reached())
pf_objective_penthouse_trigger.finish()`,
    },
    {
      name: "phase_m03_penthouse_darkness",
      region: "penthouse",
      short: "the last room, the major",
      comment: `the last room. One objective, generic: the room's three waves, then the major once the party is at the phase's major spawn volume (ours). The major's action point is not written.`,
      objectives: ["pf_objective_penthouse_generic"],
      trigs: ["pt_penthouse_major_spawn"],
      encs: [PH],
      body: `pf_objective_penthouse_generic.announce()
${PH}.begin_room3()
sleep_until(${PH}.waves_cleared())
sleep_until(pt_penthouse_major_spawn.is_triggered())
${PH}.begin_major()
sleep_until(${PH}.major_dead())
pf_objective_penthouse_generic.finish()`,
    },
    {
      name: "phase_m03_penthouse_close",
      region: "penthouse",
      short: "interact, the end",
      outro: true,
      comment: `the close. One objective, interact (the placement's object with its filter, an interaction: an object with an interactable bound to it). The capture shows the close touch the rows o_penthouse_ai_dummy, o_ghost_bottom_cage, o_ghost_top_cage and the interaction's object: what that does is not written. The mission then ends, by our choice (nothing observed says how the close ends it): the lifetime ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder).`,
      objectives: ["pf_objective_penthouse_interact"],
      instances: [[`${W}_interact`, "pf_placement_penthouse_interact"]],
      body: `pf_objective_penthouse_interact.announce()
pf_placement_penthouse_interact.arm()
sleep_until(pf_placement_penthouse_interact.used())
pf_objective_penthouse_interact.finish()
sleep(3)  # open value: ours
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: AT,
      header: `The office and atrium: the encounter of phase_m03_atrium_goto and phase_m03_atrium, in the bundle ${AT} (slice set 0). Six office Cabal squads, the atrium's lower Cabal and Vex squads (with the Vex clouds and a minotaur) and its upper Cabal squads (with a centurion). Authored from the row names; the order, and which squads come at which volume, are ours (the rows say neither). Not written: the dummy doors (objects), the squad groups (the rows list no children), the third office volume (pt_office_third), the atrium's landing, balcony and up volumes and the encounter's AI objectives.`,
      body(e) {
        e.bools.push("office_done = false", "atrium_done = false");
        e.trig("pt_office_entry", "pt_office_mid", "pt_office_exit", "pt_atrium_entry", "pt_atrium_mid");
        return `def begin_office():
    sc_office.wake()

script sc_office():
    sleep_until(pt_office_entry.is_triggered())
    ${e.F(/^sq_office_cabal_support[12]$/)}
    sleep_until(pt_office_mid.is_triggered())
    ${e.F(/^sq_office_cabal_support[34]$/)}
    sleep_until(pt_office_exit.is_triggered())
    ${e.F(/^sq_office_cabal_support[56]$/)}
    office_done = true

def begin_atrium():
    sc_atrium.wake()

script sc_atrium():
    sleep_until(pt_atrium_entry.is_triggered())
    ${e.F(/^sq_atrium_dn_cabal_/, /^sq_atrium_dn_vex_/)}
    sleep_until(pt_atrium_mid.is_triggered())
    ${e.F(/^sq_atrium_up_/)}
    atrium_done = true`;
      },
    },
    {
      bundle: PH,
      header: `The penthouse: the encounter of phase_m03_penthouse and phase_m03_penthouse_darkness, in the bundle ${PH} (slice set 136). Room 0 to 3: the first room's support, the second room's anchor and six supports, two supports of the third, and the last room's three waves with a major centurion. Authored from the row names; the order, and which squads come at which volume, are ours (the rows say neither). Not written: the courtyard door (object), the squad groups (the rows list no children), the second room's exit volume (pt_room2_exit) and the encounter's AI objectives.`,
      body(e) {
        e.bools.push("waves_done = false", "major_done = false");
        e.trig("pt_room0_entry", "pt_room1_entry", "pt_room1_mid", "pt_room2and3", "pt_room3_whole");
        e.member("sq_room3_wave3_major1__major_centurion");
        return `def begin_rooms():
    sc_rooms.wake()

script sc_rooms():
    sleep_until(pt_room0_entry.is_triggered())
    ${e.F(/^sq_room0_/)}
    sleep_until(pt_room1_entry.is_triggered())
    ${e.F("sq_room1_anchor1", /^sq_room1_support[1-3]$/)}
    sleep_until(pt_room1_mid.is_triggered())
    ${e.F(/^sq_room1_support[4-6]$/)}
    sleep_until(pt_room2and3.is_triggered())
    ${e.F(/^sq_room2_/)}

def begin_room3():
    sc_room3.wake()

script sc_room3():
    sleep_until(pt_room3_whole.is_triggered())
    ${e.F(/^sq_room3_wave1_/)}
    ${e.F(/^sq_room3_wave2_/)}
    ${e.F(/^sq_room3_wave3_support/)}
    waves_done = true

def waves_cleared():
    return waves_done

def begin_major():
    sc_major.wake()

script sc_major():
    ${e.P("sq_room3_wave3_major1")}
    wait_fall(sq_room3_wave3_major1__major_centurion)
    major_done = true

def major_dead():
    return major_done`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("buried.mjs")) console.log(JSON.stringify(build(spec)));

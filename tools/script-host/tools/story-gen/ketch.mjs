// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY, build } from "../strike-gen/build.mjs";

export const W = "act_venus_m06_ketch";
const DEN = "enc_thieves_den_m06";
const DOCK = "bundle_3a9ab084";
const KE = "enc_ketch_m06";
const START = "0x8E80D8BE"; // the region hash of slice set 24, a public slice whose name was not found

export const spec = {
  world: W,
  phaseBundle: W,
  start: [START, "phase_thieves_den_hunt_kell"],
  pad: 28,
  extraClasses: [],
  encountersComment: `The encounters are the mission's own bundles, each in the file named for its bundle (the FNV-1 of the file name is the bundle's group id; the names were recovered by hashing candidates against the export's group ids, see the README; the dock's bundle has no name found and its file is named for its group id).`,
  rootComment: `Scourge of Winter (world ${W}; activity 191 and the activities that name the same world). The root starts nothing of its own: it declares the five phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export; the start slice, the objective order and the slice sequence come from the live capture (Xbox 360, build 51539) of this same world (provenance label capture; another run agrees); the place of the last phase (phase_ketch_outro) is inferred; the flow inside a phase is read from row names and is ours or inferred wherever it says so. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences, its cinematics and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: thieves_den is slice set 184, dock 48, ketch 88; the public slice set 24 the mission starts in has no name found, so the script writes its region hash). The live capture (Xbox 360, build 51539; label capture) shows the party start in slice 24 (agreeing with the activity table) and move 24, 72 (a transit slice), 184, 48, 88. A phase's region here is the slice its own name or its last objective carries, the first phase the start slice: the first goto is active in 24 and done after the party enters 184, the dock goto is active in 184 and done on entering 48. The capture is of one run (another run agrees): it gives the order and the slices, not timings, and no timing is taken from it.`,
  sliceNote: "# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants",
  phases: [
    {
      name: "phase_thieves_den_hunt_kell",
      region: START,
      short: "go to the den, kill Kell",
      comment: `the thieves' den; the first phase, so once the party is ready the activity goes live here. Two objectives in the capture's order: goto the den (active in slice 24, done after the party enters 184; the phase has no trigger row for it, so the script takes the party's presence at the encounter's bottom volume as the arrival, ours) and kill Kell (the den's squads, ours; which squad is Kell is not in the rows, the major vandals' filter of_major_vandal is not written). The phase's kill volume and action point are not written.`,
      objectives: ["pf_goto_thieves_den", "pf_kill_kell"],
      encs: [DEN],
      body: `${READY}
pf_goto_thieves_den.announce()
sleep_until(${DEN}.arrived())
pf_goto_thieves_den.finish()
pf_kill_kell.announce()
${DEN}.begin_fight()
sleep_until(${DEN}.cleared())
pf_kill_kell.finish()`,
    },
    {
      name: "phase_ketch_infiltrate",
      region: "dock",
      short: "go to the dock, infiltrate the ketch",
      comment: `the dock and the ketch's hull. Two objectives in the capture's order: goto the dock (done by the phase's goto volume, active in slice 184 and done on entering 48) and infiltrate the ketch (the dock's squads, ours, then the party in the ketch's location row, slice 88: the phase's pt_ketch is bound to it). The door object (o_door) and the phase's action points are not written.`,
      objectives: ["pf_goto_dock", "pf_infiltrate_ketch"],
      decls: [["location", "ketch"], ["player_trigger", "pt_ketch"]],
      userImport: ["pt_ketch.import_only_bind(ketch)"],
      trigs: ["pt_goto_dock"],
      encs: [DOCK],
      body: `pf_goto_dock.announce()
sleep_until(pt_goto_dock.is_triggered())
pf_goto_dock.finish()
pf_infiltrate_ketch.announce()
${DOCK}.begin_fight()
sleep_until(${DOCK}.cleared())
sleep_until(pt_ketch.is_triggered())
pf_infiltrate_ketch.finish()`,
    },
    {
      name: "phase_ketch_goto_throne",
      region: "ketch",
      short: "go to the throne",
      comment: `the ketch's inside. One objective, goto the throne (the phase's goto volume; the equipment, hall and control squads of the encounter are placed meanwhile, ours). The phase's action point is not written.`,
      objectives: ["pf_goto_throne"],
      trigs: ["pt_goto_throne"],
      encs: [KE],
      body: `pf_goto_throne.announce()
${KE}.begin_approach()
sleep_until(pt_goto_throne.is_triggered())
pf_goto_throne.finish()`,
    },
    {
      name: "phase_ketch_kill_captain",
      region: "ketch",
      short: "kill the captain",
      comment: `the throne room. One objective, kill the captain (squad sq_throne_captain, member __captain, with the throne's squads and the captain's dregs, shanks and vandals, ours). The phase's door object, lock-door monitor, boss volumes, respawn volume and trigger group and action point are not written.`,
      objectives: ["pf_kill_captain"],
      encs: [KE],
      body: `pf_kill_captain.announce()
${KE}.begin_throne()
sleep_until(${KE}.captain_dead())
pf_kill_captain.finish()`,
    },
    {
      name: "phase_ketch_outro",
      region: "ketch",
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
      bundle: DEN,
      header: `The thieves' den: the encounter of phase_thieves_den_hunt_kell, in the bundle ${DEN} (slice set 184). The caldera entry squad, the den's bottom, ledge and top squads, the major vandals (rifle and blade), the vandal shanks and the ledge snipers. Authored from the row names; the order, and which squads come at which volume, are ours (the rows say neither). Not written: the candy objects (explosive), the squad groups (the rows list no children) and the encounter's AI objective.`,
      body(e) {
        e.bools.push("fight_done = false");
        e.trig("pt_bottom", "pt_top", "pt_vandals_advance");
        return `# The party's presence at the den's bottom volume (ours: the phase has no trigger of its own).
def arrived():
    return pt_bottom.is_triggered()

def begin_fight():
    sc_fight.wake()

script sc_fight():
    ${e.F("sq_caldera_ent01", /^sq_den_bottom/)}
    ${e.F(/^sq_den_ledge/, /^sq_ledge_sniper/, "sq_vandal_shank_support")}
    sleep_until(pt_vandals_advance.is_triggered())
    ${e.F(/^sq_major_vandals_/)}
    sleep_until(pt_top.is_triggered())
    ${e.F("sq_den_top01")}
    fight_done = true

def cleared():
    return fight_done`;
      },
    },
    {
      bundle: DOCK,
      id: 0x3a9ab084,
      header: `The dock: the encounter of phase_ketch_infiltrate, in the bundle 0x3a9ab084 (slice set 48; no name found for it). The den's entrance squad, the dock's four squads, anchor and snipers, the bridge's squads and snipers, the bay's squads, captain, vandals and snipers, and the skiff (with its pilot). Authored from the row names; the order, and which squads come at which volume, are ours (the rows say neither). Not written: the candy objects (dynamic and explosive), the firing areas, the skiff's control-point sets, the kill volumes, the squad groups (the rows list no children) and the encounter's AI objective.`,
      body(e) {
        e.bools.push("fight_done = false");
        e.trig("pt_dock01", "pt_dock02", "pt_dock03", "pt_bay01", "pt_skiff");
        return `def begin_fight():
    sc_fight.wake()

script sc_fight():
    ${e.F("sq_den_entrance")}
    sleep_until(pt_dock01.is_triggered())
    ${e.F(/^sq_dock0[12]$/, "sq_dock_sniper01")}
    sleep_until(pt_dock02.is_triggered())
    ${e.F(/^sq_dock0[34]$/, "sq_dock_anchor", "sq_dock_sniper02")}
    sleep_until(pt_dock03.is_triggered())
    ${e.F(/^sq_bridge/)}
    sleep_until(pt_bay01.is_triggered())
    ${e.F(/^sq_bay/)}
    sleep_until(pt_skiff.is_triggered())
    ${e.F("sq_skiff")}
    fight_done = true

def cleared():
    return fight_done`;
      },
    },
    {
      bundle: KE,
      header: `The ketch: the encounter of phase_ketch_goto_throne and phase_ketch_kill_captain, in the bundle ${KE} (slice set 88). The equipment, hall and control squads (the control room's anchor, servitor and two side squads), the throne's squads and the captain (squad sq_throne_captain, member __captain) with his dregs, shanks and vandals. Authored from the row names; the order, and which squads come at which volume, are ours (the rows say neither). Not written: the candy objects (explosive), the squad groups (the rows list no children), the spawn volumes (pt_spawn01, pt_spawn02) and the encounter's AI objective.`,
      body(e) {
        e.bools.push("throne_done = false");
        e.trig("pt_hall", "pt_right_mc", "pt_left_mc", "pt_front_throne", "pt_throne");
        e.member("sq_throne_captain__captain");
        return `def begin_approach():
    sc_approach.wake()

script sc_approach():
    ${e.F(/^sq_equipment/)}
    sleep_until(pt_hall.is_triggered())
    ${e.F(/^sq_hall_/, "sq_control_anchor", /^sq_control0/, "sq_control_servitor")}
    sleep_until(pt_right_mc.is_triggered())
    ${e.F("sq_control_right_mc")}
    sleep_until(pt_left_mc.is_triggered())
    ${e.F("sq_control_left_mc")}

def begin_throne():
    sc_throne.wake()

script sc_throne():
    sleep_until(pt_front_throne.is_triggered())
    ${e.F("sq_throne_front", "sq_throne_back")}
    sleep_until(pt_throne.is_triggered())
    ${e.P("sq_throne_captain", /^sq_captain_/)}
    wait_fall(sq_throne_captain__captain)
    sleep_until(${e.D(/^sq_captain_/)})
    throne_done = true

def captain_dead():
    return throne_done`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("ketch.mjs")) console.log(JSON.stringify(build(spec)));

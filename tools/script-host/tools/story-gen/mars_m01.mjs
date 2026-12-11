// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY, build } from "../strike-gen/build.mjs";
import { CUTSCENE_CLASS } from "./batch4_common.mjs";
import { HDR, comment } from "../strike-gen/lib.mjs";
import { INTERACT_CLASS } from "./common.mjs";

export const W = "act_mars_m01_valley";
const PL = "enc_plains_m01";
const CP = "enc_checkpoint_m01";
const VAL = "enc_valley_amb1";

// The squads of the plains bundle, in the order one run of the live capture shows them activate (sq_anchor_phalanx never changed in that run).
const BASE = ["sq_base_legionary_a", "sq_base_legionary_b", "sq_base_legionary_c", "sq_base_phalanx"];
const BACKUP = ["sq_backup_legionary_a", "sq_backup_legionary_b"];
const SAND = ["sq_dropship_sand", "sq_anchor_centurion", "sq_sand_legionary_a", "sq_sand_legionary_b", "sq_sand_legionary_c"];
// The checkpoint bundle's squads, in that order.
const ROAD = ["sq_road_front_legionary", "sq_road_front_phalanx", "sq_road_overlook_legionary", "sq_road_overlook_phalanx"];
const BUNKER = [["sq_bunker_legionary_a", "sq_bunker_legionary_b"], ["sq_bunker_legionary_c", "sq_bunker_legionary_d"], ["sq_bunker_phalanx"]];
const BOSS_ADDS = [
  ["sq_boss_phalanx_a", "sq_boss_phalanx_b", "sq_boss_phalanx_c"],
  ["sq_boss_psion_a", "sq_boss_psion_b", "sq_boss_psion_c"],
];

const GATE = `${HDR.trim()}
#
# es\\${W}\\${W}_gate.esu
#
${comment(`The valley's gate prefab as the bundle keeps it (row scp_specops_gate.o_sunken_warpgate): the warp gate that stands shut in the valley and opens by device position. The script places it shut and opens it later; the prefab's other objects (the cable, the overload sequence) are not written. Our name for the class.`)}

object o_sunken_warpgate

def place():
    o_sunken_warpgate.create()
    o_sunken_warpgate.set_device_position(0)

def open():
    o_sunken_warpgate.set_device_position(1)
`;

export const spec = {
  world: W,
  phaseBundle: W,
  start: ["plains", "phase_plains_cinematic"],
  pad: 28,
  extraClasses: [
    [`${W}_interact`, INTERACT_CLASS(W, "Used by the vent, control and console placements.")],
    [`${W}_gate`, GATE],
    [`${W}_cutscene`, CUTSCENE_CLASS(W).replace("es${world}${world}_cutscene.esu", "es\\" + W + "\\" + W + "_cutscene.esu")], // the shared class text names its own file with an unexpanded template; written out here
  ],
  encountersComment: `The encounters are the mission's own bundles, each in the file named for its bundle (the FNV-1 of the file name is the bundle's group id; the names were recovered by hashing candidates against the export's group ids, see the README). Which phase and objective a squad belongs to is ours; that one run of the live capture serves it, and in which order, is capture (see the README).`,
  rootComment: `Exclusion Zone (world ${W}; activity 196 and the activities that name the same world). The root starts nothing of its own: it declares the six phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export; the start slice, the objective order and the slice sequence come from one run of the live capture (Xbox 360, build 51539) of this same world (provenance label capture); the place of the first phase (phase_plains_cinematic) is inferred; the flow inside a phase is read from row names and is ours or inferred wherever it says so. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences, its cinematic playback and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: plains is slice sets 144 and 145 (one hash for both), cabal_checkpoint 24 and valley 208). One run of the live capture (Xbox 360, build 51539; label capture) shows the party start in slice 145 and move 144, 8, 24, 208. A phase's region here is the slice its first objective is served in in that run. The capture is of one run: it gives the order and the slices, not timings, and no timing is taken from it.`,
  sliceNote: "# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants",
  phases: [
    {
      name: "phase_plains_cinematic",
      region: "plains",
      short: "the opening cutscene (inferred first)",
      comment: `the start, so once the party is ready the activity goes live here. Inferred: the phase row holds one cutscene (sp_cinematic_bookend) and no objective, and one run of the live capture never shows type-60 rows or cinematic state; it is placed first because the first objective of that run belongs to the next phase. The cutscene plays for the party and the phase ends when it is done (a player watching or skipping it). What it shows is not written.`,
      objectives: [],
      instances: [[`${W}_cutscene`, "sp_cinematic_bookend"]],
      body: `${READY}
sp_cinematic_bookend.play()
sleep_until(sp_cinematic_bookend.done())`,
    },
    {
      name: "phase_plains_intro",
      region: "plains",
      short: "the vent, the control",
      comment: `the plains. Two objectives in the order one run of the live capture shows them, both served in slice 144: the vent and the control (neither has a trigger of its own; each has a placement, sp_placement_vent and sp_placement_control, an object with its filter in the plains bundle). The phase's triggers (pt_dunes, pt_control, pt_control_near, each with its volume) are read from the names (ours): the party reaching the dunes is what starts the plains' squads, and the party near the control is what places the control's object; pt_control is declared and not waited on. Each placement is placed as its objective starts and the objective is done once a player has used it (ours). What using them does in the world is not written.`,
      objectives: ["sp_objective_vent", "sp_objective_control"],
      trigs: ["pt_dunes", "pt_control", "pt_control_near"],
      encs: [PL],
      body: `${PL}.place_garage()
sp_objective_vent.announce()
sleep_until(pt_dunes.is_triggered())
${PL}.begin_plains()
${PL}.arm_vent()
sleep_until(${PL}.vent_used())
sp_objective_vent.finish()
sp_objective_control.announce()
sleep_until(pt_control_near.is_triggered())
${PL}.arm_control()
${PL}.begin_garage_control()
sleep_until(${PL}.garage_opened())
sp_objective_control.finish()`,
    },
    {
      name: "phase_plains_base",
      region: "plains",
      short: "kill the base",
      comment: `the base, slice 144. One objective, kill (no trigger): one run of the live capture shows it served after the control. It is done once every squad of the plains bundle that run shows activate is dead (ours: what the objective counts is not written; the squads are placed by the intro phase, in the order that run shows).`,
      objectives: ["sp_objective_kill"],
      encs: [PL],
      body: `sp_objective_kill.announce()
sleep_until(${PL}.plains_cleared())
sp_objective_kill.finish()`,
    },
    {
      name: "phase_checkpoint",
      region: "plains",
      short: "goto the checkpoint, the console",
      comment: `the way to the Cabal checkpoint and the console. Two objectives in the order one run of the live capture shows them: goto (a volume with its own trigger; served in slices 144 and then 24) and the console (served in 24; its placement sp_placement_console is an object with its filter in the checkpoint bundle). The road, overlook and bunker squads of ${CP} (served on the entry to 24, in that order, behind the triggers pt_road, pt_front and pt_bunker; which trigger starts which group is read from the names, ours) are placed as the console objective starts; it is done once a player has used the placement (ours). The music trigger (pt_checkpoint_music_start) is a row of the phase bundle outside every phase and is not written.`,
      objectives: ["sp_objective_goto", "sp_objective_console"],
      encs: [CP],
      body: `sp_objective_goto.announce()
sleep_until(sp_objective_goto.reached())
sp_objective_goto.finish()
sp_objective_console.announce()
${CP}.begin_road()
${CP}.arm_console()
sleep_until(${CP}.console_used())
sp_objective_console.finish()`,
    },
    {
      name: "phase_checkpoint_boss",
      region: "cabal_checkpoint",
      short: "the boss, the loot",
      comment: `the checkpoint's boss, slice 24. One objective, loot (no trigger): the boss part of ${CP} is placed as it starts, in the order one run of the live capture shows it (the dropship, the phalanxes, the psions, the boss, the two legionaries), and the objective is done once the boss is dead (ours). The loot row and the squad binding of the objective are not written; what the loot is, is not observed.`,
      objectives: ["sp_objective_loot"],
      encs: [CP],
      body: `sp_objective_loot.announce()
${CP}.begin_boss()
sleep_until(${CP}.boss_cleared())
sp_objective_loot.finish()`,
    },
    {
      name: "phase_valley",
      region: "cabal_checkpoint",
      short: "the monitor (the end)",
      outro: true,
      comment: `the valley and the end of the mission. One objective, the monitor (no trigger of its own): one run of the live capture shows it served in slices 24 and then 208, after which the activity completes. The phase's own trigger (pt_overlook_near, volume tv_overlook_near) is the party near the overlook (ours, read from the names); what completes the objective is not observed: the 10 s wait after it is an open value, a placeholder of ours. The phase then waits a short time and completes the activity. The lifetime then ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder).`,
      objectives: ["sp_objective_monitor"],
      trigs: ["pt_overlook_near"],
      encs: [VAL],
      body: `sp_objective_monitor.announce()
${VAL}.place_warpgate()
sleep_until(pt_overlook_near.is_triggered())
${VAL}.open_warpgate()
sleep(10)  # open value: ours, nothing observed says what the monitor needs
sp_objective_monitor.finish()
sleep(3)  # open value: ours
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: PL,
      header: `The plains: the bundle ${PL} (slice set 144). Written: the squads one run of the live capture shows activate, in that order (the base dropship; the base's legionaries and phalanx; the backup legionaries; the sand dropship, the anchor centurion and the sand legionaries), the three triggers (pt_plains, pt_base_mid, pt_door, each behind a volume; pt_plains is read as watching tv_base, ours: it has no volume of its own name) and the vent and control placements. sq_anchor_phalanx never changed in that run and is not placed. The pilots, firing areas, squad groups, objects, sequences and nav points are not written. Which trigger starts which group is read from the names (ours). Written besides (the 56578 reference script's values, order and timing): the garage door and lights (created shut as the intro phase starts, device position 1 once the control has been used and its cage has been raised), the garage control (created 6 s after the control objective starts, position 1 14 s later) and the cage (created with it, position 1 3 s after).`,
      extraDecls: [`${W}_interact sp_placement_vent`, `${W}_interact sp_placement_control`],
      body(e) {
        e.bools.push("plains_done = false", "garage_done = false");
        e.obj("o_door", "o_lights", "o_garage_holo_control", "o_sparrow_terminal_cage");
        e.trig("pt_plains:tv_base", "pt_base_mid", "pt_door");
        const all = [...BASE, ...BACKUP, ...SAND, "sq_dropship_base"];
        return `def begin_plains():
    sc_plains.wake()

# The squads in the order one run of the live capture shows them activate; the triggers are read from the names (ours).
script sc_plains():
    ${e.P("sq_dropship_base")}
    sleep_until(pt_plains.is_triggered())
    ${e.P(...BASE)}
    sleep_until(pt_base_mid.is_triggered())
    ${e.P(...BACKUP)}
    sleep_until(pt_door.is_triggered())
    ${e.P(...SAND)}
    sleep_until(${e.D(...all)})
    plains_done = true

def plains_cleared():
    return plains_done

# the garage's door and lights stand shut from the start (the 56578 reference script creates them at startup)
def place_garage():
    o_door.create()
    o_lights.create()

def begin_garage_control():
    sc_garage_control.wake()

# the garage control and its cage, then the door and the lights. The values, the order and the 6, 14 and 3 s are the 56578 reference script's; the
# reference then waits for the cage to be destroyed before it opens the door, which nothing here does, so the door opens once the control placement has
# been used (ours: the party cannot go on without it)
script sc_garage_control():
    sleep(6)
    o_garage_holo_control.create()
    sleep(14)
    o_sparrow_terminal_cage.create()
    o_garage_holo_control.set_device_position(1)
    sleep(3)
    o_sparrow_terminal_cage.set_device_position(1)
    sleep_until(sp_placement_control.used())
    o_door.set_device_position(1)
    o_lights.set_device_position(1)
    garage_done = true

def garage_opened():
    return garage_done

def arm_vent():
    sp_placement_vent.arm()

def vent_used():
    return sp_placement_vent.used()

def arm_control():
    sp_placement_control.arm()

def control_used():
    return sp_placement_control.used()`;
      },
    },
    {
      bundle: CP,
      header: `The Cabal checkpoint: the bundle ${CP} (slice set 24). Written: the road, overlook and bunker squads in the order one run of the live capture shows them activate, behind pt_road, pt_front and pt_bunker (read from the names, ours); the boss part (the dropship, three phalanxes, three psions, the boss and two legionaries, in that order); and the console placement. Not written: the boss's member, the ghost cage, the dynamic objects, the squad groups, the firing areas, the sequence, the nav point and the location.`,
      extraDecls: [`${W}_interact sp_placement_console`],
      body(e) {
        e.bools.push("boss_done = false");
        e.obj("o_checkpoint_ghost_cage");
        e.trig("pt_road", "pt_front", "pt_bunker");
        return `def begin_road():
    sc_checkpoint_road.wake()

# The groups in the order one run of the live capture shows them activate; the triggers are read from the names (ours).
script sc_checkpoint_road():
    sleep_until(pt_road.is_triggered())
    ${e.P(...ROAD.slice(0, 2))}
    sleep_until(pt_front.is_triggered())
    ${e.P(...ROAD.slice(2))}
    sleep_until(pt_bunker.is_triggered())
    ${e.P(...BUNKER[0])}
    ${e.P(...BUNKER[1])}
    ${e.P(...BUNKER[2])}

def arm_console():
    sp_placement_console.arm()

def console_used():
    return sp_placement_console.used()

def begin_boss():
    sc_ghost_cage.wake()
    sc_boss.wake()

# the Ghost's cage: created 11 s after the console is used, device position 1 4 s after that (the 56578 reference script's timing; the reference
# then waits for the cage to be destroyed, which nothing here does)
script sc_ghost_cage():
    sleep(11)
    o_checkpoint_ghost_cage.create()
    sleep(4)
    o_checkpoint_ghost_cage.set_device_position(1)

script sc_boss():
    ${e.P("sq_dropship_boss")}
    ${e.P(...BOSS_ADDS[0])}
    ${e.P(...BOSS_ADDS[1])}
    ${e.P("sq_boss")}
    ${e.P("sq_boss_legionary_a", "sq_boss_legionary_b")}
    sleep_until(${e.D("sq_boss")})
    boss_done = true

def boss_cleared():
    return boss_done`;
      },
    },
    {
      bundle: VAL,
      header: `The valley: the bundle ${VAL} (slice set 208; an ambient bundle of the world, shared with the free-roam valley). Written: the sunken warp gate of the gate prefab (scp_specops_gate.o_sunken_warpgate), created shut as the last phase starts and opened once the party is near the overlook (ours: the 56578 reference script opens it 2.5 s after the Vex squad at the gate is dead, and the squads of this bundle are not written). Not written: the strike squads, the beacons, the cable, the taken base, the monitor placement and the rest of the ambient rows.`,
      extraDecls: [`${W}_gate scp_specops_gate`],
      body() {
        return `def place_warpgate():
    scp_specops_gate.place()

def open_warpgate():
    scp_specops_gate.open()`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("mars_m01.mjs")) console.log(JSON.stringify(build(spec)));

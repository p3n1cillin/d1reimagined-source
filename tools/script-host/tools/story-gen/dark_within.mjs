// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY, build } from "../strike-gen/build.mjs";
import { INTERACT_CLASS } from "./common.mjs";

export const W = "act_cosmo_m1_dome_a";
const P0 = "cosmo_m1_phase00_dome_a";
const P1 = "cosmo_m1_phase01_dome_a";
const PE = "cosmo_m1_phase_end";
const HIVE = "enc_dome_a_m1";
// No name was found for the two road bundles: each is a file named for its group id (ours).
const TANK = "bundle_51f665ba";
const ROAD = "bundle_6071a5f0";
// The sequence bundle (group id 0x8bd80dbe; the reference's file for it has no known name): the Ghost's lines and the music.
const LINES = "bundle_8bd80dbe";

export const spec = {
  world: W,
  phaseBundle: W,
  start: ["delta_s", P0],
  pad: 28,
  extraClasses: [[`${W}_interact`, INTERACT_CLASS(W, "Used by the basement placement (obj_placement_m1_o1b).")]],
  encountersComment: `The encounters are the mission's own bundles. One has a name (the FNV-1 of the file name is the bundle's group id; the name was recovered by hashing candidates against the export's group ids, see the README); the two road bundles have none and are files named for their group id. The sequence bundle (0x8bd80dbe, no name found) is written: the Ghost's lines and the music intro the reference starts when the party is ready.`,
  rootComment: `The Dark Within (world ${W}; activity 168 and the activities that name the same world). The root starts nothing of its own: it declares the three phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export; the start slice, the objective order and the slice sequence come from one run of the live capture (Xbox 360, build 51539) of this same world (provenance label capture); the place of the last phase (${PE}) is inferred; the flow inside a phase is read from row names and is ours or inferred wherever it says so. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's Ghost lines the reference starts when the party is ready or from its mission file are written (the sequence bundle); its music cues, the lines it starts from point triggers, its cinematics and checkpoints are not.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: delta_n is slice set 48, delta_s 56, dome_a 64). One run of the live capture (Xbox 360, build 51539; label capture) shows the party start in slice 56 (the activity table's start; its private start, 8, is never seen in that run) and move 56, 48, 64. The first phase plays in the start slice, the later ones in dome_a (64), the slice their names carry; the first objective is announced in 56 and again on entering 64. The capture is of one run: it gives the order and the slices, not timings, and no timing is taken from it.`,
  sliceNote: "# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants",
  phases: [
    {
      name: P0,
      region: "delta_s",
      short: "the dome, the basement (the start)",
      comment: `the start, so once the party is ready the activity goes live here. Three objectives in the order one run of the live capture shows them: obj_m1_o1a (a volume with its own trigger, active in the start slice 56 and announced again on entering 64; that its trigger is done when the party is in the volume is inferred from the row names), obj_m1_o1b (no trigger of its own; the basement's placement, an object with an interactable, and the basement squads belong to it, ours: the capture shows the squads of the Hive bundle served once slice 64 is entered, not which objective they belong to) and obj_m1_o1c (a volume with its own trigger). The tank and road bundles are served by the capture from the start until slice 64 is entered; the script places their squads as the first objective starts (ours; whether they must die is not observed). The phase's monitor pm_dome_a is declared. The Ghost's lines follow the 56578 reference script's order and timing: five lines start when the party is ready (the sequence bundle), the first of the mission 1.5 s plus 1.3 s after that (seq_d_o1_s015), the line that sends the player to the door (seq_d_o2_s02) as the first objective is reached, the scan line (seq_d_o2_s03) once that one is done (waiting at most 30 s, the reference script's timeout), three of the early lines stop 5 s after the first objective ends, and the line on reaching the basement (seq_d_o3_s012) as the third is reached. Trigger firing is never on the wire: what completes obj_m1_o1b is ours (the placement's use).`,
      objectives: ["obj_m1_o1a", "obj_m1_o1b", "obj_m1_o1c"],
      monitors: ["pm_dome_a"],
      decls: [["location", "dome_a"]],
      encs: [TANK, ROAD, HIVE, LINES],
      body: `${READY}
${LINES}.begin_lines()
sleep(1.5)  # the 56578 reference script's timing: the first line and the first objective start after it
${LINES}.first_line()
obj_m1_o1a.announce()
${TANK}.place_tank()
${ROAD}.place_road()
sleep_until(obj_m1_o1a.reached())
${LINES}.door_line()
obj_m1_o1a.finish()
sleep(5)  # the 56578 reference script's timing
${LINES}.stop_early_lines()
obj_m1_o1b.announce()
${HIVE}.begin_basement()
sleep_until(${HIVE}.placement_used())
obj_m1_o1b.finish()
obj_m1_o1c.announce()
sleep_until(obj_m1_o1c.reached())
${LINES}.basement_line()
obj_m1_o1c.finish()`,
    },
    {
      name: P1,
      region: "dome_a",
      short: "the upper dome",
      comment: `the upper dome. One objective, obj_m1_o2 (no trigger of its own; the phase's volume tv_obj_m1_o2 and its action point ap_o2_fallback are not written): the upper Hive squads of the encounter bundle are placed, in the order one run of the live capture serves them, and the objective is done shortly after the Hive wizard (sq_hive_upper_wizard01) has appeared and then died, not once every upper squad is dead. That is the original mission script's flow, as order and value: the wait for the wizard to stand and then fall, 0.8 s, then the objective ends. The original's ending also stops three of the mission's lines and music cues; this script does not.`,
      objectives: ["obj_m1_o2"],
      encs: [HIVE],
      body: `obj_m1_o2.announce()
${HIVE}.begin_upper()
sleep_until(${HIVE}.wizard_seen())
sleep_until(${HIVE}.wizard_dead())
sleep(0.8)  # from the original mission script: 0.8 s after the wizard dies
obj_m1_o2.finish()`,
    },
    {
      name: PE,
      region: "dome_a",
      short: "the end (inferred last)",
      outro: true,
      comment: `the end of the mission. The phase row has no objective and no other row; it is placed after the upper dome (inferred). The flow is the original mission script's, as order and value: wait until a player is in the trigger volume on the upper floor's far side (pt_upper_rush02_spawn, a row of the Hive bundle, declared by the encounter), wait 1.7 s and complete the activity. The lifetime then ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder).`,
      objectives: [],
      encs: [HIVE],
      body: `sleep_until(${HIVE}.far_side_reached())
sleep(1.7)  # from the original mission script: 1.7 s after the player is in the far-side trigger volume
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: HIVE,
      header: `The dome's Hive: the bundle ${HIVE} (slice set 64), served by one run of the live capture once slice 64 is entered. Written, in the order that run serves them: the basement's placement (obj_placement_m1_o1b, an object with an interactable), the basement thrall and troopers (sq_hive_basement_thrall01, sq_hive_basement_troopers01), the basement door (o_door01), the four scare squads (sq_hive_scare02a to d), the second troopers (sq_hive_basement_troopers02), the upper front, back and wizard squads (sq_hive_upper_front02, front03, back01, wizard01, then front01) and the rush squads (sq_hive_upper_rush01, then rush02 with back02). Which objective each belongs to is ours; the group order is capture. The basement's flow follows the 56578 reference script's order and timing, not the capture: once the keypad is used the console's device position is set to 0.4, 5.2 s later to 1, 1.1 s later the thrall and troopers are placed, 2.7 s later the door's device position is set to 1, 2.5 s later the scare squads come in three steps 0.5 s apart (02b; 02a and 02c; 02d); nothing opens or is placed before the use. The second troopers are placed once the basement is dead (ours; the reference places them from a player trigger, which is never on the wire). Not written: the first scare squad (sq_hive_scare01) and the tier-2 squads (sq_t2_*), which that run does not serve, the other spawn triggers and monitors (pt_*, pm_*; pt_upper_rush02_spawn, the trigger on the upper floor's far side, is written and ends the mission, as the original does), the wave announce sequence and action point, the squad groups, the firing areas and what places any of them (trigger firing is never on the wire).`,
      extraDecls: [`${W}_interact obj_placement_m1_o1b`],
      body(e) {
        e.bools.push("basement_done = false");
        e.obj("o_door01");
        e.trig("pt_upper_rush02_spawn");
        return `def begin_basement():
    obj_placement_m1_o1b.arm()
    sc_basement.wake()

def placement_used():
    return obj_placement_m1_o1b.used()

script sc_basement():
    o_door01.create()
    sleep_until(obj_placement_m1_o1b.used())
    keypad = obj_placement_m1_o1b._object
    keypad.set_device_position(0.4)  # the 56578 reference script's value
    sleep(5.2)  # the 56578 reference script's timing, from one retail capture
    keypad.set_device_position(1)
    sleep(1.1)  # the 56578 reference script's timing, from one retail capture
    ${e.P("sq_hive_basement_thrall01", "sq_hive_basement_troopers01")}
    sleep(2.7)  # the 56578 reference script's timing, from one retail capture
    o_door01.set_device_position(1)
    sleep(2.5)  # the 56578 reference script's timing, from one retail capture
    ${e.P("sq_hive_scare02b")}
    sleep(0.5)  # the 56578 reference script's timing, from one retail capture
    ${e.P("sq_hive_scare02a", "sq_hive_scare02c")}
    sleep(0.5)  # the 56578 reference script's timing, from one retail capture
    ${e.P("sq_hive_scare02d")}
    sleep_until(${e.D("sq_hive_basement_thrall01", "sq_hive_basement_troopers01", /^sq_hive_scare02[a-d]$/)})
    ${e.F("sq_hive_basement_troopers02")}
    basement_done = true

def begin_upper():
    sc_upper.wake()

script sc_upper():
    ${e.P("sq_hive_upper_front02", "sq_hive_upper_front03", "sq_hive_upper_back01", "sq_hive_upper_wizard01")}
    ${e.F("sq_hive_upper_front01")}
    ${e.P("sq_hive_upper_rush01")}
    sleep_until(${e.D("sq_hive_upper_wizard01")})
    ${e.P("sq_hive_upper_rush02", "sq_hive_upper_back02")}

# the wizard has appeared, then is dead (the original's order: it waits for one alive, then for none)
def wizard_seen():
    return sq_hive_upper_wizard01.alive_count() > 0

def wizard_dead():
    return sq_hive_upper_wizard01.alive_count() == 0

# a player is in the trigger volume on the upper floor's far side
def far_side_reached():
    return pt_upper_rush02_spawn.is_triggered()`;
      },
    },
    {
      bundle: LINES,
      id: 0x8bd80dbe,
      header: `The sequence bundle 0x8bd80dbe (no name found for it): the Ghost's lines and the music. Written: the lines the 56578 reference script starts as soon as the party is ready (seq_d_o1_s018, seq_d_o1_s02, seq_d_o2_s015, seq_d_o2_s04 and the music intro seq_m_intro), in its order. The first phase calls the methods that start and stop the others the reference's mission starts and stops (the first line, the door line and the scan line, the basement line). Not written: the music cue seq_m_cue1 and its switch mask (no duration), and the lines the reference starts from the dome's other point triggers (seq_d_o3_s01, seq_d_o3_s016, seq_d_o3_s05, seq_m_outro, which the original starts on the trigger the last phase now waits on): not done, the outro is not started.`,
      body(e) {
        for (const n of ["seq_d_o1_s015", "seq_d_o1_s018", "seq_d_o1_s02", "seq_d_o2_s015", "seq_d_o2_s02", "seq_d_o2_s03", "seq_d_o2_s04", "seq_d_o3_s01", "seq_d_o3_s012", "seq_m_intro"]) e.decl("sequence", n);
        return `def begin_lines():
    seq_d_o1_s018.start()
    seq_d_o1_s02.start()
    seq_d_o2_s015.start()
    seq_d_o2_s04.start()
    seq_m_intro.start()

def first_line():
    sc_ghost_opening.wake()

script sc_ghost_opening():
    sleep(1.3)  # the 56578 reference script's timing
    seq_d_o1_s015.start()

# the line that sends the player to the door, then the scan line once it is done, waiting at most 30 s
# (the 56578 reference script's timeout)
def door_line():
    seq_d_o2_s02.start()
    sc_door_followup.wake()

script sc_door_followup():
    sleep_until_timeout(seq_d_o2_s02.is_done(), 30)
    seq_d_o2_s03.start()

def stop_early_lines():
    seq_d_o1_s018.stop()
    seq_d_o1_s02.stop()
    seq_d_o2_s015.stop()

def basement_line():
    seq_d_o3_s01.stop()
    seq_d_o3_s012.start()`;
      },
    },
    {
      bundle: TANK,
      id: 0x51f665ba,
      header: `The road's tank: in the bundle 0x51f665ba (no name found for it), served by one run of the live capture from the start until slice 64 is entered. Written: the tank (sq_tank) and the dropship tank (sq_dropship_tank). Not written: the ambient squad prefabs (amb_smpl_*, each a squad, an objective, a monitor and a volume), the skiff passenger, the placed object and its filter. Authored from the row names.`,
      body(e) {
        return `def place_tank():
    ${e.P("sq_tank", "sq_dropship_tank")}`;
      },
    },
    {
      bundle: ROAD,
      id: 0x6071a5f0,
      header: `The road's Fallen and Hive: in the bundle 0x6071a5f0 (no name found for it), served by one run of the live capture from the start until slice 64 is entered. Written: the Fallen and Hive road squads (sq_fallen_road01, sq_hive_road01), the Hive sea surface squads (sq_hive_sea_surface01 to 03) and the first three sea cave squads (sq_hive_sea_cave01 to 03). Not written: the fourth cave squad and the exploratory squad, which that run does not serve, the small cave ambient, the shore door device and the monitors. Authored from the row names.`,
      body(e) {
        return `def place_road():
    ${e.P("sq_fallen_road01", "sq_hive_road01", /^sq_hive_sea_surface0[1-3]$/, /^sq_hive_sea_cave0[1-3]$/)}`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("dark_within.mjs")) console.log(JSON.stringify(build(spec)));

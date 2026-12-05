// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY, build } from "../strike-gen/build.mjs";

export const W = "act_cosmo_m6_rasputin";
const HALL = "enc_rasputin_m6_hall";
const BOSS = "enc_rasputin_m6";
// No name was found for the two road bundles: each is a file named for its group id (ours).
const TANK = "bundle_51f665ba";
const ROAD = "bundle_6071a5f0";
const S48 = "0x6AA103C6"; // the region hash of slice set 48, a public slice whose name was not found
const S144 = "0xB909C7B2"; // the region hash of slice set 144, a public slice whose name was not found

export const spec = {
  world: W,
  phaseBundle: W,
  start: [S48, "phase_rasputin_vendor_main"],
  pad: 28,
  encountersComment: `The encounters are the mission's own bundles. Two have a name (the FNV-1 of the file name is the bundle's group id; the names were recovered by hashing candidates against the export's group ids, see the README); the two road bundles have none and are files named for their group id.`,
  rootComment: `Siege of the Warmind (world ${W}; activity 209 and the activities that name the same world). The root starts nothing of its own: it declares the four phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export; the start slice, the objective order and the slice sequence come from one run of the live capture (Xbox 360, build 51539) of this same world (provenance label capture); the place of the last phase (phase_rasputin_final) is inferred; the flow inside a phase is read from row names and is ours or inferred wherever it says so. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences, its cinematics and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: rasputin is slice set 136). The three public slices of the walk (sets 48, 88 and 144) have no name found: they are written by their region hash. One run of the live capture (Xbox 360, build 51539; label capture) shows the party start in slice 48 and move 48, 88, 144, 136. The first phase plays in the start slice, the intro in 144 and the boss and the last phase in rasputin (136); a goto objective is done after the party enters its destination slice (the first goto completes around the entry to 144, the intro's goto is active in 144 and then 136). The capture is of one run: it gives the order and the slices, not timings, and no timing is taken from it.`,
  phases: [
    {
      name: "phase_rasputin_vendor_main",
      region: S48,
      short: "goto the vendor (the start)",
      comment: `the start, so once the party is ready the activity goes live here. One objective (goto, a volume with its own trigger, active in the start slice 48 and done around the entry to slice 144, capture). The tank and the dropship tank of the road bundle and the Fallen and Hive squads of the second road bundle are served by the capture until slice 136 loads: the script places them as the objective starts (ours; which one comes where, and whether they must die, is not observed).`,
      objectives: ["sp_objective_goto"],
      encs: [TANK, ROAD],
      body: `${READY}
sp_objective_goto.announce()
${TANK}.place_tank()
${ROAD}.place_road()
sleep_until(sp_objective_goto.reached())
sp_objective_goto.finish()`,
    },
    {
      name: "phase_rasputin_intro",
      region: S144,
      short: "goto the terminal, the hall",
      comment: `the way to the hall. One objective (goto the terminal: a volume with its own trigger, active in slice 144 and then 136, capture). The two hall troopers (the hall bundle's sq_hall_trooper_a and sq_hall_trooper_b) are the squads one run of the live capture serves; they are placed as the objective starts (ours; whether they must die is not observed). The phase's own hive volume and trigger (pt_hive) are declared; the nav point and the rest of the hall bundle (knights, thralls, the control room squads, the core door) are not written.`,
      objectives: ["sp_objective_goto_terminal"],
      trigs: ["pt_hive"],
      encs: [HALL],
      body: `sp_objective_goto_terminal.announce()
${HALL}.place_hall()
sleep_until(sp_objective_goto_terminal.reached())
sp_objective_goto_terminal.finish()`,
    },
    {
      name: "phase_rasputin_boss",
      region: "rasputin",
      short: "kill the boss",
      comment: `the boss. One objective, kill (no trigger rows; sparse frames in the capture, which shows slice 136 for it). The boss is the two wizards one run of the live capture serves (squads sq_omnigul and sq_omnigul_watch of the boss bundle): the objective is done once both are dead (ours; what else counts is not observed). The invulnerability hop-on and filter (ho_invulnerable, of_omnigul_invulnerable), the minion waves and the enforcers are not written.`,
      objectives: ["sp_objective_kill"],
      decls: [["location", "rasputin"]],
      encs: [BOSS],
      body: `sp_objective_kill.announce()
${BOSS}.begin_boss()
sleep_until(${BOSS}.boss_cleared())
sp_objective_kill.finish()`,
    },
    {
      name: "phase_rasputin_final",
      region: "rasputin",
      short: "the end (inferred)",
      outro: true,
      comment: `the end of the mission. Inferred: the bundle has this fourth phase row with a goto objective (sp_objective_goto_terminal, trigger pt_end) that the capture NEVER shows; the activity completes after the boss phase in that run with no such objective. The script therefore announces no objective here: the phase starts after the boss, waits a short time and completes the activity. Whether the objective exists in play, and what it needs, is open. The lifetime then ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder).`,
      objectives: [],
      body: `sleep(3)  # ours
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: HALL,
      header: `The hall: the bundle ${HALL} (slice set 136, the hall of the core door). Written: the two hall troopers (sq_hall_trooper_a and sq_hall_trooper_b), the squads one run of the live capture serves. Not written: the other squads (the hall's knights and thralls, the control room's knight, thralls and troopers), the core door (o_door_core) and its monitor, the announce sequence, the hall triggers (pt_hall, pt_hall_mid, pt_control, pt_core, pt_control_entrance) and the encounter's objective: one run of the live capture does not show them, and what places them is not in the rows.`,
      body(e) {
        return `def place_hall():
    ${e.P("sq_hall_trooper_a", "sq_hall_trooper_b")}`;
      },
    },
    {
      bundle: BOSS,
      header: `The boss: the bundle ${BOSS} (slice set 136). Written: the boss, which is the two wizards one run of the live capture serves (sq_omnigul, member __wizard, and sq_omnigul_watch). Not written: the minion waves (sq_minions_*, sq_ogre_minions_*), the enforcers (sq_rasputin_enforcer01 and 02), the spawn objects, the invulnerability hop-on and filter (ho_invulnerable, of_omnigul_invulnerable), the laugh and announce sequences and the vestige prefab: one run of the live capture does not serve them, and when the boss is hurt or the minions come is not in the rows.`,
      body(e) {
        e.bools.push("boss_done = false");
        e.member("sq_omnigul__wizard");
        return `def begin_boss():
    sc_boss.wake()

script sc_boss():
    ${e.F("sq_omnigul", "sq_omnigul_watch")}
    boss_done = true

def boss_cleared():
    return boss_done`;
      },
    },
    {
      bundle: TANK,
      id: 0x51f665ba,
      header: `The road's tank: the encounter of phase_rasputin_vendor_main, in the bundle 0x51f665ba (no name found for it). Written: the tank (sq_tank, member __tank) and the dropship tank (sq_dropship_tank, member __dropship), the two squads one run of the live capture serves until slice 136 loads. Not written: the ambient squad objectives and monitors, the skiff passenger and the skiff, the placed object. Authored from the row names.`,
      body(e) {
        e.member("sq_tank__tank");
        e.member("sq_dropship_tank__dropship");
        return `def place_tank():
    ${e.P("sq_tank", "sq_dropship_tank")}`;
      },
    },
    {
      bundle: ROAD,
      id: 0x6071a5f0,
      header: `The road's Fallen and Hive: the encounter of phase_rasputin_vendor_main, in the bundle 0x6071a5f0 (no name found for it). Written: the Fallen road squad (sq_fallen_road01) and the Hive road squad (sq_hive_road01), the two squads one run of the live capture serves until slice 136 loads. Not written: the Hive sea squads, the small cave ambient, the shore door device and the monitors. Authored from the row names.`,
      body(e) {
        return `def place_road():
    ${e.P("sq_fallen_road01", "sq_hive_road01")}`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("siege.mjs")) console.log(JSON.stringify(build(spec)));

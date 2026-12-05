// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY } from "../strike-gen/build.mjs";
import { buildBatch6 } from "./batch6_common.mjs";

export const W = "mission_pact";
// No name was found for the mission's three encounter bundles: each is a file named for its group id (ours).
const SHORE = "bundle_99f4fbfa";
const REFINERY = "bundle_61b048de";
const COMMAND = "bundle_66c01eb9";

// The command bundle's squads in the order one run of the live capture shows them change on the entry to slice 32: the rooms, then
// the adds and the three bosses.
const ROOMS = [
  "sq_fallen_lockerroom01", "sq_fallen_lunchroom01", "sq_fallen_lunchroom02", "sq_fallen_lunchroom03", "sq_fallen_2levels_lower01",
  "sq_fallen_2levels_upper01", "sq_fallen_2levels_lower02", "sq_fallen_2levels_upper02", "sq_fallen_2levels_upper03", "sq_fallen_servitor",
];
const BOSS_WAVES = [
  ["sq_adds_devils01", "sq_adds_kings_left01", "sq_adds_kings_right01", "sq_adds_wolves_center01", "sq_boss_devils"],
  ["sq_adds_wolves_left01", "sq_adds_wolves_right01", "sq_boss_wolves"],
  ["sq_boss_kings", "sq_adds_kings_left02", "sq_adds_kings_right02"],
];

export const spec = {
  world: W,
  phaseBundle: W,
  start: ["hive_shore", "phase_hive_shore"],
  pad: 24,
  encountersComment: `The encounters are the mission's own bundles; none has a name found, so each is a file named for its group id. Which phase and objective a squad belongs to is ours; that one run of the live capture serves it, and in which order, is capture (see the README). The dialogue and cue sequences of the phase bundle are not written.`,
  rootComment: `The Ruling House (world ${W}; activity 216 and the activities that name the same world). The root starts nothing of its own: it declares the five phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export; the start slice, the objective order and the slice sequence come from one run of the live capture (Xbox 360, build 51539) of this same world (provenance label capture); the place of the last phase (phase_command_end) is inferred; the flow inside a phase is read from row names and is ours or inferred wherever it says so. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences, its cinematics and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: command is slice set 32, hive_shore 120 and refinery 152). One run of the live capture (Xbox 360, build 51539; label capture) shows the party start in slice 120 and move 120, 152, 160 (a transit slice whose content comes from a public host, not written) and 32. A phase's region here is the slice its first objective is served in: the shore in 120, the refinery and the first command objective in 152, and the boss in 32. The capture is of one run: it gives the order and the slices, not timings, and no timing is taken from it.`,
  sliceNote: "# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants",
  phases: [
    {
      name: "phase_hive_shore",
      region: "hive_shore",
      short: "the shore, the cave (the start)",
      comment: `the start, so once the party is ready the activity goes live here. Two objectives in the order one run of the live capture shows them, both active in slice 120: obj_m7_o1a (a volume with its own trigger; that it is done when the party is in the volume is inferred from the row names) and obj_m7_o1b (no trigger of its own). The shore's bundle (${SHORE}, served on the entry to slice 120) holds the fights: its first squad (sq_hive_entrance_thrall01) is placed as the first objective starts, and the cave squads in the order that run shows them change (the Fallen servitor and cave squads, the two Hive cave squads, then the two last Fallen cave squads) as the second starts, which is done once they are dead (ours: which objective a squad belongs to and what counts are not observed). The phase's fallback monitor (pm_obj_m7_o1a_fallback) is declared; the o1a fallback volume and the o1b volume and action point are not written.`,
      objectives: ["obj_m7_o1a", "obj_m7_o1b"],
      monitors: ["pm_obj_m7_o1a_fallback"],
      encs: [SHORE],
      body: `${READY}
obj_m7_o1a.announce()
${SHORE}.place_entrance()
sleep_until(obj_m7_o1a.reached())
obj_m7_o1a.finish()
obj_m7_o1b.announce()
${SHORE}.begin_cave()
sleep_until(${SHORE}.cave_cleared())
obj_m7_o1b.finish()`,
    },
    {
      name: "phase_refinery",
      region: "refinery",
      short: "the refinery",
      comment: `the refinery. One objective, obj_m7_o2b (no trigger of its own), active in slice 152; the phase's other objective, obj_m7_o2a, never activates in that run and is not scripted (open). The refinery's bundle (${REFINERY}, served on the entry to slice 152) holds the fight: its squads in the order that run shows them change (the Fallen strike, the two Hive strikes, the Hive pod, the Hive runners, the Fallen pod, the Hive guards and the Fallen guards) are placed as the objective starts and it is done once they are dead (ours: what counts is not observed). The phase's monitors (pm_refinery, pm_refinery_transition1 and 2) are declared; the refinery's volumes and action point are not written.`,
      objectives: ["obj_m7_o2b"],
      monitors: ["pm_refinery", "pm_refinery_transition1", "pm_refinery_transition2"],
      encs: [REFINERY],
      body: `obj_m7_o2b.announce()
${REFINERY}.begin_fight()
sleep_until(${REFINERY}.fight_cleared())
obj_m7_o2b.finish()`,
    },
    {
      name: "phase_command",
      region: "refinery",
      short: "the way to the command centre",
      comment: `the way to the command centre. One objective, obj_m7_o3b (a volume with its own trigger), active in slice 152 and announced again in slice 32 after the transit slice (160); that run never activates the phase's other objective, obj_m7_o3a, which is not scripted (open). The command bundle's rooms (${COMMAND}, served on the entry to slice 32: the locker room, the lunch rooms, the two-level rooms and the servitor, in the order that run shows them change) are placed as the objective starts (ours: which objective a squad belongs to is not observed) and it is done once the rooms are dead and the party is in the volume (inferred from the row names). The phase's monitors (pm_rocketyard, pm_command) are declared.`,
      objectives: ["obj_m7_o3b"],
      monitors: ["pm_rocketyard", "pm_command"],
      encs: [COMMAND],
      body: `obj_m7_o3b.announce()
${COMMAND}.begin_rooms()
sleep_until(${COMMAND}.rooms_cleared())
sleep_until(obj_m7_o3b.reached())
obj_m7_o3b.finish()`,
    },
    {
      name: "phase_command_boss",
      region: "command",
      short: "kill the three captains",
      comment: `the captains. One objective, kill_generic_objective (no trigger of its own), active in slice 32. The three bosses (sq_boss_devils, sq_boss_wolves and sq_boss_kings, each with a captain) are the objective (ours: that they are what it counts is inferred from the row names and the order). The command bundle's adds and bosses, in the order one run of the live capture shows them change (the devils, kings and wolves adds and the devils boss; then the wolves adds and boss; then the kings boss and the kings adds), are placed as the objective starts, and it is done once the three bosses are dead. The flee trigger (captains_flee_player_trigger, with its volume captains_flee_trigger_volume) is declared in the command bundle's file; what it gates and the captains' flee performances are not written.`,
      objectives: ["kill_generic_objective"],
      encs: [COMMAND],
      body: `kill_generic_objective.announce()
${COMMAND}.begin_bosses()
sleep_until(${COMMAND}.bosses_dead())
kill_generic_objective.finish()`,
    },
    {
      name: "phase_command_end",
      region: "command",
      short: "the end (inferred last)",
      outro: true,
      comment: `the end of the mission. Inferred: the phase row has no objective and no other row; it is placed last by its name (one run of the live capture shows the activity completing after the captains). The phase waits a short time and completes the activity. The lifetime then ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder).`,
      objectives: [],
      body: `sleep(3)  # open value: ours
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: SHORE,
      id: 0x99f4fbfa,
      header: `The hive shore: the bundle 0x99f4fbfa (slice set 120; no name found for it). Written: the squads one run of the live capture shows change, in that order: the Hive entrance thrall, then the Fallen servitor, the Fallen cave squads 02 and 03 and the Hive cave squads (left, right), then the Fallen cave squads 04a and 04b; and the five spawn triggers it crosses (pt_hive_road_mid01_spawn, pt_entrance_activate, pt_cave_spawn, pt_fallen_cave_04_spawn, pt_cave_spawn_fallback), declared (what each gates is not observed). Not written: the Fallen pike guards, dropship and entrance squads, the Hive road, entrance front and back squads, the shrieker and cave 01 squads, the despawn monitors, the control point sets, the kill volumes and the two objective rows: one run of the live capture does not show them change and what places them is not in the rows.`,
      body(e) {
        e.bools.push("cave_done = false");
        e.trig("pt_hive_road_mid01_spawn", "pt_entrance_activate", "pt_cave_spawn", "pt_cave_spawn_fallback", "pt_fallen_cave_04_spawn");
        const cave = ["sq_fallen_servitor", "sq_fallen_cave02", "sq_fallen_cave03", "sq_hive_cave_left01", "sq_hive_cave_right01", "sq_fallen_cave04a", "sq_fallen_cave04b"];
        e.sq("sq_hive_entrance_thrall01");
        return `# place() on this one squad fails in the offline host (it reads "Attempt to call a table value" for the squad's own place); respawn() puts the same bodies down. Open: why (README).
def place_entrance():
    sq_hive_entrance_thrall01.respawn()

def begin_cave():
    sc_cave.wake()

# The squads in the order one run of the live capture shows them change; the placement is ours, the order is capture.
script sc_cave():
${cave.map((n) => `    ${e.P(n)}`).join("\n")}
    sleep_until(${e.D(...cave)})
    cave_done = true

def cave_cleared():
    return cave_done`;
      },
    },
    {
      bundle: REFINERY,
      id: 0x61b048de,
      header: `The refinery: the bundle 0x61b048de (slice set 152; no name found for it). Written: the eight squads one run of the live capture shows change, in that order (sq_fallen_strike01, sq_hive_strike01 and 02, sq_hive_pod01, sq_hive_runners01, sq_fallen_pod01, sq_hive_guards01, sq_fallen_guards01), and the two spawn triggers it crosses (pt_hive_faction_spawn, pt_servitor_spawn), declared (what each gates is not observed). Not written: the Fallen strike 02, pod 02 and guards 02, the servitor, the Hive pod 02, the runner monitors, the Hive runners' volumes and the two objective rows: one run of the live capture does not show them change and what places them is not in the rows.`,
      body(e) {
        e.bools.push("fight_done = false");
        e.trig("pt_hive_faction_spawn", "pt_servitor_spawn");
        const all = ["sq_fallen_strike01", "sq_hive_strike01", "sq_hive_strike02", "sq_hive_pod01", "sq_hive_runners01", "sq_fallen_pod01", "sq_hive_guards01", "sq_fallen_guards01"];
        return `def begin_fight():
    sc_fight.wake()

# The squads in the order one run of the live capture shows them change; the placement is ours, the order is capture.
script sc_fight():
${all.map((n) => `    ${e.P(n)}`).join("\n")}
    sleep_until(${e.D(...all)})
    fight_done = true

def fight_cleared():
    return fight_done`;
      },
    },
    {
      bundle: COMMAND,
      id: 0x66c01eb9,
      header: `The command centre: the bundle 0x66c01eb9 (slice set 32; no name found for it). Written: the squads one run of the live capture shows change, in that order (the locker room, the lunch rooms, the two-level rooms and the servitor, then the adds and the three bosses), and the six triggers it crosses (pt_lunchroom_spawn, pt_lunchroom_ambush_spawn, pt_tightroom_spawn, pt_2levels_lower_spawn, pt_2levels_upper_spawn, captains_flee_player_trigger), declared (what each gates is not observed). Not written: the second-tier squads (sq_t2_*), the sword vandals, the ammo adds, the wave announce sequences and action points, the monitors, the flee performances, the kill volumes and the two objective rows: one run of the live capture does not show them change and what places them is not in the rows.`,
      body(e) {
        e.bools.push("rooms_done = false", "bosses_done = false");
        e.trig("pt_lunchroom_spawn", "pt_lunchroom_ambush_spawn", "pt_tightroom_spawn", "pt_2levels_lower_spawn", "pt_2levels_upper_spawn", "captains_flee_player_trigger:captains_flee_trigger_volume");
        const bosses = ["sq_boss_devils", "sq_boss_wolves", "sq_boss_kings"];
        const place = (list) => list.map((n) => `    ${e.P(n)}`).join("\n");
        return `def begin_rooms():
    sc_rooms.wake()

# The squads in the order one run of the live capture shows them change; the placement is ours, the order is capture.
script sc_rooms():
${place(ROOMS)}
    sleep_until(${e.D(...ROOMS)})
    rooms_done = true

def rooms_cleared():
    return rooms_done

def begin_bosses():
    sc_bosses.wake()

script sc_bosses():
${BOSS_WAVES.map(place).join("\n")}
    sleep_until(${e.D(...bosses)})
    bosses_done = true

def bosses_dead():
    return bosses_done`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("pact.mjs")) console.log(JSON.stringify(buildBatch6(spec)));

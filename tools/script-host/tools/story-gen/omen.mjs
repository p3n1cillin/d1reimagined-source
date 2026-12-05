// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY } from "../strike-gen/build.mjs";
import { buildBatch6 } from "./batch6_common.mjs";

export const W = "mission_omen";
// No name was found for the mission's three encounter bundles: each is a file named for its group id (ours). The start region is a
// slice whose name was not found, so the script writes its region hash.
const START = "0x2C0A62EE";
const SHIP = "bundle_66bd8c9f";
const HOLD = "bundle_1c988963";
const WALL = "bundle_14d44d70";

// The squads of the wall bundle, in the order one run of the live capture shows them change on the entry to slice 152.
const WALL_ENTRY = [
  "_sq_rocksteady", "_sq_rocksteady_fodder_front", "_sq_rocksteady_fodder_rear", "_sq_hive_range_vs_rocksteady_a",
  "_sq_hive_range_vs_rocksteady_b", "_sq_hive_range_vs_rocksteady_b_anchor", "_sq_hive_ambient_pillar_1", "_sq_hive_ambient_front",
  "_sq_hive_1_time_single_thrall_l", "_sq_hive_1_time_single_thrall_r",
];
const WALL_RUPTURE = ["_sq_hive_ambient_front_turret", "_sq_hive_ambient_pillar_2", "_sq_wizards_vs_rocksteady"];
const WALL_CONTAIN = ["_sq_hive_portal_thrall_bot", "_sq_hive_portal_thrall_mid", "_sq_hive_portal_thrall_top", "_sq_hive_range_vs_rocksteady_c"];
const WALL_BOSS = [
  "_sq_echo", "_sq_hive_boss_portal_anchor_left_t1", "_sq_hive_boss_portal_anchor_right_t1", "_sq_hive_boss_fodder_low_side",
  "_sq_hive_boss_fodder_high_side", "_sq_hive_boss_fodder_rear", "_sq_hive_boss_fodder_turret_low_side",
  "_sq_hive_boss_fodder_turret_high_side", "_sq_hive_boss_fodder_turret_rear", "_sq_hive_boss_fodder_taken_thrall_2",
  "_sq_hive_boss_cheese_punish_under_portal",
];

export const spec = {
  world: W,
  phaseBundle: W,
  start: [START, "goto_hold_phase"],
  pad: 30,
  binds: {
    0: [["pt_approach_cabal_ship_sequence", "_tr_approach_cabal_ship_sequence"], ["pt_start_next_phase_trigger", "_tr_start_next_phase"]],
    2: [
      ["pt_move_lure_front", "_tr_move_lure_front"], ["pt_move_lure_rear", "_tr_move_lure_rear"],
      ["pt_start_wall_transition_music", "_tr_start_wall_transition_music"],
    ],
  },
  encountersComment: `The encounters are the mission's own bundles; none has a name found, so each is a file named for its group id. Which phase and objective a squad belongs to is ours; that one run of the live capture serves it, and in which order, is capture (see the README). The sequence bundle (0x9368148a) is not written.`,
  rootComment: `Enemy of My Enemy (world ${W}; activity 254 and the activities that name the same world). The root starts nothing of its own: it declares the six phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export; the start slice, the objective order and the slice sequence come from one run of the live capture (Xbox 360, build 51539) of this same world (provenance label capture); the flow inside a phase is read from row names and is ours or inferred wherever it says so. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences, its cinematics and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: hold is slice set 96 and wall slice set 152; the start slice, 8, is a slice whose name was not found, so the script writes its region hash 0x2C0A62EE). One run of the live capture (Xbox 360, build 51539; label capture) shows the party start in slice 8 and move 8, 96, 152. A phase's region here is the slice its first objective is served in: the hold phases in the start slice, the walk to the wall in 96 and the rest in 152. The capture is of one run: it gives the order and the slices, not timings, and no timing is taken from it.`,
  sliceNote: "# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants",
  phases: [
    {
      name: "goto_hold_phase",
      region: START,
      short: "weaken the Cabal, enter the ship (the start)",
      comment: `the start, so once the party is ready the activity goes live here. Two objectives in the order one run of the live capture shows them, both active in the start slice: _pf_obj_weaken_cabal and _pf_obj_enter_ship (neither has a trigger of its own). The ship's bundle (${SHIP}, served on the entry to slice 8) holds the fight: the first two groups of its squads in the order that run shows them change (the initial Cabal and Hive squads, the Hive thralls, the drop troops; then the dropship and the Hive reinforcements) are placed as the first objective starts and it is done once they are dead (ours: what weakens the Cabal is not observed); the miniboss and the two advance fodder squads, the last that run shows, are placed as the second starts, and it is done once the phase's start-next-phase trigger has fired (inferred from the row name; trigger firing is never on the wire). The approach trigger (pt_approach_cabal_ship_sequence) is declared; the ship's approach dialogue is not written. The phase's hold location and monitor (hold, pm_hold) are declared; the doors and the stern door object are not written.`,
      objectives: ["_pf_obj_weaken_cabal", "_pf_obj_enter_ship"],
      decls: [
        ["location", "hold"], ["trigger_volume", "_tr_approach_cabal_ship_sequence"], ["player_trigger", "pt_approach_cabal_ship_sequence"],
        ["trigger_volume", "_tr_start_next_phase"], ["player_trigger", "pt_start_next_phase_trigger"],
      ],
      monitors: ["pm_hold"],
      encs: [SHIP],
      body: `${READY}
_pf_obj_weaken_cabal.announce()
${SHIP}.begin_fight()
sleep_until(${SHIP}.fight_cleared())
_pf_obj_weaken_cabal.finish()
_pf_obj_enter_ship.announce()
${SHIP}.place_advance()
sleep_until(pt_start_next_phase_trigger.is_triggered())
_pf_obj_enter_ship.finish()`,
    },
    {
      name: "use_hold_computer_phase",
      region: START,
      short: "use the computer in the hold",
      comment: `the computer in the hold. One objective, _pf_obj_use_computer (no trigger of its own), active in the start slice and then in slice 96. The hold's bundle (${HOLD}) is served on the entry to slice 96: its squads, in the order that run shows them change (the front room, the mid room and the final room's lure psions and terminal squads), are placed as the objective starts (ours) and it is done once they are dead (ours: what counts as using the computer is not observed). The terminal object and its ghost link, the room triggers and the wall door device are not written.`,
      objectives: ["_pf_obj_use_computer"],
      decls: [["location", "wall"]],
      encs: [HOLD],
      body: `_pf_obj_use_computer.announce()
${HOLD}.begin_fight()
sleep_until(${HOLD}.fight_cleared())
_pf_obj_use_computer.finish()`,
    },
    {
      name: "goto_wall_phase",
      region: "hold",
      short: "goto the wall",
      comment: `the walk to the Wall. One objective, _pf_obj_goto_wall (no trigger of its own), active in slice 96 and then in 152. That it is done when a player is at the wall is inferred from the phase's location (wall) and monitor (pm_wall): the wait is the monitor's count. The three triggers of the phase (pt_move_lure_front, pt_move_lure_rear, pt_start_wall_transition_music) are declared; the lure object and device and the music are not written, and what the triggers gate is not observed.`,
      objectives: ["_pf_obj_goto_wall"],
      decls: [
        ["location", "wall"], ["trigger_volume", "_tr_move_lure_front"], ["player_trigger", "pt_move_lure_front"],
        ["trigger_volume", "_tr_move_lure_rear"], ["player_trigger", "pt_move_lure_rear"],
        ["trigger_volume", "_tr_start_wall_transition_music"], ["player_trigger", "pt_start_wall_transition_music"],
      ],
      monitors: ["pm_wall"],
      body: `_pf_obj_goto_wall.announce()
sleep_until(pm_wall.get_count() > 0)
_pf_obj_goto_wall.finish()`,
    },
    {
      name: "activate_rupture_phase",
      region: "wall",
      short: "scout the wall and the rupture, scan the statues",
      comment: `the Wall. Four objectives in the order one run of the live capture shows them, all active in slice 152: pf_obj_scout_wall, pf_obj_scout_rupture, pf_obj_scan_first_statue and pf_obj_scan_other_statues (none has a trigger of its own). The phase's other three objectives (pf_obj_approach_rupture, pf_obj_contain_rupture, pf_obj_enter_rupture) never activate in that run and are not scripted (open). The wall's bundle (${WALL}, served on the entry to slice 152) holds the fight: its first squads (the Rocksteady, the fodder, the range squads, the ambient squads and the two single thralls, in the order that run shows them change) are placed as the first objective starts, which is done once the spawn-two-thrall trigger of the bundle has fired (inferred from the row name: it is the wall entry); the turret, second pillar and wizard squads are placed as the second starts, done once the Rocksteady's retreat trigger has fired (inferred from the row name); the third is done once the phase's trigger pt_scan_first_statue has fired (inferred). Nothing observed says what completes the last: its wait is an open value of ours. The gate triggers (pt_gate, pt_enter_gate), the statue objects and ghost links and the wall's other rows are not written.`,
      objectives: ["pf_obj_scout_wall", "pf_obj_scout_rupture", "pf_obj_scan_first_statue", "pf_obj_scan_other_statues"],
      trigs: ["pt_gate", "pt_enter_gate", "pt_scan_first_statue"],
      encs: [WALL],
      body: `pf_obj_scout_wall.announce()
${WALL}.place_entry()
sleep_until(${WALL}.wall_entered())
pf_obj_scout_wall.finish()
pf_obj_scout_rupture.announce()
${WALL}.place_rupture()
sleep_until(${WALL}.retreat_started())
pf_obj_scout_rupture.finish()
pf_obj_scan_first_statue.announce()
sleep_until(pt_scan_first_statue.is_triggered())
pf_obj_scan_first_statue.finish()
pf_obj_scan_other_statues.announce()
sleep(10)  # open value: ours, nothing observed says what completes the other statues
pf_obj_scan_other_statues.finish()`,
    },
    {
      name: "contain_rupture_phase",
      region: "wall",
      short: "approach, contain, enter the rupture",
      comment: `the rupture. Three objectives in the order one run of the live capture shows them, all active in slice 152: pf_obj_approach_rupture, pf_obj_contain_rupture and pf_obj_enter_rupture (none has a trigger of its own). The phase's triggers pt_gate and pt_enter_gate are the first and third objectives' waits (inferred from the row names; trigger firing is never on the wire). The Hive portal thralls and the third range squad (the squads that run shows change next in the wall's bundle) are placed as the second starts and it is done once they are dead (ours). The phase's reminder monitor (pm_enter_gate_remind) and the gate's volumes and action points are not written.`,
      objectives: ["pf_obj_approach_rupture", "pf_obj_contain_rupture", "pf_obj_enter_rupture"],
      trigs: ["pt_gate", "pt_enter_gate"],
      encs: [WALL],
      body: `pf_obj_approach_rupture.announce()
sleep_until(pt_gate.is_triggered())
pf_obj_approach_rupture.finish()
pf_obj_contain_rupture.announce()
${WALL}.begin_contain()
sleep_until(${WALL}.contain_cleared())
pf_obj_contain_rupture.finish()
pf_obj_enter_rupture.announce()
sleep_until(pt_enter_gate.is_triggered())
pf_obj_enter_rupture.finish()`,
    },
    {
      name: "kill_gatekeeper_phase",
      region: "wall",
      short: "defeat the gatekeeper, the end",
      outro: true,
      comment: `the end. One objective, pf_obj_defeat_gatekeeper (no trigger of its own), active in slice 152. The wall's last squads in the order one run of the live capture shows them change (the echo, the two portal anchors, the boss fodder, the Taken thrall and the punish squad under the portal) are placed as it starts (ours; that the echo is the gatekeeper is inferred from the row names), and it is done once the echo is dead. The phase waits a short time and completes the activity (one run of the live capture (Xbox 360, build 51539) shows the mission completing after it). The lifetime then ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder).`,
      objectives: ["pf_obj_defeat_gatekeeper"],
      encs: [WALL],
      body: `pf_obj_defeat_gatekeeper.announce()
${WALL}.place_boss()
sleep_until(${WALL}.echo_dead())
pf_obj_defeat_gatekeeper.finish()
sleep(3)  # open value: ours
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: SHIP,
      id: 0x66bd8c9f,
      header: `The Cabal ship: the bundle 0x66bd8c9f (slice set 8; no name found for it). Written: the squads one run of the live capture shows change, in that order: the initial Cabal squads (center, center deep, left, right), the initial Hive squads (center left, center right, left, right, rear anchor), the Hive thralls (left, center, right), the drop troops, the Cabal dropship, the Hive center reinforcements, and the miniboss with the two advance fodder squads. Not written: the second-tier squads (_t2), the rearguard phalanx, the invulnerability and half-damage hop-ons and filters, the two objective rows, the dropship's entry and exit command scripts and the firing areas and squad groups: one run of the live capture does not show them change and what places them is not in the rows.`,
      body(e) {
        e.bools.push("fight_done = false");
        const first = ["sq_cabal_initial_center", "sq_cabal_initial_center_deep", "sq_cabal_initial_left", "sq_cabal_initial_right", "sq_hive_initial_center_left", "sq_hive_initial_center_right", "sq_hive_initial_left", "sq_hive_initial_right", "sq_hive_initial_rear_anchor", "sq_hive_thrall_left", "sq_hive_thrall_center", "sq_hive_thrall_right", "sq_cabal_drop_troops", "sq_cabal_dropship", "sq_hive_center_reinforcements"];
        return `def begin_fight():
    sc_fight.wake()

# The squads in the order one run of the live capture shows them change; the placement is ours, the order is capture.
script sc_fight():
${first.map((n) => `    ${e.P(n)}`).join("\n")}
    sleep_until(${e.D(...first)})
    fight_done = true

def fight_cleared():
    return fight_done

def place_advance():
    ${e.P("sq_cabal_miniboss")}
    ${e.P("sq_cabal_advance_fodder_left")}
    ${e.P("sq_cabal_advance_fodder_right")}`;
      },
    },
    {
      bundle: HOLD,
      id: 0x1c988963,
      header: `The hold: the bundle 0x1c988963 (slice set 96; no name found for it). Written: the squads one run of the live capture shows change after the party enters slice 96, in that order: the front room's floor fodder and phalanx, the mid room's catwalk legionary and under-catwalk fodder, the final room's lure psions, the terminal phalanx and core and the terminal psions. Not written: the front room's psions and nook fodder, the mid room's catwalk anchor, the second-tier squads (_t2), the terminal object and its ghost link, the four room triggers and the objective row: one run of the live capture does not show them change and what places them is not in the rows.`,
      body(e) {
        e.bools.push("hold_done = false");
        const all = ["_sq_front_room_floor_fodder", "_sq_front_room_phalanx", "_sq_mid_room_catwalk_legionary", "_sq_mid_room_under_catwalk_fodder", "_sq_final_room_lure_psions", "_sq_final_room_terminal_phalanx", "_sq_final_room_terminal_core", "_sq_final_room_terminal_psions"];
        return `def begin_fight():
    sc_fight.wake()

# The squads in the order one run of the live capture shows them change; the placement is ours, the order is capture.
script sc_fight():
${all.map((n) => `    ${e.P(n)}`).join("\n")}
    sleep_until(${e.D(...all)})
    hold_done = true

def fight_cleared():
    return hold_done`;
      },
    },
    {
      bundle: WALL,
      id: 0x14d44d70,
      header: `The Wall: the bundle 0x14d44d70 (slice set 152; no name found for it). Written: the squads one run of the live capture shows change, in that order, and the two triggers with volumes it crosses (pt_spawn_two_thrall_on_wall_entry and pt_start_rocksteady_retreat). The squads are split into the groups the phases place by our reading of their names. Not written: the statue objects and ghost links, the gateway prefab and its objects, the blight objects, the first-tier-only and second-tier squads that run does not show (_t2, the explosive thrall, the Taken thrall 1 and 3, the cheese punish squads other than the one under the portal, the boss knights), the wall trigger, the Rocksteady's death trigger, the thrall trackers, the boss performance and the portal anchors' spawn information: one run of the live capture does not show them change and what places them is not in the rows, or they have no volume row. The boss fodder squads are the six whose names start _sq_hive_boss_fodder_ and do not name a Taken thrall (open: whether that run's list means those six).`,
      body(e) {
        e.bools.push("contain_done = false");
        e.trig("pt_spawn_two_thrall_on_wall_entry:_tr_spawn_two_thrall_on_wall_entry", "pt_start_rocksteady_retreat:_tr_start_rocksteady_retreat");
        const place = (list) => list.map((n) => `    ${e.P(n)}`).join("\n");
        return `def place_entry():
${place(WALL_ENTRY)}

def wall_entered():
    return pt_spawn_two_thrall_on_wall_entry.is_triggered()

def place_rupture():
${place(WALL_RUPTURE)}

def retreat_started():
    return pt_start_rocksteady_retreat.is_triggered()

def begin_contain():
    sc_contain.wake()

script sc_contain():
${place(WALL_CONTAIN)}
    sleep_until(${e.D(...WALL_CONTAIN)})
    contain_done = true

def contain_cleared():
    return contain_done

def place_boss():
${place(WALL_BOSS)}

def echo_dead():
    return ${e.D("_sq_echo")}`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("omen.mjs")) console.log(JSON.stringify(buildBatch6(spec)));

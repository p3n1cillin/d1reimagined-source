// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY } from "../strike-gen/build.mjs";
import { buildBatch7, sections } from "./batch7_common.mjs";

export const W = "mission_elevator";
// The regions are slice sets' own names (blast 16, ship 168, ball 8). No name was found for the mission's three encounter bundles: each
// is a file named for its group id (ours).
const START = "blast";
const BLAST = "bundle_4a0f2dd9";
const SHIP = "bundle_73410941";
const BALL = "bundle_9d6d5f70";

const G = (o) => `${o}.announce()\nsleep_until(${o}.reached())\n${o}.finish()`;

export const spec = {
  world: W,
  phaseBundle: W,
  start: [START, "goto_ship_phase"],
  pad: 20,
  binds: { 1: [["skip_gantry_trigger", "skip_gantry_volume"]] },
  encountersComment: `The encounters are the mission's own bundles; none has a name found, so each is a file named for its group id. Which phase and objective a squad belongs to is ours; that one run of the live capture serves it, and in which order, is capture (see the README). The bundles of the slices that run does not visit are not used.`,
  rootComment: `Cayde's Stash (world ${W}; activity 241 and the activities that name the same world). The root starts nothing of its own: it declares the five phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export; the start slice, the objective order and the slice sequence come from one run of the live capture (Xbox 360, build 51539) of this same world (provenance label capture); the flow inside a phase is read from row names and is ours or inferred wherever it says so. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order; the order here is the one that run shows them in. In that run the credits cinematic (activity 229) follows as a separate activity and is not part of this script. The mission's dialogue and music sequences, its cinematics and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: blast is slice set 16, ship 168 and ball 8). One run of the live capture (Xbox 360, build 51539; label capture) shows the party start in slice 16 and move 16, 168, 8. A phase's region here is the slice its first objective is served in: the first two phases in blast and the rest in ball. The capture is of one run: it gives the order and the slices, not timings, and no timing is taken from it.`,
  sliceNote: "# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants",
  phases: [
    {
      name: "goto_ship_phase",
      region: START,
      short: "go to the ship (the start)",
      comment: `the start, so once the party is ready the activity goes live here. One objective, goto_ship_trigger_volume_objective (a goto: done once its own trigger has fired; trigger firing is never on the wire), active in the start slice. The blast bundle's (${BLAST}, served on the entry to slice 16) first squads in the order one run of the live capture shows them change (the Fallen dropship squad, then the left and right Taken snipers) are placed as it starts and the objective waits for its trigger; they are not waited on (ours). The phase's door controller object is not written.`,
      objectives: ["goto_ship_trigger_volume_objective"],
      encs: [BLAST],
      body: `${READY}
goto_ship_trigger_volume_objective.announce()
${BLAST}.begin_start()
sleep_until(goto_ship_trigger_volume_objective.reached())
goto_ship_trigger_volume_objective.finish()`,
    },
    {
      name: "gantry_ball_phase",
      region: START,
      short: "the ball, the bridge, the gantry",
      comment: `the gantry. Three objectives in the order one run of the live capture shows them: goto_ball (a goto, active in slice 16, then 168, then 8), goto_bridge (a goto, slice 8) and gantry_objective (slice 8). The phase's elevator objective (elevator_objective) never appears in that run and is declared, never announced (open). The first objective places the blast bundle's next squads (the left and right Taken squads, then the centre anchor) and, once they are dead (ours), the ship bundle's (${SHIP}, served on the entry to slice 168) two psion squads, right then left; it is done once its trigger has fired. The ball's bundle (${BALL}, served on the entry to slice 8) holds the rest, in the order that run shows them: the elevator squad (placed once the bundle's elevator-spawn trigger has fired: inferred from the row name) and the two ambush groups (once the ambush trigger has fired: inferred), placed as the goto-bridge objective starts, which is done once its own trigger has fired; and the mid-section squads (once the mid-section spawn trigger has fired: inferred), placed as the gantry objective starts, which is done once they are dead (ours: nothing observed says what completes it). The phase's skip-gantry trigger (with its volume) and ball monitor are declared; what they gate is not observed. The pipes object, the gantry ghost link, the elevator device and the circuit-box nav point are not written.`,
      objectives: ["goto_ball", "elevator_objective", "goto_bridge", "gantry_objective"],
      decls: [["trigger_volume", "skip_gantry_volume"], ["player_trigger", "skip_gantry_trigger"]],
      monitors: ["ball_monitor"],
      encs: [BLAST, SHIP, BALL],
      body: `goto_ball.announce()
${BLAST}.begin_second()
sleep_until(${BLAST}.second_cleared())
${SHIP}.begin_psions()
sleep_until(${SHIP}.psions_cleared())
sleep_until(goto_ball.reached())
goto_ball.finish()
goto_bridge.announce()
${BALL}.begin_bridge()
sleep_until(goto_bridge.reached())
goto_bridge.finish()
gantry_objective.announce()
${BALL}.begin_gantry()
sleep_until(${BALL}.gantry_cleared())
gantry_objective.finish()`,
    },
    {
      name: "climb_ball_phase",
      region: "ball",
      short: "climb to the boss",
      comment: `the climb. One objective, goto_boss_trigger_volume_objective (a goto), active in slice 8. The phase's checkpoint objective (checkpoint_trigger_volume_objective) never appears in that run and is declared, never announced (open); the three gantry-fall triggers (pt_gantry_fall_a to pt_gantry_fall_c, with their volumes) are declared and what they gate is not observed. The ball's bundle's next squads, in the order one run of the live capture shows them change, are placed as the objective starts, each group once its trigger has fired (inferred from the row names: the ring spawn, the knight-ring spawn, the Taken-ring spawn and the lift spawn triggers): the two Fallen ring squads and the ring sniper; the first phalanx ring squad; the second phalanx ring squad; the lift sniper, lift squad, lift anchor and boss-kill squad. The objective is done once its own trigger has fired. The phase's two objects (the gantry arm and the elevator) are not written.`,
      objectives: ["goto_boss_trigger_volume_objective", "checkpoint_trigger_volume_objective"],
      trigs: ["pt_gantry_fall_a", "pt_gantry_fall_b", "pt_gantry_fall_c"],
      encs: [BALL],
      body: `goto_boss_trigger_volume_objective.announce()
${BALL}.begin_ring()
sleep_until(goto_boss_trigger_volume_objective.reached())
goto_boss_trigger_volume_objective.finish()`,
    },
    {
      name: "boss_ball_phase",
      region: "ball",
      short: "kill the boss",
      comment: `the boss. One objective, pf_gen_obj_boss (no trigger of its own), active in slice 8. The ball's bundle's last squads in the order one run of the live capture shows them change (the boss squad, the three psion boss squads, the three boss snipers) are placed once the bundle's boss trigger has fired (inferred from the row name) and the objective is done once the boss squad is dead (ours: that this is what it counts is inferred from the row names). The boss's shade performance is declared; what it does is not in the rows.`,
      objectives: ["pf_gen_obj_boss"],
      encs: [BALL],
      body: `pf_gen_obj_boss.announce()
${BALL}.begin_boss()
sleep_until(${BALL}.boss_cleared())
pf_gen_obj_boss.finish()`,
    },
    {
      name: "get_item_ball_phase",
      region: "ball",
      short: "take the stash (the end)",
      outro: true,
      comment: `the stash. One objective, pf_objective_button_loot (no trigger of its own), active in slice 8; the phase is the last of the run's type-60 order. Nothing observed says what completes the objective (the loot button is an object and filter pair the phase holds, not written): its wait is an open value of ours. The phase then waits a short time and completes the activity (in that run the credits cinematic, activity 229, follows as a separate activity: not part of this script). The lifetime then ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder).`,
      objectives: ["pf_objective_button_loot"],
      body: `pf_objective_button_loot.announce()
sleep(10)  # open value: ours, nothing observed says what completes the loot
pf_objective_button_loot.finish()
sleep(3)  # open value: ours
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: BLAST,
      id: 0x4a0f2dd9,
      header: `The blast: the bundle 0x4a0f2dd9 (slice set 16; no name found for it). Written: the squads one run of the live capture shows change, in that order: the Fallen dropship squad; the left and right Taken snipers; the left and right Taken squads; the centre anchor. Not written: the initial Fallen and Taken squads, the mid snipers, the skiff, the blight prefabs, the schism loop objects, the Taken fx object, the blight trigger, the dropship's entry and exit paths, the firing areas and the squad groups: one run of the live capture does not show them change and what places them is not in the rows.`,
      body(e) {
        return sections(e, {
          start: [{ p: ["dropship_fallen_squad"] }, { p: ["taken_sniper_left_squad", "taken_sniper_right_squad"] }],
          second: [{ pw: ["taken_left_squad01", "taken_right_squad01"] }, { pw: ["center_anchor_squad"] }],
        });
      },
    },
    {
      bundle: SHIP,
      id: 0x73410941,
      header: `The ship: the bundle 0x73410941 (slice set 168; no name found for it). Written: the squads one run of the live capture shows change, in that order: the right psion squad, then the left. Not written: the snipers, the anchors, the psion spawn trigger and volume, the hangar door and its device, the Taken fx object, the kill volumes, the firing areas and the squad group: one run of the live capture does not show them change and what places them is not in the rows.`,
      body(e) {
        return sections(e, { psions: [{ p: ["psion_right_squad"] }, { p: ["psion_left_squad"] }, { w: ["psion_right_squad", "psion_left_squad"] }] });
      },
    },
    {
      bundle: BALL,
      id: 0x9d6d5f70,
      header: `The ball: the bundle 0x9d6d5f70 (slice set 8; no name found for it). Written: the squads one run of the live capture shows change, in that order: the elevator squad; the second ambush sniper with the lower ambush squad, then the third ambush sniper with the anchor ambush squad; the Taken mid squads 1 and 2, the mid snipers (lower, upper), the mid anchor and the Fallen mid squad; the two Fallen ring squads and the ring sniper; the first then the second phalanx ring squad; the lift sniper, lift squad, lift anchor and boss-kill squad; the boss squad; the three psion boss squads; the boss snipers (centre, left, right); the ten triggers with volumes it crosses (the elevator, ambush, mid-section, ring, lift, knight-ring, Taken-ring, remove-elevator-squad and boss triggers and pt_ketch_peace_out), declared; and the shade performance, declared and not driven (its verbs are not in the rows). Not written: the first ambush sniper, the elevator objects, the ball elevators' devices, objects and monitors, the panels and crate devices, the ultra invulnerability hop-on and filters, the Taken fx object, the teleport point, the ketch monitor, the spawn overrides and the squad groups: one run of the live capture does not show them change and what places them is not in the rows. That the squads of a group belong to the trigger named for them is inferred from the row names (open).`,
      body(e) {
        e.trig(
          "elevator_spawn_trigger:elevator_spawn_volume",
          "ambush_trigger:ambush_volume",
          "midsecton_spawn_trigger:midsecton_spawn_volume",
          "spawn_ring_trigger:spawn_ring_volume",
          "knight_ring_spawn_trigger:knight_ring_spawn_volume",
          "taken_ring_spawn_trigger:taken_ring_spawn_volume",
          "lift_spawn_trigger:lift_spawn_volume",
          "remove_elevator_squad_trigger:remove_elevator_squad_volume",
          "boss_trigger:boss_volume",
          "pt_ketch_peace_out:tv_ketch_peace_out"
        );
        e.decl("performance", "shade_machine");
        return sections(e, {
          bridge: [
            { g: "elevator_spawn_trigger" },
            { p: ["elevator_squad"] },
            { g: "ambush_trigger" },
            { p: ["sniper_ambush_squad02", "lower_ambush_squad"] },
            { p: ["sniper_ambush_squad03", "anchor_ambush_squad"] },
          ],
          gantry: [
            { g: "midsecton_spawn_trigger" },
            { pw: ["taken_mid_squad01", "taken_mid_squad02", "sniper_mid_lower_squad", "sniper_mid_upper_squad", "anchor_mid_squad", "fallen_mid_squad"] },
          ],
          ring: [
            { g: "spawn_ring_trigger" },
            { p: ["fallen_ring_squad01", "fallen_ring_squad02", "sniper_ring_squad"] },
            { g: "knight_ring_spawn_trigger" },
            { p: ["phalanx_ring_squad01"] },
            { g: "taken_ring_spawn_trigger" },
            { p: ["phalanx_ring_squad02"] },
            { g: "lift_spawn_trigger" },
            { p: ["lift_sniper_squad", "lift_squad", "lift_anchor_squad", "boss_kill_squad"] },
          ],
          boss: [
            { g: "boss_trigger" },
            { p: ["boss_squad"] },
            { p: ["psion_boss_squad01", "psion_boss_squad02", "psion_boss_squad03"] },
            { p: ["sniper_boss_center_squad", "sniper_boss_left_squad", "sniper_boss_right_squad"] },
            { w: ["boss_squad"] },
          ],
        });
      },
    },
  ],
};

if (process.argv[1]?.endsWith("elevator.mjs")) console.log(JSON.stringify(buildBatch7(spec)));

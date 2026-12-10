// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { HDR, comment } from "../strike-gen/lib.mjs";
import { READY } from "../strike-gen/build.mjs";
import { CAPTURE_IDENTITY, buildBatch11, plainObjective, sections } from "./batch11_common.mjs";

export const W = "mission_microwave";
// No name was found for the mission's two encounter bundles (slice sets 0 and 8): each is a file named for its group id (ours).
const AIR = "bundle_d46e0aaa";
const BASE = "bundle_6bb0c6e1";

// The phase bundle's three objectives are rows that carry no phase prefix (track_shade_objective._player_objective, not
// <phase>.track_shade_objective...); each has an incoming and a completion line and no trigger.
const OBJECTIVE = plainObjective(W);
const obj = (name) => [OBJECTIVE.cls, name];

const POLYP = `${W}_polyp`;
const POLYP_CLASS = [
  POLYP,
  `${HDR.trim()}
#
# es\\${W}\\${POLYP}.esu
#
${comment(`A polyp as the bundle keeps it (rows polyps[i].o_blight, .o_polyp and .sq_taken, and encounter_c_polyp.*): the blight and polyp objects and the Taken squad that comes with them. The script raises the objects and places the squad. Our name for the class.`)}

object o_blight
object o_polyp
squad sq_taken

def raise():
    o_blight.create()
    o_polyp.create()
    sq_taken.place()

def dead():
    return sq_taken.alive_count() == 0
`,
];

export const spec = {
  world: W,
  phaseBundle: W,
  start: ["airfield", "airfield_phase"],
  pad: 24,
  binds: { 1: [["arena_trigger", "arena_volume"]], 2: [["lure_trigger", "lure_volume"]] },
  extraClasses: [[OBJECTIVE.cls, OBJECTIVE.text], POLYP_CLASS],
  encountersComment: `The encounters are the mission's own bundles (served in slice sets 0 and 8; the other slice sets serve the phase bundle only); no name was found for either, so each is a file named for its group id. Which phase and objective a squad belongs to is ours (inferred from the row names; see the README). The sequence rows of the phase bundle (dialogue and music) are not written.`,
  rootComment: `Fear's Embrace (world ${W}; activities 250, 251 and 252, which share the world). The root starts nothing of its own: it declares the three phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export. ${CAPTURE_IDENTITY("the phase names say airfield, base entrance and base boss, the encounters are lettered a to d and then the boss, and the two bundles of squads are served in the airfield and base slice sets")}. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: airfield is slice set 0, base slice set 8 and impactsite slice set 16; slice set 24's name was not found). The world's table starts in slice set 0, which is where the script starts; the live capture (Xbox 360, build 51539) shows the party start in slice set 8 (base), a known difference left as it is (the world table is not changed here, see the README).`,
  sliceNote: "# slices: inferred from the row names; the live capture (Xbox 360, build 51539) shows slice set 8 as the start (see the README); test targets, not constants",
  phases: [
    {
      name: "airfield_phase",
      region: "airfield",
      short: "the airfield (the start)",
      comment: `the start (inferred from the name: the airfield is the first place and its slice set holds the first two encounters), so once the party is ready the activity goes live here. One objective, track_shade_objective (no trigger of its own; its rows carry no phase prefix, so placing it in this phase is ours). The two airfield encounters of the other bundle (${AIR}), a and b, are fought one after the other as it starts (ours); it is done once the phase's trigger base_trigger, bound to the phase's location base, has fired (inferred from the names; trigger firing is never on the wire, so in game this wait would stall if the trigger never fires).`,
      objectives: [],
      instances: [obj("track_shade_objective")],
      decls: [["location", "base"], ["player_trigger", "base_trigger"]],
      userImport: ["base_trigger.import_only_bind(base)"],
      encs: [AIR],
      body: `${READY}
track_shade_objective.announce()
${AIR}.begin_a()
sleep_until(${AIR}.a_cleared())
${AIR}.begin_b()
sleep_until(${AIR}.b_cleared())
sleep_until(base_trigger.is_triggered())
track_shade_objective.finish()`,
    },
    {
      name: "base_entrance_phase",
      region: "base",
      short: "kill the Taken at the base entrance",
      comment: `the base entrance (inferred from the name). One objective, kill_taken_objective (no trigger of its own; its rows carry no phase prefix, so placing it in this phase is ours). The phase's arena trigger (arena_trigger, bound to arena_volume) is waited on, then the base bundle's (${BASE}) encounter c (the wizards, shadow, psions, centurion and the polyps) and encounter d are fought one after the other (ours); the objective is done once they are all dead. The arena door device and the dialogue sequences are not written.`,
      objectives: [],
      instances: [obj("kill_taken_objective")],
      decls: [["trigger_volume", "arena_volume"], ["player_trigger", "arena_trigger"]],
      encs: [BASE],
      body: `kill_taken_objective.announce()
sleep_until(arena_trigger.is_triggered())
${BASE}.begin_c()
sleep_until(${BASE}.c_cleared())
${BASE}.begin_d()
sleep_until(${BASE}.d_cleared())
kill_taken_objective.finish()`,
    },
    {
      name: "base_boss_phase",
      region: "base",
      short: "kill the shade (inferred last)",
      outro: true,
      comment: `the boss (inferred from the name; it is placed last). One objective, kill_shade_objective (no trigger of its own; its rows carry no phase prefix, so placing it in this phase is ours). The lure object is created and the phase's lure trigger (lure_trigger, bound to lure_volume) is waited on (inferred from the names), then the base bundle's (${BASE}) boss fight is run (the mines, vents, darkness pools and shade spawner, the boss with its minions and the three waves); the objective is done once the boss squad is dead (ours). The activity is then completed, and the lifetime ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder). The quarantine and dummy volumes are not written.`,
      objectives: [],
      instances: [obj("kill_shade_objective")],
      decls: [["object", "lure_object"], ["trigger_volume", "lure_volume"], ["player_trigger", "lure_trigger"]],
      encs: [BASE],
      body: `kill_shade_objective.announce()
lure_object.create()
sleep_until(lure_trigger.is_triggered())
${BASE}.begin_boss()
sleep_until(${BASE}.boss_cleared())
kill_shade_objective.finish()
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: AIR,
      id: 0xd46e0aaa,
      header: `The airfield: the bundle 0xd46e0aaa (slice set 0; no name found for it). Written: the squads of encounters a and b (the primary, secondary and anchor squads of a; the centurion, knight and phalanx squads of b), the Taken effect object and the two encounter triggers with their volumes. Encounter a is fought before b and inside an encounter the squads in the order primary, secondary, anchor (ours: inferred from the names). Not written: the firing areas and influencer sets, the squad groups, the psion utility, the objectives and the phalanx advance and kill volumes: nothing says what places them.`,
      body(e) {
        e.trig("encounter_a_trigger:encounter_a_trigger_volume", "encounter_b_trigger:encounter_b_trigger_volume");
        return sections(e, {
          a: [{ c: ["taken_fx_object"] }, { g: "encounter_a_trigger" }, { pw: ["encounter_a_primary_squads"] }, { pw: ["encounter_a_secondary_squads"] }, { pw: ["encounter_a_anchor_squads"] }],
          b: [{ g: "encounter_b_trigger" }, { pw: ["encounter_b_centurion_squad", "encounter_b_knight_squads"] }, { pw: ["encounter_b_phalanx_squad"] }],
        });
      },
    },
    {
      bundle: BASE,
      id: 0x6bb0c6e1,
      header: `The base: the bundle 0x6bb0c6e1 (slice set 8; no name found for it). Written: encounter c (two wizard squads, the shadow squad, two psion squads, the centurion squad, the four polyps and the encounter's own polyp, its trigger with its volume), encounter d (primary, anchor and secondary squads and the spawn owner), and the boss (the boss squad, its minions, the three waves, the quest, shadow, turret and ammo owner squads, the mines, the thermal vents, the darkness pools and the shade spawner). The order of the encounters (c, d, then the boss), the waves one after the other and what is placed with the boss are ours (inferred from the names). Not written: the floor toggles and volumes, the boss's teleport points and performance, the hop-on and its filter, the firing areas and influencer sets, the squad groups, the utility rows and the objectives: nothing says what places them.`,
      body(e) {
        e.trig("encounter_c_trigger:encounter_c_trigger_volume");
        e.obj("taken_fx_object", "thermal_vent_objects", "mine_objects", "darkness_pool_high_object", "darkness_pool_low_object", "shade_spawner_object");
        e.bools.push("c_done = false", "d_done = false", "boss_done = false");
        const fight = (...p) => `    ${e.P(...p)}\n    sleep_until(${e.D(...p)})`;
        return `def create_all(objs):
    for o in objs:
        o.create()

def begin_c():
    sc_c.wake()

script sc_c():
    taken_fx_object.create()
    sleep_until(encounter_c_trigger.is_triggered())
${fight("encounter_c_wizard_squads", "encounter_c_shadow_squad", "encounter_c_psion_squads", "encounter_c_centurion_squad")}
    for p in polyps:
        p.raise()
    encounter_c_polyp.raise()
    sleep_until(polyps_dead())
    c_done = true

def polyps_dead():
    for p in polyps:
        if not p.dead():
            return false
    return encounter_c_polyp.dead()

def c_cleared():
    return c_done

def begin_d():
    sc_d.wake()

script sc_d():
${fight("encounter_d_primary_squads", "encounter_d_spawn_owner_squad")}
${fight("encounter_d_secondary_squads")}
${fight("encounter_d_anchor_squads")}
    d_done = true

def d_cleared():
    return d_done

def begin_boss():
    sc_boss.wake()

script sc_boss():
    create_all(mine_objects)
    create_all(thermal_vent_objects)
    darkness_pool_high_object.create()
    darkness_pool_low_object.create()
    shade_spawner_object.create()
    ${e.P("boss_squad", "boss_shadow_squad", "boss_turret_squad", "boss_ammo_spawn_owner_squad", "boss_minion_squads")}
${fight("boss_wave_1_squads")}
${fight("boss_wave_2_squads")}
${fight("boss_wave_3_squads", "boss_quest_squad")}
    sleep_until(${e.D("boss_squad", "boss_shadow_squad", "boss_minion_squads")})
    boss_done = true

def boss_cleared():
    return boss_done`;
      },
      extraDecls: [`static_array<${POLYP}, 3> polyps`, `${POLYP} encounter_c_polyp`],
    },
  ],
};

if (process.argv[1]?.endsWith("microwave.mjs")) console.log(JSON.stringify(buildBatch11(spec)));

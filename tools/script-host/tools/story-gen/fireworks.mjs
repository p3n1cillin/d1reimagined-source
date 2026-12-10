// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY } from "../strike-gen/build.mjs";
import { NO_CAPTURE, buildBatch11, sections } from "./batch12_common.mjs";

export const W = "mission_fireworks";
// The mission's one encounter bundle (0x5a332d63, served in the world's one slice set); no name was found for it: it is a file named for
// its group id (ours). The region is named pvp_cosmobattle (the FNV-1 of that name equals the region hash).
const HILL = "bundle_5a332d63";
const REGION = "pvp_cosmobattle";

export const spec = {
  world: W,
  phaseBundle: W,
  start: [REGION, "phase_approach"],
  pad: 14,
  encountersComment: `The encounter is the mission's own bundle (0x5a332d63, served in the world's one slice set); no name was found for it, so it is a file named for its group id. Which phase and objective a squad belongs to is ours (inferred from the row names; see the README).`,
  rootComment: `Beauty in Delivery (world ${W}; activity 460). The root starts nothing of its own: it declares the three phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export. ${NO_CAPTURE("the phases are approach, defend and finale, and the objectives are approach, locate, defend, gjallarhorn and finale")}. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences and checkpoints are not written.`,
  regionsComment: `The world has one slice set (0) and so one region, pvp_cosmobattle (the FNV-1 of that name equals the region hash). Every phase is in it.`,
  sliceNote: "# slices: inferred from the row names (no capture); test targets, not constants",
  phases: [
    {
      name: "phase_approach",
      region: REGION,
      short: "approach the hill (the start)",
      comment: `the start (inferred from its name, approach), so once the party is ready the activity goes live here. One objective, pobj_approach (an incoming and a completion line, no trigger of its own). The encounter bundle (${HILL}) places the scouts, the highway snipers, the pikes, the bridge guards and the base guards in three groups, each once the one before is dead (ours). The objective is done when the phase's trigger pt_approach, bound to tv_approach, has fired (inferred from the names; in game this wait would stall if the trigger never fires) and the squads are dead. The nav point is not written.`,
      objectives: ["pobj_approach"],
      trigs: ["pt_approach"],
      encs: [HILL],
      body: `${READY}
pobj_approach.announce()
${HILL}.begin_approach()
sleep_until(pt_approach.is_triggered())
sleep_until(${HILL}.approach_cleared())
pobj_approach.finish()`,
    },
    {
      name: "phase_defend",
      region: REGION,
      short: "locate the hill, defend it",
      comment: `the hill (inferred from the names). Two objectives in the order of the export's rows (ours), pobj_locate and pobj_defend (each an incoming and a completion line, no trigger of its own). Locate is done when the phase's trigger pt_locate, bound to tv_locate, has fired (inferred; in game this wait would stall if the trigger never fires). Defend raises the Ghost's forge interaction (the phase's object o_ghost_forge_interactable with an interactable bound to it) and starts once a player has used it (ours); the Ghost's hack, the circle, the countdown hill and the seven heavy ammunition objects are raised, then the right, the centre, the centre's melee and the left waves (the encounter bundle's squads and skiffs, in the order of the export's enemy objectives; ours), each once the one before is dead. The defend's progress, warning and complete sequences, the nav point and the zone volume are not written.`,
      objectives: ["pobj_locate", "pobj_defend"],
      decls: [["object", "o_ghost_forge_interactable"], ["object", "o_ghost_hack"], ["object", "o_circle"], ["object", "o_countdown_hill"]],
      instances: [["interactable", "_use_forge"]],
      userImport: ["_use_forge.import_only_bind(o_ghost_forge_interactable)"],
      trigs: ["pt_locate"],
      encs: [HILL],
      body: `pobj_locate.announce()
sleep_until(pt_locate.is_triggered())
pobj_locate.finish()
pobj_defend.announce()
o_ghost_forge_interactable.create()
_use_forge.enable_all_players()
sleep_until(_use_forge.is_active())
o_ghost_hack.create()
o_circle.create()
o_countdown_hill.create()
${HILL}.raise_heavy()
${HILL}.begin_defend()
sleep_until(${HILL}.defend_cleared())
pobj_defend.finish()`,
    },
    {
      name: "phase_finale",
      region: REGION,
      short: "Gjallarhorn, the finale, the end (inferred last)",
      outro: true,
      comment: `the finale and the end of the mission (inferred last: nothing follows it by name). Two objectives in the order of the export's rows (ours), pobj_gjallarhorn (the weapon's interaction: the phase's object o_gjallarhorn_interactable with an interactable bound to it, and the encounter's prop; done once a player has used it) and pobj_finale (the Siva spider tanks, the pikes, the tank-dropping skiffs and the tower squads of the encounter bundle, placed in that order, each once the one before is dead; ours). Each has an incoming and a completion line and no trigger of its own. The activity is completed after it: the phase waits a short time and completes the activity, and the lifetime then ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder). The nav point and the sequences are not written.`,
      objectives: ["pobj_gjallarhorn", "pobj_finale"],
      decls: [["object", "o_gjallarhorn_interactable"]],
      instances: [["interactable", "_use_horn"]],
      userImport: ["_use_horn.import_only_bind(o_gjallarhorn_interactable)"],
      encs: [HILL],
      body: `pobj_gjallarhorn.announce()
${HILL}.raise_horn()
o_gjallarhorn_interactable.create()
_use_horn.enable_all_players()
sleep_until(_use_horn.is_active())
pobj_gjallarhorn.finish()
pobj_finale.announce()
${HILL}.begin_finale()
sleep_until(${HILL}.finale_cleared())
pobj_finale.finish()
sleep(3)  # open value: ours
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: HILL,
      id: 0x5a332d63,
      header: `The hill: the bundle 0x5a332d63 (the world's one slice set; no name found for it). Written: the seven heavy ammunition objects and the Gjallarhorn prop, and the squads in groups by their names (the approach: scouts, snipers, pikes, guards; the defend: the right, centre, centre melee and left waves with their three skiffs; the finale: two spider tanks with their shanks, four pikes, two tank-dropping skiffs and the tower's exploders and fodder). The groups, the order and which phase places which are ours (inferred from the names and the export's enemy objectives). Not written: the six enemy objectives, the squad members (pilots and tanks), the two skiff passengers, the path points of the skiffs (cps_*), the squad groups (sg_*), the firing areas and influencer sets: nothing says what places them.`,
      body(e) {
        e.obj("o_heavy", "o_gjallarhorn_prop");
        const text = sections(e, {
          approach: [
            { pw: [/^sq_scouts_/, /^sq_airplane_scouts_/, /^sq_depot_scouts_/] },
            { pw: ["sq_highway_snipers", "sq_pikes_right", "sq_pikes_left", "sq_bridge_guards"] },
            { pw: ["sq_base_guards_1", "sq_base_guards_2", "sq_tower_ledge", "sq_tower_snipers", "sq_tower_front"] },
          ],
          defend: [
            { pw: ["sq_skiff_defend_right", /^sq_right_(drop|depot)_/] },
            { pw: ["sq_skiff_defend_center", /^sq_center_(drop|tower)_/] },
            { pw: ["sq_tower_melee", "sq_clearing_melee"] },
            { pw: ["sq_skiff_defend_left", /^sq_left_(drop|tower)_/] },
          ],
          finale: [
            { pw: [/^sq_spidertank_\d$/, /^sq_spidertank_shanks_/] },
            { pw: [/^sq_pike_/, /^sq_skiff_tank_dropper_\d$/] },
            { pw: [/^sq_tower_exploders_/, /^sq_tower_fodder_/] },
          ],
        });
        return `def raise_heavy():
    for o in o_heavy:
        o.create()

def raise_horn():
    o_gjallarhorn_prop.create()

${text}`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("fireworks.mjs")) console.log(JSON.stringify(buildBatch11(spec)));

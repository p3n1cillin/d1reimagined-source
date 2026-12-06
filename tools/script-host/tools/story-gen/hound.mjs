// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY } from "../strike-gen/build.mjs";
import { NO_CAPTURE, buildBatch10, sections } from "./batch10_common.mjs";

export const W = "mission_hound";
// The mission's own bundles (each served in one slice set; the other slice bundles are shared with the other Plaguelands worlds or public
// and are not written). None has a name found: each is a file named for its group id (ours).
const ROCKETYARD = "bundle_79d0106b"; // slice 112 (rocketyard)
const FOUNDRY = "bundle_9d3694b6"; // slice 168
const BLUFF = "bundle_d8f569fa"; // slice 8
const BUNKER = "bundle_7aae6008"; // slice 32
const TRENCHES = "bundle_56182075"; // slice 160
// The slice sets of the foundry, the bluff and the bunker have no region name found: a phase there is in the region's hash.
const FOUNDRY_REGION = "0x4eeec4db"; // 1324270811
const BLUFF_REGION = "0xd14405b8"; // 3510896056
const BUNKER_REGION = "0x9dc7da06"; // 2647120390

const TANK = /^hound_trenches_(siva_tank|sivatank_skiff|skiff_|reinforce_|melee_)/;

export const spec = {
  world: W,
  phaseBundle: W,
  start: ["rocketyard", "phase_rocketyard_intro"],
  pad: 26,
  encountersComment: `The encounters are the mission's own bundles (each served in one slice set only); none has a name found, so each is a file named for its group id. Which phase and objective a squad belongs to is ours (inferred from the row names and the slice sets the bundles are served in; see the README). The other slice bundles are shared with the other Plaguelands worlds or public and are not written.`,
  rootComment: `The Plaguelands (world ${W}; activities 391 and 392 and the activities that name the same world). The root starts nothing of its own: it declares the six phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export. ${NO_CAPTURE("each phase's name, and its objectives' names and squads' names, say where it is: the rocketyard, the foundry, the bluff, the bunker and the trenches, and the mission's own bundles are served in one slice set each")}. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences, its cinematics and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: rocketyard is slice set 112 and turret 160; the names of slice sets 168, 8 and 32 were not found, so a phase there is in the region's hash: 0x4eeec4db, 0xd14405b8 and 0x9dc7da06). A phase's region is the slice set the bundle of its objectives is served in (inferred). The world's table has other slice sets whose bundles are shared with other worlds; they are not part of the script.`,
  sliceNote: "# slices: inferred from the row names (no capture); test targets, not constants",
  phases: [
    {
      name: "phase_rocketyard_intro",
      region: "rocketyard",
      short: "go to the foundry (the start)",
      comment: `the start (inferred from its name), so once the party is ready the activity goes live here. One objective, rocketyard_goto_foundry_obj (a volume with its own trigger): done when its trigger has fired (inferred from the row names; trigger firing is never on the wire, so in game this wait would stall if the trigger never fires). The rocketyard bundle (${ROCKETYARD}, slice 112) places its three squads as it starts (ours). The phase's dialogue trigger and ghost link are not written.`,
      objectives: ["rocketyard_goto_foundry_obj"],
      encs: [ROCKETYARD],
      body: `${READY}
rocketyard_goto_foundry_obj.announce()
${ROCKETYARD}.begin_rocketyard()
sleep_until(rocketyard_goto_foundry_obj.reached())
rocketyard_goto_foundry_obj.finish()`,
    },
    {
      name: "phase_foundry_arrival",
      region: FOUNDRY_REGION,
      short: "enter the foundry, kill, go to the bluff",
      comment: `the foundry. Three objectives in the order of their names (ours): foundry_interior_enter_plaguelands_generic_objective (no trigger of its own; an open value of ours completes it), foundry_interior_kill_ai_generic_objective (done once the foundry's interior squads are dead; inferred from the names) and foundry_goto_bluff_obj (a volume with its own trigger; done when it has fired, inferred; in game this wait would stall if the trigger never fires). The foundry bundle (${FOUNDRY}, slice 168) places the skiff squad with the first objective and the 14 interior squads with the second (ours).`,
      objectives: ["foundry_interior_enter_plaguelands_generic_objective", "foundry_interior_kill_ai_generic_objective", "foundry_goto_bluff_obj"],
      encs: [FOUNDRY],
      body: `foundry_interior_enter_plaguelands_generic_objective.announce()
${FOUNDRY}.begin_outside()
sleep(10)  # open value: ours, nothing observed says what completes the entry
foundry_interior_enter_plaguelands_generic_objective.finish()
foundry_interior_kill_ai_generic_objective.announce()
${FOUNDRY}.begin_interior()
sleep_until(${FOUNDRY}.interior_cleared())
foundry_interior_kill_ai_generic_objective.finish()
foundry_goto_bluff_obj.announce()
sleep_until(foundry_goto_bluff_obj.reached())
foundry_goto_bluff_obj.finish()`,
    },
    {
      name: "phase_bluff_plaguelands",
      region: BLUFF_REGION,
      short: "wait for the guns, go to the bunker",
      comment: `the bluff. Two objectives in the order of their names (ours): bluff_wait_until_guns_generic_objective (no trigger of its own; done once the bluff's five squads are dead, inferred) and bluff_goto_bunker_objective (a volume with its own trigger; done when it has fired, inferred; in game this wait would stall if the trigger never fires). The bluff bundle (${BLUFF}, slice 8) places its squads as the first objective starts (ours).`,
      objectives: ["bluff_wait_until_guns_generic_objective", "bluff_goto_bunker_objective"],
      encs: [BLUFF],
      body: `bluff_wait_until_guns_generic_objective.announce()
${BLUFF}.begin_bluff()
sleep_until(${BLUFF}.bluff_cleared())
bluff_wait_until_guns_generic_objective.finish()
bluff_goto_bunker_objective.announce()
sleep_until(bluff_goto_bunker_objective.reached())
bluff_goto_bunker_objective.finish()`,
    },
    {
      name: "phase_bunker_takedown",
      region: BUNKER_REGION,
      short: "the bunker",
      comment: `the bunker. Four objectives in the order of their names (ours): bunker_go_to_gun_obj (a volume with its own trigger), bunker_goto_shield_obj and bunker_destroy_generators_generic_obj (no trigger of their own) and bunker_go_to_trenches_obj (a volume with its own trigger). The two goto objectives are done when their triggers have fired (inferred; in game these waits would stall if the triggers never fire). The bunker bundle (${BUNKER}, slice 32) places its exterior squads as the first objective starts, its interior squads with the second (done once the exterior and interior squads are dead; inferred), the top squads and the second interior squad with the third (done once they are dead; ours). The phase's three dialogue triggers are not written.`,
      objectives: ["bunker_go_to_gun_obj", "bunker_goto_shield_obj", "bunker_destroy_generators_generic_obj", "bunker_go_to_trenches_obj"],
      encs: [BUNKER],
      body: `bunker_go_to_gun_obj.announce()
${BUNKER}.begin_exterior()
sleep_until(bunker_go_to_gun_obj.reached())
bunker_go_to_gun_obj.finish()
bunker_goto_shield_obj.announce()
${BUNKER}.begin_interior()
sleep_until(${BUNKER}.interior_cleared())
bunker_goto_shield_obj.finish()
bunker_destroy_generators_generic_obj.announce()
${BUNKER}.begin_top()
sleep_until(${BUNKER}.top_cleared())
bunker_destroy_generators_generic_obj.finish()
bunker_go_to_trenches_obj.announce()
sleep_until(bunker_go_to_trenches_obj.reached())
bunker_go_to_trenches_obj.finish()`,
    },
    {
      name: "phase_trenches_infiltrate",
      region: "turret",
      short: "the trenches' exterior, the AA guns",
      comment: `the trenches. Two objectives in the order of their names (ours): trenches_go_to_exterior_obj (a volume with its own trigger; done when it has fired, inferred; in game this wait would stall if the trigger never fires) and trenches_destroy_aaguns_generic_obj (no trigger of its own; done once the trench squads are dead, inferred). The trenches bundle (${TRENCHES}, slice 160) places its trench squads (the dreg, captain, Vandal and Servitor squads) as the second objective starts, one group after the other (ours); its tank, skiff, reinforcement and melee squads are placed by the next phase.`,
      objectives: ["trenches_go_to_exterior_obj", "trenches_destroy_aaguns_generic_obj"],
      encs: [TRENCHES],
      body: `trenches_go_to_exterior_obj.announce()
sleep_until(trenches_go_to_exterior_obj.reached())
trenches_go_to_exterior_obj.finish()
trenches_destroy_aaguns_generic_obj.announce()
${TRENCHES}.begin_trenches()
sleep_until(${TRENCHES}.trenches_cleared())
trenches_destroy_aaguns_generic_obj.finish()`,
    },
    {
      name: "phase_trenches_destroy",
      region: "turret",
      short: "kill the tank (inferred last)",
      outro: true,
      comment: `the end of the mission (inferred last: nothing follows it by name). One objective, trenches_kill_tank_generic_obj (no trigger of its own), done once the Siva tank's squad is dead (inferred from the names). The trenches bundle places the tank and its skiff squads, the three skiffs, the four reinforcement squads, the two melee squads and the reinforcement captain as it starts, one group after the other, each once the one before is dead (ours). The activity is completed after it: the phase waits a short time and completes the activity, and the lifetime then ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder).`,
      objectives: ["trenches_kill_tank_generic_obj"],
      encs: [TRENCHES],
      body: `trenches_kill_tank_generic_obj.announce()
${TRENCHES}.begin_tank()
sleep_until(${TRENCHES}.tank_cleared())
trenches_kill_tank_generic_obj.finish()
sleep(3)  # open value: ours
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: ROCKETYARD,
      id: 0x79d0106b,
      header: `The rocketyard: the bundle 0x79d0106b (slice set 112; no name found for it). Written: its three squads (a dreg, a Vandal and an exterior squad). Not written: the rocketyard enemy objective.`,
      body(e) {
        return sections(e, { rocketyard: [{ p: ["hound_rocketyard_dreg_2_squad", "hound_rocketyard_vandal_1_squad", "hound_rocketyard_exterior_squad"] }] });
      },
    },
    {
      bundle: FOUNDRY,
      id: 0x9d3694b6,
      header: `The foundry: the bundle 0x9d3694b6 (slice set 168; no name found for it). Written: its 16 squads (a skiff squad, 14 interior squads and the explosive shank squad). The split into outside and interior is inferred from the names (ours). Not written: the six progress, encounter and shank triggers (their volumes carry other names), the interior enemy objective: nothing says what places them.`,
      body(e) {
        return sections(e, {
          outside: [{ p: ["hound_foundry_skiff_1_squad"] }],
          interior: [{ pw: [/^hound_foundry_int_/, "hound_foundry_int_expl_shank_3_squad"] }],
        });
      },
    },
    {
      bundle: BLUFF,
      id: 0xd8f569fa,
      header: `The bluff: the bundle 0xd8f569fa (slice set 8; no name found for it). Written: its five squads (two Vandal squads and three shank squads). Not written: the shield barrier, the enemy objective and the three triggers (their volumes carry other names).`,
      body(e) {
        return sections(e, { bluff: [{ pw: ["hound_bluff_ext_vandal_2_squad", "hound_bluff_ext_shank_1_squad", "hound_bluff_ext_shank_3_squad", "hound_bluff_ext_shank_3_squad_2", "hound_bluff_ext_vandal_3_squad"] }] });
      },
    },
    {
      bundle: BUNKER,
      id: 0x7aae6008,
      header: `The bunker: the bundle 0x7aae6008 (slice set 32; no name found for it). Written: its 27 squads, in three groups by the names (nine exterior squads, 13 interior squads, four top squads and the second interior's left-front squad). The groups are ours. Not written: the shield barriers, the four enemy objectives and the four triggers (their volumes carry other names).`,
      body(e) {
        return sections(e, {
          exterior: [{ p: [/^hound_bunker_ext_/] }],
          interior: [{ pw: [/^hound_bunker_int_/] }],
          top: [{ pw: [/^hound_bunker_top_/, "hound_bunker_int2_leftfront_squad"] }],
        });
      },
    },
    {
      bundle: TRENCHES,
      id: 0x56182075,
      header: `The trenches: the bundle 0x56182075 (slice set 160; no name found for it). Written: its 30 squads, in two groups by the names: the trench squads (the three trench dreg squads, the captain, Vandal, Servitor and shank squads) and the tank squads (the Siva tank and its skiff squad, the three skiffs, the reinforcement squads, the melee squads and the reinforcement captain). The groups, the order and that each is placed once the one before is dead are ours. Not written: the scorch objects, the server light-up objects, the two enemy objectives and the three captain triggers (their volumes carry other names).`,
      body(e) {
        e.bools.push("trenches_done = false", "tank_done = false");
        const names = e.rows.rows.filter((r) => r.typeId === 1 && !r.name.includes(".")).map((r) => r.name);
        const tank = names.filter((n) => TANK.test(n));
        const trench = names.filter((n) => !TANK.test(n));
        const st = (list) => list.map((s) => `    ${e.P(...s)}\n    sleep_until(${e.D(...s)})`).join("\n");
        return `def begin_trenches():
    sc_trenches.wake()

script sc_trenches():
${st(trench.map((n) => [n]))}
    trenches_done = true

def trenches_cleared():
    return trenches_done

def begin_tank():
    sc_tank.wake()

script sc_tank():
${st(tank.map((n) => [n]))}
    tank_done = true

def tank_cleared():
    return tank_done`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("hound.mjs")) console.log(JSON.stringify(buildBatch10(spec)));

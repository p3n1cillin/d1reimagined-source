// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY } from "../strike-gen/build.mjs";
import { NO_CAPTURE, buildBatch11, sections } from "./batch14_common.mjs";

export const W = "mission_memory";
// The mission's four encounter bundles, one per region (hangar: slice set 80, graveyard: 56, breach: 16, highway: 88); no other world serves
// any of them. No name was found for any: each is a file named for its group id (ours). The bundles the other slice sets serve (and the
// world's music bundle, 0xf0e87875) are not written.
const HANGAR = "bundle_82e0ce44";
const GRAVE = "bundle_dc87362c";
const BREACH = "bundle_d04b35d2";
const HWY = "bundle_3d46de1e";

const SQ = (...n) => n;

export const spec = {
  world: W,
  phaseBundle: W,
  start: ["hangar", "phase_hinthangar"],
  pad: 24,
  encountersComment: `The encounters are the mission's own bundles, one per region (the hangar's is served in slice set 80, the graveyard's in 56, the breach's in 16 and the highway's in 88; no other world serves any of them); no name was found for any, so each is a file named for its group id. Which phase and objective a squad belongs to is ours (inferred from the row names; see the README). The music bundle (0xf0e87875) and the bundles the world's other slice sets serve are not written.`,
  rootComment: `A Khvostov Rising (world ${W}; activity 458). The root starts nothing of its own: it declares the five phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export. ${NO_CAPTURE("the phase rows are hinthangar, hintgraveyard, hintbreach, combatbreach and hinthighway, the order is ours, read from the names and the mission's story order, and is not the export's row order (the export lists hintgraveyard, combatbreach, hinthangar, hinthighway, hintbreach), and the bundles of four regions (hangar, graveyard, breach and highway) are served in slice sets of those names; the export lists the highway's two objectives as storm_ketch and gotorail, so their order, gotorail first, is read from their names and is ours")}. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. There is no end phase row: the last phase completes the activity. The mission's dialogue and music sequences and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the name equals the region hash: hangar is slice set 80, graveyard 56, breach 16 and highway 88). The world has 26 slice sets: the others are served by none of the phases and are not written. The first phase starts in hangar, the region of the first phase in the order we read from the names (inferred; not the export's row order); combatbreach is placed in breach (inferred: its rows are the breach's triggers, a volume named breach_treasure and a stash). The world table's start (slice set 0, a stand-in) is not changed here, see the README.`,
  sliceNote: "# slices: inferred from the row names (no capture); test targets, not constants",
  phases: [
    {
      name: "phase_hinthangar",
      region: "hangar",
      short: "the hangar (the start)",
      comment: `the start (inferred from the names and the mission's story order; not the export's row order), so once the party is ready the activity goes live here. One objective, pobj_hinthangar (an incoming and a completion line, no trigger of its own). The hangar bundle (${HANGAR}, slice set 80) places its five squads one after the other in the order of their names (the locker room, the overwatch, the computer room, the transition, the scan; ours), each once the one before is dead; the Ghost's pulse and the light beacon (the phase's objects) are raised when they are dead and the objective is done. The interactable object, the sequences, the monitor and the nav point are not written.`,
      objectives: ["pobj_hinthangar"],
      decls: [["object", "o_ghost_pulse"], ["object", "o_light_beacon"]],
      encs: [HANGAR],
      body: `${READY}
pobj_hinthangar.announce()
${HANGAR}.begin_hangar()
sleep_until(${HANGAR}.hangar_cleared())
o_ghost_pulse.create()
o_light_beacon.create()
pobj_hinthangar.finish()`,
    },
    {
      name: "phase_hintgraveyard",
      region: "graveyard",
      short: "the graveyard, chase the captain",
      comment: `the graveyard (inferred from the names). Two objectives in the order of their names (ours: go to the graveyard, chase the captain), pobj_gotograveyard and pobj_chasecaptain (each an incoming and a completion line, no trigger of its own). The graveyard bundle (${GRAVE}, slice set 56) places the ruins (the spider tank's squad, the two tank ruins and the power boxes) with the first and the street (the garage, the roof, the rushers and the two truck squads) and then the captain with the second, each group after the one before is dead (ours); the Ghost's pulse is raised with the first and the light beacon with the second. The escape timer, the interactable object and the sequences are not written.`,
      objectives: ["pobj_gotograveyard", "pobj_chasecaptain"],
      decls: [["object", "o_ghost_pulse"], ["object", "o_light_beacon"]],
      encs: [GRAVE],
      body: `pobj_gotograveyard.announce()
o_ghost_pulse.create()
${GRAVE}.begin_ruins()
sleep_until(${GRAVE}.ruins_cleared())
pobj_gotograveyard.finish()
pobj_chasecaptain.announce()
o_light_beacon.create()
${GRAVE}.begin_street()
sleep_until(${GRAVE}.street_cleared())
${GRAVE}.begin_boss()
sleep_until(${GRAVE}.boss_cleared())
pobj_chasecaptain.finish()`,
    },
    {
      name: "phase_hintbreach",
      region: "breach",
      short: "the breach, the fake boss",
      comment: `the breach (inferred from the names). Two objectives in the order of their names (ours: go to the breach, then hint the breach), pobj_goto_breach (done when the phase's trigger pt_breach_room has fired, bound to tv_breach_room; inferred from the names; in game this wait would stall if the trigger never fires) and pobj_hintbreach (each an incoming and a completion line, no trigger of its own). The Siva scan object is raised with the second, which waits for pt_breach_blood and then places the breach bundle's fake boss and its servitors (${BREACH}, slice set 16; ours) and is done when pt_breach_bosstrigger has fired and they are dead. The Siva interactable, the sequences, the monitor and the nav point are not written.`,
      objectives: ["pobj_goto_breach", "pobj_hintbreach"],
      decls: [["object", "o_siva_scan"]],
      trigs: ["pt_breach_room", "pt_breach_blood", "pt_breach_bosstrigger"],
      encs: [BREACH],
      body: `pobj_goto_breach.announce()
sleep_until(pt_breach_room.is_triggered())
pobj_goto_breach.finish()
pobj_hintbreach.announce()
o_siva_scan.create()
sleep_until(pt_breach_blood.is_triggered())
${BREACH}.begin_fake()
sleep_until(pt_breach_bosstrigger.is_triggered())
sleep_until(${BREACH}.fake_cleared())
pobj_hintbreach.finish()`,
    },
    {
      name: "phase_combatbreach",
      region: "breach",
      short: "the ambush and the stash",
      comment: `the fight in the breach (inferred from its name, combat; placed in the breach region because its rows are the breach's). Two objectives in the order of their names (ours: the combat, then the stash), pobj_combatbreach and pobj_stashbreach (each an incoming and a completion line, no trigger of its own). The breach bundle (${BREACH}) places the ambush (snipers, fodder, bouncers, pipe squads and the dropships in waves, then the servitors and the captain), each wave once the one before is dead (ours); then the fallen stash is raised and the second objective is done when the phase's trigger pt_breach_treasure has fired (inferred; in game this wait would stall if the trigger never fires). The nav point is not written.`,
      objectives: ["pobj_combatbreach", "pobj_stashbreach"],
      decls: [["object", "o_fallen_stash"]],
      trigs: ["pt_breach_treasure"],
      encs: [BREACH],
      body: `pobj_combatbreach.announce()
${BREACH}.begin_ambush()
sleep_until(${BREACH}.ambush_cleared())
pobj_combatbreach.finish()
pobj_stashbreach.announce()
o_fallen_stash.create()
sleep_until(pt_breach_treasure.is_triggered())
pobj_stashbreach.finish()`,
    },
    {
      name: "phase_hinthighway",
      region: "highway",
      short: "the highway, storm the ketch (inferred last)",
      outro: true,
      comment: `the highway and the end of the mission (inferred last: nothing follows it by name; the export has no end phase row). Two objectives, pobj_gotorail and then pobj_storm_ketch (ours: the export lists them the other way round, the names say go to the rail and then storm the ketch; each an incoming and a completion line, no trigger of its own). The highway bundle (${HWY}, slice set 88) places the way to the rail in groups, each once the one before is dead (ours); the rail's lean object is raised and the first objective is done when the phase's trigger pt_rail has fired (inferred; in game this wait would stall if the trigger never fires) and the squads are dead. The second waits for the bundle's pt_dropship and places the reinforcements, then waits for pt_gangplank and places the jumpers, the originals and the ketch's squads. The activity is completed after it: the phase waits a short time and completes the activity, and the lifetime then ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder). The sequences, the monitor and the nav points are not written.`,
      objectives: ["pobj_gotorail", "pobj_storm_ketch"],
      decls: [["object", "o_rail_lean_interactable"]],
      trigs: ["pt_rail"],
      encs: [HWY],
      body: `pobj_gotorail.announce()
o_rail_lean_interactable.create()
${HWY}.begin_approach()
sleep_until(pt_rail.is_triggered())
sleep_until(${HWY}.approach_cleared())
pobj_gotorail.finish()
pobj_storm_ketch.announce()
${HWY}.begin_reinforcements()
sleep_until(${HWY}.reinforcements_cleared())
${HWY}.begin_ketch()
sleep_until(${HWY}.ketch_cleared())
pobj_storm_ketch.finish()
sleep(3)  # open value: ours
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: HANGAR,
      id: 0x82e0ce44,
      header: `The hangar: the bundle 0x82e0ce44 (slice set 80; no name found for it). Written: the five squads (the locker room, the overwatch, the computer room, the transition and the scan), placed in the order of their names (ours). Not written: the main objective, the squad members, the firing areas and influencer sets: nothing says what places them.`,
      body(e) {
        return sections(e, {
          hangar: [
            { pw: SQ("sq_locker_room") }, { pw: SQ("sq_overwatch") }, { pw: SQ("sq_computer_room") }, { pw: SQ("sq_transition") }, { pw: SQ("sq_scan") },
          ],
        });
      },
    },
    {
      bundle: GRAVE,
      id: 0xdc87362c,
      header: `The graveyard: the bundle 0xdc87362c (slice set 56; no name found for it). Written: the ten squads, in three groups (the ruins: the spider tank's squad, the two tank ruins and the power boxes; the street: the garage, the roof, the rushers and the two truck squads; the captain), in the order of their names (ours). Not written: the two enemy objectives (chase and adds), the captain's boss actor, the escape timer, the firing areas and influencer sets: nothing says what places them.`,
      body(e) {
        return sections(e, {
          ruins: [{ pw: SQ("sq_spidertank_ruins", "sq_tank_ruins_1", "sq_tank_ruins_2", "sq_power_boxes") }],
          street: [{ pw: SQ("sq_garage", "sq_roof") }, { pw: SQ("sq_rushers", "sq_trucks", "sq_trucks_roof") }],
          boss: [{ pw: SQ("sq_captain_boss") }],
        });
      },
    },
    {
      bundle: BREACH,
      id: 0xd04b35d2,
      header: `The breach: the bundle 0xd04b35d2 (slice set 16; no name found for it). Written: the fake boss and the servitors, and the ambush in four waves (snipers and fodder; bouncers, pipe hoppers and the two dropships; more fodder, the pipe shanks and the two bombers; the catwalk and final servitors) and the captain: 25 squads. The groups and their order are ours (inferred from the names). Not written: the two test squads, the two trickle respawn squads, the highway barrier and the eleven Siva areas of denial (objects), the three enemy objectives (fake boss, ambush and boss ambush), the pilots' actor rows, the nanite swarm hop-on and its filter, the dropship path points, the firing areas and influencer sets: nothing says what places them.`,
      body(e) {
        return sections(e, {
          fake: [{ pw: SQ("sq_captain_boss_fake", "sq_servitors") }],
          ambush: [
            { pw: SQ("sq_sniper_near1", "sq_sniper_near2", "sq_sniper_far1", "sq_sniper_far2", "sq_fodder_near1", "sq_fodder_near2", "sq_fodder_far1", "sq_fodder_far2") },
            { pw: SQ("sq_bouncer_near", "sq_bouncer_far", "sq_pipe_hoppers", "sq_dropship_near", "sq_dropship_far") },
            { pw: SQ("sq_fodder_near3", "sq_fodder_far3", "sq_fodder_far4", "sq_fodder_far5", "sq_pipe_shanks", "sq_dropship_bomber", "sq_dropship_bomber_reverse") },
            { pw: SQ("sq_servitor_catwalk", "sq_servitor_final") },
            { pw: SQ("sq_captain_boss") },
          ],
        });
      },
    },
    {
      bundle: HWY,
      id: 0x3d46de1e,
      header: `The highway: the bundle 0x3d46de1e (slice set 88; no name found for it). Written: the 17 squads in three sections (the way to the rail, in five groups; the reinforcements and their dropship, on pt_dropship; the jumpers, the originals and the ketch's four squads, on pt_gangplank) and the two player triggers with their volumes (that each gates the squads of its section is inferred from the names). The order is ours. Not written: the two enemy objectives (main and highway), the ketch door device, the dropships' pilots and entry and exit points, the monitor pm_highway, the firing areas and influencer sets: nothing says what places them.`,
      body(e) {
        e.trig("pt_dropship", "pt_gangplank");
        return sections(e, {
          approach: [
            { pw: SQ("sq_snowpit", "sq_busstop") }, { pw: SQ("sq_wallcliff", "sq_carchannel") }, { pw: SQ("sq_cliffrock", "sq_ramp") },
            { pw: SQ("sq_pedestal", "sq_pedestaldropship") }, { pw: SQ("sq_lake") },
          ],
          reinforcements: [{ g: "pt_dropship" }, { pw: SQ("sq_reinforcementsdropship", "sq_reinforcements") }],
          ketch: [
            { g: "pt_gangplank" }, { pw: SQ("sq_gangplank_jumpers", "sq_the_originals") },
            { pw: SQ("sq_ketch_sniper", "sq_ketch_gang", "sq_ketch_cargo_snipers", "sq_ketch_melee") },
          ],
        });
      },
    },
  ],
};

if (process.argv[1]?.endsWith("memory.mjs")) console.log(JSON.stringify(buildBatch11(spec)));

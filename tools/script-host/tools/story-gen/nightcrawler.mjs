// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY } from "../strike-gen/build.mjs";
import { NO_CAPTURE, buildBatch11, prefabClass } from "./batch13_common.mjs";

export const W = "quest_nightcrawler";
// The mission's three encounter bundles (the wormway bundle is served in slice set 112, the other two in slice set 40). No name was found
// for any: each is a file named for its group id (ours).
const WORM = "bundle_94725a35"; // slice 112 (wormway)
const HALLS = "bundle_651ac41f"; // slice 40 (lowercitadel)
const DECK = "bundle_49082d24"; // slice 40 (lowercitadel)

// A dropship prefab with one squad and its dropship (rows <name>._squad[0] and <name>._dropship_squad).
const P1S = prefabClass(W, 1, true);

const st = (e, list) => list.map((s) => `    ${e.P(...s)}\n    sleep_until(${e.D(...s)})`).join("\n");

export const spec = {
  world: W,
  phaseBundle: W,
  start: ["wormway", "phase_wormway"],
  pad: 24,
  extraClasses: [P1S],
  encountersComment: `The encounters are the mission's own bundles (one served in slice set 112, two in slice set 40); no name was found for any, so each is a file named for its group id. Which phase and objective a squad belongs to is ours (inferred from the row names and the slice sets the bundles are served in; see the README). The bundles of the other slice sets are not written.`,
  rootComment: `The Archon-Slayer (world ${W}; activity 222). The root starts nothing of its own: it declares the three phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export. ${NO_CAPTURE("the phase rows are wormway, lowercitadel and lowercitadel_end, the export lists them in that order, and the bundles of the two regions are served in slice sets of those names")}. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the name equals the region hash: wormway is slice set 112 and lowercitadel is slice set 40). The world has 13 slice sets: the other eleven (among them hellmouth, strength, uppercitadel and wisdom, whose names also equal their hashes) are served by none of the three phases and are not written. The first phase starts in wormway, the region of the first phase row in the export (inferred); the world table's start (slice set 24, a stand-in) is not changed here, see the README.`,
  sliceNote: "# slices: inferred from the row names (no capture); test targets, not constants",
  phases: [
    {
      name: "phase_wormway",
      region: "wormway",
      short: "the turret, kill the thrall (the start)",
      comment: `the start (inferred from the order of the export's rows), so once the party is ready the activity goes live here. Two objectives in the order of their names (ours): turret_trigger_volume_objective (an incoming and a completion line and a volume of its own; done when its trigger has fired, inferred; in game this wait would stall if the trigger never fires) and kill_thrall_generic_objective (an incoming and a completion line, no trigger). The wormway bundle (${WORM}, slice 112) places the first wave (the left and right squads) with the first objective and the rest (the mid squads, the wizards and the two dropships) with the second, each step after the one before is dead (ours). The objective is done once every squad is dead.`,
      objectives: ["turret_trigger_volume_objective", "kill_thrall_generic_objective"],
      encs: [WORM],
      body: `${READY}
turret_trigger_volume_objective.announce()
${WORM}.begin_front()
sleep_until(turret_trigger_volume_objective.reached())
turret_trigger_volume_objective.finish()
kill_thrall_generic_objective.announce()
sleep_until(${WORM}.front_cleared())
${WORM}.begin_rest()
sleep_until(${WORM}.rest_cleared())
kill_thrall_generic_objective.finish()`,
    },
    {
      name: "phase_lowercitadel",
      region: "lowercitadel",
      short: "the ledge, kill the captain",
      comment: `the lower citadel (inferred: second in the export's rows; its bundles are served in slice set 40). Two objectives in the order of their names (ours): ledge_trigger_volume_objective (a volume of its own; done when its trigger has fired, inferred; in game this wait would stall if the trigger never fires) and kill_captain_generic_objective. The halls bundle (${HALLS}) places the wormway squad and the wisdom and strength halls (each hall on the trigger of its own name, ours) with the first objective; the second waits for the halls, then places the arena (${HALLS}) and the deck and the captain's chamber (${DECK}) one after the other, each once the one before is dead (ours). The objective is done once the captain's squad is dead.`,
      objectives: ["ledge_trigger_volume_objective", "kill_captain_generic_objective"],
      encs: [HALLS, DECK],
      body: `ledge_trigger_volume_objective.announce()
${HALLS}.begin_halls()
sleep_until(ledge_trigger_volume_objective.reached())
ledge_trigger_volume_objective.finish()
kill_captain_generic_objective.announce()
sleep_until(${HALLS}.halls_cleared())
${HALLS}.begin_arena()
sleep_until(${HALLS}.arena_cleared())
${DECK}.begin_deck()
sleep_until(${DECK}.deck_cleared())
${DECK}.begin_captain()
sleep_until(${DECK}.captain_cleared())
kill_captain_generic_objective.finish()`,
    },
    {
      name: "phase_lowercitadel_end",
      region: "lowercitadel",
      short: "the end (inferred last)",
      outro: true,
      comment: `the end of the mission (inferred: the phase row has no objective and no other row; it is last in the export's rows by its name). The phase waits a short time and completes the activity. The lifetime then ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder).`,
      objectives: [],
      body: `sleep(3)  # open value: ours
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: WORM,
      id: 0x94725a35,
      header: `The wormway: the bundle 0x94725a35 (slice set 112; no name found for it). Written: the ten squads (the left, right and mid squads and the two wizards) and the two dropship prefabs (sp_drop_a and sp_drop_b: each one squad and its dropship). The order is ours (inferred from the names: the left and right squads first, the mid squads and the wizards next, the dropships last). Not written: the door object, the prefabs' objectives, monitors, volumes and paths, the enemy objective, the squad groups, the firing areas and influencer sets: nothing says what places them.`,
      extraDecls: [`${W}_prefab1_ship sp_drop_a`, `${W}_prefab1_ship sp_drop_b`],
      body(e) {
        e.bools.push("front_done = false", "rest_done = false");
        const step = (inst) => `    ${inst}.place_all()\n    sleep_until(${inst}.dead())`;
        return `def begin_front():
    sc_front.wake()

script sc_front():
${st(e, [["sq_left_1_a", "sq_right_1_a"], ["sq_left_1_b", "sq_right_1_b"]])}
    front_done = true

def front_cleared():
    return front_done

def begin_rest():
    sc_rest.wake()

script sc_rest():
${st(e, [["sq_mid_l_1_a", "sq_mid_r_1_a"], ["sq_mid_l_2_a", "sq_mid_r_2_a"], ["sq_wiz_l", "sq_wiz_r"]])}
${step("sp_drop_a")}
${step("sp_drop_b")}
    rest_done = true

def rest_cleared():
    return rest_done`;
      },
    },
    {
      bundle: HALLS,
      id: 0x651ac41f,
      header: `The halls and the arena: the bundle 0x651ac41f (slice set 40; no name found for it). Written: the 16 squads (the wormway squad, the wisdom and strength halls with their transition, wave and dropship squads and the arena's three squads) and the five player triggers with volumes that share a name with a squad (pt_wisdom_hall, pt_wisdom_wave, pt_strength_hall, pt_dropship_wisdom and pt_dropship_strength; that each gates the squads of its name is inferred). Not written: the strike front and bouncers triggers and the strength bouncers trigger, the ten dynamic objects, the loot monitor and filter, the lower citadel monitor and location, the ambush objective, the squad groups, the firing areas and influencer sets, the kill volumes, the bubble volume and the dropship paths and the globals: nothing says what places them.`,
      body(e) {
        e.trig("pt_wisdom_hall", "pt_wisdom_wave", "pt_strength_hall", "pt_dropship_wisdom", "pt_dropship_strength");
        e.bools.push("wisdom_done = false", "strength_done = false", "arena_done = false");
        return `def begin_halls():
    sc_wisdom.wake()
    sc_strength.wake()

script sc_wisdom():
    sleep_until(pt_wisdom_hall.is_triggered())
${st(e, [["sq_hall_wisdom"], ["sq_wisdom_trans"]])}
    sleep_until(pt_wisdom_wave.is_triggered())
${st(e, [["sq_wisdom_wave1"], ["sq_wisdom_wave2"]])}
    sleep_until(pt_dropship_wisdom.is_triggered())
${st(e, [["sq_drop_wisdom", "sq_drop_wisdom_cutter"]])}
    wisdom_done = true

script sc_strength():
    ${e.P("sq_wormway")}
    sleep_until(${e.D("sq_wormway")})
    sleep_until(pt_strength_hall.is_triggered())
${st(e, [["sq_hall_strength"], ["sq_strength_trans"], ["sq_strength_wave1"], ["sq_strength_wave2"]])}
    sleep_until(pt_dropship_strength.is_triggered())
${st(e, [["sq_drop_strength", "sq_drop_strength_cutter"]])}
    strength_done = true

def halls_cleared():
    return wisdom_done and strength_done

def begin_arena():
    sc_arena.wake()

script sc_arena():
${st(e, [["sq_arena"], ["sq_arena_minions"], ["sq_arena_minions_2"]])}
    arena_done = true

def arena_cleared():
    return arena_done`;
      },
    },
    {
      bundle: DECK,
      id: 0x49082d24,
      header: `The deck and the captain's chamber: the bundle 0x49082d24 (slice set 40; no name found for it). Written: the squads (the captain's, the two dreg squads, the deck squads left, right, high left, high right, high mid and mid, the three captain squads, the chamber squad, the ultra and its add and the skiff), the two dropship prefabs (sp_drop_a and sp_drop_b: each one squad and its dropship) and the skiff's monitor with its volume (the skiff waits on it, inferred from the names). The order, and that the deck comes before the captain's chamber, are ours. Not written: the main objective, the prefabs' objectives, monitors, volumes and paths, the skiff's control point, the squad groups, the firing areas and influencer sets: nothing says what places them.`,
      extraDecls: [`${W}_prefab1_ship sp_drop_a`, `${W}_prefab1_ship sp_drop_b`, "trigger_volume tv_skiff", "player_monitor pm_skiff bind(tv_skiff)"],
      body(e) {
        e.bools.push("deck_done = false", "captain_done = false");
        const step = (inst) => `    ${inst}.place_all()\n    sleep_until(${inst}.dead())`;
        return `def begin_deck():
    sc_deck.wake()

script sc_deck():
${st(e, [["dreg_squads", "sq_left", "sq_right"], ["sq_hi_left", "sq_hi_right", "sq_hi_mid"], ["sq_mid"]])}
${step("sp_drop_a")}
${step("sp_drop_b")}
    sleep_until(pm_skiff.test_any_inside())
${st(e, [["sq_skiff_a"]])}
    deck_done = true

def deck_cleared():
    return deck_done

def begin_captain():
    sc_captain.wake()

script sc_captain():
${st(e, [["sq_chamber_int_a"], ["sq_cap_a", "sq_cap_b", "sq_cap_c"], ["sq_ultra", "sq_ultra_add"], ["captain_squad"]])}
    captain_done = true

def captain_cleared():
    return captain_done`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("nightcrawler.mjs")) console.log(JSON.stringify(buildBatch11(spec)));

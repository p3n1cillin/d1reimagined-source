// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY } from "../strike-gen/build.mjs";
import { INTERACT_CLASS } from "./common.mjs";
import { CUTSCENE_CLASS, NO_CAPTURE, buildBatch11, sections } from "./batch12_common.mjs";

export const W = "mission_marathon_titan";
// No name was found for the phase bundle (0xd21c7894), so the root names it by its group id; none was found for the mission's encounter
// bundle (0x9bbee020) either: it is a file named for its group id (ours). The region has no name found: the world's two slice sets
// (0 and 1) share one hash, 0xEF476688, which the script writes.
const PHASES = 0xd21c7894;
const REGION = "0xEF476688";
const FORGE = "bundle_9bbee020";

const ambush = (...n) => n.map((x) => `sq_ambush${x}`);
const clouds = (...n) => n.map((x) => `sq_ambush_cloud${x}`);

export const spec = {
  world: W,
  phaseBundle: PHASES,
  rootBundle: PHASES,
  start: [REGION, "phase_solarforge_goto"],
  pad: 30,
  mbinds: { 0: [["pm_enter_forge", "tv_enter_forge"]] },
  extraClasses: [
    [`${W}_cutscene`, CUTSCENE_CLASS(W)],
    [`${W}_interact`, INTERACT_CLASS(W, "Used by the two laser placements (pf_placement_activate_laser and pf_placement_focus_laser).")],
  ],
  encountersComment: `The encounter is the mission's own bundle (0x9bbee020, served in slice set 0; slice set 1 serves the phase bundle, a dialogue bundle and the world's group only); no name was found for it, so it is a file named for its group id. Which phase and objective a squad belongs to is ours (inferred from the row names; see the README). The mission's dialogue bundle (0xc17d6719) is not written.`,
  rootComment: `Bound by Fire (world ${W}; activity 248). The root starts nothing of its own: it declares the five phase rows of its bundle (0xd21c7894; no name was found for it, so the bundle is named by its group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export. ${NO_CAPTURE("the phase rows are solarforge_goto (go to the forge), solarforge_activate (the two lasers), solarforge_cinematic, solarforge_kill and solarforge_end; the order of the first two is ours, as the export lists the lasers' phase first")}. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences and checkpoints are not written.`,
  regionsComment: `The world's two slice sets, 0 and 1, share one region hash (0xEF476688; no name was found for it, so the script writes the hash). Slice set 0 also serves the encounter bundle; slice set 1 serves the phase bundle, a dialogue bundle and the world's group only. Every phase is in the one region (the world table's start, slice set 0, is not changed here, see the README).`,
  sliceNote: "# slices: inferred from the row names (no capture); test targets, not constants",
  phases: [
    {
      name: "phase_solarforge_goto",
      region: REGION,
      short: "go to the forge (the start)",
      comment: `the start (inferred from its name, goto), so once the party is ready the activity goes live here. One objective, pf_obj_goto_forge (an incoming and a completion line, no trigger of its own). The forge object and the ghost scan sphere are raised and the objective is done when the phase's monitor pm_enter_forge, bound to the volume tv_enter_forge (inferred from the names; in game this wait would stall if nobody enters the volume), sees a player inside. The action point ap_forge is not written.`,
      objectives: ["pf_obj_goto_forge"],
      decls: [["trigger_volume", "tv_enter_forge"], ["player_monitor", "pm_enter_forge"]],
      encs: [FORGE],
      body: `${READY}
pf_obj_goto_forge.announce()
${FORGE}.raise_forge()
sleep_until(pm_enter_forge.test_any_inside())
pf_obj_goto_forge.finish()`,
    },
    {
      name: "phase_solarforge_activate",
      region: REGION,
      short: "activate the laser, focus the laser",
      comment: `the lasers (inferred from the names). Two objectives in the order of their names (ours: activate, then focus), pf_obj_activate_laser and pf_obj_focus_laser (each an incoming and a completion line, no trigger of its own). Each has a placement in the encounter bundle (an object with an interactable): the objective is done once a player has used it and the squads the laser brings (ours) are dead; the first laser's four beam objects (o_laser1a to d) are raised with the first, the second's two (o_laser2a and b) with the second. The nav points are not written.`,
      objectives: ["pf_obj_activate_laser", "pf_obj_focus_laser"],
      encs: [FORGE],
      body: `pf_obj_activate_laser.announce()
${FORGE}.begin_activate()
sleep_until(${FORGE}.activate_used())
sleep_until(${FORGE}.lasers1_cleared())
pf_obj_activate_laser.finish()
pf_obj_focus_laser.announce()
${FORGE}.begin_focus()
sleep_until(${FORGE}.focus_used())
sleep_until(${FORGE}.lasers2_cleared())
pf_obj_focus_laser.finish()`,
    },
    {
      name: "phase_solarforge_cinematic",
      region: REGION,
      short: "the forge is lit (cinematic)",
      comment: `the cinematic after the lasers (inferred from its name and its place in the export's rows, before the kill). The phase holds only the cinematic pf_135e_ham and no objective. The phase's cinematic object (solar_forge_cine) and the forge's spark are raised, the cinematic is played and waited on; what it shows is not written (the playback is not observable).`,
      objectives: [],
      decls: [["object", "solar_forge_cine"]],
      instances: [[`${W}_cutscene`, "pf_135e_ham"]],
      encs: [FORGE],
      body: `solar_forge_cine.create()
${FORGE}.light_forge()
pf_135e_ham.play()
sleep_until(pf_135e_ham.done())`,
    },
    {
      name: "phase_solarforge_kill",
      region: REGION,
      short: "kill the Vex",
      comment: `kill the Vex (inferred from the objective's name, pf_obj_kill_vex; an incoming and a completion line, no trigger of its own). The encounter's eight ambush squads and their eight cloud squads are placed in two groups, each once the one before is dead (ours); the objective is done when they are dead. The infinite super hop-on is not written.`,
      objectives: ["pf_obj_kill_vex"],
      encs: [FORGE],
      body: `pf_obj_kill_vex.announce()
${FORGE}.begin_ambush()
sleep_until(${FORGE}.ambush_cleared())
pf_obj_kill_vex.finish()`,
    },
    {
      name: "phase_solarforge_end",
      region: REGION,
      short: "the end (inferred last)",
      outro: true,
      comment: `the end of the mission (inferred: the phase row has no objective and no other row). The phase waits a short time and completes the activity. The lifetime then ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder).`,
      objectives: [],
      body: `sleep(3)  # open value: ours
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: FORGE,
      id: 0x9bbee020,
      header: `The solar forge: the bundle 0x9bbee020 (slice set 0; no name found for it). Written: the forge object, its spark and the ghost scan sphere, the six laser beam objects, the three beam squads (one focus, two emitters), the eight ambush squads with their eight cloud squads, and the two laser placements (pf_placement_activate_laser and pf_placement_focus_laser, each an object with an interactable). The first emitter with the first laser, the second emitter and the focus squad with the second, and the ambush squads in two groups of four are ours (inferred from the names). Not written: the two enemy objectives (obj_pre_forge and obj_ambush), the squad members (the goblins and clouds), the three devices (d_*), the two laser activation sequences, the laser origins, the squad group, the firing areas and influencer sets: nothing says what places them.`,
      extraDecls: [`${W}_interact pf_placement_activate_laser`, `${W}_interact pf_placement_focus_laser`],
      body(e) {
        e.obj("o_solar_forge", "o_ghost_scan_sphere", "o_solar_forge_spark");
        const text = sections(e, {
          lasers1: [{ pw: ["sq_beam_emitter01"] }, { c: ["o_laser1a", "o_laser1b", "o_laser1c", "o_laser1d"] }],
          lasers2: [{ pw: ["sq_beam_emitter02", "sq_beam_focus01"] }, { c: ["o_laser2a", "o_laser2b"] }],
          ambush: [
            { pw: [...ambush("01", "02", "03", "04"), ...clouds("01", "02", "03", "04")] },
            { pw: [...ambush("05", "06", "07", "08"), ...clouds("05", "06", "07", "08")] },
          ],
        });
        return `def raise_forge():
    o_solar_forge.create()
    o_ghost_scan_sphere.create()

def light_forge():
    o_solar_forge_spark.create()

def begin_activate():
    pf_placement_activate_laser.arm()
    begin_lasers1()

def activate_used():
    return pf_placement_activate_laser.used()

def begin_focus():
    pf_placement_focus_laser.arm()
    begin_lasers2()

def focus_used():
    return pf_placement_focus_laser.used()

${text}`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("titan.mjs")) console.log(JSON.stringify(buildBatch11(spec)));

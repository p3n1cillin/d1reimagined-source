// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY } from "../strike-gen/build.mjs";
import { CAPTURE_IDENTITY, CUTSCENE_CLASS, buildBatch11, sections } from "./batch11_common.mjs";

export const W = "mission_marathon_warlock";
// No name was found for the phase bundle (0x9b7e4984), so the root names it by its group id; none was found for the mission's three
// encounter bundles either: each is a file named for its group id (ours). The region has no name found either: the world's two slice
// sets (0 and 1) share one hash, 0xB5B5F1FE, which the script writes.
const PHASES = 0x9b7e4984;
const REGION = "0xB5B5F1FE";
const MEDITATE = "bundle_89f003d7";
const ENCOUNTERS = "bundle_5520742a";
const LEAD = "bundle_81a527d2";

const CREATE_ALL = `def create_all(objs):
    for o in objs:
        o.create()`;

export const spec = {
  world: W,
  phaseBundle: PHASES,
  rootBundle: PHASES,
  start: [REGION, "cleanse_arc_01_phase"],
  pad: 32,
  binds: { 1: [["pm_cutscene_trigger", "_tr_cutscene_volume"]] },
  mbinds: { 0: [["pm_meditate_volume_1", "_tr_objective_volume_1"], ["pm_meditate_volume_2", "_tr_objective_volume_2"], ["pm_meditate_volume_3", "_tr_objective_volume_3"]] },
  extraClasses: [[`${W}_cutscene`, CUTSCENE_CLASS(W)]],
  encountersComment: `The encounters are the mission's own bundles (slice set 0; slice set 1 serves the phase bundle only); no name was found for any, so each is a file named for its group id. Which phase and objective a squad belongs to is ours (inferred from the row names; see the README). The ambient lightning effect objects and the music sequence of the phase bundle are not written.`,
  rootComment: `Bottle the Arc (world ${W}; activity 249). The root starts nothing of its own: it declares the four phase rows of its bundle (0x9b7e4984; no name was found for it, so the bundle is named by its group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export. ${CAPTURE_IDENTITY("the phase rows are numbered 01 to 03 (cleanse, attune and unleash the arc) and the cinematic phase is numbered 02a, so it follows 02")}. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences and checkpoints are not written.`,
  regionsComment: `The world's two slice sets, 0 and 1, share one region hash (0xB5B5F1FE; no name was found for it, so the script writes the hash). The live capture (Xbox 360, build 51539) shows the party start in slice 1, which serves the phase bundle only; the world's table starts in slice 0, which serves the encounter bundles as well. Both have the one region, so every phase is in it and the difference does not change the script (the world table is not changed here, see the README).`,
  sliceNote: "# slices: one region for both slice sets of the world; the live capture (Xbox 360, build 51539) shows slice 1 as the start; test targets, not constants",
  phases: [
    {
      name: "cleanse_arc_01_phase",
      region: REGION,
      short: "cleanse the arc: three meditations (the start)",
      comment: `the start (inferred from its number, 01), so once the party is ready the activity goes live here. One objective, pf_obj_cleanse_arc (an incoming and a completion line, no trigger of its own). The ambient squads of the meditation bundle (${MEDITATE}) are placed as it starts, then the three meditation sites in the order of their numbers (ours): at each the site's effect object is created, its dropship squad placed and, once its encounter trigger has fired, its squad placed and fought; each site is done when a player has entered the phase's volume over it (the phase's monitors pm_meditate_volume_1 to 3, bound to _tr_objective_volume_1 to 3 by their numbers, inferred; in game these waits would stall if nobody enters) and its squad is dead. The meditation progress monitors, the respawn squads, the later meditation sequences and the nav points are not written.`,
      objectives: ["pf_obj_cleanse_arc"],
      decls: [
        ["trigger_volume", "_tr_objective_volume_1"], ["player_monitor", "pm_meditate_volume_1"],
        ["trigger_volume", "_tr_objective_volume_2"], ["player_monitor", "pm_meditate_volume_2"],
        ["trigger_volume", "_tr_objective_volume_3"], ["player_monitor", "pm_meditate_volume_3"],
      ],
      encs: [MEDITATE],
      body: `${READY}
pf_obj_cleanse_arc.announce()
${MEDITATE}.begin_ambient()
${MEDITATE}.begin_site1()
sleep_until(pm_meditate_volume_1.test_any_inside())
sleep_until(${MEDITATE}.site1_cleared())
${MEDITATE}.begin_site2()
sleep_until(pm_meditate_volume_2.test_any_inside())
sleep_until(${MEDITATE}.site2_cleared())
${MEDITATE}.begin_site3()
sleep_until(pm_meditate_volume_3.test_any_inside())
sleep_until(${MEDITATE}.site3_cleared())
pf_obj_cleanse_arc.finish()`,
    },
    {
      name: "attune_arc_02_phase",
      region: REGION,
      short: "attune the arc: the three encounters",
      comment: `attuning the arc (inferred from its number, 02). One objective, pf_obj_attune_arc (an incoming and a completion line, no trigger of its own). The start sequence plays, the linear arc waves of the phase are created and the lead objects of the ${LEAD} bundle are raised; the encounter bundle's (${ENCOUNTERS}) ambient squads are placed and encounters 0, 1 and 2 are fought one after the other (ours; 1 and 2 wait for the spawn trigger, pt_spawn_encounters_1_2). The infinite-cycle squads (left and right), the seekers and the cycle arc waves are then placed and not waited on (ours: inferred from the name of the cycle). The objective is done when the phase's cutscene trigger (pm_cutscene_trigger, bound to _tr_cutscene_volume) has fired (inferred; in game this wait would stall if nobody enters the volume). The lightning effect trigger and the nav point are not written.`,
      objectives: ["pf_obj_attune_arc"],
      decls: [


        ["trigger_volume", "_tr_cutscene_volume"],
        ["player_trigger", "pm_cutscene_trigger"],
      ],
      instances: [["static_array<object, 8>", "arc_wave_linear"], ["static_array<object, 4>", "arc_wave_cycle"]],
      seqs: ["_seq_start_attune"],
      encs: [ENCOUNTERS, LEAD],
      body: `pf_obj_attune_arc.announce()
_seq_start_attune.start()
sleep_until_timeout(_seq_start_attune.is_done(), 15)  # open value: ours (the objective classes' placeholder)
for o in arc_wave_linear:
    o.create()
${LEAD}.raise_lead()
${ENCOUNTERS}.begin_ambient()
${ENCOUNTERS}.begin_e0()
sleep_until(${ENCOUNTERS}.e0_cleared())
${ENCOUNTERS}.begin_e1()
sleep_until(${ENCOUNTERS}.e1_cleared())
${ENCOUNTERS}.begin_e2()
sleep_until(${ENCOUNTERS}.e2_cleared())
${ENCOUNTERS}.begin_cycle()
${ENCOUNTERS}.begin_seekers()
for o in arc_wave_cycle:
    o.create()
sleep_until(pm_cutscene_trigger.is_triggered())
pf_obj_attune_arc.finish()`,
    },
    {
      name: "attune_arc_cinematic_02a_phase",
      region: REGION,
      short: "the arc is lit (cinematic)",
      comment: `the cinematic after the attuning (inferred: the number 02a follows 02). The phase holds only the cinematic pf_135f_lit and no objective. It is played and waited on; what it shows is not written (the playback is not observable).`,
      objectives: [],
      instances: [[`${W}_cutscene`, "pf_135f_lit"]],
      body: `pf_135f_lit.play()
sleep_until(pf_135f_lit.done())`,
    },
    {
      name: "unleash_arc_03_phase",
      region: REGION,
      short: "unleash the arc, the end (inferred last)",
      outro: true,
      comment: `unleashing the arc (inferred from its number, 03), the last phase: the activity is completed when it is done. One objective, pf_obj_unleash_arc (an incoming and a completion line, no trigger of its own). The phase's start and kill-the-Vex sequences play, the alpha, beta and gamma arc waves of the meditation bundle (${MEDITATE}) are raised one after the other (ours), and the all-dead and finish sequences play (ours: what kills the Vex here is not known, so the wait before them is an open value). The lifetime ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder).`,
      objectives: ["pf_obj_unleash_arc"],
      seqs: ["_seq_start_unleash", "_seq_kill_the_vex", "_seq_all_vex_dead", "_seq_finish_unleash"],
      encs: [MEDITATE],
      body: `pf_obj_unleash_arc.announce()
_seq_start_unleash.start()
sleep_until_timeout(_seq_start_unleash.is_done(), 15)  # open value: ours (the objective classes' placeholder)
${MEDITATE}.begin_waves()
_seq_kill_the_vex.start()
sleep_until(${MEDITATE}.waves_cleared())
sleep(10)  # open value: ours, nothing observed says what ends the unleashing
_seq_all_vex_dead.start()
sleep_until_timeout(_seq_all_vex_dead.is_done(), 15)  # open value: ours
_seq_finish_unleash.start()
sleep_until_timeout(_seq_finish_unleash.is_done(), 15)  # open value: ours
pf_obj_unleash_arc.finish()
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: MEDITATE,
      id: 0x89f003d7,
      header: `The meditation sites: the bundle 0x89f003d7 (slice set 0; no name found for it). Written: the eight ambient squads, the three meditation sites (each its effect object, its initial dropship squad, its initial squad and its encounter trigger with its volume) and the alpha, beta and gamma arc wave objects (seven each). The three sites in the order of their numbers, the dropship placed before the trigger and the squad after it, and the waves one after the other are ours (inferred from the names). Not written: the respawn squads and their dropships, the pilots, the ambient and meditation squad groups, the meditation progress monitors and volumes, the later meditation sequences, the firing areas and influencer sets, the kill volumes and the two objectives: nothing says what places them.`,
      body(e) {
        e.trig(...[1, 2, 3].map((n) => `pt_meditate_site_encounter_${n}:_tr_meditate_site_encounter_volume_${n}`));
        e.obj("_o_arc_wave_alpha", "_o_arc_wave_beta", "_o_arc_wave_gamma");
        e.bools.push("waves_done = false");
        const site = (n) => [{ c: [`_o_meditate_pfx_${n}`] }, { p: [`_sq_dropship_squad_${n}_initial`] }, { g: `pt_meditate_site_encounter_${n}` }, { pw: [`_sq_meditate_site_${n}_initial`] }];
        return `${CREATE_ALL}

${sections(e, { ambient: [{ p: [/^_sq_ambient_/] }], site1: site(1), site2: site(2), site3: site(3) })}

def begin_waves():
    sc_waves.wake()

script sc_waves():
    create_all(_o_arc_wave_alpha)
    sleep(5)  # open value: ours, the pause between the waves
    create_all(_o_arc_wave_beta)
    sleep(5)  # open value: ours, the pause between the waves
    create_all(_o_arc_wave_gamma)
    waves_done = true

def waves_cleared():
    return waves_done`;
      },
    },
    {
      bundle: ENCOUNTERS,
      id: 0x5520742a,
      header: `The encounters: the bundle 0x5520742a (slice set 0; no name found for it). Written: the ambient squads (the rear and the interior), encounters 0, 1 and 2 (their fodder squads and dropship squads), the infinite-cycle squads of the left and the right (with their dropships), the seekers (with their dropships) and the spawn trigger with its volume. Encounters 0, 1 and 2 in that order (1 after the spawn trigger), the dropships placed before the squads and not waited on, and the cycle and the seekers placed and left running are ours (inferred from the names). Not written: the pilots, the infinite super hop-on, the cycle monitors, the firing areas and influencer sets, the dropship squad groups, the encounter volumes and the objectives: nothing says what places them.`,
      body(e) {
        e.trig("pt_spawn_encounters_1_2:_tr_spawn_encounter");
        return sections(e, {
          ambient: [{ p: [/^_sq_ambient_/] }],
          e0: [{ p: ["_sq_dropship_encounter_0_fodder"] }, { pw: [/^_sq_encounter_0_/] }],
          e1: [{ g: "pt_spawn_encounters_1_2" }, { p: [/^_sq_dropship_encounter_1_/] }, { pw: [/^_sq_encounter_1_/] }],
          e2: [{ p: [/^_sq_dropship_encounter_2_/] }, { pw: [/^_sq_encounter_2_/] }],
          cycle: [{ p: [/^_sq_encounter_infinite_cycle_/, /^_sq_dropship_encounter_infinite_cycle_/] }],
          seekers: [{ p: [/^_sq_seekers/, /^_sq_dropship_seekers_/] }],
        });
      },
    },
    {
      bundle: LEAD,
      id: 0x81a527d2,
      header: `The arc wave lead: the bundle 0x81a527d2 (slice set 0; no name found for it). Written: the five lead sequence objects. That they belong to the attuning phase (the phase that has the linear arc waves) is inferred from the name. Not written: the bundle's volume: nothing says what places it.`,
      body(e) {
        e.obj("_o_arc_wave_lead_sequence");
        return `${CREATE_ALL}

def raise_lead():
    create_all(_o_arc_wave_lead_sequence)`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("marathon_warlock.mjs")) console.log(JSON.stringify(buildBatch11(spec)));

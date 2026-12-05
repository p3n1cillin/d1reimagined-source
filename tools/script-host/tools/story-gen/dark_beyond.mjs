// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY, build } from "../strike-gen/build.mjs";
import { HDR, comment } from "../strike-gen/lib.mjs";
import { INTERACT_CLASS } from "./common.mjs";

export const W = "act_moon_m1_launchtubes";
// No name was found for the mission's two encounter bundles: each is a file named for its group id (ours).
const ACC = "bundle_2495f541";
const LT = "bundle_43f9e8c0";

const CUTSCENE = `${HDR.trim()}
#
# es\\${W}\\${W}_cutscene.esu
#
${comment(`A cutscene as the bundle keeps it (row <group>._cinematic). Plays for the party and is done once every player has watched or skipped it. Our name for the class.`)}

cinematic _cinematic

def play():
    _cinematic.start()

def done():
    return _cinematic.is_done()
`;

export const spec = {
  world: W,
  phaseBundle: W,
  start: ["accelerator", "phase_intro_cin"],
  pad: 28,
  extraClasses: [
    [`${W}_cutscene`, CUTSCENE],
    [`${W}_interact`, INTERACT_CLASS(W, "Used by the button placements (button_a, button_false and button_ghost).")],
  ],
  encountersComment: `The encounters are the mission's own bundles; none has a name found, so each is a file named for its group id. Which phase and objective a squad belongs to is ours; that one run of the live capture serves it, and from when, is capture (see the README). The sequence and audio bundles are not written.`,
  rootComment: `The Dark Beyond (world ${W}; activity 174 and the activities that name the same world). The root starts nothing of its own: it declares the nine phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export; the start slice, the objective order and the slice sequence come from one run of the live capture (Xbox 360, build 51539) of this same world (provenance label capture); the places of the first phase (phase_intro_cin, the introduction cinematic) and of phase_4_launchtubes (its cinematic, between the door and the fifth phase) are inferred, and phase_launchtubes_complete is the last by the capture; the flow inside a phase is read from row names and is ours or inferred wherever it says so. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences, its cinematics' contents and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: accelerator is slice sets 8 and 9, which share one hash, launchtubes 24 and 25, which share another, and moonbase 48). One run of the live capture (Xbox 360, build 51539; label capture) shows the party start in slice 9 (the activity table's start; its private start, 8, is seen afterwards) and move 9, 8, 48, 24, 25, 24. A phase's region here is the slice its first objective is active in: the introduction, the accelerator and the moonbase terminal phases in accelerator (the terminal objective is active in 8 until 48 is entered), the walk to the launch tubes in moonbase (48), and the rest in launchtubes. The capture is of one run: it gives the order and the slices, not timings, and no timing is taken from it.`,
  sliceNote: "# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants",
  phases: [
    {
      name: "phase_intro_cin",
      region: "accelerator",
      short: "the introduction cinematic (inferred first)",
      comment: `the start (inferred: the phase row holds only the cinematic pf_cine_109_mnr and has no objective; the capture's first objective is the next phase's). Once the party is ready the activity goes live and the cinematic plays; the phase ends when it is done (a player watching or skipping it). What the cinematic shows is not written; playback is never on the wire.`,
      objectives: [],
      instances: [[`${W}_cutscene`, "pf_cine_109_mnr"]],
      body: `${READY}
pf_cine_109_mnr.play()
sleep_until(pf_cine_109_mnr.done())`,
    },
    {
      name: "phase_1_accelerator",
      region: "accelerator",
      short: "explore, the button, defend",
      comment: `the accelerator. Three objectives in the order one run of the live capture shows them: pf_gen_obj_explore, pf_objective_button_a and pf_gen_obj_defend (none has a trigger of its own). The accelerator's squads (the bundle ${ACC}, active in slice 8, capture) are split between them by our reading of the row names: the interior squads go with the explore objective, the drop, north, east and pike squads with the defend objective. The button is an interaction (the phase's pf_placement_button_a: an object with an interactable), done once used (ours: nothing observed says what completes the objectives). The phase's trigger group and volume (tg_m1_accel_combat, sv_m1_accel_combat), its volume tv_obj_defend and its action points are not written.`,
      objectives: ["pf_gen_obj_explore", "pf_objective_button_a", "pf_gen_obj_defend"],
      instances: [[`${W}_interact`, "pf_placement_button_a"]],
      encs: [ACC],
      body: `pf_gen_obj_explore.announce()
${ACC}.begin_interior()
sleep_until(${ACC}.interior_cleared())
pf_gen_obj_explore.finish()
pf_objective_button_a.announce()
pf_placement_button_a.arm()
sleep_until(pf_placement_button_a.used())
pf_objective_button_a.finish()
pf_gen_obj_defend.announce()
${ACC}.begin_defend()
sleep_until(${ACC}.defend_cleared())
pf_gen_obj_defend.finish()`,
    },
    {
      name: "phase_moonbase",
      region: "accelerator",
      short: "the moonbase terminal",
      comment: `the moonbase terminal. One objective, pf_obj_moonbase_m1_terminal (no trigger of its own; its phase-side object is not written), active in slice 8 until slice 48 is entered (capture). What completes it is not observed: the 10 s wait is an open value, a placeholder of ours.`,
      objectives: ["pf_obj_moonbase_m1_terminal"],
      body: `pf_obj_moonbase_m1_terminal.announce()
sleep(10)  # open value: ours, nothing observed says what completes the terminal objective
pf_obj_moonbase_m1_terminal.finish()`,
    },
    {
      name: "phase_goto_launchtubes",
      region: "moonbase",
      short: "go to the launch tubes",
      comment: `the walk to the launch tubes. One objective whose trigger has no volume row and is bound to the phase's location row (launchtubes): active in slice 48 and done when the party enters the launch tubes (24). The phase's music trigger pt_music_lt_start and its volume are not written.`,
      objectives: ["pf_objective_goto"],
      areas: { pf_objective_goto: "launchtubes" },
      decls: [["location", "launchtubes"]],
      body: `pf_objective_goto.announce()
sleep_until(pf_objective_goto.reached())
pf_objective_goto.finish()`,
    },
    {
      name: "phase_3_launchtubes",
      region: "launchtubes",
      short: "find the Guardian, the button",
      comment: `the launch tubes. Two objectives in the order one run of the live capture shows them: pf_gen_obj_find_guardian and pf_objective_button_false (neither has a trigger of its own). The encounter bundle ${LT} wakes on entering slice 25 (capture); its helipad squads (sq_hp_*) are placed as the first objective starts (ours), and the objective is done when the phase's trigger pt_guardian_down has fired (inferred from the row name; trigger firing is never on the wire). The second is an interaction (the phase's pf_placement_button_false: an object with an interactable), done once used (ours). The phase's music trigger pt_music_lt_alt and its volume are not written.`,
      objectives: ["pf_gen_obj_find_guardian", "pf_objective_button_false"],
      trigs: ["pt_guardian_down"],
      instances: [[`${W}_interact`, "pf_placement_button_false"]],
      encs: [LT],
      body: `pf_gen_obj_find_guardian.announce()
${LT}.begin_helipad()
sleep_until(pt_guardian_down.is_triggered())
pf_gen_obj_find_guardian.finish()
pf_objective_button_false.announce()
pf_placement_button_false.arm()
sleep_until(pf_placement_button_false.used())
pf_objective_button_false.finish()`,
    },
    {
      name: "phase_door_launchtubes",
      region: "launchtubes",
      short: "kill them all at the gate",
      comment: `the gate. One objective, pf_gen_obj_kill_all (no trigger of its own), with the phase's wave announce sequence and action points (not written). The gate squads of the encounter bundle ${LT} (sq_gate_*, served around this objective, capture) and the gate's objects are placed as it starts (ours), and the objective is done once they are dead (ours: what counts is not observed). The phase's trigger group and volume (tg_moon_m1_door_so, sv_moon_m1_door_so) are not written.`,
      objectives: ["pf_gen_obj_kill_all"],
      encs: [LT],
      body: `pf_gen_obj_kill_all.announce()
${LT}.begin_gate()
sleep_until(${LT}.gate_cleared())
pf_gen_obj_kill_all.finish()`,
    },
    {
      name: "phase_4_launchtubes",
      region: "launchtubes",
      short: "the cinematic (inferred here)",
      comment: `the cinematic pf_cine_110_mst. Inferred: the phase row holds only the cinematic and has no objective, and it is placed between the door phase and the fifth phase (the capture does not show it; only its place between the two is inferred from the numbering). It plays for the party and the phase ends when it is done. What it shows is not written; playback is never on the wire.`,
      objectives: [],
      instances: [[`${W}_cutscene`, "pf_cine_110_mst"]],
      body: `pf_cine_110_mst.play()
sleep_until(pf_cine_110_mst.done())`,
    },
    {
      name: "phase_5_launchtubes",
      region: "launchtubes",
      short: "the ghost trigger, the kill",
      comment: `the court. Two objectives in the order one run of the live capture shows them: pf_trigger_ghost (a volume with its own trigger; that it is done when the party is in the volume is inferred from the row names) and pf_objective_kill (no trigger of its own; its squad row, type 61, is not written). The court, tube and end squads of the encounter bundle ${LT} (served later in the capture) are placed as the kill objective starts (ours), and it is done once they are dead (ours: what counts is not observed). The phase's wizard trigger pt_wizard and its volumes (tv_wizard, tv_loot, sv_moon_m1_climax_so) are declared or not written; what they gate is not observed.`,
      objectives: ["pf_trigger_ghost", "pf_objective_kill"],
      trigs: ["pt_wizard"],
      encs: [LT],
      body: `pf_trigger_ghost.announce()
sleep_until(pf_trigger_ghost.reached())
pf_trigger_ghost.finish()
pf_objective_kill.announce()
${LT}.begin_court()
sleep_until(${LT}.court_cleared())
pf_objective_kill.finish()`,
    },
    {
      name: "phase_launchtubes_complete",
      region: "launchtubes",
      short: "the ghost button, the end",
      outro: true,
      comment: `the end. One objective, pf_objective_button_ghost (no trigger of its own; its phase-side object is not written): an interaction (the phase's pf_placement_button_ghost: an object with an interactable), done once used (ours). The mission then ends, by our choice (nothing observed says how it ends): the lifetime ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder).`,
      objectives: ["pf_objective_button_ghost"],
      instances: [[`${W}_interact`, "pf_placement_button_ghost"]],
      body: `pf_objective_button_ghost.announce()
pf_placement_button_ghost.arm()
sleep_until(pf_placement_button_ghost.used())
pf_objective_button_ghost.finish()
sleep(3)  # open value: ours
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: ACC,
      id: 0x2495f541,
      header: `The accelerator: in the bundle 0x2495f541 (no name found for it), active in slice 8 in the capture. Written: the interior squads (sq_interior_back, melee, front), the drop squads (sq_drop_initial, a, c, d), the north dome and ridge squads, the east left and right squads and the pike squads (sq_pike, a, b). Which objective they belong to is ours. Not written: the other drop squads (b, sniper, servitor) and the dropships, the patrol objectives (obj_patrol, obj_patrol_exit), the two placements (pf_placement_button_a, button_b: the phase holds its own), the wave announce sequences and action points, the audio sequences, the triggers, volumes and kill volumes, and what places any of them (trigger firing is never on the wire). Authored from the row names.`,
      body(e) {
        e.bools.push("interior_done = false", "defend_done = false");
        return `def begin_interior():
    sc_interior.wake()

script sc_interior():
    ${e.F("sq_interior_back", "sq_interior_melee", "sq_interior_front")}
    interior_done = true

def interior_cleared():
    return interior_done

def begin_defend():
    sc_defend.wake()

script sc_defend():
    ${e.F("sq_drop_initial", "sq_drop_a", "sq_drop_c", "sq_drop_d")}
    ${e.F("sq_north_dome", "sq_north_ridge", "sq_east_left", "sq_east_right")}
    ${e.F("sq_pike", "sq_pike_a", "sq_pike_b")}
    defend_done = true

def defend_cleared():
    return defend_done`;
      },
    },
    {
      bundle: LT,
      id: 0x43f9e8c0,
      header: `The launch tubes: in the bundle 0x43f9e8c0 (no name found for it), woken on entering slice 25 in the capture. Written: the helipad squads (sq_hp_*), the gate squads (sq_gate_knights, thrall_intro, a to d) with the gate's intro, blocker and three lock objects, the court squads (sq_court_*), the tube squads (sq_tube_*) and the end squads (sq_end_*). The gate squads come around the kill-all objective and the court squads later (capture); which objective the others belong to is ours. Not written: the exit gates (o_gate_exit, o_gate_exit_ketch), the knight and trooper spawn performance and prefabs (ps_*, sq_court_high_b_major_spawn_performance), the friendly objective, the triggers and volumes (pt_*, tv_*, kill volumes) and what places any of them (trigger firing is never on the wire). Authored from the row names.`,
      body(e) {
        e.bools.push("helipad_done = false", "gate_done = false", "court_done = false");
        e.obj("o_gate_intro", "o_gate_blocker", "o_gate_lock01", "o_gate_lock02", "o_gate_lock03");
        return `def begin_helipad():
    sc_helipad.wake()

script sc_helipad():
    ${e.F(/^sq_hp_/)}
    helipad_done = true

def begin_gate():
    o_gate_intro.create()
    o_gate_blocker.create()
    o_gate_lock01.create()
    o_gate_lock02.create()
    o_gate_lock03.create()
    sc_gate.wake()

script sc_gate():
    ${e.F(/^sq_gate_/)}
    gate_done = true

def gate_cleared():
    return gate_done

def begin_court():
    sc_court.wake()

script sc_court():
    ${e.F(/^sq_court_/)}
    ${e.F(/^sq_tube_/)}
    ${e.F(/^sq_end_/)}
    court_done = true

def court_cleared():
    return court_done`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("dark_beyond.mjs")) console.log(JSON.stringify(build(spec)));

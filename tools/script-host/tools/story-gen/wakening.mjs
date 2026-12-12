// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY, build } from "../strike-gen/build.mjs";
import { squadSetClass } from "./batch9_common.mjs";

export const W = "act_moon_m7_selection";
const SEL = "enc_selection_m7";
const STR = "enc_strength_m7";
// The arena squads of the selection bundle, in the order of its rows: the wizards (each with a major wizard actor), the knights, the
// thralls, the troopers and the two minion troopers.
const ARENA_SQUADS = [
  ...["a", "b", "c", "d"].map((x) => `sq_arena_a_wizard_${x}`),
  ...["a", "b", "c", "d"].map((x) => `sq_arena_a_knight_${x}`),
  ...["a", "b", "c", "d"].map((x) => `sq_arena_a_thrall_${x}`),
  ...["a", "b", "c", "d"].map((x) => `sq_arena_a_trooper_${x}`),
  "sq_arena_minion_trooper_a", "sq_arena_minion_trooper_b",
];
// The oversoul prefab keeps its squad in the row sp_specops_oversoul.sq_oversoul (and its soul actor in .sq_oversoul__soul).
const OVERSOUL = squadSetClass(
  W,
  "oversoul",
  ["sq_oversoul"],
  "The oversoul prefab as the bundle keeps it (row <name>.sq_oversoul). The script places the squad and waits for it; the prefab's soul actor, crystal and darkness objects and the wizard cast object are not written.",
  "def place_oversoul():\n    sq_oversoul.place()\n\ndef oversoul_dead():\n    return sq_oversoul.alive_count() == 0"
);

export const spec = {
  world: W,
  phaseBundle: W,
  start: ["accelerator", "moon_m7_phase_launchtubes"],
  pad: 32,
  extraClasses: [OVERSOUL],
  encountersComment: `The encounters are the mission's own bundles, each in the file named for its bundle (the FNV-1 of the file name is the bundle's group id; the names were recovered by hashing candidates against the export's group ids, see the README).`,
  rootComment: `The Wakening (world ${W}; activity 211 and the activities that name the same world). The root starts nothing of its own: it declares the five phase rows it plays of the bundle's six (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. The sixth, moon_m7_phase_accelerator, is not declared: the live capture (Xbox 360, build 51539) never shows it and nothing places it, so it is unreached (open). Authored for this project from the rows of the content export; the start slice, the objective order and the slice sequence come from one run of that capture of this same world (provenance label capture); the place of the last phase (moon_m7_phase_selection_final) is inferred; the flow inside a phase is read from row names and is ours or inferred wherever it says so. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences, its cinematics and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: accelerator is slice set 8, launchtubes 24, moonbase 48, selection 80, strength 88). One run of the live capture (Xbox 360, build 51539; label capture) shows the party start in slice 8 and move 8, 48, 24, 88, 80. The first phase plays in the start slice (its goto is active in 8 and done after the party enters 24); the selection phases play in selection (80), the slice their names carry (the selection goto is active in 24 and then 88, the hall goto and the boss in 80). The capture is of one run: it gives the order and the slices, not timings, and no timing is taken from it.`,
  phases: [
    {
      name: "moon_m7_phase_launchtubes",
      region: "accelerator",
      short: "goto the launch tubes (the start)",
      comment: `the start, so once the party is ready the activity goes live here. One objective, goto (a volume with its own trigger): active from the start slice 8 and done after the party enters slice 24, the launch tubes (capture). The phase's monitor pm_launchtubes is declared.`,
      objectives: ["sp_objective_goto"],
      monitors: ["pm_launchtubes"],
      decls: [["location", "launchtubes"]],
      body: `${READY}
sp_objective_goto.announce()
sleep_until(sp_objective_goto.reached())
sp_objective_goto.finish()`,
    },
    {
      name: "moon_m7_phase_selection",
      region: "selection",
      short: "goto the selection (through Strength)",
      comment: `the way to the selection chamber. One objective, goto (a volume with its own trigger): active in slice 24 and then 88, strength (capture). The two exploders of the strength bundle (sq_m7_exploder1 and sq_m7_exploder2), the squads one run of the live capture serves on the load of slice 88, are placed as the objective starts (ours; whether they must die is not observed). The phase's monitor pm_selection is declared; its dialogue trigger (pt_selection_phase_dialog_a) is not written.`,
      objectives: ["sp_objective_goto"],
      monitors: ["pm_selection"],
      decls: [["location", "selection"]],
      encs: [STR],
      body: `sp_objective_goto.announce()
${STR}.place_exploders()
sleep_until(sp_objective_goto.reached())
sp_objective_goto.finish()`,
    },
    {
      name: "moon_m7_phase_selection_hall",
      region: "selection",
      short: "goto the hall, the twist",
      comment: `the hall of the selection. One objective, goto (a volume with its own trigger), active in slice 80 (capture). The left and right twist troopers of the selection bundle (sq_twist_left_trooper and sq_twist_right_trooper), the squads one run of the live capture serves, are placed as the objective starts (ours; which slice load they came with, and whether they must die, is not observed).`,
      objectives: ["sp_objective_goto"],
      encs: [SEL],
      body: `sp_objective_goto.announce()
${SEL}.place_twist()
sleep_until(sp_objective_goto.reached())
sp_objective_goto.finish()`,
    },
    {
      name: "moon_m7_phase_selection_boss",
      region: "selection",
      short: "kill the boss (Crota)",
      comment: `the boss. One objective, kill (no trigger of its own), active in slice 80 (capture). The phase's Crota trigger (pt_crota, volume tv_crota) is declared and is what the script waits on: the objective is done a short time after the party has entered it. Once the party has entered it the arena squads of the bundle ${SEL} (the wizards, knights, thralls and troopers and the two minion troopers; placed together, ours: the capture does not serve them and their order and timing are not in the rows) are placed and the objective is done once they are dead, then the oversoul squad (sp_specops_oversoul.sq_oversoul) is placed and waited on too. Stand-in (ours): which actor is Crota and what kills him is not in our data, so no boss is placed and the fight is these squads. The AI objective of the bundle (obj_selection_m7_boss) is not written: the generator has no way to point squads at an AI objective. The arena volume and its nav point are not written.`,
      objectives: ["sp_objective_kill"],
      trigs: ["pt_crota"],
      encs: [SEL],
      body: `sp_objective_kill.announce()
sleep_until(pt_crota.is_triggered())
${SEL}.begin_arena()
sleep_until(${SEL}.arena_cleared())
sp_objective_kill.finish()`,
    },
    {
      name: "moon_m7_phase_selection_final",
      region: "selection",
      short: "the end (inferred)",
      outro: true,
      comment: `the end of the mission. Inferred: the phase row has no objective and no other row; it is placed after the boss (one run of the live capture shows no phase after it). The phase waits a short time and completes the activity. The lifetime then ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder).`,
      objectives: [],
      body: `sleep(3)  # ours
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: SEL,
      header: `The selection chamber: the bundle ${SEL} (slice set 80). Written: the left and right twist troopers (sq_twist_left_trooper, sq_twist_right_trooper), the squads one run of the live capture serves. Written, ours (the capture serves none of them; the grouping is read from the row names): the arena squads (the four wizards with their major wizard actors, the four knights, thralls and troopers and the two minion troopers), placed together when the party enters the Crota volume, then the oversoul prefab's squad (sp_specops_oversoul.sq_oversoul) once they are dead. Stand-in: which actor is Crota and what kills him is not in our data. Not written: the rest of the bundle (the twist knights and troopers, the hall's knights and troopers, the cave, the deck and its ogre, the boss objective obj_selection_m7_boss, the Crota thrall spawns, the flame sequences, the enforcers, the oversoul's crystal, darkness and cast objects, the triggers and monitors): one run of the live capture does not serve them and what places them is not in the rows.`,
      extraDecls: [`${W}_oversoul sp_specops_oversoul`],
      body(e) {
        e.bools.push("arena_done = false");
        return `def place_twist():
    ${e.P("sq_twist_left_trooper", "sq_twist_right_trooper")}

def begin_arena():
    sc_arena.wake()

# Stand-in (ours): the arena squads, then the oversoul, are the fight; the capture shows neither, and which actor is Crota is not in our data.
script sc_arena():
    ${e.F(...ARENA_SQUADS)}
    sp_specops_oversoul.place_oversoul()
    sleep_until(sp_specops_oversoul.oversoul_dead())
    arena_done = true

def arena_cleared():
    return arena_done`;
      },
    },
    {
      bundle: STR,
      header: `Strength: the bundle ${STR} (slice set 88). Written: the first two exploders (sq_m7_exploder1 and sq_m7_exploder2), the squads one run of the live capture serves on the load of slice 88. Not written: the other four exploders, the shriekers, the wizard, the strength triggers and monitors: one run of the live capture does not serve them and what places them is not in the rows.`,
      body(e) {
        return `def place_exploders():
    ${e.P("sq_m7_exploder1", "sq_m7_exploder2")}`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("wakening.mjs")) console.log(JSON.stringify(build(spec)));

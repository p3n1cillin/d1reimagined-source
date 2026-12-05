// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY, build } from "../strike-gen/build.mjs";
import { HDR, comment } from "../strike-gen/lib.mjs";

export const W = "act_moon_m4_uppercitadel";
const UC = "enc_uppercitadel_m4";

const RELIC = `${HDR.trim()}
#
# es\\${W}\\${W}_relic.esu
#
${comment(`The sword's own prefab as the bundle keeps it (rows pf_sword_relic.o_sword, .of_relic and .of_relic_waypoint, with a shatter hop-on): the sword object and the two object filters that go with it. The script places the sword; picking it up, the filters' use and the hop-on are not written. Our name for the class.`)}

object o_sword
object_filter of_relic
object_filter of_relic_waypoint

def arm():
    o_sword.create()
`;

export const spec = {
  world: W,
  phaseBundle: W,
  start: ["accelerator", "phase_m4_hellmouth_goto"],
  pad: 32,
  extraClasses: [[`${W}_relic`, RELIC]],
  encountersComment: `The encounter is the mission's own bundle, in the file named for its bundle (the FNV-1 of the file name is the bundle's group id; the name was recovered by hashing candidates against the export's group ids, see the README).`,
  rootComment: `The Sword of Crota (world ${W}; activity 178 and the activities that name the same world). The root starts nothing of its own: it declares the six phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export; the start slice, the objective order and the slice sequence come from the live capture (Xbox 360, build 51539) of this same world (provenance label capture); the place of the last phase (phase_m4_uppercitadel_close) is inferred; the flow inside a phase is read from row names and is ours or inferred wherever it says so. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences, its cinematics and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: accelerator is slice set 8, hellmouth 16, uppercitadel 96). The live capture (Xbox 360, build 51539; label capture) shows the party start in slice 8 (the activity table's private_start of 24 is never seen) and move 8, 16, 96. A phase's region here is the slice its own name carries, the first phase the start slice; the first goto is active in 8 and the Upper Citadel goto in 16 (done after the party enters 96). The capture is of one run: it gives the order and the slices, not timings, and no timing is taken from it.`,
  sliceNote: "# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants",
  phases: [
    {
      name: "phase_m4_hellmouth_goto",
      region: "accelerator",
      short: "go to the Hellmouth",
      comment: `the walk out of the start slice; the first phase, so once the party is ready the activity goes live here. One objective whose trigger has no volume row and is bound to the phase's location row (hellmouth): done when the party enters the Hellmouth (slice 16).`,
      objectives: ["pf_objective_hellmouth_goto"],
      areas: { pf_objective_hellmouth_goto: "hellmouth" },
      decls: [["location", "hellmouth"]],
      body: `${READY}
pf_objective_hellmouth_goto.announce()
sleep_until(pf_objective_hellmouth_goto.reached())
pf_objective_hellmouth_goto.finish()`,
    },
    {
      name: "phase_m4_hellmouth",
      region: "hellmouth",
      short: "go to the henge, kill",
      comment: `the Hellmouth. Two objectives in the capture's order: goto the henge (a volume with its own trigger) and kill. What the kill is made of is not in the capture (the only group the capture serves in this mission, ${UC}, is the Upper Citadel's), so the kill is a wait of ours: 10 s, an open value, a placeholder.`,
      objectives: ["pf_objective_hellmouth_henge_goto", "pf_objective_hellmouth_henge_kill"],
      body: `pf_objective_hellmouth_henge_goto.announce()
sleep_until(pf_objective_hellmouth_henge_goto.reached())
pf_objective_hellmouth_henge_goto.finish()
pf_objective_hellmouth_henge_kill.announce()
sleep(10)  # open value: ours, nothing observed says what the kill is
pf_objective_hellmouth_henge_kill.finish()`,
    },
    {
      name: "phase_m4_uppercitadel_goto",
      region: "uppercitadel",
      short: "go to the Upper Citadel",
      comment: `the walk to the Upper Citadel. One objective whose trigger has no volume row and is bound to the phase's location row (uppercitadel): active in slice 16 and done when the party enters slice 96.`,
      objectives: ["pf_objective_uppercitadel_goto"],
      areas: { pf_objective_uppercitadel_goto: "uppercitadel" },
      decls: [["location", "uppercitadel"]],
      body: `pf_objective_uppercitadel_goto.announce()
sleep_until(pf_objective_uppercitadel_goto.reached())
pf_objective_uppercitadel_goto.finish()`,
    },
    {
      name: "phase_m4_uppercitadel",
      region: "uppercitadel",
      short: "trigger, clear, the relic",
      comment: `the Upper Citadel. Three objectives in the capture's order: trigger (a volume with its own trigger), clear (the overlook's squads, ours) and the relic (the sword prefab is placed; the capture shows its rows change with this objective). What completes the relic objective is not observed: the 10 s wait is an open value, a placeholder of ours.`,
      objectives: ["pf_objective_uppercitadel_trigger", "pf_objective_uppercitadel_clear", "pf_objective_uppercitadel_relic"],
      encs: [UC],
      body: `pf_objective_uppercitadel_trigger.announce()
sleep_until(pf_objective_uppercitadel_trigger.reached())
pf_objective_uppercitadel_trigger.finish()
pf_objective_uppercitadel_clear.announce()
${UC}.begin_overlook()
sleep_until(${UC}.overlook_cleared())
pf_objective_uppercitadel_clear.finish()
pf_objective_uppercitadel_relic.announce()
${UC}.arm_relic()
sleep(10)  # open value: ours, nothing observed says what completes the relic objective
pf_objective_uppercitadel_relic.finish()`,
    },
    {
      name: "phase_m4_uppercitadel_darkness",
      region: "uppercitadel",
      short: "the chain room",
      comment: `the chain room. One objective, kill (the phase's own squad row, type 61, is not written): the chain room's anchor, melee and support squads and its four waves, from the encounter bundle (the order is ours).`,
      objectives: ["pf_objective_uppercitadel_kill"],
      encs: [UC],
      body: `pf_objective_uppercitadel_kill.announce()
${UC}.begin_chainroom()
sleep_until(${UC}.chainroom_cleared())
pf_objective_uppercitadel_kill.finish()`,
    },
    {
      name: "phase_m4_uppercitadel_close",
      region: "uppercitadel",
      short: "the end (inferred: the close)",
      outro: true,
      comment: `the end of the mission. The phase row carries no objective and the capture never shows what it does; its place (last) is inferred from its name. The mission ends: the lifetime ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder).`,
      objectives: [],
      body: `sleep(3)  # open value: ours
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: UC,
      header: `The Upper Citadel: the encounter of phase_m4_uppercitadel and phase_m4_uppercitadel_darkness, in the bundle ${UC} (slice set 96). The overlook's anchor (with a knight) and supports, the chain room's anchor (with a wizard), melee and support squads and its four waves, and the sword prefab (sp_shared_uppercitadel_simple and the encounter's AI objectives are not written). Authored from the row names; the order, and which squads come at which volume, are ours (the rows say neither). Not written: the doors and gate locks (objects), the relic container (om_relic_container and its volume), the wizard's spawn performance, the kill volumes, the squad groups (the rows list no children), the overlook exit volume and the sword's shatter hop-on.`,
      extraDecls: [`${W}_relic pf_sword_relic`],
      body(e) {
        e.bools.push("overlook_done = false", "chainroom_done = false");
        e.trig("pt_chainroom_enter", "pt_chainroom_pool_approach");
        return `def begin_overlook():
    sc_overlook.wake()

script sc_overlook():
    ${e.F(/^sq_overlook_/)}
    overlook_done = true

def overlook_cleared():
    return overlook_done

def arm_relic():
    pf_sword_relic.arm()

def begin_chainroom():
    sc_chainroom.wake()

# The room's own squads at its entry, then the four waves once the party is at the pool.
script sc_chainroom():
    sleep_until(pt_chainroom_enter.is_triggered())
    ${e.F(/^sq_chainroom_(anchor|melee|support)\d+$/)}
    sleep_until(pt_chainroom_pool_approach.is_triggered())
    ${e.F(/^sq_chainroom_wave0_/)}
    ${e.F(/^sq_chainroom_wave1_/)}
    ${e.F(/^sq_chainroom_wave2_/)}
    ${e.F(/^sq_chainroom_wave3_/)}
    chainroom_done = true

def chainroom_cleared():
    return chainroom_done`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("sword.mjs")) console.log(JSON.stringify(build(spec)));

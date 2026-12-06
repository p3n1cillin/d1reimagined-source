// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY } from "../strike-gen/build.mjs";
import { NO_CAPTURE, buildBatch10, sections } from "./batch10_common.mjs";

export const W = "quest_screw_dlc01";
// No name was found for the mission's two encounter bundles (both slice set 88, strength): each is a file named for its group id (ours).
const ENTRY = "bundle_b3127db4";
const FINAL = "bundle_1870f9a8";

const WAVES = ["a", "b", "c", "d", "e"].map((x) => [`sq_final_thrall_${x}`, `sq_final_alcolyte_${x}`, `sq_final_knights_${x}`, `sq_final_wizards_${x}`]);

export const spec = {
  world: W,
  phaseBundle: W,
  start: ["strength", "screw_goto_phase00"],
  pad: 22,
  encountersComment: `The encounters are the mission's own bundles (served in slice set 88 only; the other slice bundles are shared with other worlds or public and are not written); neither has a name found, so each is a file named for its group id. Which phase and objective a squad belongs to is ours (inferred from the row names; see the README).`,
  rootComment: `Ritual of Sacrifice (world ${W}; activities 213 and 612 and the activities that name the same world). The root starts nothing of its own: it declares the four phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export. ${NO_CAPTURE("the phases' own names carry the numbers 00 to 03, and the squads and triggers are in the bundles of the one slice set the phases name, strength")}. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences, its cinematics and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hash: strength is slice set 88). The phases that name a location name strength; the mission's own bundles are served in that slice set only. The other slice sets of the world's table (the public sets 8, 16 and 48, and the sets named launchtubes, lowercitadel, uppercitadel and wisdom, whose bundles other worlds share) are not part of the script; the start is a reading of ours.`,
  sliceNote: "# slices: inferred from the row names (no capture); test targets, not constants",
  phases: [
    {
      name: "screw_goto_phase00",
      region: "strength",
      short: "go to the temple (the start)",
      comment: `the start (inferred from its number), so once the party is ready the activity goes live here. One objective, pf_goto_temple (a trigger of its own with no volume row, bound to the phase's strength location): done when its trigger has fired (inferred from the row names; trigger firing is never on the wire, so in game this wait would stall if the trigger never fires). The entrance bundle (${ENTRY}) places its two entrance squads as the objective starts (ours: which objective they belong to is inferred from their names).`,
      objectives: ["pf_goto_temple"],
      areas: { pf_goto_temple: "strength" },
      decls: [["location", "strength"]],
      encs: [ENTRY],
      body: `${READY}
pf_goto_temple.announce()
${ENTRY}.begin_entrance()
sleep_until(pf_goto_temple.reached())
pf_goto_temple.finish()`,
    },
    {
      name: "screw_kill_phase01",
      region: "strength",
      short: "the temple's middle",
      comment: `the middle of the temple (inferred from the number 01 and the phase's name). One objective, trigger_volume_objective (a volume with its own trigger): done when its trigger has fired (inferred; in game this wait would stall if the trigger never fires). The entrance bundle's mid squads (the trooper squad and the anchor) are placed as it starts (ours: inferred from their names).`,
      objectives: ["trigger_volume_objective"],
      encs: [ENTRY],
      body: `trigger_volume_objective.announce()
${ENTRY}.begin_mid()
sleep_until(trigger_volume_objective.reached())
trigger_volume_objective.finish()`,
    },
    {
      name: "screw_boss_phase02",
      region: "strength",
      short: "the final encounter, endure",
      comment: `the final encounter (inferred from the number 02 and the names of its rows). Two objectives, screw_phase02_objective and screw_phase02_endure_objective (neither has a trigger of its own); scripted in that order (ours: the order of the names). The final bundle (${FINAL}) places its squads in five waves, each of a thrall, an acolyte, a knight and a wizard squad (the waves a to e of the names), one wave after the other, each once the one before is dead, and then its two ogre squads; the first objective is done once they are all dead (ours: what the objective counts is inferred). The endure objective waits an open value of ours. The approach trigger (pt_approach) and the phase's summon and arena monitors and volumes are declared or not written: what they gate is not known.`,
      objectives: ["screw_phase02_objective", "screw_phase02_endure_objective"],
      encs: [FINAL],
      body: `screw_phase02_objective.announce()
${FINAL}.begin_waves()
sleep_until(${FINAL}.waves_cleared())
screw_phase02_objective.finish()
screw_phase02_endure_objective.announce()
sleep(10)  # open value: ours, nothing observed says how long the party must endure
screw_phase02_endure_objective.finish()`,
    },
    {
      name: "screw_end_phase03",
      region: "strength",
      short: "the end (inferred last)",
      outro: true,
      comment: `the end of the mission. Inferred: the phase row has no objective and no other row and carries the last number (03). The phase waits a short time and completes the activity. The lifetime then ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder).`,
      objectives: [],
      body: `sleep(3)  # open value: ours
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: ENTRY,
      id: 0xb3127db4,
      header: `The entrance of the temple: the bundle 0xb3127db4 (slice set 88; no name found for it). Written: the four squads of it (the two entrance squads, the mid trooper squad and the mid anchor), in the order of the rows, and the two triggers of the bundle (pt_strength2 and pt_strength4, with volumes), declared and not waited on (what they gate is not known). Not written: the gate objects, the entrance and mid objectives and the other rows: nothing says what places them.`,
      body(e) {
        e.trig("pt_strength2", "pt_strength4");
        return sections(e, {
          entrance: [{ p: ["sq_strength_entrance", "sq_strength_entrance2"] }],
          mid: [{ p: ["sq_strength_mid_trooper", "sq_strength_mid_anchor"] }],
        });
      },
    },
    {
      bundle: FINAL,
      id: 0x1870f9a8,
      header: `The final encounter: the bundle 0x1870f9a8 (slice set 88; no name found for it). Written: the 22 squads of it: five waves of a thrall, an acolyte, a knight and a wizard squad (a to e) and two ogre squads. That they are waves one after the other, each once the one before is dead, and in the order a to e then the ogres, is inferred from the names. Not written: the door and urn objects, the cloud spawner on the players and the final objective: nothing says what places them.`,
      body(e) {
        e.bools.push("waves_done = false");
        return `def begin_waves():
    sc_waves.wake()

script sc_waves():
${WAVES.map((w) => `    ${e.P(...w)}\n    sleep_until(${e.D(...w)})`).join("\n")}
    ${e.P("sq_final_ogre_a", "sq_final_ogre_b")}
    sleep_until(${e.D("sq_final_ogre_a", "sq_final_ogre_b")})
    waves_done = true

def waves_cleared():
    return waves_done`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("screw.mjs")) console.log(JSON.stringify(buildBatch10(spec)));

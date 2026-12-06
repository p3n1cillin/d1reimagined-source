// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY } from "../strike-gen/build.mjs";
import { buildBatch9, prefabClass, sections } from "./batch9_common.mjs";

export const W = "quest_infidel";
// No name was found for the mission's two encounter bundles: each is a file named for its group id (ours).
const LANDING = "bundle_bf1d6e1a"; // slice 24 (breach)
const HIGHWAY = "bundle_bd3354e6"; // slice 112 (highway)

const P2 = prefabClass(W, 2, false);
const P2S = prefabClass(W, 2, true);
const P3S = prefabClass(W, 3, true);
const P4S = prefabClass(W, 4, true);
const P5S = prefabClass(W, 5, true);

export const spec = {
  world: W,
  phaseBundle: W,
  start: ["graveyard", "phase_graveyard"],
  pad: 24,
  extraClasses: [P2, P2S, P3S, P4S, P5S],
  encountersComment: `The encounters are the mission's own bundles; neither has a name found, so each is a file named for its group id. Which phase and objective a squad belongs to is ours; that one run of the live capture serves it, and in which order, is capture (see the README). The slice-96 content (graveyard) is the public instance's, not ours, and is not written; the breach bundle shared with other worlds (0x4e11ec55) and the other slice bundles are not written.`,
  rootComment: `The Silent Fang (world ${W}; activity 220 and the activities that name the same world). The root starts nothing of its own: it declares the four phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export; the start slice, the objective order and the slice sequence come from one run of the live capture (Xbox 360, build 51539) of this same world (provenance label capture); the place of the first and the last phase (phase_graveyard and phase_highway_end) is inferred; the flow inside a phase is read from row names and is ours or inferred wherever it says so. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences, its cinematics and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: graveyard is slice set 96, breach 24 and highway 112). One run of the live capture (Xbox 360, build 51539; label capture) shows the party start in slice 96 (public, the fixture's) and move 96, 24, 112. A phase's region here is the slice its first objective is served in: the first two phases in graveyard (96) and the highway phases in highway (112); the slice of the highway phase's first objective is not stated, so its region is the slice its later objectives are served in (open). The capture is of one run: it gives the order and the slices, not timings, and no timing is taken from it.`,
  sliceNote: "# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants",
  phases: [
    {
      name: "phase_graveyard",
      region: "graveyard",
      short: "the graveyard (the start, inferred)",
      comment: `the start, so once the party is ready the activity goes live here. Inferred: the phase has no objective or other row group of its own and one run of the live capture shows no objective of it; it is placed first because its name says so and it ends at once. The bundle's dialogue and music sequences and the graveyard exit volume are not written.`,
      objectives: [],
      body: READY,
    },
    {
      name: "phase_breach",
      region: "graveyard",
      short: "the first cliff",
      comment: `the first cliff. One objective, cliff_trigger_volume_objective (a volume with its own trigger), active in slice 96 and shown again later in that run (re-armed; the second one is the highway phase's). That it is done when its trigger has fired is inferred from the row names; trigger firing is never on the wire, so in game this wait would stall if the trigger never fires. The public instance's content in slice 96 is not ours and is not written.`,
      objectives: ["cliff_trigger_volume_objective"],
      body: `cliff_trigger_volume_objective.announce()
sleep_until(cliff_trigger_volume_objective.reached())
cliff_trigger_volume_objective.finish()`,
    },
    {
      name: "phase_highway",
      region: "highway",
      short: "the cliff, kill the captain, the final wave",
      comment: `the highway. Three objectives in the order one run of the live capture shows them: cliff_trigger_volume_objective (a volume with its own trigger), kill_captain_generic_objective (active in slice 112) and final_wave (announced in slice 112 and never shown active in that run: scripted as announced and then done, ours; whether it went active is open). The cliff objective is done when its trigger has fired (inferred from the row names; trigger firing is never on the wire, so in game this wait would stall if the trigger never fires). The landing bundle (${LANDING}, served on the entry to slice 24) places its landing squad as the cliff objective starts (ours: which objective it belongs to is not observed). The highway bundle (${HIGHWAY}, served on the entry to slice 112) places the skiffs and the intro, drop A and bounce drop prefabs' squads one prefab after the other, each once the one before is dead, as the kill-captain objective starts, and the objective is done once they are dead (ours: the captain's own squad is never shown to change in that run); the drop B and drop C prefabs follow one after the other as the final wave starts (ours), and it is done once they are dead. The order of the squads is capture; which objective each belongs to and that the steps are sequential are ours. The phase's other triggers and volumes are not written.`,
      objectives: ["cliff_trigger_volume_objective", "kill_captain_generic_objective", "final_wave"],
      encs: [LANDING, HIGHWAY],
      body: `cliff_trigger_volume_objective.announce()
${LANDING}.begin_landing()
sleep_until(cliff_trigger_volume_objective.reached())
cliff_trigger_volume_objective.finish()
kill_captain_generic_objective.announce()
${HIGHWAY}.begin_assault()
sleep_until(${HIGHWAY}.assault_cleared())
kill_captain_generic_objective.finish()
final_wave.announce()
${HIGHWAY}.begin_final()
sleep_until(${HIGHWAY}.final_cleared())
final_wave.finish()`,
    },
    {
      name: "phase_highway_end",
      region: "highway",
      short: "the end (inferred last)",
      outro: true,
      comment: `the end of the mission. Inferred: the phase row has no objective and no other row, and one run of the live capture shows the activity complete after the final wave; it is placed last. The phase waits a short time and completes the activity. The lifetime then ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder).`,
      objectives: [],
      body: `sleep(3)  # open value: ours
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: LANDING,
      id: 0xbf1d6e1a,
      header: `The landing: the bundle 0xbf1d6e1a (slice set 24; no name found for it). Written: the landing squad, the one squad of it that one run of the live capture shows change on the mission host. Not written: the bridge, corridor, sniper and rear-landing squads and the main squad and objective: that run does not show them change.`,
      body(e) {
        return sections(e, { landing: [{ p: ["sq_landing"] }] });
      },
    },
    {
      bundle: HIGHWAY,
      id: 0xbd3354e6,
      header: `The highway: the bundle 0xbd3354e6 (slice set 112; no name found for it). Written: the squads one run of the live capture shows change after the party enters slice 112, in that order: the skiffs; the intro A prefab's first two squads; the drop A prefab's four squads and dropship; the drop bounce prefab's two squads and dropship; the drop B prefab's five squads and dropship; the drop C prefab's three squads and dropship. Which objective each belongs to and that they are placed one after the other, each once the one before is dead, are ours. Not written: the intro A prefab's other two squads, the captain's squad, the dreg squads, the skiff pilots' paths and the skiff placement trigger, the prefabs' objectives, monitors and volumes, the kill volumes and the main objective: one run of the live capture does not show them change and what places them is not in the rows.`,
      extraDecls: [
        `${W}_prefab2 enc_fa_intro_a`, `${W}_prefab4_ship enc_fa_drop_a`, `${W}_prefab2_ship enc_fa_drop_bounce`, `${W}_prefab5_ship enc_fa_drop_b`, `${W}_prefab3_ship enc_fa_drop_c`,
      ],
      body(e) {
        e.bools.push("assault_done = false", "final_done = false");
        const step = (inst) => `    ${inst}.place_all()\n    sleep_until(${inst}.dead())`;
        return `def begin_assault():
    sc_assault.wake()

script sc_assault():
    ${e.P("sq_skiffs")}
${step("enc_fa_intro_a")}
${step("enc_fa_drop_a")}
${step("enc_fa_drop_bounce")}
    assault_done = true

def assault_cleared():
    return assault_done

def begin_final():
    sc_final.wake()

script sc_final():
${step("enc_fa_drop_b")}
${step("enc_fa_drop_c")}
    final_done = true

def final_cleared():
    return final_done`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("infidel.mjs")) console.log(JSON.stringify(buildBatch9(spec)));

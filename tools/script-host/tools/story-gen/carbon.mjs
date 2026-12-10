// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { HDR, comment } from "../strike-gen/lib.mjs";
import { READY } from "../strike-gen/build.mjs";
import { CAPTURE_IDENTITY, buildBatch11 } from "./batch11_common.mjs";

export const W = "pvp_city_defense_carbon";
// No name was found for the phase bundle (0x1b5f889f), so the root names it by its group id; none was found for the mission's one
// encounter bundle either (0x542fad1e): it is a file named for its group id (ours).
const PHASES = 0x1b5f889f;
const WELLS = "bundle_542fad1e";
const WELL = `${W}_well`;
const DARK = `${W}_darkness`;

const wells = Array.from({ length: 8 }, (_, i) => `quest_well_of_light${String(i).padStart(2, "0")}`);

const WELL_CLASS = [
  WELL,
  `${HDR.trim()}
#
# es\\${W}\\${WELL}.esu
#
${comment(`A well of light as the bundle keeps it (rows quest_well_of_light<NN>.o_well, .pm_trigger and ._triggervolume): the well's object, the volume and the player monitor over it. The script raises the object and the well is reached once a player is inside the volume (inferred from the names). The kill volumes and the Taken effect device of the bundle are not written. Our name for the class.`)}

object o_well
trigger_volume _triggervolume
player_monitor pm_trigger bind(_triggervolume)

def raise():
    o_well.create()

def reached():
    return pm_trigger.test_any_inside()
`,
];

const DARK_CLASS = [
  DARK,
  `${HDR.trim()}
#
# es\\${W}\\${DARK}.esu
#
${comment(`The darkness objective as the bundle keeps it (rows quest_darkness_objective.candy_chest and .ho_marked_void): a chest object and a hop-on, the latter not written. The script raises the chest once the wells are done (ours: inferred from the name). Our name for the class.`)}

object candy_chest

def raise():
    candy_chest.create()
`,
];

export const spec = {
  world: W,
  phaseBundle: PHASES,
  rootBundle: PHASES,
  start: ["pvp_city_defense", "carbon_phase00"],
  pad: 16,
  extraClasses: [WELL_CLASS, DARK_CLASS],
  encountersComment: `The encounter is the mission's own bundle (served in the world's one slice set); no name was found for it, so it is a file named for its group id. It holds eight wells of light, the darkness objective and the Taken effect device, and the world has no squads. Which wells come in which order is ours (inferred from their numbers; see the README).`,
  rootComment: `Shadows at Twilight (world ${W}; activity 226). The root starts nothing of its own: it declares the one phase row of its bundle (0x1b5f889f; no name was found for it, so the bundle is named by its group id) and the phase is the mission file beside it. Authored for this project from the rows of the content export. ${CAPTURE_IDENTITY("the one phase, one objective and the eight numbered wells of light of its bundle")}. It is not Bungie's script (see the README beside the scripts). The mission's dialogue and music sequences and checkpoints are not written.`,
  regionsComment: `The region is the slice set's own (FNV-1 of pvp_city_defense equals the region hash of slice set 0, the world's only slice set). The live capture (Xbox 360, build 51539) shows the same one slice as the start.`,
  sliceNote: "# slices: the one slice set of the world; the live capture (Xbox 360, build 51539) shows it as the start",
  phases: [
    {
      name: "carbon_phase00",
      region: "pvp_city_defense",
      short: "the whole mission (the start and the end)",
      outro: true,
      comment: `the whole mission: the world has one phase row and one objective, carbon_generic_objective (an incoming and a completion line, no trigger of its own). Once the party is ready the activity goes live here. The eight wells of light (quest_well_of_light00 to 07) are raised and reached one after the other in the order of their numbers (ours: inferred from the names), then the darkness objective's chest is raised (ours); the objective is done at the end and the activity is completed. Reaching a well is a player waiting in its volume (inferred from the monitor's name; in game this wait would stall if nobody enters it). The lifetime ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder).`,
      objectives: ["carbon_generic_objective"],
      encs: [WELLS],
      body: `${READY}
carbon_generic_objective.announce()
${WELLS}.begin_wells()
sleep_until(${WELLS}.wells_cleared())
carbon_generic_objective.finish()
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: WELLS,
      id: 0x542fad1e,
      header: `The wells: the bundle 0x542fad1e (the world's one slice set; no name found for it). Written: the eight wells of light (each its object, volume and monitor) and the darkness objective's chest. The order of the wells (their numbers) and that the chest follows them are ours (inferred). Not written: the kill volumes (kv_death_fall and the others), the soft-collision volumes, the marked-void hop-on and the Taken effect device: nothing says what places them.`,
      body(e) {
        e.bools.push("wells_done = false");
        return `def begin_wells():
    sc_wells.wake()

script sc_wells():
${wells.map((w) => `    ${w}.raise()\n    sleep_until(${w}.reached())`).join("\n")}
    quest_darkness_objective.raise()
    wells_done = true

def wells_cleared():
    return wells_done`;
      },
      extraDecls: [...wells.map((w) => `${WELL} ${w}`), `${DARK} quest_darkness_objective`],
    },
  ],
};

if (process.argv[1]?.endsWith("carbon.mjs")) console.log(JSON.stringify(buildBatch11(spec)));

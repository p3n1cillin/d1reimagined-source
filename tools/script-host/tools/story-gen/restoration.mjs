// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { HDR, comment } from "../strike-gen/lib.mjs";
import { READY } from "../strike-gen/build.mjs";
import { buildBatch9, sections } from "./batch9_common.mjs";

export const W = "act_cosmo_m0_5_hangar";
// No name was found for the mission's three encounter bundles: each is a file named for its group id (ours).
const PLACE = "bundle_d7f68da0"; // slice 56 (delta_s): the mission's own placements
const AMB = "bundle_7556a7bb"; // slice 104 (hangar)
const FALLEN = "bundle_b41e2f1d"; // slice 104 (hangar)

// The mission's objective placements keep their object in a row <name>._object (our name for the class).
const PLACEMENT = `${HDR.trim()}
#
# es\\${W}\\${W}_placement.esu
#
${comment("A placement as the bundle keeps it (row <name>._object): the one object the script creates. Our name for the class.")}

object _object

def place():
    _object.create()
`;

export const spec = {
  world: W,
  phaseBundle: W,
  start: ["delta_s", "cosmo_m0_5_phase00_delta_s"],
  pad: 30,
  extraClasses: [[`${W}_placement`, PLACEMENT]],
  encountersComment: `The encounters are the mission's own bundles; none has a name found, so each is a file named for its group id. Which phase and objective a squad belongs to is ours; that one run of the live capture serves it, and in which order, is capture (see the README). The slice-56 bundle (0xd7f68da0) is one that run shows a public instance serve (the mission's own placements and its ambient encounters); only the placements are written. The slice-0 and the other slice bundles (0xed3c5b0a and the rest) are not written.`,
  rootComment: `Restoration (world ${W}; activity 166 and the activities that name the same world). The root starts nothing of its own: it declares the three phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export; the start slice, the objective order and the slice sequence come from one run of the live capture (Xbox 360, build 51539) of this same world (provenance label capture); the place of the last phase (cosmo_m0_5_phase02_hangar, with the one objective that run never serves) is inferred; the flow inside a phase is read from row names and is ours or inferred wherever it says so. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue sequences, its cinematics and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: delta_s is slice set 56 and hangar 104). One run of the live capture (Xbox 360, build 51539; label capture) shows the party start in slice 56 (public, the fixture's) and move 56, 104. A phase's region here is the slice its first objective is served in: the first phase in delta_s, the walk to the hangar and the last phases in hangar for the objectives served there. The capture is of one run: it gives the order and the slices, not timings, and no timing is taken from it.`,
  sliceNote: "# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants",
  phases: [
    {
      name: "cosmo_m0_5_phase00_delta_s",
      region: "delta_s",
      short: "the two opening objectives (the start)",
      comment: `the start, so once the party is ready the activity goes live here. Two objectives in the order one run of the live capture shows them: obj_m0_5_o1 and obj_m0_5_o2 (no trigger of their own), both active in slice 56. In that run the mission's own placements (obj_placement_m0_5_o1 and obj_placement_m0_5_o2, each with one object, and the map marker o_m0_5_map_marker) were served by the public instance of slice 56, not by the mission host: the script places them anyway (ours), the map marker and the first placement with the first objective and the second placement with the second. What completes each objective is not observed: each wait is an open value of ours. The phase's third objective (obj_m0_5_o3) never activates in that run and is not scripted (open); the phase's backup monitor and volume, the crashed ship's flare and the nav points are not written.`,
      objectives: ["obj_m0_5_o1", "obj_m0_5_o2"],
      encs: [PLACE],
      body: `${READY}
obj_m0_5_o1.announce()
${PLACE}.place_o1()
sleep(10)  # open value: ours, nothing observed says what completes the first objective
obj_m0_5_o1.finish()
obj_m0_5_o2.announce()
${PLACE}.place_o2()
sleep(10)  # open value: ours, nothing observed says what completes the second objective
obj_m0_5_o2.finish()`,
    },
    {
      name: "cosmo_m0_5_phase01_hangar",
      region: "hangar",
      short: "go to the hangar, loot",
      comment: `the hangar. Two objectives in the order one run of the live capture shows them: obj_m0_5_goto_hangar (active in slice 56 and then in 104; a trigger of its own with no volume row, bound to the phase's hangar location) and obj_m0_5_loot (active in 104). That the first is done when its trigger has fired is inferred from the row names; trigger firing is never on the wire, so in game this wait would stall if the trigger never fires. The hangar's two bundles (${AMB} and ${FALLEN}, served by the mission host on the entry to slice 104) place their squads as the loot objective starts (ours: which objective they belong to is not observed; they are not waited on): ${AMB} the north and the south Fallen squads, ${FALLEN} the ultra and the first three Vandal squads, each in the order that run shows them change. What completes the loot objective is not observed (its loot row is not written): the wait is an open value of ours. The phase's other player monitor, volume and nav points are not written.`,
      objectives: ["obj_m0_5_goto_hangar", "obj_m0_5_loot"],
      areas: { obj_m0_5_goto_hangar: "hangar" },
      decls: [["location", "hangar"]],
      encs: [AMB, FALLEN],
      body: `obj_m0_5_goto_hangar.announce()
sleep_until(obj_m0_5_goto_hangar.reached())
obj_m0_5_goto_hangar.finish()
obj_m0_5_loot.announce()
${AMB}.begin_ambush()
${FALLEN}.begin_ambush()
sleep(10)  # open value: ours, nothing observed says what completes the loot objective
obj_m0_5_loot.finish()`,
    },
    {
      name: "cosmo_m0_5_phase02_hangar",
      region: "hangar",
      short: "the end (inferred last)",
      outro: true,
      comment: `the end of the mission. Inferred: the phase's only objective (obj_m0_5_generic) is never served in one run of the live capture, which shows the activity complete after the loot objective; it is placed last, is not scripted and ends at once. The phase waits a short time and completes the activity. The lifetime then ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder).`,
      objectives: [],
      body: `sleep(3)  # open value: ours
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: PLACE,
      id: 0xd7f68da0,
      header: `The placements: the bundle 0xd7f68da0 (slice set 56; no name found for it). Written: the mission's own placements, obj_placement_m0_5_o1 and obj_placement_m0_5_o2 (one object each) and the map marker o_m0_5_map_marker, which one run of the live capture shows served by the public instance of slice 56 (labelled: not the mission host). Not written: everything else of the bundle (the ambient encounters, the patrols, the dropships, the beacons and candy objects, the cable placement, the hive spawner and the volumes): not mission content and not shown to change on the mission host.`,
      extraDecls: [`${W}_placement obj_placement_m0_5_o1`, `${W}_placement obj_placement_m0_5_o2`],
      body(e) {
        e.obj("o_m0_5_map_marker");
        return `def place_o1():
    obj_placement_m0_5_o1.place()
    o_m0_5_map_marker.create()

def place_o2():
    obj_placement_m0_5_o2.place()`;
      },
    },
    {
      bundle: AMB,
      id: 0x7556a7bb,
      header: `The Fallen of the hangar: the bundle 0x7556a7bb (slice set 104; no name found for it). Written: the north Fallen squad 2 and the south Fallen squad 1, the two squads of it that one run of the live capture shows change on the mission host, and the final fallback trigger with its volume (declared; what it gates is not observed). Not written: the other ambient squads, the Shank squad, the ship's squads, the firing areas, the squad group and the bubble monitor: that run does not show them change.`,
      body(e) {
        e.trig("pt_final_fallback");
        return sections(e, { ambush: [{ p: ["sq_amb_fallen_north_2", "sq_amb_fallen_south_1"] }] });
      },
    },
    {
      bundle: FALLEN,
      id: 0xb41e2f1d,
      header: `The hangar's ultra and Vandals: the bundle 0xb41e2f1d (slice set 104; no name found for it). Written: the ultra squad and the Vandal squads 1 to 3, the squads of it that one run of the live capture shows change on the mission host, in that order. Not written: the Vandal squads 4 to 7, the ultra gang squads and group, the ultra audio object and the firing areas: that run does not show them change.`,
      body(e) {
        return sections(e, { ambush: [{ p: ["sq_amb_fallen_ultra"] }, { p: ["sq_amb_fallen_vandal_1"] }, { p: ["sq_amb_fallen_vandal_2"] }, { p: ["sq_amb_fallen_vandal_3"] }] });
      },
    },
  ],
};

if (process.argv[1]?.endsWith("restoration.mjs")) console.log(JSON.stringify(buildBatch9(spec)));

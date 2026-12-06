// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { HDR, comment } from "../strike-gen/lib.mjs";
import { READY } from "../strike-gen/build.mjs";
import { CUTSCENE_CLASS, buildBatch10, sections } from "./batch10_common.mjs";

export const W = "act_cosmo_m0_highway";
// No name was found for the mission's five encounter bundles: each is a file named for its group id (ours).
const PIGEONS = "bundle_ecf574b5"; // slice 112 (highway)
const BREACH = "bundle_fc0e45a3"; // slice 24 (breach)
const GRAVEYARD = "bundle_9243dffb"; // slice 96 (graveyard)
const HANGAR = "bundle_062dd95d"; // slice 104 (hangar)

const PIGEON_NAMES = Array.from({ length: 22 }, (_, i) => `pigeon_${i + 1}`);

// The mission's placement keeps its object in a row <name>._object (our name for the class).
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
  start: ["highway", "cosmo_m0_phase00_highway_intro"],
  pad: 32,
  extraClasses: [[`${W}_cutscene`, CUTSCENE_CLASS(W)], [`${W}_placement`, PLACEMENT]],
  encountersComment: `The encounters are the mission's own bundles; none has a name found, so each is a file named for its group id. Which phase and objective a squad belongs to is ours; that one run of the live capture (Xbox 360, build 51539) serves it, and in which order, is from that run of the live capture (Xbox 360, build 51539) (see the README). The dialogue and music bundle (0x3c2f5ed5) and the other slice bundles (public or shared with other worlds) are not written.`,
  rootComment: `A Guardian Rises (world ${W}; activity 164 and the activities that name the same world). The root starts nothing of its own: it declares the seven phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export; the start slice, the objective order and the slice sequence come from one run of the live capture (Xbox 360, build 51539) of this same world (provenance label capture); the place of the intro and the outro phase is inferred; the flow inside a phase is read from row names and is ours or inferred wherever it says so. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences, its cinematics (but the outro's) and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: highway is slice sets 112 and 113, which share one hash, breach is slice set 24, graveyard 96 and hangar 104 and 105, which share one hash). One run of the live capture (Xbox 360, build 51539; label capture) shows the party enter slice 113 first and then move 112, 24, 96, 104, 105 (the completion). A phase's region here is the slice its first objective is served in: the first two phases in highway, the walk to the graveyard in breach (24), the graveyard phase in graveyard (96) and the hangar phases in hangar (104). The live capture (Xbox 360, build 51539) is of one run: it gives the order and the slices, not timings, and no timing is taken from it.`,
  sliceNote: "# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants",
  phases: [
    {
      name: "cosmo_m0_phase00_highway_intro",
      region: "highway",
      short: "the intro (the start, inferred)",
      comment: `the start (inferred: the phase holds only cinematic rows and a static skeleton object and its name says intro), so once the party is ready the activity goes live here and the phase ends at once. Its two cinematics (pf_104_res and pf_104_res_fp) are not written: that run does not show them and cinematic playback is not observable (open).`,
      objectives: [],
      body: READY,
    },
    {
      name: "cosmo_m0_phase00_highway",
      region: "highway",
      short: "the first objective",
      comment: `the highway. One objective, obj_m0_phase00_m1 (a volume with its own trigger), the first objective one run of the live capture (Xbox 360, build 51539) shows, active from the move to slice 112: that it is done when its trigger has fired is inferred from the row names; trigger firing is never on the wire, so in game this wait would stall if the trigger never fires. The 22 pigeon objects of the highway bundle (${PIGEONS}, served on the entry to slice 112) are created as it starts (that run shows them change at the entry; which objective they belong to is ours). The phase's two a-b triggers (pt_ab and pt_ab_1, with volumes) are declared and not waited on; its wall monitor is not written.`,
      objectives: ["obj_m0_phase00_m1"],
      trigs: ["pt_ab", "pt_ab_1"],
      encs: [PIGEONS],
      body: `obj_m0_phase00_m1.announce()
${PIGEONS}.arm_pigeons()
sleep_until(obj_m0_phase00_m1.reached())
obj_m0_phase00_m1.finish()`,
    },
    {
      name: "cosmo_m0_phase01_breach",
      region: "highway",
      short: "investigate the wall, the weapon",
      comment: `the wall and the weapon. Two objectives in the order one run of the live capture (Xbox 360, build 51539) shows them: obj_investigate_wall (a volume with its own trigger; active in slice 112 and still active as the party enters slice 24) and obj_get_weapon (announced in that run and never shown active: scripted as announced and then done, ours; whether it went active is open). The first is done when its trigger has fired (inferred; in game this wait would stall if the trigger never fires). The weapon object (o_weapon) is created with the second (that run shows it change as the objective is announced). The phase's weapon-cinematic trigger, its gating trigger and volume and the cinematic itself are not written.`,
      objectives: ["obj_investigate_wall", "obj_get_weapon"],
      decls: [["object", "o_weapon"]],
      body: `obj_investigate_wall.announce()
sleep_until(obj_investigate_wall.reached())
obj_investigate_wall.finish()
obj_get_weapon.announce()
o_weapon.create()
sleep(3)  # open value: ours, nothing observed says what completes the weapon objective
obj_get_weapon.finish()`,
    },
    {
      name: "cosmo_m0_phase01b_breach",
      region: "breach",
      short: "through the breach to the graveyard",
      comment: `the breach. One objective, obj_goto_graveyard (a volume with its own trigger), active in slice 24 and in 96 in that run: done when its trigger has fired (inferred; in game this wait would stall if the trigger never fires). The breach bundle (${BREACH}, served on the entry to slice 24) places its 16 squads that one run of the live capture (Xbox 360, build 51539) shows change while this objective is active, in the order that run shows them (the first Vandal, the bounce-down, wall, drop-down, floor and garage squads, among them), one after the other, not waited on (ours: which objective they belong to is read from when that run shows them change).`,
      objectives: ["obj_goto_graveyard"],
      encs: [BREACH],
      body: `obj_goto_graveyard.announce()
${BREACH}.begin_breach()
sleep_until(obj_goto_graveyard.reached())
obj_goto_graveyard.finish()`,
    },
    {
      name: "cosmo_m0_phase02_graveyard",
      region: "graveyard",
      short: "the graveyard",
      comment: `the graveyard. One objective, obj_m0_m04 (no trigger of its own), active in slice 96. The graveyard bundle (${GRAVEYARD}, served on the entry to slice 96) places its six squads that one run of the live capture (Xbox 360, build 51539) shows change (the first drop, the sniper, the second drop and its b squad, the upgrade squad and the exit shanks), in that order, as the objective starts (ours: that the steps are sequential is not observed); the objective is done once they are dead (ours: what counts is not observed). The phase's backup trigger (pt_obj_backup_adv) is declared and not waited on; its object row and nav point are not written.`,
      objectives: ["obj_m0_m04"],
      trigs: ["pt_obj_backup_adv"],
      encs: [GRAVEYARD],
      body: `obj_m0_m04.announce()
${GRAVEYARD}.begin_graveyard()
sleep_until(${GRAVEYARD}.graveyard_cleared())
obj_m0_m04.finish()`,
    },
    {
      name: "cosmo_m0_phase03_hangar",
      region: "hangar",
      short: "the hangar",
      comment: `the hangar. Two objectives in the order one run of the live capture (Xbox 360, build 51539) shows them: obj_m0_m04a (a volume with its own trigger) and obj_m0_m04b (no trigger of its own), active in slice 104. The first is done when its trigger has fired (inferred; in game this wait would stall if the trigger never fires). The hangar bundle (${HANGAR}, served on the entry to slice 104) places the mission's placement object (obj_placement_m0_m05) and the gating squad and the three playership squads with the first (that run shows them change while it is active), and the two hangar Fallen squads with the second, which is done once they are dead (ours: what counts is not observed). The phase's go-to-the-hangar objective is never served in that run and is not scripted (open); its action point and the other rows are not written.`,
      objectives: ["obj_m0_m04a", "obj_m0_m04b"],
      encs: [HANGAR],
      body: `obj_m0_m04a.announce()
${HANGAR}.begin_gating()
sleep_until(obj_m0_m04a.reached())
obj_m0_m04a.finish()
obj_m0_m04b.announce()
${HANGAR}.begin_fallen()
sleep_until(${HANGAR}.fallen_cleared())
obj_m0_m04b.finish()`,
    },
    {
      name: "cosmo_m0_phase04_outro",
      region: "hangar",
      short: "the outro cinematic (inferred last)",
      outro: true,
      comment: `the end of the mission. One run of the live capture (Xbox 360, build 51539) shows the party move to slice 105 after the last objective and the activity complete a second later; the phase that holds the cinematic pf_105_cto is placed last for that reason and its name (inferred). The hangar bundle's two initial squads (that run shows them change on the entry to slice 105) are placed as the phase starts. The activity is completed, then the cinematic plays; the lifetime then ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder). What the cinematic shows is not written; playback is not observable.`,
      objectives: [],
      instances: [[`${W}_cutscene`, "pf_105_cto"]],
      encs: [HANGAR],
      body: `${HANGAR}.begin_outro()
set_activity_complete()
pf_105_cto.play()
sleep_until(pf_105_cto.done())`,
    },
  ],
  encounters: [
    {
      bundle: PIGEONS,
      id: 0xecf574b5,
      header: `The highway: the bundle 0xecf574b5 (slice set 112; no name found for it). Written: the 22 pigeon objects, which one run of the live capture (Xbox 360, build 51539) shows change on the entry to slice 112. Not written: the ghost objects and performance, the ghost squad, the four triggers (the bubble and a-b triggers) and the rest: that run does not show them change.`,
      body(e) {
        e.obj(...PIGEON_NAMES);
        return `def arm_pigeons():\n${PIGEON_NAMES.map((n) => `    ${n}.create()`).join("\n")}`;
      },
    },
    {
      bundle: BREACH,
      id: 0xfc0e45a3,
      header: `The breach: the bundle 0xfc0e45a3 (slice set 24; no name found for it). Written: the 16 squads one run of the live capture (Xbox 360, build 51539) shows change after the party enters slice 24, in that order: the first Vandal, the third bounce-down, the third left-wall, the fifth drop-down, the first and second Fallen squads, the sixth drop-down, floor and right-wall squads, the seventh drop-down and left-wall squads, the eighth Fallen squad, the second and third garage Vandal squads, the garage melee squad and the garage exit. They are placed one after the other, not waited on (ours). Not written: the 14 squads that never change in that run, the objects (the breach controls, lights, cables, tripwires, grates and chest), the 21 triggers, the sequences and the performances: that run does not show them change or nothing says what places them.`,
      body(e) {
        return sections(e, {
          breach: [
            "sq_fallen_first_vandal", "sq_fallen_bouncedown_c", "sq_fallen_wall_l_c", "sq_fallen_dropdown_e", "sq_fallen_1c", "sq_fallen_2", "sq_fallen_dropdown_f", "sq_fallen_floor_f",
            "sq_fallen_wall_r_f", "sq_fallen_dropdown_g", "sq_fallen_wall_l_g", "sq_fallen_h", "sq_fallen_garage_vandals_2", "sq_fallen_garage_vandals_3", "sq_fallen_garage_melee", "sq_fallen_garage_exit",
          ].map((n) => ({ p: [n] })),
        });
      },
    },
    {
      bundle: GRAVEYARD,
      id: 0x9243dffb,
      header: `The graveyard: the bundle 0x9243dffb (slice set 96; no name found for it). Written: the six squads one run of the live capture (Xbox 360, build 51539) shows change after the party enters slice 96, in that order: the first drop, the sniper, the second drop and its b squad, the upgrade squad and the exit shanks. Not written: the six squads that never change in that run (the four dropships, the tank dropship and the drop-down), the ketch objects, the signal flare, the gantry, the ten triggers, the skiff passenger, the objective and the cinematic: that run does not show them change or nothing says what places them.`,
      body(e) {
        e.bools.push("graveyard_done = false");
        const st = (list) => list.map((s) => `    ${e.P(...s)}`).join("\n");
        return `def begin_graveyard():
    sc_graveyard.wake()

script sc_graveyard():
${st([["sq_fallen_m0_drop_1"], ["sq_fallen_m0_sniper"], ["sq_fallen_m0_drop_2", "sq_fallen_m0_drop_2_b"], ["sq_fallen_m0_upgrade"], ["sq_fallen_m0_exit_shanks"]])}
    sleep_until(${e.D("sq_fallen_m0_drop_1", "sq_fallen_m0_sniper", "sq_fallen_m0_drop_2", "sq_fallen_m0_drop_2_b", "sq_fallen_m0_upgrade", "sq_fallen_m0_exit_shanks")})
    graveyard_done = true

def graveyard_cleared():
    return graveyard_done`;
      },
    },
    {
      bundle: HANGAR,
      id: 0x062dd95d,
      header: `The hangar: the bundle 0x062dd95d (slice set 104; no name found for it). Written: the eight squads one run of the live capture (Xbox 360, build 51539) shows change, in that order: the gating squad and the three playership squads (slice 104, while the first hangar objective is active), the first and second hangar Fallen squads (slice 104), and the two initial squads (the entry to slice 105); and the mission's placement (obj_placement_m0_m05), which that run shows change as the first hangar objective starts. Not written: the placement's filter, the hangar objective, the gating, exit, ship and wire objects, the four triggers: that run does not show them change or nothing says what places them.`,
      extraDecls: [`${W}_placement obj_placement_m0_m05`],
      body(e) {
        e.bools.push("fallen_done = false");
        return `def begin_gating():
    obj_placement_m0_m05.place()
    sc_gating.wake()

script sc_gating():
    ${e.P("sq_m0_fallen_gating")}
    ${e.P("sq_ch1_fallen_on_playership_1", "sq_ch1_fallen_on_playership_2", "sq_ch1_fallen_on_playership_3")}

def begin_fallen():
    sc_fallen.wake()

script sc_fallen():
    ${e.P("sq_m0_fallen_1")}
    ${e.P("sq_m0_fallen_2")}
    sleep_until(${e.D("sq_m0_fallen_1", "sq_m0_fallen_2")})
    fallen_done = true

def fallen_cleared():
    return fallen_done

def begin_outro():
    sc_outro.wake()

script sc_outro():
    ${e.P("sq_m0_fallen_init", "sq_m0_fallen_init_b")}`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("agr.mjs")) console.log(JSON.stringify(buildBatch10(spec)));

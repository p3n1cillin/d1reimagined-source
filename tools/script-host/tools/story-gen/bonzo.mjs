// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY } from "../strike-gen/build.mjs";
import { buildBatch9, sections, squadSetClass } from "./batch9_common.mjs";

export const W = "quest_bonzo_dlc01";
// No name was found for the mission's three encounter bundles: each is a file named for its group id (ours).
const BLAST = "bundle_b94fb2d7"; // slice 16 (blast)
const REFINERY = "bundle_478ee338"; // slice 152 (refinery)
const GROTTO = "bundle_02136f70"; // slice 120 (hive_shore)

const SHOW = `def show(o):
    o.set_incoming()
    o.set_active()

def done(o):
    o.set_complete()
    o.clear()`;

// The Hive thrall spawners keep their squads in rows <name>.t00, .t01, ... (and the same with an _x suffix). Our names for the classes.
const THRALL_BASE = squadSetClass(W, "thrall_base", ["t00", "t01"], "A thrall spawner as the bundle keeps it (rows <name>.t00 and <name>.t01). The script places the squads; the spawner's other squads, effect object, sequence and navigation point are not written.", "def place_all():\n    t00.place()\n    t01.place()");
const THRALL = squadSetClass(
  W,
  "thrall",
  ["t00", "t01", "t02", "t00_x", "t01_x", "t02_x"],
  "A thrall spawner as the bundle keeps it (rows <name>.t00 to .t02 and the same with an _x suffix). The script places the squads; the spawner's other squads, effect object, sequence and navigation point are not written.",
  "def place_main():\n    t00.place()\n    t01.place()\n    t02.place()\n\ndef place_x():\n    t00_x.place()\n    t01_x.place()\n    t02_x.place()"
);
// The ritual prefab of the refinery keeps its three squads in rows ritual_spawn_of_crota_prefab.<name>.
const RITUAL = squadSetClass(
  W,
  "ritual",
  ["ritual_acolytes_squad", "spawn_of_crota_squad", "wave_spawns_squad"],
  "The ritual prefab as the bundle keeps it (rows <name>.ritual_acolytes_squad, .spawn_of_crota_squad and .wave_spawns_squad). The script places the squads; the prefab's spawner object, objective, firing areas, timer, monitor and volume are not written.",
  "def place_acolytes():\n    ritual_acolytes_squad.place()\n\ndef place_spawn():\n    spawn_of_crota_squad.place()\n\ndef place_waves():\n    wave_spawns_squad.place()"
);

export const spec = {
  world: W,
  phaseBundle: W,
  start: ["blast", "goto_bonzo_phase00"],
  pad: 22,
  extraClasses: [THRALL_BASE, THRALL, RITUAL],
  encountersComment: `The encounters are the mission's own bundles; none has a name found, so each is a file named for its group id. Which phase and objective a squad belongs to is ours; that one run of the live capture serves it, and in which order, is capture (see the README). The dialogue and music bundle (0xda7309d3) and the other slice bundles (0x7556a7bb and the rest) are not written.`,
  rootComment: `Fist of Crota (world ${W}; activity 207 and the activities that name the same world). The root starts nothing of its own: it declares the two phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export; the start slice, the objective order and the slice sequence come from one run of the live capture (Xbox 360, build 51539) of this same world (provenance label capture); the flow inside a phase is read from row names and is ours or inferred wherever it says so. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences, its cinematics and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: blast is slice set 16, refinery 152 and hive_shore 120). One run of the live capture (Xbox 360, build 51539; label capture) shows the party start in slice 16 (the fixture's, private) and move 16, 152, 120. A phase's region here is the slice its first objective is served in: the walk to the grotto in blast (16, then 152 and 120) and the last phase in hive_shore (120); slice 152 is passed through and has no phase of its own. The capture is of one run: it gives the order and the slices, not timings, and no timing is taken from it.`,
  sliceNote: "# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants",
  phases: [
    {
      name: "goto_bonzo_phase00",
      region: "blast",
      short: "go to the grotto (the start)",
      comment: `the start, so once the party is ready the activity goes live here. One objective, pf_goto_grotto (a trigger of its own with no volume row, bound to the phase's hive_shore location), active in slices 16, 152 and 120; that it is done when its trigger has fired is inferred from the row names (it completes near the move from 152 to 120 in that run); trigger firing is never on the wire, so in game this wait would stall if the trigger never fires. The Omnigul fight, the ritual and the Bonzo fights all happen inside this phase across slices 16, 152 and 120 in that run. The blast bundle (${BLAST}, served on the entry to slice 16) and the refinery bundle (${REFINERY}, served on the entry to 152) place their squads on their own threads as the objective starts, each in the order that run shows them change (ours: that they start together is not observed; the order within a bundle is capture). The phase's other trigger (pt_grotto_start) is never crossed in that run and is not written (open).`,
      objectives: ["pf_goto_grotto"],
      areas: { pf_goto_grotto: "hive_shore" },
      decls: [["location", "hive_shore"]],
      encs: [BLAST, REFINERY],
      body: `${READY}
pf_goto_grotto.announce()
${BLAST}.begin_blast()
${REFINERY}.begin_ritual()
sleep_until(pf_goto_grotto.reached())
pf_goto_grotto.finish()`,
    },
    {
      name: "kill_bonzo_phase01",
      region: "hive_shore",
      short: "approach and kill Bonzo",
      outro: true,
      comment: `the grotto. Two objectives, po_approach and po_fight (rows with no sub-rows of their own: the objective rows themselves), both active in slice 120 and going live together in that run; they are scripted one after the other (ours): the approach first, done when the phase's grotto trigger has fired (inferred from the row names; trigger firing is never on the wire, so in game this wait would stall if the trigger never fires), then the fight, done once the knight boss's squad is dead (ours: what counts is not observed). The grotto bundle (${GROTTO}, served on the entry to slice 120) places its squads as the approach starts, in the order one run of the live capture shows them change (the knight boss, the hall thrall and the shooters, the lake thrall, the two boomers). The mission completes once the fight is done: the phase waits a short time and completes the activity, and the lifetime then ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder). The phase's monitor and volume and its action point are not written.`,
      bare: ["po_approach", "po_fight"],
      trigs: ["pt_grotto"],
      encs: [GROTTO],
      defs: SHOW,
      body: `show(po_approach)
${GROTTO}.begin_grotto()
sleep_until(pt_grotto.is_triggered())
done(po_approach)
show(po_fight)
${GROTTO}.begin_fight()
sleep_until(${GROTTO}.fight_cleared())
done(po_fight)
sleep(3)  # open value: ours
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: BLAST,
      id: 0xb94fb2d7,
      header: `The blast: the bundle 0xb94fb2d7 (slice set 16; no name found for it). Written: the squads one run of the live capture shows change after the party enters slice 16, in that order: the fourth Fallen squad; the first two thrall squads of the first spawner; the third Fallen squad; the second dropship squad; the first and second Fallen squads; the first three thrall squads of the three other spawners (each its spawner's t00 to t02) and then the same with the _x suffix; Omnigul's squad. The plain squads are placed one after the other and the spawners' squads together by spawner (ours: the grouping is not observed). Omnigul's squad waits for the start trigger (pt_omnigul_start, declared with its volume; that it gates her is inferred from the name: in game this wait would stall if the trigger never fires); the leave trigger (pt_omnigul_leave) is declared and not waited on. Not written: the first, second and third Hive squads, the fifth and sixth Fallen squads, the first dropship squad, the spawners' other squads (t03 to t05), their effect objects and sequences, the hive announce and laugh sequences, the invulnerable hop-on and filter, the spawn object, the dropship paths and the kill volume: one run of the live capture does not show them change and what places them is not in the rows.`,
      extraDecls: [`${W}_thrall_base hive_crota_thrall_spawn`, `${W}_thrall hive_crota_thrall_spawn_1`, `${W}_thrall hive_crota_thrall_spawn_2`, `${W}_thrall hive_crota_thrall_spawn_3`],
      body(e) {
        e.trig("pt_omnigul_start", "pt_omnigul_leave");
        const plain = (...n) => `    ${e.P(...n)}`;
        return `def begin_blast():
    sc_blast.wake()

# The order is the one run of the live capture shows; the grouping of the spawners' squads is ours.
script sc_blast():
${plain("sq_bonzo_blast_fallen04")}
    hive_crota_thrall_spawn.place_all()
${plain("sq_bonzo_blast_fallen03")}
${plain("dropship_squad02")}
${plain("sq_bonzo_blast_fallen01")}
${plain("sq_bonzo_blast_fallen02")}
    hive_crota_thrall_spawn_1.place_main()
    hive_crota_thrall_spawn_2.place_main()
    hive_crota_thrall_spawn_3.place_main()
    hive_crota_thrall_spawn_1.place_x()
    hive_crota_thrall_spawn_2.place_x()
    hive_crota_thrall_spawn_3.place_x()
    sleep_until(pt_omnigul_start.is_triggered())
${plain("sq_omnigul")}`;
      },
    },
    {
      bundle: REFINERY,
      id: 0x478ee338,
      header: `The refinery: the bundle 0x478ee338 (slice set 152; no name found for it). Written: the squads one run of the live capture shows change after the party enters slice 152, in that order: the ritual's acolytes, the spawn of Crota and the wave spawns of the ritual prefab, then the five wave squads (the third and fourth together); and the six triggers with volumes it crosses (pt_init, pt_ramp, pt_ramp_1, pt_ramp_2, pt_railyard and pt_knights), declared and not waited on (what they gate is not observed). The squads are placed one after the other, not waited on (ours). Not written: the ritual's spawner object, objective, firing areas, timer, monitor and volume, the main objective, the kill volume and the player monitor: one run of the live capture does not show them change and what places them is not in the rows.`,
      extraDecls: [`${W}_ritual ritual_spawn_of_crota_prefab`],
      body(e) {
        e.trig("pt_init", "pt_ramp", "pt_ramp_1", "pt_ramp_2", "pt_railyard", "pt_knights");
        const plain = (...n) => `    ${e.P(...n)}`;
        return `def begin_ritual():
    sc_ritual.wake()

# The order is the one run of the live capture shows; that they are not waited on is ours.
script sc_ritual():
    ritual_spawn_of_crota_prefab.place_acolytes()
    ritual_spawn_of_crota_prefab.place_spawn()
    ritual_spawn_of_crota_prefab.place_waves()
${plain("sq_wave01")}
${plain("sq_wave02")}
${plain("sq_wave03", "sq_wave04")}
${plain("sq_wave05")}`;
      },
    },
    {
      bundle: GROTTO,
      id: 0x02136f70,
      header: `The grotto: the bundle 0x02136f70 (slice set 120; no name found for it). Written: the squads one run of the live capture shows change after the party enters slice 120, in that order: the knight boss; the hall thrall squad and the shooters; the lake thrall squad; the two boomer squads; and the two triggers with volumes it crosses (pt_intro and pt_grounded), declared and not waited on (what they gate is not observed). Not written: the teleport source and destination points, the wizard spawn object, the 28 cloud trap placements, the grounded hop-on and filter, the kill volumes and the objective: one run of the live capture does not show them change and what places them is not in the rows.`,
      body(e) {
        e.trig("pt_intro", "pt_grounded");
        return sections(e, {
          grotto: [{ p: ["sq_knight_boss"] }, { p: ["sq_hall_thrall", "sq_shooters"] }, { p: ["sq_lake_thrall"] }, { p: ["sq_boomer1", "sq_boomer2"] }],
          fight: [{ w: ["sq_knight_boss"] }],
        });
      },
    },
  ],
};

if (process.argv[1]?.endsWith("bonzo.mjs")) console.log(JSON.stringify(buildBatch9(spec)));

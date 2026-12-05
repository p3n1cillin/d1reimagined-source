// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY } from "../strike-gen/build.mjs";
import { buildBatch7, el, sections } from "./batch7_common.mjs";

export const W = "mission_pursuit";
// The regions are slice sets' own names (baby_dock 8, dock 48, thieves_den 184). No name was found for the mission's three encounter
// bundles: each is a file named for its group id (ours).
const START = "baby_dock";
const POOL = "bundle_6d57825c";
const CLIFF = "bundle_53a9d3d7";
const DEN = "bundle_a4930efa";

const G = (o) => `${o}.announce()\nsleep_until(${o}.reached())\n${o}.finish()`;

export const spec = {
  world: W,
  phaseBundle: W,
  start: [START, "phase_baby_dock_main"],
  pad: 24,
  encountersComment: `The encounters are the mission's own bundles; none has a name found, so each is a file named for its group id. Which phase and objective a squad belongs to is ours; that one run of the live capture serves it, and in which order, is capture (see the README). The bundles of the slices that run does not visit are not used.`,
  rootComment: `A Kell Rising (world ${W}; activity 214 and the activities that name the same world). The root starts nothing of its own: it declares the five phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export; the start slice, the objective order and the slice sequence come from one run of the live capture (Xbox 360, build 51539) of this same world (provenance label capture); the flow inside a phase is read from row names and is ours or inferred wherever it says so. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order; the order here is the one that run shows the phases' objectives in, and the last phase (thieves_den_end) is inferred. The mission's dialogue and music sequences, its cinematics and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: baby_dock is slice set 8, dock 48 and thieves_den 184). One run of the live capture (Xbox 360, build 51539; label capture) shows the party start in slice 8 and move 8, 48, 184. A phase's region here is the slice its first objective is served in: the first two phases in baby_dock, the ledge phase in dock and the last two in thieves_den. The capture is of one run: it gives the order and the slices, not timings, and no timing is taken from it.`,
  sliceNote: "# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants",
  phases: [
    {
      name: "phase_baby_dock_main",
      region: START,
      short: "pike, pool, kill the tank (the start)",
      comment: `the start, so once the party is ready the activity goes live here. Three objectives in the order one run of the live capture shows them, all active in the start slice: pike_trigger_volume_objective and pool_trigger_volume_objective (goto objectives: each is done once its own trigger has fired; trigger firing is never on the wire) and kill_tank_generic_objective. The baby dock's bundle (${POOL}, served on the entry to slice 8) holds the fight: the squads in the order that run shows them change (the pool skiff, the two first-wave Dreg pairs, the two second-wave Shank pairs, the deck servitor and the two deck Shanks) are placed one step at a time as the kill-tank objective starts, each step once the one before is dead (ours: that the steps are sequential, and that this is what the objective counts, is not observed; the spider tank squad, the tunnel Dregs and the third pool wave never change in that run and are not written). The phase's other rows (the dialogue and music sequences, the block, tank, cove and baby-exit volumes, the nav points) are not written.`,
      objectives: ["pike_trigger_volume_objective", "pool_trigger_volume_objective", "kill_tank_generic_objective"],
      encs: [POOL],
      body: `${READY}
${G("pike_trigger_volume_objective")}
${G("pool_trigger_volume_objective")}
kill_tank_generic_objective.announce()
${POOL}.begin_pool()
sleep_until(${POOL}.pool_cleared())
kill_tank_generic_objective.finish()`,
    },
    {
      name: "phase_dock_main",
      region: START,
      short: "Skolas, the summit",
      comment: `the dock. Four objectives in the order one run of the live capture shows them: skolas_trigger_volume_objective (a goto, active in slice 8 and then 48), damage_skolas_generic_objective, summit_trigger_volume_objective (a goto) and kill_summit_generic_objective, the last three in slice 48. The cliff's bundle (${CLIFF}, served on the entry to slice 48) holds the squads, in the order that run shows them: the flat Dregs, then the cliff Shank exploders, the skiff, the first cliff Dreg and the servitors (the exploders and the skiff once their bundle triggers have fired: inferred from the row names), placed as the damage-Skolas objective starts and counted by it once dead (ours: nothing observed says what damages Skolas); the second and third cliff Dregs and the laser web objects are placed as the kill-summit objective starts and it is done once the Dregs are dead (ours). The flee performance of Skolas is declared; what it does is not in the rows. The phase's fallen door object is not written.`,
      objectives: ["skolas_trigger_volume_objective", "damage_skolas_generic_objective", "summit_trigger_volume_objective", "kill_summit_generic_objective"],
      encs: [CLIFF],
      body: `${G("skolas_trigger_volume_objective")}
damage_skolas_generic_objective.announce()
${CLIFF}.begin_flat()
sleep_until(${CLIFF}.flat_cleared())
${CLIFF}.begin_cliff()
sleep_until(${CLIFF}.cliff_cleared())
damage_skolas_generic_objective.finish()
${G("summit_trigger_volume_objective")}
kill_summit_generic_objective.announce()
${CLIFF}.begin_summit()
sleep_until(${CLIFF}.summit_cleared())
kill_summit_generic_objective.finish()`,
    },
    {
      name: "phase_thieves_den_main",
      region: "dock",
      short: "the ledge, Skolas flees",
      comment: `the ledge. One objective, ledge_trigger_volume_objective (a goto), active in slice 48 and then 184. The den's bundle (${DEN}, served on the entry to slice 184) holds the ledge squads, in the order that run shows them: Skolas's squad, the ledge skiff and the first ledge Dreg. They are placed once the bundle's intro-spawn trigger has fired (inferred from the row name); the phase waits for the skiff and the Dreg to be dead (ours), then for the bundle's ledge trigger and Skolas's flee trigger (inferred from the row names; trigger firing is never on the wire). Skolas's squad is not waited on: Skolas flees (inferred from the trigger's name). The flee performance and the skiff's entry and exit points are not written.`,
      objectives: ["ledge_trigger_volume_objective"],
      encs: [DEN],
      body: `${G("ledge_trigger_volume_objective")}
${DEN}.begin_ledge()
sleep_until(${DEN}.ledge_cleared())`,
    },
    {
      name: "phase_thieves_den_boss",
      region: "thieves_den",
      short: "kill the mesa, kill the pit",
      comment: `the den. Two objectives, kill_mesa_generic_objective and kill_pit_generic_objective. One run of the live capture shows both active together in slice 184 and both staying active until the activity completes, the mesa first; here they run one after the other (sequential, in that order: ours; the overlap is not written). The den's bundle holds their squads. The mesa objective places the mesa captain and the two mesa Dregs and is done once they are dead (ours). The pit objective places the pit's three waves in the order that run shows them (the sniper, Dreg, Vandal and captain squads; then the exploder Shanks, the stealth Vandal and the servitor; then the turret Shanks, the major Vandals and the spear captain), each wave once the one before is dead (ours). In that run the pit's squads change before the mesa's; here the mesa's come first, following the objective order (open: which squads each objective counts is ours). The den trigger volume of the phase and its nav points are not written.`,
      objectives: ["kill_mesa_generic_objective", "kill_pit_generic_objective"],
      encs: [DEN],
      body: `kill_mesa_generic_objective.announce()
${DEN}.begin_mesa()
sleep_until(${DEN}.mesa_cleared())
kill_mesa_generic_objective.finish()
kill_pit_generic_objective.announce()
${DEN}.begin_pit()
sleep_until(${DEN}.pit_cleared())
kill_pit_generic_objective.finish()`,
    },
    {
      name: "phase_thieves_den_end",
      region: "thieves_den",
      short: "the end (inferred last)",
      outro: true,
      comment: `the end of the mission. Inferred: the phase row has no objective and no other row, and nothing observable says what it does; it is placed last because its name says so (the order of the other four is what one run of the live capture shows). The phase waits a short time and completes the activity. The lifetime then ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder).`,
      objectives: [],
      body: `sleep(3)  # open value: ours
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: POOL,
      id: 0x6d57825c,
      header: `The baby dock: the bundle 0x6d57825c (slice set 8; no name found for it). Written: the squads one run of the live capture shows change, in that order: the pool skiff, the first-wave Dreg squads 0 and 1 then 2 and 3, the second-wave Shank squads 0 and 1 then 2 and 3, the deck servitor, the two deck Shank shock-turret squads. Not written: the tunnel Dregs, the spider tank, the third pool wave (never change in that run), the skiff's entry and exit points, the firing areas and the squad groups: what places them is not in the rows.`,
      body(e) {
        return sections(e, {
          pool: [
            { pw: ["pool_skiff_squad"] },
            { pw: el(e, "pool_wave1_dreg_squads", 0, 1) },
            { pw: el(e, "pool_wave1_dreg_squads", 2, 3) },
            { pw: el(e, "pool_wave2_shank_squads", 0, 1) },
            { pw: el(e, "pool_wave2_shank_squads", 2, 3) },
            { pw: el(e, "deck_servitor_major_squads", 0) },
            { pw: el(e, "deck_shank_shock_turret_squads", 0, 1) },
          ],
        });
      },
    },
    {
      bundle: CLIFF,
      id: 0x53a9d3d7,
      header: `The cliff: the bundle 0x53a9d3d7 (slice set 48; no name found for it). Written: the squads one run of the live capture shows change, in that order: the flat Dregs 0 to 2, the cliff Shank exploders 0 to 3, the cliff skiff, the cliff Dreg 0, the cliff servitors 0 and 1, the cliff Dregs 1 and 2, then the nine laser web objects; the two cliff triggers with volumes it crosses (cliff_shank_exploder_player_trigger and cliff_skiff_player_trigger); and the flee performance of Skolas, declared and not driven (its verbs are not in the rows). Not written: Skolas's squad and the flee trigger of this bundle, the cliff Shank snipers, the summit Vandals and captain, the skiff's entry and exit points, the teleport point, the kill volumes, the dock monitor, the firing areas and the squad groups: one run of the live capture does not show them change and what places them is not in the rows.`,
      body(e) {
        e.trig(
          "cliff_shank_exploder_player_trigger:cliff_shank_exploder_trigger_volume",
          "cliff_skiff_player_trigger:cliff_skiff_trigger_volume"
        );
        e.decl("performance", "skolas_flee_performance");
        const web = ["laserweb_object", "laserweb_pusher_1_object", "laserweb_pusher_2_object", ...[1, 2, 3, 4, 5, 6].map((n) => `laserweb_nutblock_${n}_object`)];
        return sections(e, {
          flat: [{ pw: el(e, "flat_dreg_squads", 0, 1, 2) }],
          cliff: [
            { g: "cliff_shank_exploder_player_trigger" },
            { p: el(e, "cliff_shank_exploder_squads", 0, 1, 2, 3) },
            { g: "cliff_skiff_player_trigger" },
            { p: ["cliff_skiff_squad"] },
            { p: el(e, "cliff_dreg_squads", 0) },
            { p: el(e, "cliff_servitor_squads", 0, 1) },
            { w: [...el(e, "cliff_shank_exploder_squads", 0, 1, 2, 3), "cliff_skiff_squad", ...el(e, "cliff_dreg_squads", 0), ...el(e, "cliff_servitor_squads", 0, 1)] },
          ],
          summit: [{ pw: el(e, "cliff_dreg_squads", 1) }, { pw: el(e, "cliff_dreg_squads", 2) }, { c: web }],
        });
      },
    },
    {
      bundle: DEN,
      id: 0xa4930efa,
      header: `The thieves' den: the bundle 0xa4930efa (slice set 184; no name found for it). Written: the squads one run of the live capture shows change, in that order: Skolas's squad, the ledge skiff, the ledge Dreg 0; the pit's first wave (Shank snipers 0 and 1, Dregs 0 and 1, Vandals 0 and 1, the blade captain, major captains 0 and 1), second wave (Shank exploders 0 and 1, the stealth Vandal, the major servitor) and third wave (Shank turrets 0 and 1, major Vandals 0 and 1, the spear captain); the mesa captain and Dregs 0 and 1; and the three triggers with volumes it crosses (intro_spawn_player_trigger, ledge_player_trigger, skolas_flee_player_trigger). Not written: the flee performance, the pit announce audio and nav point, the skiff's entry and exit points, the firing areas and the squad groups: one run of the live capture does not show them change and what places them is not in the rows.`,
      body(e) {
        e.trig(
          "intro_spawn_player_trigger:intro_spawn_trigger_volume",
          "ledge_player_trigger:ledge_trigger_volume",
          "skolas_flee_player_trigger:skolas_flee_trigger_volume"
        );
        return `${sections(e, {
          ledge: [
            { g: "intro_spawn_player_trigger" },
            { p: ["skolas_squad", "ledge_skiff_squad", ...el(e, "ledge_dreg_squads", 0)] },
            { w: ["ledge_skiff_squad", ...el(e, "ledge_dreg_squads", 0)] },
            { g: "ledge_player_trigger" },
            { g: "skolas_flee_player_trigger" },
          ],
          mesa: [{ pw: ["mesa_captain_spear_squad", ...el(e, "mesa_dreg_squads", 0, 1)] }],
          pit: [
            { pw: [...el(e, "pit_shank_sniper_squads", 0, 1), ...el(e, "pit_dreg_squads", 0, 1), ...el(e, "pit_vandal_squads", 0, 1), ...el(e, "pit_captain_blade_squads", 0), ...el(e, "pit_captain_major_squads", 0, 1)] },
            { pw: [...el(e, "pit_shank_exploder_squads", 0, 1), ...el(e, "pit_vandal_stealth_squads", 0), ...el(e, "pit_servitor_major_squads", 0)] },
            { pw: [...el(e, "pit_shank_turret_squads", 0, 1), ...el(e, "pit_vandal_major_squads", 0, 1), ...el(e, "pit_captain_spear_squads", 0)] },
          ],
        })}`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("pursuit.mjs")) console.log(JSON.stringify(buildBatch7(spec)));

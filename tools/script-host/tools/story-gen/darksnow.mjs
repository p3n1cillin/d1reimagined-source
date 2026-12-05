// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY } from "../strike-gen/build.mjs";
import { CUTSCENE_CLASS, buildBatch6 } from "./batch6_common.mjs";

export const W = "mission_darksnow";
// The phase bundle has no name found (0xc07cc82c): the root names it by its group id. The three encounter bundles have none either:
// each is a file named for its group id.
const PHASES = 0xc07cc82c;
const STRONGHOLD = "bundle_b38f4748";
const BASE = "bundle_0e747941";
const AIRFIELD = "bundle_15823806";

const GOTO = "enter_base_trigger_volume_objective";
const INVESTIGATE = "investigate_base_trigger_volume_objective";
const KILL = "kill_taken_objective";
const AIR = "goto_airfield_trigger_volume_objective";
const EXFIL = "exfil_trigger_volume_objective";

export const spec = {
  world: W,
  phaseBundle: PHASES,
  rootBundle: PHASES,
  start: ["stronghold", "intro_cine_stronghold_phase"],
  pad: 30,
  binds: { 3: [["reveal_trigger", "reveal_volume"]], 5: [["ship_fly_in_trigger", "ship_fly_in_volume"]] },
  extraClasses: [[`${W}_cutscene`, CUTSCENE_CLASS(W)]],
  encountersComment: `The encounters are the mission's own bundles; none has a name found, so each is a file named for its group id. Which phase and objective a squad belongs to is ours; that one run of the live capture serves it, and in which order, is capture (see the README). The dialogue and music bundle (0x1702136e) is not written.`,
  rootComment: `The Coming War (world ${W}; activity 235 and the activities that name the same world). The root starts nothing of its own: it declares the seven phase rows of its bundle (0xc07cc82c; no name was found for it, so the bundle is named by its group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export; the start slice, the objective order and the slice sequence come from one run of the live capture (Xbox 360, build 51539) of this same world (provenance label capture); the place of the outro phase (outro_cine_airfield_phase) is inferred; the flow inside a phase is read from row names and is ours or inferred wherever it says so. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences, its other cinematics and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: airfield is slice sets 0 and 1, which share one hash, base slice set 8, and stronghold slice sets 24 and 25, which share another). One run of the live capture (Xbox 360, build 51539; label capture) shows the party start in slice 25 (the activity table's start) and move 25, 24, 8, 0 and then, once the activity is complete, 1. A phase's region here is the slice its first objective is served in: the opening cinematic plays in slice 25 before the first objective, the first two objectives are served in 24 and 25, the reveal and the way to the airfield are served in 8, and the exfil in 0. The capture is of one run: it gives the order and the slices, not timings, and no timing is taken from it.`,
  sliceNote: "# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants",
  phases: [
    {
      name: "intro_cine_stronghold_phase",
      region: "stronghold",
      short: "the opening cinematic (the start)",
      comment: `the start, so once the party is ready the activity goes live here. The phase row holds only the cinematic bookend_154_cop_cinematic and no objective; one run of the live capture shows one cinematic in slice 25 before the first objective, and which cinematic it is is not observed, so that this one is the opening is inferred from the phase's name and its place in the type-60 order. It plays for the party and the phase ends when it is done (a player watching or skipping it). What it shows is not written; playback is never on the wire.`,
      objectives: [],
      instances: [[`${W}_cutscene`, "bookend_154_cop_cinematic"]],
      body: `${READY}
bookend_154_cop_cinematic.play()
sleep_until(bookend_154_cop_cinematic.done())`,
    },
    {
      name: "kill_cabal_stronghold_phase",
      region: "stronghold",
      short: "enter the base (the stronghold)",
      comment: `the stronghold. One objective, ${GOTO} (a volume with its own trigger; one run of the live capture shows it served in slice 24): that it is done when the party is in the volume is inferred from the row names. The stronghold's two squads that run shows change (back_anchor_squad, then running_cabal_squad; the bundle's other squads stay idle there) are placed as the objective starts (ours: that they belong to it is not observed). The phase's two ghost links, its other cinematic (ci_154a_sto) and the stronghold's objects, sequences and triggers are not written.`,
      objectives: [GOTO],
      encs: [STRONGHOLD],
      body: `${GOTO}.announce()
${STRONGHOLD}.place_stronghold()
sleep_until(${GOTO}.reached())
${GOTO}.finish()`,
    },
    {
      name: "enter_base_phase",
      region: "stronghold",
      short: "investigate the base",
      comment: `the way into the base. One objective, ${INVESTIGATE} (a volume with its own trigger; one run of the live capture shows it active in slice 24 and then in slice 8): that it is done when the party is in the volume is inferred from the row names. The base's bundle (${BASE}) is served on the entry to slice 8, with its squads in the order that run shows them change; the first group (the visage squad and the first two psion squads) is placed as the objective starts (ours: which objective a squad belongs to is not observed).`,
      objectives: [INVESTIGATE],
      encs: [BASE],
      body: `${INVESTIGATE}.announce()
${BASE}.place_entry()
sleep_until(${INVESTIGATE}.reached())
${INVESTIGATE}.finish()`,
    },
    {
      name: "taken_reveal_base_phase",
      region: "base",
      short: "the reveal, kill the Taken",
      comment: `the Taken reveal. One run of the live capture shows the reveal trigger (reveal_trigger, with its volume reveal_volume) crossed just before the objective ${KILL} starts, so the objective starts once the trigger has fired (trigger firing is never on the wire: inferred from that order). The knight squad, the last two psion squads and the hall squads that run shows change next (taken_knight_squad, init_psion_squad03 and 04, door_phalanx_squad, hall_cabal_squad, hall_psion_squad, cabal_playfight_squad) are placed as the objective starts (ours), and it is done once the knight squad is dead (ours: what counts is not observed). The phase's other objective, trip_mine_objective, never activates in that run and is not scripted (open); its mine object, nav point and the reveal's music are not written.`,
      objectives: [KILL],
      decls: [["trigger_volume", "reveal_volume"], ["player_trigger", "reveal_trigger"]],
      encs: [BASE],
      body: `sleep_until(reveal_trigger.is_triggered())
${KILL}.announce()
${BASE}.place_reveal()
sleep_until(${BASE}.knight_dead())
${KILL}.finish()`,
    },
    {
      name: "goto_airfield_phase",
      region: "base",
      short: "go to the airfield",
      comment: `the way to the airfield. One objective, ${AIR} (a volume with its own trigger; one run of the live capture shows it active in slice 8 and then in slice 0): that it is done when the party is in the volume is inferred from the row names. The hall squads that run shows change last in the base bundle (hall_phalanx_squad01 to 03, hall_anchor_squad01 and 02, hall_anchor_phalanx_squad01) are placed as the objective starts (ours). The phase's return-to-orbit override is not written.`,
      objectives: [AIR],
      encs: [BASE],
      body: `${AIR}.announce()
${BASE}.place_hall()
sleep_until(${AIR}.reached())
${AIR}.finish()`,
    },
    {
      name: "exfil_airfield_phase",
      region: "airfield",
      short: "exfil from the airfield",
      comment: `the airfield. One objective, ${EXFIL} (a volume with its own trigger; one run of the live capture shows it active in slice 0). The airfield's bundle (${AIRFIELD}) is served on the entry to slice 0: its squads, in four groups in the order that run shows them change, are placed as the objective starts (ours: which objective they belong to is not observed). The ship's fly-in trigger (ship_fly_in_trigger, with its volume ship_fly_in_volume) is crossed before the exfil is done (inferred from the row names; trigger firing is never on the wire). The phase's wipe-players hop-on (never used in that run), its cinematic ci_159_sep_entry (unidentified), its return-to-orbit override and the airfield's other rows are not written.`,
      objectives: [EXFIL],
      decls: [["trigger_volume", "ship_fly_in_volume"], ["player_trigger", "ship_fly_in_trigger"]],
      encs: [AIRFIELD],
      body: `${EXFIL}.announce()
${AIRFIELD}.place_airfield()
sleep_until(ship_fly_in_trigger.is_triggered())
sleep_until(${EXFIL}.reached())
${EXFIL}.finish()`,
    },
    {
      name: "outro_cine_airfield_phase",
      region: "airfield",
      short: "the outro cinematic (inferred last)",
      outro: true,
      comment: `the end of the mission. One run of the live capture shows the activity complete once the exfil is done and one cinematic playing after it (in slice 1, the airfield's second slice); which cinematic it is is not observed, so that this phase is that one is inferred from its name and the type-60 order, and it is scripted last. The activity is completed as the phase starts (that run shows the completion before the cinematic), then the fade-out sequence plays (its order against the cinematic is inferred from the names), then the cinematic bookend_159_sep_exit_cinematic. The lifetime then ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder). What the cinematic shows is not written; playback is never on the wire.`,
      objectives: [],
      decls: [["sequence", "fade_out_sequence"]],
      instances: [[`${W}_cutscene`, "bookend_159_sep_exit_cinematic"]],
      body: `set_activity_complete()
fade_out_sequence.start()
sleep_until_timeout(fade_out_sequence.is_done(), 15)  # open value: ours
bookend_159_sep_exit_cinematic.play()
sleep_until(bookend_159_sep_exit_cinematic.done())`,
    },
  ],
  encounters: [
    {
      bundle: STRONGHOLD,
      id: 0xb38f4748,
      header: `The stronghold: the bundle 0xb38f4748 (slice set 24; no name found for it). Written: the two squads one run of the live capture shows change, in that order (back_anchor_squad, running_cabal_squad). Not written: the other squads (mid, anchor, ledge, below-ledge, dropship, scare-tactics and crawler squads, which stay idle in that run), the objects, the explosion and damage sequences, the triggers and their volumes, the command scripts, the firing areas and the squad groups: one run of the live capture does not show them change and what places them is not in the rows.`,
      body(e) {
        return `def place_stronghold():
    ${e.P("back_anchor_squad")}
    ${e.P("running_cabal_squad")}`;
      },
    },
    {
      bundle: BASE,
      id: 0x0e747941,
      header: `The base: the bundle 0x0e747941 (slice set 8; no name found for it). Written: the squads one run of the live capture shows change after the party enters slice 8, in the order that run shows them: the visage squad and the four psion squads with the knight (visage_squad, init_psion_squad01, init_psion_squad02, taken_knight_squad, init_psion_squad03, init_psion_squad04), then door_phalanx_squad, hall_cabal_squad, hall_psion_squad and cabal_playfight_squad, then the hall phalanxes and anchors. Not written: the ambush, back-hall, portal and casualty squads, the lures and strobes, the objects, the triggers, the doors and the audio hop-on, the firing areas and the squad groups: one run of the live capture does not show them change and what places them is not in the rows. The split into the three groups the phases place is ours.`,
      body(e) {
        return `def place_entry():
    ${e.P("visage_squad")}
    ${e.P("init_psion_squad01")}
    ${e.P("init_psion_squad02")}

def place_reveal():
    ${e.P("taken_knight_squad")}
    ${e.P("init_psion_squad03")}
    ${e.P("init_psion_squad04")}
    ${e.P("door_phalanx_squad")}
    ${e.P("hall_cabal_squad")}
    ${e.P("hall_psion_squad")}
    ${e.P("cabal_playfight_squad")}

def knight_dead():
    return ${e.D("taken_knight_squad")}

def place_hall():
    ${e.P("hall_phalanx_squad01")}
    ${e.P("hall_phalanx_squad02")}
    ${e.P("hall_phalanx_squad03")}
    ${e.P("hall_anchor_squad01")}
    ${e.P("hall_anchor_squad02")}
    ${e.P("hall_anchor_phalanx_squad01")}`;
      },
    },
    {
      bundle: AIRFIELD,
      id: 0x15823806,
      header: `The airfield: the bundle 0x15823806 (slice set 0; no name found for it). Written: the squads one run of the live capture shows change after the party enters slice 0, in four groups in the order that run shows them: the playfight and upper phalanx squads, then the elevator phalanxes and psions, then the upper bridge psion, the two lower bridge phalanxes and the bridge anchor, then the two upper bridge phalanxes. Not written: the interior and the second bridge psion squads, the blight and carrier prefabs, the doors, the objects, the triggers, the firing areas and the squad groups: one run of the live capture does not show them change and what places them is not in the rows.`,
      body(e) {
        return `def place_airfield():
    ${e.P("taken_playfight_squad", "upper_phalanx_squad")}
    ${e.P("elevator_phalanx_squad01", "elevator_phalanx_squad02", "elevator_psion_squad01", "elevator_psion_squad02", "elevator_psion_squad03")}
    ${e.P("upper_bridge_psion_squad01", "lower_bridge_phalanx_squad01", "lower_bridge_phalanx_squad02", "bridge_anchor_squad")}
    ${e.P("upper_bridge_phalanx_squad01", "upper_bridge_phalanx_squad02")}`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("darksnow.mjs")) console.log(JSON.stringify(buildBatch6(spec)));

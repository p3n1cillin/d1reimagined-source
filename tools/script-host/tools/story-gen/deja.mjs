// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY } from "../strike-gen/build.mjs";
import { all, buildBatch7, el, plainObjective, sections } from "./batch7_common.mjs";

export const W = "mission_deja";
// The regions are slice sets' own names (lowercitadel 40, selection 80, strength 88, launchtubes 24). No name was found for the mission's
// four script bundles: each is a file named for its group id (ours). The objective rows carry no phase prefix (except the crystal
// phase's dummy objective): the host binds a phase member under the phase's name and then bare.
const START = "lowercitadel";
const CITADEL = "bundle_f9ce1750";
const STRENGTH = "bundle_63e75cfa";
const SELECTION = "bundle_72133705";
const TUBES = "bundle_f3b33635";

const OBJECTIVE = plainObjective(W);
const obj = (name) => [OBJECTIVE.cls, name];

export const spec = {
  world: W,
  phaseBundle: W,
  start: [START, "goto_selection_phase"],
  pad: 24,
  binds: {
    1: [["destination_trigger", "destination_volume"]],
    4: [["boss_room_trigger", "boss_room_volume"], ["exit_trigger", "exit_volume"]],
    5: [["quarantine_trigger", "quarantine_volume"]],
    6: [["destination_trigger", "destination_volume"]],
    8: [["destination_trigger", "destination_volume"]],
    9: [["destination_trigger", "destination_volume"]],
  },
  extraClasses: [[OBJECTIVE.cls, OBJECTIVE.text]],
  encountersComment: `The encounters are the mission's own bundles; none has a name found, so each is a file named for its group id. Which phase and objective a squad belongs to is ours; that one run of the live capture serves it, and in which order, is capture (see the README). The bundles of the slices that run does not visit (0xd1250fdc and 0x61b7ee6b) are not used.`,
  rootComment: `Lost to Light (world ${W}; activity 238, the normal path, and the activities that name the same world; activity 230 is a derived cinematic row of it). The root starts nothing of its own: it declares the eleven phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order the export lists them, and each phase is the mission file beside it. Authored for this project from the rows of the content export; the start slice, the objective order and the slice sequence come from one run of the live capture (Xbox 360, build 51539) of this same world (provenance label capture); which phase holds which objective is inferred from the phases' names, and the flow inside a phase is read from row names and is ours or inferred wherever it says so. It is not Bungie's script (see the README beside the scripts). The secret branch (the ketch objectives and the secret door; activity 239) is not in the normal path and is not scripted (open). The mission's music, its cinematics and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: lowercitadel is slice set 40, strength 88, selection 80 and launchtubes 24). One run of the live capture (Xbox 360, build 51539; label capture) shows the party start in slice 40 and move 40, 88, 80, 88, 24. A phase's region here is the slice its first objective is served in; the phases that hold no objective take the slice the objectives around them are in, and the last three phases take launchtubes, the slice that run ends in (the last phase's own location, moonbay, is slice set 56, which that run does not visit). The capture is of one run: it gives the order and the slices, not timings, and no timing is taken from it.`,
  sliceNote: "# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants",
  phases: [
    {
      name: "goto_selection_phase",
      region: START,
      short: "go to the selection (the start)",
      comment: `the start, so once the party is ready the activity goes live here. One objective, goto_selection_objective (its row carries no phase prefix, so placing it here is ours; no trigger of its own), active in slice 40 and then 88. The citadel's bundle (${CITADEL}, served on the entry to slice 40) places its ambient squads, in the order one run of the live capture shows them change (the third, the second, the first); the strength bundle's (${STRENGTH}, served on the entry to 88) first ambient squads (the skirmisher, the hunter and the wizard) follow. They are placed as the objective starts and not waited on (ambient: ours). The phase is done once its trigger (selection_trigger, bound to the phase's location selection: inferred from the names) has fired.`,
      objectives: [],
      instances: [obj("goto_selection_objective")],
      decls: [["location", "selection"], ["player_trigger", "selection_trigger"]],
      userImport: ["selection_trigger.import_only_bind(selection)"],
      encs: [CITADEL, STRENGTH],
      body: `${READY}
goto_selection_objective.announce()
${CITADEL}.begin_ambient()
${STRENGTH}.begin_ambient()
sleep_until(selection_trigger.is_triggered())
goto_selection_objective.finish()`,
    },
    {
      name: "selection_entrance_phase",
      region: "selection",
      short: "the selection entrance",
      comment: `the entrance. The goto objective is announced again, as one run of the live capture shows it re-announced in slice 80 (the mapping of this phase to it is inferred from the names). The selection's bundle (${SELECTION}, served on the entry to slice 80) places its ambient squads in the order that run shows them change (the first, the second, the third and fourth together, the fifth, the sixth), as the objective starts, not waited on (ours). The phase is done once its destination trigger (destination_trigger, with its volume destination_volume) has fired (inferred from the name; trigger firing is never on the wire).`,
      objectives: [],
      instances: [obj("goto_selection_objective")],
      decls: [["trigger_volume", "destination_volume"], ["player_trigger", "destination_trigger"]],
      encs: [SELECTION],
      body: `goto_selection_objective.announce()
${SELECTION}.begin_ambient()
sleep_until(destination_trigger.is_triggered())
goto_selection_objective.finish()`,
    },
    {
      name: "selection_boss_phase",
      region: "selection",
      short: "kill the boss, gather the shard",
      comment: `the boss. Two objectives in the order one run of the live capture shows them, both active in slice 80: kill_boss_objective (shown announced only: that it is done once the boss squad is dead is ours) and gather_shard_objective (what completes it is not observed: its wait is an open value of ours). The objective rows carry no phase prefix, so placing them here is ours. The selection's bundle places the boss squad with the three ambient reinforcement squads, the first boss thrall squad, the second boss thrall squad with the four boss anchors, and Oryx's squad, in the order that run shows them change, as the first objective starts (one step at a time, ours); it is done once the boss squad is dead. The phase's quarantine volume is not written.`,
      objectives: [],
      instances: [obj("kill_boss_objective"), obj("gather_shard_objective")],
      encs: [SELECTION],
      body: `kill_boss_objective.announce()
${SELECTION}.begin_boss()
sleep_until(${SELECTION}.boss_cleared())
kill_boss_objective.finish()
gather_shard_objective.announce()
sleep(10)  # open value: ours, nothing observed says what completes the shard
gather_shard_objective.finish()`,
    },
    {
      name: "selection_crystal_phase",
      region: "selection",
      short: "the crystal (dummy objective)",
      comment: `the crystal. One objective, dummy_objective (the only objective row that carries its phase's prefix; it has no incoming or completion sequence), shown announced only in slice 80 in one run of the live capture, after the shard. It is announced, held for a short time and completed (ours: nothing observed says what it waits for; the wait is an open value of ours). The phase's third-door volume (no phase prefix) is not written.`,
      objectives: [],
      bare: ["dummy_objective"],
      body: `dummy_objective.set_incoming()
dummy_objective.set_active()
sleep(10)  # open value: ours, nothing observed says what the dummy objective waits for
dummy_objective.set_complete()
dummy_objective.clear()`,
    },
    {
      name: "selection_escape_phase",
      region: "selection",
      short: "escape the selection",
      comment: `the escape. One objective, escape_objective (its row carries no phase prefix, so placing it here is ours; no trigger of its own), active in slice 80 and then 88. The selection's bundle places the ambush as it starts, in the order one run of the live capture shows it change: the Taken boss squad, the rear squads, the chaser squads and the forward squads A, B and C (the grouping is ours); the objective is done once the phase's strength trigger (strength_trigger, bound to the phase's location strength: inferred from the names) has fired. The phase's boss-room and exit triggers (with their volumes) are declared; what they gate is not observed.`,
      objectives: [],
      instances: [obj("escape_objective")],
      decls: [
        ["location", "strength"], ["player_trigger", "strength_trigger"],
        ["trigger_volume", "boss_room_volume"], ["player_trigger", "boss_room_trigger"],
        ["trigger_volume", "exit_volume"], ["player_trigger", "exit_trigger"],
      ],
      userImport: ["strength_trigger.import_only_bind(strength)"],
      encs: [SELECTION],
      body: `escape_objective.announce()
${SELECTION}.begin_escape()
sleep_until(strength_trigger.is_triggered())
escape_objective.finish()`,
    },
    {
      name: "strength_escape_a_phase",
      region: "strength",
      short: "pick up the key",
      comment: `the return to slice 88. One objective, pick_up_key_objective (its row carries no phase prefix; no trigger of its own), active in slice 88 in one run of the live capture. Which phase holds it is not observed: the escape phases are listed in an order the type-60 rows give and this one is where the return to 88 fits (ours). The strength bundle places the three ambush groups the export holds (a, b and c) together as it starts, as that run shows them change on the return to slice 88, and the objective is done once the phase's quarantine trigger (quarantine_trigger, with its volume quarantine_volume) has fired (inferred from the name; trigger firing is never on the wire). The door devices, the locks and keys and the first-door monitor of the bundle are not written.`,
      objectives: [],
      instances: [obj("pick_up_key_objective")],
      decls: [["trigger_volume", "quarantine_volume"], ["player_trigger", "quarantine_trigger"]],
      encs: [STRENGTH],
      body: `pick_up_key_objective.announce()
${STRENGTH}.begin_ambush()
sleep_until(quarantine_trigger.is_triggered())
pick_up_key_objective.finish()`,
    },
    {
      name: "strength_escape_b_phase",
      region: "strength",
      short: "escape again",
      comment: `the second escape. The escape objective is announced again in slice 88 and stays active through the phases after this one until the last phase finishes it (one run of the live capture shows it announced again in 88 and then active until the activity completes; one escape objective across the phases is inferred, and which phase announces it again is ours). The phase is done once its destination trigger (destination_trigger, with its volume destination_volume) has fired (inferred from the name; trigger firing is never on the wire).`,
      objectives: [],
      instances: [obj("escape_objective")],
      decls: [["trigger_volume", "destination_volume"], ["player_trigger", "destination_trigger"]],
      body: `escape_objective.announce()
sleep_until(destination_trigger.is_triggered())`,
    },
    {
      name: "goto_launchtubes_phase",
      region: "strength",
      short: "go to the launch tubes",
      comment: `the walk to the launch tubes. The phase holds no objective: it ends when its trigger (launchtubes_trigger, bound to the phase's location launchtubes: inferred from the names) has fired, which one run of the live capture puts around the move from slice 88 to 24 (trigger firing is never on the wire).`,
      objectives: [],
      decls: [["location", "launchtubes"], ["player_trigger", "launchtubes_trigger"]],
      userImport: ["launchtubes_trigger.import_only_bind(launchtubes)"],
      body: `sleep_until(launchtubes_trigger.is_triggered())`,
    },
    {
      name: "launchtubes_escape_a_phase",
      region: "launchtubes",
      short: "the first ambush at the launch tubes",
      comment: `the first launch-tubes ambush. The phase holds no objective (the escape objective is still active). The launch tubes' bundle (${TUBES}, served on the entry to slice 24) places the D ambush's first waves in the order one run of the live capture shows them change (the first wave's anchors 0 and 2, then 1; the second wave's anchors and skirmishers; the third wave's Hive anchors with the first assault squad; the second assault squad), one step at a time, each once the one before is dead (ours; that the steps are sequential is not observed). The phase is done once its destination trigger (destination_trigger, with its volume destination_volume) has fired (inferred from the name).`,
      objectives: [],
      decls: [["trigger_volume", "destination_volume"], ["player_trigger", "destination_trigger"]],
      encs: [TUBES],
      body: `${TUBES}.begin_d()
sleep_until(${TUBES}.d_cleared())
sleep_until(destination_trigger.is_triggered())`,
    },
    {
      name: "launchtubes_escape_b_phase",
      region: "launchtubes",
      short: "the second ambush at the launch tubes",
      comment: `the second launch-tubes ambush. The phase holds no objective. The launch tubes' bundle places the rest of what one run of the live capture shows change, in that order: the D ambush's first-wave snipers, the third wave's Fallen anchor and snipers and the third assault squad, then the E ambush's snipers, skirmishers and turret squad, one step at a time, each once the one before is dead (ours). The phase is done once its destination trigger (destination_trigger, with its volume destination_volume) has fired (inferred from the name).`,
      objectives: [],
      decls: [["trigger_volume", "destination_volume"], ["player_trigger", "destination_trigger"]],
      encs: [TUBES],
      body: `${TUBES}.begin_e()
sleep_until(${TUBES}.e_cleared())
sleep_until(destination_trigger.is_triggered())`,
    },
    {
      name: "moonbay_phase",
      region: "launchtubes",
      short: "the moon bay (the end)",
      outro: true,
      comment: `the end. The phase's own location (moonbay) and trigger (moonbay_trigger, bound to it) are declared; the trigger is not waited on, because one run of the live capture shows the activity complete in slice 24 and the moon bay is slice set 56, which it does not visit (open). The launch tubes' bundle places the F ambush's wizard and hunter squads and the phase waits for them to be dead (ours); the escape objective is then finished and the activity completed after a short wait (an open value of ours). The lifetime then ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder).`,
      objectives: [],
      instances: [obj("escape_objective")],
      decls: [["location", "moonbay"], ["player_trigger", "moonbay_trigger"]],
      userImport: ["moonbay_trigger.import_only_bind(moonbay)"],
      encs: [TUBES],
      body: `${TUBES}.begin_f()
sleep_until(${TUBES}.f_cleared())
escape_objective.finish()
sleep(3)  # open value: ours
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: CITADEL,
      id: 0xf9ce1750,
      header: `The lower citadel: the bundle 0xf9ce1750 (slice set 40; no name found for it). Written: the squads one run of the live capture shows change, in that order: ambient squads 2, 1 and 0. Not written: the AI objective, the two kill volumes and the squad group: one run of the live capture does not show them change and what places them is not in the rows.`,
      body(e) {
        return sections(e, { ambient: [{ p: el(e, "ambient_squads", 2) }, { p: el(e, "ambient_squads", 1) }, { p: el(e, "ambient_squads", 0) }] });
      },
    },
    {
      bundle: STRENGTH,
      id: 0x63e75cfa,
      header: `The strength: the bundle 0x63e75cfa (slice set 88; no name found for it). Written: the squads one run of the live capture shows change, in that order: ambient skirmisher 0, ambient hunter 0 and the ambient wizard squad; then, on the return to slice 88, the A, B and C ambush squads together. Not written: the other ambient skirmishers and hunter, the doors' devices and locks, the keys and receptacles, the first-door monitor and ghost link, the ambush triggers and volumes, the objective rows, the Taken fx object, the kill volumes, the trooper utility objects and the squad groups: one run of the live capture does not show them change and what places them is not in the rows.`,
      body(e) {
        return sections(e, {
          ambient: [{ p: el(e, "ambient_skirmisher_squads", 0) }, { p: el(e, "ambient_hunter_squads", 0) }, { p: ["ambient_wizard_squad"] }],
          ambush: [{ p: [/^ambush_[abc]_.*_squads$/] }],
        });
      },
    },
    {
      bundle: SELECTION,
      id: 0x72133705,
      header: `The selection: the bundle 0x72133705 (slice set 80; no name found for it). Written: the squads one run of the live capture shows change, in that order: ambient squads 0, 1, 2 and 3, 4, 5; the boss squad with the ambient reinforcement squads 0 to 2; boss thrall squad 0; boss thrall squad 1 with the boss anchors 0 to 3; Oryx's squad; the Taken boss squad, the rear squads, the chaser squads and the forward squads A, B and C. Not written: the boss door, Taken fx, blight and crystal objects, the invulnerability hop-on and filter, the blight and closet spawners, the performances, the boss, forward and rear-advance triggers and volumes, the objective rows and the squad groups: one run of the live capture does not show them change and what places them is not in the rows.`,
      body(e) {
        return sections(e, {
          ambient: [
            { p: el(e, "ambient_squads", 0) },
            { p: el(e, "ambient_squads", 1) },
            { p: el(e, "ambient_squads", 2, 3) },
            { p: el(e, "ambient_squads", 4) },
            { p: el(e, "ambient_squads", 5) },
          ],
          boss: [
            { p: ["boss_squad", ...all(e, "ambient_reinforcement_squads")] },
            { p: el(e, "boss_thrall_squads", 0) },
            { p: [...el(e, "boss_thrall_squads", 1), ...all(e, "boss_anchor_squads")] },
            { p: ["oryx_squad"] },
            { w: ["boss_squad"] },
          ],
          escape: [
            { p: ["taken_boss_squad"] },
            { p: all(e, "ambush_rear_squads") },
            { p: all(e, "ambush_chaser_squads") },
            { p: [...all(e, "ambush_forward_a_squads"), ...all(e, "ambush_forward_b_squads"), ...all(e, "ambush_forward_c_squads")] },
          ],
        });
      },
    },
    {
      bundle: TUBES,
      id: 0xf3b33635,
      header: `The launch tubes: the bundle 0xf3b33635 (slice set 24; no name found for it). Written: the squads one run of the live capture shows change, in that order: the D ambush's first-wave anchors 0 and 2, then 1; the second wave's anchors and skirmishers; the third wave's Hive anchors 0 and 1 with Hive assault 0; Hive assault 1; the first-wave snipers, the third wave's Fallen anchor and snipers, Hive assault 2; the E ambush's snipers, skirmishers and turret squad; the F ambush's wizard 0 with hunter 0. Not written: the F ambush's suppressor, the E ambush's suppressors, the E and F triggers and volumes, the third and fourth door devices and locks, the Taken fx object, the kill volumes, the trooper utility objects and the squad groups: one run of the live capture does not show them change and what places them is not in the rows.`,
      body(e) {
        return sections(e, {
          d: [
            { pw: [...el(e, "ambush_d_wave_1_anchor_squads", 0, 2)] },
            { pw: el(e, "ambush_d_wave_1_anchor_squads", 1) },
            { pw: [...all(e, "ambush_d_wave_2_anchor_squads"), ...all(e, "ambush_d_wave_2_skirmisher_squads")] },
            { pw: [...all(e, "ambush_d_wave_3_hive_anchor_squads"), ...el(e, "ambush_d_wave_3_hive_assault_squads", 0)] },
            { pw: el(e, "ambush_d_wave_3_hive_assault_squads", 1) },
          ],
          e: [
            { pw: all(e, "ambush_d_wave_1_sniper_squads") },
            { pw: [...all(e, "ambush_d_wave_3_fallen_anchor_squads"), ...all(e, "ambush_d_wave_3_fallen_sniper_squads")] },
            { pw: el(e, "ambush_d_wave_3_hive_assault_squads", 2) },
            { pw: all(e, "ambush_e_sniper_squads") },
            { pw: all(e, "ambush_e_skirmisher_squads") },
            { pw: ["ambush_e_turret_squad"] },
          ],
          f: [{ pw: [...el(e, "ambush_f_wizard_squads", 0), ...el(e, "ambush_f_hunter_squads", 0)] }],
        });
      },
    },
  ],
};

if (process.argv[1]?.endsWith("deja.mjs")) console.log(JSON.stringify(buildBatch7(spec)));

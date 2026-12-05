// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY } from "../strike-gen/build.mjs";
import { buildBatch6, plainObjective } from "./batch6_common.mjs";

export const W = "mission_paradox";
// The start region is a slice whose name was not found, so the script writes its region hash. No name was found for the mission's two
// encounter bundles: each is a file named for its group id (ours).
const START = "0x4623E38F";
const BRIDGE = "bundle_f93d2241";
const PIT = "bundle_f9440ab9";

// The objective class of the rows with an incoming and a completion line and no trigger. Paradox's five story objectives are rows of
// the phase bundle that carry no phase prefix (open_vault_objective._player_objective, not <phase>.open_vault_objective...).
const OBJECTIVE = plainObjective(W);
const obj = (name) => [OBJECTIVE.cls, name];

export const spec = {
  world: W,
  phaseBundle: W,
  start: [START, "goto_baby_ruins_phase"],
  pad: 24,
  binds: { 1: [["destination_trigger", "destination_volume"]], 2: [["gate_trigger", "gate_volume"]] },
  extraClasses: [[OBJECTIVE.cls, OBJECTIVE.text]],
  encountersComment: `The encounters are the mission's own bundles; none has a name found, so each is a file named for its group id. Which phase and objective a squad belongs to is ours; that one run of the live capture serves it, and in which order, is capture (see the README). The vault's bundle (0x795379bc) and the baby ruins' bundle (0xa83a643e) have squads that never change in that run and are not written.`,
  rootComment: `Paradox (world ${W}; activity 259, and its secret variant, activity 260, which shares the world). The root starts nothing of its own: it declares the eight phase rows of the 259 path from its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export; the start slice, the objective order and the slice sequence come from one run of the live capture (Xbox 360, build 51539) of this same world (provenance label capture); the places of the chase, boss, scan and buffer phases are inferred; the flow inside a phase is read from row names and is ours or inferred wherever it says so. The two throne phases and the secret objectives belong to the secret variant and are not scripted here (open). It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences, its cinematics and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: baby_ruins is slice set 16, raid_bridge 128 and raid_pit 136; the start slice, 224, is a slice whose name was not found, so the script writes its region hash 0x4623E38F). One run of the live capture (Xbox 360, build 51539; label capture) shows the party start in slice 224 and move 224, 16, 128, 136. A phase's region here is the slice the phase is entered in: the first phase in 224, the walk to the bridge in 16, the bridge and the walk to the pit in 128, and the pit phases in 136. The capture is of one run: it gives the order and the slices, not timings, and no timing is taken from it.`,
  sliceNote: "# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants",
  phases: [
    {
      name: "goto_baby_ruins_phase",
      region: START,
      short: "open the vault, explore (the start)",
      comment: `the start, so once the party is ready the activity goes live here. Two objectives in the order one run of the live capture shows them, active in the start slice: open_vault_objective and explore_vault_objective (neither has a trigger of its own). Their rows carry no phase prefix, so they belong to no phase by name: placing them in this first phase is ours. What completes the first is not observed (a 10 s wait, an open value of ours); the second is done when the party enters the baby ruins (the phase's trigger baby_ruins_trigger, bound to the phase's location baby_ruins; that run shows the objective active until slice 128, so ending it here is also ours). The vault's bundle (0x795379bc) holds the vault's door and gate trigger and no squad that changes in that run: not written.`,
      objectives: [],
      instances: [obj("open_vault_objective"), obj("explore_vault_objective")],
      decls: [["location", "baby_ruins"], ["player_trigger", "baby_ruins_trigger"]],
      userImport: ["baby_ruins_trigger.import_only_bind(baby_ruins)"],
      body: `${READY}
open_vault_objective.announce()
sleep(10)  # open value: ours, nothing observed says what completes the vault opening
open_vault_objective.finish()
explore_vault_objective.announce()
sleep_until(baby_ruins_trigger.is_triggered())
explore_vault_objective.finish()`,
    },
    {
      name: "goto_bridge_phase",
      region: "baby_ruins",
      short: "go to the bridge",
      comment: `the walk to the bridge. The phase row holds no objective: it ends when its destination trigger (destination_trigger, with its volume destination_volume) has fired, which one run of the live capture shows around the entry to slice 128 (trigger firing is never on the wire; inferred from that and the name). The phase's nav point is not written.`,
      objectives: [],
      decls: [["trigger_volume", "destination_volume"], ["player_trigger", "destination_trigger"]],
      body: `sleep_until(destination_trigger.is_triggered())`,
    },
    {
      name: "bridge_phase",
      region: "raid_bridge",
      short: "destroy the Taken on the bridge",
      comment: `the bridge. One objective, destroy_taken_objective (its row carries no phase prefix, so placing it here is ours; no trigger of its own), active in slice 128. The bridge's bundle (${BRIDGE}, served on the entry to slice 128) holds the waves: its squads in the six steps one run of the live capture shows them change are placed one step at a time, each once the one before is dead (ours: that the steps are sequential is not observed), and the objective is done once the last is dead. The phase then ends when its gate trigger has fired (gate_trigger, with its volume gate_volume; inferred from the name). The phase's trigger raid_pit_trigger is bound to its location raid_pit and declared; the quarantine volume, nav point and the phase's other location (raid_bridge) are not written.`,
      objectives: [],
      instances: [obj("destroy_taken_objective")],
      decls: [
        ["location", "raid_pit"], ["player_trigger", "raid_pit_trigger"],
        ["trigger_volume", "gate_volume"], ["player_trigger", "gate_trigger"],
      ],
      userImport: ["raid_pit_trigger.import_only_bind(raid_pit)"],
      encs: [BRIDGE],
      body: `destroy_taken_objective.announce()
${BRIDGE}.begin_waves()
sleep_until(${BRIDGE}.waves_cleared())
destroy_taken_objective.finish()
sleep_until(gate_trigger.is_triggered())`,
    },
    {
      name: "goto_pit_phase",
      region: "raid_bridge",
      short: "go to the pit",
      comment: `the walk to the pit. The phase row holds no objective: it ends when its trigger raid_pit_trigger (bound to the phase's location raid_pit) has fired, which one run of the live capture shows on the entry to slice 136 (trigger firing is never on the wire; inferred from that and the name). The phase's nav point is not written.`,
      objectives: [],
      decls: [["location", "raid_pit"], ["player_trigger", "raid_pit_trigger"]],
      userImport: ["raid_pit_trigger.import_only_bind(raid_pit)"],
      body: `sleep_until(raid_pit_trigger.is_triggered())`,
    },
    {
      name: "pit_chase_phase",
      region: "raid_pit",
      short: "the pit waves, the chase (inferred)",
      comment: `the waves in the pit (the phase's place and role are inferred from its name and from the wave-4 chase trigger of the pit's bundle; it holds no objective). The pit's bundle (${PIT}, served on the entry to slice 136) is placed in the order one run of the live capture shows its squads change: the sniper and the boss squad with the first wave's forward and rear squads, the second wave's assault and sniper squads and rear squads, the third wave's forward and rear squads, each wave once the one before is dead (ours); the boss squad is not waited on (the next phase does). The fourth wave (the hobgoblin and minotaur squads) is placed once the chase trigger (wave_4_chase_trigger, with its volume wave_4_chase_volume; inferred from the name) has fired, and the phase ends when it is dead (ours).`,
      objectives: [],
      encs: [PIT],
      body: `${PIT}.begin_waves()
sleep_until(${PIT}.waves_cleared())`,
    },
    {
      name: "pit_boss_phase",
      region: "raid_pit",
      short: "kill the boss (inferred)",
      comment: `the boss. One objective, kill_boss_objective (its row carries no phase prefix, so placing it here is ours; no trigger of its own), active in slice 136. The phase's place is inferred from its name; the objective is done once the pit's boss squad is dead (ours: that the boss squad is what it counts is inferred from the row names). The boss's performance, look trigger and teleport and chase points are not written.`,
      objectives: [],
      instances: [obj("kill_boss_objective")],
      encs: [PIT],
      body: `kill_boss_objective.announce()
sleep_until(${PIT}.boss_dead())
kill_boss_objective.finish()`,
    },
    {
      name: "pit_scan_phase",
      region: "raid_pit",
      short: "scan the remains (inferred)",
      comment: `the remains. One objective, scan_remains_objective (its row carries no phase prefix, so placing it here is ours; no trigger of its own), active in slice 136. The phase's place is inferred from its name. Nothing observed says what completes the objective (the scan is a ghost link the phase holds, not written): its wait is an open value of ours.`,
      objectives: [],
      instances: [obj("scan_remains_objective")],
      body: `scan_remains_objective.announce()
sleep(10)  # open value: ours, nothing observed says what completes the scan
scan_remains_objective.finish()`,
    },
    {
      name: "buffer_phase",
      region: "raid_pit",
      short: "the end (inferred last)",
      outro: true,
      comment: `the end of the mission. Inferred: the phase row has no objective and no other row, and nothing observable says what it does; it is placed last of the 259 path (the throne phases belong to the secret variant). The phase waits a short time and completes the activity. The lifetime then ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder).`,
      objectives: [],
      body: `sleep(3)  # open value: ours
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: BRIDGE,
      id: 0xf93d2241,
      header: `The bridge: the bundle 0xf93d2241 (slice set 128; no name found for it). Written: the squads one run of the live capture shows change, in six steps in that order: the first wave's skirmishers 0 to 2; the hunter, skirmisher 3 and the wave's boss squad; the second wave's snipers and anchors; the third wave's first primaries, anchors and snipers; its second primaries, anchor, secondary and snipers; and the last secondary. Not written: the blight spawners and their spawn points, the wall, blocker and blight objects, the bridge door and the Taken area device, the monitor, the volumes, the AI objective: one run of the live capture does not show them change and what places them is not in the rows.`,
      body(e) {
        e.bools.push("waves_done = false");
        const A = (arr, ...i) => {
          e.sq(arr);
          return i.map((n) => `${arr}[${n}]`);
        };
        const S = (name) => {
          e.sq(name);
          return [name];
        };
        const steps = [
          A("wave_1_skirmisher_squads", 0, 1, 2),
          [...A("wave_1_hunter_squads", 0), ...A("wave_1_skirmisher_squads", 3), ...S("wave_1_boss_squad")],
          [...A("wave_2_sniper_squads", 0, 1, 2), ...A("wave_2_anchor_squads", 0, 1, 2)],
          [...A("wave_3_primary_squads", 0, 1, 2), ...A("wave_3_anchor_squads", 0, 1, 2), ...A("wave_3_sniper_squads", 0, 1)],
          [...A("wave_3_primary_squads", 3, 4, 5), ...A("wave_3_anchor_squads", 3), ...A("wave_3_secondary_squads", 0), ...A("wave_3_sniper_squads", 2, 3)],
          A("wave_3_secondary_squads", 1),
        ];
        const lines = steps
          .map((s) => `${s.map((q) => `    ${q}.place()`).join("\n")}\n    sleep_until(squads_dead([${s.join(", ")}], []))`)
          .join("\n");
        return `def begin_waves():
    sc_waves.wake()

# The squads in the six steps one run of the live capture shows them change; the placement and the wait between steps are ours, the order is capture.
script sc_waves():
${lines}
    waves_done = true

def waves_cleared():
    return waves_done`;
      },
    },
    {
      bundle: PIT,
      id: 0xf9440ab9,
      header: `The pit: the bundle 0xf9440ab9 (slice set 136; no name found for it). Written: the squads one run of the live capture shows change, in that order: the sniper and boss squads with the first wave's forward and rear squads; the second wave's assault and sniper squads, then its rear squads; the third wave's forward squads, then its rear squads; the fourth wave's hobgoblin and minotaur squads; and the chase trigger it crosses (wave_4_chase_trigger), declared. Not written: the boss squads and spawn squads of waves 2 to 4 (wave_N_boss_squad_spawn), the shield generators, the detain applicator, the Taken fx object, the door, the hop-ons and filter of the shield, the blight spawners, the boss performance, look trigger and teleport and chase points, the AI objective and its advance row: one run of the live capture does not show them change and what places them is not in the rows.`,
      body(e) {
        e.bools.push("waves_done = false");
        e.trig("wave_4_chase_trigger:wave_4_chase_volume");
        const A = (arr, ...i) => {
          e.sq(arr);
          return i.map((n) => `${arr}[${n}]`);
        };
        const S = (...names) => {
          names.forEach((n) => e.sq(n));
          return names;
        };
        const step = (s, wait = s) =>
          `${s.map((q) => `    ${q}.place()`).join("\n")}\n    sleep_until(squads_dead([${wait.join(", ")}], []))`;
        const first = [...S("sniper_squad", "boss_squad"), ...A("wave_1_forward_squads", 0, 1), ...A("wave_1_rear_squads", 0, 1)];
        const steps = [
          step(first, first.filter((q) => q !== "boss_squad")),
          step(S("wave_2_forward_assault_squad", "wave_2_forward_sniper_squad")),
          step(A("wave_2_rear_squads", 0, 1)),
          step(A("wave_3_forward_squads", 0, 1)),
          step(A("wave_3_rear_squads", 0, 1)),
        ];
        const fourth = [...A("wave_4_hobgoblin_squads", 0, 1), ...A("wave_4_minotaur_squads", 0, 1)];
        return `def begin_waves():
    sc_waves.wake()

# The squads in the order one run of the live capture shows them change; the placement and the wait between waves are ours, the order is capture.
script sc_waves():
${steps.join("\n")}
    sleep_until(wave_4_chase_trigger.is_triggered())
${step(fourth)}
    waves_done = true

def waves_cleared():
    return waves_done

def boss_dead():
    return squads_dead([boss_squad], [])`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("paradox.mjs")) console.log(JSON.stringify(buildBatch6(spec)));

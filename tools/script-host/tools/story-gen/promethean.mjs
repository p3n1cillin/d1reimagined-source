// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY, build } from "../strike-gen/build.mjs";

export const W = "mission_turing";
// No name was found for the four encounter bundles: each is a file named for its group id (ours).
const VEND = "bundle_a21381dc";
const RAS = "bundle_d6312be4";
const CRY = "bundle_8c776dc2";
const MIND = "bundle_5e50029c";
const S88 = "0xE9D33EDC"; // the region hash of slice set 88, a public slice whose name was not found

export const spec = {
  world: W,
  phaseBundle: W,
  start: [S88, "goto_rasputin_phase"],
  pad: 34,
  encountersComment: `The encounters are the mission's own bundles; none has a name found (the candidates hashed against the export's group ids did not hit), so each is a file named for its group id.`,
  rootComment: `The Promethean Code (world ${W}; activity 277 and the activities that name the same world). The root starts nothing of its own: it declares the six phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export; the start slice, the phase and objective order and the slice sequence come from one run of the live capture (Xbox 360, build 51539) of this same world (provenance label capture); the flow inside a phase is read from row names and is ours or inferred wherever it says so. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences, its cinematics and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: rasputin is slice set 136, crypt 40 and mind_a 128). The two public slices of the walk (sets 88 and 144) have no name found: slice 88 is written by its region hash. One run of the live capture (Xbox 360, build 51539; label capture) shows the party start in slice 88 and move 88, 144, 136, 40, 128. The first phase plays in the start slice; the others in mind_a (128), the slice the mission ends in (the goto to the mind is active in 136 and 40, and slice 128 is entered during it). The capture is of one run: it gives the order and the slices, not timings, and no timing is taken from it.`,
  phases: [
    {
      name: "goto_rasputin_phase",
      region: S88,
      short: "goto Rasputin's vendor (the start)",
      comment: `the start, so once the party is ready the activity goes live here. One objective, goto the vendor (a volume with its own trigger): active from the start slice 88 and done around the entry to slice 136, rasputin (capture). The vendor's squad (sq_rasputin_vendor, member __vendor) and the repairing Fallen (sq_fotc_repairing), the two squads one run of the live capture serves briefly at the load of slice 144, are placed by the vendor bundle's own startup thread, which runs once the bundle is active, that is when slice 144 is loaded (capture: both are first served 0.4 s after that load, never in slice 88). The capture shows both staying in their initial state and never spawning; the runtime only places a squad (it cannot place without spawning), so placing them spawns them: ours. The vendor's machine, doors and performance sensors are not written.`,
      objectives: ["goto_rasputin_vendor"],
            body: `${READY}
goto_rasputin_vendor.announce()
sleep_until(goto_rasputin_vendor.reached())
goto_rasputin_vendor.finish()`,
    },
    {
      name: "goto_mind_a_phase",
      region: "mind_a",
      short: "goto the mind",
      comment: `the way to the mind. One objective, goto (a volume with its own trigger), active in slices 136 and 40 and done around the entry to 128 (capture). The Rasputin hall's squads are placed by their bundle's own startup thread, which runs once the bundle is active, that is when slice 136 is loaded (the capture serves them 0.5 s after that load, during the previous phase, and spawns them as this objective begins). The crypt's centurion and psion (centurion_squad, psion_squad) are placed as the objective starts (ours; the capture serves them at the load of slice 40); then, once the objective is reached, the entry's upper and lower snipers (entry_upper_sniper_squad, entry_lower_sniper_squad), which one run of the live capture serves on the load of slice 128 (ours: the order and the moment; whether they must die is not observed).`,
      objectives: ["goto_mind_a"],
      encs: [CRY, MIND],
      body: `goto_mind_a.announce()
${CRY}.place_crypt()
sleep_until(goto_mind_a.reached())
${MIND}.place_entry()
goto_mind_a.finish()`,
    },
    {
      name: "chase_echo_mind_a_phase",
      region: "mind_a",
      short: "chase the echo, goto the checkpoint",
      comment: `the chase. One objective, goto the checkpoint (a volume with its own trigger), in the order one run of the live capture shows after the goto to the mind. The echo itself is not written.`,
      objectives: ["goto_checkpoint"],
      body: `goto_checkpoint.announce()
sleep_until(goto_checkpoint.reached())
goto_checkpoint.finish()`,
    },
    {
      name: "chase_echo_checkpoint_mind_a_phase",
      region: "mind_a",
      short: "goto the door charge",
      comment: `the checkpoint of the chase. One objective, goto the door charge (a volume with its own trigger), in the order one run of the live capture shows. The checkpoint itself is not written.`,
      objectives: ["goto_door_charge"],
      body: `goto_door_charge.announce()
sleep_until(goto_door_charge.reached())
goto_door_charge.finish()`,
    },
    {
      name: "clear_taken_mind_a_phase",
      region: "mind_a",
      short: "clear the Taken",
      comment: `clearing the Taken. One objective, clear_taken (no trigger of its own). Ours: it is done once the entry's two snipers one run of the live capture serves (entry_upper_sniper_squad, entry_lower_sniper_squad) are dead; which squads it counts is not observed. The phase's volume (clear_taken_volume) is not written.`,
      objectives: ["clear_taken"],
      encs: [MIND],
      body: `clear_taken.announce()
sleep_until(${MIND}.entry_cleared())
clear_taken.finish()`,
    },
    {
      name: "open_door_mind_a_phase",
      region: "mind_a",
      short: "goto the elevator, the end",
      outro: true,
      comment: `opening the door. One objective of the phase is seen in the capture, goto the elevator (a volume with its own trigger); the activity completes after it. The phase's goto_door and malice objectives (and the vault trigger, the ghost links and the door device) are NEVER seen in that run and are not scripted (open). The script waits a short time after the elevator objective and completes the activity. The lifetime then ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder).`,
      objectives: ["goto_elevator"],
      body: `goto_elevator.announce()
sleep_until(goto_elevator.reached())
goto_elevator.finish()
sleep(3)  # ours
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: VEND,
      id: 0xa21381dc,
      header: `Rasputin's vendor: the encounter of goto_rasputin_phase, in the bundle 0xa21381dc (no name found for it). Written: the vendor (sq_rasputin_vendor, member __vendor) and the repairing Fallen (sq_fotc_repairing), the squads one run of the live capture serves briefly at the load of slice 144, placed by the bundle's startup thread (ours: the capture never spawns them). Not written: the doors' devices, the two performance sensors, the proximity trigger and the location. Authored from the row names.`,
      body(e) {
        e.member("sq_rasputin_vendor__vendor");
        return `# The bundle's own thread: it runs once slice 144 is loaded (capture: the rows are first served then).
@startup()
script ss_place_vendor():
    ${e.P("sq_rasputin_vendor", "sq_fotc_repairing")}`;
      },
    },
    {
      bundle: RAS,
      id: 0xd6312be4,
      header: `Rasputin's hall: the encounter of goto_mind_a_phase, in the bundle 0xd6312be4 (no name found for it). Written: the squads one run of the live capture spawns, by the bundle's startup thread once slice 136 is loaded: the mid, stairs and back snipers, the mid and back anchors and the first thrall squad (capture: all are served 0.5 s after the load, and those six spawn about 7 s later), then the second and third thrall squads, after the gaps that run shows between their spawns (the three waits are open values of ours: the runtime only places a squad, so it places each at the moment the capture spawns it; one run, test targets). The front sniper (sniper_front_squad) is served and never spawned in that run, so it is not placed. Not written: the squads' triggers, the void hop-on, the hazard filter, the doors and the crypt lights. Authored from the row names.`,
      body(e) {
        return `# The bundle's own thread: it runs once slice 136 is loaded (capture: the rows are first served then).
@startup()
script ss_place_hall():
    sleep(7)  # open value: ours (capture, one run: the first six spawn about 7 s after the load)
    ${e.P("sniper_mid_squad", "sniper_stairs_squad", "sniper_back_squad", "mid_anchor_squad", "back_anchor_squad", "thrall_squad01")}
    sleep(26)  # open value: ours (capture, one run: thrall_squad02 spawns 26 s later)
    ${e.P("thrall_squad02")}
    sleep(21)  # open value: ours (capture, one run: thrall_squad03 spawns 21 s later)
    ${e.P("thrall_squad03")}`;
      },
    },
    {
      bundle: CRY,
      id: 0x8c776dc2,
      header: `The crypt: the encounter of goto_mind_a_phase, in the bundle 0x8c776dc2 (no name found for it). Written: the centurion and the psion (centurion_squad, psion_squad), the squads one run of the live capture serves. Not written: the strike doors' devices, the slide hop-on, the centurion spawn trigger and the end music trigger. Authored from the row names.`,
      body(e) {
        return `def place_crypt():
    ${e.P("centurion_squad", "psion_squad")}`;
      },
    },
    {
      bundle: MIND,
      id: 0x5e50029c,
      header: `The mind: the encounter of the phases in slice 128, in the bundle 0x5e50029c (no name found for it). Written: the entry's upper and lower snipers (entry_upper_sniper_squad, entry_lower_sniper_squad), the squads one run of the live capture serves on the load of slice 128. Not written: the rest of the entry, the hall, the elevator, the depths and the malice squads, the vendor squad, the elevator and strike door devices, the spawn and summon triggers, the boss teleport point set and the vendor's performance sensor: one run of the live capture does not serve them and what places them is not in the rows.`,
      body(e) {
        return `def place_entry():
    ${e.P("entry_upper_sniper_squad", "entry_lower_sniper_squad")}

def entry_cleared():
    return ${e.D("entry_upper_sniper_squad", "entry_lower_sniper_squad")}`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("promethean.mjs")) console.log(JSON.stringify(build(spec)));

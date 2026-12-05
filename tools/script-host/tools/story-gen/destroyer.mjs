// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY } from "../strike-gen/build.mjs";
import { buildBatch6 } from "./batch6_common.mjs";

export const W = "mission_destroyer";
// No name was found for the mission's two encounter bundles: each is a file named for its group id.
const BLOCK = "bundle_b3cdc348";
const OBJECTS = "bundle_50e92c05";

const sq = (n) => `${n}_squad`;
const nums = (prefix, from, to) => Array.from({ length: to - from + 1 }, (_, i) => sq(`${prefix}${String(from + i).padStart(2, "0")}`));

// The squads of the block in the order one run of the live capture shows them change on the entry to slice 0 (a step is the squads that
// changed together), split into the three groups the phases place by our reading of the names.
const RECON_STEPS = [["summoner1", "summoner2", "summoner3"], ["mezzanine1", "mezzanine2"], ["shadow1", "shadow2"], ["shadow3"], ["sentry1", "sentry2"]].map((s) => s.map(sq));
const CONTAIN_STEPS = [["hound3", "hound4"], ["hound5", "hound6"], ["sentry3"], ["sentry5", "sentry6"]].map((s) => s.map(sq));
const SWARMS = nums("swarm_s", 1, 20);
const ADDS = [["kraken_add1", "kraken_add2", "kraken_add3", "kraken_add4", "kraken_add5", "kraken_add6"], ["kraken_add7", "kraken_add8"]].map((s) => s.map(sq));

const steps = (e, list) => list.map((s) => `    ${e.P(...s)}\n    sleep_until(${e.D(...s)})`).join("\n");

export const spec = {
  world: W,
  phaseBundle: W,
  start: ["breech", "goto_block_phase"],
  pad: 24,
  encountersComment: `The encounters are the mission's own bundles; none has a name found, so each is a file named for its group id. Which phase and objective a squad belongs to is ours; that one run of the live capture serves it, and in which order, is capture (see the README). The other slice bundles (0x92fe2532, 0xeb839ccf and the rest) are not written.`,
  rootComment: `Summoner's Circle (world ${W}; activity 240 and the activities that name the same world). The root starts nothing of its own: it declares the five phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export; the start slice, the objective order and the slice sequence come from one run of the live capture (Xbox 360, build 51539) of this same world (provenance label capture); the place of the outro phase (phase_destroyer_outro) is inferred; the flow inside a phase is read from row names and is ours or inferred wherever it says so. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences, its cinematics and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: breech is slice set 8 and block slice set 0). One run of the live capture (Xbox 360, build 51539; label capture) shows the party start in slice 8 (the fixture's) and move 8, 152, 0. A phase's region here is the slice its first objective is served in: the walk to the block in breech (8) and the other phases in block (0); slice 152 is passed through and has no phase of its own. The capture is of one run: it gives the order and the slices, not timings, and no timing is taken from it.`,
  sliceNote: "# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants",
  phases: [
    {
      name: "goto_block_phase",
      region: "breech",
      short: "go to the block (the start)",
      comment: `the start, so once the party is ready the activity goes live here. One objective, goto_bubble_block (a trigger with no volume row of its own, bound to the phase's location block), active in slices 8, 152 and then 0: that it is done when the party is at the block is inferred from the row names. The phase's other objective, goto_volume_block, never activates in one run of the live capture (Xbox 360, build 51539) and is not scripted (open). The phase's block trigger and the volume objective's rows are not written.`,
      objectives: ["goto_bubble_block"],
      areas: { goto_bubble_block: "block" },
      decls: [["location", "block"]],
      body: `${READY}
goto_bubble_block.announce()
sleep_until(goto_bubble_block.reached())
goto_bubble_block.finish()`,
    },
    {
      name: "recon_core_phase",
      region: "block",
      short: "recon the core, collect the loot",
      comment: `the core. One objective, collect_loot (no trigger of its own), active in slice 0; its count goes up in one run of the live capture, but counters are not observable. The block's bundle (${BLOCK}, served on the entry to slice 0) places the first group of its squads (the summoners, the mezzanine squads, the shadows and two sentries, in the five steps that run shows them change) as the objective starts, each step once the one before is dead (ours: that the steps are sequential is not observed); the 20 object rows (dynamic and explosive) the export holds in the second bundle (${OBJECTS}, served on the same entry) are placed with them (ours). What completes the objective is not observed: the wait after the squads is an open value of ours. The loot and squad rows of the phase and the core point are not written.`,
      objectives: ["collect_loot"],
      encs: [BLOCK, OBJECTS],
      body: `collect_loot.announce()
${OBJECTS}.arm_objects()
${BLOCK}.begin_recon()
sleep_until(${BLOCK}.recon_cleared())
sleep(10)  # open value: ours, nothing observed says what completes the loot count
collect_loot.finish()`,
    },
    {
      name: "contain_block_phase",
      region: "block",
      short: "carry, get the key, place the key",
      comment: `the containment. Three objectives in the order one run of the live capture shows them: goto_carry (a volume with its own trigger: done when the party is in the volume is inferred from the row names), get_key and place_key (no trigger of their own). The block's second group of squads (the hounds and the sentries, in the four steps that run shows them change) is placed as the first objective starts, each step once the one before is dead (ours); the carry prefab of the bundle is not shown changing in that run and is not written. Nothing observed says what completes the key objectives (the key and its point rows are not written): each wait is an open value of ours.`,
      objectives: ["goto_carry", "get_key", "place_key"],
      encs: [BLOCK],
      body: `goto_carry.announce()
${BLOCK}.begin_contain()
sleep_until(goto_carry.reached())
goto_carry.finish()
get_key.announce()
sleep(10)  # open value: ours, nothing observed says what completes the key pick-up
get_key.finish()
place_key.announce()
sleep(10)  # open value: ours, nothing observed says what completes the key placing
place_key.finish()`,
    },
    {
      name: "kraken_block_phase",
      region: "block",
      short: "kill the Kraken",
      comment: `the Kraken. One objective, kill_kraken (no trigger of its own), active in slice 0. The block's last squads in the order one run of the live capture shows them change (the Kraken, then the swarm squads one after another, then the Kraken adds in two groups) are placed as it starts; the swarm squads and the adds are placed one step at a time, each once the one before is dead (ours), and the objective is done once the Kraken's squad is dead (ours: what counts is not observed). The bubbling tar object, which that run shows change during the fight, is placed as the fight starts (ours: what changes is not observed). The phase's Kraken point is not written.`,
      objectives: ["kill_kraken"],
      encs: [BLOCK],
      body: `kill_kraken.announce()
${BLOCK}.begin_kraken()
sleep_until(${BLOCK}.kraken_cleared())
kill_kraken.finish()`,
    },
    {
      name: "phase_destroyer_outro",
      region: "block",
      short: "the end (inferred last)",
      outro: true,
      comment: `the end of the mission. Inferred: the phase row has no objective and no other row, and one run of the live capture shows the activity complete after the Kraken objective; it is placed last. The phase waits a short time and completes the activity. The lifetime then ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder).`,
      objectives: [],
      body: `sleep(3)  # open value: ours
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: BLOCK,
      id: 0xb3cdc348,
      header: `The block: the bundle 0xb3cdc348 (slice set 0; no name found for it). Written: the squads one run of the live capture shows change after the party enters slice 0, in that order (the summoners, the mezzanine squads, the shadows, the first sentries, the hounds 3 to 6, the third and the fifth and sixth sentries, the Kraken, the swarm squads one after another, then the Kraken's adds), and the bubbling tar object. The split into the three groups the phases place is ours. Not written: the first two hounds, the seventh and eighth, the fourth sentry, the carry prefab and its filter, the stun and immune hop-ons and filters, the monitors, the triggers, the sentry alert tasks, the objectives and the ultra ogre performance: one run of the live capture does not show them change, or the language has no verb for them.`,
      body(e) {
        e.bools.push("recon_done = false", "contain_done = false", "kraken_done = false");
        e.obj("bubbling_tar");
        e.sq("kraken_squad");
        const swarm = SWARMS.map((n) => `    ${e.P(n)}\n    sleep_until(${e.D(n)})`).join("\n");
        return `def begin_recon():
    sc_recon.wake()

# The squads in the order one run of the live capture shows them change; the placement and the wait between steps are ours, the order is capture.
script sc_recon():
${steps(e, RECON_STEPS)}
    recon_done = true

def recon_cleared():
    return recon_done

def begin_contain():
    sc_contain.wake()

script sc_contain():
${steps(e, CONTAIN_STEPS)}
    contain_done = true

def begin_kraken():
    sc_kraken.wake()

script sc_kraken():
    bubbling_tar.create()
    ${e.P("kraken_squad")}
${swarm}
${steps(e, ADDS)}
    sleep_until(${e.D("kraken_squad")})
    kraken_done = true

def kraken_cleared():
    return kraken_done`;
      },
    },
    {
      bundle: OBJECTS,
      id: 0x50e92c05,
      header: `The objects: the bundle 0x50e92c05 (slice set 0; no name found for it). Written: the 20 object rows the export holds (15 dynamic and 5 explosive), which one run of the live capture shows served on the entry to slice 0. It holds nothing else.`,
      body(e) {
        e.obj("dynamic_objects", "explosive_objects");
        // one line per element: a loop over an array would take in the same-named rows of the other bundles' arrays in the host
        const lines = [...Array.from({ length: 15 }, (_, i) => `    dynamic_objects[${i}].create()`), ...Array.from({ length: 5 }, (_, i) => `    explosive_objects[${i}].create()`)];
        return `def arm_objects():
${lines.join("\n")}`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("destroyer.mjs")) console.log(JSON.stringify(buildBatch6(spec)));

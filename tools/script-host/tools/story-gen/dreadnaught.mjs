// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY, build } from "../strike-gen/build.mjs";
import { HDR, comment } from "../strike-gen/lib.mjs";

export const W = "mission_touchdown";
const P = "phase_touchdown_";
// No name was found for the mission's encounter bundles: each is a file named for its group id (ours).
const CAVE = "bundle_9405a5b0";
const COURT = "bundle_9e35e180";
const GUARD = "bundle_45de78dc";
const DEF = "bundle_9e7d3c02";
const ASL = "bundle_0c6ea3a4";

const CUTSCENE = `${HDR.trim()}
#
# es\\${W}\\${W}_cutscene.esu
#
${comment(`A cutscene as the bundle keeps it (row <group>._cinematic). Plays for the party and is done once every player has watched or skipped it. Our name for the class.`)}

cinematic _cinematic

def play():
    _cinematic.start()

def done():
    return _cinematic.is_done()
`;

export const spec = {
  world: W,
  phaseBundle: W,
  start: ["shroud", `${P}cinematic_landing`],
  pad: 34,
  extraClasses: [[`${W}_cutscene`, CUTSCENE]],
  encountersComment: `The encounters are the mission's own bundles; none has a name found, so each is a file named for its group id. Which phase and objective a squad belongs to is ours; that one run of the live capture serves it, and from when to when, is capture (see the README).`,
  rootComment: `The Dreadnaught (world ${W}; activity 275 and the activities that name the same world). The root starts nothing of its own: it declares the six phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export; the start slice, the objective order and the slice sequence come from one run of the live capture (Xbox 360, build 51539) of this same world (provenance label capture); the places of the first phase (${P}cinematic_landing) and the last (${P}outro) are inferred; the flow inside a phase is read from row names and is ours or inferred wherever it says so. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences, its other cinematics and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: shroud is slice sets 128 and 129, which share one region hash, core is 72 and breech is 8). One run of the live capture (Xbox 360, build 51539; label capture) shows the party start in slice 129 (the landing cinematic) and move 129, 128, 72, 8. The first two phases play in shroud, the disable-core phase in core and the last three in breech. The capture is of one run: it gives the order and the slices, not timings, and no timing is taken from it.`,
  phases: [
    {
      name: `${P}cinematic_landing`,
      region: "shroud",
      short: "the landing cinematic (inferred first)",
      comment: `the start (inferred: the capture starts in slice 129, the landing cinematic, and the phase row holds only the cinematic and its objective row). Once the party is ready the activity goes live and the cinematic plays; the phase ends when it is done (a player watching or skipping it). What the cinematic shows is not written.`,
      objectives: [],
      instances: [[`${W}_cutscene`, "pf_cinematic_bookend"]],
      body: `${READY}
pf_cinematic_bookend.play()
sleep_until(pf_cinematic_bookend.done())`,
    },
    {
      name: `${P}infiltrate_shroud`,
      region: "shroud",
      short: "goto the core, find a path",
      comment: `the way into the shroud. The cave squads (cave1_h1_squad, cave2_h1_squad of bundle 0x9405a5b0, served from the start until slice 72 loads, capture) and the courtyard's door sentries and first summoner (bundle 0x9e35e180, served from the start until slice 8 loads, capture) are placed as the phase starts (ours). Four objective announcements in the order one run of the live capture shows: goto_core, find_path, goto_core again, then goto_core_fallback. What switches between them is not observed. Ours: find_path follows at once and is done at its own trigger; goto_core is announced again; and goto_core_fallback follows after a wait (one run of the live capture shows each fallback objective after its main one; what brings it is not observed, the phase's objective_fallback_trigger or a timer; the 60 s hold is an open value: ours) and is done at its own trigger. The phase's other trigger sets (platforms, caves, exploring, the ghost prompt) and nav points are not written.`,
      objectives: ["goto_core", "find_path", "goto_core_fallback"],
      encs: [CAVE, COURT],
      decls: [["trigger_volume", "fallback_volume"]],
      instances: [["player_trigger", "objective_fallback_trigger bind(fallback_volume)"]],
      body: `goto_core.announce()
${CAVE}.place_caves()
${COURT}.place_courtyard()
find_path.announce()
sleep_until(find_path.reached())
find_path.finish()
goto_core.announce()
sleep_until_timeout(objective_fallback_trigger.is_triggered(), 60)  # open value: ours
goto_core.finish()
goto_core_fallback.announce()
sleep_until(goto_core_fallback.reached())
goto_core_fallback.finish()`,
    },
    {
      name: `${P}disable_core`,
      region: "core",
      short: "goto the core, disable the shroud",
      comment: `the core. The three guard squads of bundle 0x45de78dc (guard01..03, the ambient guard-engaged task; served from the start until slice 8 loads, capture) are placed as the phase starts (ours). Three objectives in the order one run of the live capture shows: goto_core, goto_core_fallback and disable_shroud. None of the three has a trigger of its own (the rows hold none), so what completes them is ours, read from the phase's own trigger names: the view trigger (the party has the core in view) completes goto_core; one run of the live capture shows the fallback after its main one (the 60 s hold is an open value: ours), done at the view trigger or at the fallback trigger; disable_shroud is done once the shroud's three nodes (breech, passage, wall) have each had their capture trigger fire (inferred from the row names; one run of the live capture shows none of them). The phase's devices, ghost links, turret squads, shells, stun hop-on and look triggers are not written.`,
      objectives: ["goto_core", "goto_core_fallback", "disable_shroud"],
      encs: [GUARD],
      decls: [
        ["trigger_volume", "view_volume"],
        ["trigger_volume", "fallback_volume"],
        ["trigger_volume", "breech_node_capture_volume"],
        ["trigger_volume", "passage_node_capture_volume"],
        ["trigger_volume", "wall_node_capture_volume"],
      ],
      instances: [
        ["player_trigger", "view_trigger bind(view_volume)"],
        ["player_trigger", "fallback_trigger bind(fallback_volume)"],
        ["player_trigger", "breech_node_capture_trigger bind(breech_node_capture_volume)"],
        ["player_trigger", "passage_node_capture_trigger bind(passage_node_capture_volume)"],
        ["player_trigger", "wall_node_capture_trigger bind(wall_node_capture_volume)"],
      ],
      body: `goto_core.announce()
${GUARD}.place_guards()
sleep_until_timeout(view_trigger.is_triggered(), 60)  # open value: ours
goto_core_fallback.announce()
sleep_until(view_trigger.is_triggered() or fallback_trigger.is_triggered())
goto_core.finish()
goto_core_fallback.finish()
disable_shroud.announce()
sleep_until(breech_node_capture_trigger.is_triggered() and passage_node_capture_trigger.is_triggered() and wall_node_capture_trigger.is_triggered())
disable_shroud.finish()`,
    },
    {
      name: `${P}goto_breech`,
      region: "breech",
      short: "investigate the Cabal, deploy the link",
      comment: `the breech. The breech task's squads of bundle 0x9e7d3c02 (breech_d1_squad, both anchors, the first minion; served from the start until slice 8 loads, capture) are placed as the phase starts (ours). Two objectives in the order one run of the live capture shows: investigate_cabal (a volume with its own trigger, active in slice 8) and deploy_link (no trigger of its own). What deploys the link is not observed: the 10 s wait is an open value, a placeholder of ours (the phase's placement object and its filter are not written).`,
      objectives: ["investigate_cabal", "deploy_link"],
      encs: [DEF],
      decls: [["location", "breech"]],
      body: `investigate_cabal.announce()
${DEF}.place_breech()
sleep_until(investigate_cabal.reached())
investigate_cabal.finish()
deploy_link.announce()
sleep(10)  # open value: ours, nothing observed says what deploys the link
deploy_link.finish()`,
    },
    {
      name: `${P}secure_breech`,
      region: "breech",
      short: "eliminate the Cabal",
      comment: `securing the breech. One objective, eliminate_cabal (no trigger of its own). The assault bundle's ten Cabal squads (cabal_w1s1..5, cabal_w2s1..5), which one run of the live capture serves to the end of the mission, are placed and the objective is done once they are dead (ours; which squads it counts is not observed). The heavy caches, the dustoff cinematic (lz_dustoff_cinematic) and the breech trigger are not written.`,
      objectives: ["eliminate_cabal"],
      encs: [ASL],
      decls: [["location", "breech"]],
      body: `eliminate_cabal.announce()
${ASL}.begin_assault()
sleep_until(${ASL}.assault_cleared())
eliminate_cabal.finish()`,
    },
    {
      name: `${P}outro`,
      region: "breech",
      short: "the end (inferred last)",
      outro: true,
      comment: `the end of the mission. Inferred: the phase row has no objective and no other row; it is placed last (one run of the live capture shows the activity completing after the last objective). The phase waits a short time and completes the activity. The lifetime then ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder).`,
      objectives: [],
      body: `sleep(3)  # ours
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: CAVE,
      id: 0x9405a5b0,
      header: `The caves: the encounter of phase_touchdown_infiltrate_shroud, in the bundle 0x9405a5b0 (no name found for it). Written: cave1_h1_squad and cave2_h1_squad, served by the capture from the start until slice 72 loads. Not written: the third cave squad, the exterior and hall squads, the kickoff and fallback triggers. Authored from the row names.`,
      body(e) {
        return `def place_caves():
    ${e.P("cave1_h1_squad", "cave2_h1_squad")}`;
      },
    },
    {
      bundle: COURT,
      id: 0x9e35e180,
      header: `The courtyard: the encounter of phase_touchdown_infiltrate_shroud, in the bundle 0x9e35e180 (no name found for it). Written: the three door sentries (the courtyard objective's door sentry task) and the first summoner, served by the capture from the start until slice 8 loads. Not written: the mezzanine, sentry, shard, blight and champion squads, the other summoners, the triggers and the objects. Authored from the row names.`,
      body(e) {
        return `def place_courtyard():
    ${e.P("door_sentry1_squad", "door_sentry2_squad", "door_sentry3_squad", "summoner1_squad")}`;
      },
    },
    {
      bundle: GUARD,
      id: 0x45de78dc,
      header: `The guards: the encounter of phase_touchdown_disable_core, in the bundle 0x45de78dc (no name found for it). Written: guard01_squad, guard02_squad and guard03_squad (the ambient objective's guard-engaged task), served by the capture from the start until slice 8 loads. Not written: the officers, hall and engine guards, the blight and champion squads, the triggers and the Taken effect objects. Authored from the row names.`,
      body(e) {
        return `def place_guards():
    ${e.P("guard01_squad", "guard02_squad", "guard03_squad")}`;
      },
    },
    {
      bundle: DEF,
      id: 0x9e7d3c02,
      header: `The breech defence: the encounter of phase_touchdown_goto_breech, in the bundle 0x9e7d3c02 (no name found for it). Written: the breech task's squads (breech_d1_squad, breech_anchor1_squad, breech_anchor2_squad, breech_minion1_squad), served by the capture from the start until slice 8 loads. Not written: the gateway, passage, wall, shroud, transept and null squads, the turrets, the summons, the triggers and the defend objective's devices. Authored from the row names.`,
      body(e) {
        return `def place_breech():
    ${e.P("breech_d1_squad", "breech_anchor1_squad", "breech_anchor2_squad", "breech_minion1_squad")}`;
      },
    },
    {
      bundle: ASL,
      id: 0x0c6ea3a4,
      header: `The assault: the encounter of phase_touchdown_secure_breech, in the bundle 0x0c6ea3a4 (no name found for it). Written: the ten Cabal squads (cabal_w1s1..5 and cabal_w2s1..5), served by the capture to the end of the mission. Not written: the Hive squads, the cutters and the goliath with their pilots, the kickoff and approach triggers. Authored from the row names.`,
      body(e) {
        e.bools.push("assault_done = false");
        return `def begin_assault():
    sc_assault.wake()

script sc_assault():
    ${e.F(/^cabal_w[12]s[1-5]_squad$/)}
    assault_done = true

def assault_cleared():
    return assault_done`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("dreadnaught.mjs")) console.log(JSON.stringify(build(spec)));

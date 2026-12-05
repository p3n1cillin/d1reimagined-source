// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY, build } from "../strike-gen/build.mjs";
import { HDR, comment } from "../strike-gen/lib.mjs";

export const W = "mission_touchdown";
const P = "phase_touchdown_";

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
  encountersComment: `The mission has no encounter bundle of its own written here: no squad list from the live capture was used for this mission, so no squad is placed (see the README).`,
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
      comment: `the way into the shroud. Four objective announcements in the capture's order: goto_core, find_path, goto_core again, then goto_core_fallback. What switches between them is not observed. Ours: find_path follows at once and is done at its own trigger; goto_core is announced again; and goto_core_fallback follows after a wait (the capture shows the fallback objectives following their main one after about a minute: the phase's objective_fallback_trigger or a timer, inferred; the 60 s is an open value, ours) and is done at its own trigger. The phase's other trigger sets (platforms, caves, exploring, the ghost prompt) and nav points are not written.`,
      objectives: ["goto_core", "find_path", "goto_core_fallback"],
      decls: [["trigger_volume", "fallback_volume"]],
      instances: [["player_trigger", "objective_fallback_trigger bind(fallback_volume)"]],
      body: `goto_core.announce()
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
      comment: `the core. Three objectives in the capture's order: goto_core, goto_core_fallback and disable_shroud. None of the three has a trigger of its own (the rows hold none), so what completes them is ours, read from the phase's own trigger names: the view trigger (the party has the core in view) completes goto_core; the capture shows the fallback following after about a minute (the 60 s is an open value, ours), done at the view trigger or at the fallback trigger; disable_shroud is done once the shroud's three nodes (breech, passage, wall) have each had their capture trigger fire (inferred from the row names; the capture shows none of them). The phase's devices, ghost links, turret squads, shells, stun hop-on and look triggers are not written.`,
      objectives: ["goto_core", "goto_core_fallback", "disable_shroud"],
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
      comment: `the breech. Two objectives in the capture's order: investigate_cabal (a volume with its own trigger, active in slice 8) and deploy_link (no trigger of its own). What deploys the link is not observed: the 10 s wait is an open value, a placeholder of ours (the phase's placement object and its filter are not written).`,
      objectives: ["investigate_cabal", "deploy_link"],
      decls: [["location", "breech"]],
      body: `investigate_cabal.announce()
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
      comment: `securing the breech. One objective, eliminate_cabal (no trigger of its own). The capture does not say which squads it counts: the 10 s wait is an open value, a placeholder of ours. The heavy caches, the dustoff cinematic (lz_dustoff_cinematic) and the breech trigger are not written.`,
      objectives: ["eliminate_cabal"],
      decls: [["location", "breech"]],
      body: `eliminate_cabal.announce()
sleep(10)  # open value: ours, nothing observed says what eliminates the Cabal
eliminate_cabal.finish()`,
    },
    {
      name: `${P}outro`,
      region: "breech",
      short: "the end (inferred last)",
      outro: true,
      comment: `the end of the mission. Inferred: the phase row has no objective and no other row; it is placed last (the capture shows the activity completing after the last objective). The phase waits a short time and completes the activity. The lifetime then ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder).`,
      objectives: [],
      body: `sleep(3)  # ours
set_activity_complete()`,
    },
  ],
  encounters: [],
};

if (process.argv[1]?.endsWith("dreadnaught.mjs")) console.log(JSON.stringify(build(spec)));

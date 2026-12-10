// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY } from "../strike-gen/build.mjs";
import { NO_CAPTURE, SHOW, buildBatch11, sections } from "./batch13_common.mjs";

export const W = "mission_word";
// The mission's five encounter bundles (the start's is served in slice set 8, the four others in 136 and 48). No name was found for any:
// each is a file named for its group id (ours).
const START = "bundle_65551f79"; // slice 8 (no name found for the region)
const KEY = "bundle_d1b72768"; // slice 136 (tanker)
const DOCK = "bundle_ead3eaca"; // slice 136 (tanker)
const CLUES = "bundle_6387377f"; // slice 136 (tanker)
const FORT = "bundle_7af7ed6c"; // slice 48 (fortress)
const START_REGION = "0xD14405B8"; // 3510896056, slice 8 (no name found)

export const spec = {
  world: W,
  phaseBundle: W,
  start: [START_REGION, "phase_foundry_start"],
  pad: 28,
  encountersComment: `The encounters are the mission's own bundles (one served in slice set 8, three in slice set 136 and one in slice set 48); no name was found for any, so each is a file named for its group id. Which phase and objective a squad belongs to is ours (inferred from the row names and the slice sets the bundles are served in; see the README). The bundles of the other slice sets and the mission's dialogue bundle are not written.`,
  rootComment: `Bad Blood (world ${W}; activity 457). The root starts nothing of its own: it declares the six phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export. ${NO_CAPTURE("the phase rows are foundry_start, tanker_key, tanker_lock, tanker_clues, fortress_discovery and fortress_end, the export lists their objectives in that order, and the mission's dialogue sequences (seq_boots, seq_goto_tanker, seq_key, seq_opening, seq_clues, seq_goto_fortress and so on) follow it")}. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own where FNV-1 of a name equals the region hash: tanker is slice set 136 and fortress is slice set 48 (the names of the other slice sets that were found are bridge 24, tomb 152, silo 128, refinery 104, grotto 64, hangar 80 and ship 120; no name was found for the rest). The first phase starts in slice set 8 because that is where the bundle of the start squads is served (inferred, no name found for the region: its hash is written); the key, lock and clues phases are in tanker; the discovery phase starts in tanker too (its objectives walk to the fortress, and its squads are served in fortress); the end is in fortress. The world has 25 slice sets: the others are served by none of the six phases and are not written. The world table's start (slice set 0) is not changed here, see the README.`,
  sliceNote: "# slices: inferred from the row names (no capture); test targets, not constants",
  phases: [
    {
      name: "phase_foundry_start",
      region: START_REGION,
      short: "the foundry, go to the tanker (the start)",
      comment: `the start (inferred from its name and the order of the export's rows), so once the party is ready the activity goes live here. One objective, po_start (the objective row itself; no sub-rows), done when the phase's trigger pt_foundry_to_tanker has fired (inferred from the names; in game this wait would stall if the trigger never fires). The start bundle (${START}, slice 8) places its ten squads as the objective starts, in one go and not waited on (ours).`,
      bare: ["po_start"],
      trigs: ["pt_foundry_to_tanker"],
      encs: [START],
      defs: SHOW,
      body: `${READY}
show(po_start)
${START}.begin_start()
sleep_until(pt_foundry_to_tanker.is_triggered())
done(po_start)`,
    },
    {
      name: "phase_tanker_key",
      region: "tanker",
      short: "the skirmish, the key, the miniboss",
      comment: `the tanker (inferred: second in the order of the objectives). Four objectives in the order of their names (ours), all rows without sub-rows: po_start (done when the skirmish trigger has fired: pt_tanker_skrimish, bound to the volume tv_tanker_skirmish, which the row names spell differently; inferred), po_key (done once the underdock squads are dead), po_key_miniboss (done once the miniboss and his posse are dead) and po_key_gather (what completes it, picking up the key, is not in the rows: an open value of ours). The key bundle (${KEY}, slice 136) places the tanker's snipers and hive squads with the first, the underdock squads (on the trigger pt_on_dock, inferred) with the second and the miniboss with the third. The key loot, the seraph turret and the siva tendrils are not written.`,
      bare: ["po_start", "po_key", "po_key_miniboss", "po_key_gather"],
      decls: [["trigger_volume", "tv_tanker_skirmish"], ["player_trigger", "pt_tanker_skrimish"]],
      encs: [KEY],
      defs: SHOW,
      body: `show(po_start)
${KEY}.begin_tanker()
sleep_until(pt_tanker_skrimish.is_triggered())
done(po_start)
show(po_key)
${KEY}.begin_underdock()
sleep_until(${KEY}.underdock_cleared())
done(po_key)
show(po_key_miniboss)
${KEY}.begin_miniboss()
sleep_until(${KEY}.miniboss_cleared())
done(po_key_miniboss)
show(po_key_gather)
sleep(10)  # open value: ours, nothing observed says what completes the gathering of the key
done(po_key_gather)`,
    },
    {
      name: "phase_tanker_lock",
      region: "tanker",
      short: "the dock, the five locks",
      comment: `the dock (inferred). One objective, po_lock (the objective row itself), done when the phase's trigger pt_near_lock has fired (inferred from the names; in game this wait would stall if the trigger never fires), after the party has gone to the dock (pt_goto_dock) and the dock is clear. The dock bundle (${DOCK}, slice 136) places the fallen squads on the three dock triggers in the order of their names (near, mid, back; ours), the snipers and the front dropship with the mid and the back dropship with the last, and the five lock objects once the dock is clear. The five lock sequences, triggers, monitors and volumes of the phase are not written.`,
      bare: ["po_lock"],
      trigs: ["pt_goto_dock", "pt_near_lock"],
      encs: [DOCK],
      defs: SHOW,
      body: `show(po_lock)
sleep_until(pt_goto_dock.is_triggered())
${DOCK}.begin_dock()
sleep_until(${DOCK}.dock_cleared())
${DOCK}.arm_locks()
sleep_until(pt_near_lock.is_triggered())
done(po_lock)`,
    },
    {
      name: "phase_tanker_clues",
      region: "tanker",
      short: "open the containers, collect the clues",
      comment: `the containers (inferred). Two objectives in the order of their names (ours), both rows without sub-rows: po_open (done when the phase's trigger pt_near_crate has fired, inferred; in game this wait would stall if the trigger never fires) and po_clues_collect (done once the nine hive squads of the containers are dead; ours). The clues bundle (${CLUES}, slice 136) places the nine squads together with the second. The container doors, the explosion sequence, the ghost scan and the clue loot are not written.`,
      bare: ["po_open", "po_clues_collect"],
      trigs: ["pt_near_crate"],
      encs: [CLUES],
      defs: SHOW,
      body: `show(po_open)
sleep_until(pt_near_crate.is_triggered())
done(po_open)
show(po_clues_collect)
${CLUES}.begin_clues()
sleep_until(${CLUES}.clues_cleared())
done(po_clues_collect)`,
    },
    {
      name: "phase_fortress_discovery",
      region: "tanker",
      short: "the fortress: discover, defenses, surprise, info",
      comment: `the walk to the fortress and what is found there (inferred). Five objectives in the order of their names (ours), all rows without sub-rows: po_goto_fortress (done when pt_fortress has fired, inferred), po_discover (done when pt_near_lab has fired, inferred), po_kill_defenses (the fortress's defense, sniper and exploder squads and the miniboss and his posse, one step after the other, each once the one before is dead; the first step waits for pt_release_enemies), po_surprise (the dropship on pt_dropship, and the hive surprise squad) and po_info (the intel object is created, the objective is done when a player is inside the hideout monitor; inferred from the names; in game these waits would stall if nobody enters). The discovery bundle (${FORT}, slice 48) holds the squads. The phase starts in tanker (it has an action point for leaving it and a location row tanker); the lab and discovery volumes and the four action points are not written.`,
      bare: ["po_goto_fortress", "po_discover", "po_kill_defenses", "po_surprise", "po_info"],
      trigs: ["pt_fortress", "pt_near_lab"],
      encs: [FORT],
      defs: SHOW,
      body: `show(po_goto_fortress)
sleep_until(pt_fortress.is_triggered())
done(po_goto_fortress)
show(po_discover)
sleep_until(pt_near_lab.is_triggered())
done(po_discover)
show(po_kill_defenses)
${FORT}.begin_defenses()
sleep_until(${FORT}.defenses_cleared())
done(po_kill_defenses)
show(po_surprise)
${FORT}.begin_surprise()
sleep_until(${FORT}.surprise_cleared())
done(po_surprise)
show(po_info)
${FORT}.arm_intel()
sleep_until(${FORT}.hideout_reached())
done(po_info)`,
    },
    {
      name: "phase_fortress_end",
      region: "fortress",
      short: "the end (inferred last)",
      outro: true,
      comment: `the end of the mission (inferred: the phase row has no objective and no other row; it is last by its name). The phase waits a short time and completes the activity. The lifetime then ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder).`,
      objectives: [],
      body: `sleep(3)  # open value: ours
set_activity_complete()`,
    },
  ],
  binds: { 1: [["pt_tanker_skrimish", "tv_tanker_skirmish"]] },
  encounters: [
    {
      bundle: START,
      id: 0x65551f79,
      header: `The start: the bundle 0x65551f79 (slice set 8; no name found for it). Written: the ten squads of the array sq_word_start. They are placed together and not waited on (ours). Not written: the start objective, the five firing areas and influencer sets: nothing says what places them.`,
      body(e) {
        return sections(e, { start: [{ p: ["sq_word_start"] }] });
      },
    },
    {
      bundle: KEY,
      id: 0xd1b72768,
      header: `The key: the bundle 0xd1b72768 (slice set 136; no name found for it). Written: the squads of the tanker (five snipers and three hive squads), the underdock (three hive and six fallen squads), the key miniboss and his posse, and the trigger pt_on_dock with its volume (the underdock squads wait for it, inferred from the names). The order is ours. Not written: the seraph turret prefab, the siva tendrils, the three enemy objectives, the key loot, the miniboss's location and action point, the teleport sequence, the triggers pt_tanker_to_foundry and pt_siva_nearby, the squad groups, the firing areas and influencer sets: nothing says what places them.`,
      body(e) {
        e.trig("pt_on_dock");
        return sections(e, {
          tanker: [{ pw: ["sq_tanker_sniper"] }, { pw: ["sq_tanker_hive"] }],
          underdock: [{ g: "pt_on_dock" }, { pw: ["sq_underdock_hive"] }, { pw: ["sq_underdock_fallen"] }],
          miniboss: [{ pw: ["sq_key_boss_posse"] }, { pw: ["sq_key_miniboss"] }],
        });
      },
    },
    {
      bundle: DOCK,
      id: 0xead3eaca,
      header: `The dock: the bundle 0xead3eaca (slice set 136; no name found for it). Written: the squads (17 fallen, eight snipers and the two dropships), the five lock objects (o_lock) and the three dock triggers with their volumes (pt_near_dock, pt_mid_dock and pt_back_dock; the groups wait for them in the order of their names, inferred). The order is ours. Not written: the seraph turret prefab, the ghost test object and device, the dock objective, the four dropship paths, the squad groups, the firing areas and influencer sets: nothing says what places them.`,
      body(e) {
        e.trig("pt_near_dock", "pt_mid_dock", "pt_back_dock");
        e.obj("o_lock");
        const sec = sections(e, {
          dock: [
            { g: "pt_near_dock" }, { pw: ["sq_dock_fallen"] },
            { g: "pt_mid_dock" }, { pw: ["sq_dock_snipers", "sq_dropship_front"] },
            { g: "pt_back_dock" }, { pw: ["sq_dropship_back"] },
          ],
        });
        return `${sec}

def arm_locks():
    for o in o_lock:
        o.create()`;
      },
    },
    {
      bundle: CLUES,
      id: 0x6387377f,
      header: `The clues: the bundle 0x6387377f (slice set 136; no name found for it). Written: the nine hive squads of the containers (the array sq_dock_hive), placed together (ours). Not written: the nine container doors and their action points, the explosion sequence, the ghost scan, axe and lock objects, the two clue loot rows, the clues objective, the squad group, the firing areas and influencer sets: nothing says what places them.`,
      body(e) {
        return sections(e, { clues: [{ pw: ["sq_dock_hive"] }] });
      },
    },
    {
      bundle: FORT,
      id: 0x7af7ed6c,
      header: `The fortress: the bundle 0x7af7ed6c (slice set 48; no name found for it). Written: the squads (four defense, three sniper and three exploder squads, the miniboss and his posse, the hive surprise squad and the dropship), the intel object, the two triggers with their volumes (pt_release_enemies and pt_dropship) and the hideout monitor with its volume. The order and which trigger gates which group (the defenses on pt_release_enemies, the dropship on pt_dropship; inferred from the names) are ours. Not written: the siva hop-on and filter and the three tendril clouds, the intel's global, the fortress objective, the squad groups, the dropship's paths, the firing areas and influencer sets: nothing says what places them.`,
      extraDecls: ["trigger_volume tv_hideout", "player_monitor pm_hideout bind(tv_hideout)"],
      body(e) {
        e.trig("pt_release_enemies", "pt_dropship");
        e.obj("o_gl_intel");
        const sec = sections(e, {
          defenses: [
            { g: "pt_release_enemies" },
            { pw: ["sq_fallen_defense"] }, { pw: ["sq_fallen_sniper"] }, { pw: ["sq_fallen_exploder"] },
            { pw: ["sq_miniboss_posse"] }, { pw: ["sq_miniboss"] },
          ],
          surprise: [{ g: "pt_dropship" }, { pw: ["sq_dropship", "sq_hive_surprise"] }],
        });
        return `${sec}

def arm_intel():
    o_gl_intel.create()

def hideout_reached():
    return pm_hideout.test_any_inside()`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("word.mjs")) console.log(JSON.stringify(buildBatch11(spec)));

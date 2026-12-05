// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { HDR, comment } from "../strike-gen/lib.mjs";
import { READY } from "../strike-gen/build.mjs";
import { CUTSCENE_CLASS, buildBatch6 } from "./batch6_common.mjs";

export const W = "mission_topknot";
// No name was found for the mission's encounter bundles: each is a file named for its group id (ours).
const PATROLS = "bundle_4e8d6ed0";
const WALL = "bundle_71a2d9c5";
const COURT = "bundle_9e35e180";
const TOWER = "bundle_9caeadd0";
const SHROUD = "bundle_efe9269e";
const ORB = "bundle_d07a6888";
const ORYX = "bundle_a8d24bcb";

// The patrol prefabs of the first bundle each keep their squads in rows <name>._squad[i] (and a dropship squad <name>._dropship_squad):
// a class per shape, the instance named for the prefab. Our names for the classes.
const PREFAB_NOTE = "The script places the squads; the prefab's objective, monitor and the dropship's pilot are not written. Our name for the class.";
const patrolClass = (name, count, ship, methods) => `${HDR.trim()}
#
# es\\${W}\\${W}_${name}.esu
#
${comment(`A patrol prefab as the bundle keeps it (rows <name>._squad[0..${count - 1}]${ship ? " and <name>._dropship_squad" : ""}). ${PREFAB_NOTE}`)}

static_array<squad, ${count}> _squad
${ship ? "squad _dropship_squad\n" : ""}
${methods}
`;
const CLASSES = [
  [`${W}_patrol1`, patrolClass("patrol1", 1, false, "def place_squad():\n    _squad[0].place()")],
  [`${W}_patrol1_ship`, patrolClass("patrol1_ship", 1, true, "def place_squad():\n    _squad[0].place()\n\ndef place_dropship():\n    _dropship_squad.place()")],
  [`${W}_patrol3`, patrolClass("patrol3", 3, false, "def place_one(i):\n    _squad[i].place()")],
  [`${W}_patrol4`, patrolClass("patrol4", 4, false, "def place_all():\n    for sq in _squad:\n        sq.place()")],
  [`${W}_cutscene`, CUTSCENE_CLASS(W)],
];

// The steps (each a list of squad rows) of the encounters, in the order one run of the live capture shows them change.
const WALL_STEPS = [
  ["cabal_minion1_squad", "hive_minion2_squad", "hive_anchor1_squad"], ["hive_minion1_squad"], ["hive_minion3_squad"], ["hive_minion4_squad"],
  ["taken_minion1_squad", "taken_anchor1_squad"], ["taken_turret1_squad", "taken_summon1_squad"], ["taken_minion2_squad"], ["taken_turret2_squad"],
];
const COURT_SQUADS = ["summoner1_squad", "summoner2_squad", "summoner3_squad", "sentry1_squad", "sentry2_squad", "sentry4_squad"];
const DOOR_STEPS = [
  ["door_minion1_squad", "door_minion2_squad", "door_minion3_squad"], ["door_minion6_squad", "door_minion7_squad"], ["door_anchor1_squad"],
  ["door_minion4_squad", "door_minion5_squad"],
];
const HENCHMEN_STEPS = [["gladiator_squad", "ogre_squad"], ["arena_anchor1_squad"], ["arena_minion1_squad"], ["arena_anchor4_squad"]];
const SHROUD_SQUADS = ["door_minion1_squad", "door_minion2_squad", "door_minion3_squad"];
const OPENING_STEPS = [["stage1_minion1_squad", "stage1_minion2_squad", "stage1_minion1_turret_squad", "stage1_minion2_turret_squad"]];
const CLOSING_STEPS = [
  ["stage2_minion1_squad", "stage2_anchor1_squad"], ["stage3_minion1_squad", "stage3_minion2_squad"], ["stage3_anchor1_squad"],
  ["stage4_minion1_node5_squad"], ["stage4_minion1_node3_squad"], ["stage4_minion1_node2_squad"],
];

const steps = (e, list) => list.map((s) => `    ${e.P(...s)}\n    sleep_until(${e.D(...s)})`).join("\n");

export const spec = {
  world: W,
  phaseBundle: W,
  start: ["breech", "phase_topknot_goto_wall"],
  pad: 34,
  extraClasses: CLASSES,
  encountersComment: `The encounters are the mission's own bundles; none has a name found, so each is a file named for its group id. Which phase and objective a squad belongs to is ours; that one run of the live capture serves it, and in which order, is capture (see the README). The patrol bundle (0x4e8d6ed0) is a public-style set of patrol encounters that one run of the live capture serves on the mission host; it is written as that run shows it. The other slice bundles (0xabd45f37, 0x41b37e9c, 0x92fe2532, 0x50e92c05, 0x6c4aec54 and the rest) are not written.`,
  rootComment: `Regicide (world ${W}; activity 273 and the activities that name the same world). The root starts nothing of its own: it declares the ten phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export; the start slice, the objective order and the slice sequence come from one run of the live capture (Xbox 360, build 51539) of this same world (provenance label capture); the place of the outro phase (phase_topknot_cri_outro) is inferred; the flow inside a phase is read from row names and is ours or inferred wherever it says so. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences, its cinematics (but the outro's) and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: breech is slice set 8, wall 152, block 0, tower 136, shroud 128, and orb slice sets 104 and 105, which share one hash). One run of the live capture (Xbox 360, build 51539; label capture) shows the party start in slice 8 (the fixture's) and move 8, 152, 0, 136, 128, 104, 105 (the completion). A phase's region here is the slice its first objective is served in: the walk to the wall in breech (8), the wall assault in wall (152), the walk to the tower in block (0), the tower phases and the walks to the shroud and the orb in tower (136) and the Dead King's two stages and the outro in orb (104). The capture is of one run: it gives the order and the slices, not timings, and no timing is taken from it.`,
  sliceNote: "# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants",
  phases: [
    {
      name: "phase_topknot_goto_wall",
      region: "breech",
      short: "go to the wall (the start)",
      comment: `the start, so once the party is ready the activity goes live here. One objective, goto_volume_wall (a volume with its own trigger), active in slice 8 and then in 152: that it is done when the party is in the volume is inferred from the row names. The patrol bundle (${PATROLS}, served on the entry to slice 8) places its squads in the order one run of the live capture shows them change, as the objective starts (ours: which objective they belong to is not observed; they are not waited on). The phase's navigation point is not written.`,
      objectives: ["goto_volume_wall"],
      encs: [PATROLS],
      body: `${READY}
goto_volume_wall.announce()
${PATROLS}.place_patrols()
sleep_until(goto_volume_wall.reached())
goto_volume_wall.finish()`,
    },
    {
      name: "phase_topknot_assault_wall",
      region: "wall",
      short: "assault the wall, enter the gateway",
      comment: `the wall. Two objectives in the order one run of the live capture shows them, both active in slice 152: assault_gateway (no trigger of its own) and enter_gateway (a volume with its own trigger; done when the party is in the volume is inferred from the row names). The wall's bundle (${WALL}, served on the entry to slice 152) places its squads in the eight steps that run shows them change (Cabal and Hive minions and anchor, three more Hive minions, then the Taken minion, anchor, turrets and summoner), each once the one before is dead (ours: that the steps are sequential is not observed), as the first objective starts; it is done once the last is dead (ours). The phase's rapture hop-on (no verb writes it) and filter, the wall monitor, the gateway trigger and look trigger and the gateway prefab are not written.`,
      objectives: ["assault_gateway", "enter_gateway"],
      encs: [WALL],
      body: `assault_gateway.announce()
${WALL}.begin_assault()
sleep_until(${WALL}.assault_cleared())
assault_gateway.finish()
enter_gateway.announce()
sleep_until(enter_gateway.reached())
enter_gateway.finish()`,
    },
    {
      name: "phase_topknot_goto_tower",
      region: "block",
      short: "go to the tower",
      comment: `the way to the tower. One objective, goto_volume_tower (a volume with its own trigger), active in slice 0 and then in 136: that it is done when the party is in the volume is inferred from the row names. The courtyard's bundle (${COURT}, served on the entry to slice 0) places the six squads that run shows change (the three summoners and the first, second and fourth sentries) as the objective starts (ours). The phase's tower trigger is not written.`,
      objectives: ["goto_volume_tower"],
      encs: [COURT],
      body: `goto_volume_tower.announce()
${COURT}.place_courtyard()
sleep_until(goto_volume_tower.reached())
goto_volume_tower.finish()`,
    },
    {
      name: "phase_topknot_assault_tower",
      region: "tower",
      short: "assault the tower",
      comment: `the tower. One objective, kill_ai (no trigger of its own), active in slice 136. The tower's bundle (${TOWER}, served on the entry to slice 136) places its door squads in the four steps that run shows them change, each once the one before is dead (ours), and the objective is done once the last is dead (ours: what counts is not observed). The phase's tower trigger and door point are not written.`,
      objectives: ["kill_ai"],
      encs: [TOWER],
      body: `kill_ai.announce()
${TOWER}.begin_door()
sleep_until(${TOWER}.door_cleared())
kill_ai.finish()`,
    },
    {
      name: "phase_topknot_henchmen_tower",
      region: "tower",
      short: "pursue Oryx, kill the henchmen",
      comment: `the henchmen. Two objectives, pursue_oryx_tower and kill_henchmen (no trigger of its own), both in slice 136. One run of the live capture shows the tower objectives overlap in time; here they run one after the other (ours). The first is announced and done once the Oryx spawn line trigger (oryx_spawn_line_trigger, with its volume; the bundle ${ORYX}) has fired (inferred from the name; trigger firing is never on the wire) after the visage squad is placed (ours). The second is announced in that run but never shown active: it is scripted as reached, labelled so; its squads (the gladiator and ogre, then the arena anchors and minion, in the order that run shows them change) are placed one step at a time, each once the one before is dead (ours). The phase's quarantine monitor and trigger and the look trigger and points are not written.`,
      objectives: ["pursue_oryx_tower", "kill_henchmen"],
      encs: [TOWER, ORYX],
      body: `pursue_oryx_tower.announce()
${TOWER}.place_visage()
sleep_until(${ORYX}.oryx_line_crossed())
pursue_oryx_tower.finish()
kill_henchmen.announce()
${TOWER}.begin_henchmen()
sleep_until(${TOWER}.henchmen_cleared())
kill_henchmen.finish()`,
    },
    {
      name: "phase_topknot_goto_shroud",
      region: "tower",
      short: "go to the shroud",
      comment: `the way to the shroud. One objective, goto_volume_shroud (a volume with its own trigger), active in slice 136: that it is done when the party is in the volume is inferred from the row names. The phase's teleport trigger and volume, the shroud trigger and the nav point are not written.`,
      objectives: ["goto_volume_shroud"],
      body: `goto_volume_shroud.announce()
sleep_until(goto_volume_shroud.reached())
goto_volume_shroud.finish()`,
    },
    {
      name: "phase_topknot_goto_orb",
      region: "tower",
      short: "go to the orb",
      comment: `the way to the orb. One objective, goto_volume_orb (a volume with its own trigger), active in slice 136 and then in 128: that it is done when the party is in the volume is inferred from the row names. The shroud door's squads (the bundle ${SHROUD}, served on the entry to slice 128, the next slice) are placed once it is done (ours). The phase's bridge kickoff trigger and volume, the flame look trigger, the suppress waypoint volume and the orb flame door are not written.`,
      objectives: ["goto_volume_orb"],
      encs: [SHROUD],
      body: `goto_volume_orb.announce()
sleep_until(goto_volume_orb.reached())
goto_volume_orb.finish()
${SHROUD}.place_door()`,
    },
    {
      name: "phase_topknot_deadking_opening_orb",
      region: "orb",
      short: "the Dead King, the opening stage",
      comment: `the orb, first half. One objective, opening_stage (no trigger of its own), active in slice 104. The orb's bundle (${ORB}, served on the entry to slice 104) places its first-stage squads (the two minions with their turrets) as the objective starts, then the Dead King's squad and the first anchor in the order one run of the live capture (Xbox 360, build 51539) shows them change (ours: which stage belongs to which objective); it is done once the minions, turrets and anchor are dead (ours: the Dead King's squad is not waited on here). The phase's quarantine volume and orb point are not written.`,
      objectives: ["opening_stage"],
      encs: [ORB],
      body: `opening_stage.announce()
${ORB}.begin_opening()
sleep_until(${ORB}.opening_cleared())
opening_stage.finish()`,
    },
    {
      name: "phase_topknot_deadking_closing_orb",
      region: "orb",
      short: "the Dead King, the closing stage",
      comment: `the orb, second half. One objective, closing_stage (no trigger of its own), active in slice 104 and then in 105. The orb's second to fourth stage squads (the second stage's minion and anchor, the third stage's two minions and anchor and three fourth-stage nodes, in the order one run of the live capture shows them change) are placed in six steps, each once the one before is dead (ours), and the objective is done once the Dead King's squad is dead (ours: what counts is not observed). The mass state change that run shows on entering slice 105 is not an activation and is not written. The phase's encounter and veil quarantine volumes and orb point are not written.`,
      objectives: ["closing_stage"],
      encs: [ORB],
      body: `closing_stage.announce()
${ORB}.begin_closing()
sleep_until(${ORB}.closing_cleared())
closing_stage.finish()`,
    },
    {
      name: "phase_topknot_cri_outro",
      region: "orb",
      short: "the outro cinematic (inferred last)",
      outro: true,
      comment: `the end of the mission. One run of the live capture shows a cinematic after the completion; which cinematic it is is not observed, so that this phase is that one is inferred from its name and its cinematic row (pf_190_swd) and it is scripted last. The activity is completed as the phase starts (that run shows the completion before the cinematic), then the cinematic plays. The lifetime then ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder). What the cinematic shows is not written; playback is never on the wire.`,
      objectives: [],
      instances: [[`${W}_cutscene`, "pf_190_swd"]],
      body: `set_activity_complete()
pf_190_swd.play()
sleep_until(pf_190_swd.done())`,
    },
  ],
  encounters: [
    {
      bundle: PATROLS,
      id: 0x4e8d6ed0,
      header: `The patrols: the bundle 0x4e8d6ed0 (slice set 8; no name found for it), a public-style set of patrol encounters that one run of the live capture serves on the mission host. Written: the prefabs one run of the live capture shows change on the entry to slice 8, in that order (the Cabal power patrols a and then ribs a, the Hive plateau patrol a, the Cabal ribs patrol a with its dropship, the Cabal power patrol b, the Cabal plateau patrol a's squads 0, 2 and 1, then the power ribs patrol a's dropship). Which squads of the Hive plateau patrol changed is not stated: all four are placed (open). Not written: every other prefab of the bundle (the other patrols, the champion encounters, the Taken blight sets, the objectives and monitors, the beacons and screens, the champion summon terminals, the landing zone device): one run of the live capture does not show them change and what places them is not in the rows.`,
      extraDecls: [
        `${W}_patrol1 sp_pow_ca_ent_a`, `${W}_patrol1_ship sp_pow_ca_ribs_a`, `${W}_patrol4 sp_enc_hi_plateau_a`,
        `${W}_patrol1_ship sp_enc_ca_ribs_a`, `${W}_patrol1 sp_pow_ca_ent_b`, `${W}_patrol3 sp_enc_ca_plateau_a`,
      ],
      body() {
        return `def place_patrols():
    sp_pow_ca_ent_a.place_squad()
    sp_pow_ca_ribs_a.place_squad()
    sp_enc_hi_plateau_a.place_all()
    sp_enc_ca_ribs_a.place_squad()
    sp_enc_ca_ribs_a.place_dropship()
    sp_pow_ca_ent_b.place_squad()
    sp_enc_ca_plateau_a.place_one(0)
    sp_enc_ca_plateau_a.place_one(2)
    sp_enc_ca_plateau_a.place_one(1)
    sp_pow_ca_ribs_a.place_dropship()`;
      },
    },
    {
      bundle: WALL,
      id: 0x71a2d9c5,
      header: `The wall: the bundle 0x71a2d9c5 (slice set 152; no name found for it). Written: the squads one run of the live capture shows change after the party enters slice 152, in eight steps in that order (the Cabal minion, the two Hive minions and anchor together; then one Hive minion at a time; then the Taken minion and anchor, the first turret and summoner, the second minion and the second turret). Not written: the second Cabal anchor, the fifth Hive minion, the Taken major, the second anchor and summoner, the blight spawners, the gateway prefab, the gateway device, the approach triggers and the assault objective: one run of the live capture does not show them change and what places them is not in the rows.`,
      body(e) {
        e.bools.push("assault_done = false");
        return `def begin_assault():
    sc_assault.wake()

# The squads in the eight steps one run of the live capture shows them change; the placement and the wait between steps are ours, the order is capture.
script sc_assault():
${steps(e, WALL_STEPS)}
    assault_done = true

def assault_cleared():
    return assault_done`;
      },
    },
    {
      bundle: COURT,
      id: 0x9e35e180,
      header: `The courtyard: the bundle 0x9e35e180 (slice set 0; no name found for it). Written: the squads one run of the live capture shows change after the party enters slice 0 (the three summoners and the first, second and fourth sentries). Not written: the mezzanine, the other sentries, the door sentries, the champion, shard and blight squads, the blight and shard objects, the monitors, the triggers and the objectives: one run of the live capture does not show them change and what places them is not in the rows.`,
      body(e) {
        return `def place_courtyard():
    ${e.P(...COURT_SQUADS)}`;
      },
    },
    {
      bundle: TOWER,
      id: 0x9caeadd0,
      header: `The tower: the bundle 0x9caeadd0 (slice set 136; no name found for it). Written: the squads one run of the live capture shows change after the party enters slice 136, in that order (the first three door minions, then the sixth and seventh, the first door anchor, the fourth and fifth door minions; the visage; the gladiator and the ogre; then the first arena anchor, the first arena minion and the fourth arena anchor). The split into the door steps, the visage and the henchmen steps is ours. Not written: the other door and arena squads, the portal blight, the lure, the immune hop-ons and filters, the performances, the monitors, the triggers and the objectives: one run of the live capture does not show them change and what places them is not in the rows.`,
      body(e) {
        e.bools.push("door_done = false", "henchmen_done = false");
        return `def begin_door():
    sc_door.wake()

# The door squads in the four steps one run of the live capture shows them change; the placement and the wait between steps are ours, the order is capture.
script sc_door():
${steps(e, DOOR_STEPS)}
    door_done = true

def door_cleared():
    return door_done

def place_visage():
    ${e.P("visage_squad")}

def begin_henchmen():
    sc_henchmen.wake()

# The henchmen and arena squads in the order that run shows them change; the placement and the wait between steps are ours, the order is capture.
script sc_henchmen():
${steps(e, HENCHMEN_STEPS)}
    henchmen_done = true

def henchmen_cleared():
    return henchmen_done`;
      },
    },
    {
      bundle: SHROUD,
      id: 0xefe9269e,
      header: `The shroud door: the bundle 0xefe9269e (slice set 128; no name found for it). Written: the three door minions one run of the live capture shows change after the party enters slice 128. Not written: the door defenders, the bridge objects, the Taken effect object, the shroud objective and the triggers: one run of the live capture does not show them change and what places them is not in the rows.`,
      body(e) {
        return `def place_door():
    ${e.P(...SHROUD_SQUADS)}`;
      },
    },
    {
      bundle: ORB,
      id: 0xd07a6888,
      header: `The orb: the bundle 0xd07a6888 (slice set 104; no name found for it). Written: the squads one run of the live capture shows change after the party enters slice 104, in that order (the first stage's first two minions with two turrets, the Dead King's squad, the first anchor; the second stage's minion and anchor; the third stage's two minions and anchor; three nodes of the fourth stage's first minion). Which turret squads the first stage's turrets are is read from the names (the first two minions'): open. Not written: the other minions, anchors and nodes, the blight spawners, the veil, the Dead King's camouflage and teleport destinations, the intro prefab, the hop-ons and filters, the inner door device, the monitor, the kickoff trigger and the objectives: one run of the live capture does not show them change and what places them is not in the rows.`,
      body(e) {
        e.bools.push("opening_done = false", "closing_done = false");
        return `def begin_opening():
    sc_opening.wake()

# The first stage in the order one run of the live capture shows it change; the placement and the wait between steps are ours, the order is capture.
script sc_opening():
${steps(e, OPENING_STEPS)}
    ${e.P("deadking_squad")}
    ${e.P("stage1_anchor1_squad")}
    sleep_until(${e.D("stage1_anchor1_squad")})
    opening_done = true

def opening_cleared():
    return opening_done

def begin_closing():
    sc_closing.wake()

# The later stages in the six steps that run shows them change; the placement and the wait between steps are ours, the order is capture.
script sc_closing():
${steps(e, CLOSING_STEPS)}
    sleep_until(${e.D("deadking_squad")})
    closing_done = true

def closing_cleared():
    return closing_done`;
      },
    },
    {
      bundle: ORYX,
      id: 0xa8d24bcb,
      header: `The Oryx spawn line: the bundle 0xa8d24bcb (served in every slice; no name found for it). Written: the Oryx spawn line trigger one run of the live capture shows change, with its volume. Not written: the music and the dialogue sequences (50 rows in all).`,
      body(e) {
        e.trig("oryx_spawn_line_trigger:oryx_spawn_line_volume");
        return `def oryx_line_crossed():
    return oryx_spawn_line_trigger.is_triggered()`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("topknot.mjs")) console.log(JSON.stringify(buildBatch6(spec)));

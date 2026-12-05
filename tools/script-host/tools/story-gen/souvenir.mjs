// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { HDR, comment } from "../strike-gen/lib.mjs";
import { READY } from "../strike-gen/build.mjs";
import { buildBatch6, plainObjective } from "./batch6_common.mjs";

export const W = "mission_souvenir";
// No name was found for the mission's two encounter bundles nor for the ring controller's bundle: each is a file named for its group id.
const SENTRY = "bundle_b6cb0732";
const FUNERAL = "bundle_04c4619a";
const RING = "bundle_7cfedd66";

// The objective class of the rows with an incoming and a completion line and no trigger. Last Rites' objectives are rows of the phase
// bundle that carry no phase prefix (goto_lens_objective._player_objective), except the one of the bomb phase.
const OBJECTIVE = plainObjective(W);
const obj = (name) => [OBJECTIVE.cls, name];

const BLIGHT_CLASS = `${HDR.trim()}
#
# es\\${W}\\${W}_blight.esu
#
${comment(`A blight as the bundle keeps it (rows <name>.blight, and a Taken squad <name>.sq_taken that the script does not place). The script places the object. What it does in the world is not written. Our name for the class.`)}

object blight

def arm():
    blight.create()
`;

const FX_CLASS = `${HDR.trim()}
#
# es\\${W}\\${W}_taken_fx.esu
#
${comment(`The area effect of the Taken as the bundle keeps it (row <name>.taken_area_fx_object). The script places the object. What it does in the world is not written. Our name for the class.`)}

object taken_area_fx_object

def arm():
    taken_area_fx_object.create()
`;

const BLIGHTS = ["left_front_blight", "right_front_blight", "left_back_blight", "right_back_blight", "center_back_blight"];
// The squads of the sentry group in the order one run of the live capture shows them change on the entry to slice 32 (the wizard last, together with the patrols).
const PATROLS = [
  "right_balcony_patrol_squad", "left_balcony_patrol_squad", "key_room_patrol_squad", "left_patrol_squad", "right_patrol_squad",
  "far_left_patrol_squad", "door_patrol_squad", "right_door_patrol_squad", "left_door_patrol_squad", "wizard_squad",
];
// The funeral squads (the wizard first, then the catwalks, towers and pits), then the bomb's, in the order that run shows them change.
const FUNERAL_SQUADS = [
  "wizard_squad", "left_catwalk_patrol_squad", "right_catwalk_patrol_squad", "left_tower_patrol_squad", "right_tower_patrol_squad",
  "left_pit_patrol_squad", "center_pit_patrol_squad", "right_pit_patrol_squad",
];
const BOMB_STEPS = [
  ["taken_right_sniper_squad", "taken_left_sniper_squad", "taken_bottom_squad", "taken_right_thrall_squad", "taken_left_thrall_squad"],
  ["taken_left_adds_squad", "taken_right_adds_squad"],
  ["taken_right_squad", "taken_left_squad"],
  ["taken_left_tower_squad", "taken_right_tower_squad"],
  ["taken_right_back_squad", "taken_left_back_squad"],
  ["ultra_ogre_squad", "ultra_centurion_squad"],
];

export const spec = {
  world: W,
  phaseBundle: W,
  start: ["lens", "lens_bridge_phase"],
  pad: 24,
  binds: {
    0: [["interior_trigger", "interior_volume"], ["bridge_trigger", "bridge_volume"], ["end_trigger", "end_volume"]],
    1: [["end_trigger", "end_volume"]],
  },
  carry: "Used by the bridge phase's one carry prefab (carry_hive).",
  extraClasses: [[OBJECTIVE.cls, OBJECTIVE.text], [`${W}_blight`, BLIGHT_CLASS], [`${W}_taken_fx`, FX_CLASS]],
  encountersComment: `The encounters are the mission's own bundles; none has a name found, so each is a file named for its group id. Which phase and objective a squad belongs to is ours; that one run of the live capture serves it, and in which order, is capture (see the README). The first-slice bundles (0x23064a8e, with eris_squad, and 0x8962f2a4) are not written.`,
  rootComment: `Last Rites (world ${W}; activity 268 and the activities that name the same world). The root starts nothing of its own: it declares the five phase rows it plays from its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export; the start slice, the objective order and the slice sequence come from one run of the live capture (Xbox 360, build 51539) of this same world (provenance label capture); the abyss phase (abyss_phase) is never observed in that run and is not scripted (open); the flow inside a phase is read from row names and is ours or inferred wherever it says so. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences, its cinematics and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: lens is slice set 32 and abyss slice set 0; the region name of slice set 16 was not found). One run of the live capture (Xbox 360, build 51539; label capture) shows the client report slice 0 first (the first objective goes active there) and then slice 32. The script starts at 32, the activity table's start (the fixture's; label capture for the second report); that the approach may start in slice set 0 is open. All five phases play in lens (32). The capture is of one run: it gives the order and the slices, not timings, and no timing is taken from it.`,
  sliceNote: "# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants",
  phases: [
    {
      name: "lens_bridge_phase",
      region: "lens",
      short: "go to the lens, get the key, summon the bridge",
      comment: `the start, so once the party is ready the activity goes live here. Three objectives in the order one run of the live capture shows them: goto_lens_objective (shown active), lens_get_key_objective and lens_summon_bridge_objective (each announced in that run, never shown active; scripted as reached, labelled so). Their rows carry no phase prefix, so they belong to no phase by name: placing them here is ours. The sentry group (the bundle ${SENTRY}, served on the entry to slice 32) places its ten squads in the order that run shows them change, as the first objective starts (ours: which objective they belong to is not observed). That the first objective is done when the party reaches the phase's interior trigger, the second when the carry prefab's interact object has been used (the key) and the third when its bridge trigger has fired is inferred from the row names; trigger firing is never on the wire. The phase then ends when its end trigger has fired (inferred). The bridge and door devices, the door trigger and the bundle's AI objective are not written.`,
      objectives: [],
      instances: [obj("goto_lens_objective"), obj("lens_get_key_objective"), obj("lens_summon_bridge_objective"), [`${W}_carry`, "carry_hive"]],
      decls: [
        ["trigger_volume", "interior_volume"], ["player_trigger", "interior_trigger"],
        ["trigger_volume", "bridge_volume"], ["player_trigger", "bridge_trigger"],
        ["trigger_volume", "end_volume"], ["player_trigger", "end_trigger"],
      ],
      encs: [SENTRY],
      body: `${READY}
goto_lens_objective.announce()
${SENTRY}.place_sentries()
sleep_until(interior_trigger.is_triggered())
goto_lens_objective.finish()
lens_get_key_objective.announce()
carry_hive.arm()
sleep_until(carry_hive.used())
lens_get_key_objective.finish()
lens_summon_bridge_objective.announce()
sleep_until(bridge_trigger.is_triggered())
lens_summon_bridge_objective.finish()
sleep_until(end_trigger.is_triggered())`,
    },
    {
      name: "lens_hallway_phase",
      region: "lens",
      short: "go to the funeral",
      comment: `the hallway to the funeral. One objective, lens_goto_funeral_objective (its row carries no phase prefix; placing it here is ours), in the order one run of the live capture shows it. That the phase starts where the bridge phase ends is inferred (the boundary between the two is not observed). The objective is done when the phase's end trigger has fired (inferred from the row name; trigger firing is never on the wire). The phase's nav point is not written.`,
      objectives: [],
      instances: [obj("lens_goto_funeral_objective")],
      decls: [["trigger_volume", "end_volume"], ["player_trigger", "end_trigger"]],
      body: `lens_goto_funeral_objective.announce()
sleep_until(end_trigger.is_triggered())
lens_goto_funeral_objective.finish()`,
    },
    {
      name: "lens_funeral_phase",
      region: "lens",
      short: "the funeral, the coffin",
      comment: `the funeral. One objective, coffin_ghost_link_objective (its row carries no phase prefix; placing it here is ours), in the order one run of the live capture shows it. The sarcophagus object is placed as it starts, and so are the four deathsinger chants objects (ours). The funeral's squads (the bundle ${FUNERAL}, served with the sentry group on the entry to slice 32; the wizard, then the catwalk, tower and pit patrols, in the order that run shows them change) are placed as it starts (ours) and the objective is done once they are dead (ours: nothing observed says what counts). The phase's Crota ghost link and nav point are not written.`,
      objectives: [],
      instances: [obj("coffin_ghost_link_objective")],
      decls: [["object", "sarcophagus_object"]],
      encs: [FUNERAL],
      body: `coffin_ghost_link_objective.announce()
sarcophagus_object.create()
${FUNERAL}.arm_chants()
${FUNERAL}.begin_funeral()
sleep_until(${FUNERAL}.funeral_cleared())
coffin_ghost_link_objective.finish()`,
    },
    {
      name: "lens_bomb_phase",
      region: "lens",
      short: "survive the Taken",
      comment: `the bomb phase. One objective, survive_taken_objective (announced in the order one run of the live capture shows it, never shown active; scripted as reached, labelled so). The plant-bomb objective (lens_plant_bomb_objective) never activates in that run and is not scripted (open). The Taken effect object, the five blights and the ring controller object (the bundle ${RING}) are placed as the phase starts (ours). The Taken squads (the bundle ${FUNERAL}) are placed in the six steps that run shows them change, each once the one before is dead (ours: that the steps are sequential is not observed), and the objective is done once the last is dead. The phase's teleport success volume and monitor are not written.`,
      objectives: ["survive_taken_objective"],
      encs: [FUNERAL, RING],
      body: `${FUNERAL}.arm_bomb()
${RING}.arm_ring()
survive_taken_objective.announce()
${FUNERAL}.begin_bomb()
sleep_until(${FUNERAL}.bomb_cleared())
survive_taken_objective.finish()`,
    },
    {
      name: "lens_outro_phase",
      region: "lens",
      short: "the end (the teleport, then complete)",
      outro: true,
      comment: `the end. The phase row holds no objective; one run of the live capture shows the mission complete after the survive objective, and which rows change at the end is the teleport objects, so the four teleport points are placed and the phase waits a short time and completes the activity. The lifetime then ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder).`,
      objectives: [],
      encs: [FUNERAL],
      body: `${FUNERAL}.arm_teleports()
sleep(3)  # open value: ours
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: SENTRY,
      id: 0xb6cb0732,
      header: `The sentry group: the bundle 0xb6cb0732 (slice set 32; no name found for it). Written: the ten squads one run of the live capture shows change on the entry to slice 32, in that order (the balcony, key room, left, right, far left and door patrols, then the wizard squad, together). Not written: the four sentry squads, the bridge objective, the bridge and door devices, the wizard performance and the patrol sequences: one run of the live capture does not show them change and what places them is not in the rows.`,
      body(e) {
        return `def place_sentries():
    ${e.P(...PATROLS)}`;
      },
    },
    {
      bundle: FUNERAL,
      id: 0x04c4619a,
      header: `The funeral and the bomb: the bundle 0x04c4619a (slice set 32; no name found for it). Written: the squads one run of the live capture shows change, in that order (the wizard, the catwalk, tower and pit patrols; then the Taken's snipers, bottom and thralls, the adds, the right and left squads, the tower squads, the back squads, the ogre and the centurion), the deathsinger chants objects, the Taken effect object, the five blights and the four teleport points. Not written: the Oryx and knight squads, the worshipper squads, the bouncer, the failure squads, the anchors, the hop-ons (tomb activated and teleport; no verb writes them), the performances, the battleship device and the tomb sequence: one run of the live capture does not show them change, or the language has no verb for them.`,
      extraDecls: [
        ...BLIGHTS.map((n) => `${W}_blight ${n}`),
        `${W}_taken_fx taken_fx_controller_lens`,
      ],
      body(e) {
        e.bools.push("funeral_done = false", "bomb_done = false");
        e.obj("deathsinger_chants_a", "deathsinger_chants_b", "deathsinger_chants_c", "deathsinger_chants_d");
        e.obj("teleport_point", "teleport_point_1", "teleport_point_2", "teleport_point_3");
        const steps = BOMB_STEPS.map((s) => `    ${e.P(...s)}\n    sleep_until(${e.D(...s)})`).join("\n");
        return `def arm_chants():
    deathsinger_chants_a.create()
    deathsinger_chants_b.create()
    deathsinger_chants_c.create()
    deathsinger_chants_d.create()

def begin_funeral():
    sc_funeral.wake()

# The squads in the order one run of the live capture shows them change; the placement is ours, the order is capture.
script sc_funeral():
    ${e.P(...FUNERAL_SQUADS)}
    sleep_until(${e.D(...FUNERAL_SQUADS)})
    funeral_done = true

def funeral_cleared():
    return funeral_done

def arm_bomb():
    taken_fx_controller_lens.arm()
${BLIGHTS.map((n) => `    ${n}.arm()`).join("\n")}

def begin_bomb():
    sc_bomb.wake()

# The Taken squads in the six steps one run of the live capture shows them change; the placement and the wait between steps are ours, the order is capture.
script sc_bomb():
${steps}
    bomb_done = true

def bomb_cleared():
    return bomb_done

def arm_teleports():
    teleport_point.create()
    teleport_point_1.create()
    teleport_point_2.create()
    teleport_point_3.create()`;
      },
    },
    {
      bundle: RING,
      id: 0x7cfedd66,
      header: `The ring controller: the bundle 0x7cfedd66 (slice set 32; no name found for it). Written: the ring controller object one run of the live capture shows change. Not written: the failure teleport object, the failed sequence, the invisibility and failure hop-ons and the player filter: one run of the live capture does not show them change, or the language has no verb for them.`,
      body(e) {
        e.obj("ring_controller_object");
        return `def arm_ring():
    ring_controller_object.create()`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("souvenir.mjs")) console.log(JSON.stringify(buildBatch6(spec)));

// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY, build } from "../strike-gen/build.mjs";
import { HDR, comment } from "../strike-gen/lib.mjs";
import { CUTSCENE_CLASS } from "./batch4_common.mjs";
import { INTERACT_CLASS } from "./common.mjs";

export const W = "act_mars_m07_lowergarden";
const CHK = "enc_checkpoint_amb1";
const CAT = "enc_catacombs_m07";
const UPP = "enc_uppergarden_m07";
const LOW = "enc_lowergarden_m07";

const HEART = `${HDR.trim()}
#
# es\\${W}\\${W}_heart.esu
#
${comment(`The heart's spec-ops prefab as the bundle keeps it (rows sp_specops_heart.sq_bg_mino_a, _b and _c, in the phase bundle under phase_lowergarden_cinematic and in the lowergarden bundle): the three heart minotaur squads. The script places each squad and is done with it when it is dead; their ultra members, the heart, statues and the other objects of the prefab are not written. Our name for the class.`)}

squad sq_bg_mino_a
squad sq_bg_mino_b
squad sq_bg_mino_c

def place_all():
    sq_bg_mino_a.place()
    sq_bg_mino_b.place()
    sq_bg_mino_c.place()

def place_a():
    sq_bg_mino_a.place()

def place_b():
    sq_bg_mino_b.place()

def place_c():
    sq_bg_mino_c.place()

def dead_a():
    return sq_bg_mino_a.alive_count() == 0

def dead_b():
    return sq_bg_mino_b.alive_count() == 0

def dead_c():
    return sq_bg_mino_c.alive_count() == 0
`;

const DOOR = `${HDR.trim()}
#
# es\\${W}\\${W}_door.esu
#
${comment(`The spec-ops door prefab as the bundle keeps it (rows sp_specops_door.o_tower, .o_scaffolding, .o_tower_eye, .o_door, .o_key_lasers and .o_key): the spire's scaffolding, tower and eye, the key with its lasers and the door to the heart. The script creates them and sets their device positions as the glyphs and the kiosk are used; the tower's own animation is not written. Our name for the class.`)}

object o_tower
object o_scaffolding
object o_tower_eye
object o_door
object o_key_lasers
object o_key

def place_door():
    o_door.create()

def raise_scaffolding():
    o_scaffolding.create()
    o_scaffolding.set_device_position(1)
    o_tower_eye.create()

def raise_tower():
    o_tower.create()

def lower_scaffolding():
    o_scaffolding.set_device_position(0)

def place_key():
    o_key.create()
    o_key_lasers.create()

def open_door():
    o_door.set_device_position(1)

def remove_lasers():
    o_key_lasers.delete_object()
`;

// The squads of each bundle, in the order one run of the live capture shows them activate.
const BUNKER = ["sq_bunker_psion_a", "sq_bunker_psion_b"];
const CAT_HALL = [["sq_hall_goblin_a", "sq_hall_goblin_b", "sq_hall_goblin_c"], ["sq_hall_anchor_minotaur", "sq_hall_anchor_harpy"]];
const CAT_PIT = [["sq_pit_harpy_a", "sq_pit_harpy_b", "sq_pit_harpy_c"], ["sq_pit_cloud"]];
const CAT_FOYER = ["sq_foyer_minotaur_a", "sq_foyer_goblin_b", "sq_foyer_hobgoblin"];
const UPP_FIRST = ["sq_overlook_hobgoblin"];
const UPP_GULCH = [["sq_gulch_cyclops", "sq_cloud_gulch_cyclops"], ["sq_landing_harpy_a", "sq_landing_harpy_b", "sq_landing_harpy_c"], ["sq_gulch_goblin_a_a", "sq_gulch_goblin_a_b", "sq_cloud_gulch"], ["sq_gulch_goblin_b_a"]];
const UPP_PIT = [["sq_overlook_goblin", "sq_pit_goblin_a", "sq_pit_goblin_b"], ["sq_boss", "sq_cloud_boss"], ["sq_pit_goblin_c"]];
const UPP_STAIR = ["sq_stair_goblin", "sq_stair_hobgoblin_a", "sq_stair_hobgoblin_b"];
const UPP_BOTTOM = ["sq_bottom_minotaur", "sq_bottom_harpy_a", "sq_bottom_harpy_b"];
const FOYER = ["sq_foyer_goblin_a", "sq_foyer_goblin_b", "sq_foyer_hobgoblin"];
const GLYPH_A = ["sq_glyph_a_hobgoblin", "sq_glyph_a_goblin_a", "sq_glyph_a_goblin_b"];
const GLYPH_B = ["sq_glyph_b_harpy_a", "sq_glyph_b_harpy_b", "sq_glyph_b_harpy_c", "sq_glyph_b_harpy_d"];
const CENTER = [["sq_center_hydra"], ["sq_glyph_a_anchor", "sq_glyph_b_anchor"], ["sq_nexus_a", "sq_nexus_b"]];
const letters = "abcdefghi".split("");
const MINIONS = [
  letters.map((l) => `sq_minions_init_goblin_${l}`),
  ["sq_minions_init_hobgoblin_a", "sq_minions_init_hobgoblin_b", "sq_minions_init_hobgoblin_c", "sq_cloud_minions"],
  "abcdef".split("").map((l) => `sq_minions_a_harpy_${l}`),
  ["sq_minions_b_hobgoblin_a", "sq_minions_b_hobgoblin_b", "sq_minions_b_goblin_a", "sq_minions_b_goblin_b"],
  ["sq_minions_c_minotaur_a", "sq_minions_c_minotaur_b", "sq_minions_c_goblin_b", "sq_minions_c_goblin_a"],
];

export const spec = {
  world: W,
  phaseBundle: W,
  start: ["plains", "phase_plains"],
  pad: 30,
  extraClasses: [
    [`${W}_interact`, INTERACT_CLASS(W, "Used by the kiosk placement.")],
    [`${W}_cutscene`, CUTSCENE_CLASS(W).replace("es${world}${world}_cutscene.esu", "es\\" + W + "\\" + W + "_cutscene.esu")], // the shared class text names its own file with an unexpanded template; written out here
    [`${W}_heart`, HEART],
    [`${W}_door`, DOOR],
  ],
  encountersComment: `The encounters are the mission's own bundles, each in the file named for its bundle (the FNV-1 of the file name is the bundle's group id; the names were recovered by hashing candidates against the export's group ids, see the README). Which phase and objective a squad belongs to is ours; that one run of the live capture serves it, and in which order, is capture (see the README).`,
  rootComment: `The Black Garden (world ${W}; activity 204 and the activities that name the same world; the follow-on cinematic, A Hero's Return, activity 206, is a separate activity and not part of this script). The root starts nothing of its own: it declares the ten phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export; the start slice, the objective order and the slice sequence come from one run of the live capture (Xbox 360, build 51539) of this same world (provenance label capture); the places of the first phase (phase_plains), of the cinematic phase and of the last phase (phase_lowergarden_final) are inferred; the flow inside a phase is read from row names and is ours or inferred wherever it says so. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences, its cinematic playback and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: plains is slice set 144, cabal_checkpoint 24, valley 208, catacombs 32, uppergarden 200 and lowergarden 104 and 105 (one hash for both)). One run of the live capture (Xbox 360, build 51539; label capture) shows the party start in slice 144 and move 144, 8, 24, 208, 32, 200, 104, 105 and back to 104 (slice 8 and 24 are passed through; 105 is the cinematic's detour). A phase's region here is the slice its first objective is served in in that run. The capture is of one run: it gives the order and the slices, not timings, and no timing is taken from it.`,
  sliceNote: "# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants",
  phases: [
    {
      name: "phase_plains",
      region: "plains",
      short: "the start (inferred first)",
      comment: `the start, so once the party is ready the activity goes live here. Inferred: the phase row has no objective and no other row; it is placed first because the first objective of one run of the live capture (Xbox 360, build 51539) belongs to the next phase. The phase waits a short time.`,
      objectives: [],
      body: `${READY}
sleep(3)  # open value: ours`,
    },
    {
      name: "phase_valley",
      region: "plains",
      short: "goto the valley, kill, the gate",
      comment: `the valley. Three objectives in the order one run of the live capture shows them: goto (a volume with its own trigger; served in slice 144 and then 208), kill and the gate (a volume with its own trigger; both served in 208). The two psions of ${CHK} (served in that run on the entry to slice 24, which the party passes through during the goto) are placed as the goto starts, and the kill is done once they are dead (ours: the squads the kill counts are not written).`,
      objectives: ["sp_objective_goto", "sp_objective_kill", "sp_objective_gate"],
      encs: [CHK],
      body: `sp_objective_goto.announce()
${CHK}.begin_bunker()
sleep_until(sp_objective_goto.reached())
sp_objective_goto.finish()
sp_objective_kill.announce()
sleep_until(${CHK}.bunker_cleared())
sp_objective_kill.finish()
sp_objective_gate.announce()
sleep_until(sp_objective_gate.reached())
sp_objective_gate.finish()`,
    },
    {
      name: "phase_catacombs",
      region: "valley",
      short: "goto the catacombs",
      comment: `the way into the catacombs. One objective, goto (the trigger has no volume row and is bound to the phase's location row, catacombs): one run of the live capture shows it served in slices 208 and then 32.`,
      objectives: ["sp_objective_goto"],
      areas: { sp_objective_goto: "catacombs" },
      decls: [["location", "catacombs"]],
      body: `sp_objective_goto.announce()
sleep_until(sp_objective_goto.reached())
sp_objective_goto.finish()`,
    },
    {
      name: "phase_uppergarden",
      region: "catacombs",
      short: "the pit, kill the upper garden",
      comment: `the catacombs' pit and the upper garden. Two objectives in the order one run of the live capture shows them: the pit (a volume with its own trigger; served in slices 32 and then 200) and the kill (served in 200). The phase's start trigger (pt_start, volume tv_start) is waited on first (ours, read from the name). The catacombs squads of ${CAT} (served in that run on the entry to 32, in that order: the hall, the pit, the foyer) are placed as the pit starts, behind pt_hall, pt_pit and pt_foyer (read from the names, ours); the upper garden squads of ${UPP} (served in 200, in that order) are placed as the kill starts, behind pt_gulch, pt_pit, pt_stair and pt_bottom (ours), and the kill is done once they are dead (ours).`,
      objectives: ["sp_objective_pit", "sp_objective_kill"],
      trigs: ["pt_start"],
      encs: [CAT, UPP],
      body: `sleep_until(pt_start.is_triggered())
sp_objective_pit.announce()
${CAT}.begin_catacombs()
sleep_until(sp_objective_pit.reached())
sp_objective_pit.finish()
sp_objective_kill.announce()
${UPP}.begin_upper()
sleep_until(${UPP}.upper_cleared())
sp_objective_kill.finish()`,
    },
    {
      name: "phase_lowergarden",
      region: "uppergarden",
      short: "goto, glyphs, kiosk, the heart",
      comment: `the lower garden. Four objectives in the order one run of the live capture shows them: goto (a volume with its own trigger; served in slices 200 and then 104), the glyphs, the kiosk and the way to the heart (a volume with its own trigger; all served in 104). The foyer, glyph, centre and nexus squads of ${LOW} (served in that run on the entry to 104, in that order) are placed as the glyphs start, behind pt_foyer, pt_glyph_a, pt_glyph_b and pt_center (read from the names, ours); the glyphs are done once the glyph squads are dead (ours: the glyph placements' objects are not written). The kiosk's placement (sp_placement_kiosk, an object with its filter in ${LOW}) is placed as the kiosk starts and the objective is done once a player has used it (ours).`,
      objectives: ["sp_objective_goto", "sp_objective_glyphs", "sp_objective_kiosk", "sp_objective_heart_goto"],
      encs: [LOW],
      body: `sp_objective_goto.announce()
sleep_until(sp_objective_goto.reached())
sp_objective_goto.finish()
sp_objective_glyphs.announce()
${LOW}.begin_lower()
sleep_until(${LOW}.glyphs_cleared())
sp_objective_glyphs.finish()
sp_objective_kiosk.announce()
${LOW}.arm_kiosk()
sleep_until(${LOW}.kiosk_used())
sp_objective_kiosk.finish()
sp_objective_heart_goto.announce()
sleep_until(sp_objective_heart_goto.reached())
sleep_until(${LOW}.heart_door_opened())
sp_objective_heart_goto.finish()`,
    },
    {
      name: "phase_lowergarden_cinematic",
      region: "lowergarden",
      short: "the heart cinematic (inferred)",
      comment: `the cinematic. Inferred: one run of the live capture shows the party in slice 105, a slice of the same region as 104, after the way to the heart, and back in 104; this phase row holds the cutscene (sp_cinematic_bookend) and the heart prefab (sp_specops_heart) and no objective, so it is placed here. The cutscene plays and the phase ends when it is done (a player watching or skipping it). The waves of ${LOW} that run shows served in 105 (the goblins, the hobgoblins and the cloud, the harpies, the second hobgoblins and goblins, the minotaurs and goblins, in that order) are placed as the cutscene starts, each once the one before is dead (ours). The three heart squads of this phase's own prefab are placed when the cutscene is done (ours: that run shows both the phase's and the bundle's heart squads change and what relates them is not observed).`,
      objectives: [],
      instances: [[`${W}_cutscene`, "sp_cinematic_bookend"], [`${W}_heart`, "sp_specops_heart"]],
      encs: [LOW],
      body: `sp_cinematic_bookend.play()
${LOW}.begin_minions()
sleep_until(sp_cinematic_bookend.done())
sp_specops_heart.place_all()`,
    },
    {
      name: "phase_lowergarden_hopdown",
      region: "lowergarden",
      short: "kill (inferred activation)",
      comment: `the first of the three final kills. One objective, kill: one run of the live capture lists its row and never shows it active, so its place after the cinematic is inferred (ours). It is done once the waves of the cinematic are dead and the first heart minotaur (sq_bg_mino_a of ${LOW}) placed here is dead (ours; the three heart squads line up with the three kill objectives, which is read from the names).`,
      objectives: ["sp_objective_kill"],
      encs: [LOW],
      body: `sp_objective_kill.announce()
sleep_until(${LOW}.minions_cleared())
${LOW}.place_mino_a()
sleep_until(${LOW}.mino_a_dead())
sp_objective_kill.finish()`,
    },
    {
      name: "phase_lowergarden_darkness",
      region: "lowergarden",
      short: "kill (inferred activation)",
      comment: `the second final kill. One objective, kill: listed and never active in one run of the live capture, so its place is inferred (ours). The phase's boss trigger (pt_boss, volume tv_boss) is waited on first (ours, read from the name); the kill is done once the second heart minotaur (sq_bg_mino_b of ${LOW}) placed here is dead (ours).`,
      objectives: ["sp_objective_kill"],
      trigs: ["pt_boss"],
      encs: [LOW],
      body: `sp_objective_kill.announce()
sleep_until(pt_boss.is_triggered())
${LOW}.place_mino_b()
sleep_until(${LOW}.mino_b_dead())
sp_objective_kill.finish()`,
    },
    {
      name: "phase_lowergarden_climax",
      region: "lowergarden",
      short: "kill (inferred activation)",
      comment: `the third final kill. One objective, kill: listed and never active in one run of the live capture, so its place is inferred (ours). It is done once the third heart minotaur (sq_bg_mino_c of ${LOW}) placed here is dead (ours).`,
      objectives: ["sp_objective_kill"],
      encs: [LOW],
      body: `sp_objective_kill.announce()
${LOW}.place_mino_c()
sleep_until(${LOW}.mino_c_dead())
sp_objective_kill.finish()`,
    },
    {
      name: "phase_lowergarden_final",
      region: "lowergarden",
      short: "the end (inferred last)",
      outro: true,
      comment: `the end of the mission. Inferred: the phase row has no objective and no other row; it is placed last. The phase waits a short time and completes the activity. The lifetime then ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder). The follow-on cinematic, A Hero's Return (activity 206), is a separate activity and is not part of this script.`,
      objectives: [],
      body: `sleep(3)  # open value: ours
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: CHK,
      header: `The Cabal checkpoint's ambush: the bundle ${CHK} (slice set 24). Written: the two psion squads one run of the live capture shows activate on the entry to 24, and the bunker trigger (pt_bunker, behind tv_bunker; declared and not waited on). The road and bunker legionaries and the phalanx never changed in that run and are not placed; the dynamic objects, the monitor, the location and the globals are not written.`,
      body(e) {
        e.bools.push("bunker_done = false");
        e.trig("pt_bunker");
        return `def begin_bunker():
    sc_bunker_psions.wake()

script sc_bunker_psions():
    ${e.P(...BUNKER)}
    sleep_until(${e.D(...BUNKER)})
    bunker_done = true

def bunker_cleared():
    return bunker_done`;
      },
    },
    {
      bundle: CAT,
      header: `The catacombs: the bundle ${CAT} (slice set 32). Written: the squads one run of the live capture shows activate on the entry to 32, in that order (the hall's goblins and anchors, the pit's harpies and cloud, the foyer's minotaur, goblin and hobgoblin), and the four triggers (pt_hall, pt_pit, pt_foyer, pt_foyer_rear, each behind a volume; the hall, pit and foyer triggers start groups, read from the names, ours; pt_foyer_rear is declared and not waited on). Not written: the squads that never changed in that run (the pit minotaur, the first foyer goblin), the members, the announce sequence and the encounter utility rows.`,
      body(e) {
        e.trig("pt_hall", "pt_pit", "pt_foyer", "pt_foyer_rear");
        return `def begin_catacombs():
    sc_catacombs.wake()

# The squads in the order one run of the live capture shows them activate; the triggers are read from the names (ours).
script sc_catacombs():
    sleep_until(pt_hall.is_triggered())
    ${e.P(...CAT_HALL[0])}
    ${e.P(...CAT_HALL[1])}
    sleep_until(pt_pit.is_triggered())
    ${e.P(...CAT_PIT[0])}
    ${e.P(...CAT_PIT[1])}
    sleep_until(pt_foyer.is_triggered())
    ${e.P(...CAT_FOYER)}`;
      },
    },
    {
      bundle: UPP,
      header: `The upper garden: the bundle ${UPP} (slice set 200). Written: the squads one run of the live capture shows activate on the entry to 200, in that order (the overlook's hobgoblin; the gulch's cyclops, the landing's harpies and the gulch goblins; the overlook goblin and the pit's goblins; the boss with its cloud; the pit's last goblins; the stairs; the bottom), and the four triggers (pt_gulch, pt_pit, pt_stair, pt_bottom, each behind a volume; read from the names, ours). Written besides: the door to the lower garden (o_door_lowergarden), created shut as the upper garden begins and set to device position 1 1 s after the boss is dead (the 56578 reference script's value and timing). Not written: the squads that never changed in that run (the gulch minotaur, the pit hobgoblins), the members, the kill volumes and nav points.`,
      body(e) {
        e.bools.push("upper_done = false", "boss_placed = false", "pit_door_done = false");
        e.obj("o_door_lowergarden");
        e.trig("pt_gulch", "pt_pit", "pt_stair", "pt_bottom");
        const all = [...UPP_FIRST, ...UPP_GULCH.flat(), ...UPP_PIT.flat(), ...UPP_STAIR, ...UPP_BOTTOM];
        return `def begin_upper():
    o_door_lowergarden.create()
    sc_pit_door.wake()
    sc_upper.wake()

# the door to the lower garden opens 1 s after the boss is dead (the 56578 reference script's timing; it stands shut from the start)
script sc_pit_door():
    sleep_until(boss_placed)
    sleep_until(${e.D("sq_boss")})
    sleep(1)
    o_door_lowergarden.set_device_position(1)
    pit_door_done = true

# The squads in the order one run of the live capture shows them activate; the triggers are read from the names (ours).
script sc_upper():
    ${e.P(...UPP_FIRST)}
    sleep_until(pt_gulch.is_triggered())
${UPP_GULCH.map((s) => `    ${e.P(...s)}`).join("\n")}
    sleep_until(pt_pit.is_triggered())
${UPP_PIT.map((s, i) => `    ${e.P(...s)}${i === 1 ? "\n    boss_placed = true" : ""}`).join("\n")}
    sleep_until(pt_stair.is_triggered())
    ${e.P(...UPP_STAIR)}
    sleep_until(pt_bottom.is_triggered())
    ${e.P(...UPP_BOTTOM)}
    sleep_until(${e.D(...all)})
    upper_done = true

def upper_cleared():
    return upper_done and pit_door_done`;
      },
    },
    {
      bundle: LOW,
      header: `The lower garden: the bundle ${LOW} (slice sets 104 and 105). Written: the squads one run of the live capture shows activate, in that order (on the entry to 104 the foyer's goblins and hobgoblin and the two glyphs' squads; then the centre's hydra, the glyph anchors and the nexus squads; in 105 the five minion waves, and the three heart minotaurs of the heart prefab sp_specops_heart), the four triggers (pt_foyer, pt_glyph_a, pt_glyph_b, pt_center, each behind a volume; read from the names, ours) and the kiosk placement. Written besides (the 56578 reference script's values, order and timing; the trigger each waits on is ours where the reference's glyph or kiosk object is not written): the two control devices (o_device_control_east and _west) created at 0 and set to 1 as the glyphs are reached, the two ghost cages (created and set to 1, then deleted), the spire's scaffolding, eye and tower of the door prefab (sp_specops_door), the block (up once the hydra is dead, down when the kiosk is used), the kiosk's own positions (0.1, then 1), the key and its lasers and the door to the heart (position 1, 27 s after the lasers appear). Not written: the glyph placements' object arrays, the glyph objects, the monitor and kill volumes, the minion objectives, the nav points and the boss row of type 62.`,
      extraDecls: [`${W}_interact sp_placement_kiosk`, `${W}_heart sp_specops_heart`, `${W}_door sp_specops_door`],
      body(e) {
        e.bools.push("glyphs_done = false", "center_done = false", "minions_done = false", "center_placed = false", "block_up = false", "kiosk_seen = false", "heart_door_done = false");
        e.obj("o_block", "o_east_ghost_cage", "o_west_ghost_cage", "o_device_control_east", "o_device_control_west");
        e.trig("pt_foyer", "pt_glyph_a", "pt_glyph_b", "pt_center");
        const glyphs = [...GLYPH_A, ...GLYPH_B];
        const center = CENTER.flat();
        const waves = MINIONS.map((w) => `    ${e.F(...w)}`).join("\n");
        return `# the two control devices and the door to the heart stand shut from the start (the 56578 reference script's value, 0)
def begin_lower():
    o_device_control_east.create()
    o_device_control_east.set_device_position(0)
    o_device_control_west.create()
    o_device_control_west.set_device_position(0)
    sp_specops_door.place_door()
    sc_west_devices.wake()
    sc_east_devices.wake()
    sc_lower.wake()

# the west glyph's devices: the Ghost's cage appears 1 s after the party reaches the glyph (ours: the reference waits for the glyph placement, which
# is not written), the control goes to 1 4 s later, and 2 s after that the spire's scaffolding and eye appear and the cage goes to 1 (the 56578
# reference script's order and timing; its glyph objects are not written)
script sc_west_devices():
    sleep_until(pt_glyph_a.is_triggered())
    sleep(1)
    o_west_ghost_cage.create()
    sleep(4)
    o_device_control_west.set_device_position(1)
    sleep(2)
    sp_specops_door.raise_scaffolding()
    o_west_ghost_cage.set_device_position(1)
    sleep(1)
    o_west_ghost_cage.delete_object()

# the east glyph's devices, the same with the tower (the cage 1 s after the glyph is reached, the control 2 s later, the tower and the cage's position 2 s
# after that); once the hydra is dead and 3 s have passed the scaffolding goes to 0 and the block comes up for 1 s before it goes to 1 (the block is
# only raised while the kiosk has not been used, ours: it is cleared when the kiosk is used and must never stay up)
script sc_east_devices():
    sleep_until(pt_glyph_b.is_triggered())
    sleep(1)
    o_east_ghost_cage.create()
    sleep(2)
    o_device_control_east.set_device_position(1)
    sleep(2)
    sp_specops_door.raise_tower()
    o_east_ghost_cage.set_device_position(1)
    sleep(1)
    o_east_ghost_cage.delete_object()
    sleep_until(center_placed)
    sleep_until(${e.D("sq_center_hydra")})
    sleep(3)
    sp_specops_door.lower_scaffolding()
    if not kiosk_seen:
        block_up = true
        o_block.create()
        sleep(1)
        o_block.set_device_position(1)
        if kiosk_seen:
            o_block.set_device_position(0)

# the kiosk: 1 s after it is used its position is 0.1, 5 s later 1 and the block, if it is up, goes to 0; 3 s after that the key and its lasers
# appear, 27 s after them the door to the heart goes to 1 and 4 s later the lasers are gone (the 56578 reference script's values and timing; ours
# waits for the kiosk placement's use where the reference waits for the kiosk to be active)
script sc_kiosk_devices():
    sleep_until(sp_placement_kiosk.used())
    kiosk_seen = true
    sleep(1)
    sp_placement_kiosk._object.set_device_position(0.1)
    sleep(5)
    sp_placement_kiosk._object.set_device_position(1)
    if block_up:
        o_block.set_device_position(0)
        o_block.delete_object()
    sleep(3)
    sp_specops_door.place_key()
    sleep(27)
    sp_specops_door.open_door()
    heart_door_done = true
    sleep(4)
    sp_specops_door.remove_lasers()

# The squads in the order one run of the live capture shows them activate; the triggers are read from the names (ours).
script sc_lower():
    sleep_until(pt_foyer.is_triggered())
    ${e.P(...FOYER)}
    sleep_until(pt_glyph_a.is_triggered())
    ${e.P(...GLYPH_A)}
    sleep_until(pt_glyph_b.is_triggered())
    ${e.P(...GLYPH_B)}
    sleep_until(${e.D(...glyphs)})
    glyphs_done = true
    sleep_until(pt_center.is_triggered())
${CENTER.map((s) => `    ${e.P(...s)}`).join("\n")}
    center_placed = true
    sleep_until(${e.D(...center)})
    center_done = true

def glyphs_cleared():
    return glyphs_done

def arm_kiosk():
    sp_placement_kiosk.arm()
    sc_kiosk_devices.wake()

def kiosk_used():
    return sp_placement_kiosk.used()

def heart_door_opened():
    return heart_door_done

def begin_minions():
    sc_minions.wake()

# The waves in the order one run of the live capture shows them activate in slice 105; each is placed once the one before is dead (ours).
script sc_minions():
${waves}
    minions_done = true

def minions_cleared():
    return minions_done

def place_mino_a():
    sp_specops_heart.place_a()

def place_mino_b():
    sp_specops_heart.place_b()

def place_mino_c():
    sp_specops_heart.place_c()

def mino_a_dead():
    return sp_specops_heart.dead_a()

def mino_b_dead():
    return sp_specops_heart.dead_b()

def mino_c_dead():
    return sp_specops_heart.dead_c()`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("mars_m07.mjs")) console.log(JSON.stringify(build(spec)));

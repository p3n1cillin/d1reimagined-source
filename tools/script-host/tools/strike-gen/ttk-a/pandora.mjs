// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { loadWorld, Bundle, L, HDR, OUT, write, wrapComment } from "./lib.mjs";
const BS = String.fromCharCode(92);
import { esus, root, mission, encounter } from "./common.mjs";
const W = "strike_pandora";
const world = loadWorld(W);
esus(W);

const LIVE = `    sleep_until(c_player_script_utilities.all_players_are_ready())
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.active)
`;

write(`${OUT}/${W}/es/${W}/${W}_multi_interact.esu`, HDR + `#
# es\${BS}${W}\${BS}${W}_multi_interact.esu
#
` + wrapComment(`The tower's two-part interaction (rows pandora_tower_open_cell_phase.pf_multi_interact_tower._objects[0..1] and ._object_filters[0..3] in the phase bundle). Read from the names: two objects a player uses, four filters beside them. The script places both and counts the interaction as done once both have been used; the filters are declared and not used (which player may use which object is open). Our name for the class.`) + `
static_array<object, 2> _objects
static_array<object_filter, 4> _object_filters
interactable _use0
interactable _use1

def user_import():
    _use0.import_only_bind(_objects[0])
    _use1.import_only_bind(_objects[1])

def arm():
    _objects[0].create()
    _objects[1].create()
    _use0.enable_all_players()
    _use1.enable_all_players()

def used():
    if not _use0.is_active():
        return false
    return _use1.is_active()
`);

// ---- encounters
{ // block
  const B = new Bundle(world, 0x62f33e56);
  const first = B.sq("sq_initial_lower", "sq_initial_thrall0[12]");
  const door = B.sq("sq_rabbit", "sq_main_trooper");
  const soup = B.sq("sq_thrall_from_soup", "sq_shadow_thrall[12]");
  const second = B.sq("sq_troopers[12]", "sq_wizard[12]");
  const reinf = B.sq("sq_reinf_left", "sq_reinf_right", "sq_anchor_wizard", "sq_named_wizard", "sq_named_knight", "sq_lurkturret_left", "sq_lurkturret_right");
  for (const t of ["pt_open_door", "pt_spawn_thrall", "pt_second_spawn", "pt_reinforce"]) B.one(t);
  encounter(W, "enc_block_pandora", "0x62F33E56", `The block: the encounter of block_goto, in the bundle whose group id is 0x62f33e56 (slice set 0, region block; its name was not found, so the file name is ours and the bundle is written as its hash). The Hive thrall and trooper squads of the start, the door, the spawn, second-spawn and reinforce volumes. The squads whose names end in _taken (the Taken variants of the same ground) are not placed; the Hive ones are, which of the two the strike plays is open. Authored from the row names; the order of the squads and which squad answers which volume are ours. Not written: the thrall machines, the Taken mines, the blight polyp, the ammo crates and the fx object.`,
    B.decls().replace(/^/, "bool block_done = false\n"), `
def begin_block():
    sc_block.wake()

script sc_block():
    fight(${L(first)})
    sleep_until(pt_open_door.is_triggered())
    fight(${L(door)})
    sleep_until(pt_spawn_thrall.is_triggered())
    fight(${L(soup)})
    sleep_until(pt_second_spawn.is_triggered())
    fight(${L(second)})
    sleep_until(pt_reinforce.is_triggered())
    fight(${L(reinf)})
    block_done = true

def block_cleared():
    return block_done
`);
}
{ // tower
  const B = new Bundle(world, 0x36befb56);
  const intro = B.sq("sq_initial_fodder", "sq_left_shrieker", "sq_right_shrieker", "sq_sentinel[12]");
  const balc = B.sq("sq_balcony[12]", "sq_thrall[12]");
  const mid = B.sq("sq_left", "sq_right", "sq_left_wizard", "sq_right_wizard", "sq_cutter(_[123])?");
  const surge = B.sq("sq_(left|right)_surge_wizard0[12]");
  const terr = B.sq("sq_terrace_(left|right|anchor)", "sq_blight_(left|right)2?", "sq_lurkturret_(left|right)", "sq_suppressturret_left", "sq_surpressturret_right", "sq_suppress_(left|right)");
  const door = B.sq("sq_door_(guardian|enforcer|bouncer|shadow)");
  const clean1 = B.sq("sq_stormers_(weak|strong)", "sq_after_door_(fodder|enforcer|anchor|turret)");
  const sweep = B.sq("sq_sweeper[123]");
  for (const t of ["pt_players_advanced", "pt_back_platform"]) B.one(t);
  encounter(W, "enc_tower_pandora", "0x36BEFB56", `The tower: the encounter of tower_defeat_taken and tower_open_cell, in the bundle whose group id is 0x36befb56 (slice set 136, region tower; its name was not found, so the file name is ours). Hive fodder, shriekers, sentinels, the balconies, cutters, wizards and the terrace first; then the door guards, and after the door the stormers, the after-door squads and the sweepers. The Taken variants (names ending in _taken, and the blight prefabs' squads) are not placed. Authored from the row names; which squads answer which of the phases and their order are ours. Not written: the scanners' devices (scan_left, scan_right), the cutters' objects, the Taken mines, the blight and transmat prefabs, the door devices and the ammo crates.`,
    B.decls().replace(/^/, "bool taken_done = false\nbool door_done = false\nbool cleanup_done = false\n"), `
def begin_taken():
    sc_taken.wake()

script sc_taken():
    fight(${L(intro)})
    fight(${L(balc)})
    sleep_until(pt_players_advanced.is_triggered())
    fight(${L(mid)})
    fight(${L(surge)})
    fight(${L(terr)})
    taken_done = true

def taken_cleared():
    return taken_done

def begin_door():
    sc_door.wake()

script sc_door():
    fight(${L(door)})
    door_done = true

def door_cleared():
    return door_done

def begin_cleanup():
    sc_cleanup.wake()

script sc_cleanup():
    fight(${L(clean1)})
    sleep_until(pt_back_platform.is_triggered())
    fight(${L(sweep)})
    cleanup_done = true

def cleanup_cleared():
    return cleanup_done
`);
}
{ // cell
  const B = new Bundle(world, 0xc6b5b997);
  const g1 = B.sq("sq_fodder_(left|right)[123]", "sq_enforcers");
  const g2 = B.sq("sq_anchor_(left|right)", "sq_goalie_(left|right)", "sq_shrieker_always[123]", "sq_turret_(left|right)");
  const g3 = B.sq("sq_shrieker_(left|right)[1234]", "sq_named_knight", "sq_named_wizard");
  const br1 = B.sq("sq_bridge0[1234]");
  const br2 = B.sq("sq_blademaster[012]");
  const boss1 = B.sq("sq_adds[12]", "sq_inconcievable");
  const boss = B.sq("sq_boss");
  const boss2 = B.sq("sq_adds[3456]");
  for (const t of ["pt_guard_enter", "pt_guard_mid", "pt_guard_hall", "pt_bridge_center", "pt_far_platform"]) B.one(t);
  encounter(W, "enc_cell_pandora", "0xC6B5B997", `The cell: the encounter of cell_intro and cell_boss, in the bundle whose group id is 0xc6b5b997 (slice set 24, region cell; its name was not found, so the file name is ours). The guards in three rounds at the guard volumes, the bridge and the blademasters at the bridge volumes, then the boss with its adds. Authored from the row names (the bundle lists three objectives: obj_cell_pandora, obj_cell_initial and obj_cell_bridge; that the guards come first, the bridge next and the boss last is our reading of the volumes' names and of the phase names cell_intro and cell_boss); the squads of each round are ours. The boss squad has no actor row: it is waited on as a squad. Not written: the ammo squads, the crow advance volume, the quarantine and no-stand volumes, the slippery hop-on and the wave announcement sequence.`,
    B.decls().replace(/^/, "bool guard_done = false\nbool bridge_done = false\nbool boss_done = false\n"), `
def begin_guard():
    sc_guard.wake()

script sc_guard():
    sleep_until(pt_guard_enter.is_triggered())
    fight(${L(g1)})
    sleep_until(pt_guard_mid.is_triggered())
    fight(${L(g2)})
    sleep_until(pt_guard_hall.is_triggered())
    fight(${L(g3)})
    guard_done = true

def guard_cleared():
    return guard_done

def begin_bridge():
    sc_bridge.wake()

script sc_bridge():
    sleep_until(pt_bridge_center.is_triggered())
    fight(${L(br1)})
    sleep_until(pt_far_platform.is_triggered())
    fight(${L(br2)})
    bridge_done = true

def bridge_cleared():
    return bridge_done

def begin_boss():
    sc_boss.wake()

# The first adds, then the boss with the next ones; the last adds come when the boss is down.
script sc_boss():
    fight(${L(boss1)})
    place_group(${L([...boss, ...boss2.slice(0, 2)])})
    sleep_until(group_dead(${L(boss)}))
    fight(${L(boss2)})
    boss_done = true

def boss_dead():
    return boss_done
`);
}

// ---- phases
const PUBLIC = "0x7DB16DB9"; // the region hash of the public slice set 152 (its name was not found)
const phases = [
  ["pandora_block_goto_phase", PUBLIC],
  ["pandora_tower_goto_phase", "block"],
  ["pandora_tower_open_cell_phase", "tower"],
  ["pandora_tower_defeat_taken_phase", "tower"],
  ["pandora_cell_goto_phase", "tower"],
  ["pandora_cell_intro_phase", "cell"],
  ["pandora_cell_boss_phase", "cell"],
  ["pandora_cell_post_boss_phase", "cell"],
];
root(W, {
  bundle: "strike_pandora", title: "The Sunless Cell", activityNote: "activity 73 and the weekly and nightfall strike activities that name the same world",
  orderNote: "# Order, start and slices are capture (Xbox 360, build 51539, this same world; one run): the party starts in the public slice set 152 (name not found, so its region hash is written) and moves 152, 0 (block), 136 (tower), 24 (cell). The tower's open-the-cell phase comes before its defeat-the-Taken phase (earlier versions of this folder had them the other way round, from row names). A goto objective is active in the slice before its destination and is done by a trigger volume in the destination, so the three goto phases play in 152, 0 and 136; the other phases play in the slice their names carry.",
  start: [PUBLIC, "pandora_block_goto_phase"], phases,
  descs: ["to the block, the Hive at the start", "to the tower", "the two-part interaction, the door, the clean-up", "the tower's Hive, the objective's \"defeat\" part", "to the cell", "the guards and the bridge", "the pit and the boss", "the end of the strike"],
});
mission(W, 1, 8, phases[0][0], "to the block. Once the party is ready the activity goes live. The phase plays in the public slice set 152 and is done by a trigger volume on entering the block, slice set 0 (capture, Xbox 360, build 51539). The first objective's trigger has no volume row and is bound to the phase's location row (block); the squads of the start (enc_block_pandora, a bundle of slice set 0) are fought while it is shown, and the phase ends once they are dead and the party is at the block. Whether those squads are fought before the party leaves the public slice is open: the capture does not say.",
  `strike_pandora_goto_area pf_objective_block
location block
encounter_handle enc_block_pandora`, `
script main():
${LIVE}    pf_objective_block.announce()
    enc_block_pandora.begin_block()
    sleep_until(enc_block_pandora.block_cleared())
    sleep_until(pf_objective_block.reached())
    pf_objective_block.finish()
`, `
def user_import():
    pf_objective_block.bind_area(block)
`);
mission(W, 2, 8, phases[1][0], "to the tower. A goto whose trigger has no volume row: it is bound to the phase's location row (tower).",
  `strike_pandora_goto_area pf_goto_tower
location tower`, `
script main():
    pf_goto_tower.announce()
    sleep_until(pf_goto_tower.reached())
    pf_goto_tower.finish()
`, `
def user_import():
    pf_goto_tower.bind_area(tower)
`);
mission(W, 3, 8, phases[2][0], "open the cell, the first phase in the tower (capture, Xbox 360, build 51539: the objective seen going active first is pf_obj_open_door, then pf_obj_cleanup). The two-part interaction of the tower (pf_multi_interact_tower) opens the door (pf_obj_open_door, the door's guards are fought meanwhile); after it the after-door squads and the sweepers are the clean-up (pf_obj_cleanup).",
  `strike_pandora_multi_interact pf_multi_interact_tower
strike_pandora_objective pf_obj_open_door
strike_pandora_objective pf_obj_cleanup
encounter_handle enc_tower_pandora`, `
script main():
    pf_obj_open_door.announce()
    pf_multi_interact_tower.arm()
    enc_tower_pandora.begin_door()
    sleep_until(pf_multi_interact_tower.used())
    sleep_until(enc_tower_pandora.door_cleared())
    pf_obj_open_door.finish()
    pf_obj_cleanup.announce()
    enc_tower_pandora.begin_cleanup()
    sleep_until(enc_tower_pandora.cleanup_cleared())
    pf_obj_cleanup.finish()
`);
mission(W, 4, 8, phases[3][0], "the Hive of the tower (the objective's rows are named pf_obj_crypt_keepers). Its place after the opening of the cell is capture (Xbox 360, build 51539, this same world). The phase ends when the tower's first squads are dead.",
  `strike_pandora_objective pf_obj_crypt_keepers
encounter_handle enc_tower_pandora`, `
script main():
    pf_obj_crypt_keepers.announce()
    enc_tower_pandora.begin_taken()
    sleep_until(enc_tower_pandora.taken_cleared())
    pf_obj_crypt_keepers.finish()
`);
mission(W, 5, 8, phases[4][0], "to the cell. A goto whose trigger has no volume row: it is bound to the phase's location row (cell).",
  `strike_pandora_goto_area pf_goto_cell
location cell`, `
script main():
    pf_goto_cell.announce()
    sleep_until(pf_goto_cell.reached())
    pf_goto_cell.finish()
`, `
def user_import():
    pf_goto_cell.bind_area(cell)
`);
mission(W, 6, 8, phases[5][0], "the cell's guards and bridge. The objective is shown as the party goes in; the guards come in three rounds (enc_cell_pandora), the party walks the bridge (pt_bridge01), the bridge squads and the blademasters follow, and the phase ends at the boss pit (pt_enter_bosspit).",
  `strike_pandora_objective pf_generic_cell_intro
encounter_handle enc_cell_pandora
trigger_volume tv_enter_bosspit
player_trigger pt_enter_bosspit bind(tv_enter_bosspit)
trigger_volume tv_bridge01
player_trigger pt_bridge01 bind(tv_bridge01)`, `
script main():
    pf_generic_cell_intro.announce()
    enc_cell_pandora.begin_guard()
    sleep_until(enc_cell_pandora.guard_cleared())
    sleep_until(pt_bridge01.is_triggered())
    enc_cell_pandora.begin_bridge()
    sleep_until(enc_cell_pandora.bridge_cleared())
    sleep_until(pt_enter_bosspit.is_triggered())
    pf_generic_cell_intro.finish()
`);
mission(W, 7, 8, phases[6][0], "the pit and the boss. The first objective (pf_generic_pandora_boss) is the descent (pt_descended_into_pit01); the second (pf_generic_kill_watcher) is the boss itself and its adds. That the boss objective comes first and the kill-watcher one second is capture (Xbox 360, build 51539); that the first is the descent and the second the kill is our reading of the names. sv_spawn_override_cell_boss is a volume with no use here.",
  `strike_pandora_objective pf_generic_pandora_boss
strike_pandora_objective pf_generic_kill_watcher
encounter_handle enc_cell_pandora
trigger_volume tv_descended_into_pit01
player_trigger pt_descended_into_pit01 bind(tv_descended_into_pit01)`, `
script main():
    pf_generic_pandora_boss.announce()
    sleep_until(pt_descended_into_pit01.is_triggered())
    pf_generic_pandora_boss.finish()
    pf_generic_kill_watcher.announce()
    enc_cell_pandora.begin_boss()
    sleep_until(enc_cell_pandora.boss_dead())
    pf_generic_kill_watcher.finish()
`);
mission(W, 8, 8, phases[7][0], "the end of the strike. The phase row carries nothing but its utilities: when the boss is down the strike is complete and the lifetime ends the game after the results (30 follows the restored scripts' usage, unverified).",
  ``, `
script main():
    sleep(3)
    set_activity_complete()
`, "", true);

// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { loadWorld, Bundle, L, HDR, OUT, write, wrapComment } from "./lib.mjs";
import { esus, root, mission, encounter } from "./common.mjs";
const BS = String.fromCharCode(92);
const W = "strike_kingpin";
const world = loadWorld(W);
esus(W);
const LIVE = `    sleep_until(c_player_script_utilities.all_players_are_ready())
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.active)
`;
write(`${OUT}/${W}/es/${W}/${W}_beacon.esu`, HDR + `#
# es${BS}${W}${BS}${W}_beacon.esu
#
` + wrapComment(`The beacon of the wormway (rows scan_wormway_phase.pf_fotc_turret.o_beacon, .o_interact_zone and .o_turret in the phase bundle). The three objects are placed; the interaction is an interactable bound to the interact zone and counts as done once a player has used it. Which of the three objects the players use is our reading of the names. Our name for the class.`) + `
object o_beacon
object o_interact_zone
object o_turret
interactable _use

def user_import():
    _use.import_only_bind(o_interact_zone)

def arm():
    o_beacon.create()
    o_interact_zone.create()
    o_turret.create()
    _use.enable_all_players()

def used():
    return _use.is_active()
`);

{ // lower citadel
  const B = new Bundle(world, 0x6795a4ee);
  const landing = B.sq("sq_landing");
  const t1 = B.sq("sq_taken.[01].");
  const t2 = B.sq("sq_taken.[23].");
  B.one("pt_lc_enter");
  encounter(W, "strike_kingpin_lowercitadel", `"strike_kingpin_lowercitadel"`, `The lower citadel: the encounter of goto_lowercitadel, in the bundle strike_kingpin_lowercitadel (group id 0x6795a4ee, slice set 40, region lowercitadel). The Taken landing squad and the four Taken squads, at the volume the party enters by (pt_lc_enter). The bundle holds a Hive twin of the squads (sq_hive, sq_hive_landing) and a second objective for it (obj_hive_lowercitadel): only the Taken ones are placed, which of the two the strike plays is open. Authored from the row names; the order of the squads is ours. Not written: the two Fallen dropship prefabs (their pilots and objectives), the five blight prefabs, the Taken effect object and the kill volumes.`,
    B.decls().replace(/^/, "bool fight_done = false\n"), `
def begin_fight():
    sc_fight.wake()

script sc_fight():
    sleep_until(pt_lc_enter.is_triggered())
    fight(${L(landing)})
    fight(${L(t1)})
    fight(${L(t2)})
    fight_done = true

def fight_cleared():
    return fight_done
`);
}
{ // wisdom
  const B = new Bundle(world, 0xfd4a8ee2);
  const entrance = B.sq("sq_entrance_anchor", "sq_entrance_shadow_thrall", "sq_entrance_side.[01].", "sq_entrance_forward.[01].");
  const center = B.sq("sq_center", "sq_center_door", "sq_accelerator.[01].", "sq_sneaky_sniper.[01].", "sq_ramp.[01].");
  const reactor = B.sq("sq_reactor_revenant", "sq_reactor_ripper", "sq_reactor_necromancer.[01].", "sq_reactor_shadow_thrall.[01].");
  for (const t of ["pt_enter", "pt_center", "pt_center_reactor"]) B.one(t);
  encounter(W, "strike_kingpin_wisdom", `"strike_kingpin_wisdom"`, `The Hall of Wisdom: the encounter of goto_wisdom, in the bundle strike_kingpin_wisdom (group id 0xfd4a8ee2, slice set 104, region wisdom). The entrance squads at the entrance volume (pt_enter), the centre, accelerator, sniper and ramp squads at the centre volume (pt_center), and the reactor squads at the reactor volume (pt_center_reactor). Only the Taken squads are placed; the bundle holds a Hive twin of each (sq_reactor_hive_*, sq_entrance_hive_*, sq_hive_center and so on) and a second objective for it (obj_hive_wisdom), which of the two the strike plays is open. Authored from the row names; the order of the squads is ours. Not written: the twenty-four blight polyp prefabs, the accelerator monitor and volume (pm_accelerator, tv_accelerator), the kill volumes and the Taken effect object.`,
    B.decls().replace(/^/, "bool fight_done = false\n"), `
def begin_fight():
    sc_fight.wake()

script sc_fight():
    sleep_until(pt_enter.is_triggered())
    fight(${L(entrance)})
    sleep_until(pt_center.is_triggered())
    fight(${L(center)})
    sleep_until(pt_center_reactor.is_triggered())
    fight(${L(reactor)})
    fight_done = true

def fight_cleared():
    return fight_done
`);
}
{ // wormway
  const B = new Bundle(world, 0xa773c623);
  const floor = B.sq("sq_thrall.[0-5].");
  const floor2 = B.sq("sq_floor_thrall.[0-7].");
  const ceil = B.sq("sq_ceiling_thrall.[0-7].");
  const scan1 = B.sq("sq_exploders.[01].", "sq_door_ogre");
  const scan2 = B.sq("sq_upper_anchor.[0-5].");
  const scan3 = B.sq("sq_shrieker[0-3]");
  const cab1 = B.sq("sq_cabal_init_drop", "sq_cabal_phalanx_drop");
  const cab2 = B.sq("sq_cabal_phalanx", "sq_cabal_gladiators");
  const cab3 = B.sq("sq_cabal_upper.[0-3].", "sq_cabal_floor.[01].", "sq_cabal_psions.[01].");
  const goliath = B.sq("sq_goliath");
  const tank = B.pick(2, "sq_goliath__tank")[0];
  const harv = B.sq("sq_harvester", "sq_harvester_tank");
  const boss = B.sq("sq_boss");
  const knight = B.pick(2, "sq_boss__knight")[0];
  B.one("pt_boss_intro");
  encounter(W, "strike_kingpin_wormway", `"strike_kingpin_wormway"`, `The wormway: the encounter of scan_wormway and locked_wormway, in the bundle strike_kingpin_wormway (group id 0xa773c623, slice set 112, region wormway). The thrall waves (the six thralls, the eight floor thralls and eight ceiling thralls), the exploders and the door ogre, the six upper anchors and the four shriekers, the Cabal drop, phalanx and gladiator squads with the upper, floor and psion squads, the goliath tank and the two harvesters, and the knight boss at the boss volume (pt_boss_intro). The objectives of the bundle are obj_wormway, obj_cabal and obj_taken, which are the phases' first three rounds here; which squad answers which objective, and putting the boss in the locked_wormway phase, are ours. Not written: the cheese guards (sq_harvester_cheese, sq_cabal_cheese, sq_cheese_gladiator, which read as protection against skipping the fight), the eight Taken polyp squads and the blight prefabs, the floor and ceiling thrall spawn machines, the cabal turret and doodad prefabs, the locks and keys, the monitors and the kill volume.`,
    B.decls().replace(/^/, "bool floor_done = false\nbool scan_done = false\nbool cabal_done = false\nbool goliath_done = false\nbool boss_done = false\n"), `
def begin_floor():
    sc_floor.wake()

script sc_floor():
    fight(${L(floor)})
    fight(${L(floor2)})
    fight(${L(ceil)})
    floor_done = true

def floor_cleared():
    return floor_done

def begin_scan():
    sc_scan.wake()

script sc_scan():
    fight(${L(scan1)})
    fight(${L(scan2)})
    fight(${L(scan3)})
    scan_done = true

def scan_cleared():
    return scan_done

def begin_cabal():
    sc_cabal.wake()

script sc_cabal():
    fight(${L(cab1)})
    fight(${L(cab2)})
    fight(${L(cab3)})
    cabal_done = true

def cabal_cleared():
    return cabal_done

def begin_goliath():
    sc_goliath.wake()

script sc_goliath():
    place_group(${L(goliath)})
    place_group(${L(harv)})
    wait_fall(${tank})
    sleep_until(group_dead(${L(harv)}))
    goliath_done = true

def goliath_dead():
    return goliath_done

def begin_boss():
    sc_boss.wake()

script sc_boss():
    sleep_until(pt_boss_intro.is_triggered())
    place_group(${L(boss)})
    wait_fall(${knight})
    boss_done = true

def boss_dead():
    return boss_done
`, { waitFall: true });
}
{ // reactor
  const B = new Bundle(world, 0x41a5545b);
  const o1 = B.sq("sq_outer_beast.[0-2].");
  const o2 = B.sq("sq_outer_ring.[0-2].");
  const o3 = B.sq("sq_outer_troll.[0-5].");
  const worship = B.sq("sq_worshipers");
  const skivers = B.sq("sq_boss_skivers");
  const boss = B.sq("sq_kingpin_boss");
  const knight = B.pick(2, "sq_kingpin_boss__knight")[0];
  B.one("pt_enter_bubble");
  encounter(W, "strike_kingpin_reactor", `"strike_kingpin_reactor"`, `The reactor: the encounter of outer_reactor and boss_reactor, in the bundle strike_kingpin_reactor (group id 0x41a5545b, slice set 72, region reactor). The outer beasts and rings at the bubble volume (pt_enter_bubble) and the trolls after them (the goop trigger pt_outer_goop has no volume row and is not used), the worshipers, the boss's skivers and the boss (sq_kingpin_boss, with its knight actor). Authored from the row names (the bundle's objectives are obj_reactor and the miasma prefab's obj_blights); which squads belong to the destroy-the-blight objective and which to the boss is ours. Not written: the miasma prefab (about a hundred rows: its squads, its blight floors, fences and status volumes), the initial and outer blight prefabs, the six capacitor monitors and volumes, the encounter starter, the ammo crates, the kill volumes and the Taken effect object.`,
    B.decls().replace(/^/, "bool outer_done = false\nbool blight_done = false\nbool boss_done = false\n"), `
def begin_outer():
    sc_outer.wake()

script sc_outer():
    sleep_until(pt_enter_bubble.is_triggered())
    fight(${L(o1)})
    fight(${L(o2)})
    fight(${L(o3)})
    outer_done = true

def outer_cleared():
    return outer_done

def begin_blight():
    sc_blight.wake()

script sc_blight():
    fight(${L(worship)})
    blight_done = true

def blight_cleared():
    return blight_done

def begin_boss():
    sc_boss.wake()

script sc_boss():
    fight(${L(skivers)})
    place_group(${L(boss)})
    wait_fall(${knight})
    boss_done = true

def boss_dead():
    return boss_done
`, { waitFall: true });
}

const phases = [
  ["locked_wormway_phase", "wormway"],
  ["scan_wormway_phase", "wormway"],
  ["goto_lowercitadel_phase", "lowercitadel"],
  ["goto_wisdom_phase", "wisdom"],
  ["goto_reactor_phase", "reactor"],
  ["outer_reactor_phase", "reactor"],
  ["boss_reactor_phase", "reactor"],
  ["end_reactor_phase", "reactor"],
];
root(W, {
  bundle: "strike_kingpin", title: "Blighted Chalice", activityNote: "activity 87 and the strike activities that name the same world",
  orderNote: "# The order, the start and the slices are capture (Xbox 360, build 51539, this same world; one run), except the order of the two wormway phases: the party starts in the wormway (slice set 112, a private slice set with no public host) and moves 112, 40 (lowercitadel), 104 (wisdom), 72 (reactor); slice set 24, the launch tubes, is not visited. Earlier versions of this folder started in the launch tubes with the wormway in the middle, from row names. In the wormway the only objective seen going active is pf_obj_goto_wormway_exit (locked_wormway_phase), so that phase is placed first and scan_wormway_phase second: that order is inferred, the capture does not settle it. Each phase plays in the slice its capture shows it in.",
  start: ["wormway", phases[0][0]], phases,
  descs: ["the wormway's boss, to its exit", "the wormway's beacon and its three fights", "to the lower citadel, the Taken there", "to the Hall of Wisdom, the Taken there", "to the reactor", "the outer reactor", "the blight and the boss", "the end of the strike"],
});
mission(W, 1, 8, phases[0][0], "the wormway's exit, the first phase: once the party is ready the activity goes live. The objective (pf_obj_goto_wormway_exit) is the only wormway objective the capture (Xbox 360, build 51539) shows going active, and the first thing seen; it ends in its volume; the knight of the bundle's boss volume (pt_boss_intro) is fought first. That the boss belongs here and not to the scan phase is our reading, and with this phase first the fights of the two wormway phases are in an order of ours that nothing confirms.",
  `strike_kingpin_goto pf_obj_goto_wormway_exit
encounter_handle strike_kingpin_wormway`, `
script main():
${LIVE}    pf_obj_goto_wormway_exit.announce()
    strike_kingpin_wormway.begin_boss()
    sleep_until(strike_kingpin_wormway.boss_dead())
    sleep_until(pf_obj_goto_wormway_exit.reached())
    pf_obj_goto_wormway_exit.finish()
`);
mission(W, 2, 8, phases[1][0], "the wormway, after the exit phase (inferred, see the root). Four objectives in the order the rows name them: the beacon (pf_beacon_interact, an interaction with the phase's beacon prefab while the thralls come), the scan (pf_obj_scan), the Cabal (pf_obj_cabal) and the goliath (pf_obj_destroy_goliath). What each asks is our reading of its name; ap_plant_beacon is the phase's one nav point and is not used.",
  `strike_kingpin_objective pf_beacon_interact
strike_kingpin_objective pf_obj_scan
strike_kingpin_objective pf_obj_cabal
strike_kingpin_objective pf_obj_destroy_goliath
strike_kingpin_beacon pf_fotc_turret
encounter_handle strike_kingpin_wormway`, `
script main():
    pf_beacon_interact.announce()
    strike_kingpin_wormway.begin_floor()
    pf_fotc_turret.arm()
    sleep_until(pf_fotc_turret.used())
    sleep_until(strike_kingpin_wormway.floor_cleared())
    pf_beacon_interact.finish()
    pf_obj_scan.announce()
    strike_kingpin_wormway.begin_scan()
    sleep_until(strike_kingpin_wormway.scan_cleared())
    pf_obj_scan.finish()
    pf_obj_cabal.announce()
    strike_kingpin_wormway.begin_cabal()
    sleep_until(strike_kingpin_wormway.cabal_cleared())
    pf_obj_cabal.finish()
    pf_obj_destroy_goliath.announce()
    strike_kingpin_wormway.begin_goliath()
    sleep_until(strike_kingpin_wormway.goliath_dead())
    pf_obj_destroy_goliath.finish()
`);
mission(W, 3, 8, phases[2][0], "to the lower citadel. The first objective's trigger has no volume row and is bound to the phase's location row (lowercitadel); the second (pf_obj_fight_taken) is the fight with the Taken (enc: strike_kingpin_lowercitadel) and ends in its volume. The phase plays in slice set 40 (capture, Xbox 360, build 51539).",
  `strike_kingpin_goto_area pf_obj_goto_lowercitadel
strike_kingpin_goto pf_obj_fight_taken
location lowercitadel
encounter_handle strike_kingpin_lowercitadel`, `
script main():
    pf_obj_goto_lowercitadel.announce()
    sleep_until(pf_obj_goto_lowercitadel.reached())
    pf_obj_goto_lowercitadel.finish()
    pf_obj_fight_taken.announce()
    strike_kingpin_lowercitadel.begin_fight()
    sleep_until(strike_kingpin_lowercitadel.fight_cleared())
    sleep_until(pf_obj_fight_taken.reached())
    pf_obj_fight_taken.finish()
`, `
def user_import():
    pf_obj_goto_lowercitadel.bind_area(lowercitadel)
`);
mission(W, 4, 8, phases[3][0], "to the Hall of Wisdom. The first objective's trigger has no volume row and is bound to the phase's location row (wisdom); the second (pf_obj_fight_taken) is the fight (strike_kingpin_wisdom) and ends in its volume.",
  `strike_kingpin_goto_area pf_obj_goto_wisdom
strike_kingpin_goto pf_obj_fight_taken
location wisdom
encounter_handle strike_kingpin_wisdom`, `
script main():
    pf_obj_goto_wisdom.announce()
    sleep_until(pf_obj_goto_wisdom.reached())
    pf_obj_goto_wisdom.finish()
    pf_obj_fight_taken.announce()
    strike_kingpin_wisdom.begin_fight()
    sleep_until(strike_kingpin_wisdom.fight_cleared())
    sleep_until(pf_obj_fight_taken.reached())
    pf_obj_fight_taken.finish()
`, `
def user_import():
    pf_obj_goto_wisdom.bind_area(wisdom)
`);
mission(W, 5, 8, phases[4][0], "to the reactor. The objective's trigger has no volume row and is bound to the phase's location row (reactor).",
  `strike_kingpin_goto_area pf_obj_goto_reactor
location reactor`, `
script main():
    pf_obj_goto_reactor.announce()
    sleep_until(pf_obj_goto_reactor.reached())
    pf_obj_goto_reactor.finish()
`, `
def user_import():
    pf_obj_goto_reactor.bind_area(reactor)
`);
mission(W, 6, 8, phases[5][0], "the outer reactor. The objective ends in its volume (the way to the boss); the outer squads (strike_kingpin_reactor) are fought first.",
  `strike_kingpin_goto pf_obj_goto_boss
encounter_handle strike_kingpin_reactor`, `
script main():
    pf_obj_goto_boss.announce()
    strike_kingpin_reactor.begin_outer()
    sleep_until(strike_kingpin_reactor.outer_cleared())
    sleep_until(pf_obj_goto_boss.reached())
    pf_obj_goto_boss.finish()
`);
mission(W, 7, 8, phases[6][0], "the blight and the boss. The first objective (pf_destroy_blight) holds the worshipers, the second (pf_kill_boss) the boss and his skivers. What the first asks beyond the squads (the miasma prefab, the capacitors) is not written.",
  `strike_kingpin_objective pf_destroy_blight
strike_kingpin_objective pf_kill_boss
encounter_handle strike_kingpin_reactor`, `
script main():
    pf_destroy_blight.announce()
    strike_kingpin_reactor.begin_blight()
    sleep_until(strike_kingpin_reactor.blight_cleared())
    pf_destroy_blight.finish()
    pf_kill_boss.announce()
    strike_kingpin_reactor.begin_boss()
    sleep_until(strike_kingpin_reactor.boss_dead())
    pf_kill_boss.finish()
`);
mission(W, 8, 8, phases[7][0], "the end of the strike. The phase row carries nothing but its utilities: when the boss is down the strike is complete and the lifetime ends the game after the results (30 follows the restored scripts' usage, unverified).",
  ``, `
script main():
    sleep(3)
    set_activity_complete()
`, "", true);

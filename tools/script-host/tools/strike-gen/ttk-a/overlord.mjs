// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { loadWorld, Bundle, L, HDR, OUT, write, wrapComment } from "./lib.mjs";
import { esus, root, mission, encounter } from "./common.mjs";
const BS = String.fromCharCode(92);
const W = "strike_overlord";
const world = loadWorld(W);
esus(W);
const LIVE = `    sleep_until(c_player_script_utilities.all_players_are_ready())
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.active)
`;
write(`${OUT}/${W}/es/${W}/${W}_placement.esu`, HDR + `#
# es${BS}${W}${BS}${W}_placement.esu
#
` + wrapComment(`The interaction that opens the boss fight (rows overlord_crux_boss_phase.pf_interact_boss_placement._object and ._object_filter in the phase bundle). The object is an interactable bound to the object row, usable by the players holding an activity flag the class raises when it arms (the filter lets those players use it), and used once a player has used it. Our name for the class.`) + `
object _object
object_filter _object_filter
activity_flag _activity_flag
interactable _use

def user_import():
    _use.import_only_bind(_object)
    _activity_flag.import_only_bind("${W}_interact")
    _activity_flag.import_only_bind(_object.import_identifier())

def arm():
    _object.create()
    _object_filter.add_players_with_activity_flag(_activity_flag)
    _use.set_enabled_player_filter(_object_filter)
    _activity_flag.activate()

def disarm():
    _activity_flag.clear()

def used():
    return _use.is_active()
`);

{ // hold
  const B = new Bundle(world, 0xeff1b0c8);
  const bay = B.sq("engine_bay_squad[123]");
  const hall = B.sq("hall_high_squad1", "hall_low_squad[12]");
  const line = B.sq("sq_firing_line[1234]");
  const guard = B.sq("sq_tank_(frontguard|sentries)");
  const back = B.sq("sq_tank_backguard", "sq_named_(gladiator|centurion)");
  const adds1 = B.sq("sq_tank_adds1[abc]");
  const adds2 = B.sq("sq_tank_adds2[abc]");
  const adds3 = B.sq("sq_tank_adds3[abc]");
  const tank = B.sq("sq_tank");
  const tankMember = B.pick(2, "sq_tank__tank")[0];
  B.one("pt_anchor_back");
  encounter(W, "enc_hold_overlord", "0xEFF1B0C8", `The hold: the encounter of hold_goto, hold_door and hold_tank, in the bundle whose group id is 0xeff1b0c8 (slice set 96, region hold; its name was not found, so the file name is ours and the bundle is written as its hash). The engine bay squads, the hall squads and the firing line, then the tank with its guards, its three rounds of adds and the two named squads. The Taken variants (names ending in _taken) and the Taken turrets and goto-deck squads are not placed. Authored from the row names (the bundle's objectives are objective_overlord_hold, _door_to_tank and _goto_deck, in this order); the order of the squads is ours. Not written: the vents, the mines, the ammo crates, the fx objects and the volumes pt_deck and tv_deck (the walk to the deck is the deck phase's own).`,
    B.decls().replace(/^/, "bool bay_done = false\nbool hall_done = false\nbool tank_done = false\n"), `
def begin_bay():
    sc_bay.wake()

script sc_bay():
    fight(${L(bay)})
    bay_done = true

def bay_cleared():
    return bay_done

def begin_hall():
    sc_hall.wake()

script sc_hall():
    fight(${L(hall)})
    fight(${L(line)})
    hall_done = true

def hall_cleared():
    return hall_done

def begin_tank():
    sc_tank.wake()

# The tank's guards first; the rear guard and the named squads when the party is at the back
# (pt_anchor_back); the tank comes with its adds in three rounds.
script sc_tank():
    fight(${L(guard)})
    sleep_until(pt_anchor_back.is_triggered())
    fight(${L(back)})
    place_group(${L(tank)})
    fight(${L(adds1)})
    fight(${L(adds2)})
    fight(${L(adds3)})
    wait_fall(${tankMember})
    tank_done = true

def tank_dead():
    return tank_done
`, { waitFall: true });
}
{ // deck
  const B = new Bundle(world, 0xce021118);
  const perf = B.sq("sq_performance0[123]");
  const guards = B.sq("sq_anchor", "sq_named_centurion", "sq_guard0[12]");
  const fodder = B.sq("sq_fodder0[12]", "sq_rabbit", "sq_named_wizard");
  const rush = B.sq("sq_rush");
  B.one("pt_lockdown");
  encounter(W, "enc_deck_overlord", "0xCE021118", `The deck: the encounter of deck_goto, in the bundle whose group id is 0xce021118 (slice set 88, region deck; its name was not found, so the file name is ours). The performance squads, the guards, the fodder and the rush at the lockdown volume (pt_lockdown). The Taken variants (names ending in _taken) and the Taken turrets are not placed. Authored from the row names (the bundle's objectives are obj_deck_performance and obj_deck_battle, in this order); the order of the squads is ours. Not written: the retreat and hull volumes (pt_retreat01, pt_retreat02, pt_enter_hull, pt_enter_crux), the mines, the dynamic objects, the racial loot and the ammo crates.`,
    B.decls().replace(/^/, "bool deck_done = false\n"), `
def begin_deck():
    sc_deck.wake()

script sc_deck():
    fight(${L(perf)})
    fight(${L(guards)})
    fight(${L(fodder)})
    sleep_until(pt_lockdown.is_triggered())
    fight(${L(rush)})
    deck_done = true

def deck_cleared():
    return deck_done
`);
}
{ // crux
  const B = new Bundle(world, 0xfe74a4d7);
  const w1 = B.sq("sq_psions0[12]", "sq_phalanx01", "sq_enforcers_lite0[12]");
  const w2 = B.sq("sq_legionary0[12]", "sq_centurion01", "sq_enforcers_heavy0[12]");
  const w3 = B.sq("sq_mixed0[123]", "sq_enforcers_anchor0[12]");
  const bosses = B.sq("sq_boss_mortar", "sq_boss_melee");
  const members = B.pick(2, "sq_boss_mortar__boss_mortar", "sq_boss_melee__boss_melee");
  B.one("pt_crux_start");
  const ctl = B.obj("o_device_control_[1-6]");
  const decl = B.decls().replace(/^/, "bool bosses_done = false\n") + ctl.map((_, i) => `interactable _control${i + 1}`).join("\n") + "\n";
  encounter(W, "enc_crux_overlord", "0xFE74A4D7", `The crux: the encounter of crux_boss, in the bundle whose group id is 0xfe74a4d7 (slice set 80, region crux; its name was not found, so the file name is ours). Three rounds of Cabal at the arena's start volume (pt_crux_start), then the two bosses (sq_boss_mortar and sq_boss_melee, each with its actor), and the six device controls the party uses to disable the turrets (o_device_control_1 to 6, each an object with an interactable bound to it). That the controls are the turrets' (the phase's objective is pf_disable_turrets) is our reading of the names. Authored from the row names; the order of the squads is ours. Not written: the central pillar and the generator, the ammo squads and crates, the boss machines and safeguards, the slippery and ultra-health hop-ons, the scan ghost.`,
    decl, `
def user_import():
${ctl.map((n, i) => `    _control${i + 1}.import_only_bind(${n})`).join("\n")}

def begin_bosses():
    sc_bosses.wake()

script sc_bosses():
    sleep_until(pt_crux_start.is_triggered())
    fight(${L(w1)})
    fight(${L(w2)})
    fight(${L(w3)})
    place_group(${L(bosses)})
    wait_fall(${members[0]})
    wait_fall(${members[1]})
    bosses_done = true

def bosses_dead():
    return bosses_done

def arm_controls():
${ctl.map((n, i) => `    ${n}.create()\n    _control${i + 1}.enable_all_players()`).join("\n")}

def controls_used():
${ctl.map((_, i) => `    if not _control${i + 1}.is_active():\n        return false`).join("\n")}
    return true
`, { waitFall: true });
}

const PUBLIC = "0x7DB16DB9"; // the region hash of the public slice set 152 (its name was not found)
const phases = [
  ["overlord_hold_goto_phase", PUBLIC],
  ["overlord_hold_door_phase", "hold"],
  ["overlord_hold_tank_phase", "hold"],
  ["overlord_deck_goto_phase", "hold"],
  ["overlord_crux_goto_phase", "deck"],
  ["overlord_crux_boss_phase", "crux"],
  ["overlord_crux_post_boss_phase", "crux"],
];
root(W, {
  bundle: "strike_overlord", title: "Shield Brothers", activityNote: "activity 74 and the weekly and nightfall strike activities that name the same world",
  orderNote: "# The order, the start and the slices are capture (Xbox 360, build 51539, this same world; one run): the party starts in the public slice set 152 (name not found, so its region hash is written; slice set 0, block, is never visited) and moves 152, 96 (hold), 88 (deck), 80 (crux). A goto objective is active in the slice before its destination and is done by a trigger volume in the destination, so the hold goto plays in 152 (done on entering 96), the deck goto in 96 and the crux goto in 88 (done in 80); the other phases play in the slice their names carry.",
  start: [PUBLIC, phases[0][0]], phases,
  descs: ["to the hold, the engine bay", "the door of the hold, the hall", "the tank", "to the deck, the performance and the battle", "to the crux", "the boss interaction and the two bosses, the turrets", "the end of the strike"],
});
mission(W, 1, 7, phases[0][0], "to the hold. Once the party is ready the activity goes live. The objective's trigger has no volume row and is bound to the phase's location row (hold); the engine bay squads (enc_hold_overlord) are fought while it is shown. The phase plays in the public slice set 152 and ends on entering the hold, slice set 96 (capture, Xbox 360, build 51539); slice set 0, the block, is never visited.",
  `strike_overlord_goto_area pf_enter_hold
location hold
encounter_handle enc_hold_overlord`, `
script main():
${LIVE}    pf_enter_hold.announce()
    enc_hold_overlord.begin_bay()
    sleep_until(enc_hold_overlord.bay_cleared())
    sleep_until(pf_enter_hold.reached())
    pf_enter_hold.finish()
`, `
def user_import():
    pf_enter_hold.bind_area(hold)
`);
mission(W, 2, 7, phases[1][0], "the door of the hold. The objective ends in its volume; the hall squads and the firing line (enc_hold_overlord) are fought first.",
  `strike_overlord_goto pf_hold_door
encounter_handle enc_hold_overlord`, `
script main():
    pf_hold_door.announce()
    enc_hold_overlord.begin_hall()
    sleep_until(enc_hold_overlord.hall_cleared())
    sleep_until(pf_hold_door.reached())
    pf_hold_door.finish()
`);
mission(W, 3, 7, phases[2][0], "the tank. The objective is announced and the tank's guards come when the party reaches the tank's volume (pt_tank); the phase ends when the tank is down. sv_spawn_override_hold_tank is a volume with no use here.",
  `strike_overlord_objective pf_destroy_tank
encounter_handle enc_hold_overlord
trigger_volume tv_tank
player_trigger pt_tank bind(tv_tank)`, `
script main():
    pf_destroy_tank.announce()
    sleep_until(pt_tank.is_triggered())
    enc_hold_overlord.begin_tank()
    sleep_until(enc_hold_overlord.tank_dead())
    pf_destroy_tank.finish()
`);
mission(W, 4, 7, phases[3][0], "to the deck. The objective's trigger has no volume row and is bound to the phase's location row (deck); the deck's squads (enc_deck_overlord) are fought while it is shown.",
  `strike_overlord_goto_area pf_enter_deck
location deck
encounter_handle enc_deck_overlord`, `
script main():
    pf_enter_deck.announce()
    enc_deck_overlord.begin_deck()
    sleep_until(enc_deck_overlord.deck_cleared())
    sleep_until(pf_enter_deck.reached())
    pf_enter_deck.finish()
`, `
def user_import():
    pf_enter_deck.bind_area(deck)
`);
mission(W, 5, 7, phases[4][0], "to the crux. The objective's trigger has no volume row and is bound to the phase's location row (crux).",
  `strike_overlord_goto_area pf_enter_crux
location crux`, `
script main():
    pf_enter_crux.announce()
    sleep_until(pf_enter_crux.reached())
    pf_enter_crux.finish()
`, `
def user_import():
    pf_enter_crux.bind_area(crux)
`);
mission(W, 6, 7, phases[5][0], "the boss fight. The party uses the boss placement (pf_interact_boss_placement; the objective's own object row is an encounter binding and is not used), walks into the arena's volume (pt_open_arena), uses the six device controls (pf_disable_turrets) and kills the two bosses (pf_kill_bosses). That pf_disable_turrets goes active before pf_kill_bosses is capture (Xbox 360, build 51539; earlier versions of this folder had them the other way round, from row names); that the bosses' fight starts with the first of them is ours; sv_spawn_override_crux_boss is a volume with no use here.",
  `strike_overlord_objective pf_interact_boss_objective
strike_overlord_placement pf_interact_boss_placement
strike_overlord_objective pf_kill_bosses
strike_overlord_objective pf_disable_turrets
encounter_handle enc_crux_overlord
trigger_volume tv_open_arena
player_trigger pt_open_arena bind(tv_open_arena)`, `
script main():
    pf_interact_boss_objective.announce()
    pf_interact_boss_placement.arm()
    sleep_until(pf_interact_boss_placement.used())
    pf_interact_boss_objective.finish()
    sleep_until(pt_open_arena.is_triggered())
    pf_disable_turrets.announce()
    enc_crux_overlord.arm_controls()
    enc_crux_overlord.begin_bosses()
    sleep_until(enc_crux_overlord.controls_used())
    pf_disable_turrets.finish()
    pf_kill_bosses.announce()
    sleep_until(enc_crux_overlord.bosses_dead())
    pf_kill_bosses.finish()
`);
mission(W, 7, 7, phases[6][0], "the end of the strike. The phase row carries nothing but its utilities: when the bosses are down the strike is complete and the lifetime ends the game after the results (30 follows the restored scripts' usage, unverified).",
  ``, `
script main():
    sleep(3)
    set_activity_complete()
`, "", true);

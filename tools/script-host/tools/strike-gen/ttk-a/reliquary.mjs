// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { loadWorld, Bundle, L } from "./lib.mjs";
import { esus, root, mission, encounter } from "./common.mjs";
const W = "strike_reliquary";
const world = loadWorld(W);
esus(W);
const LIVE = `    sleep_until(c_player_script_utilities.all_players_are_ready())
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.active)
`;

{ // hive shore
  const B = new Bundle(world, 0x3e36929d);
  const w1 = B.sq("sq_warsat_wave1(_.*)?");
  const w2 = B.sq("sq_warsat_wave2(_.*)?", "sq_warsat_cutter(_1)?");
  const w3 = B.sq("sq_warsat_wave3(_.*)?", "sq_warsat_skiff");
  B.one("o_pod_door");
  B.one("pt_door_entry");
  encounter(W, "enc_hive_shore_reliquary", "0x3E36929D", `The Hive shore: the encounter of warsat_hiveshore and goto_hiveshore, in the bundle whose group id is 0x3e36929d (slice set 120, region hive_shore; its name was not found, so the file name is ours and the bundle is written as its hash). The war satellite's three waves (the squads named sq_warsat_wave1 to 3 with their anchors, two cutters and a skiff), and the pod door (o_pod_door, with the volume pt_door_entry) the party opens to leave. The bundle holds a Taken and a Fallen variant of each wave (sq_taken_warsat_*, sq_fallen_warsat_*) and a private countdown prefab: only the unprefixed squads are placed, which of the three the strike plays is open. Authored from the row names; the order inside a wave is ours. Not written: the countdown prefab (its sequences, its monitor and its cover objects), the blight prefabs, the Taken mines, the ammo crates and the fx object.`,
    B.decls().replace(/^/, "bool warsat_done = false\n") + "interactable _pod_use\n", `
def user_import():
    _pod_use.import_only_bind(o_pod_door)

def begin_warsat():
    sc_warsat.wake()

script sc_warsat():
    fight(${L(w1)})
    fight(${L(w2)})
    fight(${L(w3)})
    warsat_done = true

def warsat_cleared():
    return warsat_done

def at_door():
    return pt_door_entry.is_triggered()

def arm_door():
    o_pod_door.create()
    _pod_use.enable_all_players()

def door_used():
    return _pod_use.is_active()
`);
}
{ // mind a
  const B = new Bundle(world, 0x31978f1d);
  const fodder = B.sq("sq_mind_a_fodder((?!taken).)*");
  const halls = B.sq("sq_mind_a_vents(_1)?", "sq_mind_a_hallway_shanks");
  const blight = B.sq("sq_mind_a_blight.*");
  const arcs = B.sq("sq_mind_a_arc_hall(_[12345])?");
  const fallen = B.sq("sq_mind_a_fallen.*");
  B.one("pt_sq_mind_a_fodder");
  encounter(W, "enc_mind_a_reliquary", "0x31978F1D", `Mind A: the encounter of access_minda, in the bundle whose group id is 0x31978f1d (slice set 128, region mind_a; its name was not found, so the file name is ours). The fodder squads at the room's volume, the vent and hallway shanks, the blight squads and the arc hall, then the Fallen. The Taken fodder squads (names with taken) are not placed. Authored from the row names (objective_reliquary_mind_a is the bundle's one objective); the order of the squads is ours. Not written: the shank spawn machines, the arc fences and arc hallway objects, the carried object and its receptacles (specops_carry_seraph), the destructible placement, the blight and polyp prefabs, the Taken mines and the ammo crates.`,
    B.decls().replace(/^/, "bool fodder_done = false\nbool blight_done = false\nbool fallen_done = false\n"), `
def begin_fodder():
    sc_fodder.wake()

script sc_fodder():
    sleep_until(pt_sq_mind_a_fodder.is_triggered())
    fight(${L(fodder)})
    fight(${L(halls)})
    fodder_done = true

def fodder_cleared():
    return fodder_done

def begin_blight():
    sc_blight.wake()

script sc_blight():
    fight(${L(blight)})
    fight(${L(arcs)})
    blight_done = true

def blight_cleared():
    return blight_done

def begin_fallen():
    sc_fallen.wake()

script sc_fallen():
    fight(${L(fallen)})
    fallen_done = true

def fallen_cleared():
    return fallen_done
`);
}
{ // crypt
  const B = new Bundle(world, 0xd420fc29);
  const s1 = B.sq("sq_stage1_minigunners(_[1-7])?");
  const s2 = B.sq("sq_stage2_exploders(_[1-7])?");
  const s3 = B.sq("sq_stage3_snipers(_[1-5])?");
  const intro = B.sq("sq_intro_servitor_[12]");
  const anchor = B.sq("test_squad_anchor");
  const ultra = B.pick(2, "test_squad_anchor__ultra")[0];
  const variable = B.sq("sq_fallen_variable(_1|_2|_2a)?");
  encounter(W, "enc_crypt_reliquary", "0xD420FC29", `The crypt: the encounter of fodder_crypt and kill_crypt, in the bundle whose group id is 0xd420fc29 (slice set 40, region crypt; its name was not found, so the file name is ours). Three stages of Fallen fodder (minigunners, exploders, snipers), the two servitors of the intro, and the boss fight: the Fallen variable squads, then the anchor squad with its ultra (the row is named test_squad_anchor in the content; that it is the boss is our reading and stays open: it has the only ultra of the bundle). The Taken variable squads (names with taken) are not placed. Authored from the row names; the order of the squads is ours. Not written: the shank spawn machines, the covers, shank doors, capacitors and arcs, the slide and freeze hop-ons, the boss arena monitor, the blight prefab and the Taken mines.`,
    B.decls().replace(/^/, "bool fodder_done = false\nbool intro_done = false\nbool boss_done = false\n"), `
def begin_fodder():
    sc_fodder.wake()

script sc_fodder():
    fight(${L(s1)})
    fight(${L(s2)})
    fight(${L(s3)})
    fodder_done = true

def fodder_cleared():
    return fodder_done

def begin_intro():
    sc_intro.wake()

script sc_intro():
    fight(${L(intro)})
    intro_done = true

def intro_cleared():
    return intro_done

def begin_boss():
    sc_boss.wake()

script sc_boss():
    fight(${L(variable)})
    place_group(${L(anchor)})
    wait_fall(${ultra})
    boss_done = true

def boss_dead():
    return boss_done
`, { waitFall: true });
}

const phases = [
  ["goto_drysea_phase", "dry_sea"],
  ["warsat_hiveshore_phase", "hive_shore"],
  ["goto_hiveshore_phase_reliquary", "hive_shore"],
  ["access_minda_phase", "mind_a"],
  ["fodder_crypt_phase", "mind_a"],
  ["kill_crypt_phase", "crypt"],
  ["cleanup_crypt_phase", "crypt"],
];
root(W, {
  bundle: "strike_reliquary", title: "Fallen S.A.B.E.R.", activityNote: "activity 72 and the strike activities that name the same world",
  orderNote: "# The order, the start and the slices are capture (Xbox 360, build 51539, this same world; one run): the party starts in the dry sea (slice set 88; the activity table's own start, ball 8, is not where it starts) and moves 88, 120 (hive_shore), 128 (mind_a), 40 (crypt). A goto objective is active in the slice before its destination and is done by a trigger volume in the destination, so the crypt's fodder goto plays in mind_a (128), read from that rule and not seen as such; the other phases play in the slice their names carry.",
  start: ["dry_sea", phases[0][0]], phases,
  descs: ["through the Dry Sea to the Hive shore", "the war satellite's waves at the Hive shore", "the pod door, then to Mind A", "into Mind A: fodder, blight, the carry", "the crypt's fodder, to the catwalk", "the crypt's boss", "the end of the strike"],
});
mission(W, 1, 7, phases[0][0], "through the Dry Sea. Once the party is ready the activity goes live. The phase plays in the dry sea, slice set 88, where the party starts (capture, Xbox 360, build 51539). The first objective ends in its volume; the second (the bubble to the Hive shore) has no volume row and is bound to the phase's location row (hive_shore).",
  `strike_reliquary_goto goto_drysea
strike_reliquary_goto_area trigger_bubble_objective_hive_shore
location hive_shore`, `
script main():
${LIVE}    goto_drysea.announce()
    sleep_until(goto_drysea.reached())
    goto_drysea.finish()
    trigger_bubble_objective_hive_shore.announce()
    sleep_until(trigger_bubble_objective_hive_shore.reached())
    trigger_bubble_objective_hive_shore.finish()
`, `
def user_import():
    trigger_bubble_objective_hive_shore.bind_area(hive_shore)
`);
mission(W, 2, 7, phases[1][0], "the war satellite at the Hive shore: three waves (enc_hive_shore_reliquary). That this phase comes before the pod door (the next one) is capture (Xbox 360, build 51539; ap_hiveshore_warsat is the phase's one nav point).",
  `strike_reliquary_objective generic_objective_hive_shore
encounter_handle enc_hive_shore_reliquary`, `
script main():
    generic_objective_hive_shore.announce()
    enc_hive_shore_reliquary.begin_warsat()
    sleep_until(enc_hive_shore_reliquary.warsat_cleared())
    generic_objective_hive_shore.finish()
`);
mission(W, 3, 7, phases[2][0], "leave the Hive shore. The first objective is an interaction (the pod door of the encounter, used once the party is at its volume; the objective's own object row is an encounter binding and is not used); the second is the bubble to Mind A, bound to the phase's location row (mind_a). The two ghost lights of the door (gl_hive_door_r, gl_hive_door_l) are not written.",
  `strike_reliquary_objective interactable_objective_hive_shore
strike_reliquary_goto_area trigger_bubble_objective_mind_a
location mind_a
encounter_handle enc_hive_shore_reliquary`, `
script main():
    interactable_objective_hive_shore.announce()
    sleep_until(enc_hive_shore_reliquary.at_door())
    enc_hive_shore_reliquary.arm_door()
    sleep_until(enc_hive_shore_reliquary.door_used())
    interactable_objective_hive_shore.finish()
    trigger_bubble_objective_mind_a.announce()
    sleep_until(trigger_bubble_objective_mind_a.reached())
    trigger_bubble_objective_mind_a.finish()
`, `
def user_import():
    trigger_bubble_objective_mind_a.bind_area(mind_a)
`);
mission(W, 4, 7, phases[3][0], "Mind A. Four objectives in the order the capture shows them going active (Xbox 360, build 51539): the destructible (blight squads; its object row is an encounter binding and is not used), the carry to the exit (which ends in its volume), the containing of the fodder (generic_objective_contain1) and last a goto into the place (goto_mind_a). The order is capture, which puts the goto last where its name reads as first: whether it is a goto into the room or a marker of the end of the phase is open. What each objective asks is our reading of its name; the room-entry volume (pt_dialog_roomentry) is waited on before the fodder; the action points ap_contain_first and ap_contain_second and pt_bubble are not used.",
  `strike_reliquary_goto goto_mind_a
strike_reliquary_objective generic_objective_contain1
strike_reliquary_objective destructible_objective_mind_a
strike_reliquary_goto goto_carry_mind_a
trigger_volume tv_dialog_roomentry
player_trigger pt_dialog_roomentry bind(tv_dialog_roomentry)
encounter_handle enc_mind_a_reliquary`, `
script main():
    destructible_objective_mind_a.announce()
    enc_mind_a_reliquary.begin_blight()
    sleep_until(enc_mind_a_reliquary.blight_cleared())
    destructible_objective_mind_a.finish()
    goto_carry_mind_a.announce()
    enc_mind_a_reliquary.begin_fallen()
    sleep_until(enc_mind_a_reliquary.fallen_cleared())
    sleep_until(goto_carry_mind_a.reached())
    goto_carry_mind_a.finish()
    sleep_until(pt_dialog_roomentry.is_triggered())
    generic_objective_contain1.announce()
    enc_mind_a_reliquary.begin_fodder()
    sleep_until(enc_mind_a_reliquary.fodder_cleared())
    generic_objective_contain1.finish()
    goto_mind_a.announce()
    sleep_until(goto_mind_a.reached())
    goto_mind_a.finish()
`);
mission(W, 5, 7, phases[4][0], "the crypt's fodder. The phase plays in Mind A (slice set 128) and the objective ends in its volume on entering the crypt (slice set 40; capture, Xbox 360, build 51539, for the slices; the placement of the phase in 128 is read from the goto rule); the party fights the three stages of Fallen fodder (enc_crypt_reliquary) and crosses the catwalk (pt_catwalkentry) first. The ghost scan prefab (ghost_scan_crypt) is not written.",
  `strike_reliquary_goto trigger_volume_objective_crypt
encounter_handle enc_crypt_reliquary
trigger_volume tv_catwalkentry
player_trigger pt_catwalkentry bind(tv_catwalkentry)`, `
script main():
    trigger_volume_objective_crypt.announce()
    enc_crypt_reliquary.begin_fodder()
    sleep_until(enc_crypt_reliquary.fodder_cleared())
    sleep_until(pt_catwalkentry.is_triggered())
    sleep_until(trigger_volume_objective_crypt.reached())
    trigger_volume_objective_crypt.finish()
`);
mission(W, 6, 7, phases[5][0], "the crypt's boss. The intro objective (generic_objective_crypt_intro) holds the two servitors and goes active before the second (generic_objective_crypt; capture, Xbox 360, build 51539), which is the boss fight (the Fallen, then the anchor squad with its ultra).",
  `strike_reliquary_objective generic_objective_crypt_intro
strike_reliquary_objective generic_objective_crypt
encounter_handle enc_crypt_reliquary`, `
script main():
    generic_objective_crypt_intro.announce()
    enc_crypt_reliquary.begin_intro()
    sleep_until(enc_crypt_reliquary.intro_cleared())
    generic_objective_crypt_intro.finish()
    generic_objective_crypt.announce()
    enc_crypt_reliquary.begin_boss()
    sleep_until(enc_crypt_reliquary.boss_dead())
    generic_objective_crypt.finish()
`);
mission(W, 7, 7, phases[6][0], "the end of the strike. The phase row carries nothing but its utilities: when the boss is down the strike is complete and the lifetime ends the game after the results (30 follows the restored scripts' usage, unverified).",
  ``, `
script main():
    sleep(3)
    set_activity_complete()
`, "", true);

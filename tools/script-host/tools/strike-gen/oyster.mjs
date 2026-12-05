// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY, build } from "./build.mjs";

const W = "strike_oyster";
// No name was found for the three encounter bundles: each is a file named for its group id (ours).
const LT = "bundle_6e792092";
const MT = "bundle_cc212d95";
const MB = "bundle_f35bc347";

const spec = {
  world: W,
  phaseBundle: "strike_oyster",
  start: ["launchtubes", "phase_launchtubes_main"],
  pad: 24,
  rootComment: `The Shadow Thief (world strike_oyster; activity 555 and the weekly, nightfall and playlist strike activities that name the same world: 556, 557, 564, 567, 649). The root starts nothing of its own: it declares the eight phase rows of its bundle (named strike_oyster: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export. The phase rows are named for what they hold and carry no number. There is no capture of this reworked strike itself; the live capture (Xbox 360, build 51539) of the original world of the strike, strike_vampire, shows the same order and the start in slice set 24, which is applied here by analogy (label: capture of the original world, applied by analogy; the Taken King rework may differ). The order read from the rows and agreeing with it is: the launch tubes first (the only phase with a launch-tubes location row and the world's start), the throne and its ketch, then the moon bay in the order eye, pre-tank, tank, chase, boss, with the end phase last. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: launchtubes is slice set 24, moonthrone 64, moonbay 56). The start is the launch tubes (24), which the activity table also names (as a stand-in, the first private slice set; here it is the region of the first phase, so the two agree). Each phase's region is the region of the location row it holds (phase_launchtubes_main, phase_moonthrone_main, phase_moonbay_tank, phase_moonbay_boss) or, where it holds none, the region of the moon bay that its name carries (inferred).`,
  phases: [
    {
      name: "phase_launchtubes_main",
      region: "launchtubes",
      short: "the launch tubes: the gateway, the court and the bowl",
      comment: `the launch tubes. Once the party is ready the activity goes live. The gateway's Hive set (the drop, the turret, the ranged squad, the thralls, the melee squad) stands at the start volume and the court at its volume; then the player objective "kill the bowl" (kill_bowl_generic_objective) runs the tube squads (Fallen and Hive), the pods (boomers and acolytes, knights, wizard) and the tube objective squads, and is done when they are down; the phase ends at the volume that leaves the launch tubes. The _alt squads, the siva turrets and tendril clouds, the bone traps, the gate doors and the waypoint monitor are not written.`,
      objectives: ["kill_bowl_generic_objective"],
      encs: [LT],
      body: `${READY}
kill_bowl_generic_objective.announce()
${LT}.begin_gateway()
${LT}.begin_bowl()
sleep_until(${LT}.bowl_cleared())
kill_bowl_generic_objective.finish()
sleep_until(${LT}.exit_reached())`,
    },
    {
      name: "phase_moonthrone_main",
      region: "moonthrone",
      short: "the throne: to the ketch, the boss and his guard",
      comment: `the moon throne. One goto objective (the ketch, done at its volume) and the throne's player trigger (pt_to_moonthrone, tv_to_moonthrone, the way in). The captain, the vandals, snipers, sword vandals and majors fight from the start volume, the ships' crews (melee, captains, snipers) from the advanced volume, and the boss stands once the party is at the teleport entry. Which of these is before the ketch and which after is not in the rows and is ours. The non-combat boss, the teleporter objects, the turret prefab, the dropship's path and the boss-flee performance are not written.`,
      objectives: ["ketch_trigger_volume_objective"],
      trigs: ["pt_to_moonthrone"],
      encs: [MT],
      body: `sleep_until(pt_to_moonthrone.is_triggered())
ketch_trigger_volume_objective.announce()
${MT}.begin_guard()
sleep_until(${MT}.guard_cleared())
sleep_until(ketch_trigger_volume_objective.reached())
ketch_trigger_volume_objective.finish()
${MT}.begin_boss()
sleep_until(${MT}.boss_cleared())`,
    },
    {
      name: "phase_moonbay_eye",
      region: "moonbay",
      short: "the moon bay: to the eye, its guard and its boss",
      comment: `the moon bay, the eye. One goto objective (the eye, done at its volume). The eye's squads (sword vandals, the bouncer captain, snipers, shock vandals, shanks, dagger dregs and the bait) fight from the eye start volume (pt_eye_start), then the exit dregs, then the eye's boss must fall. The eye's _alt squads are not written. The phase row holds no location row; its region is the moon bay's (inferred).`,
      objectives: ["eye_trigger_volume_objective"],
      encs: [MB],
      body: `eye_trigger_volume_objective.announce()
${MB}.begin_eye()
sleep_until(eye_trigger_volume_objective.reached())
eye_trigger_volume_objective.finish()
sleep_until(${MB}.eye_cleared())`,
    },
    {
      name: "phase_moonbay_pretank",
      region: "moonbay",
      short: "the moon bay: to the bay, the hall and the overlook",
      comment: `the moon bay before the tank. One goto objective (the bay, done at its volume; the bay's entrance and exit doors and the depot door are objects of the phase and are not written). The Fallen of the hall, the overlook's snipers and the bay's own squads fight at the hall, overlook and bay volumes of the encounter. The phase row holds no location row; its region is the moon bay's (inferred).`,
      objectives: ["bay_trigger_volume_objective"],
      encs: [MB],
      body: `bay_trigger_volume_objective.announce()
${MB}.begin_bay()
sleep_until(bay_trigger_volume_objective.reached())
bay_trigger_volume_objective.finish()
sleep_until(${MB}.bay_cleared())`,
    },
    {
      name: "phase_moonbay_tank",
      region: "moonbay",
      short: "the moon bay: kill the tank",
      comment: `the tank. One player objective (kill the tank, kill_tank_generic_objective) with no volume: the tank (squad sq_tank, pilot member sq_tank__pilot) and the tank's drop fall to the party. The doors and the bay volume of the phase and the tank's invulnerability and damage hop-ons are not written.`,
      objectives: ["kill_tank_generic_objective"],
      encs: [MB],
      body: `kill_tank_generic_objective.announce()
${MB}.begin_tank()
sleep_until(${MB}.tank_cleared())
kill_tank_generic_objective.finish()`,
    },
    {
      name: "phase_moonbay_chase",
      region: "moonbay",
      short: "the moon bay: the chase to the depot",
      comment: `the chase. One goto objective (the depot, done at its volume). The chase's shanks, dregs and vandals fight on the way and the phase waits for them to be down. The depot door is an object of the phase and is not written. The phase row holds no location row; its region is the moon bay's (inferred).`,
      objectives: ["depot_trigger_volume_objective"],
      encs: [MB],
      body: `depot_trigger_volume_objective.announce()
${MB}.begin_chase()
sleep_until(depot_trigger_volume_objective.reached())
depot_trigger_volume_objective.finish()
sleep_until(${MB}.chase_cleared())`,
    },
    {
      name: "phase_moonbay_boss",
      region: "moonbay",
      short: "the moon bay: kill the bay's boss",
      comment: `the boss fight. One player objective (kill the bay, kill_bay_generic_objective) with no volume. The boss's escorts (right and left squads, the snipers, the expedition shanks and dregs, the shanks' rain, the shriekers) are placed at the boss volume (pt_boss_trigger); the boss's tank (squad sq_boss_tank, member __boss) must fall, then the final boss (sq_boss_final, member __boss). The door, the depot volume, the anti-cheese objects and monitors, the teleports and the damage hop-ons are not written.`,
      objectives: ["kill_bay_generic_objective"],
      encs: [MB],
      body: `kill_bay_generic_objective.announce()
${MB}.begin_boss()
sleep_until(${MB}.boss_cleared())
kill_bay_generic_objective.finish()`,
    },
    {
      name: "phase_moonbay_end",
      region: "moonbay",
      short: "the end of the strike",
      outro: true,
      comment: `the end of the strike. The phase row holds no other row; the last dregs of the bay (sq_end_dregs) fight, and when they are down the strike is complete and the lifetime ends the game after the results (30 follows the #506 scripts' usage, e.g. cosmo_portal_2, which this folder follows, unverified; the restored scripts were not read for this folder).`,
      objectives: [],
      encs: [MB],
      body: `${MB}.begin_end()
sleep_until(${MB}.end_cleared())
sleep(3)
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: LT,
      id: 0x6e792092,
      header: `The launch tubes: the encounter of phase_launchtubes_main, in the bundle 0x6e792092 (slice set 24; no name found for it). The gateway (a Hive drop with its pilot, a turret, ranged and melee squads, thralls), the court, the tube (Fallen and Hive) and the tube objective squads, and the pods (boomers and acolytes, knights, wizard). Every squad also has an _alt copy (the other variant: the rows hold both and no rule picking one); the plain set is placed, ours. Authored from the row names; the order, and which squad belongs to which volume, are ours. Not written: the three siva turrets with their power nodes, generators and destruction hop-ons, the six tendril clouds, the eighteen bone traps, the ammo drops, the two control-point sets, the kill volumes and the AI objectives (obj_launchtubes_hive and its _alt).`,
      body(e) {
        e.bools.push("gateway_done = false", "bowl_done = false");
        e.trig("pt_launchtubes_start01", "pt_court", "pt_descent", "pt_tube", "pt_objective", "pt_arena_end", "pt_exit_launchtubes");
        e.member("sq_gateway_hive_drop__pilot");
        return `def begin_gateway():
    sc_gateway.wake()

# The gateway at the start volume, then the court at its own.
script sc_gateway():
    sleep_until(pt_launchtubes_start01.is_triggered())
    ${e.F("sq_gateway_hive_drop", "sq_gateway_turret", "sq_gateway_ranged01", "sq_gateway_thrall01", "sq_gateway_thrall02", "sq_gateway_hive_melee")}
    sleep_until(pt_court.is_triggered())
    ${e.F("sq_court_hive01")}
    gateway_done = true

def gateway_cleared():
    return gateway_done

def begin_bowl():
    sc_bowl.wake()

# The pods on the descent, the tube at its volume, the tube objective squads at the objective's.
script sc_bowl():
    sleep_until(pt_descent.is_triggered())
    ${e.F("sq_pod_boomer_acolytes", "sq_pod_knights", "sq_pod_wizard")}
    sleep_until(pt_tube.is_triggered())
    ${e.F("sq_tube_fallen01", "sq_tube_hive01")}
    sleep_until(pt_objective.is_triggered())
    ${e.F(/^sq_tube_obj_(hive0[123]|fallen0[12])$/)}
    sleep_until(pt_arena_end.is_triggered())
    bowl_done = true

def bowl_cleared():
    return bowl_done

def exit_reached():
    return pt_exit_launchtubes.is_triggered()`;
      },
    },
    {
      bundle: MT,
      id: 0xcc212d95,
      header: `The moon throne: the encounter of phase_moonthrone_main, in the bundle 0xcc212d95 (slice set 64; no name found for it). The captain with the vandals, snipers (rock, back left and right, the two teleporters, far right), the sword vandals and the dreg majors; the ships' crews on both sides (melee, captains, snipers); and the boss (squad sq_boss, member __boss). Every squad also has an _alt copy (the plain set is placed, ours). Authored from the row names; the order, and which squad belongs to which volume, are ours. Not written: sq_boss_noncombat (a second, non-combat boss squad with its _alt), the two dropship squads (the _alt dropship and its reinforcements, with the enter and exit paths), the boss-flee performance, the boss teleport and non-combat states, the spawn-effect and invincibility hop-ons, the turret prefab, the teleporter objects, the five tendril clouds, the kill volumes and the AI objectives.`,
      body(e) {
        e.bools.push("guard_done = false", "boss_done = false");
        e.trig("pt_start", "pt_player_advanced", "pt_teleport_entry");
        e.member("sq_boss__boss");
        return `def begin_guard():
    sc_guard.wake()

script sc_guard():
    sleep_until(pt_start.is_triggered())
    ${e.F("sq_captain", "sq_vandals_right", /^sq_sniper_(rock|back_left|back_right|teleporter_left|teleporter_right|far_right)$/, /^sq_vandal_sword_(left|right)$/, /^sq_dreg_major_(left|right)$/)}
    sleep_until(pt_player_advanced.is_triggered())
    ${e.F(/^sq_ship_(left|right)_(melee|captain)$/, "sq_ship_left_snipers")}
    guard_done = true

def guard_cleared():
    return guard_done

def begin_boss():
    sc_boss.wake()

script sc_boss():
    sleep_until(pt_teleport_entry.is_triggered())
    ${e.P("sq_boss")}
    wait_fall(sq_boss__boss)
    sleep_until(${e.D("sq_boss")})
    boss_done = true

def boss_cleared():
    return boss_done`;
      },
    },
    {
      bundle: MB,
      id: 0xf35bc347,
      header: `The moon bay: the encounter of the six moon-bay phases, in the bundle 0xf35bc347 (slice set 56; no name found for it). The eye (sword vandals, the bouncer captain, snipers, shock vandals, shanks, dagger dregs, exit dregs, bait and the eye's boss, member sq_eye_boss__boss); the bay's squads (front, mid and far, left and right, the balcony snipers, suicide shanks, panic vandals, exit dregs and shanks); the tank (sq_tank, pilot member __pilot, and sq_tank_drop with its holder); the chase (shanks, dregs, vandals); the boss fight (the boss's tank, sq_boss_tank, and the final boss, sq_boss_final, members __boss, with the right and left escorts, expedition shanks and dregs, the shanks' rain and the shriekers) and the end dregs. Every squad of the eye and of the bay also has an _alt copy (the plain set is placed, ours). Authored from the row names; the order, and which squad belongs to which phase, are ours (the rows say neither). Not written: the two doors (devices), the bubble shield, the 82 anti-cheese objects with their monitors and volumes and the teleport objects and hop-ons, the damage and invulnerability hop-ons, the spider tank's state, the dropship passengers, the 28 tendril clouds, the kill volumes, the spawn-override volume, the AI objectives and the control volume.`,
      body(e) {
        e.bools.push("eye_done = false", "bay_done = false", "tank_done = false", "chase_done = false", "boss_done = false", "end_done = false");
        e.trig("pt_eye_start:tv_eye_start", "hall_player_trigger:hall_trigger_volume", "overlook_player_trigger:overlook_trigger_volume", "bay_player_trigger:bay_trigger_volume", "depot_player_trigger:depot_trigger_volume", "pt_boss_trigger:tv_boss_trigger");
        e.member("sq_eye_boss__boss");
        e.member("sq_tank__pilot");
        e.member("sq_boss_tank__boss");
        e.member("sq_boss_final__boss");
        return `def begin_eye():
    sc_eye.wake()

script sc_eye():
    sleep_until(pt_eye_start.is_triggered())
    ${e.F(/^sq_eye_(sword_vandal|capt_bouncer|snipers|shock_vandals|shanks|dagger_dregs|shank_bait)$/)}
    ${e.F("sq_eye_exit_dregs")}
    ${e.P("sq_eye_boss")}
    wait_fall(sq_eye_boss__boss)
    sleep_until(${e.D("sq_eye_boss")})
    eye_done = true

def eye_cleared():
    return eye_done

def begin_bay():
    sc_bay.wake()

# The hall at its volume, the overlook's snipers at theirs, the bay's squads at the bay's.
script sc_bay():
    sleep_until(hall_player_trigger.is_triggered())
    ${e.F(/^sq_(front_left_dreg|front_left_vandals|front_left_captain|captain_left_flank|mid_left_dreg|far_left_vandals|left_flank_vandals|maj_captain_left_flank)$/)}
    sleep_until(overlook_player_trigger.is_triggered())
    ${e.F(/^sq_(far_balcony_sniper_(left|center|right)|near_balcony_snipers)$/)}
    sleep_until(bay_player_trigger.is_triggered())
    ${e.F(/^sq_(front_right_vandals|front_right_captain|mid_right_vandals|mid_right_captain|far_right_dregs|far_suicide_shanks|near_suicide_shanks|panic_vandal_front|panic_vandal_back|exit_dregs|exit_shanks)$/)}
    bay_done = true

def bay_cleared():
    return bay_done

def begin_tank():
    sc_tank.wake()

script sc_tank():
    ${e.P("sq_tank", "sq_tank_drop")}
    wait_fall(sq_tank__pilot)
    sleep_until(${e.D("sq_tank", "sq_tank_drop")})
    tank_done = true

def tank_cleared():
    return tank_done

def begin_chase():
    sc_chase.wake()

script sc_chase():
    sleep_until(depot_player_trigger.is_triggered())
    ${e.F(/^sq_chase_(shanks|dregs|vandals)$/)}
    chase_done = true

def chase_cleared():
    return chase_done

def begin_boss():
    sc_boss.wake()

# The escorts, the boss's tank, then the final boss; the shanks' rain and the shriekers with the escorts.
script sc_boss():
    sleep_until(pt_boss_trigger.is_triggered())
    ${e.P(/^sq_boss_(right_vandal|right_shank|right_capt|left_dreg|left_sniper|left_maj_shank|third_exp_shanks|third_dreggs|left_capt|shanks_rain)$/, /^sq_shrieker_(left|center|right)$/, "sq_boss_tank")}
    wait_fall(sq_boss_tank__boss)
    ${e.P("sq_boss_final")}
    wait_fall(sq_boss_final__boss)
    sleep_until(${e.D(/^sq_boss_(right_vandal|right_shank|right_capt|left_dreg|left_sniper|left_maj_shank|third_exp_shanks|third_dreggs|left_capt|shanks_rain)$/, /^sq_shrieker_(left|center|right)$/, "sq_boss_tank", "sq_boss_final")})
    boss_done = true

def boss_cleared():
    return boss_done

def begin_end():
    sc_end.wake()

script sc_end():
    ${e.F("sq_end_dregs")}
    end_done = true

def end_cleared():
    return end_done`;
      },
    },
  ],
};

console.log(JSON.stringify(build(spec)));

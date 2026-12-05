// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY, build } from "./build.mjs";

const W = "strike_tracker";
const NT = "strike_tracker_northerntides";
const ST = "strike_tracker_southerntides";
const TR = "strike_tracker_tracker";

const spec = {
  world: W,
  phaseBundle: "strike_tracker",
  start: ["warp_ruins", "goto_southerntides_phase"],
  pad: 30,
  carry: "Used by the Southern Tides' charge, the Tracker's six relays and the phase's own initial carry.",
  rootComment: `Echo Chamber (world strike_tracker; activity 89 and the weekly, nightfall and playlist strike activities that name the same world). The root starts nothing of its own: it declares the six phase rows of its bundle (named strike_tracker: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export; the phase order, the start slice and each phase's slice come from the live capture (Xbox 360, build 51539) of this same world (provenance label capture); the flow inside a phase is read from row names and is ours or inferred wherever it says so. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: northern_tides is slice set 104, southern_tides 168, tracker 200). Each encounter bundle is in the slice set of the region its name carries. The live capture (Xbox 360, build 51539; label capture) shows the party start in the public slice 224 (warp_ruins) and move 224, 168, 104, 200: the start and the phase regions here follow it. A goto objective is active in the slice before its destination and is done by a trigger volume in the destination, so goto_southerntides_phase plays in warp_ruins (224) and goto_tracker_phase in the Northern Tides (104), the slice the party leaves for the Tracker; the other phases play in the slice their own name carries. The capture is of one run: it gives the order and the slices, not timings, and no timing is taken from it.`,
  phases: [
    {
      name: "goto_southerntides_phase",
      region: "warp_ruins",
      short: "to the Southern Tides",
      comment: `to the Southern Tides; the first phase, so once the party is ready the activity goes live here. One goto objective whose trigger has no volume row and is bound to the phase's location row (southern_tides).`,
      objectives: ["pf_obj_goto_southerntides"],
      areas: { pf_obj_goto_southerntides: "southern_tides" },
      decls: [["location", "southern_tides"]],
      body: `${READY}
pf_obj_goto_southerntides.announce()
sleep_until(pf_obj_goto_southerntides.reached())
pf_obj_goto_southerntides.finish()`,
    },
    {
      name: "gates_southerntides_phase",
      region: "southern_tides",
      short: "find, get and bring the charge through the campus",
      comment: `the Southern Tides' gates. Three objectives in the order their names give: find the charge (a volume with its own trigger), get it and bring it (no trigger rows). The campus squads stand while the party looks for the charge; the charge zone's guards and Fallen come when it is found; the party uses the charge's pickup and then the two sets of four delivery points. The phase's own player objective po_left_behind (a bare objective with no lines) and the monitors are not written.`,
      objectives: ["pf_find_charge", "pf_get_charge", "pf_bring_charge"],
      encs: [ST],
      body: `pf_find_charge.announce()
${ST}.begin_campus()
sleep_until(pf_find_charge.reached())
pf_find_charge.finish()
pf_get_charge.announce()
${ST}.arm_charge()
${ST}.begin_charge()
sleep_until(${ST}.charge_taken())
pf_get_charge.finish()
pf_bring_charge.announce()
${ST}.arm_deliver()
${ST}.begin_timotaurs()
sleep_until(${ST}.delivered())
sleep_until(${ST}.timotaurs_cleared())
pf_bring_charge.finish()`,
    },
    {
      name: "fallen_northerntides_phase",
      region: "northern_tides",
      short: "to the Northern Tides, the Vex and the Taken there, the tracker door",
      comment: `to and through the Northern Tides. The first objective points at the Northern Tides (its trigger has no volume row: it is bound to the phase's location row, northern_tides). The Vex, the cyclops, the Taken and the cave stand on the way and are driven by the encounter's own triggers. The second objective (the tracker door, rows with no trigger of their own) is done when the party reaches the gate (pt_gate). The order is the capture's (Xbox 360, build 51539); the flow inside is ours (row names only).`,
      objectives: ["pf_obj_goto_northerntides", "pf_tracker_door_obj"],
      areas: { pf_obj_goto_northerntides: "northern_tides" },
      decls: [["location", "northern_tides"]],
      encs: [NT],
      body: `pf_obj_goto_northerntides.announce()
${NT}.begin_approach()
sleep_until(pf_obj_goto_northerntides.reached())
pf_obj_goto_northerntides.finish()
pf_tracker_door_obj.announce()
sleep_until(${NT}.approach_cleared())
sleep_until(${NT}.at_gate())
pf_tracker_door_obj.finish()`,
    },
    {
      name: "goto_tracker_phase",
      region: "northern_tides",
      short: "to the Tracker",
      comment: `to the Tracker. One goto objective whose trigger has no volume row and is bound to the phase's location row (tracker).`,
      objectives: ["pf_obj_goto_tracker"],
      areas: { pf_obj_goto_tracker: "tracker" },
      decls: [["location", "tracker"]],
      body: `pf_obj_goto_tracker.announce()
sleep_until(pf_obj_goto_tracker.reached())
pf_obj_goto_tracker.finish()`,
    },
    {
      name: "boss_tracker_phase",
      region: "tracker",
      short: "enter, disrupt the power, kill the harpy",
      comment: `the Tracker. Three objectives in the order their names give: enter the Tracker (done when the party reveals the boss, pt_reveal_boss in the encounter's bundle), disrupt the power (the phase's own initial carry prefab, then the six relay carries of the encounter, with the pickup and delivery adds) and kill the boss (the ultra harpy). The shenanigans monitor and its volume, the filters, the action points and the invulnerability hop-on are not written.`,
      objectives: ["pf_obj_enter_tracker", "pf_obj_disrupt_power", "pf_obj_kill_boss"],
      instances: [["strike_tracker_carry", "pf_carry_initial"]],
      encs: [TR],
      body: `pf_obj_enter_tracker.announce()
sleep_until(${TR}.revealed())
pf_obj_enter_tracker.finish()
pf_obj_disrupt_power.announce()
pf_carry_initial.arm()
${TR}.begin_pickup()
sleep_until(pf_carry_initial.used())
sleep_until(${TR}.pickup_cleared())
${TR}.arm_relays()
${TR}.begin_deliver()
sleep_until(${TR}.relays_used())
sleep_until(${TR}.deliver_cleared())
pf_obj_disrupt_power.finish()
pf_obj_kill_boss.announce()
${TR}.begin_boss()
sleep_until(${TR}.boss_cleared())
pf_obj_kill_boss.finish()`,
    },
    {
      name: "end_tracker_phase",
      region: "tracker",
      short: "the end of the strike",
      outro: true,
      comment: `the end of the strike. The phase row carries nothing; when the boss is down the strike is complete and the lifetime ends the game after the results (30 follows the restored scripts' usage, unverified: the label of the #506 scripts, e.g. cosmo_portal_2, which this folder follows; the restored scripts were not read for this folder).`,
      objectives: [],
      body: `sleep(3)
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: NT,
      header: `The Northern Tides: the encounter of fallen_northerntides_phase, in the bundle ${NT} (slice set 104). The Vex near, mid, far and on the hill with their sniper, the cyclopes (one at the crush turret), the Taken in ten squads, three skiffs and four step drops, the spider tank and the cave's captain and dregs, with the gate, step, enter and cave volumes. Authored from the row names; the order, and which squads come at which volume, are ours (the rows say neither). Not written: the seven intro skiffs' flight, the Blight prefabs (their Taken, polyps and tendril clouds), the Vex clouds and the warpgate, the carry prefab, the four turrets, the ammo drops, the firing areas and squad groups (the rows list no children), the boss pillar and the monitor of the shenanigans.`,
      body(e) {
        e.bools.push("approach_done = false");
        e.trig("pt_trigger_lower_steps", "pt_trigger_upper_steps", "pt_cave_approach", "pt_gate");
        e.member("sq_spider__tank");
        e.member("sq_cave_captain__captain");
        return `def begin_approach():
    sc_approach.wake()

# The Vex first; the cyclopes when the party reaches the lower steps; the Taken,
# the step drops and the skiffs at the upper steps; the spider tank and the cave
# at the cave approach.
script sc_approach():
    ${e.F(/^sq_vex_/)}
    sleep_until(pt_trigger_lower_steps.is_triggered())
    ${e.F(/^sq_cyclops/)}
    sleep_until(pt_trigger_upper_steps.is_triggered())
    ${e.F("sq_taken", "sq_steps_drop", /^sq_skiff_/)}
    sleep_until(pt_cave_approach.is_triggered())
    ${e.P("sq_spider", /^sq_cave_/)}
    wait_fall(sq_spider__tank)
    wait_fall(sq_cave_captain__captain)
    sleep_until(${e.D("sq_spider", /^sq_cave_/)})
    approach_done = true

def approach_cleared():
    return approach_done

def at_gate():
    return pt_gate.is_triggered()`;
      },
    },
    {
      bundle: ST,
      header: `The Southern Tides: the encounter of gates_southerntides_phase, in the bundle ${ST} (slice set 168). The campus squads with their drops and snipers and the campus skiff, the charge zone's guards, Fallen and extras and the three charge skiffs, the timotaurs and the wanderer, and the three carry prefabs (the charge, then two sets of four delivery points). Authored from the row names; the order is ours. The campus, charge-zone and extras squads exist in three variants (no suffix or _fallen, _vex and _taken): the Fallen set is placed and the other two are not written (which one a run uses is not in the rows). Not written: the Vex clouds, the warpgates, the Blight prefabs, the doors (devices), the polyps, the ammo drops, the monitors, the firing areas and squad groups (the rows list no children).`,
      extraDecls: ["strike_tracker_carry pf_carry_object0", "static_array<strike_tracker_carry, 4> pf_carry_object1", "static_array<strike_tracker_carry, 4> pf_carry_object2"],
      body(e) {
        e.bools.push("charge_done = false", "timotaurs_done = false");
        return `def begin_campus():
    sc_campus.wake()

script sc_campus():
    ${e.F("sq_campus", "sq_skiff_campus")}
    ${e.F("sq_campus_drop", "sq_campus_sniper")}

def begin_charge():
    sc_charge.wake()

script sc_charge():
    ${e.F("sq_charge_guard", "sq_charge_zone_fallen")}
    ${e.F("sq_extras_fallen", /^sq_skiff_charge/)}
    charge_done = true

def arm_charge():
    pf_carry_object0.arm()

def charge_taken():
    return pf_carry_object0.used()

def arm_deliver():
    for c in pf_carry_object1:
        c.arm()
    for c in pf_carry_object2:
        c.arm()

def delivered():
    for c in pf_carry_object1:
        if not c.used():
            return false
    for c in pf_carry_object2:
        if not c.used():
            return false
    return true

def begin_timotaurs():
    sc_timotaurs.wake()

script sc_timotaurs():
    sleep_until(charge_done)
    ${e.F("sq_timotaur", "sq_wanderer")}
    timotaurs_done = true

def timotaurs_cleared():
    return timotaurs_done`;
      },
    },
    {
      bundle: TR,
      header: `The Tracker: the encounter of boss_tracker_phase, in the bundle ${TR} (slice set 200). The two initial harpies, the pickup guards and adds, three snipers, the pickup, third-stage and delivery adds, the ultra harpy (squad sq_boss, member __ultra_harpy), the six relay carries (pf_carry_90_270 and its five siblings) and the reveal volume. Authored from the row names; the order is ours. Not written: the pickup, delivery and Vex clouds, the walls and centre avoidance object, the doors and the beam (devices), the boss's invulnerability hop-on, the kill volumes (a trigger group of twenty-nine and their volumes), the firing areas and squad groups (the rows list no children), the machine and the sniper influencer.`,
      extraDecls: ["strike_tracker_carry pf_carry_90_270", "strike_tracker_carry pf_carry_90_180", "strike_tracker_carry pf_carry_180_90", "strike_tracker_carry pf_carry_180_270", "strike_tracker_carry pf_carry_270_90", "strike_tracker_carry pf_carry_270_180"],
      body(e) {
        e.bools.push("pickup_done = false", "deliver_done = false", "boss_done = false");
        e.trig("pt_reveal_boss");
        e.member("sq_boss__ultra_harpy");
        return `def revealed():
    return pt_reveal_boss.is_triggered()

def begin_pickup():
    sc_pickup.wake()

script sc_pickup():
    ${e.F("sq_initial_harpies", "sq_initial_pickup_adds", /^sq_sniper/)}
    ${e.F("sq_pickup_adds")}
    pickup_done = true

def pickup_cleared():
    return pickup_done

def arm_relays():
    for c in [pf_carry_90_270, pf_carry_90_180, pf_carry_180_90, pf_carry_180_270, pf_carry_270_90, pf_carry_270_180]:
        c.arm()

def relays_used():
    for c in [pf_carry_90_270, pf_carry_90_180, pf_carry_180_90, pf_carry_180_270, pf_carry_270_90, pf_carry_270_180]:
        if not c.used():
            return false
    return true

def begin_deliver():
    sc_deliver.wake()

script sc_deliver():
    ${e.F("sq_deliver_adds")}
    ${e.F("sq_third_stage_adds")}
    deliver_done = true

def deliver_cleared():
    return deliver_done

def begin_boss():
    sc_boss.wake()

script sc_boss():
    ${e.P("sq_boss")}
    wait_fall(sq_boss__ultra_harpy)
    boss_done = true

def boss_cleared():
    return boss_done`;
      },
    },
  ],
};

console.log(JSON.stringify(build(spec)));

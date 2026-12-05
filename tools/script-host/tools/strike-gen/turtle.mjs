// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY, build } from "./build.mjs";

const W = "strike_turtle_dlc03";
const UP = "enc_turtle_uppercitadel_dlc03";
const LO = "enc_turtle_lowercitadel_dlc03";
const WO = "enc_turtle_wormway_dlc03";
const SHOW = `def show(o):
    o.set_incoming()
    o.set_active()

def done(o):
    o.set_complete()
    o.clear()`;

const spec = {
  world: W,
  phaseBundle: "strike_turtle_dlc03",
  start: ["launchtubes", "phase00"],
  pad: 8,
  rootComment: `The Abomination Heist (world strike_turtle_dlc03; activity 92 and the weekly, nightfall and playlist strike activities that name the same world). The root starts nothing of its own: it declares the six phase rows it plays of its bundle (named strike_turtle_dlc03: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the row names of the content export alone: there is no live capture of this strike. The order is the number in the phase rows' names (phase00 to phase05) and is checked against the names of what each phase holds (the upper citadel entrance in phase00, the lower citadel in phase02, the wormway from phase03 on); which region each plays in is read the same way and is ours or inferred wherever it says so, never captured. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order and also holds phase00_dark, a second copy of phase00's rows that is not played here (see the README).`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: launchtubes is slice set 24, uppercitadel 96, lowercitadel 40, wormway 112). The start is the launch tubes (24), which the activity table names as a stand-in (the first private slice set); the first phase begins there and its objectives go to the upper citadel's entrance. The launch tubes' own encounter bundle (0x43f9e8c3, a gate, a court and tube squads, no name found for it) is not scripted.`,
  phases: [
    {
      name: "phase00",
      region: "launchtubes",
      short: "to the upper citadel's entrance and its door",
      comment: `from the launch tubes to the upper citadel. Once the party is ready the activity goes live. Three objectives in the order their names give: go to the upper citadel's entrance, go to the objective's entrance (the gate guards are woken by their volume on the way) and use the door (done at the door's trigger, pt_objective_door). The dialogue triggers (pt_dialog120_played, pt_play_m02_10t), the Hive door panel and the respiration points are not used. The launch tubes' squads (the gate guards, the court, the tubes) are in a bundle with no name found and are not written.`,
      objectives: ["pf_tv_uppercitadel_entrance", "pf_tv_objective_entrance", "pf_i_door"],
      trigs: ["pt_spawn_gate_guards", "pt_objective_door"],
      body: `${READY}
pf_tv_uppercitadel_entrance.announce()
sleep_until(pf_tv_uppercitadel_entrance.reached())
pf_tv_uppercitadel_entrance.finish()
pf_tv_objective_entrance.announce()
sleep_until(pt_spawn_gate_guards.is_triggered())
sleep_until(pf_tv_objective_entrance.reached())
pf_tv_objective_entrance.finish()
pf_i_door.announce()
sleep_until(pt_objective_door.is_triggered())
pf_i_door.finish()`,
    },
    {
      name: "phase01",
      region: "uppercitadel",
      short: "survive the three waves, kill the reinforcements",
      comment: `the upper citadel. The overlook and the lower hall's Hive squads stand first (at their skirmish volumes); then the countdown objective (survive) runs three rounds of waves from the left, the right and the rear, each announced by its line (moon_portal2_wave_announce1 to 3); then the player objective po_kill_reinforcements shows and the wave boss (an ogre with two more) must fall. The countdown's encounter binding (a timer row) is not used: how long the countdown runs is not in the rows. The Fallen variant of the waves (_fallen squads) is not written.`,
      objectives: ["pf_countdown_survive"],
      bare: ["po_kill_reinforcements"],
      seqs: ["moon_portal2_wave_announce1", "moon_portal2_wave_announce2", "moon_portal2_wave_announce3"],
      encs: [UP],
      defs: SHOW,
      body: `pf_countdown_survive.announce()
${UP}.begin_hall()
sleep_until(${UP}.hall_cleared())
moon_portal2_wave_announce1.start()
${UP}.begin_round1()
sleep_until(${UP}.round1_cleared())
moon_portal2_wave_announce2.start()
${UP}.begin_round2()
sleep_until(${UP}.round2_cleared())
moon_portal2_wave_announce3.start()
${UP}.begin_round3()
sleep_until(${UP}.round3_cleared())
pf_countdown_survive.finish()
show(po_kill_reinforcements)
${UP}.begin_boss()
sleep_until(${UP}.boss_cleared())
done(po_kill_reinforcements)`,
    },
    {
      name: "phase02",
      region: "lowercitadel",
      short: "the lower citadel",
      comment: `the lower citadel. One goto objective (to the lower citadel's entrance), done at its volume; the hall, the floor, the balcony, the skiff ambush and the blockers fight on the way and the phase waits for them to be down. The two ogre-roar lines (moon_portal2_ogreroar01 and 02) are not used.`,
      objectives: ["pf_tv_lowercitadel_entrance"],
      encs: [LO],
      body: `pf_tv_lowercitadel_entrance.announce()
${LO}.begin_hall()
sleep_until(pf_tv_lowercitadel_entrance.reached())
pf_tv_lowercitadel_entrance.finish()
sleep_until(${LO}.lower_cleared())`,
    },
    {
      name: "phase03",
      region: "wormway",
      short: "into the wormway and through the hall",
      comment: `into the wormway. Three goto objectives in the order their names give: the wormway's entrance, follow to the wormway and push through the hall. The Fallen of the wormway (a start squad, two reinforcement waves and a skiff) fight from the start-fighting volume of its encounter, and the last objective waits for them to be down.`,
      objectives: ["pf_tv_wormway_entrance", "pf_tv_follow_to_wormway", "pf_tv_push_through_hall"],
      encs: [WO],
      body: `pf_tv_wormway_entrance.announce()
sleep_until(pf_tv_wormway_entrance.reached())
pf_tv_wormway_entrance.finish()
pf_tv_follow_to_wormway.announce()
${WO}.begin_fallen()
sleep_until(pf_tv_follow_to_wormway.reached())
pf_tv_follow_to_wormway.finish()
pf_tv_push_through_hall.announce()
sleep_until(${WO}.fallen_cleared())
sleep_until(pf_tv_push_through_hall.reached())
pf_tv_push_through_hall.finish()`,
    },
    {
      name: "phase04",
      region: "wormway",
      short: "the ogre",
      comment: `the ogre. One objective ("go ogre"): announced on the way; the boss fight starts at the chamber's boss-load volume (pt_loadboss01) after the chamber entrance (pt_chamber_entrance01): the ogre (squad sq_bossbattle_boss01, member __ogre) with the Hive, snipers, ground squads, shriekers and the sword knights, and the reinforcement waves. The ogre-roar volume (pt_ogreroar03) and the wormway trigger (pt_wormway) are not used.`,
      objectives: ["pf_go_ogre"],
      trigs: ["pt_chamber_entrance01", "pt_loadboss01"],
      encs: [WO],
      body: `pf_go_ogre.announce()
sleep_until(pt_chamber_entrance01.is_triggered())
sleep_until(pt_loadboss01.is_triggered())
${WO}.begin_boss()
sleep_until(${WO}.boss_cleared())
pf_go_ogre.finish()`,
    },
    {
      name: "phase05",
      region: "wormway",
      short: "the end of the strike",
      outro: true,
      comment: `the end of the strike. The phase row carries nothing but a location row (wormway); when the ogre is down the strike is complete and the lifetime ends the game after the results (30 follows the restored scripts' usage, unverified: the label of the #506 scripts, e.g. cosmo_portal_2, which this folder follows; the restored scripts were not read for this folder).`,
      objectives: [],
      body: `sleep(3)
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: UP,
      header: `The upper citadel: the encounter of phase01, in the bundle ${UP} (slice set 96). The Hive set (the overlook, the lower hall, three rounds of left, right and rear waves with sustain squads, and the wave boss: a wave-boss squad and two ogre squads with members __ogre) and, not written, the Fallen set (the _fallen squads and the two hive_fallen mixes). Authored from the row names; the order, and the number in a name as the round, are ours. Not written: the three seraph turrets, the bone traps, the tendril clouds, the ogre-roar, room-b spawn and fly-by volumes, the kill volume, the AI objectives and the squad groups (the rows list no children).`,
      body(e) {
        e.bools.push("hall_done = false", "round1_done = false", "round2_done = false", "round3_done = false", "boss_done = false");
        e.trig("pt_spawn_overlook_skirmish", "pt_spawn_skirmish");
        e.member("sq_wave_boss_ogre__ogre");
        e.member("sq_wave_boss_ogre_1__ogre");
        return `def begin_hall():
    sc_hall.wake()

# The overlook at its skirmish volume, then the lower hall at its own.
script sc_hall():
    sleep_until(pt_spawn_overlook_skirmish.is_triggered())
    ${e.F(/^sq_overlook_hive(01a|01b|02)$/)}
    sleep_until(pt_spawn_skirmish.is_triggered())
    ${e.F(/^sq_lowerhall_(bouncer01|hive01|hive03)$/)}
    hall_done = true

def hall_cleared():
    return hall_done

def begin_round1():
    sc_round1.wake()

script sc_round1():
    ${e.F("sq_wave_left01", "sq_wave_right01", "sq_wave_rear01", "sq_wave_rear02")}
    round1_done = true

def round1_cleared():
    return round1_done

def begin_round2():
    sc_round2.wake()

script sc_round2():
    ${e.F("sq_wave_left02", "sq_wave_right02", "sq_wave_left_sustain01", "sq_wave_right_sustain01", "sq_wave_rear03")}
    round2_done = true

def round2_cleared():
    return round2_done

def begin_round3():
    sc_round3.wake()

script sc_round3():
    ${e.F("sq_wave_left03", "sq_wave_right03", "sq_wave_left_sustain02", "sq_wave_right_sustain02", "sq_wave_rear04")}
    round3_done = true

def round3_cleared():
    return round3_done

def begin_boss():
    sc_boss.wake()

script sc_boss():
    ${e.P("sq_wave_boss", "sq_wave_boss_ogre", "sq_wave_boss_ogre_1")}
    wait_fall(sq_wave_boss_ogre__ogre)
    wait_fall(sq_wave_boss_ogre_1__ogre)
    sleep_until(${e.D("sq_wave_boss", "sq_wave_boss_ogre", "sq_wave_boss_ogre_1")})
    boss_done = true

def boss_cleared():
    return boss_done`;
      },
    },
    {
      bundle: LO,
      header: `The lower citadel: the encounter of phase02, in the bundle ${LO} (slice set 40). The hall (wizards, fodder, captains, Fallen), the floor (boomers, fodder, snipers) and its reinforcements, the balcony (knights, fodder, wizards), the skiff ambush with its shanks, the agitator wizards and the tomb wizard, and the two door blockers. The rows hold Hive and Fallen squads side by side with no suffix to tell the variants apart, so all of them are placed. Authored from the row names; the order is ours. Not written: the two seraph turrets, the grounded hop-on and its trigger, the bone traps, the tendril clouds, the cutter-platform objects, the cutter-start monitor, the no-spawn and spawn-override volumes, the kill volumes, the ammo drops and the squad groups (the rows list no children).`,
      body(e) {
        e.bools.push("lower_done = false");
        e.trig("pt_floor_reinf", "pt_skiff_reinf", "pt_door_blockers");
        e.member("sq_tomb_wizard__wizard");
        return `def begin_hall():
    sc_lower.wake()

script sc_lower():
    ${e.F(/^sq_hall_(wizard|fodder|captain)(_d)?$/, /^sq_hall_fallen(_fodder)?$/)}
    ${e.F(/^sq_floor_(boomer|fodder|sniper|fallen_fodder)(_d)?$/)}
    sleep_until(pt_floor_reinf.is_triggered())
    ${e.F(/^sq_floor_(reinf|fallen_reinf(_d)?)$/, /^sq_hall_(reinf|fallen_reinf(_d)?)$/)}
    ${e.F(/^sq_balcony_(knight|fodder|wizard|hive_fodder)(_d)?$/)}
    sleep_until(pt_skiff_reinf.is_triggered())
    ${e.F(/^sq_skiff_(pilot|fallen(_d)?|ambush_pilot)$/, /^sq_ambush_shanks(_d)?$/)}
    sleep_until(pt_door_blockers.is_triggered())
    ${e.P(/^sq_agitators_wizard(_d)?$/, "sq_tomb_wizard", /^sq_blocker_(hive|fallen)$/)}
    wait_fall(sq_tomb_wizard__wizard)
    sleep_until(${e.D(/^sq_agitators_wizard(_d)?$/, "sq_tomb_wizard", /^sq_blocker_(hive|fallen)$/)})
    lower_done = true

def lower_cleared():
    return lower_done`;
      },
    },
    {
      bundle: WO,
      header: `The wormway: the encounter of phase03 and phase04, in the bundle ${WO} (slice set 112). The Fallen start squads, two reinforcement waves and a skiff (the _d squads are the dark variants of the first two reinforcements and are placed with them), and the boss fight: the ogre (squad sq_bossbattle_boss01, member __ogre) with the Hive, snipers and their reinforcements, ground squads, sword knights, shriekers (members __shrieker), a dropship (with its enter and exit points) and the third-bounty reinforcement. Authored from the row names; the order is ours. Not written: the anti-camp squads and monitors, the stealth test squad, the damage-the-player hop-on, the upper-floor damage volume, the phogoth proximity trigger, the test trigger, the boss room's quarantine volume, the kill volumes, the AI objectives and the squad groups (the rows list no children).`,
      body(e) {
        e.bools.push("fallen_done = false", "boss_done = false");
        e.trig("pt_start_figthing:tv_start_fighting");
        e.member("sq_bossbattle_boss01__ogre");
        return `def begin_fallen():
    sc_fallen.wake()

script sc_fallen():
    sleep_until(pt_start_figthing.is_triggered())
    ${e.F(/^sq_fallen_start(_d)?$/, "sq_fallen_skiff")}
    ${e.F(/^sq_fallen_reinf01/)}
    ${e.F(/^sq_fallen_reinf02/)}
    fallen_done = true

def fallen_cleared():
    return fallen_done

def begin_boss():
    sc_boss.wake()

# The ogre with the Hive, snipers and ground squads; then the reinforcement waves
# one after the other; the boss is down when the ogre falls and the rest is dead.
script sc_boss():
    ${e.P("sq_bossbattle_boss01", /^sq_bossbattle_hive\d+$/, /^sq_bossbattle_(snipers01|snipers02|snipers03)(_\d)?$/, /^sq_bossbattle_ground\d+(_\d)?$/, /^sq_bossbattle_sword_knight(_\d)?$/, "sq_dropship_hive01")}
    ${e.F(/^sq_bossbattle_shrieker(_\d)?$/, /^sq_bossbattle_snipers_reinf\d+(_\d)?$/)}
    ${e.F(/^sq_bossbattle_reinf01_/)}
    ${e.F(/^sq_bossbattle_reinf02_/)}
    ${e.F(/^sq_bossbattle_reinf03_/)}
    wait_fall(sq_bossbattle_boss01__ogre)
    sleep_until(${e.D("sq_bossbattle_boss01", /^sq_bossbattle_hive\d+$/, /^sq_bossbattle_(snipers01|snipers02|snipers03)(_\d)?$/, /^sq_bossbattle_ground\d+(_\d)?$/, /^sq_bossbattle_sword_knight(_\d)?$/, "sq_dropship_hive01")})
    boss_done = true

def boss_cleared():
    return boss_done`;
      },
    },
  ],
};

console.log(JSON.stringify(build(spec)));

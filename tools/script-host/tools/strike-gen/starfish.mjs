// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY, build } from "./build.mjs";

const W = "strike_starfish";
const BL = "enc_blast_starfish";
const RE = "enc_refinery_starfish";
const SH = "enc_ship_starfish";
const SHOW = `def show(o):
    o.set_incoming()
    o.set_active()

def done(o):
    o.set_complete()
    o.clear()`;

const spec = {
  world: W,
  phaseBundle: "strike_starfish",
  start: ["rocketyard", "phase00"],
  pad: 8,
  rootComment: `Sepiks Perfected (world strike_starfish; activity 91 and the weekly, nightfall and playlist strike activities that name the same world). The root starts nothing of its own: it declares the eight phase rows of its bundle (named strike_starfish: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the row names of the content export alone: there is no live capture of this strike. The order is the number in the phase rows' names (phase00 to phase07); which region and encounter each phase plays in is read from the names of the volumes, triggers and objectives its rows carry (a refinery trigger sits in the refinery's phase, the ship entry volume ends the phase before the ship, and so on) and is ours or inferred wherever it says so, never captured. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: rocketyard is slice set 112, refinery 104, blast 0, ship 120). The activity table's start for this strike is a stand-in (the first private slice set, blast); the start here is a reading of ours: the compiler wants the start slice to be the slice of the first phase, and the first phase's objective (phase00, "rocketyard_to_blast") goes from the rocket yard to the blast furnace. Which of the later phases plays in the refinery, the blast furnace or the ship is inferred from the names (see the README).`,
  phases: [
    {
      name: "phase00",
      region: "rocketyard",
      short: "from the rocket yard to the blast furnace",
      comment: `from the rocket yard to the blast furnace. Once the party is ready the activity goes live and the first objective points at the blast furnace; it is done at its volume (the rows name it "rocketyard_to_blast").`,
      objectives: ["obj_s1_phase00_m1"],
      body: `${READY}
obj_s1_phase00_m1.announce()
sleep_until(obj_s1_phase00_m1.reached())
obj_s1_phase00_m1.finish()`,
    },
    {
      name: "phase01",
      region: "refinery",
      short: "the refinery: the trash and the playfight",
      comment: `the refinery's first fight. Two objectives: go to the refinery's volume (m1) and then deal with what lives there (m2). The trash wakes at its volume (pt_wake_trash01), the playfight (Fallen and Hive squads) at its own (pt_wake_playfight01), and the phase ends at the central volume (pt_refinery_central01). The two dialogue triggers (pt_play_s01_xx45, pt_s01_xx40) are not used.`,
      objectives: ["obj_s1_phase01_m1", "obj_s1_phase01_m2"],
      trigs: ["pt_wake_trash01", "pt_wake_playfight01", "pt_refinery_central01"],
      encs: [RE],
      body: `obj_s1_phase01_m1.announce()
sleep_until(pt_wake_trash01.is_triggered())
${RE}.begin_trash()
sleep_until(obj_s1_phase01_m1.reached())
obj_s1_phase01_m1.finish()
obj_s1_phase01_m2.announce()
sleep_until(pt_wake_playfight01.is_triggered())
${RE}.begin_playfight()
sleep_until(${RE}.trash_cleared())
sleep_until(${RE}.playfight_cleared())
sleep_until(pt_refinery_central01.is_triggered())
obj_s1_phase01_m2.finish()`,
    },
    {
      name: "phase02",
      region: "refinery",
      short: "repel the Fallen at the alarm",
      comment: `the refinery's alarm. The alarm line (m02_alarm) plays, the player objective po_repel_fallen01 shows and the objective's kill squads come: three Fallen rounds with a captain major, then the Hive and the suppressors. The objective's encounter binding row (a countdown) and the five dialogue lines (m02_x20 to m02_x60) are not used.`,
      objectives: ["obj_s1_phase02_m1"],
      bare: ["po_repel_fallen01"],
      seqs: ["m02_alarm"],
      encs: [RE],
      defs: SHOW,
      body: `m02_alarm.start()
show(po_repel_fallen01)
obj_s1_phase02_m1.announce()
${RE}.begin_objective()
sleep_until(${RE}.objective_cleared())
done(po_repel_fallen01)
obj_s1_phase02_m1.finish()`,
    },
    {
      name: "phase03",
      region: "blast",
      short: "to the blast furnace",
      comment: `to the blast furnace. One goto objective, done at its volume.`,
      objectives: ["obj_s1_phase03_m1"],
      body: `obj_s1_phase03_m1.announce()
sleep_until(obj_s1_phase03_m1.reached())
obj_s1_phase03_m1.finish()`,
    },
    {
      name: "phase04",
      region: "blast",
      short: "eliminate the Fallen at the blast furnace",
      comment: `the blast furnace. One kill objective ("eliminate fallen"): the ground Fallen, the shanks, the anti-cheese squad and the tank with its dropship. The door object is placed while they stand and removed when they are down; the phase ends when the party reaches the ship's entry volume (pt_d9_ship_entry). The dialogue trigger (pt_play_s01_x100_s01_x110) is not used.`,
      objectives: ["obj_s1_phase04_m1"],
      decls: [["object", "o_cosmo_strike01_door01"]],
      trigs: ["pt_d9_ship_entry"],
      encs: [BL],
      body: `o_cosmo_strike01_door01.create()
obj_s1_phase04_m1.announce()
${BL}.begin_blast()
sleep_until(${BL}.blast_cleared())
o_cosmo_strike01_door01.delete_object()
obj_s1_phase04_m1.finish()
sleep_until(pt_d9_ship_entry.is_triggered())`,
    },
    {
      name: "phase05",
      region: "ship",
      short: "the ship's entrance and its guards",
      comment: `the ship. Two objectives: go to the ship's volume (m1) and then kill the guards at the hangar door (m2: the ship's Fallen, the sweeper and the anti-cheese squads). The hangar door itself (a device) and the dialogue trigger (pt_play_s01_x120) are not written.`,
      objectives: ["obj_s1_phase05_m1", "obj_s1_phase05_m2"],
      encs: [SH],
      body: `obj_s1_phase05_m1.announce()
sleep_until(obj_s1_phase05_m1.reached())
obj_s1_phase05_m1.finish()
obj_s1_phase05_m2.announce()
${SH}.begin_guards()
sleep_until(${SH}.guards_cleared())
obj_s1_phase05_m2.finish()`,
    },
    {
      name: "phase06",
      region: "ship",
      short: "the boss",
      comment: `the boss. One kill objective: the servitor (squad sq_bossbattle_boss01, member __servitor) with its shanks, reinforcements, the dropship and its drop squads and the three cannons with their supports. The phase's objective volume (tv_objective_volume01) has no trigger row and is not used.`,
      objectives: ["obj_s1_phase06_m1"],
      encs: [SH],
      body: `obj_s1_phase06_m1.announce()
${SH}.begin_boss()
sleep_until(${SH}.boss_cleared())
obj_s1_phase06_m1.finish()`,
    },
    {
      name: "phase07",
      region: "ship",
      short: "the end of the strike",
      outro: true,
      comment: `the end of the strike. The phase's one objective is announced and finished and the strike is complete; the lifetime ends the game after the results (30 follows the restored scripts' usage, unverified: the label of the #506 scripts, e.g. cosmo_portal_2, which this folder follows; the restored scripts were not read for this folder).`,
      objectives: ["obj_s1_phase07_m1"],
      body: `obj_s1_phase07_m1.announce()
obj_s1_phase07_m1.finish()
sleep(3)
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: RE,
      header: `The refinery: the encounter of phase01 and phase02, in the bundle ${RE} (slice set 104). The playfight (two Fallen and two Hive squads), the trash (four squads at the first volume and three at the second) and the objective's rounds (fifteen Fallen squads in three rounds with a captain major, four Hive squads and five suppressor squads). Every squad also exists as an _althive variant (the same fight with the Hive standing in): which a run gets is not in the rows, and the variants are not written. Authored from the row names; the order, and which squads belong to which phase, are ours (the number in a name is the round). Not written: the laser webs, the ghost scan cage, the Hive objects and bone traps, the tendril clouds, the six seraph turrets, the doors (devices), the ammo drops, the AI objectives and the squad groups (the rows list no children).`,
      body(e) {
        e.bools.push("trash_done = false", "playfight_done = false", "objective_done = false");
        e.member("sq_objective_fallen03c__captain_major");
        return `def begin_trash():
    sc_trash.wake()

script sc_trash():
    ${e.F(/^sq_trash01_(hive|fallen)\d+$/)}
    ${e.F(/^sq_trash02_fallen\d+$/)}
    trash_done = true

def trash_cleared():
    return trash_done

def begin_playfight():
    sc_playfight.wake()

script sc_playfight():
    ${e.F(/^sq_playfight_(fallen|hive)\d+$/)}
    playfight_done = true

def playfight_cleared():
    return playfight_done

def begin_objective():
    sc_objective.wake()

# Three Fallen rounds (the captain major is in the last); then the Hive and the suppressors.
script sc_objective():
    ${e.F(/^sq_objective_fallen01[a-e]$/)}
    ${e.F(/^sq_objective_fallen02[a-e]$/)}
    ${e.P(/^sq_objective_fallen03[a-c]$/)}
    wait_fall(sq_objective_fallen03c__captain_major)
    sleep_until(${e.D(/^sq_objective_fallen03[a-c]$/)})
    ${e.F(/^sq_objective_hive\d+$/, /^sq_objective_suppressors\d+$/)}
    objective_done = true

def objective_cleared():
    return objective_done`;
      },
    },
    {
      bundle: BL,
      header: `The blast furnace: the encounter of phase04, in the bundle ${BL} (slice set 0). The ground Fallen (left, right, middle, rear and door squads), two shank squads, the anti-cheese squad, the tank (squad sq_tank, member __tank) with its dropship and the turret dropship. Every squad also exists as an _althive variant (with three ogres, sq_ogre01 to 03): which a run gets is not in the rows, and the variants are not written. Authored from the row names; the order is ours. Not written: the eighty Hive objects, the bone traps, the tendril clouds, the turret prefabs (interact turret and seraph turret), the cheese-test monitor and volumes, the ammo drops, the AI objectives and the squad groups (the rows list no children).`,
      body(e) {
        e.bools.push("blast_done = false");
        e.member("sq_tank__tank");
        return `def begin_blast():
    sc_blast.wake()

script sc_blast():
    ${e.F(/^sq_fallen_(left|right|mid|rear|door)\d+$/)}
    ${e.F(/^sq_fallen_shanks\d+$/, "sq_fallen_anticheese01", "sq_dropship_turret")}
    ${e.P("sq_dropship_tank", "sq_tank")}
    wait_fall(sq_tank__tank)
    sleep_until(${e.D("sq_dropship_tank", "sq_tank")})
    blast_done = true

def blast_cleared():
    return blast_done`;
      },
    },
    {
      bundle: SH,
      header: `The ship: the encounter of phase05 and phase06, in the bundle ${SH} (slice set 120). The ship's Fallen, the sweeper and two anti-cheese squads (the guards), and the boss fight: the servitor (squad sq_bossbattle_boss01, member __servitor), two reinforcement squads, a dropship with two drop squads, four shank squads and the three cannons (arc, solar, void) with their supports. Authored from the row names; which squads are the guards and which the boss's is ours (the rows say neither). Not written: the servitor's shield and invulnerability hop-ons, the soul effects, the teleport points, the arena entry volume, the pit and air kill volumes, the quarantine volume, the cheese-test monitors, the tendril clouds, the stim and ammo drops, the AI objectives and the squad groups (the rows list no children).`,
      body(e) {
        e.bools.push("guards_done = false", "boss_done = false");
        e.member("sq_bossbattle_boss01__servitor");
        return `def begin_guards():
    sc_guards.wake()

script sc_guards():
    ${e.F(/^sq_bossbattle_fallen\d+$/, "sq_bossbattle_sweeper01", /^sq_bossbattle_anticheese\d+$/)}
    guards_done = true

def guards_cleared():
    return guards_done

def begin_boss():
    sc_boss.wake()

# The servitor with its shanks and reinforcements, the dropship and the cannons;
# the boss is down when the servitor falls and the rest is dead.
script sc_boss():
    ${e.P("sq_bossbattle_boss01", /^sq_bossbattle_shanks\d+$/, "sq_bossbattle_reinf01", "sq_bossbattle_reinf02")}
    ${e.F("sq_dropship_fallen01", /^sq_bossbattle_dropsquad\d+$/)}
    ${e.F(/^sq_(arc|solar|void)_cannon(_1)?$/, /^sq_bossbattle_cannon_support_/)}
    wait_fall(sq_bossbattle_boss01__servitor)
    sleep_until(${e.D("sq_bossbattle_boss01", /^sq_bossbattle_shanks\d+$/, "sq_bossbattle_reinf01", "sq_bossbattle_reinf02")})
    boss_done = true

def boss_cleared():
    return boss_done`;
      },
    },
  ],
};

console.log(JSON.stringify(build(spec)));

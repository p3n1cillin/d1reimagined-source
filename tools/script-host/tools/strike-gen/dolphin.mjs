// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY, build } from "./build.mjs";

const W = "strike_dolphin_dlc03";
const DC = "enc_dolphin_dome_c_dlc03";
const DH = "enc_dolphin_dome_hive_dlc03";
const AR = "enc_dolphin_array_dlc03";
const P = (n) => `obj_r1_s2_strike2_phase0${n}`;

const spec = {
  world: W,
  phaseBundle: "strike_dolphin_dlc03",
  start: ["dry_sea", "phase00"],
  pad: 14,
  rootComment: `The Will of Crota, the dlc03 world (world strike_dolphin_dlc03; activity 561 and the weekly, nightfall and playlist strike activities that name the same world: 562, 563, 566, 569, 651). The root starts nothing of its own: it declares the nine phase rows of its bundle (named strike_dolphin_dlc03: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export. The live capture (Xbox 360, build 51539) of the original world, cosmo_portal_2, is applied here by analogy only (label: capture of the original world, applied by analogy; the Taken King rework may differ), and there is no capture of this reworked world itself. Its rows follow the same shape as the project's own cosmo_portal_2 script (the objective rows are named obj_r1_s2_strike2_phase0N_mM in both, and the phases hold the same volumes: dome C's central console, the scan codes, the dialogue volumes, the awakening volume), and that world is read here as an analogy only, never as a capture of this one. The order is the number in the phase rows' names (phase00 to phase07); the transition phase phase03_trans is placed after phase03 (inferred, see the README: the original has no counterpart of it, so its place is unconfirmed). In the original, phase04's objective is active in the array (slice set 0) and the party then goes to the Hive dome (80), not back to dome C (72); phase04 here plays in dome C, which is open. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: dry_sea is slice set 88, dome_c 72, dome_hive 80, array 0). The start is dry_sea (88), a reading of ours by the analogy of cosmo_portal_2: phase00's objective goes to dome C and the party has to start outside it. The activity table's own start for this world is a stand-in (the first private slice set, array, 0), which is the region of phase03_trans here; the start here replaces it and has not been checked. Which phases play in dome C and whether phase04 already plays in the Hive dome are inferred from what their rows are named.`,
  phases: [
    {
      name: "phase00",
      region: "dry_sea",
      short: "the walk to dome C",
      comment: `the walk to dome C. Once the party is ready the activity goes live and the first objective points at the dome; the phase ends when the party walks into the objective's volume.`,
      objectives: [P(0) + "_m1"],
      body: `${READY}
${P(0)}_m1.announce()
sleep_until(${P(0)}_m1.reached())
${P(0)}_m1.finish()`,
    },
    {
      name: "phase01",
      region: "dome_c",
      short: "the ground Fallen, upstairs, the central console",
      comment: `dome C, the ground floor. The arrival volumes (pt_md_10_40, pt_cue3_start) are the party arriving; the Fallen squads of the ground floor come on the second of them (four rounds, ours). The objective is announced when the party is upstairs (pt_objective_start01) and the phase ends at the central console (pt_dome_c_central01). What the objective asks (a scan by the Ghost at the console) is our reading of its rows: an object import and a nav point. The Ghost prefab and the nav point are not written.`,
      objectives: [P(1) + "_m1"],
      trigs: ["pt_md_10_40", "pt_cue3_start", "pt_objective_start01", "pt_dome_c_central01"],
      encs: [DC],
      body: `sleep_until(pt_md_10_40.is_triggered())
sleep_until(pt_cue3_start.is_triggered())
${DC}.begin_ground()
sleep_until(${DC}.ground_cleared())
sleep_until(pt_objective_start01.is_triggered())
${P(1)}_m1.announce()
sleep_until(pt_dome_c_central01.is_triggered())
${P(1)}_m1.finish()`,
    },
    {
      name: "phase02",
      region: "dome_c",
      short: "the scan codes, the door and the majors",
      comment: `dome C, the scan codes. When the party has the scan codes (pt_temp_scan_codes01) the door opens (o_auto_door02); at the dialogue volume (pt_dialog_70) the objective is announced and the phase's squads and the two majors come; the objective ends when they are down. Our reading of the rows: the phase has two kill points (ap_kill_major01 and ap_kill_major02) and the encounter two major squads. The action points are not written.`,
      objectives: [P(2) + "_m1"],
      decls: [["object", "o_auto_door02"]],
      trigs: ["pt_temp_scan_codes01", "pt_dialog_70"],
      encs: [DC],
      body: `sleep_until(pt_temp_scan_codes01.is_triggered())
o_auto_door02.set_device_position(1)
sleep_until(pt_dialog_70.is_triggered())
${P(2)}_m1.announce()
${DC}.begin_majors()
sleep_until(${DC}.majors_cleared())
${P(2)}_m1.finish()`,
    },
    {
      name: "phase03",
      region: "dome_c",
      short: "the Fallen drops and the Hive array, then the way to the array",
      comment: `dome C to the array. The first objective is the Fallen drops (three dropships with their drop squads) and the Hive of the array (at the array volume, pt_hive_array); the second is a goto whose player trigger has no volume row of its own: it is bound to the phase's own location row, array (our reading), and sends the party on. The dropships' flight (their pilots and control-point sets), the array's pheromone clouds and tendril clouds, and the array's action point are not written.`,
      objectives: [P(3) + "_m1", P(3) + "_m2"],
      areas: { [P(3) + "_m2"]: "array" },
      decls: [["location", "array"]],
      encs: [DC],
      body: `${P(3)}_m1.announce()
${DC}.begin_array()
sleep_until(${DC}.array_cleared())
${P(3)}_m1.finish()
${P(3)}_m2.announce()
sleep_until(${P(3)}_m2.reached())
${P(3)}_m2.finish()`,
    },
    {
      name: "phase03_trans",
      region: "array",
      short: "the transition at the array",
      comment: `the transition of phase03, at the array. The phase holds a player trigger with no volume row (pt_array, bound to the phase's own location row, array: our reading) and the location row itself, and the array's own encounter (slice set 0): two Fallen overwatch squads, two Hive brawl squads and the Hive interior, spawned at the array's spawn volume (pt_spawn_enemies). Whether this phase comes after phase03, as it is placed here, or before it is not in the rows and is inferred from its name; the phase plays in the array's slice because its location row is the array (inferred).`,
      objectives: [],
      decls: [["player_trigger", "pt_array"], ["location", "array"]],
      userImport: ["pt_array.import_only_bind(array)"],
      encs: [AR],
      body: `${AR}.begin_array()
sleep_until(pt_array.is_triggered())
sleep_until(${AR}.array_cleared())`,
    },
    {
      name: "phase04",
      region: "dome_c",
      short: "the last Fallen squad, the Hive trash, the way to the dome",
      comment: `dome C, the end of its fights. The first objective is the last Fallen squad, with the Hive and Fallen trash that comes at the two trash volumes (pt_hivetrash01, pt_hivetrash02) and the Hive of the basement (ours: the rows hold the basement's Hive, base and ogre squads and no phase for them); the second sends the party on to the Hive dome (pt_strike2_phase04). The dialogue prefab (pf_md_020_30) is not used; the dialogue volume pt_dialog_30 releases the first objective. Whether this phase plays in dome C or already in the Hive dome is not in the rows.`,
      objectives: [P(4) + "_m1", P(4) + "_m2"],
      trigs: ["pt_dialog_30", "pt_strike2_phase04"],
      encs: [DC],
      body: `sleep_until(pt_dialog_30.is_triggered())
${P(4)}_m1.announce()
${DC}.begin_end()
sleep_until(${DC}.end_cleared())
${P(4)}_m1.finish()
${P(4)}_m2.announce()
sleep_until(pt_strike2_phase04.is_triggered())
${P(4)}_m2.finish()`,
    },
    {
      name: "phase05",
      region: "dome_hive",
      short: "the Hive dome: the ground and the hillside",
      comment: `the Hive dome. Two goto objectives, both done at their volumes: the first with the ground Hive (three squads and their reinforcements) and the second with the hillside (Hive, wizards, six exploder thralls, a boomer, cleavers) and the Fallen of the hill (initial, hall ambush, ledge, skirmish, two ogres, Hive and a skiff), which come at the encounter's volumes. The skiff's commands, the flame sequences and the reinforcement timer are not written.`,
      objectives: [P(5) + "_m1", P(5) + "_m1_1"],
      encs: [DH],
      body: `${P(5)}_m1.announce()
${DH}.begin_ground()
sleep_until(${P(5)}_m1.reached())
${P(5)}_m1.finish()
${P(5)}_m1_1.announce()
${DH}.begin_hillside()
sleep_until(${P(5)}_m1_1.reached())
${P(5)}_m1_1.finish()
sleep_until(${DH}.hillside_cleared())`,
    },
    {
      name: "phase06",
      region: "dome_hive",
      short: "the witch, her doppelgangers and the last boss",
      comment: `the boss. The objective (named phase05_m2 in this phase's own rows) is announced, and when the party walks into the awakening volume (pt_awaken_boss01) the witch and her five doppelgangers come in rounds with their knights, thralls, exploders, boomers and wizards and the three waves of adds (ours), then the last boss. The phase ends when the last boss is dead.`,
      objectives: [P(5) + "_m2"],
      trigs: ["pt_awaken_boss01"],
      encs: [DH],
      body: `${P(5)}_m2.announce()
sleep_until(pt_awaken_boss01.is_triggered())
${DH}.begin_boss()
sleep_until(${DH}.boss_dead())
${P(5)}_m2.finish()`,
    },
    {
      name: "phase07",
      region: "dome_hive",
      short: "the end of the strike",
      outro: true,
      comment: `the end of the strike. The phase row holds nothing but its utilities row; when the last boss is down the strike is complete and the lifetime ends the game after the results (30 follows the #506 scripts' usage, e.g. cosmo_portal_2, which this folder follows, unverified; the restored scripts were not read for this folder).`,
      objectives: [],
      body: `sleep(3)
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: DC,
      header: `Dome C: the encounter of phase01 to phase04, in the bundle ${DC} (slice set 72). Fallen squads on the ground floor (initials, captains, shanks, stealth and snipers), the phase-two squads and the two majors, the three Fallen dropships and their drop squads, the Hive of the array (initial, trickle, boomers, drops, melee, shriekers, the final drops and fodder, the ship) with the Fallen initial squads, the last squad, the Hive and Fallen trash that come at the two trash volumes and the Hive of the basement (ogres, base and anchor squads). Authored from the row names; which squad belongs to which phase, and the order inside a phase, are ours (the rows say neither), set by analogy with the cosmo_portal_2 script of this project. Not written: the dropships' flight (their pilots, enter and exit paths), the lasers' and blocking grids' behaviour and their nutblocks, the shrieker spawn objects, the pheromone and tendril clouds, the heavy and special ammo drops, the Ghost prefab, the squad groups (the rows list no children), the AI objectives, the firing areas, the kill volume and the upstairs volume.`,
      body(e) {
        e.bools.push("ground_done = false", "majors_done = false", "array_done = false", "end_done = false");
        e.trig("pt_hivetrash01", "pt_hivetrash02", "pt_hive_array");
        return `def begin_ground():
    sc_ground.wake()

# Four rounds: the initial squads, then the captains, then the stealth squads and
# shanks; the snipers come two at a time with the first three rounds.
script sc_ground():
    ${e.F("sq_fallen_initial01", "sq_fallen_captain01", "sq_fallen_sniper01", "sq_fallen_sniper02")}
    ${e.F("sq_fallen_initial02", "sq_fallen_initial02_major", "sq_fallen_captain02", "sq_fallen_sniper03", "sq_fallen_sniper04")}
    ${e.F("sq_fallen_initial03", "sq_fallen_initial03_major", "sq_fallen_captain03", "sq_fallen_captain03_major", "sq_fallen_sniper05", "sq_fallen_sniper06")}
    ${e.F("sq_fallen_captain05", "sq_fallen_shanks", "sq_fallen_shanks_1", "sq_fallen_stealth", "sq_fallen_stealth_1")}
    ground_done = true

def ground_cleared():
    return ground_done

def begin_majors():
    sc_majors.wake()

script sc_majors():
    ${e.F(/^sq_phase02_initial0[1-4]$/)}
    ${e.F("sq_objective_major00", "sq_objective_major00_adds", "sq_phase02_reinforce01", "sq_phase02_reinforce01_1")}
    ${e.F("sq_objective_major01", "sq_objective_major01_adds", "sq_phase02_reinforce02", "sq_phase02_reinforce02_1")}
    majors_done = true

def majors_cleared():
    return majors_done

def begin_array():
    sc_array.wake()

# The six drop squads in pairs behind their dropships; then the Hive of the array at its volume.
script sc_array():
    ${e.F("sq_dropship_fallen01", "sq_objective_dropsquad01", "sq_objective_dropsquad02")}
    ${e.F("sq_dropship_fallen02", "sq_objective_dropsquad03", "sq_objective_dropsquad04")}
    ${e.F("sq_dropship_fallen03", "sq_objective_dropsquad05", "sq_objective_dropsquad06")}
    sleep_until(pt_hive_array.is_triggered())
    ${e.F(/^sq_array_hive_initial(_[12])?$/, /^sq_array_fallen_initial(_1)?$/, /^sq_array_hive_trickle(_1)?$/)}
    ${e.F(/^sq_array_hive_(boomer|dropsquad|dropsquad_melee|shrieker)(_1)?$/)}
    ${e.F(/^sq_array_hive_dropsquad_final(_[12])?$/, /^sq_array_hive_dropsquad_final_fodder(_1)?$/, "sq_array_hive_ship")}
    array_done = true

def array_cleared():
    return array_done

def begin_end():
    sc_end.wake()

# The last Fallen squad, then the Hive trash at the first trash volume and the rest,
# with the Fallen trash and its two bosses, at the second; then the basement's Hive.
script sc_end():
    ${e.F("sq_objective_endsquad")}
    sleep_until(pt_hivetrash01.is_triggered())
    ${e.F(/^sq_hive_trash0[0-2]$/)}
    sleep_until(pt_hivetrash02.is_triggered())
    ${e.F(/^sq_hive_trash0[3-6]$/, /^sq_fallen_trash(05|06|_boss01|_boss02|_door)$/)}
    ${e.F(/^sq_hive_initial(_[12])?$/, /^sq_hive_initial_ogre(_[12])?$/, /^sq_hive_initial_reinforce(_1)?$/)}
    ${e.F(/^sq_base_(fallen|anchor|hive|final_hive)(_[0-3])?$/)}
    end_done = true

def end_cleared():
    return end_done`;
      },
    },
    {
      bundle: AR,
      header: `The array: the encounter of phase03_trans, in the bundle ${AR} (slice set 0). Two Fallen overwatch squads, two Hive brawl squads and the Hive interior, spawned at the spawn volume (pt_spawn_enemies). Authored from the row names; the order is ours. Not written: the AI objective (obj_all).`,
      body(e) {
        e.bools.push("array_done = false");
        e.trig("pt_spawn_enemies");
        return `def begin_array():
    sc_array.wake()

script sc_array():
    sleep_until(pt_spawn_enemies.is_triggered())
    ${e.F(/^sq_fallen_overwatch(_1)?$/, /^sq_hive_brawl(_1)?$/, "sq_hive_interior")}
    array_done = true

def array_cleared():
    return array_done`;
      },
    },
    {
      bundle: DH,
      header: `The Hive dome: the encounter of phase05 and phase06, in the bundle ${DH} (slice set 80). Ground Hive (three squads and their reinforcements), the hillside (Hive, wizards, six exploder thralls, a boomer, cleavers), the Fallen of the hill (four initial squads, four hall ambushes, the ledge, four skirmish squads, two ogres, two Hive squads and a skiff with its pilot), the witch (sq_bossbattle_boss01, her member wizard01) with five doppelgangers (boss02 to boss06) and the squads that come with each round, the three waves of adds (with their anchors), the thralls and exploder thralls, and the last boss (sq_finalboss). Authored from the row names (a wizard member and members named doppleganger); which squads come with which round, and the order, are ours. Not written: the skiff's four commands, the reinforcement timer, the pheromone and tendril clouds, the Hive lock and arena door controller objects, the boss's heavy and special ammo drops, the invincibility and debuff-removal hop-ons, the Ghost prefab, the boss room's volume, the teleport, the AI objectives (the witch intro, battle and doppelganger objectives, the hill's, the adds' and the boss's), the debuff filter, the squad groups (the rows list no children).`,
      body(e) {
        e.bools.push("hillside_done = false", "boss_done = false");
        e.trig("pt_fallen_hill_spawn", "pt_fallen_hill_start_skirmish", "pt_fallen_hill_skiff_drop", "pt_spawn_boss_init", "pt_spawn_boss_attack01", "pt_hill01", "pt_final_hillside", "pt_spawn_boss_attack02", "pt_boss_fight");
        e.member("sq_bossbattle_boss01__wizard01");
        for (const n of [2, 3, 4, 5, 6]) e.member(`sq_bossbattle_boss0${n}__doppleganger`);
        e.member("sq_finalboss__boss");
        const rounds = [
          { boss: 2, sq: ["sq_bossbattle_knight01", "sq_bossbattle_knight01x2", "sq_bossbattle_hive01", "sq_bossbattle_exploder1", "sq_bossbattle_melee1", "sq_bossbattle_boomer1", "sq_bossbattle_boomer1_major", "sq_bossbattle_wizard1", /^sq_boss_(add|anchor)_wave1(_\d)?$/] },
          { boss: 3, sq: ["sq_bossbattle_knight02", "sq_bossbattle_knight02x2", "sq_bossbattle_hive02", "sq_bossbattle_exploder2", "sq_bossbattle_melee2", "sq_bossbattle_boomer2", "sq_acolytes1"] },
          { boss: 4, sq: ["sq_bossbattle_knight03", "sq_bossbattle_knight03x2", "sq_bossbattle_hive03", "sq_bossbattle_exploder3", "sq_bossbattle_melee3", "sq_bossbattle_boomer3", "sq_bossbattle_boomer4", "sq_bossbattle_boomer4_major", "sq_bossbattle_wizard1_major", "sq_acolytes2", /^sq_boss_(add|anchor)_wave2(_\d+)?$/] },
          { boss: 5, sq: ["sq_bossbattle_knight04", "sq_bossbattle_knight04x2", "sq_bossbattle_hive04", "sq_bossbattle_exploder4", "sq_bossbattle_boomer5", "sq_bossbattle_boomer5_major", "sq_bossbattle_wizard2", "sq_acolytes3", /^sq_boss_thrall(_\d+)?$/, /^sq_boss_expl_thrall(_\d+)?$/] },
          { boss: 6, sq: ["sq_bossbattle_boomer6", "sq_bossbattle_boomer7", "sq_bossbattle_wizard2_major", /^sq_boss_(add|anchor)_wave3$/] },
        ];
        const round = (r, i) => `    # round ${i + 1}: the doppelganger sq_bossbattle_boss0${r.boss} with its squads
    ${e.P(...r.sq)}
    ${e.P(`sq_bossbattle_boss0${r.boss}`)}
    wait_fall(sq_bossbattle_boss0${r.boss}__doppleganger)
    sleep_until(${e.D(...r.sq)})`;
        return `def begin_ground():
    sc_ground.wake()

script sc_ground():
    ${e.F("sq_ground_hive01")}
    ${e.F("sq_ground_hive02", "sq_ground_hive03")}
    ${e.F("sq_ground_reinforce")}

def begin_hillside():
    sc_hillside.wake()

# The Fallen of the hill at their volumes; the Hive of the hillside at the attack volumes in the order
# of their names (ours).
script sc_hillside():
    sleep_until(pt_fallen_hill_spawn.is_triggered())
    ${e.F(/^sq_hill_fallen_(initial|hall_ambush)$/, "sq_hill_fallen_ledge")}
    sleep_until(pt_fallen_hill_start_skirmish.is_triggered())
    ${e.F(/^sq_hill_fallen_(skirmish|hive)$/, /^sq_hill_fallen_ogre(_1)?$/)}
    sleep_until(pt_fallen_hill_skiff_drop.is_triggered())
    ${e.F("sq_hill_fallen_skiff")}
    sleep_until(pt_spawn_boss_attack01.is_triggered())
    ${e.F("sq_hillside_hive01", "sq_hillside_hive02")}
    sleep_until(pt_hill01.is_triggered())
    ${e.F("sq_hillside_hive03", "sq_hillside_hive04", "sq_hillside_thrall01", "sq_hillside_thrall02", "sq_hillside_thrall03", "sq_hillside_cleavers")}
    sleep_until(pt_spawn_boss_attack02.is_triggered())
    ${e.F("sq_hillside_wizards", "sq_hillside_thrall04", "sq_hillside_thrall05", "sq_hillside_thrall06", "sq_hillside_boomer01", "sq_hillside_reinforce")}
    sleep_until(pt_final_hillside.is_triggered())
    hillside_done = true

def hillside_cleared():
    return hillside_done

def begin_boss():
    sc_boss.wake()

# The witch first, then the five doppelgangers in rounds, each with the squads that come with it, then
# the last boss.
script sc_boss():
    ${e.P("sq_bossbattle_boss01")}
    wait_fall(sq_bossbattle_boss01__wizard01)
${rounds.map(round).join("\n")}
    ${e.P("sq_finalboss")}
    wait_fall(sq_finalboss__boss)
    boss_done = true

def boss_dead():
    return boss_done`;
      },
    },
  ],
};

console.log(JSON.stringify(build(spec)));

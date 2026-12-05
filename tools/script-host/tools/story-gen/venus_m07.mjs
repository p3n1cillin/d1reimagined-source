// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY, build } from "../strike-gen/build.mjs";
import { HDR, comment } from "../strike-gen/lib.mjs";

export const W = "act_venus_m07_northern_tides";
const SOUTH = "enc_south_tides_m07";
const NORTH = "enc_north_tides_m07";

const WARPGATE = `${HDR.trim()}
#
# es\\${W}\\${W}_warpgate.esu
#
${comment(`The mega warpgate prefab as the bundle keeps it (rows vex_mega_warpgate.warpgate_large_animated, and the gate's squad vex_mega_warpgate.sq_vex_warpgate_large): the animated gate object, which one run of the live capture shows change just before the mission completes. The script places the object; the animation, the gate's squad and its member are not written. Our name for the class.`)}

object warpgate_large_animated

def arm():
    warpgate_large_animated.create()
`;

const ALTAR = `${HDR.trim()}
#
# es\${W}\${W}_altar.esu
#
${comment(`The boss pillar's altar as the phase keeps it (row pf_boss_pillar.o_altar; the pillar's AI objective, volume, firing area and monitor are not written): the altar object, which one run of the live capture shows change with the summon objective. The script places it. Our name for the class.`)}

object o_altar

def arm():
    o_altar.create()
`;

export const spec = {
  world: W,
  phaseBundle: W,
  start: ["0x8E80D8BE", "phase_complex_scan_node"],
  pad: 34,
  extraClasses: [[`${W}_warpgate`, WARPGATE], [`${W}_altar`, ALTAR]],
  encountersComment: `The encounters are the mission's own bundles, each in the file named for its bundle (the FNV-1 of the file name is the bundle's group id; the names were recovered by hashing candidates against the export's group ids, see the README). Which phase and objective a squad belongs to is ours; that one run of the live capture serves it, and in which order, is capture (see the README).`,
  rootComment: `Eye of a Gate Lord (world ${W}; activity 193 and the activities that name the same world). The root starts nothing of its own: it declares the five phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export; the start slice, the objective order and the slice sequence come from one run of the live capture (Xbox 360, build 51539) of this same world (provenance label capture); the place of the last phase (phase_northern_tides_outro) is inferred; the flow inside a phase is read from row names and is ours or inferred wherever it says so. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences, its cinematics and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: complex is slice set 32, southern_tides 168 and northern_tides 104; slice set 24, the start, has no name found and is written by its region hash). One run of the live capture (Xbox 360, build 51539; label capture) shows the party start in slice 24 and move 24, 72, 32, 224, 168, 104. A phase's region here is the slice its first objective is served in in that run. The capture is of one run: it gives the order and the slices, not timings, and no timing is taken from it.`,
  sliceNote: "# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants",
  phases: [
    {
      name: "phase_complex_scan_node",
      region: "0x8E80D8BE",
      short: "scan the Vex node (the start)",
      comment: `the start, so once the party is ready the activity goes live here. One objective, the scan of a Vex node (it has no trigger of its own and an encounter binding row of its own, not written): one run of the live capture shows it served in slices 24, 72 and 32. What completes it is not observed: the 10 s wait is an open value, a placeholder of ours. The phase's monitor (pm_northern_tides) is declared; what it does is not written.`,
      objectives: ["pf_vex_node01"],
      monitors: ["pm_northern_tides"],
      decls: [["location", "northern_tides"]],
      body: `${READY}
pf_vex_node01.announce()
sleep(10)  # open value: ours, nothing observed says what the scan needs
pf_vex_node01.finish()`,
    },
    {
      name: "phase_southern_tides_goto",
      region: "complex",
      short: "goto the Northern Tides",
      comment: `the Southern Tides. One objective, goto the Northern Tides (a volume with its own trigger): one run of the live capture shows it served in slices 32, 224 and 168. The vex-gate pocket's squads of ${SOUTH} (served on the entry to 168, during this objective) are placed as it starts, in the order that run shows them activate, each group behind its trigger (ours: the groups and which trigger starts each are read from the names). The phase's own trigger (pt_southern_tides, bound to the phase's location row) is declared; what it does is not observed.`,
      objectives: ["pf_goto_northern_tides"],
      decls: [["location", "southern_tides"], ["player_trigger", "pt_southern_tides"]],
      userImport: ["pt_southern_tides.import_only_bind(southern_tides)"],
      encs: [SOUTH],
      body: `pf_goto_northern_tides.announce()
${SOUTH}.begin_pocket()
sleep_until(pf_goto_northern_tides.reached())
pf_goto_northern_tides.finish()`,
    },
    {
      name: "phase_northern_tides_ascend_steps",
      region: "southern_tides",
      short: "ascend the steps",
      comment: `the steps up to the boss. One objective (it has no trigger of its own): active in slice 168 and done after the party enters 104. The phase's own trigger (pt_top_stairs, volume tv_top_stairs) is what the script waits on (ours, read from the names). The first transition squad of ${NORTH} is placed as the objective starts (one run of the live capture shows it then); the hill squads (the middle hill and the top hill, each with its cloud, in the order that run shows) are placed behind the stairs triggers (ours: which trigger starts which is read from the names).`,
      objectives: ["pf_ascend_steps"],
      trigs: ["pt_top_stairs"],
      encs: [NORTH],
      body: `pf_ascend_steps.announce()
${NORTH}.begin_ascent()
sleep_until(pt_top_stairs.is_triggered())
pf_ascend_steps.finish()`,
    },
    {
      name: "phase_northern_tides_boss",
      region: "northern_tides",
      short: "summon and kill the Gatekeeper",
      comment: `the boss, slice 104. Two objectives in the order one run of the live capture shows them: summon the Gatekeeper and kill the Gatekeeper. The altar (pf_boss_pillar.o_altar; one run of the live capture shows its row change with the summon objective) is placed as the summon starts (ours) and what completes the summon is not observed: the 10 s wait is an open value, a placeholder of ours. The kill places the boss (sq_boss, member __ultra_minotaur; the invincible hop-on that run shows near it is not written), the adds with their goblins and the hobgoblins with their clouds, in the order that run shows, and is done once the boss is dead (ours: which squads it counts is not observed). The mega warpgate (one run of the live capture shows its object change just before the mission completes) is placed after the kill. The phase's monitors, firing area and respawn trigger group are not written.`,
      objectives: ["pf_summon_gatekeeper", "pf_kill_gatekeeper"],
      instances: [[`${W}_altar`, "pf_boss_pillar"]],
      encs: [NORTH],
      body: `pf_summon_gatekeeper.announce()
pf_boss_pillar.arm()
sleep(10)  # open value: ours, nothing observed says what summons the Gatekeeper
pf_summon_gatekeeper.finish()
pf_kill_gatekeeper.announce()
${NORTH}.begin_boss()
sleep_until(${NORTH}.boss_cleared())
${NORTH}.arm_warpgate()
pf_kill_gatekeeper.finish()`,
    },
    {
      name: "phase_northern_tides_outro",
      region: "northern_tides",
      short: "the end (inferred last)",
      outro: true,
      comment: `the end of the mission. Inferred: the phase row has no objective and no other row; it is placed last (one run of the live capture shows the activity completing after the boss). The phase waits a short time and completes the activity. The lifetime then ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder).`,
      objectives: [],
      body: `sleep(3)  # open value: ours
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: SOUTH,
      header: `The vex-gate pocket: the bundle ${SOUTH} (slice set 168). Written: the squads one run of the live capture shows activate on the entry to 168, in that order (the pocket's goblins, the first gate's goblins and anchor, the second gate's harpies and goblins and the third gate's goblins, the later goblins, the fifth gate and the sixth gate's harpies) and the pocket and gate triggers with their volumes (pt_pocket, pt_gate01 to pt_gate03). Not written: the snipers, the reinforcements, the north tides snipers and hydra, the warp gate prefabs and their squads, the pocket monitor, the kill volumes, the squad groups (the rows list no children) and the candy objects: one run of the live capture does not show them change and what places them is not in the rows.`,
      body(e) {
        e.bools.push("pocket_done = false");
        e.trig("pt_pocket", "pt_gate01", "pt_gate02", "pt_gate03");
        const g = ["sq_hco_goblins", "sq_pocket_goblins01", "sq_pocket_goblins02"];
        const g1 = ["sq_gate01_goblins", "sq_gate01_anchor"];
        const g2 = ["sq_gate02_harpies", "sq_gate03_goblins", "sq_gate02_goblins"];
        const g3 = ["sq_gate03_goblins_a", "sq_gate05_anchor", "sq_gate05_goblins", "sq_gate06_harpies"];
        return `def begin_pocket():
    sc_pocket.wake()

# The groups in the order one run of the live capture shows them activate; which trigger starts which group is ours.
script sc_pocket():
    sleep_until(pt_pocket.is_triggered())
    ${e.P(...g)}
    sleep_until(pt_gate01.is_triggered())
    ${e.P(...g1)}
    sleep_until(pt_gate02.is_triggered())
    ${e.P(...g2)}
    sleep_until(pt_gate03.is_triggered())
    ${e.P(...g3)}
    ${e.P("sq_gate03_goblins_b")}
    pocket_done = true`;
      },
    },
    {
      bundle: NORTH,
      header: `The boss group: the bundle ${NORTH} (slice set 104). Written: the squads one run of the live capture shows activate, in that order (the first transition squad, the middle hill and its cloud, the top hill and its cloud, the boss, the adds' cloud and the three boss goblin squads, the left hobgoblin and the two right hobgoblins with their clouds), the stairs, hill and transition triggers with their volumes (pt_btm_stairs, pt_mid_stairs, pt_top_hill, pt_transition) and the mega warpgate prefab (vex_mega_warpgate: the animated object). Not written: the harpies and snipers of the boss and the hills, the fourth boss goblin squad, the back transition squad, the bottom hill squad, the roar sequence and the object, the invincible hop-on and the boss and clear filters, the warpgate's squad and its member, the kill volume, the squad groups (the rows list no children) and the candy objects: one run of the live capture does not show them change and what places them is not in the rows.`,
      extraDecls: [`${W}_warpgate vex_mega_warpgate`],
      body(e) {
        e.bools.push("boss_done = false");
        e.trig("pt_btm_stairs", "pt_mid_stairs", "pt_top_hill", "pt_transition");
        e.member("sq_boss__ultra_minotaur");
        const adds = ["sq_cloud_adds", "sq_boss_goblins01", "sq_boss_goblins02", "sq_boss_goblins03"];
        const hobs = ["sq_boss_hobgoblin_left", "sq_boss_hobgoblin_right01", "sq_boss_hobgoblin_right02", "sq_cloud_left_hobgoblin", "sq_cloud_right_hobgoblin01", "sq_cloud_right_hobgoblin02"];
        return `def begin_ascent():
    sc_ascent.wake()

# The squads in the order one run of the live capture shows them activate; which trigger starts which hill is ours.
script sc_ascent():
    ${e.P("sq_transition_front")}
    sleep_until(pt_mid_stairs.is_triggered())
    ${e.P("sq_cloud_mid_hill", "sq_mid_hill01", "sq_mid_hill02")}
    sleep_until(pt_top_hill.is_triggered())
    ${e.P("sq_cloud_top_hill", "sq_top_hill01", "sq_top_hill02")}

def begin_boss():
    sc_boss.wake()

script sc_boss():
    ${e.P("sq_boss")}
    ${e.P(...adds)}
    ${e.P(...hobs)}
    sleep_until(${e.D("sq_boss")})
    boss_done = true

def boss_cleared():
    return boss_done

def arm_warpgate():
    vex_mega_warpgate.arm()`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("venus_m07.mjs")) console.log(JSON.stringify(build(spec)));

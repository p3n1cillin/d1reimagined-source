// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY, build } from "./build.mjs";

const W = "strike_lobster";
const RU = "enc_ruins_lobster";
const DS = "enc_dig_site_lobster";
const EN = "enc_engineering_lobster";

const SHOW = `def show(o):
    o.set_incoming()
    o.set_active()

def done(o):
    o.set_complete()
    o.clear()`;

const spec = {
  world: W,
  phaseBundle: "strike_lobster_activity",
  start: ["0x1AD5E415", "engineering_phase"], // the region hash of the public slice set 120 (its name was not found)
  pad: 24,
  carry: "Used by the dig site's one carry prefab (pf_vex_carry_digsite).",
  rootComment: `The Nexus (world strike_lobster; activity 558 and the weekly, nightfall and playlist strike activities that name the same world: 559, 560, 565, 568, 650). The root starts nothing of its own: it declares the five phase rows of its bundle (named strike_lobster_activity: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export. The phase rows are named for what they hold and carry no number. The order, the start slice and the slices come from the live capture (Xbox 360, build 51539) of the ORIGINAL world of this strike, venus_portal_1, not of this world, applied by analogy (the world's slice table and the five phase names are the same): engineering, the walk from engineering to the dig site (engineering_trans_phase), the dig site, the ruins and the end phase last; the Taken King rework may differ. The flow inside a phase is read from row names and is ours. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: dig_site is slice set 40, engineering 56, vex_ruins 216; the public slice set 120 has no name found and is written as its region hash). The live capture of the original world (venus_portal_1, Xbox 360, build 51539; label: capture of the original world, applied by analogy) starts in the public slice set 120 and moves 120, 56, 40, 216. The first phase plays in the start slice (its goto is active in 120 and ends in engineering); the transition plays in engineering, the dig site phase in the dig site, the ruins and the end phase in the ruins: which phase sits in which slice is inferred from that sequence. The activity table's own start for this world is a stand-in (the first private slice set, archive, 0).`,
  phases: [
    {
      name: "engineering_phase",
      region: "0x1AD5E415",
      short: "engineering: the floors and the objective squads",
      comment: `engineering, the first phase: once the party is ready the activity goes live. Two objectives: the bubble objective (a goto bound to the phase's own location row, engineering, since the phase has a player trigger for it and no volume row; done at its trigger), then kill the engineering squads (kill_squad_engineering). The Taken variant of the kill objective (kill_squad_engineering_taken) is not written. The entrance volume (pt_engineering_entrance01) releases the floors' Fallen. The portal's end door (an object of the phase) and the nav points are not written.`,
      objectives: ["engineering_bubble_objective", "kill_squad_engineering"],
      areas: { engineering_bubble_objective: "engineering" },
      decls: [["location", "engineering"]],
      trigs: ["pt_engineering_entrance01"],
      encs: [EN],
      defs: SHOW,
      body: `${READY}
engineering_bubble_objective.announce()
sleep_until(pt_engineering_entrance01.is_triggered())
${EN}.begin_floors()
sleep_until(engineering_bubble_objective.reached())
engineering_bubble_objective.finish()
kill_squad_engineering.announce()
${EN}.begin_objective()
sleep_until(${EN}.objective_cleared())
kill_squad_engineering.finish()
sleep_until(${EN}.floors_cleared())`,
    },
    {
      name: "engineering_trans_phase",
      region: "engineering",
      short: "the transition into engineering",
      comment: `the walk from engineering to the dig site (the capture of the original world, applied by analogy). One objective without a volume (obj_generic_engineering), done when a player is in the phase's bubble monitor (pm_bubble_dig_site). The phase's location row is the dig site, the destination; the phase plays in engineering's slice. Its action point (ap_dig_site) is not written.`,
      objectives: ["obj_generic_engineering"],
      monitors: ["pm_bubble_dig_site"],
      body: `obj_generic_engineering.announce()
sleep_until(pm_bubble_dig_site.test_any_inside())
obj_generic_engineering.finish()`,
    },
    {
      name: "dig_site_phase",
      region: "dig_site",
      short: "the dig site: waves, the carry and the pad",
      comment: `the dig site. Three objectives in the order their names give: go to the dig site (done at its volume; the first strike squads fight on the way), carry (the dig site's carry prefab, pf_vex_carry_digsite: the party uses its interact object once) and the pad (the pad's counter squads fight and are to be dead). The suicide, hydra and music volumes of the encounter release the waves. The pad's altar, volume and monitor, the pad's action point and the door device are not written.`,
      objectives: ["trigger_volume_dig_site", "carry_objective", "pad_objective"],
      encs: [DS],
      body: `trigger_volume_dig_site.announce()
${DS}.begin_approach()
sleep_until(trigger_volume_dig_site.reached())
trigger_volume_dig_site.finish()
carry_objective.announce()
${DS}.arm_carry()
sleep_until(${DS}.carry_used())
carry_objective.finish()
pad_objective.announce()
${DS}.begin_pad()
sleep_until(${DS}.pad_cleared())
pad_objective.finish()
sleep_until(${DS}.approach_cleared())`,
    },
    {
      name: "ruins_phase",
      region: "vex_ruins",
      short: "the ruins: the ledge, the relics and the boss",
      comment: `the ruins. Four objectives in the order the phase's names read: go to the ruins (done at its volume), the word objective (the ledge's squads), the relic objective (the warp storms and the three strike waves, the party's work on the relics) and kill the squad (the ultra hydra with its six guards; squad sq_boss, member __ultra_hydra). What the word and the relic objectives are, beyond their names, is not in the rows and is ours: the relics (four objects with shatter and well hop-ons), the three wells of light and the Vex block doors are not written. The Taken set of the ruins is not written.`,
      objectives: ["trigger_volume_ruins", "word_objective", "relic_objective", "kill_squad_ruins"],
      encs: [RU],
      body: `trigger_volume_ruins.announce()
sleep_until(trigger_volume_ruins.reached())
trigger_volume_ruins.finish()
word_objective.announce()
${RU}.begin_ledge()
sleep_until(${RU}.ledge_cleared())
word_objective.finish()
relic_objective.announce()
${RU}.begin_waves()
sleep_until(${RU}.waves_cleared())
relic_objective.finish()
kill_squad_ruins.announce()
${RU}.begin_boss()
sleep_until(${RU}.boss_cleared())
kill_squad_ruins.finish()`,
    },
    {
      name: "end_phase",
      region: "vex_ruins",
      short: "the end of the strike",
      outro: true,
      comment: `the end of the strike. The phase row holds nothing but its utilities row; when the ultra hydra is down the strike is complete and the lifetime ends the game after the results (30 follows the #506 scripts' usage, e.g. cosmo_portal_2, which this folder follows, unverified; the restored scripts were not read for this folder).`,
      objectives: [],
      body: `sleep(3)
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: DS,
      header: `The dig site: the encounter of dig_site_phase, in the bundle ${DS} (slice set 40). Ten strike squads (sq_strike01 to 10, with the three parts of the fifth), the three pad counter squads and the carry prefab (pf_vex_carry_digsite). Every squad also has a _taken copy (the Taken set; the rows hold both and no rule picking one); the plain set is placed, ours. Authored from the row names; the order, and which squad belongs to which volume, are ours. Not written: the three Vex clouds (cloud squads with their cloud members), the Taken polyps and Blight prefabs, the pad prefab (altar, volume, monitor, AI objective), the turret prefab, the mines, the ammo drops, the Vex shield, the door device, the candy objects, the bubble monitor, the shenanigans volume and monitor, the kill volumes and the AI objectives.`,
      extraDecls: ["strike_lobster_carry pf_vex_carry_digsite"],
      body(e) {
        e.bools.push("approach_done = false", "pad_done = false");
        e.trig("pt_dig_site_suicide", "pt_dig_site_hydra", "pt_dig_site_music");
        return `def begin_approach():
    sc_approach.wake()

# The first waves, the suicide volume's, then the hydra volume's and the last ones.
script sc_approach():
    ${e.F("sq_strike01", "sq_strike02", "sq_strike03", "sq_strike04")}
    sleep_until(pt_dig_site_suicide.is_triggered())
    ${e.F("sq_strike05a", "sq_strike05b", "sq_strike05c", "sq_strike06", "sq_strike07")}
    sleep_until(pt_dig_site_hydra.is_triggered())
    ${e.F("sq_strike08", "sq_strike09", "sq_strike10")}
    approach_done = true

def approach_cleared():
    return approach_done

def arm_carry():
    pf_vex_carry_digsite.arm()

def carry_used():
    return pf_vex_carry_digsite.used()

def begin_pad():
    sc_pad.wake()

script sc_pad():
    ${e.F(/^sq_pad_counter[123]$/)}
    pad_done = true

def pad_cleared():
    return pad_done`;
      },
    },
    {
      bundle: EN,
      header: `Engineering: the encounter of engineering_phase, in the bundle ${EN} (slice set 56). The second floor's five Fallen squads, the first floor's eight (with three second parts) and the eight objective squads. Every squad also has a _taken copy (the plain set is placed, ours). Authored from the row names; the order, and which squad belongs to which objective, are ours. Not written: the Taken polyps and Blight prefabs, the turret prefab, the mines, the ammo drops, the candy objects, the bubble monitor, the kill volumes and the AI objectives (obj_engineering_strike and its _phase and _taken variants).`,
      body(e) {
        e.bools.push("floors_done = false", "objective_done = false");
        return `def begin_floors():
    sc_floors.wake()

script sc_floors():
    ${e.F(/^sq_floor1_fallen0[1-8]a?$/)}
    ${e.F(/^sq_floor2_fallen0[1-5]$/)}
    floors_done = true

def floors_cleared():
    return floors_done

def begin_objective():
    sc_objective.wake()

script sc_objective():
    ${e.F(/^sq_objective0[1-8]$/)}
    objective_done = true

def objective_cleared():
    return objective_done`;
      },
    },
    {
      bundle: RU,
      header: `The ruins: the encounter of ruins_phase, in the bundle ${RU} (slice set 216, the region vex_ruins). The four ledge squads, the three warp storms (members __storm), the nine strike squads (sq_strike01_4, _6, _8 and the same for 02 and 03) and the boss (squad sq_boss, member __ultra_hydra) with its six guards. Every squad also has a _taken copy (the plain set is placed, ours). Authored from the row names; the order, and which squad belongs to which objective, are ours. Not written: the four Blight prefabs, the relics (four objects with their filters and shatter and well hop-ons), the three wells of light with their monitors and volumes, the four Vex block doors and their objects, the ring, aperture, step and Taken area-effect objects, the mines, the turret prefab, the ammo drops, the candy objects, the quarantine and numbered monitors and volumes, the boss's invincibility, shield and void-mark hop-ons, the safe volume and the AI objectives.`,
      body(e) {
        e.bools.push("ledge_done = false", "waves_done = false", "boss_done = false");
        e.trig("pt_ledge", "pt_kickoff");
        e.member("sq_boss__ultra_hydra");
        e.member("warpstorm01__storm");
        e.member("warpstorm02__storm");
        e.member("warpstorm03__storm");
        return `def begin_ledge():
    sc_ledge.wake()

script sc_ledge():
    sleep_until(pt_ledge.is_triggered())
    ${e.F(/^sq_ruins_ledge0[1-4]$/)}
    ledge_done = true

def ledge_cleared():
    return ledge_done

def begin_waves():
    sc_waves.wake()

# The kick-off volume releases the warp storms and the three strike waves, one after the other.
script sc_waves():
    sleep_until(pt_kickoff.is_triggered())
    ${e.F(/^warpstorm0[123]$/)}
    ${e.F(/^sq_strike01_[468]$/)}
    ${e.F(/^sq_strike02_[468]$/)}
    ${e.F(/^sq_strike03_[468]$/)}
    waves_done = true

def waves_cleared():
    return waves_done

def begin_boss():
    sc_boss.wake()

script sc_boss():
    ${e.P("sq_boss", /^sq_boss_guard0[1-6]$/)}
    wait_fall(sq_boss__ultra_hydra)
    sleep_until(${e.D("sq_boss", /^sq_boss_guard0[1-6]$/)})
    boss_done = true

def boss_cleared():
    return boss_done`;
      },
    },
  ],
};

console.log(JSON.stringify(build(spec)));

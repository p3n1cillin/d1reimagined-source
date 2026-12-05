// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY, build } from "./build.mjs";

const W = "strike_oath";
const BR = "enc_oath_bridge";
const BU = "enc_oath_bunker";
const SI = "enc_oath_silo";

const SHOW = `def show(o):
    o.set_incoming()
    o.set_active()

def done(o):
    o.set_complete()
    o.clear()`;

const spec = {
  world: W,
  phaseBundle: "strike_oath",
  start: ["bridge", "phase_gotobunker"],
  pad: 18,
  rootComment: `The Wretched Eye (world strike_oath; activity 90 and the weekly, nightfall and playlist strike activities that name the same world). The root starts nothing of its own: it declares the eight phase rows of its bundle (named strike_oath: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the row names of the content export alone: there is no live capture of this strike, so the order below is read from the phase rows' own names and from where the encounters sit (the bridge, the bunker and the silo are the three encounter bundles, in that order of the names the objectives carry) and is ours or inferred wherever it says so, never captured. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: bridge is slice set 24, bunker 32, silo 128). The activity table's start for this strike is a stand-in (the first private slice set, blast); the start here is a reading of ours: the compiler wants the start slice to be the slice of the first phase, and the first phase goes to the bunker from the bridge, where the first encounter (enc_oath_bridge) is. Each later phase plays in the slice of the region its encounter is in.`,
  phases: [
    {
      name: "phase_gotobunker",
      region: "bridge",
      short: "across the bridge to the bunker",
      comment: `from the bridge to the bunker. Once the party is ready the activity goes live and the first objective points at the bunker. The Fallen hold the bridge (defenders, attackers and a landing squad) and a reinforcement drop comes when the party reaches the reinforcement volume (pt_reinforce); the objective ends at the dialogue trigger by the bunker (pt_talkytalky). The Hive set of the bridge (sq_oath_h_*) is the same fight with the other faction and is not written: which one a run gets is not in the rows.`,
      bare: ["pobj_gotobunker"],
      trigs: ["pt_talkytalky"],
      encs: [BR],
      defs: SHOW,
      body: `${READY}
show(pobj_gotobunker)
${BR}.begin_bridge()
sleep_until(${BR}.bridge_cleared())
sleep_until(pt_talkytalky.is_triggered())
done(pobj_gotobunker)`,
    },
    {
      name: "phase_hubbunker",
      region: "bunker",
      short: "clear the bunker, then to the mid-boss",
      comment: `the bunker. Two objectives: the bunker itself (the Fallen outside, then inside, with the two ambushes at the side halls) and then the way to the mid-boss, which is done when the party is at the inner door (the encounter's pm_inner_door). The outer and inner lock triggers of the phase (the doors' messages) and the fake door action point are not written.`,
      bare: ["pobj_hubbunker", "pobj_gotomidboss"],
      encs: [BU],
      defs: SHOW,
      body: `show(pobj_hubbunker)
${BU}.begin_outside()
sleep_until(${BU}.outside_cleared())
${BU}.begin_inside()
sleep_until(${BU}.inside_cleared())
done(pobj_hubbunker)
show(pobj_gotomidboss)
sleep_until(${BU}.at_inner_door())
done(pobj_gotomidboss)`,
    },
    {
      name: "phase_midboss",
      region: "bunker",
      short: "the mid-boss",
      comment: `the mid-boss. One kill objective (the Fallen variant, pobj_midboss_fallen): the captain and his adds. The Hive variant (pobj_midboss_hive, the _b squads with a wizard) is not written.`,
      bare: ["pobj_midboss_fallen"],
      encs: [BU],
      defs: SHOW,
      body: `show(pobj_midboss_fallen)
${BU}.begin_midboss()
sleep_until(${BU}.midboss_cleared())
done(pobj_midboss_fallen)`,
    },
    {
      name: "phase_gotosilo",
      region: "silo",
      short: "to the silo",
      comment: `to the silo. One goto objective (the Fallen variant, pobj_gotosilo_fallen), done when a player is in the phase's silo monitor (pm_silo). The Hive variant (pobj_gotosilo_hive) is not written.`,
      bare: ["pobj_gotosilo_fallen"],
      monitors: ["pm_silo"],
      defs: SHOW,
      body: `show(pobj_gotosilo_fallen)
sleep_until(pm_silo.test_any_inside())
done(pobj_gotosilo_fallen)`,
    },
    {
      name: "phase_hubsilo",
      region: "silo",
      short: "the silo's four stages and rooms",
      comment: `the silo. One kill objective: the four silo stages and their rooms, each opened by the next volume (pt_silo2 to pt_silo4); the phase ends when the party reaches the boss door's lock (pt_oath_locked_boss). The getting-hivey trigger (pt_oath_getting_hivey) is a message and is not written.`,
      bare: ["pobj_hubsilo"],
      trigs: ["pt_oath_locked_boss"],
      encs: [SI],
      defs: SHOW,
      body: `show(pobj_hubsilo)
${SI}.begin_silo()
sleep_until(${SI}.silo_cleared())
sleep_until(pt_oath_locked_boss.is_triggered())
done(pobj_hubsilo)`,
    },
    {
      name: "phase_gotoboss",
      region: "silo",
      short: "to the boss room",
      comment: `to the boss room: one goto objective, done at the boss door's trigger (pt_bossdoor). The boss room's volume and monitor (tvol_bossroom, pm_bossroom) are not used.`,
      bare: ["pobj_gotoboss"],
      trigs: ["pt_bossdoor"],
      defs: SHOW,
      body: `show(pobj_gotoboss)
sleep_until(pt_bossdoor.is_triggered())
done(pobj_gotoboss)`,
    },
    {
      name: "phase_boss",
      region: "silo",
      short: "scan the ogre, kill the boss",
      comment: `the boss. Two objectives in the order their names give: scan the ogre (the Ghost's scan: the encounter's scan object, used once) and kill the boss (Korvik and the blind ogre, with the adds and shanks).`,
      bare: ["pobj_scanogre", "pobj_killboss"],
      encs: [SI],
      defs: SHOW,
      body: `show(pobj_scanogre)
${SI}.arm_scan()
sleep_until(${SI}.scanned())
done(pobj_scanogre)
show(pobj_killboss)
${SI}.begin_boss()
sleep_until(${SI}.boss_cleared())
done(pobj_killboss)`,
    },
    {
      name: "phase_outro",
      region: "silo",
      short: "the end of the strike",
      outro: true,
      comment: `the end of the strike. The phase row carries nothing; when the boss is down the strike is complete and the lifetime ends the game after the results (30 follows the restored scripts' usage, unverified: the label of the #506 scripts, e.g. cosmo_portal_2, which this folder follows; the restored scripts were not read for this folder).`,
      body: `sleep(3)
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: BR,
      header: `The bridge: the encounter of phase_gotobunker, in the bundle ${BR} (slice set 24). The Fallen set (defenders, attackers, a landing squad, reinforcements and the skiff drop) and, not written, the Hive set (sq_oath_h_*: attackers, eight defenders, reinforcements and six many-thrall squads). Authored from the row names; the order is ours. Not written: the squad groups (the rows list no children) and the bridge objective.`,
      body(e) {
        e.bools.push("bridge_done = false");
        e.trig("pt_reinforce");
        return `def begin_bridge():
    sc_bridge.wake()

# The defenders and the landing squad stand; the attackers and the reinforcement
# drop come when the party reaches the reinforcement volume.
script sc_bridge():
    ${e.F("sq_oath_bridgedef", "sq_oath_bridge_land", "sq_oath_bridgeatk")}
    sleep_until(pt_reinforce.is_triggered())
    ${e.F("sq_oath_bridgereinf", "sq_oath_bridge_drop")}
    bridge_done = true

def bridge_cleared():
    return bridge_done`;
      },
    },
    {
      bundle: BU,
      header: `The bunker: the encounter of phase_hubbunker and phase_midboss, in the bundle ${BU} (slice set 32). The Fallen outside the bunker, inside it and in its left and right halls (with a melee squad and two snipers), the captain mid-boss with his adds, and the Hive set of all of these (the _b squads, a wizard mid-boss and boomers), which is not written. Authored from the row names; the order, and which halls come after which, are ours. Not written: the tripwires, the bone traps, the nanite colonies, the three seraph turrets, the doors (devices) and their monitors except the inner door's, the punisher and the blocker, the ammo drops, the AI objectives and squad groups (the rows list no children).`,
      body(e) {
        e.bools.push("outside_done = false", "inside_done = false", "midboss_done = false");
        e.trig("pt_inleft_ambush", "pt_inright_ambush");
        e.mon("pm_inner_door");
        e.member("sq_oath_midboss__captain");
        return `def begin_outside():
    sc_outside.wake()

script sc_outside():
    ${e.F(/^sq_oath_outside(_\d)?$/)}
    outside_done = true

def outside_cleared():
    return outside_done

def begin_inside():
    sc_inside.wake()

# The inside first, then the left hall at its ambush volume and the right hall
# at its own.
script sc_inside():
    ${e.F(/^sq_oath_inside(_\d)?$/)}
    sleep_until(pt_inleft_ambush.is_triggered())
    ${e.F(/^sq_oath_inleft(_\d|_melee)?$/)}
    sleep_until(pt_inright_ambush.is_triggered())
    ${e.F(/^sq_oath_inright(_\d|_sniper(_\d)?)?$/)}
    inside_done = true

def inside_cleared():
    return inside_done

def at_inner_door():
    return pm_inner_door.test_any_inside()

def begin_midboss():
    sc_midboss.wake()

script sc_midboss():
    ${e.P("sq_oath_midboss", /^sq_oath_midadds(_\d)?$/)}
    wait_fall(sq_oath_midboss__captain)
    sleep_until(${e.D(/^sq_oath_midadds(_\d)?$/)})
    midboss_done = true

def midboss_cleared():
    return midboss_done`;
      },
    },
    {
      bundle: SI,
      header: `The silo: the encounter of phase_hubsilo and phase_boss, in the bundle ${SI} (slice set 128). Four silo stages, each with its rooms (stage 1: three silo squads and five room squads; stage 4 the last silo squad and rooms 4 and 5), the boss (Korvik, squad sq_oath_boss member __korvik, and the blind ogre, sq_oath_boss_1 member __blind_ogre) with five add squads and fifteen add shank squads, and the scan object. The _b set of each stage is the Hive variant and is not written. Authored from the row names; which room goes with which silo stage is the number in its name, and the order inside a stage is ours. Not written: the chains, the ogre's invulnerability hop-on, the pheromone clouds, the nanite colonies, the seventeen doors (devices), the four boss points, the quarantine volume, the ammo drops and the squad groups (the rows list no children).`,
      extraDecls: ["interactable scan_use"],
      body(e) {
        e.bools.push("silo_done = false", "boss_done = false");
        e.trig("pt_silo2", "pt_silo3", "pt_silo4");
        e.obj("o_scanogre");
        e.member("sq_oath_boss__korvik");
        e.member("sq_oath_boss_1__blind_ogre");
        return `def user_import():
    scan_use.import_only_bind(o_scanogre)

def begin_silo():
    sc_silo.wake()

script sc_silo():
    ${e.F(/^sq_oath_(silo|room)1(_\d)?$/)}
    sleep_until(pt_silo2.is_triggered())
    ${e.F(/^sq_oath_(silo|room)2(_\d)?$/)}
    sleep_until(pt_silo3.is_triggered())
    ${e.F(/^sq_oath_(silo|room)3(_\d)?$/)}
    sleep_until(pt_silo4.is_triggered())
    ${e.F(/^sq_oath_(silo|room)4(_\d)?$/, /^sq_oath_room5(_\d)?$/)}
    silo_done = true

def silo_cleared():
    return silo_done

def arm_scan():
    o_scanogre.create()
    scan_use.enable_all_players()

def scanned():
    return scan_use.is_active()

def begin_boss():
    sc_boss.wake()

script sc_boss():
    ${e.P("sq_oath_boss", "sq_oath_boss_1", "sq_oath_adds", "sq_oath_addshank")}
    wait_fall(sq_oath_boss__korvik)
    wait_fall(sq_oath_boss_1__blind_ogre)
    sleep_until(${e.D("sq_oath_adds", "sq_oath_addshank")})
    boss_done = true

def boss_cleared():
    return boss_done`;
      },
    },
  ],
};

console.log(JSON.stringify(build(spec)));

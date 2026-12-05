// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY, build } from "../strike-gen/build.mjs";
import { HDR, comment } from "../strike-gen/lib.mjs";
import { INTERACT_CLASS } from "./common.mjs";

export const W = "act_moon_m6_reactor";
const UC = "enc_uppercitadel_m6";
const WI = "enc_wisdom_m6";
const RE = "enc_reactor_m6";

const SPECOPS = `${HDR.trim()}
#
# es\\${W}\\${W}_specops.esu
#
${comment(`The reactor's own prefab as the bundle keeps it (rows sp_specops_reactor.o_reactor_core, .o_reactor_core_destruction and .o_reactor_machine, with a hop-on and an object filter that keep the core invulnerable). The script places the core and the machine; destroying the core, the destruction effect and the invulnerability are not written. Our name for the class.`)}

object o_reactor_core
object o_reactor_machine

def arm():
    o_reactor_core.create()
    o_reactor_machine.create()
`;

export const spec = {
  world: W,
  phaseBundle: W,
  start: ["hellmouth", "phase_hellmouth"],
  pad: 28,
  extraClasses: [[`${W}_interact`, INTERACT_CLASS(W, "Used by the reactor's button.")], [`${W}_specops`, SPECOPS]],
  encountersComment: `The encounters are the mission's own bundles, each in the file named for its bundle (the FNV-1 of the file name is the bundle's group id; the names were recovered by hashing candidates against the export's group ids, see the README).`,
  rootComment: `Shrine of Oryx (world ${W}; activity 182 and the activities that name the same world). The root starts nothing of its own: it declares the six phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export; the start slice, the objective order and the slice sequence come from the live capture (Xbox 360, build 51539) of this same world (provenance label capture); the order of the first phase (phase_hellmouth) is inferred; the flow inside a phase is read from row names and is ours or inferred wherever it says so. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences, its cinematics and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: hellmouth is slice set 16, uppercitadel 96, lowercitadel 40, wisdom 104, reactor 72). The live capture (Xbox 360, build 51539; label capture) shows the party start in slice 16 (the activity table's private_start of 24 is never seen) and move 16, 96, 40, 104, 72. A phase's region here is the slice its own name carries; a goto objective is active in the slice before its destination (the first goto is active in 16 and is done after the party enters 96, the wisdom goto is active in 40 and then 104). The capture is of one run: it gives the order and the slices, not timings, and no timing is taken from it.`,
  phases: [
    {
      name: "phase_hellmouth",
      region: "hellmouth",
      short: "the start (inferred: the intro)",
      comment: `the first phase, so once the party is ready the activity goes live here. It holds no objective row; its order (first) is inferred from that and from the intro dialogue rows of the audio bundle (seq_dialog_hellmouth_intro and the transition into the Upper Citadel), which are not written. What the phase does beyond starting the mission is not in the rows and not observed: it ends at once.`,
      objectives: [],
      body: READY,
    },
    {
      name: "phase_uppercitadel",
      region: "uppercitadel",
      short: "goto the Upper Citadel, kill",
      comment: `the Upper Citadel. Two objectives in the capture's order: goto (a volume with its own trigger, active in slice 16 and done after the party enters slice 96) and kill. The party's presence is read by the phase's monitor pm_uppercitadel and the skiff trigger (declared; the skiff's own dialogue is not written). The hall, ledge, temple and dropship squads of the encounter are ours to order; when the kill is done is not observed.`,
      objectives: ["sp_objective_goto", "sp_objective_kill"],
      decls: [["location", "uppercitadel"]],
      monitors: ["pm_uppercitadel"],
      trigs: ["pt_skiff"],
      encs: [UC],
      body: `sp_objective_goto.announce()
sleep_until(sp_objective_goto.reached())
sp_objective_goto.finish()
sp_objective_kill.announce()
${UC}.begin_fight()
sleep_until(${UC}.cleared())
sp_objective_kill.finish()`,
    },
    {
      name: "phase_wisdom",
      region: "wisdom",
      short: "goto Wisdom, exit",
      comment: `the Hall of Wisdom. Two objectives in the capture's order: goto (its trigger has no volume row and is bound to the phase's location row, wisdom; active in slice 40 and then 104) and exit (a volume with its own trigger). The Fallen of the way (hub, ledge, bridge anchor and neck) are placed once the party has gone to Wisdom; the slope's dregs and the reactor's squads, which the capture serves only between Wisdom and the reactor, are placed after the exit is done. The phase's monitor pm_wisdom is declared; its fallen trigger (pt_wisdom_fallen) is a row outside any phase and is not written.`,
      objectives: ["sp_objective_goto", "sp_objective_exit"],
      areas: { sp_objective_goto: "wisdom" },
      decls: [["location", "wisdom"]],
      monitors: ["pm_wisdom"],
      encs: [WI],
      body: `sp_objective_goto.announce()
sleep_until(sp_objective_goto.reached())
sp_objective_goto.finish()
sp_objective_exit.announce()
${WI}.begin_way()
sleep_until(${WI}.way_cleared())
sleep_until(sp_objective_exit.reached())
sp_objective_exit.finish()
${WI}.begin_stretch()
sleep_until(${WI}.stretch_cleared())`,
    },
    {
      name: "phase_reactor",
      region: "reactor",
      short: "goto the reactor, kill, button",
      comment: `the reactor. Three objectives in the capture's order: goto (a volume with its own trigger, active in slice 72), kill (no trigger rows) and the button (no trigger rows; the button is the encounter's sp_placement_button, an object with an interactable bound to it). The entry, foyer and storage squads are the kill (ours). The nav points and the button's phase-side object (row type 61) are not written.`,
      objectives: ["sp_objective_goto", "sp_objective_kill", "sp_objective_button"],
      encs: [RE],
      body: `sp_objective_goto.announce()
sleep_until(sp_objective_goto.reached())
sp_objective_goto.finish()
sp_objective_kill.announce()
${RE}.begin_kill()
sleep_until(${RE}.kill_cleared())
sp_objective_kill.finish()
sp_objective_button.announce()
${RE}.arm_button()
sleep_until(${RE}.button_used())
sp_objective_button.finish()`,
    },
    {
      name: "phase_reactor_darkness",
      region: "reactor",
      short: "the boss",
      comment: `the chamber. One objective, the boss (no trigger rows): the chamber's troopers and the knight ultra (squad sq_boss, member __knight_ultra) with the three minion groups. The capture shows the knight's intro performance (per_knight_ultra_intro) turn on at the start of the boss and the invincible hop-on (ho_invincible_boss) shortly after: neither is written (their verbs are not known here). The phase's chamber volume (tv_chamber) and nav point are not written.`,
      objectives: ["sp_objective_boss"],
      encs: [RE],
      body: `sp_objective_boss.announce()
${RE}.begin_boss()
sleep_until(${RE}.boss_cleared())
sp_objective_boss.finish()`,
    },
    {
      name: "phase_reactor_final",
      region: "reactor",
      short: "destroy the reactor, the end",
      outro: true,
      comment: `the end of the mission. One objective, destroy (no trigger rows): the reactor's core and machine are placed (the encounter's sp_specops_reactor prefab) and the objective is done after a wait. What destroys the core is not observed and not in the rows: the 10 s wait is an open value, a placeholder of ours. The mission then ends: the lifetime ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder).`,
      objectives: ["sp_objective_destroy"],
      encs: [RE],
      body: `sp_objective_destroy.announce()
${RE}.arm_reactor()
sleep(10)  # open value: ours, nothing observed says what destroys the core
sp_objective_destroy.finish()
sleep(3)
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: UC,
      header: `The Upper Citadel: the encounter of phase_uppercitadel, in the bundle ${UC} (slice set 96). The entry troopers, the hall's captain, dregs and vandals, the ledge's dregs, vandals and servitor, the temple's shanks and vandals and the chain wizard, and the two dropships with their pilots. Authored from the row names; the order, and which squads come at which volume, are ours (the rows say neither). Not written: the door (object), the fallen announce sequence, the kill volumes, the control-point sets of the dropships' flights, the squad groups (the rows list no children), the nav points and the encounter's AI objective.`,
      body(e) {
        e.bools.push("fight_done = false");
        e.trig("pt_hall", "pt_ledge", "pt_window", "pt_temple", "pt_dropship_ledge", "pt_dropship_window");
        return `def begin_fight():
    sc_fight.wake()

# The entry troopers first; the hall, the ledge (and its dropship), the window
# dropship and the temple at their volumes.
script sc_fight():
    ${e.F(/^sq_entry_/)}
    sleep_until(pt_hall.is_triggered())
    ${e.F(/^sq_hall_/)}
    sleep_until(pt_ledge.is_triggered())
    ${e.F(/^sq_ledge_/)}
    sleep_until(pt_dropship_ledge.is_triggered())
    ${e.F("sq_dropship_ledge")}
    sleep_until(pt_window.is_triggered())
    sleep_until(pt_dropship_window.is_triggered())
    ${e.F("sq_dropship_window")}
    sleep_until(pt_temple.is_triggered())
    ${e.F(/^sq_temple_/, "sq_chain_wizard")}
    fight_done = true

def cleared():
    return fight_done`;
      },
    },
    {
      bundle: WI,
      header: `The Hall of Wisdom: the encounter of phase_wisdom, in the bundle ${WI} (slice set 104). The hub's and ledge's dregs, the bridge anchor (with its knight), the neck's knight and troopers, the slope's dregs and the reactor's anchor, knight and troopers. Authored from the row names; the order is ours. The capture serves the slope's squads only during the stretch from Wisdom to the reactor, so the slope and the reactor squads are placed after the exit. Not written: the door (object), the kill volumes, the squad groups (the rows list no children) and the pt_wisdom trigger (no volume row).`,
      body(e) {
        e.bools.push("way_done = false", "stretch_done = false");
        e.trig("pt_bridge", "pt_neck", "pt_reactor");
        e.member("sq_bridge_anchor__knight");
        return `def begin_way():
    sc_way.wake()

script sc_way():
    ${e.F("sq_hub_dreg", /^sq_ledge_/)}
    sleep_until(pt_bridge.is_triggered())
    ${e.F("sq_bridge_anchor")}
    sleep_until(pt_neck.is_triggered())
    ${e.F(/^sq_neck_/)}
    way_done = true

def way_cleared():
    return way_done

def begin_stretch():
    sc_stretch.wake()

script sc_stretch():
    ${e.F(/^sq_slope_/)}
    sleep_until(pt_reactor.is_triggered())
    ${e.F(/^sq_reactor_/)}
    stretch_done = true

def stretch_cleared():
    return stretch_done`;
      },
    },
    {
      bundle: RE,
      header: `The reactor: the encounter of phase_reactor, phase_reactor_darkness and phase_reactor_final, in the bundle ${RE} (slice set 72). The entry, foyer and storage squads (the foyer's knight and thralls, the storage's ogre, thralls and troopers), the ledge's dregs, the three minion groups, the chamber's troopers and the boss (squad sq_boss, member __knight_ultra), the button (sp_placement_button) and the reactor prefab (sp_specops_reactor). Authored from the row names; the order is ours. Not written: the capacitors, the door (objects), the knight's intro performance (per_knight_ultra_intro) and the invincible hop-ons (ho_invincible_boss, sp_specops_reactor.ho_invincible) and their filters, the three minion attack objectives, the boss and clear filters, the action points, the kill volume, the announce sequences and the squad groups (the rows list no children).`,
      extraDecls: [`${W}_interact sp_placement_button`, `${W}_specops sp_specops_reactor`],
      body(e) {
        e.bools.push("kill_done = false", "boss_done = false");
        e.trig("pt_entry", "pt_foyer", "pt_storage", "pt_chamber_approach", "pt_chamber");
        e.member("sq_boss__knight_ultra");
        return `def begin_kill():
    sc_kill.wake()

script sc_kill():
    sleep_until(pt_entry.is_triggered())
    ${e.F(/^sq_entry_/, /^sq_ledge_/)}
    sleep_until(pt_foyer.is_triggered())
    ${e.F(/^sq_foyer_/)}
    sleep_until(pt_storage.is_triggered())
    ${e.F(/^sq_storage_/)}
    kill_done = true

def kill_cleared():
    return kill_done

def arm_button():
    sp_placement_button.arm()

def button_used():
    return sp_placement_button.used()

def begin_boss():
    sc_boss.wake()

script sc_boss():
    sleep_until(pt_chamber_approach.is_triggered())
    ${e.F(/^sq_chamber_/)}
    sleep_until(pt_chamber.is_triggered())
    ${e.P(/^sq_minions_/, "sq_boss")}
    wait_fall(sq_boss__knight_ultra)
    sleep_until(${e.D(/^sq_minions_/)})
    boss_done = true

def boss_cleared():
    return boss_done

def arm_reactor():
    sp_specops_reactor.arm()`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("oryx.mjs")) console.log(JSON.stringify(build(spec)));

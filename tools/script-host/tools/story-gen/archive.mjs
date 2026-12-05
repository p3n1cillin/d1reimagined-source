// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { READY, build } from "../strike-gen/build.mjs";
import { INTERACT_CLASS } from "./common.mjs";

export const W = "act_venus_m05_vault";
const AR = "enc_archive_m05";
const VA = "enc_vault_m05";
const START = "0x8E80D8BE"; // the region hash of slice set 24, a public slice whose name was not found

export const spec = {
  world: W,
  phaseBundle: W,
  start: [START, "phase_goto_archive"],
  pad: 28,
  extraClasses: [[`${W}_interact`, INTERACT_CLASS(W, "Used by the open-door, vault-core, repair and terminal interactions.")]],
  encountersComment: `The encounters are the mission's own bundles, each in the file named for its bundle (the FNV-1 of the file name is the bundle's group id; the names were recovered by hashing candidates against the export's group ids, see the README).`,
  rootComment: `The Archive (world ${W}; activity 189 and the activities that name the same world). The root starts nothing of its own: it declares the five phase rows of its bundle (named ${W}: the FNV-1 of that name is the bundle's group id) in the order they are played, and each phase is the mission file beside it. Authored for this project from the rows of the content export; the start slice, the objective order and the slice sequence come from the live capture (Xbox 360, build 51539) of this same world (provenance label capture); the place of the last phase (phase_vault_outro) is inferred; the flow inside a phase is read from row names and is ours or inferred wherever it says so. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences, its cinematics and checkpoints are not written.`,
  regionsComment: `The regions are the slice sets' own (FNV-1 of the names equals the region hashes: archive is slice set 0, vault 208; the public slice set 24 the mission starts in has no name found, so the script writes its region hash). The live capture (Xbox 360, build 51539; label capture) shows the party start in slice 24 (agreeing with the activity table) and move 24, 160, 64, 120 (a public walk across Venus), 0 (the interior) and 208 (the vault). The first phase plays in the start slice (its goto is done when the party enters slice 0, by its trigger); the other phases play in the slice their own name carries. The capture is of one run: it gives the order and the slices, not timings, and no timing is taken from it.`,
  phases: [
    {
      name: "phase_goto_archive",
      region: START,
      short: "go to the Archive",
      comment: `the walk to the Archive; the first phase, so once the party is ready the activity goes live here. One objective whose trigger has no volume row and is bound to the phase's location row (archive): done when the party enters the interior slice (slice set 0).`,
      objectives: ["pf_po_enter_bubble"],
      areas: { pf_po_enter_bubble: "archive" },
      decls: [["location", "archive"]],
      body: `${READY}
pf_po_enter_bubble.announce()
sleep_until(pf_po_enter_bubble.reached())
pf_po_enter_bubble.finish()`,
    },
    {
      name: "phase_archive_objective01",
      region: "archive",
      short: "kill the Fallen, open the door",
      comment: `the Archive's interior. Two objectives in the capture's order: kill the Fallen (the downstairs squads, the upper sniper and the vault's anchors, in the encounter's bundle) and open the door (the open-door interaction, an object with an interactable bound to it). The vault door object (o_vault_door) changes in the capture when the door is opened: what it does is not written. The phase's two action points are not written.`,
      objectives: ["pf_po_kill_fallen", "pf_po_open_door"],
      instances: [[`${W}_interact`, "pf_ia_open_door"]],
      encs: [AR],
      body: `pf_po_kill_fallen.announce()
${AR}.begin_fight()
sleep_until(${AR}.cleared())
pf_po_kill_fallen.finish()
pf_po_open_door.announce()
pf_ia_open_door.arm()
sleep_until(pf_ia_open_door.used())
pf_po_open_door.finish()`,
    },
    {
      name: "phase_goto_vault",
      region: "vault",
      short: "go to the vault core",
      comment: `the vault. One objective, the vault core, with an interaction on the core (an object with an interactable; that the objective is done by using it is inferred from the rows, the capture shows the objective active in the vault slice). The objective's phase-side object (row type 61) is not written.`,
      objectives: ["pf_po_vault_core"],
      instances: [[`${W}_interact`, "pf_ia_vault_core"]],
      body: `pf_po_vault_core.announce()
pf_ia_vault_core.arm()
sleep_until(pf_ia_vault_core.used())
pf_po_vault_core.finish()`,
    },
    {
      name: "phase_vault_objective02",
      region: "vault",
      short: "defend the terminal, repair twice, kill, use the terminal",
      comment: `the vault's defence. Five objectives in the capture's order: defend the terminal (the encounter's five waves, ours), the two repairs and the terminal (each an interaction) and the kill (the interior squads and the follow squads; the ambush volumes and the follow-up monitor of the encounter). Which objective each squad belongs to, and that the repairs and the terminal are done by their interactions, are inferred from the row names; no count, kill or timer is observed. The sparks sequence and its two action points, the core volume (tv_core) and the objectives' phase-side objects (row type 61) are not written.`,
      objectives: ["pf_defend_terminal", "pf_po_vault_repair1", "pf_po_vault_repair2", "pf_po_kill", "pf_po_vault_terminal"],
      instances: [[`${W}_interact`, "pf_ia_vault_repair1"], [`${W}_interact`, "pf_ia_vault_repair2"], [`${W}_interact`, "pf_ia_vault_terminal"]],
      encs: [VA],
      body: `pf_defend_terminal.announce()
${VA}.begin_defend()
sleep_until(${VA}.defended())
pf_defend_terminal.finish()
pf_po_vault_repair1.announce()
pf_ia_vault_repair1.arm()
sleep_until(pf_ia_vault_repair1.used())
pf_po_vault_repair1.finish()
pf_po_vault_repair2.announce()
pf_ia_vault_repair2.arm()
sleep_until(pf_ia_vault_repair2.used())
pf_po_vault_repair2.finish()
pf_po_kill.announce()
${VA}.begin_kill()
sleep_until(${VA}.kill_cleared())
pf_po_kill.finish()
pf_po_vault_terminal.announce()
pf_ia_vault_terminal.arm()
sleep_until(pf_ia_vault_terminal.used())
pf_po_vault_terminal.finish()`,
    },
    {
      name: "phase_vault_outro",
      region: "vault",
      short: "the end (inferred: the outro)",
      outro: true,
      comment: `the end of the mission. The phase row carries no objective; its place (last) is inferred from that and from the outro music sequence of the audio bundle (seq_act_venus_m5_outro_music, not written). What it does beyond ending the mission is not observed. The lifetime ends the game after the results (30 follows the #506 scripts' usage, unverified; the restored scripts were not read for this folder).`,
      objectives: [],
      body: `sleep(3)
set_activity_complete()`,
    },
  ],
  encounters: [
    {
      bundle: AR,
      header: `The Archive's interior: the encounter of phase_archive_objective01, in the bundle ${AR} (slice set 0). The two downstairs squads and the shanks, the upper sniper, the vault's two anchors (one with a captain) and the back squad, with the archive and back volumes. Authored from the row names; the order is ours (the rows say neither). Not written: the candy objects (explosive), the 33 firing areas and their influencers, the squad groups (the rows list no children), the back volumes' use (pt_back_mc01, pt_back_mc02) and the bundle's AI objective.`,
      body(e) {
        e.bools.push("fight_done = false");
        e.trig("pt_archive01");
        return `def begin_fight():
    sc_fight.wake()

# The downstairs squads when the party is in the archive, then the upper sniper,
# the vault's anchors and the back squad.
script sc_fight():
    sleep_until(pt_archive01.is_triggered())
    ${e.F(/^sq_downstairs/)}
    ${e.F("sq_upper_sniper")}
    ${e.F(/^sq_anchor_vault/, "sq_back_mc")}
    fight_done = true

def cleared():
    return fight_done`;
      },
    },
    {
      bundle: VA,
      header: `The vault: the encounter of phase_vault_objective02, in the bundle ${VA} (slice set 208). Five waves of Fallen (wave0 to wave4, with a servitor major), two interior groups (int1, int2, with two vandals) and six follow squads, with the two ambush volumes and the follow-up monitor and volume. Authored from the row names; the order is ours (the rows say neither). Not written: the dynamic and explosive candy objects, the 60 firing areas and their influencers, the squad groups (the rows list no children), the follow tasks (obj_vault_m05__task_follow and its stealth variant) and the kill volume.`,
      body(e) {
        e.bools.push("defend_done = false", "kill_done = false");
        e.trig("pt_ambush1", "pt_ambush2");
        e.mon("pm_follow_up");
        return `def begin_defend():
    sc_defend.wake()

script sc_defend():
    ${e.F(/^sq_wave0_/)}
    ${e.F(/^sq_wave1_/)}
    ${e.F(/^sq_wave2_/)}
    ${e.F(/^sq_wave3_/)}
    ${e.F(/^sq_wave4_/)}
    defend_done = true

def defended():
    return defend_done

def begin_kill():
    sc_kill.wake()

script sc_kill():
    sleep_until(pt_ambush1.is_triggered())
    ${e.F(/^sq_int1_/)}
    sleep_until(pt_ambush2.is_triggered())
    ${e.F(/^sq_int2_/)}
    sleep_until(pm_follow_up.test_any_inside())
    ${e.F(/^sq_follow_/)}
    kill_done = true

def kill_cleared():
    return kill_done`;
      },
    },
  ],
};

if (process.argv[1]?.endsWith("archive.mjs")) console.log(JSON.stringify(build(spec)));

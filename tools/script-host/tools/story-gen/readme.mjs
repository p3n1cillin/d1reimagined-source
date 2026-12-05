// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The READMEs of the two story missions. The replay figures are the test's own output (script seconds).
import path from "node:path";
import { OUT, write } from "../strike-gen/lib.mjs";

const HEAD = "<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->\n<!-- SPDX-License-Identifier: GPL-2.0-or-later -->\n";
const TABLE = (head, rows) => `| ${head.join(" | ")} |\n|${head.map(() => "---").join("|")}|\n${rows.map((r) => `| ${r.join(" | ")} |`).join("\n")}\n`;
const LIST = (items) => items.map((x) => `- ${x}`).join("\n");

function readme(m) {
  const { world, title, activity } = m;
  return `${HEAD}# ${world}: the project's own ${title} script (build 56578)

BullShcript source for the story mission ${title} (world \`${world}\`; activity ${activity} and the activities that name the same world). It is **ours**: written for this
project from the rows of the content export, with its start slice, objective order and slice sequence taken from the live capture (Xbox 360, build 51539) of this same world. It is not
Bungie's script and nothing here is copied from the restored scripts (the restored sets hold only a start-only stub for this world; they were not read for this folder). The activity
host starts it with its own start-only stub otherwise. It is the mission's own folder: load it with \`D1_SCRIPTS_DIR_FOR=${world}=<this folder>\`. It is written the way the strikes were (#506, \`tools/script-host/tools/strike-gen\`); the generator is \`tools/script-host/tools/story-gen\`.

Offline results only: the replay below is a unit test (\`tools/script-host/test/story_oryx_archive.test.mjs\`) on the content export, with no emulator, no
client and no player. Nothing here says the mission works in game.

## Layout

| Path | What it is |
|---|---|
| \`es/${world}/${world}.es\` | the root: the phases in order, their slice regions, the lifetime start |
| \`es/${world}/${world}/${world}_missionN.esp\` | one file per phase (objectives, triggers, the flow of the phase) |
| \`es/${world}/${world}/enc_*.es\` | one file per encounter bundle, named for its bundle (squads, triggers, the encounter's flow) |
| \`es/${world}/*.esu\` | small classes for rows that come in groups (the phase objective and its variants, the interaction${m.extraClass ? ", " + m.extraClass : ""}) |

## The binder is written from the rows

The world's own group (\`0x4786c0e0\`, 21 rows: the lifetime, its timer, the scoreboard, \`players[0..15]\` and \`hard_wipe_globals\`; its name was not found among the names tried) is
not in this folder. The script host writes the binder in memory from the rows (\`synthesiseLifetimeBinders\` in
\`tools/script-host/src/scripts.mjs\`); the sidecar logs \`synthesised a lifetime binder for bundle 0x4786c0e0\`. No restored file is needed to load this folder.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **capture** = the live capture (Xbox 360, build 51539) of this same world, one run
${m.captureRuns}: its values are test targets, not constants, and no timing is taken from it; **ours** = an arrangement we chose; **inferred** = a reading of ours with the way to confirm it;
**open value** = a number that no row or source gives, a placeholder of ours.

${m.provenance}

## Bundle names

Every group id of the export is the FNV-1 of a file name. Candidate names were hashed against the export's bundle hashes (${m.names}):

${TABLE(["Bundle", "Group id", "What it holds"], m.bundles)}
The phase bundle is the world's own name; the audio bundle is \`seq_<world suffix>\`; the encounters are \`enc_<region>_<mission suffix>\`. Each encounter bundle sits in the slice set of the region its name carries
(${m.regionCheck}), which is the check that a match is not a hash coincidence.

## Phases and objectives

Order is ${m.orderLabel}. The objectives of a phase are listed in the order the capture shows them; which squads belong to which objective is ours.

${TABLE(["#", "Phase row", "Region (slice set)", "Objectives (row group)", "Encounter", "The phase"], m.phases)}
${m.regionNote}

## Replay

Against the content export, with the lab assist (20 s) releasing the player-only waits: ${m.replay}. Most of it is assist waits where a player would be the real wait.
The test also checks that every declared member (${m.members} of them) is a row of its bundle with the row type of its native type, and that the objectives are announced in the capture's order.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (\`*_objective*.esu\`, \`*_goto*.esu\`). Open value, placeholder of ours.
- 30 s: how long a boss's \`is_alive()\` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
${m.openValues}
## Not observable (open)

Dialogue and music sequences, any in-mission cinematic, what ${m.unobserved} do, completion conditions (counts, kills, interactions), squad spawn triggers and positions, checkpoints and rewards are not in the rows or the capture.
Everything the scripts do about them is ours and labelled so above.

## Not written

${LIST(m.notWritten)}

## Running it

\`\`\`sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_oryx_archive.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its sibling, byte for byte
\`\`\`

The compile tests need only BullShcript; the replays skip, saying so, without \`D1_BUNDLES_DIR\`. The sibling mission is ${m.sibling}.
`;
}

const ORYX = {
  world: "act_moon_m6_reactor",
  title: "Shrine of Oryx",
  activity: 182,
  extraClass: "the reactor prefab",
  captureRuns: "",
  provenance: `**The start slice is \`capture\`: slice set 16 (\`hellmouth\`).** The activity table's \`private_start\` for this world is 24; one run of the live capture never shows it and starts in slice 16 (the table's public start agrees); the fixture is not edited and the script starts in \`hellmouth\`.

**The slice sequence is \`capture\`:** one run of the live capture shows 16, 96, 40, 104, 72 (\`hellmouth\`, \`uppercitadel\`, \`lowercitadel\`, \`wisdom\`, \`reactor\`). The objective order in that run is \`capture\`: the first goto is active in 16 and is done after the party enters 96; the wisdom goto is active in 40 and then 104; the reactor goto is served on 72. The trigger rows served on each entry agree with the phases they belong to. The group \`fea07b4b\` (\`sq_slope_dreg_*\`) is served only during the stretch from Wisdom to the reactor; the script places the slope's dregs after the exit objective for that reason (inferred). In the boss fight the knight ultra's intro (\`per_knight_ultra_intro\`) turns on at the start of the boss and \`ho_invincible_boss\` shortly after (\`capture\`): neither is written (no verb for them is known here).

**The first phase is inferred.** \`phase_hellmouth\` carries no objective row; its dialogue rows (\`seq_dialog_hellmouth_intro\`, \`seq_dialog_hellmouth_uppercitadel_transition\`) and the transition volume \`tv_hellmouth_uppercitadel_transition\` suggest the intro, so it is placed first. The five other phases are in the capture's order. The bundle lists the phases in no order.

**No community source was consulted.** Every flow below is read from row names and is labelled ours or inferred.`,
  names: "the phase bundle, the audio bundle, three encounters and the ambient, loot and materials bundles of the slice sets matched; 15 of the world's 28 bundles have a name in all, the rest are empty, public or object bundles that hold no phase row or squad of this mission",
  bundles: [
    ["`act_moon_m6_reactor`", "`0x32f2a74a`", "the six phase rows (type 60), their objectives, triggers and volumes (72 rows)"],
    ["`enc_uppercitadel_m6`", "`0x502ef694`", "the Upper Citadel (slice set 96): entry, hall, ledge and temple squads, two dropships (133 rows)"],
    ["`enc_wisdom_m6`", "`0xfea07b4b`", "the Hall of Wisdom (slice set 104): hub, ledge, bridge, neck, slope and reactor-approach squads (80 rows)"],
    ["`enc_reactor_m6`", "`0x879f48fa`", "the reactor (slice set 72): entry, foyer, storage, minions, chamber, the knight ultra, the button and the reactor prefab (154 rows)"],
    ["`seq_act_moon_m6_reactor`", "`0x917e8c7e`", "music and dialogue sequences (25 rows, not scripted)"],
  ],
  regionCheck: "uppercitadel 96, wisdom 104, reactor 72; hellmouth is 16 and lowercitadel 40",
  orderLabel: "`capture` except the first phase, which is inferred (above)",
  phases: [
    ["1", "`phase_hellmouth`", "`hellmouth` (16)", "none", "none", "the start: ready, then the lifetime goes live; ends at once (open)"],
    ["2", "`phase_uppercitadel`", "`uppercitadel` (96)", "goto, kill", "`enc_uppercitadel_m6`", "goto (volume), then the entry, hall, ledge, dropship and temple squads"],
    ["3", "`phase_wisdom`", "`wisdom` (104)", "goto, exit", "`enc_wisdom_m6`", "goto (bound to the phase's location row), then the way's squads, the exit volume, then the slope's and the reactor's squads"],
    ["4", "`phase_reactor`", "`reactor` (72)", "goto, kill, button", "`enc_reactor_m6`", "goto (volume), the entry, foyer and storage squads, the button (an interaction)"],
    ["5", "`phase_reactor_darkness`", "`reactor` (72)", "boss", "`enc_reactor_m6`", "the chamber's troopers, the minions and the knight ultra"],
    ["6", "`phase_reactor_final`", "`reactor` (72)", "destroy", "`enc_reactor_m6`", "the reactor prefab placed, a 10 s wait (open value), then \`set_activity_complete()\` and the lifetime's \`end_game(30)\`"],
  ],
  regionNote: "Regions: a phase's `@phase` region is the slice its name carries, `hellmouth` for the first phase (the start, slice 16) and `reactor` for the three reactor phases. A goto objective plays one slice before its destination in the capture (the first goto is active in 16, the wisdom goto in 40); the script does not model that, the phase's region is where the phase's main part plays.",
  replay: "`phase_hellmouth` begins at 0 s, `phase_uppercitadel` 1, `phase_wisdom` 275, `phase_reactor` 481, `phase_reactor_darkness` 649, `phase_reactor_final` 753, `activity_complete` at about 768 s with 36 assists",
  members: 145,
  openValues: "- 10 s: how long the destroy objective waits before it is done (`phase_reactor_final`): nothing in the rows or the capture says what destroys the reactor's core. Open value, placeholder of ours.\n- The order of the squads inside an encounter and the volume each comes at are ours (the rows list neither); the minions come with the boss.\n",
  unobserved: "`phase_hellmouth` does",
  notWritten: [
    "The mission's dialogue and music sequences (the audio bundle's `seq_dialog_*` and `seq_music_*` rows) and the phase objectives' own incoming and completion lines beyond waiting on them.",
    "The knight ultra's intro performance (`per_knight_ultra_intro`) and the invincible hop-ons and filters (`ho_invincible_boss`, `sp_specops_reactor.ho_invincible`, `ofi_invincible`); the reactor core's destruction object and what destroys the core; the capacitors and the doors (objects); the boss and clear object filters.",
    "The squad groups (the rows list no children), the three minion attack objectives, the firing areas, the kill volumes, the action points and nav points of the phases, the phase-side object of the button (row type 61) and the fallen trigger of Wisdom (`pt_wisdom_fallen`, a row outside any phase).",
    "The ambient, loot and materials bundles of the slice sets and the public-event bundles.",
    "Checkpoints and rewards: not in the rows.",
  ],
  sibling: "`act_venus_m05_vault` (The Archive)",
};

const ARCHIVE = {
  world: "act_venus_m05_vault",
  title: "The Archive",
  activity: 189,
  captureRuns: "(a second replay of the same mission is identical)",
  provenance: `**The start slice is \`capture\`: slice set 24**, agreeing with the activity table (a public slice of Venus whose region name was not found, so the script writes its region hash \`0x8E80D8BE\`).

**The slice sequence is \`capture\`:** one run of the live capture (and its identical replay) shows 24, 160, 64, 120 (a public walk across Venus), 0 (the interior, \`archive\`) and 208 (\`vault\`). The objective order in that run is \`capture\`: the enter-the-bubble goto completes on the entry to slice 0, by its trigger (\`phase_goto_archive.pf_po_enter_bubble._player_trigger\`); the Fallen of the interior (group \`419dfb5d\`: \`sq_downstairs*\`, \`sq_upper_sniper\`, \`sq_anchor_vault*\`) are live during the kill objective; the vault door object and the open-door interaction change at the open-door objective; the vault core objective is on the vault slice; the five objectives of the vault phase follow, with the vault's waves, \`sq_int*\` and \`sq_follow*\` (group \`c627cf0b\`) served from the vault slice on.

**The last phase is inferred.** \`phase_vault_outro\` carries no objective row; the outro music sequence (\`seq_act_venus_m5_outro_music\`) suggests the end, so it is placed last. The four others are in the capture's order. The bundle lists the phases in no order.

**That a repair, the vault core and the terminal are done by their interactions is inferred** from the row names (each objective has an \`_ia_\` interaction row beside it); no count, kill or timer is observed.

**No community source was consulted.** Every flow below is read from row names and is labelled ours or inferred.`,
  names: "the phase bundle, the audio bundle and the two encounters matched; 4 of the world's 54 bundles have a name in all (the other candidates tried did not hit the ambient, loot and materials bundles of the slice sets)",
  bundles: [
    ["`act_venus_m05_vault`", "`0xfca39099`", "the five phase rows (type 60), their objectives, interactions, triggers and volumes (78 rows)"],
    ["`enc_archive_m05`", "`0x419dfb5d`", "the Archive's interior (slice set 0): downstairs squads and shanks, upper sniper, vault anchors, back squad, firing areas (73 rows)"],
    ["`enc_vault_m05`", "`0xc627cf0b`", "the vault (slice set 208): five waves, two interior groups, six follow squads, the ambush volumes, firing areas (161 rows)"],
    ["`seq_venus_m05_vault`", "`0xa7fdba00`", "dialogue (`seq_vn05_*`), music and power sequences, with their volumes (49 rows, not scripted)"],
  ],
  regionCheck: "archive 0, vault 208",
  orderLabel: "`capture` except the last phase, which is inferred (above)",
  phases: [
    ["1", "`phase_goto_archive`", "start slice (24)", "enter-bubble (goto)", "none", "ready, then the goto bound to the phase's location row (`archive`) until the party enters the interior"],
    ["2", "`phase_archive_objective01`", "`archive` (0)", "kill-fallen, open-door", "`enc_archive_m05`", "the interior's Fallen, then the open-door interaction"],
    ["3", "`phase_goto_vault`", "`vault` (208)", "vault-core", "none", "the vault-core interaction"],
    ["4", "`phase_vault_objective02`", "`vault` (208)", "defend-terminal, repair1, repair2, kill, vault-terminal", "`enc_vault_m05`", "five waves, two repair interactions, the interior and follow squads, the terminal interaction"],
    ["5", "`phase_vault_outro`", "`vault` (208)", "none", "none", "`set_activity_complete()`; the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: the first phase plays in the start slice (its goto is done on entering slice 0); the others in the slice their name carries. The capture's walk through slices 160, 64 and 120 is public space with no phase of its own: it is part of `phase_goto_archive`.",
  replay: "`phase_goto_archive` begins at 0 s, `phase_archive_objective01` 23, `phase_goto_vault` 132, `phase_vault_objective02` 155, `phase_vault_outro` 451, `activity_complete` at about 455 s with 21 assists",
  members: 91,
  openValues: "- The five waves, the interior groups and the follow squads are placed in the order their names give; which come at which ambush volume, and how many waves the defence runs, are ours.\n",
  unobserved: "`phase_vault_outro` does",
  notWritten: [
    "The mission's dialogue (`seq_vn05_*`), music (`seq_act_venus_m5_*`) and power sequences, and the audio bundle's entrance, archive and vault triggers.",
    "The vault door object (`o_vault_door`) and what the interactions do to the world (doors, panels, the terminal); the sparks panel sequence and its action points; the core volume (`tv_core`); the candy objects (explosive, dynamic); `light_seq_event1`.",
    "The squad groups (the rows list no children), the firing areas and their influencers, the follow tasks, the kill volume, the back volumes' use (`pt_back_mc01`, `pt_back_mc02`), the phase-side objects of the objectives (row type 61) and their nav points and action points.",
    "The ambient, loot and materials bundles of the slice sets and the public-event bundles; the public walk's own content (slices 160, 64, 120).",
    "Checkpoints and rewards: not in the rows.",
  ],
  sibling: "`act_moon_m6_reactor` (Shrine of Oryx)",
};

export function readmes() {
  for (const m of [ORYX, ARCHIVE]) write(path.join(OUT, m.world, "README.md"), readme(m));
}

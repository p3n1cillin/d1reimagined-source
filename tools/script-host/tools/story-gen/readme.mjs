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
Bungie's script and nothing here is copied from the restored scripts (${m.restored ?? "the restored sets hold only a start-only stub for this world; they were not read for this folder"}). The activity
host starts it with its own start-only stub otherwise. It is the mission's own folder: load it with \`D1_SCRIPTS_DIR_FOR=${world}=<this folder>\`. It is written the way the strikes were (#506, \`tools/script-host/tools/strike-gen\`); the generator is \`tools/script-host/tools/story-gen\`.

Offline results only: the replay below is a unit test (\`tools/script-host/test/${m.test ?? "story_oryx_archive.test.mjs"}\`) on the content export, with no emulator, no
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
${m.nameRule ?? "The phase bundle is the world's own name; the audio bundle is `seq_<world suffix>`; the encounters are `enc_<region>_<mission suffix>`."} Each encounter bundle sits in the slice set of the region its name carries
(${m.regionCheck}), which is the check that a match is not a hash coincidence.

## Phases and objectives

Order is ${m.orderLabel}. The objectives of a phase are listed in the order the capture shows them; which squads belong to which objective is ours.

${TABLE(["#", "Phase row", "Region (slice set)", "Objectives (row group)", "Encounter", "The phase"], m.phases)}
${m.regionNote}

## Replay

${m.replayLead ?? "Against the content export, with the lab assist (20 s) releasing the player-only waits:"} ${m.replay}. Most of it is assist waits where a player would be the real wait.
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
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/${m.test ?? "story_oryx_archive.test.mjs"}
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # ${m.regen ?? "regenerates this folder and its sibling, byte for byte"}
\`\`\`

The compile tests need only BullShcript; the replays skip, saying so, without \`D1_BUNDLES_DIR\`. ${m.siblingLabel ?? "The sibling mission is"} ${m.sibling}.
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

const B1 = {
  test: "story_batch1.test.mjs",
  replayLead: "Offline replay against the content export (synthetic, the lab assist's 20 s release; script seconds):",
  restored: "the repo holds no script for this world; the restored sets were not read for this folder",
  regen: "regenerates this folder and its five siblings, byte for byte",
  siblingLabel: "The sibling missions are",
  nameRule: "The phase bundle is the world's own name; the audio bundle is `seq_` plus the world's name (with or without its `act_` prefix); the encounters are `enc_<region>_<mission suffix>`.",
};
const SIB_ALL = "`act_moon_m6_reactor` (Shrine of Oryx), `act_venus_m05_vault` (The Archive) and the other three of this batch";

const SWORD = {
  ...B1,
  world: "act_moon_m4_uppercitadel",
  title: "The Sword of Crota",
  activity: 178,
  extraClass: "the sword prefab",
  captureRuns: "",
  provenance: `**The start slice is \`capture\`: slice set 8 (\`accelerator\`).** The activity table's \`private_start\` for this world is 24; one run of the live capture shows the party start in slice 8 and never shows 24. The fixture is not edited; the script starts in \`accelerator\` (the region hash of slice set 8 is the FNV-1 of that name).

**The slice sequence is \`capture\`:** one run of the live capture shows 8, 16, 96 (\`accelerator\`, \`hellmouth\`, \`uppercitadel\`). The objectives in that run are, in order: the Hellmouth goto (active in 8), the henge goto and the henge kill (16), the Upper Citadel goto (16, completed on entering 96), then trigger, clear and relic (96; the relic prefab's rows \`pf_sword_relic.o_sword\` and \`.of_relic\` change with the relic objective) and the darkness kill (96). Which phase an objective belongs to is read from the row-name prefixes. The encounter group \`502ef696\` (\`sq_overlook_*\`, \`sq_chainroom_*\`) changes on entering 96; the audio group \`861cc3e2\` holds the intro and climax sequences (not written).

**The last phase is inferred.** \`phase_m4_uppercitadel_close\` carries no objective row and the capture never shows it (no type-60 row is ever seen); it is placed last from its name. The first phase's order is the capture's.

**What the capture does not show is open:** what the henge kill is made of (the only encounter group the capture serves is the Upper Citadel's, so the kill is a 10 s wait of ours), what completes the relic objective (also a 10 s wait of ours), the squad assignment (the overlook's squads for the clear objective, the chain room's for the darkness kill, ours), trigger conditions, counters, failure and retry, checkpoints and rewards.

**No restored script was read for this folder.** Every flow below is read from row names and is labelled ours or inferred.`,
  names: "the phase bundle, the audio bundle and the one encounter matched; 3 of the world's 27 bundles have a name in all (the other encounter-sized bundles of the Moon's public slices were not matched by the names tried)",
  bundles: [
    ["`act_moon_m4_uppercitadel`", "`0xbd2ad5ae`", "the six phase rows (type 60), their objectives, triggers and volumes (60 rows)"],
    ["`enc_uppercitadel_m4`", "`0x502ef696`", "the Upper Citadel (slice set 96): the overlook and chain room squads, the sword prefab, gate locks, relic container (223 rows)"],
    ["`seq_act_moon_m4_uppercitadel`", "`0x861cc3e2`", "dialogue and music sequences with their volumes (26 rows, not scripted)"],
  ],
  regionCheck: "accelerator 8, hellmouth 16, uppercitadel 96",
  orderLabel: "`capture` except the last phase, which is inferred (above)",
  phases: [
    ["1", "`phase_m4_hellmouth_goto`", "`accelerator` (8)", "goto the Hellmouth", "none", "ready, then the goto bound to the phase's location row (`hellmouth`)"],
    ["2", "`phase_m4_hellmouth`", "`hellmouth` (16)", "henge goto, henge kill", "none", "the henge goto (volume), then a 10 s wait (open value)"],
    ["3", "`phase_m4_uppercitadel_goto`", "`uppercitadel` (96)", "goto the Upper Citadel", "none", "the goto bound to the phase's location row (`uppercitadel`)"],
    ["4", "`phase_m4_uppercitadel`", "`uppercitadel` (96)", "trigger, clear, relic", "`enc_uppercitadel_m4`", "the trigger (volume), the overlook's squads, the sword placed and a 10 s wait (open value)"],
    ["5", "`phase_m4_uppercitadel_darkness`", "`uppercitadel` (96)", "kill", "`enc_uppercitadel_m4`", "the chain room's squads and four waves"],
    ["6", "`phase_m4_uppercitadel_close`", "`uppercitadel` (96)", "none", "none", "`set_activity_complete()`; the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: a phase's `@phase` region is the slice its name carries, `accelerator` for the first phase (the start, slice 8). A goto objective is active in the slice before its destination in the capture (the Upper Citadel goto in 16); the script does not model that.",
  replay: "`phase_m4_hellmouth_goto` begins at 0 s, `phase_m4_hellmouth` 23, `phase_m4_uppercitadel_goto` 58, `phase_m4_uppercitadel` 80, `phase_m4_uppercitadel_darkness` 140, `phase_m4_uppercitadel_close` 289, `activity_complete` at about 292 s with 12 assists",
  members: 74,
  openValues: "- 10 s, twice: how long the henge kill and the relic objective wait before they are done (`phase_m4_hellmouth`, `phase_m4_uppercitadel`): nothing in the rows or the capture says what completes them. Open values, placeholders of ours.\n- The order of the squads inside the encounter and the volume each comes at are ours (the rows list neither).\n",
  unobserved: "`phase_m4_uppercitadel_close` does",
  notWritten: [
    "The mission's dialogue and music sequences (the audio bundle's `seq_d_*` and `seq_m_*` rows) and the phase objectives' own incoming and completion lines beyond waiting on them.",
    "The doors and gate locks (objects), the relic container (`om_relic_container`, `tv_up_relic_container`), the sword prefab's shatter hop-on (`pf_sword_relic.ho_shatter_artifact`) and what picking the sword up does, the chain room wizard's spawn performance, the object filter `of_relic` of the encounter.",
    "The squad groups (the rows list no children), the kill volumes and the `sp_shared_uppercitadel_simple` prefab, the nav points and action points of the phases, the phase-side squad of the darkness kill (row type 61), the overlook exit volume (`pt_overlook_exit`), the henge volume (`tv_hive_henge_near_m4`) and the chain room volume of the phase (`tv_up_chainroom_whole`).",
    "The Moon's public bundles of slices 8 and 16, which hold public events (the henge's among them, by row names); nothing ties them to a phase here.",
    "Checkpoints and rewards: not in the rows.",
  ],
  sibling: SIB_ALL,
};

const ISHTAR = {
  ...B1,
  world: "act_venus_m02_southern_tides",
  title: "Ishtar Collective",
  activity: 187,
  extraClass: "the analyze interaction",
  captureRuns: "",
  provenance: `**The start slice is \`capture\`: slice set 24**, agreeing with the activity table (a public slice of Venus whose region name was not found, so the script writes its region hash \`0x8E80D8BE\`).

**The slice sequence is \`capture\`:** one run of the live capture shows 24, 160 (a transit slice), 80 (\`headlands\`), 224 (a transit slice) and 168 (\`southern_tides\`). The objectives in that run are, in order: enter the bubble (24, done on entering the headlands), collect loot (80), the goto to the tides (80, done on entering 168), objective01 and secure (168), then analyze, defend and return (168). Which phase an objective belongs to is read from the row-name prefixes (\`phase00\`, \`phase_goto_tides\`, \`phase01\`, \`phase02\`). The group \`4e2c28e6\` (\`obj_southern_tides_m02__follow_vex_task\`, \`sq_fallen_dropship1\`) arrives on entering 168 and the group \`38ec3ea6\` (\`dig_site_ambush_encounter01\`) earlier; the latter is the dig site's own bundle (slice set 40, no name found for it) and is not written, as nothing ties it to a phase.

**The last phase is inferred.** \`phase_southern_tides_outro\` carries no objective row and the capture never shows it; it is placed last from its name. The four others are in the capture's order.

**What the capture does not show is open:** what completes the loot objective (a 10 s wait of ours), that the analyze objective is done by its interaction (inferred from the rows), which squads belong to secure, defend and objective01 (ours), what the dome trigger does (we wait on it before the interaction), trigger conditions, counters, failure and retry, checkpoints and rewards, and the transit slices' content.

**No restored script was read for this folder.** Every flow below is read from row names and is labelled ours or inferred.`,
  names: "the phase bundle, the audio bundle and the one encounter matched; 3 of the world's 53 bundles have a name in all (the dig site's, and the other public bundles of the slice sets, were not matched by the names tried)",
  bundles: [
    ["`act_venus_m02_southern_tides`", "`0x6d4a34f4`", "the five phase rows (type 60), their objectives, interaction, triggers and volumes (62 rows)"],
    ["`enc_southern_tides_m02`", "`0x4e2c28e6`", "Southern Tides (slice set 168): Fallen and dropships, Vex clouds, four waves, firing areas (258 rows)"],
    ["`seq_venus_m02_southern_tides`", "`0x7e8804eb`", "dialogue and music sequences with their volumes (32 rows, not scripted)"],
  ],
  regionCheck: "headlands 80, southern_tides 168",
  orderLabel: "`capture` except the last phase, which is inferred (above)",
  phases: [
    ["1", "`phase00`", "start slice (24)", "enter-bubble, collect-loot", "none", "ready, the goto bound to the phase's location row (`headlands`), then a 10 s wait (open value)"],
    ["2", "`phase_goto_tides`", "`southern_tides` (168)", "southern-tides goto", "none", "the goto bound to the phase's location row (`southern_tides`)"],
    ["3", "`phase01`", "`southern_tides` (168)", "objective01, secure", "`enc_southern_tides_m02`", "the Vex clouds placed and objective01's volume, then the Fallen and their dropships"],
    ["4", "`phase02`", "`southern_tides` (168)", "analyze, defend, return", "`enc_southern_tides_m02`", "the dome trigger and the analyze interaction, four waves, the return volume"],
    ["5", "`phase_southern_tides_outro`", "`southern_tides` (168)", "none", "none", "`set_activity_complete()`; the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: the first phase plays in the start slice (its goto is done on entering the headlands, slice 80); the others in the slice their name carries. The capture's transit slices 160 and 224 have no phase of their own.",
  replay: "`phase00` begins at 0 s, `phase_goto_tides` 35, `phase01` 58, `phase02` 188, `phase_southern_tides_outro` 338, `activity_complete` at about 342 s with 15 assists",
  members: 86,
  openValues: "- 10 s: how long the collect-loot objective waits before it is done (`phase00`): nothing in the rows or the capture says what completes it. Open value, placeholder of ours.\n- The order of the squads inside the encounter, which objective each belongs to and the number of waves are ours.\n",
  unobserved: "`phase_southern_tides_outro` does",
  notWritten: [
    "The mission's dialogue and music sequences (the audio bundle's `seq_vn02_*` rows) and the phase objectives' own incoming and completion lines beyond waiting on them.",
    "The loot objective's loot row (type 35) and squad row (type 61), the terminal cage (`o_m02_terminal_cage`), the analyze objective's phase-side object (type 61) and what the interaction does to the world, the elimination volume (`tv_eliminate`), the nav points and action points.",
    "The squad groups (the rows list no children), the firing areas, the dynamic and explosive candy objects, the follow task (`obj_southern_tides_m02__follow_vex_task`), the bubble and drop monitors, the dropships' control-point sets and the kill volumes.",
    "The dig site's bundle (`38ec3ea6`, slice set 40) and the ambient, loot and materials bundles of the slice sets; the transit slices' own content (160, 224).",
    "Checkpoints and rewards: not in the rows.",
  ],
  sibling: SIB_ALL,
};

const KETCH = {
  ...B1,
  world: "act_venus_m06_ketch",
  title: "Scourge of Winter",
  activity: 191,
  extraClass: "",
  captureRuns: "(another run agrees)",
  provenance: `**The start slice is \`capture\`: slice set 24**, agreeing with the activity table (a public slice of Venus whose region name was not found, so the script writes its region hash \`0x8E80D8BE\`).

**The slice sequence is \`capture\`:** one run of the live capture (another run agrees) shows 24, 72 (a transit slice), 184 (\`thieves_den\`), 48 (\`dock\`) and 88 (\`ketch\`). The objectives in that order are: the goto to the thieves' den (24, completed on entering 184), kill Kell (184), the goto to the dock (184), infiltrate the ketch (48), the goto to the throne (88) and kill the captain (88). Which phase an objective belongs to is read from the row-name prefixes. The encounter groups by slice are \`993ee7f8\` (\`sq_caldera_ent01\`, \`sq_den_bottom01\`) in 184, \`3a9ab084\` (\`sq_den_entrance\`, \`sq_dock01\`; no name found, its file is named for its group id) in 48 and \`74ad1531\` (\`sq_equipment01\`, \`sq_equipment02\`) in 88.

**The last phase is inferred.** \`phase_ketch_outro\` carries no objective row and the capture never shows it; it is placed last from its name. The four others are in the capture's order.

**What the capture does not show is open:** what completes the first goto (that phase has no trigger row: the script waits for the party at the encounter's bottom volume, ours), which squad is Kell (ours), the order of the squads, trigger conditions, counters, failure and retry, checkpoints and rewards, and the transit slice's content.

**No restored script was read for this folder.** Every flow below is read from row names and is labelled ours or inferred.`,
  names: "the phase bundle, the audio bundle and two of the three encounters matched; 4 of the world's 51 bundles have a name in all (the dock's bundle, the Venus bundles shared with its siblings and the slice sets' ambient, loot and materials bundles were not matched by the names tried)",
  bundles: [
    ["`act_venus_m06_ketch`", "`0x21d6e12f`", "the five phase rows (type 60), their objectives, triggers and volumes (50 rows)"],
    ["`enc_thieves_den_m06`", "`0x993ee7f8`", "the thieves' den (slice set 184): bottom, ledge and top squads, the major vandals, snipers (59 rows)"],
    ["`bundle_3a9ab084`", "`0x3a9ab084`", "the dock (slice set 48; no name found): dock, bridge and bay squads, the skiff (107 rows)"],
    ["`enc_ketch_m06`", "`0x74ad1531`", "the ketch (slice set 88): equipment, hall, control, throne and captain squads (91 rows)"],
    ["`seq_act_venus_m06_ketch`", "`0x9ed3bc2b`", "dialogue and music sequences with their volumes (48 rows, not scripted)"],
  ],
  regionCheck: "thieves_den 184, dock 48, ketch 88",
  orderLabel: "`capture` except the last phase, which is inferred (above)",
  phases: [
    ["1", "`phase_thieves_den_hunt_kell`", "start slice (24)", "goto the den, kill Kell", "`enc_thieves_den_m06`", "ready, the arrival at the den's bottom volume (ours), then the den's squads"],
    ["2", "`phase_ketch_infiltrate`", "`dock` (48)", "goto the dock, infiltrate the ketch", "`bundle_3a9ab084`", "the dock volume, then the dock's squads and the party in the ketch's location (`ketch`)"],
    ["3", "`phase_ketch_goto_throne`", "`ketch` (88)", "goto the throne", "`enc_ketch_m06`", "the equipment, hall and control squads while the party goes to the throne volume"],
    ["4", "`phase_ketch_kill_captain`", "`ketch` (88)", "kill the captain", "`enc_ketch_m06`", "the throne's squads, then the captain with his squads"],
    ["5", "`phase_ketch_outro`", "`ketch` (88)", "none", "none", "`set_activity_complete()`; the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: the first phase plays in the start slice (its goto is done on entering slice 184); the others in the slice their name or last objective carries. The capture's transit slice 72 has no phase of its own.",
  replay: "`phase_thieves_den_hunt_kell` begins at 0 s, `phase_ketch_infiltrate` 150, `phase_ketch_goto_throne` 420, `phase_ketch_kill_captain` 442, `phase_ketch_outro` 546, `activity_complete` at about 549 s with 33 assists",
  members: 104,
  openValues: "- The order of the squads inside the encounters, the volume each comes at and which squads make up the kill and infiltrate objectives are ours.\n",
  unobserved: "`phase_ketch_outro` does",
  notWritten: [
    "The mission's dialogue and music sequences (the audio bundle's `md_vn06_*`, `venus_m06_*` rows) and the phase objectives' own incoming and completion lines beyond waiting on them.",
    "The door objects (`phase_ketch_infiltrate.o_door`, `phase_ketch_kill_captain.o_door`), the lock-door monitor and volume, the boss volumes, the respawn volume and trigger group, the major vandals' filter (`of_major_vandal`), the nav points and action points.",
    "The squad groups (the rows list no children), the candy objects, the skiff's control-point sets, the kill volumes, the spawn volumes of the ketch (`pt_spawn01`, `pt_spawn02`) and the encounters' AI objectives.",
    "The ambient, loot and materials bundles of the slice sets and the Venus public bundles shared with the siblings; the transit slice's own content.",
    "Checkpoints and rewards: not in the rows.",
  ],
  sibling: SIB_ALL,
};

const BURIED = {
  ...B1,
  world: "act_mars_m03_penthouse",
  title: "The Buried City",
  activity: 198,
  extraClass: "the close interaction",
  captureRuns: "",
  provenance: `**The start slice is \`capture\`: slice set 144 (\`plains\`)**, agreeing with the activity table.

**The slice sequence is \`capture\`:** one run of the live capture shows 144, 48 (\`downtown\`), then slice 0 for the atrium and office stretch and 136 (\`penthouse\`). The capture reads 0 there without a name; that it is the atrium is **inferred**: the region hash of \`atrium\` is slice set 0's, and the bundle \`enc_atrium_m03\` (the office and atrium squads, group \`338ed9cb\`) is in it. The objectives in that run are, in order: the downtown goto (144), downtown trigger and interact and the atrium goto (48), the atrium trigger and the penthouse goto, then the penthouse trigger, the darkness (generic) and the close interaction (136). Which phase an objective belongs to is read from the row-name prefixes; all eight type-60 rows appear as prefixes, in capture order. The close sequence touches \`o_penthouse_ai_dummy\`, \`pf_placement_penthouse_interact._object\`, \`o_ghost_bottom_cage\` and \`o_ghost_top_cage\`: not written. The groups are \`338ed9cb\` (\`sq_office_cabal_support1\`, \`sq_office_cabal_support2\`) in the atrium and office stretch and \`c473ae50\` (\`sq_room0_support1\`, \`sq_room1_anchor1\`, \`o_courtyard_door_dummy\`) in 136.

**The end is ours.** The last phase carries an objective (the close interaction); the capture never shows what ends the mission, so the script ends it after the interaction by \`set_activity_complete()\` and the lifetime's \`end_game(30)\`.

**What the capture does not show is open:** what completes the downtown interact objective (no interactable row is in the phase; a 10 s wait of ours), the phase of the atrium_trigger and penthouse_goto objectives (read from names), the squad order, trigger conditions, counters, failure and retry, checkpoints and rewards.

**No restored script was read for this folder.** Every flow below is read from row names and is labelled ours or inferred.`,
  names: "the phase bundle, the audio bundle and the two encounters matched; 4 of the world's 62 bundles have a name in all (the ambient, loot and materials bundles of the slice sets and the public bundles were not matched by the names tried)",
  bundles: [
    ["`act_mars_m03_penthouse`", "`0xd3b45b3e`", "the eight phase rows (type 60), their objectives, interaction, triggers and volumes (83 rows)"],
    ["`enc_atrium_m03`", "`0x338ed9cb`", "the office and the atrium (slice set 0): Cabal and Vex squads, the dummy doors (145 rows)"],
    ["`enc_penthouse_m03`", "`0xc473ae50`", "the penthouse (slice set 136): the four rooms' squads and the major centurion (139 rows)"],
    ["`seq_act_mars_m03_penthouse`", "`0xc588d132`", "dialogue and music sequences with their volumes (33 rows, not scripted)"],
  ],
  regionCheck: "downtown 48, atrium 0, penthouse 136; plains is 144",
  orderLabel: "`capture`",
  phases: [
    ["1", "`phase_m03_downtown_goto`", "`plains` (144)", "downtown goto", "none", "ready, the goto bound to the phase's location row (`downtown`)"],
    ["2", "`phase_m03_downtown`", "`downtown` (48)", "trigger, interact", "none", "the trigger (volume), then a 10 s wait (open value)"],
    ["3", "`phase_m03_atrium_goto`", "`atrium` (0)", "atrium goto", "`enc_atrium_m03`", "the goto bound to the phase's location row (`atrium`) and the office squads"],
    ["4", "`phase_m03_atrium`", "`atrium` (0)", "trigger", "`enc_atrium_m03`", "the atrium's squads, the trigger (volume)"],
    ["5", "`phase_m03_penthouse_goto`", "`penthouse` (136)", "penthouse goto", "none", "the goto bound to the phase's location row (`penthouse`)"],
    ["6", "`phase_m03_penthouse`", "`penthouse` (136)", "trigger", "`enc_penthouse_m03`", "the first three rooms' squads, the trigger (volume)"],
    ["7", "`phase_m03_penthouse_darkness`", "`penthouse` (136)", "generic", "`enc_penthouse_m03`", "the last room's waves, then the major"],
    ["8", "`phase_m03_penthouse_close`", "`penthouse` (136)", "interact", "none", "the interaction, then `set_activity_complete()` and the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: a phase's `@phase` region is the slice its name carries, `plains` for the first phase (the start, slice 144). The goto phases are active in the slice before their destination in the capture; the script does not model that.",
  replay: "`phase_m03_downtown_goto` begins at 0 s, `phase_m03_downtown` 23, `phase_m03_atrium_goto` 58, `phase_m03_atrium` 80, `phase_m03_penthouse_goto` 103, `phase_m03_penthouse` 127, `phase_m03_penthouse_darkness` 150, `phase_m03_penthouse_close` 280, `activity_complete` at about 305 s with 31 assists",
  members: 103,
  openValues: "- 10 s: how long the downtown interact objective waits before it is done (`phase_m03_downtown`): nothing in the rows or the capture says what completes it. Open value, placeholder of ours.\n- The order of the squads inside the encounters and the volume each comes at are ours (the rows list neither).\n",
  unobserved: "the close phase, beyond its interaction, does",
  notWritten: [
    "The mission's dialogue and music sequences (the audio bundle's `seq_d_*`, `seq_m_*` rows) and the phase objectives' own incoming and completion lines beyond waiting on them.",
    "The close sequence's objects (`o_penthouse_ai_dummy`, `o_ghost_bottom_cage`, `o_ghost_top_cage`) and what the interaction does to the world, the dummy doors and the courtyard door (objects), the downtown interact objective's phase-side object (type 61), the downtown overlook trigger, volume and monitor (`pt_downtown_overlook`), the penthouse bubble monitor.",
    "The squad groups (the rows list no children), the third office volume, the atrium's landing, balcony and up volumes, the second room's exit volume, the nav points and action points and the encounters' AI objectives.",
    "The ambient, loot and materials bundles of the slice sets and the public bundles.",
    "Checkpoints and rewards: not in the rows.",
  ],
  sibling: SIB_ALL,
};

const BATCH1 = [SWORD, ISHTAR, KETCH, BURIED];

export function readmes() {
  for (const m of [ORYX, ARCHIVE, ...BATCH1]) write(path.join(OUT, m.world, "README.md"), readme(m));
}

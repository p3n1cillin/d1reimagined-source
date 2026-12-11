// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The READMEs of the fourth batch of story missions (The World's Grave, Chamber of Night, A Stranger's Call, Eye of a Gate Lord).
// The replay figures are the test's own output (offline, script seconds).
import path from "node:path";
import { OUT, write } from "../strike-gen/lib.mjs";

const HEAD = "<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->\n<!-- SPDX-License-Identifier: GPL-2.0-or-later -->\n";
const TABLE = (head, rows) => `| ${head.join(" | ")} |\n|${head.map(() => "---").join("|")}|\n${rows.map((r) => `| ${r.join(" | ")} |`).join("\n")}\n`;
const LIST = (items) => items.map((x) => `- ${x}`).join("\n");
const COMMON_NOT_WRITTEN = "Checkpoints and rewards: not in the rows.";

function readme(m) {
  const { world, title, activity } = m;
  return `${HEAD}# ${world}: the project's own ${title} script (build 56578)

BullShcript source for the story mission ${title} (world \`${world}\`; activity ${activity} and the activities that name the same world). It is **ours**: written for this
project from the rows of the content export, with its start slice, phase and objective order and slice sequence taken from one run of the live capture (Xbox 360, build 51539) of this
same world. It is not Bungie's script: the repo holds no script for this world; the restored sets were not read for this folder. The activity host starts it with its own start-only
stub otherwise. It is the mission's own folder: load it with \`D1_SCRIPTS_DIR_FOR=${world}=<this folder>\`. It is written the way the strikes were (#506,
\`tools/script-host/tools/strike-gen\`) and the way the other story missions were (#515, #519); the generator is \`tools/script-host/tools/story-gen\` (\`${m.spec}\`).

Offline results only: the replay below is a unit test (\`tools/script-host/test/story_batch4.test.mjs\`) on the content export, with no emulator, no
client and no player. Nothing here says the mission works in game.

## Layout

| Path | What it is |
|---|---|
| \`es/${world}/${world}.es\` | the root: the phases in order, their slice regions, the lifetime start |
| \`es/${world}/${world}/${world}_missionN.esp\` | one file per phase (objectives, triggers, the flow of the phase) |
${m.encLayout}| \`es/${world}/*.esu\` | small classes for rows that come in groups (the phase objective and its variants, ${m.extraClass}) |

## The binder is written from the rows

The world's own group (\`0x4786c0e0\`, 21 rows: the lifetime, its timer, the scoreboard, \`players[0..15]\` and \`hard_wipe_globals\`; its name was not found among the names tried) is
not in this folder. The script host writes the binder in memory from the rows (\`synthesiseLifetimeBinders\` in
\`tools/script-host/src/scripts.mjs\`); the sidecar logs \`synthesised a lifetime binder for bundle 0x4786c0e0\`. No restored file is needed to load this folder.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **capture** = one run of the live capture (Xbox 360, build 51539) of this same world:
its values are test targets, not constants, and no timing is taken from it (phase membership comes from row-name prefixes; type-60 phase rows, trigger firing and cinematic state are never on its wire);
**ours** = an arrangement we chose; **inferred** = a reading of ours with the way to confirm it; **open value** = a number that no row or source gives, a placeholder of ours (each is marked
\`# open value: ours\` in the script).

${m.provenance}

${m.sources ?? "**No community source was consulted.** Every flow below is read from row names and is labelled ours or inferred."}

## Bundle names

Every group id of the export is the FNV-1 of a file name. ${m.names}

${TABLE(["Bundle", "Group id", "What it holds"], m.bundles)}
${m.regionCheck}

## Phases and objectives

Order is ${m.orderLabel}. The objectives of a phase are listed in the order one run of the live capture shows them.

${TABLE(["#", "Phase row", "Region (slice set)", "Objectives (row group)", "Encounter", "The phase"], m.phases)}
${m.regionNote}

## Offline replay against the content export (synthetic, the lab assist's 20 s release; script seconds)

${m.replay}. Most of it is assist waits where a player would be the real wait. This is a unit test on the content export, not a play.
The test also checks that every declared member (${m.members} of them) is a row of its bundle with the row type of its native type, that the phases begin once each in the order above, that the start region holds the start slice, and that the objectives are announced in the order one run of the live capture shows.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (\`*_objective*.esu\`, \`*_goto*.esu\`). Open value, placeholder of ours.
- 30 s: how long a boss's \`is_alive()\` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
${m.openValues}
## Not observable (open)

Sequences, music and cinematic playback, trigger conditions, what causes a transition, counters, the objectives one run of the live capture never shows, failure and retry, checkpoints and rewards are in neither the rows nor the capture.
${m.openList}
Everything the scripts do about them is ours and labelled so above.

## Not written

${LIST(m.notWritten)}

## Running it

\`\`\`sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch4.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
\`\`\`

The compile tests need only BullShcript; the replays skip, saying so, without \`D1_BUNDLES_DIR\`.
`;
}

const GRAVE = {
  world: "act_moon_m3_lowercitadel",
  title: "The World's Grave",
  activity: 176,
  spec: "moon_m3.mjs",
  extraClass: "the Strength interaction",
  encLayout: "| `es/act_moon_m3_lowercitadel/act_moon_m3_lowercitadel/enc_*.es` | one file per encounter bundle, named for its bundle |\n",
  provenance: `**The start slice is \`capture\`: slice set 8** (\`accelerator\`), which matches the fixture. The activity table's private start (24) is never seen in that run.

**The slice sequence is \`capture\`:** one run of the live capture shows 8, 104, 40, 88 (\`accelerator\`, \`wisdom\`, \`lowercitadel\`, \`strength\`). The objective order in that run is \`capture\`: the Wisdom goto is served in 8 and 104 and again in 40; the ultra trigger and the loot in 40; the Strength goto in 40 and again in 88; the kill, the interaction and the defence in 88; then the activity completes. Phase membership comes from the row-name prefixes. The type-60 phase order phase_wisdom, phase_lowercitadel, phase_strength, phase_strength_b is \`capture\`.

**The last phase is inferred.** \`phase_strength_complete\` has no objective and no other row; it is placed after the defence.

**The squads are the ones one run of the live capture shows activate; which objective each belongs to is ours.** The bridge's thrall, then wizard, squads (slice 104); the Lower Citadel's eight steps in the order that run shows (the Wisdom drop's cutter with its pilot, the Strength transport, the Wisdom drop, the Strength drop, the arena with its minions, the Wisdom transport, the second arena minions, the second Strength wave; slice 40); and the Strength bundle's squads on the entry to 88 (the cave, guards, stairs, pushes and the first two exploders), with its four objects and \`sq_m3_rear\` during the interaction and the defence. Where and when each is placed, and what must die, is ours.`,
  names: "The phase bundle is the world's own name; the three encounters matched a name (`enc_strength_m3`, and `enc_wisdom_amb1` and `enc_lowercitadel_amb1`, the ambient bundles of the two regions); the other bundles of the world hold no name found. `e2388efa` holds the mission's sequences (31 rows) and is not written.",
  bundles: [
    ["`act_moon_m3_lowercitadel`", "`0x952f313e`", "the five phase rows (type 60), their objectives, triggers and volumes (64 rows)"],
    ["`enc_wisdom_amb1`", "`0x61b7ee6b`", "the Wisdom landing, hub, reactor and bridge squads (82 rows)"],
    ["`enc_lowercitadel_amb1`", "`0x651ac41f`", "the Lower Citadel: the arena, the drops, the transports and waves (103 rows)"],
    ["`enc_strength_m3`", "`0x7da1d578`", "Strength: the cave, the guards, the pushes, the exploders, the gate objects (141 rows)"],
  ],
  regionCheck: "The regions `accelerator` 8, `lowercitadel` 40, `strength` 88 and `wisdom` 104 each equal the region hash of that slice set, which is the check that a match is not a hash coincidence.",
  orderLabel: "`capture` except the last phase, which is inferred (above)",
  phases: [
    ["1", "`phase_wisdom`", "`accelerator` (8, the start)", "goto the Lower Citadel", "`enc_wisdom_amb1`", "ready, the bridge squads, then the goto"],
    ["2", "`phase_lowercitadel`", "`lowercitadel` (40)", "ultra trigger, loot", "`enc_lowercitadel_amb1`", "the trigger, then the loot once the eight steps are dead (ours)"],
    ["3", "`phase_strength`", "`lowercitadel` (40)", "goto Strength, kill", "`enc_strength_m3`", "the goto, then the kill once the squads are dead (ours); two music triggers declared"],
    ["4", "`phase_strength_b`", "`strength` (88)", "interact, defend", "`enc_strength_m3`", "the placement object, used once; then the rear squad (ours)"],
    ["5", "`phase_strength_complete`", "`strength` (88)", "none (inferred)", "none", "a 3 s wait (open value, ours), then `set_activity_complete()` and the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: a phase's region is the slice its first objective is served in in that run.",
  replay: "`phase_wisdom` begins at 0 s, `phase_lowercitadel` 23, `phase_strength` 69, `phase_strength_b` 116, `phase_strength_complete` 143, `activity_complete` at about 146 s with 7 assists",
  members: 65,
  openValues: "- 3 s: the wait before the activity completes. Open value, ours.\n- Which squads each objective counts, and where and when each is placed, are ours (one run of the live capture shows them activate and says no more).\n",
  openList: "Open: what completes the loot objective (its loot row and binding are not written); what the interaction's console does; the squads that run does not show change; the music and the wave announcements.",
  notWritten: [
    "The mission's dialogue and music sequences (the sequence bundle `e2388efa`, the music triggers' effect) and the objectives' own incoming and completion lines beyond waiting on them.",
    "The loot objective's loot row and its squad binding, the interaction's encounter binding, the climax trigger group and its volume, the wave announcement sequence and every nav point.",
    "The squads that run does not show change: the landing, hub and reactor squads, the rest of the bridge, the cutter, the wormway, the halls and first waves, the cave ledge, hall, annex, tower and bridge squads, the exploders 3 and 4, the shrieker and the remaining pushes.",
    "The gate and door objects beyond the four placed, the spawn and despawn triggers and monitors, the firing areas and the squad groups (the rows list no children).",
    COMMON_NOT_WRITTEN,
  ],
};

const NIGHT = {
  world: "act_moon_m5_strength",
  title: "Chamber of Night",
  activity: 180,
  spec: "moon_m5.mjs",
  extraClass: "the cutscene, the button interaction, the ritual's anomaly",
  encLayout: "| `es/act_moon_m5_strength/act_moon_m5_strength/*.es` | one file per encounter bundle (`enc_strength_m5.es` by its name, the two unnamed ones `bundle_<group id>.es`) |\n",
  provenance: `**The start slice is \`capture\`: slice set 16** (\`hellmouth\`), which matches the fixture.

**The slice sequence is \`capture\`:** one run of the live capture shows 16, 48, 24, 25, 24, 88 (\`hellmouth\`, \`moonbase\`, \`launchtubes\` for 24 and 25, \`strength\`). The objective order in that run is \`capture\`: the Hellmouth interaction in 16; the launch tubes goto in 16, 48 and 24; the cinematic trigger in 24; the Strength goto in 24; the ritual trigger, then the kill, with the jammer appearing while the kill is still counting (the two overlap), then the button, in 88; then the activity completes.

**The cinematic phase is inferred:** slice 25 is the cinematic; the phase row \`phase_cinematic\` (the door device and the cinematic, no objective) is placed there, between the launch tubes and the Strength goto. The type-60 order phase_2_hellmouth, phase_goto_launchtubes, phase_3_launchtubes, phase_goto_strength, phase_strength_start, phase_4_strength, phase_strength_complete is \`capture\`.

**The squads are the ones one run of the live capture shows activate; which objective each belongs to is ours.** The launch tubes squads served in slice 24 during the Strength goto, in the order that run shows (the court, tube and end squads); the cave ledge and hall squads on the entry to 88 and the Strength thralls later; and the ritual bundle's rows in the order that run shows (the rush gate, the dark ritual squad, the anomaly, the intro and selection gates, the exploder, knight and trooper waves, the Void hop-on, the swords gate). The Lower Citadel and Wisdom bundles (\`651ac41f\`, \`61b7ee6b\`) are not served in that run and are not placed.`,
  names: "The phase bundle is the world's own name; one encounter matched a name (`enc_strength_m5`); the launch tubes (`0x43f9e8c3`) and the ritual (`0xd53aaa20`) hold no name found, so each is a file named for its group id. `f385d0ca` holds the mission's sequences (37 rows) and is not written.",
  bundles: [
    ["`act_moon_m5_strength`", "`0x916e81ae`", "the eight phase rows (type 60), their objectives, triggers and volumes (75 rows)"],
    ["`bundle_43f9e8c3`", "`0x43f9e8c3`", "the launch tubes: the court, hold-point, gate, tube and end squads (167 rows; no name found)"],
    ["`enc_strength_m5`", "`0x7da1d57e`", "Strength: the cave, the annex, the thralls, the gate objects (74 rows)"],
    ["`bundle_d53aaa20`", "`0xd53aaa20`", "the ritual: the dark ritual, the waves, the gates, the anomaly (114 rows; no name found)"],
  ],
  regionCheck: "The regions `hellmouth` 16, `launchtubes` 24 and 25 (one region hash for both) and `strength` 88 each equal the region hash of that slice set, which is the check that a match is not a hash coincidence.",
  orderLabel: "`capture` except the cinematic phase, which is inferred (above)",
  phases: [
    ["1", "`phase_2_hellmouth`", "`hellmouth` (16, the start)", "multiple interaction", "none", "ready, then a wait (open value, ours)"],
    ["2", "`phase_goto_launchtubes`", "`hellmouth` (16)", "goto the launch tubes", "none", "the goto"],
    ["3", "`phase_3_launchtubes`", "`launchtubes` (24)", "cinematic trigger", "none", "the trigger"],
    ["4", "`phase_cinematic`", "`launchtubes` (25)", "none (inferred)", "none", "the cinematic, until it is done"],
    ["5", "`phase_goto_strength`", "`launchtubes` (24)", "goto Strength", "`bundle_43f9e8c3`", "the eleven squads, then the goto"],
    ["6", "`phase_strength_start`", "`strength` (88)", "ritual trigger", "`enc_strength_m5`", "the two entry squads, then the trigger"],
    ["7", "`phase_4_strength`", "`strength` (88)", "kill, jammer", "`bundle_d53aaa20`, `enc_strength_m5`", "the ritual's waves; the jammer after the first wave; both done once the squads are dead (ours)"],
    ["8", "`phase_strength_complete`", "`strength` (88)", "button", "none", "the button placement, used once; a 3 s wait (open value, ours), then `set_activity_complete()` and the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: a phase's region is the slice its first objective is served in in that run.",
  replay: "`phase_2_hellmouth` begins at 0 s, `phase_goto_launchtubes` 13, `phase_3_launchtubes` 36, `phase_cinematic` 58, `phase_goto_strength` 79, `phase_strength_start` 102, `phase_4_strength` 125, `phase_strength_complete` 234, `activity_complete` at about 260 s with 12 assists",
  members: 76,
  openValues: "- 10 s: how long the Hellmouth interaction objective waits: nothing in the rows or the capture says what the four interactions are. Open value, placeholder of ours.\n- 3 s: the wait before the activity completes. Open value, ours.\n- Which squads each objective counts, where and when each is placed, how the kill and the jammer end and what the ritual trigger is for are ours.\n",
  openList: "Open: the Hellmouth interactions; what the door device does in the cinematic; the ritual's hop-ons; the squads that run does not show change.",
  notWritten: [
    "The mission's dialogue and music sequences (the sequence bundle `f385d0ca`) and the objectives' own incoming and completion lines beyond waiting on them.",
    "The Hellmouth interaction's four binding rows, the kill's squad binding, the jammer's and the button's bindings, the climax trigger group and its volume, the damage action point and every nav point.",
    "The Void hop-on (`ho_void_t01`) and the anomaly's wizard-cast hop-on and filter, the ritual's lasers, ghosts and damage void, the hazard filter and the wave announcement sequences.",
    "The squads that run does not show change: in the launch tubes bundle the other court, hold-point, gate and end squads; in the Strength bundle the cave thrall, the annex ogre and the cutter; in the ritual bundle `sq_thrall`, `sq_thrall_intro`, `sq_thrall_exploders_a2` and `_b3` and `sq_minibosses_tier2`; the Lower Citadel and Wisdom bundles (not served in that run).",
    "The gate objects beyond those placed, the triggers and monitors of the three bundles, the firing areas and the squad groups (the rows list no children).",
    COMMON_NOT_WRITTEN,
  ],
};

const STRANGER = {
  world: "act_venus_m01_engineering",
  sources: "**One community source:** the sensor waits and the conflux interaction (54 s and 40 s, and the conflux completing its objective when used) follow Blam Network's restored 56578 mission scripts (Fukugen Daihon, read from a local checkout; see THIRD_PARTY.md), as values and order in our own words. Every other flow below is read from row names and is labelled ours or inferred.",
  title: "A Stranger's Call",
  activity: 184,
  spec: "venus_m01.mjs",
  extraClass: "the cutscene, the Vex block interaction",
  encLayout: "| `es/act_venus_m01_engineering/act_venus_m01_engineering/enc_entrance_m01.es` | the entrance encounter, named for its bundle |\n",
  provenance: `**The start slice is \`capture\`: slice set 161** (the intro cinematic; \`shattered_coast\` is the region hash of 160 and 161), which matches the fixture.

**The slice sequence is \`capture\`:** one run of the live capture shows 161, 24, 160, 64, 65 (\`shattered_coast\`, a slice with no name found, \`shattered_coast\`, \`entrance\`, \`entrance\`; 65 is the outro). The objective order in that run is \`capture\`: the first sensor in 24; the second sensor in 160; the academy goto in 160 and 64; the Vex block, kill the Vex and resist the Vex in 64, the last two overlapping (resist turns on as kill winds down and they end together); then slice 65 and the activity completes.

**The first and last phases are inferred.** \`phase_shattered_coast_intro\` (the intro cinematic row, \`pf_112_vnr\`) is placed first because that run starts in the intro cinematic's slice, and \`phase_engineering_outro\` (the outro cinematic row, \`pf_113_str\`) last because it is the slice the run ends in. The type-60 order of the others is \`capture\`. The root-level trigger \`pt_in_baby_shat\` and its location \`baby_shat\` belong to no phase and are not written.

**The squads are the ones one run of the live capture shows activate; which objective each belongs to is ours.** The entrance bundle's waves in the order that run shows (the target dummies; the first cloud with the three marching squads, with the Vex block; the middle snipers and goblins and the fifth cloud; the anchor, the centre squad and the second cloud; the defensive centre squads, right ledge, left ledge and defensive anchors with their clouds) and its three monitors. Which waves belong to which objective is ours: the first group to the Vex block, the next two to kill the Vex, the rest to resist the Vex.`,
  names: "The phase bundle is the world's own name; the entrance encounter matched a name (`enc_entrance_m01`); the other bundles of the world hold no name found. `29cbd99a` holds loot candy objects (not written) and `38ec3ea6` monitors and dig site squads only (not written).",
  bundles: [
    ["`act_venus_m01_engineering`", "`0x7b7ae5f8`", "the six phase rows (type 60), their objectives, triggers, volumes and the two cinematics (51 rows)"],
    ["`enc_entrance_m01`", "`0x288128f1`", "the entrance: the marchers, the clouds, the defensive waves, the Vex block (151 rows)"],
  ],
  regionCheck: "The regions `shattered_coast` (160 and 161) and `entrance` (64 and 65) each equal the region hash of those slice sets (one hash for both), and `0x8E80D8BE` is that of slice set 24, which is the check that a match is not a hash coincidence.",
  orderLabel: "`capture` except the first and last phases, which are inferred (above)",
  phases: [
    ["1", "`phase_shattered_coast_intro`", "`shattered_coast` (161, the start)", "none", "none", "ready, then the intro cinematic until it is done (inferred first)"],
    ["2", "`phase_shattered_coast_sensors`", "`0x8E80D8BE` (24)", "sensor 1, sensor 2", "none", "a wait each, 54 s and 40 s (the 56578 reference timing), each followed by the objective's completion line"],
    ["3", "`phase_entrance_goto`", "`shattered_coast` (160)", "enter the academy", "none", "the phase's trigger (`pt_entrance`)"],
    ["4", "`phase_entrance_vex_conflux`", "`entrance` (64)", "Vex block, kill the Vex", "`enc_entrance_m01`", "the block is done when a player uses the conflux (interaction, as in the reference; the activity-flag filter form is ours); the dummies and the marchers are placed with it; the middle and centre waves (ours)"],
    ["5", "`phase_entrance_resist_vex`", "`entrance` (64)", "resist the Vex", "`enc_entrance_m01`", "the defensive waves, done once they are dead (ours)"],
    ["6", "`phase_engineering_outro`", "`entrance` (65)", "none (inferred)", "none", "the outro cinematic, a 3 s wait (open value, ours), then `set_activity_complete()` and the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: a phase's region is the slice its first objective is served in in that run (the intro and outro: the slices of their cinematics).",
  replay: "`phase_shattered_coast_intro` begins at 0 s, `phase_shattered_coast_sensors` 21, `phase_entrance_goto` 120, `phase_entrance_vex_conflux` 143, `phase_entrance_resist_vex` 191, `phase_engineering_outro` 215, `activity_complete` at about 239 s with 7 assists (one of them the player's use of the conflux; without that assist the replay stops at the Vex block)",
  members: 48,
  openValues: "- 54 s and 40 s: how long the first and the second sensor objective wait: the 56578 reference script's timing (one reference; whether a player can shorten a scan is not observed); each wait starts after the objective's incoming line has finished (up to 15 s), so completion is a little later than in the reference. An optional reminder line before the second sensor and a closing line are not rows of this bundle and are not written.\n- The Vex block is done by a player using the conflux (the reference completes it on the block's interactable); the marching squads no longer end it. Ours: the interaction is the activity-flag filter form (an object, a filter and an interactable).\n- 3 s: the wait before the activity completes. Open value, ours.\n- That the Vex block and the waves belong to the objectives above, and that kill and resist end separately, are ours (that run shows kill and resist overlapping and ending together).\n",
  openList: "Here kill the Vex (phase 4) and resist the Vex (phase 5) run one after the other, not overlapping as in that run. Open: what a sensor needs beyond the wait; what using the conflux does in the world; the objectives' own overlap; the squads that run does not show change.",
  notWritten: [
    "The mission's dialogue and music sequences and the objectives' own incoming and completion lines beyond waiting on them.",
    "The sensors' encounter binding rows, the phase's globals, the nav points and action points, the kill and resist volumes, `pt_in_baby_shat` and its location `baby_shat`.",
    "The Vex block network object (`o_vex_block_network_a`), the door hack prefab, the minotaur, the tier 2 anchors, the squad members, the marchers' control point paths, the spawn volumes and action point, the candy objects and the dig-site bundle.",
    "The squad groups (the rows list no children).",
    COMMON_NOT_WRITTEN,
  ],
};

const EYE = {
  world: "act_venus_m07_northern_tides",
  title: "Eye of a Gate Lord",
  activity: 193,
  spec: "venus_m07.mjs",
  extraClass: "the mega warpgate, the boss pillar's altar",
  encLayout: "| `es/act_venus_m07_northern_tides/act_venus_m07_northern_tides/enc_*.es` | one file per encounter bundle, named for its bundle |\n",
  provenance: `**The start slice is \`capture\`: slice set 24**, which matches the fixture. It is a slice whose region name was not found, so the script writes its region hash \`0x8E80D8BE\`.

**The slice sequence is \`capture\`:** one run of the live capture shows 24, 72, 32, 224, 168, 104 (\`complex\` is 32, \`southern_tides\` 168, \`northern_tides\` 104; 24, 72 and 224 have no name found). The objective order in that run is \`capture\`: the Vex node scan in 24, 72 and 32; the goto to the Northern Tides in 32, 224 and 168; the ascent of the steps in 168 and 104; the summon of the Gatekeeper and its kill in 104; then the activity completes (the mega warpgate object changes just before).

**The last phase is inferred.** \`phase_northern_tides_outro\` has no objective and no other row; it is placed after the boss. The type-60 order of the others is \`capture\`.

**The squads are the ones one run of the live capture shows activate; which objective each belongs to is ours.** The vex-gate pocket's squads in the order that run shows, served on the entry to 168 during the goto; and the boss bundle's in slice 104 in order (the first transition squad as the ascent starts, the hills, the boss with its invincible hop-on near the kill, the adds, the hobgoblins). Which trigger starts which group is read from the names (ours). The harpies and snipers of the boss and hill groups, the fourth boss goblin squad, the back transition squad and the bottom hill squad did not change in that run and are not placed.`,
  names: "The phase bundle is the world's own name; both encounters matched a name (`enc_south_tides_m07` and `enc_north_tides_m07`); the other bundles of the world hold no name found. `3854b365` holds the mission's sequences (37 rows) and is not written.",
  bundles: [
    ["`act_venus_m07_northern_tides`", "`0xd6817c89`", "the five phase rows (type 60), their objectives, triggers and volumes (50 rows)"],
    ["`enc_south_tides_m07`", "`0x0b2207ec`", "the vex-gate pocket: the pocket and gate squads, the warp gates (135 rows)"],
    ["`enc_north_tides_m07`", "`0xe2e79d8e`", "the boss group: the transition, the hills, the boss, the adds, the hobgoblins, the mega warpgate (152 rows)"],
  ],
  regionCheck: "The regions `complex` 32, `southern_tides` 168 and `northern_tides` 104 each equal the region hash of that slice set, and `0x8E80D8BE` is that of slice set 24, which is the check that a match is not a hash coincidence.",
  orderLabel: "`capture` except the last phase, which is inferred (above)",
  phases: [
    ["1", "`phase_complex_scan_node`", "`0x8E80D8BE` (24, the start)", "Vex node scan", "none", "ready, then a wait (open value, ours)"],
    ["2", "`phase_southern_tides_goto`", "`complex` (32)", "goto the Northern Tides", "`enc_south_tides_m07`", "the pocket squads behind their triggers, then the goto"],
    ["3", "`phase_northern_tides_ascend_steps`", "`southern_tides` (168)", "ascend the steps", "`enc_north_tides_m07`", "the transition squad and the hills; the phase's trigger (`pt_top_stairs`)"],
    ["4", "`phase_northern_tides_boss`", "`northern_tides` (104)", "summon, kill the Gatekeeper", "`enc_north_tides_m07`", "the altar and a wait (open value, ours); the boss, adds and hobgoblins, done once the boss is dead (ours); the warpgate"],
    ["5", "`phase_northern_tides_outro`", "`northern_tides` (104)", "none (inferred)", "none", "a 3 s wait (open value, ours), then `set_activity_complete()` and the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: a phase's region is the slice its first objective is served in in that run.",
  replay: "`phase_complex_scan_node` begins at 0 s, `phase_southern_tides_goto` 13, `phase_northern_tides_ascend_steps` 36, `phase_northern_tides_boss` 58, `phase_northern_tides_outro` 95, `activity_complete` at about 98 s with 9 assists",
  members: 73,
  openValues: "- 10 s (twice): the Vex node scan and the summon of the Gatekeeper: nothing in the rows or the capture says what completes them. Open value, placeholder of ours.\n- 3 s: the wait before the activity completes. Open value, ours.\n- Which squads each objective counts, which trigger starts which group, and what kills the Gatekeeper are ours.\n",
  openList: "Open: what a scan needs; what summons the Gatekeeper; the invincible hop-on; the squads that run does not show change.",
  notWritten: [
    "The mission's dialogue and music sequences (the sequence bundle `3854b365`), the roar sequence and the objectives' own incoming and completion lines beyond waiting on them.",
    "The Vex node's encounter binding, the boss pillar's AI objective, volume, firing area and monitor, the bubble and pillar monitors, the respawn trigger group and its volume, the nav points and action points.",
    "The invincible hop-on (`ho_invincible`) and the boss and clear filters, the warpgate's squad and its member, the minotaur roar object, the kill volumes, the candy objects.",
    "The squads that run does not show change: the pocket and gate snipers and reinforcements, the north tides snipers and hydra and the warp gate prefabs; the boss and hill harpies and snipers, the fourth boss goblin squad, the back transition squad and the bottom hill squad.",
    "The squad groups (the rows list no children).",
    COMMON_NOT_WRITTEN,
  ],
};

export function readmesBatch4() {
  for (const m of [GRAVE, NIGHT, STRANGER, EYE]) write(path.join(OUT, m.world, "README.md"), readme(m));
}

// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The READMEs of the fifth batch of story missions (Exclusion Zone, The Garden's Spire, A Rising Tide, The Black Garden).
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
\`tools/script-host/tools/strike-gen\`) and the way the other story missions were (#515, #519, #522); the generator is \`tools/script-host/tools/story-gen\` (\`${m.spec}\`).

Offline results only: the replay below is a unit test (\`tools/script-host/test/story_batch5.test.mjs\`) on the content export, with no emulator, no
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
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch5.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
\`\`\`

The compile tests need only BullShcript; the replays skip, saying so, without \`D1_BUNDLES_DIR\`.
`;
}

const SEQ_LINE = "The mission's dialogue and music sequences and the objectives' own incoming and completion lines beyond waiting on them.";

const EXCLUSION = {
  world: "act_mars_m01_valley",
  sources: "**One community source:** the garage's doors and cages (the garage control and the Sparrow terminal's cage created and set to 1, then the door and the lights set to 1; ours: once the control placement has been used, where the reference waits for the cage to be destroyed), the checkpoint's Ghost cage (created and set to 1 after the console is used) and the valley's warp gate (created at 0, then 1; ours: when the party is near the overlook, where the reference waits for the Vex squad at the gate to die) follow Blam Network's restored 56578 mission scripts (Fukugen Daihon, read from a local checkout; see THIRD_PARTY.md), as values, order and timing in our own words. Every other flow below is read from row names and is labelled ours or inferred.",
  title: "Exclusion Zone",
  activity: 196,
  spec: "mars_m01.mjs",
  extraClass: "the cutscene, the placements",
  encLayout: "| `es/act_mars_m01_valley/act_mars_m01_valley/enc_*.es` | one file per encounter bundle, named for its bundle |\n",
  provenance: `**The start slice is \`capture\`: slice set 145** (\`plains\`), which matches the fixture; slice sets 144 and 145 share one region hash, so the region name is \`plains\` for both.

**The slice sequence is \`capture\`:** one run of the live capture shows 145, 144, 8, 24, 208 (\`plains\`, \`battleground\`, \`cabal_checkpoint\`, \`valley\`). The objective order in that run is \`capture\`: the vent, the control and the kill in 144; the goto from 144 to 24; the console and the loot in 24; the monitor from 24 to 208; then the activity completes. Phase membership comes from the row-name prefixes. The type-60 phase order phase_plains_intro, phase_plains_base, phase_checkpoint, phase_checkpoint_boss, phase_valley is \`capture\`.

**The first phase is inferred.** \`phase_plains_cinematic\` holds a cutscene and no objective; it is placed first. Cinematic playback and type-60 rows are never on the capture's wire.

**The squads are the ones one run of the live capture shows activate; which objective each belongs to is ours.** The plains bundle's squads in slice 144, in order (the base dropship, the base legionaries and phalanx, the backup legionaries, the sand dropship, the anchor centurion and the sand legionaries; \`sq_anchor_phalanx\` never changed), and the checkpoint bundle's in slice 24 (the road, the overlook and the bunker squads, then the boss part: the dropship, the phalanxes, the psions, the boss and its legionaries). Which trigger starts which group is read from the names (ours).`,
  names: "The phase bundle is the world's own name; three encounters matched a name (`enc_plains_m01`, `enc_checkpoint_m01` and `enc_valley_amb1`); the other bundles of the world hold no name found. `0x11b7a83e` holds the mission's music sequences (37 rows) and is not written.",
  bundles: [
    ["`act_mars_m01_valley`", "`0xc1799e02`", "the six phase rows (type 60), their objectives, triggers and volumes (68 rows)"],
    ["`enc_plains_m01`", "`0x420903e4`", "the plains: the base and sand squads, the vent and control placements, the triggers, the garage door, lights, control and cage (92 rows)"],
    ["`enc_checkpoint_m01`", "`0x20e6676d`", "the Cabal checkpoint: the road, overlook and bunker squads, the boss part, the console placement, the Ghost's cage (105 rows)"],
    ["`enc_valley_amb1`", "`0x866b68df`", "the valley's ambient bundle: only its warp gate is written (161 rows)"],
  ],
  regionCheck: "The regions `plains` 144 and 145 (one hash for both), `cabal_checkpoint` 24 and `valley` 208 each equal the region hash of that slice set, which is the check that a match is not a hash coincidence.",
  orderLabel: "`capture` except the first phase, which is inferred (above)",
  phases: [
    ["1", "`phase_plains_cinematic`", "`plains` (145, the start)", "none (inferred)", "none", "ready, then the cutscene, until it is done"],
    ["2", "`phase_plains_intro`", "`plains` (144)", "vent, control", "`enc_plains_m01`", "the dunes trigger, the plains' squads and the vent placement; the control near trigger and the control placement"],
    ["3", "`phase_plains_base`", "`plains` (144)", "kill", "`enc_plains_m01`", "done once the plains' squads are dead (ours)"],
    ["4", "`phase_checkpoint`", "`plains` (144, then 24)", "goto, console", "`enc_checkpoint_m01`", "the goto; the road squads behind their triggers and the console placement"],
    ["5", "`phase_checkpoint_boss`", "`cabal_checkpoint` (24)", "loot", "`enc_checkpoint_m01`", "the boss part, done once the boss is dead (ours)"],
    ["6", "`phase_valley`", "`cabal_checkpoint` (24, then 208)", "monitor", "none", "the overlook trigger and a wait (open value, ours), then a 3 s wait, `set_activity_complete()` and the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: a phase's region is the slice its first objective is served in in that run.",
  replay: "`phase_plains_cinematic` begins at 0 s, `phase_plains_intro` 21, `phase_plains_base` 107, `phase_checkpoint` 126, `phase_checkpoint_boss` 173, `phase_valley` 197, `activity_complete` at about 234 s with 16 assists",
  members: 81,
  openValues: "- 10 s: the monitor objective: nothing in the rows or the capture says what completes it. Open value, placeholder of ours.\n- 3 s: the wait before the activity completes. Open value, ours.\n- Which squads each objective counts, which trigger starts which group, and what the vent, control and console placements need are ours.\n",
  openList: "Open: what completes the monitor; the loot; what the placements do in the world; the squads that run does not show change.",
  notWritten: [
    "The mission's music sequences (the bundle `0x11b7a83e`), the alarm and ambience sequences and " + SEQ_LINE.replace("The mission's dialogue and music sequences and ", ""),
    "The music trigger `pt_checkpoint_music_start` and its volume (rows of the phase bundle outside every phase, which the generator does not declare), the objectives' nav points, encounter bindings and the loot row.",
    "The plains' doors, lights, garage and terminal objects, its pilots, firing areas, squad groups and control points; the checkpoint's ghost cage and dynamic objects.",
    "The squads that run does not show change (`sq_anchor_phalanx`).",
    COMMON_NOT_WRITTEN,
  ],
};

const SPIRE = {
  world: "act_mars_m05_warbase",
  sources: "**One community source:** the gatehouse's doors (the side doors, the ambush door and the invisible ambush device created at 0, the side doors and the device set to 1 as the first wave is placed and the side doors back to 0 with the second, the ambush door set to 1 0.7 s after the door button is used) follow Blam Network's restored 56578 mission scripts (Fukugen Daihon, read from a local checkout; see THIRD_PARTY.md), as values, order and timing in our own words. Every other flow below is read from row names and is labelled ours or inferred.",
  title: "The Garden's Spire",
  activity: 200,
  spec: "mars_m05.mjs",
  extraClass: "the placements",
  encLayout: "| `es/act_mars_m05_warbase/act_mars_m05_warbase/enc_*.es` | one file per encounter bundle, named for its bundle |\n",
  provenance: `**The start slice is \`capture\`: slice set 144** (\`plains\`).

**The slice sequence is \`capture\`:** one run of the live capture shows 144, 8, 160, 112, 72, 224 (\`plains\`, \`battleground\`, \`rubicon\`, \`mesa\`, \`gatehouse\`, \`warbase\`; slice 8 is passed through). The objective order in that run is \`capture\`: the Rubicon goto, the mesa goto, the mesa button, the gatehouse goto, the wall, the ambush, the door button, the warbase goto, then in the warbase the ascend trigger *before* the clear (the clear's row has the lower index; the script follows the activation order), button b, the boss kill and button c; then the activity completes. Phase membership comes from the row-name prefixes. The type-60 phase order is \`capture\`.

**The last phase is inferred.** \`phase_warbase_complete\` has no objective and no other row; it is placed last. **The hellmouth phase (2) is not a row of the export** and is not written: the numbering skips it.

**The squads are the ones one run of the live capture shows activate; which objective each belongs to is ours.** The Rubicon bundle's second floor squads and the countdown squads (served on the entry to 160); the gatehouse's three waves and mini-boss (served on the entry to 72); and the warbase's bridge, last line, pre-boss and boss squads in order (slice 224). Which trigger starts which group is read from the names (ours).`,
  names: "The phase bundle is the world's own name; the three encounters matched a name (`enc_rubicon_amb1`, `enc_gatehouse_m05` and `enc_warbase_m05`); the other bundles of the world hold no name found. `enc_checkpoint_amb1` (`0xdfdd0e7e`, 51 rows) never changed in that run and is not written; `0x3d68033c` holds the mission's music sequences (55 rows) and is not written.",
  bundles: [
    ["`act_mars_m05_warbase`", "`0x33ccb0f0`", "the nine phase rows (type 60), their objectives, placements, triggers and volumes (111 rows)"],
    ["`enc_rubicon_amb1`", "`0x21709520`", "the Rubicon: the second floor, the countdown and the drop squads, the triggers (132 rows)"],
    ["`enc_gatehouse_m05`", "`0xdb9e22b4`", "the gatehouse: the waves, the mini-boss and the exit squads, the doors (127 rows)"],
    ["`enc_warbase_m05`", "`0xf305afe6`", "the warbase: the bridge, the last line, the pre-boss and the boss squads, the triggers, the key prefab (152 rows)"],
  ],
  regionCheck: "The regions `plains` 144, `rubicon` 160, `mesa` 112, `gatehouse` 72 and `warbase` 224 each equal the region hash of that slice set, which is the check that a match is not a hash coincidence.",
  orderLabel: "`capture` except the last phase, which is inferred (above)",
  phases: [
    ["1", "`phase_1_rubicon_goto`", "`plains` (144, the start)", "goto the Rubicon", "none", "ready, then the goto"],
    ["2", "`phase_3_mesa_goto`", "`rubicon` (160)", "goto the mesa", "`enc_rubicon_amb1`", "the Rubicon's squads, then the goto"],
    ["3", "`phase_4_mesa`", "`mesa` (112)", "the button", "none", "a wait (open value, ours)"],
    ["4", "`phase_5_gatehouse_goto`", "`mesa` (112, then 72)", "goto the gatehouse", "none", "the goto"],
    ["5", "`phase_6_gatehouse`", "`gatehouse` (72)", "wall, ambush, door button", "`enc_gatehouse_m05`", "the wall trigger; the waves and mini-boss, dead (ours); the door placement, used once"],
    ["6", "`phase_7_warbase_goto`", "`gatehouse` (72, then 224)", "goto the warbase", "none", "the goto"],
    ["7", "`phase_7_5_warbase`", "`warbase` (224)", "ascend, clear", "`enc_warbase_m05`", "the ascend trigger with the bridge squads behind theirs; the clear once the bridge squads are dead (ours)"],
    ["8", "`phase_8_warbase`", "`warbase` (224)", "button b, kill the boss, button c", "`enc_warbase_m05`", "the two button placements, used once each; the boss steps behind the pre-boss and boss triggers, done once the boss is dead (ours)"],
    ["9", "`phase_warbase_complete`", "`warbase` (224)", "none (inferred)", "none", "a 3 s wait (open value, ours), then `set_activity_complete()` and the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: a phase's region is the slice its first objective is served in in that run.",
  replay: "`phase_1_rubicon_goto` begins at 0 s, `phase_3_mesa_goto` 23, `phase_4_mesa` 46, `phase_5_gatehouse_goto` 58, `phase_6_gatehouse` 80, `phase_7_warbase_goto` 215, `phase_7_5_warbase` 238, `phase_8_warbase` 302, `phase_warbase_complete` 409, `activity_complete` at about 412 s with 20 assists",
  members: 111,
  openValues: "- 10 s: the mesa button (it has no placement row of its own): nothing in the rows or the capture says what completes it. Open value, placeholder of ours.\n- 3 s: the wait before the activity completes. Open value, ours.\n- Which squads each objective counts, which trigger starts which group, and what the buttons do are ours.\n",
  openList: "Open: what completes the mesa button; the invulnerability hop-on (`ho_ultra_invuln`: no verb of its type is known); the squads that run does not show change.",
  notWritten: [
    "The mission's music sequences (the bundle `0x3d68033c`), the alarm and wave announcement sequences and " + SEQ_LINE.replace("The mission's dialogue and music sequences and ", ""),
    "The phases' climax trigger groups and their volumes, the ghost and Minotaur eye objects, the objectives' encounter bindings, nav points and action points.",
    "`pt_bubble` of the warbase bundle (it has no volume of its own name there; the other two bubble triggers are declared and not waited on).",
    "The invulnerability hop-on `ho_ultra_invuln`, the key prefab's objects (laser, pillar, cable, eye), the boss arena volume, the squad groups, the control points and the filters.",
    "The squads that run does not show change, among them the Rubicon's bunkers, walls, courtyard and drop assault, the gatehouse's exit squads and the warbase's start, snipers and later last-line and pre-boss squads.",
    COMMON_NOT_WRITTEN,
  ],
};

const TIDE = {
  world: "act_mars_m06_subway",
  title: "A Rising Tide",
  activity: 202,
  spec: "mars_m06.mjs",
  extraClass: "the closing placement",
  encLayout: "| `es/act_mars_m06_subway/act_mars_m06_subway/enc_*.es` | one file per encounter bundle, named for its bundle |\n",
  provenance: `**The start slice is \`capture\`: slice set 144** (\`plains\`).

**The slice sequence is \`capture\`:** one run of the live capture shows 144, 8, 16, 192, 96, 176 (\`plains\`, \`battleground\`, \`bg_ruin\`, \`transit\`, \`lobby\`, \`subway\`; 16 and 192 are passed through). The objective order in that run is \`capture\`: the battleground goto, the battleground interaction, the lobby goto, the south and the north lobby triggers, the subway goto, the warp gate kill, the generic clear and the subway interaction; then the activity completes. **The south and north lobby objectives are active at once in that run; the script runs them one after the other, south first (ours).** Phase membership comes from the row-name prefixes. The type-60 phase order is \`capture\`.

**No phase is inferred.** Every phase has an objective.

**The squads are the ones one run of the live capture shows activate; which objective each belongs to is ours.** The lobby bundle's south and north squads (served on the entry to 96) and the subway bundle's platform and warp gate squads (served on the entry to 176), in order. Which trigger starts which group is read from the names (ours). The warp gate prefabs' own squads (\`pf_warp_gate1\` to 5) never changed in that run and are not written; the kill waits on the gate squads one run of the live capture shows (ours).`,
  names: "The phase bundle is `act_mars_m06_subway` hashed as written (its group id is `0x0c4fdbf5`); the three encounters matched a name (`enc_lobby_m06`, `enc_subway_m06` and `enc_gatehouse_amb1`); the other bundles of the world hold no name found. `0x04e6ac69` holds the mission's sequences (24 rows) and is not written.",
  bundles: [
    ["`act_mars_m06_subway`", "`0x0c4fdbf5`", "the eight phase rows (type 60), their objectives, triggers and volumes (75 rows)"],
    ["`enc_lobby_m06`", "`0xf2d4113c`", "the lobby: the south and north squads and their triggers (147 rows)"],
    ["`enc_subway_m06`", "`0xc38f3243`", "the subway: the platform and warp gate squads, the gate prefabs, the triggers (229 rows)"],
    ["`enc_gatehouse_amb1`", "`0x0f0dd50d`", "the gatehouse ambush: only its lights trigger is written (71 rows)"],
  ],
  regionCheck: "The regions `plains` 144, `battleground` 8, `lobby` 96 and `subway` 176 each equal the region hash of that slice set (as do `bg_ruin` 16 and `transit` 192, which are no phase's region), which is the check that a match is not a hash coincidence.",
  orderLabel: "`capture`",
  phases: [
    ["1", "`phase_m06_battleground_goto`", "`plains` (144, the start)", "goto the battleground", "none", "ready, then the goto"],
    ["2", "`phase_m06_battleground`", "`battleground` (8)", "the battleground interaction", "none", "a wait (open value, ours)"],
    ["3", "`phase_m06_lobby_goto`", "`battleground` (8, then 96)", "goto the lobby", "`enc_gatehouse_amb1`", "the goto; the lights trigger declared"],
    ["4", "`phase_m06_lobby_s`", "`lobby` (96)", "the south trigger", "`enc_lobby_m06`", "the south squads behind their triggers, the objective's own trigger"],
    ["5", "`phase_m06_lobby_n`", "`lobby` (96)", "the north trigger", "`enc_lobby_m06`", "the north squads behind their triggers, the objective's own trigger (after the south one: ours)"],
    ["6", "`phase_m06_subway_goto`", "`lobby` (96, then 176)", "goto the subway", "none", "the goto; the bubble monitor declared"],
    ["7", "`phase_m06_subway`", "`subway` (176)", "kill the warp gates, clear", "`enc_subway_m06`", "the platform and gate squads behind their triggers, dead (ours); the last squad of the run, dead (ours)"],
    ["8", "`phase_m06_subway_close`", "`subway` (176)", "the subway interaction", "none", "the placement, used once; then a 3 s wait (open value, ours), `set_activity_complete()` and the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: a phase's region is the slice its first objective is served in in that run.",
  replay: "`phase_m06_battleground_goto` begins at 0 s, `phase_m06_battleground` 23, `phase_m06_lobby_goto` 36, `phase_m06_lobby_s` 58, `phase_m06_lobby_n` 80, `phase_m06_subway_goto` 104, `phase_m06_subway` 127, `phase_m06_subway_close` 279, `activity_complete` at about 304 s with 17 assists",
  members: 109,
  openValues: "- 10 s: the battleground interaction (it has no placement row of its own): nothing in the rows or the capture says what completes it. Open value, placeholder of ours.\n- 3 s: the wait before the activity completes. Open value, ours.\n- Which squads each objective counts, which trigger starts which group, and what completes the warp gate kill are ours.\n",
  openList: "Open: what completes the battleground interaction; the warp gates' own squads and the warp gate hop-on; what the closing interaction does in the world; the squads that run does not show change.",
  notWritten: [
    "The mission's sequences (the bundle `0x04e6ac69`) and " + SEQ_LINE.replace("The mission's dialogue and music sequences and ", ""),
    "`pt_bubble` (no volume of its own name in the gatehouse ambush bundle), the gatehouse ambush's squads, doors, lights device and dynamics, the lobby objectives' encounter rows and every nav point and action point.",
    "The warp gate prefabs (`pf_warp_gate1` to 5 with their squads and members), the warp gate hop-on (`ho_warpgate_invincible`) and filter, the destroy and clear volumes, the ghost pulse and Vex block objects, the squad groups, the clouds' members and the firing areas.",
    "The squads that run does not show change (`sq_s_cloud3` and its support, `sq_n_cloud2_support1` and `_support2`, the first gate's second and infinite supports, the infinite supports of gates 2 to 4 and the anchors of gates 3 and 5).",
    COMMON_NOT_WRITTEN,
  ],
};

const GARDEN = {
  world: "act_mars_m07_lowergarden",
  sources: "**One community source:** the upper garden's door to the lower garden (device position 1, 1 s after the boss is dead) and the lower garden's devices (the two controls and ghost cages, the spire's scaffolding, eye and tower, the block, the kiosk's positions, the key and its lasers and the door to the heart, 27 s after the lasers appear; ours: the glyph and kiosk steps wait for the party reaching the glyph and the kiosk placement's use, where the reference waits for objects we do not write) follow Blam Network's restored 56578 mission scripts (Fukugen Daihon, read from a local checkout; see THIRD_PARTY.md), as values, order and timing in our own words. Every other flow below is read from row names and is labelled ours or inferred.",
  title: "The Black Garden",
  activity: 204,
  spec: "mars_m07.mjs",
  extraClass: "the cutscene, the kiosk placement, the heart prefab",
  encLayout: "| `es/act_mars_m07_lowergarden/act_mars_m07_lowergarden/enc_*.es` | one file per encounter bundle, named for its bundle |\n",
  provenance: `**The start slice is \`capture\`: slice set 144** (\`plains\`).

**The slice sequence is \`capture\`:** one run of the live capture shows 144, 8, 24, 208, 32, 200, 104, 105 and back to 104 (\`plains\`, \`battleground\`, \`cabal_checkpoint\`, \`valley\`, \`catacombs\`, \`uppergarden\`, \`lowergarden\`; 105 shares the lower garden's region hash and is the detour of the cinematic). The objective order in that run is \`capture\`: the valley goto (144 to 208), the kill and the gate (208), the catacombs goto (208 to 32), the pit (32 to 200), the upper garden kill (200), the lower garden goto (200 to 104), the glyphs, the kiosk and the heart goto (104). The three final kills (hopdown, darkness, climax) appear in that run and never show active. Phase membership comes from the row-name prefixes. The type-60 order valley, catacombs, uppergarden, lowergarden, then hopdown, darkness and climax is \`capture\`.

**Three phases are inferred.** \`phase_plains\` (no objective, slice 144) is placed first; \`phase_lowergarden_cinematic\` (the 105 detour) is placed after the lower garden; \`phase_lowergarden_final\` is placed last. **The activation of the three final kills is inferred**: they are scripted in the order hopdown, darkness, climax (ours).

**The squads are the ones one run of the live capture shows activate; which objective each belongs to is ours.** The checkpoint ambush's two psions (served on the entry to 24); the catacombs' hall, pit and foyer squads (served on the entry to 32); the upper garden's squads, the boss among them (served on the entry to 200); and the lower garden's foyer, glyph, centre and nexus squads (served on the entry to 104), its five minion waves (served in 105) and the three heart minotaurs of the heart prefab, which also appears in the phase bundle under the cinematic phase. Which trigger starts which group is read from the names (ours). The follow-on cinematic, A Hero's Return (activity 206), is a separate activity and is not part of this script.`,
  names: "The phase bundle is the world's own name; all four encounters matched a name (`enc_checkpoint_amb1`, `enc_catacombs_m07`, `enc_uppergarden_m07` and `enc_lowergarden_m07`); the other bundles of the world hold no name found. `0xe44359c7` holds the mission's music sequences (46 rows) and is not written.",
  bundles: [
    ["`act_mars_m07_lowergarden`", "`0xf937a69b`", "the ten phase rows (type 60), their objectives, triggers, the cutscene and the heart prefab (116 rows)"],
    ["`enc_checkpoint_amb1`", "`0xdfdd0e7e`", "the checkpoint ambush: the road, bunker and psion squads (51 rows)"],
    ["`enc_catacombs_m07`", "`0xc1c8a8ac`", "the catacombs: the hall, pit and foyer squads and triggers (75 rows)"],
    ["`enc_uppergarden_m07`", "`0x975aff36`", "the upper garden: the overlook, gulch, pit, stair and bottom squads, the boss (121 rows)"],
    ["`enc_lowergarden_m07`", "`0x369a44dd`", "the lower garden: the foyer, glyph, centre, nexus and minion squads, the kiosk and glyph placements, the heart prefab (225 rows)"],
  ],
  regionCheck: "The regions `plains` 144, `cabal_checkpoint` 24, `valley` 208, `catacombs` 32, `uppergarden` 200 and `lowergarden` 104 and 105 (one hash for both) each equal the region hash of that slice set, which is the check that a match is not a hash coincidence.",
  orderLabel: "`capture` except the three phases marked inferred (above)",
  phases: [
    ["1", "`phase_plains`", "`plains` (144, the start)", "none (inferred)", "none", "ready, then a wait (open value, ours)"],
    ["2", "`phase_valley`", "`plains` (144, then 208)", "goto, kill, gate", "`enc_checkpoint_amb1`", "the psions as the goto starts; the kill once they are dead (ours); the gate trigger"],
    ["3", "`phase_catacombs`", "`valley` (208, then 32)", "goto the catacombs", "none", "the goto"],
    ["4", "`phase_uppergarden`", "`catacombs` (32, then 200)", "pit, kill", "`enc_catacombs_m07`, `enc_uppergarden_m07`", "the start trigger; the catacombs' squads behind their triggers and the pit; the upper garden's squads, dead (ours)"],
    ["5", "`phase_lowergarden`", "`uppergarden` (200, then 104)", "goto, glyphs, kiosk, heart goto", "`enc_lowergarden_m07`", "the goto; the foyer and glyph squads behind their triggers; the kiosk placement, used once; the heart goto"],
    ["6", "`phase_lowergarden_cinematic`", "`lowergarden` (105, inferred)", "none (inferred)", "`enc_lowergarden_m07`", "the cutscene, the five minion waves one after the other (ours), then the phase's heart squads"],
    ["7", "`phase_lowergarden_hopdown`", "`lowergarden` (104)", "kill (inferred activation)", "`enc_lowergarden_m07`", "the waves dead, then the first heart minotaur dead (ours)"],
    ["8", "`phase_lowergarden_darkness`", "`lowergarden` (104)", "kill (inferred activation)", "`enc_lowergarden_m07`", "the boss trigger, then the second heart minotaur dead (ours)"],
    ["9", "`phase_lowergarden_climax`", "`lowergarden` (104)", "kill (inferred activation)", "`enc_lowergarden_m07`", "the third heart minotaur dead (ours)"],
    ["10", "`phase_lowergarden_final`", "`lowergarden` (104)", "none (inferred)", "none", "a 3 s wait (open value, ours), then `set_activity_complete()` and the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: a phase's region is the slice its first objective is served in in that run; the three final kills never show active there, so their region is the lower garden's by inference.",
  replay: "`phase_plains` begins at 0 s, `phase_valley` 4, `phase_catacombs` 53, `phase_uppergarden` 76, `phase_lowergarden` 228, `phase_lowergarden_cinematic` 379, `phase_lowergarden_hopdown` 399, `phase_lowergarden_darkness` 500, `phase_lowergarden_climax` 542, `phase_lowergarden_final` 564, `activity_complete` at about 567 s with 33 assists",
  members: 168,
  openValues: "- 3 s (twice): the first phase's wait and the wait before the activity completes. Open value, ours.\n- Which squads each objective counts, which trigger starts which group, which wave and heart squad belongs to which final kill, and how the phase's heart squads relate to the bundle's are ours.\n",
  openList: "Open: what the glyph placements and the heart do in the world; when the three final kills activate; the squads that run does not show change.",
  notWritten: [
    "The mission's music sequences (the bundle `0xe44359c7`), the vex announcement sequences and " + SEQ_LINE.replace("The mission's dialogue and music sequences and ", ""),
    "The glyph placements' object and filter arrays, the objective bindings of the glyphs and the kiosk, the monitors (`pm_valley`, `pm_catacombs`, `pm_ledge`, `pm_cabal_checkpoint`), the kill volumes, the nav points and the minion objectives.",
    "The heart prefab's objects (spectacle, heart, statues, minotaur stim, dumpling controls, collar light) and the three heart minotaurs' ultra members, the door prefab (tower, scaffolding, eye, door, key), the glyph, door and ghost-cage objects and devices, the boss row of type 62.",
    "The squads that run does not show change: the checkpoint's road and bunker legionaries and phalanx, the catacombs' pit minotaur and first foyer goblin, the upper garden's gulch minotaur and pit hobgoblins.",
    "The follow-on cinematic, A Hero's Return (activity 206), which is a separate activity.",
    COMMON_NOT_WRITTEN,
  ],
};

export function readmesBatch5() {
  for (const m of [EXCLUSION, SPIRE, TIDE, GARDEN]) write(path.join(OUT, m.world, "README.md"), readme(m));
}

// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The READMEs of the second batch of story missions (Siege of the Warmind, The Wakening, The Dreadnaught, The Promethean Code). The
// replay figures are the test's own output (script seconds).
import path from "node:path";
import { OUT, write } from "../strike-gen/lib.mjs";

const HEAD = "<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->\n<!-- SPDX-License-Identifier: GPL-2.0-or-later -->\n";
const TABLE = (head, rows) => `| ${head.join(" | ")} |\n|${head.map(() => "---").join("|")}|\n${rows.map((r) => `| ${r.join(" | ")} |`).join("\n")}\n`;
const LIST = (items) => items.map((x) => `- ${x}`).join("\n");

function readme(m) {
  const { world, title, activity } = m;
  return `${HEAD}# ${world}: the project's own ${title} script (build 56578)

BullShcript source for the story mission ${title} (world \`${world}\`; activity ${activity} and the activities that name the same world). It is **ours**: written for this
project from the rows of the content export, with its start slice, phase and objective order and slice sequence taken from one run of the live capture (Xbox 360, build 51539) of this
same world. It is not Bungie's script: the repo holds no script for this world; the restored sets were not read for this folder. The activity host starts it with its own start-only
stub otherwise. It is the mission's own folder: load it with \`D1_SCRIPTS_DIR_FOR=${world}=<this folder>\`. It is written the way the strikes were (#506,
\`tools/script-host/tools/strike-gen\`) and the way Shrine of Oryx and The Archive were (#515); the generator is \`tools/script-host/tools/story-gen\` (\`${m.spec}\`).

Offline results only: the replay below is a unit test (\`tools/script-host/test/story_batch2.test.mjs\`) on the content export, with no emulator, no
client and no player. Nothing here says the mission works in game.

## Layout

| Path | What it is |
|---|---|
| \`es/${world}/${world}.es\` | the root: the phases in order, their slice regions, the lifetime start |
| \`es/${world}/${world}/${world}_missionN.esp\` | one file per phase (objectives, triggers, the flow of the phase) |
${m.encLayout}| \`es/${world}/*.esu\` | small classes for rows that come in groups (the phase objective and its variants${m.extraClass ? ", " + m.extraClass : ""}) |

## The binder is written from the rows

The world's own group (\`0x4786c0e0\`, 21 rows: the lifetime, its timer, the scoreboard, \`players[0..15]\` and \`hard_wipe_globals\`; its name was not found among the names tried) is
not in this folder. The script host writes the binder in memory from the rows (\`synthesiseLifetimeBinders\` in
\`tools/script-host/src/scripts.mjs\`); the sidecar logs \`synthesised a lifetime binder for bundle 0x4786c0e0\`. No restored file is needed to load this folder.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **capture** = the live capture (Xbox 360, build 51539) of this same world, one run
each: its values are test targets, not constants, and no timing is taken from it (phase membership comes from row-name prefixes; type-60 phase rows and trigger firing are never on its wire); **ours** =
an arrangement we chose; **inferred** = a reading of ours with the way to confirm it; **open value** = a number that no row or source gives, a placeholder of ours.

${m.provenance}

**No community source was consulted.** Every flow below is read from row names and is labelled ours or inferred.

## Bundle names

Every group id of the export is the FNV-1 of a file name. ${m.names}

${TABLE(["Bundle", "Group id", "What it holds"], m.bundles)}
${m.regionCheck}

## Phases and objectives

Order is ${m.orderLabel}. The objectives of a phase are listed in the order one run of the live capture shows them.

${TABLE(["#", "Phase row", "Region (slice set)", "Objectives (row group)", "Encounter", "The phase"], m.phases)}
${m.regionNote}

## Replay

Against the content export, with the lab assist (20 s) releasing the player-only waits: ${m.replay}. Most of it is assist waits where a player would be the real wait.
The test also checks that every declared member (${m.members} of them) is a row of its bundle with the row type of its native type, and that the objectives are announced in the order one run of the live capture shows.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (\`*_objective*.esu\`, \`*_goto*.esu\`). Open value, placeholder of ours.
- 30 s: how long a boss's \`is_alive()\` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
${m.openValues}
## Not observable (open)

Dialogue, music and cinematics, trigger conditions, what causes a transition, counters, failure and retry, checkpoints and rewards are in neither the rows nor the capture.
${m.openList}
Everything the scripts do about them is ours and labelled so above.

## Not written

${LIST(m.notWritten)}

## Running it

\`\`\`sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch2.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
\`\`\`

The compile tests need only BullShcript; the replays skip, saying so, without \`D1_BUNDLES_DIR\`.
`;
}


const SIEGE = {
  world: "act_cosmo_m6_rasputin",
  title: "Siege of the Warmind",
  activity: 209,
  spec: "siege.mjs",
  extraClass: "",
  encLayout: "| `es/act_cosmo_m6_rasputin/act_cosmo_m6_rasputin/*.es` | one file per encounter bundle (the two named ones by their name, the two unnamed ones `bundle_<group id>.es`) |\n",
  provenance: `**The start slice is \`capture\`: slice set 48**, which matches the activity table's start. It is a public slice whose region name was not found, so the script writes its region hash \`0x6AA103C6\`.

**The slice sequence is \`capture\`:** one run of the live capture shows 48, 88, 144, 136. The objective order in that run is \`capture\`: the vendor goto (\`phase_rasputin_vendor_main\`) is active from 48 and completes around the entry to 144; the intro's terminal goto (\`phase_rasputin_intro\`) is active in 144 and then 136; the boss kill (\`phase_rasputin_boss\`, sparse frames) is served in 136. The phase order vendor_main, intro, boss is \`capture\`.

**The fourth phase is inferred.** The bundle has a fourth phase row, \`phase_rasputin_final\` (a goto to the end, trigger \`pt_end\`), whose objective the capture NEVER shows: in that run the activity completes after the boss phase. The script keeps the phase last, announces no objective in it and completes the activity after a short wait (ours). Ending at the boss phase would be equally consistent with the capture; the final objective is listed open.

**The squads are the ones one run of the live capture serves.** The two hall troopers (\`enc_rasputin_m6_hall\`), the two boss wizards \`sq_omnigul\` and \`sq_omnigul_watch\` (\`enc_rasputin_m6\`) and, until slice 136 loads, the tank, the dropship tank, the Fallen road squad and the Hive road squad of the two road bundles. Where and when each is placed is ours.`,
  names: "The phase bundle is the world's own name; two encounters matched a name (`enc_<region>_m6`); the two road bundles and the others hold no name found, so their scripts are files named for their group id.",
  bundles: [
    ["`act_cosmo_m6_rasputin`", "`0xa303830e`", "the four phase rows (type 60), their objectives, triggers and volumes (37 rows)"],
    ["`enc_rasputin_m6_hall`", "`0x698062d6`", "the hall: troopers, knights, thralls, the control room squads, the core door (75 rows)"],
    ["`enc_rasputin_m6`", "`0x60aa1f18`", "the boss: the two wizards, the minion waves, the enforcers (451 rows)"],
    ["`bundle_51f665ba`", "`0x51f665ba`", "the road's tank and dropship tank, ambient squads (85 rows; no name found)"],
    ["`bundle_6071a5f0`", "`0x6071a5f0`", "the road's Fallen and Hive squads, the Hive sea squads (62 rows; no name found)"],
  ],
  regionCheck: "The one region whose name was found, `rasputin`, is slice set 136 (the FNV-1 of the name equals the region hash of that set, which is the check that a match is not a hash coincidence); the hall and boss bundles are in it.",
  orderLabel: "`capture` except the last phase, which is inferred (above)",
  phases: [
    ["1", "`phase_rasputin_vendor_main`", "start slice (48)", "goto", "road bundles", "ready, then the goto to the vendor; the road squads are placed"],
    ["2", "`phase_rasputin_intro`", "slice 144", "goto the terminal", "`enc_rasputin_m6_hall`", "the hall troopers are placed, then the terminal goto"],
    ["3", "`phase_rasputin_boss`", "`rasputin` (136)", "kill", "`enc_rasputin_m6`", "the two boss wizards; the kill is done once both are dead"],
    ["4", "`phase_rasputin_final`", "`rasputin` (136)", "none (inferred)", "none", "a 3 s wait (ours), then `set_activity_complete()` and the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: the first phase plays in the start slice (48), the intro in 144 (a public slice with no name found, written by its region hash `0xB909C7B2`), the boss and the last phase in `rasputin` (136). Slice 88 is passed through and has no phase of its own.",
  replay: "`phase_rasputin_vendor_main` begins at 0 s, `phase_rasputin_intro` 23, `phase_rasputin_boss` 46, `phase_rasputin_final` 69, `activity_complete` at about 72 s with 3 assists",
  members: 27,
  openValues: "- 3 s: the wait before the activity completes (`phase_rasputin_final`). Ours.\n- Which of the hall and road squads must die, and where each is placed, are ours (one run of the live capture serves them and says no more).\n",
  openList: "Open: the fourth phase's objective (`sp_objective_goto_terminal`, trigger `pt_end`), which one run of the live capture never shows; the minion waves and enforcers of the boss; when the invulnerability hop-on turns off.",
  notWritten: [
    "The mission's dialogue and music sequences (the audio bundle) and the objectives' own incoming and completion lines beyond waiting on them.",
    "The final phase's objective and trigger (`phase_rasputin_final.sp_objective_goto_terminal`, `pt_end`), the boss phase's volume and nav point (`tv_core`, `np_core`) and its location row's use beyond a declaration.",
    "The rest of the hall bundle (knights, thralls, control room squads, the core door and its monitor, the hall triggers), the boss bundle's minions, enforcers, spawn objects, invulnerability hop-on and filter and vestige prefab, and the road bundles' ambient content.",
    "The other slice bundles (patrols, chests, thorium, events, ambient squads of the world).",
    "Checkpoints and rewards: not in the rows.",
  ],
};

const WAKENING = {
  world: "act_moon_m7_selection",
  title: "The Wakening",
  activity: 211,
  spec: "wakening.mjs",
  extraClass: "",
  encLayout: "| `es/act_moon_m7_selection/act_moon_m7_selection/enc_*.es` | one file per encounter bundle, named for its bundle |\n",
  provenance: `**The start slice is \`capture\`: slice set 8** (\`accelerator\`), which matches the activity table's start.

**The slice sequence is \`capture\`:** one run of the live capture shows 8, 48, 24, 88, 80 (\`accelerator\`, \`moonbase\`, \`launchtubes\`, \`strength\`, \`selection\`). The objective order in that run is \`capture\`: the launch tubes goto is active from 8 until the party is in 24; the selection goto is active in 24 and then 88; the hall goto and the boss kill are served in 80. The trigger rows served agree with the phases they belong to (\`pt_crota\` of the boss phase among them).

**The last phase is inferred.** \`moon_m7_phase_selection_final\` has no objective and no other row; it is placed after the boss. **The accelerator phase is not scripted:** \`moon_m7_phase_accelerator\` is never seen in the capture, nothing says where it plays, and the root does not declare it (open). Slice 8 is the accelerator's region, which is the start.

**The squads are the ones one run of the live capture serves.** The twist troopers (\`sq_twist_left_trooper\`, \`sq_twist_right_trooper\` of \`enc_selection_m7\`) and, on the load of slice 88, the first two exploders (\`sq_m7_exploder1\`, \`sq_m7_exploder2\` of \`enc_strength_m7\`). Where and when each is placed is ours. The boss is no squad one run of the live capture serves.`,
  names: "The phase bundle is the world's own name; the three encounters matched a name (`enc_<region>_m7`); the other bundles of the world hold no name found.",
  bundles: [
    ["`act_moon_m7_selection`", "`0xf8725c53`", "the six phase rows (type 60; five are played), their objectives, triggers and volumes (43 rows)"],
    ["`enc_selection_m7`", "`0x1bf75a33`", "the selection chamber (slice set 80): twist, hall, cave, deck, arena, Crota's spawns (473 rows)"],
    ["`enc_strength_m7`", "`0x7da1d57c`", "strength (slice set 88): exploders, shriekers, wizard (57 rows)"],
    ["`enc_launchtubes_m7`", "`0x52f0f353`", "the launch tubes (slice set 24): gates and squads (135 rows; not served by the capture, not written)"],
  ],
  regionCheck: "The regions `accelerator` 8, `launchtubes` 24, `moonbase` 48, `selection` 80 and `strength` 88 each equal the region hash of that slice set, which is the check that a match is not a hash coincidence.",
  orderLabel: "`capture` except the last phase, which is inferred (above)",
  phases: [
    ["1", "`moon_m7_phase_launchtubes`", "`accelerator` (8, the start)", "goto", "none", "ready, then the goto to the launch tubes"],
    ["2", "`moon_m7_phase_selection`", "`selection` (80)", "goto", "`enc_strength_m7`", "the two exploders, then the goto through Strength"],
    ["3", "`moon_m7_phase_selection_hall`", "`selection` (80)", "goto", "`enc_selection_m7`", "the two twist troopers, then the hall goto"],
    ["4", "`moon_m7_phase_selection_boss`", "`selection` (80)", "kill", "none", "Crota's trigger, a 10 s wait (open value), then the kill is done"],
    ["5", "`moon_m7_phase_selection_final`", "`selection` (80)", "none (inferred)", "none", "a 3 s wait (ours), then `set_activity_complete()` and the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: the first phase plays in the start slice (its goto is done on entering 24); the selection phases play in `selection` (80), the slice their names carry (the selection goto is active in 24 and 88 before it).",
  replay: "`moon_m7_phase_launchtubes` begins at 0 s, `moon_m7_phase_selection` 23, `moon_m7_phase_selection_hall` 46, `moon_m7_phase_selection_boss` 68, `moon_m7_phase_selection_final` 101, `activity_complete` at about 105 s with 4 assists",
  members: 28,
  openValues: "- 10 s: how long the boss objective waits after the Crota trigger (`moon_m7_phase_selection_boss`): nothing in the rows or the capture says what kills the boss. Open value, placeholder of ours.\n- 3 s: the wait before the activity completes. Ours.\n",
  openList: "Open: the accelerator phase (never seen, position unknown, not declared); what the boss is and what kills it; the rest of the selection bundle.",
  notWritten: [
    "The mission's dialogue and music sequences (the audio bundle, the crota chant) and the objectives' own incoming and completion lines beyond waiting on them.",
    "The accelerator phase (`moon_m7_phase_accelerator`, no rows), the selection dialogue trigger (`pt_selection_phase_dialog_a`), the arena volume and nav point of the boss phase, and the phases' location rows beyond a declaration.",
    "The rest of the selection bundle (twist knights and troopers, hall, cave, deck and ogre, the arena squads and minions, Crota's thrall spawns, the oversoul prefab, the flame sequences) and of the strength bundle (the other four exploders, shriekers, the wizard).",
    "The other slice bundles (patrols, chests, coils, events, ambient squads of the world).",
    "Checkpoints and rewards: not in the rows.",
  ],
};

const DREAD = {
  world: "mission_touchdown",
  title: "The Dreadnaught",
  activity: 275,
  spec: "dreadnaught.mjs",
  extraClass: "the cutscene",
  encLayout: "",
  provenance: `**The start slice is \`capture\`: slice 129** (the landing cinematic), which matches the activity table's start. The mission is private (no public host). The region name \`shroud\` is the region hash of both slice 128 and slice 129 (one hash for both); the start is slice 129.

**The slice sequence is \`capture\`:** one run of the live capture shows 129, 128, 72, 8 (\`shroud\`, \`shroud\`, \`core\`, \`breech\`). The objective order in that run is \`capture\`: \`goto_core\`, \`find_path\`, \`goto_core\` again, \`goto_core_fallback\` (the infiltrate phase, in 129 and 128); \`goto_core\` (slice 72), \`goto_core_fallback\`, \`disable_shroud\` (the disable-core phase); \`investigate_cabal\` (slice 8), \`deploy_link\` (the breech phase); \`eliminate_cabal\` (the secure phase); then the activity completes. The phase order infiltrate_shroud, disable_core, goto_breech, secure_breech is \`capture\`.

**The first and last phases are inferred.** \`phase_touchdown_cinematic_landing\` (the landing cinematic row) is placed first because the capture starts in the landing cinematic's slice, and \`phase_touchdown_outro\` last; neither has an objective in the capture.

**The fallback objectives are ours.** One run of the live capture shows each \`_fallback\` objective after its main one (order only). What brings it, whether a timer or the phase's \`objective_fallback_trigger\` is not observed: the scripts hold the main objective up to 60 s (open value: ours) and then announce the fallback.

**The squads are the ones one run of the live capture serves; their phase is ours.** The caves' two squads (\`0x9405a5b0\`) and the courtyard's door sentries and first summoner (\`0x9e35e180\`) go to the infiltrate phase; the three guards (\`0x45de78dc\`) to the disable-core phase; the breech task's squads (\`0x9e7d3c02\`) to the goto-breech phase; the ten Cabal squads of the assault bundle (\`0x0c6ea3a4\`, served to the end) to the secure phase, where \`eliminate_cabal\` is done once they are dead. When each is served is \`capture\`; which phase and objective it belongs to is ours. The bundles \`0x9e5c0663\`, \`0x4612a11e\`, \`0x3a56a729\`, \`0xabd45f37\` and \`0xe57d6be6\` hold no squad (objects, devices, a trigger) and are not scripted; the ghost dialogue sequences (\`0x5476e5b1\`) are not written.`,
  names: "The phase bundle is the world's own name (`mission_touchdown`); the five encounter bundles scripted hold no name found, so each is a file named for its group id.",
  bundles: [
    ["`mission_touchdown`", "`0x368a1501`", "the six phase rows (type 60), their objectives, triggers, volumes, devices and the cinematics (142 rows)"],
    ["`bundle_9405a5b0`", "`0x9405a5b0`", "the caves, exterior and hall squads (113 rows; no name found)"],
    ["`bundle_9e35e180`", "`0x9e35e180`", "the courtyard: sentries, summoners, mezzanine, shards, blight squads (552 rows; no name found)"],
    ["`bundle_45de78dc`", "`0x45de78dc`", "the ambient guards, officers, champions (178 rows; no name found)"],
    ["`bundle_9e7d3c02`", "`0x9e7d3c02`", "the breech defence: gateway, passage, wall, breech and transept squads (378 rows; no name found)"],
    ["`bundle_0c6ea3a4`", "`0x0c6ea3a4`", "the assault: Cabal waves, Hive waves, cutters, the goliath (191 rows; no name found)"],
  ],
  regionCheck: "The regions `shroud` (slices 128 and 129), `core` 72 and `breech` 8 each equal the region hash of that slice set.",
  orderLabel: "`capture` except the first and last phases, which are inferred (above)",
  phases: [
    ["1", "`phase_touchdown_cinematic_landing`", "`shroud` (129, the start)", "none", "none", "ready, then the landing cinematic until it is done (inferred first)"],
    ["2", "`phase_touchdown_infiltrate_shroud`", "`shroud`", "goto_core, find_path, goto_core, goto_core_fallback", "`bundle_9405a5b0`, `bundle_9e35e180`", "find_path at its trigger, goto_core again, a wait (open value), the fallback at its trigger"],
    ["3", "`phase_touchdown_disable_core`", "`core` (72)", "goto_core, goto_core_fallback, disable_shroud", "`bundle_45de78dc`", "the view trigger (a wait of 60 s first, open value), the fallback, then the three node capture triggers (inferred)"],
    ["4", "`phase_touchdown_goto_breech`", "`breech` (8)", "investigate_cabal, deploy_link", "`bundle_9e7d3c02`", "investigate at its trigger, a 10 s wait (open value)"],
    ["5", "`phase_touchdown_secure_breech`", "`breech` (8)", "eliminate_cabal", "`bundle_0c6ea3a4`", "the ten Cabal squads, done once they are dead (ours)"],
    ["6", "`phase_touchdown_outro`", "`breech` (8)", "none", "none", "a 3 s wait (ours), then `set_activity_complete()` and the lifetime's `end_game(30)` (inferred last)"],
  ],
  regionNote: "Regions: the first two phases play in `shroud`, the disable-core phase in `core` (72) and the last three in `breech` (8).",
  replay: "`phase_touchdown_cinematic_landing` begins at 0 s, `phase_touchdown_infiltrate_shroud` 21, `phase_touchdown_disable_core` 130, `phase_touchdown_goto_breech` 238, `phase_touchdown_secure_breech` 273, `phase_touchdown_outro` 296, `activity_complete` at about 300 s with 7 assists",
  members: 73,
  openValues: "- 60 s: how long a main objective is held before its fallback follows (infiltrate and disable-core phases). Open value, ours.\n- 10 s: how long the deploy-link objective waits: nothing in the rows or the capture says what completes it. Open value, placeholder of ours.\n- 3 s: the wait before the activity completes. Ours.\n",
  openList: "Open: what completes the disable and deploy objectives and which squads eliminate_cabal counts; the dustoff cinematic (\`lz_dustoff_cinematic\`) of the secure phase.",
  notWritten: [
    "The mission's dialogue (the ghost dialogue sequences) and the objectives' own incoming and completion lines beyond waiting on them; the secure phase's dustoff cinematic.",
    "The infiltrate phase's other triggers and volumes (platforms, caves, exploring, the ghost prompt), the disable-core phase's devices, ghost links, turret squads, shells, stun hop-on and filter, look triggers and loot, the breech phases' interact zone, placement object and caches, and every nav point.",
    "The rest of the five scripted encounter bundles (the courtyard's mezzanine, shard and blight squads, the breech defence's gateway, passage, wall and transept squads, the assault's Hive squads, cutters and goliath), the squadless bundles and the other slice bundles.",
    "Checkpoints and rewards: not in the rows.",
  ],
};

const TURING = {
  world: "mission_turing",
  title: "The Promethean Code",
  activity: 277,
  spec: "promethean.mjs",
  extraClass: "",
  encLayout: "| `es/mission_turing/mission_turing/bundle_*.es` | one file per encounter bundle, named for its group id (no name found) |\n",
  provenance: `**The start slice is \`capture\`: slice set 88**, which matches the activity table's start. It is a public slice whose region name was not found, so the script writes its region hash \`0xE9D33EDC\`.

**The slice sequence is \`capture\`:** one run of the live capture shows 88, 144, 136, 40, 128 (\`rasputin\` is 136, \`crypt\` is 40, \`mind_a\` is 128; 88 and 144 have no name found). The phase and objective order in that run is \`capture\`: \`goto_rasputin_vendor\`, \`goto_mind_a\` (slice 128 is entered during it), \`goto_checkpoint\`, \`goto_door_charge\`, \`clear_taken\`, \`goto_elevator\`; then the activity completes. All six phase rows are played, in that order.

**Two objectives of the last phase are not scripted.** \`goto_door\` and \`malice_objective\` of \`open_door_mind_a_phase\` are NEVER seen in that run (open); the script announces \`goto_elevator\` and completes after it.

**The squads are the ones one run of the live capture serves.** The vendor and the repairing Fallen are placed when slice 144 is loaded (\`capture\`: first served 0.4 s after that load, never in slice 88). The capture never spawns them, but the runtime only places a squad (it cannot place without spawning), so placing them spawns them: ours. The Rasputin hall's squads are placed when slice 136 is loaded (\`capture\`: first served 0.5 s after that load, during the first phase): the mid, stairs and back snipers, the mid and back anchors and the first thrall squad about 7 s after the load, then the second and third thrall squads after the gaps that run shows (26 s and 21 s). The three waits are open values of ours from one run, test targets and not constants, and the runtime places each squad at the moment the capture spawns it (ours). The front sniper is served and never spawned in that run, so it is not placed. Each is the bundle's own startup thread, which runs once the bundle is active (the client has loaded its slice). The crypt's centurion and psion, and the entry's upper and lower snipers, are placed by the phase as it goes (ours: the moment; the capture serves the crypt at the load of slice 40 and the entry at the load of slice 128); \`clear_taken\` is done once the entry's two snipers are dead (ours).`,
  names: "The phase bundle is the world's own name (`mission_turing`); the four encounters hold no name found (the candidates tried did not hit), so each script is a file named for its group id.",
  bundles: [
    ["`mission_turing`", "`0xd60c346f`", "the six phase rows (type 60), their objectives, triggers and volumes (64 rows)"],
    ["`bundle_a21381dc`", "`0xa21381dc`", "the vendor and the repairing Fallen (10 rows; no name found)"],
    ["`bundle_d6312be4`", "`0xd6312be4`", "Rasputin's hall: snipers, anchors, thralls (82 rows; no name found)"],
    ["`bundle_8c776dc2`", "`0x8c776dc2`", "the crypt: the centurion and the psion (29 rows; no name found)"],
    ["`bundle_5e50029c`", "`0x5e50029c`", "the mind: entry, hall, elevator, depths, malice squads (136 rows; no name found)"],
  ],
  regionCheck: "The regions `rasputin` 136 and `mind_a` 128 each equal the region hash of that slice set, and `0xE9D33EDC` is that of slice set 88.",
  orderLabel: "`capture`",
  phases: [
    ["1", "`goto_rasputin_phase`", "start slice (88)", "goto the vendor", "none", "ready, then the goto (the vendor's squads are placed by their bundle when slice 144 is loaded)"],
    ["2", "`goto_mind_a_phase`", "`mind_a` (128)", "goto the mind", "`bundle_8c776dc2`, `bundle_5e50029c`", "the crypt's pair, the goto, then the entry snipers (the hall's squads are placed by their bundle when slice 136 is loaded)"],
    ["3", "`chase_echo_mind_a_phase`", "`mind_a` (128)", "goto the checkpoint", "none", "the goto"],
    ["4", "`chase_echo_checkpoint_mind_a_phase`", "`mind_a` (128)", "goto the door charge", "none", "the goto"],
    ["5", "`clear_taken_mind_a_phase`", "`mind_a` (128)", "clear the Taken", "`bundle_5e50029c`", "done once the entry snipers are dead (ours)"],
    ["6", "`open_door_mind_a_phase`", "`mind_a` (128)", "goto the elevator", "none", "the goto, a 3 s wait (ours), then `set_activity_complete()` and the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: the first phase plays in the start slice (its goto is done around the entry to 136); the others in `mind_a` (128), the slice the mission ends in.",
  replay: "`goto_rasputin_phase` begins at 0 s, `goto_mind_a_phase` 23, `chase_echo_mind_a_phase` 46, `chase_echo_checkpoint_mind_a_phase` 68, `clear_taken_mind_a_phase` 91, `open_door_mind_a_phase` 115, `activity_complete` at about 141 s with 6 assists",
  members: 37,
  openValues: "- 3 s: the wait before the activity completes. Ours.\n- Which squads each phase counts, and where and when each is placed, are ours (one run of the live capture serves them and says no more).\n",
  openList: "Open: the last phase's `goto_door` and `malice_objective` (never seen); what `clear_taken` counts; the echo and the checkpoint; the rest of the mind bundle.",
  notWritten: [
    "The mission's dialogue sequences (`cdm_tur_*`) and the objectives' own incoming and completion lines beyond waiting on them.",
    "The last phase's `goto_door` and `malice_objective`, its vault trigger, ghost links and door device; the clear-taken volume and every nav point.",
    "The rest of the four encounter bundles (the hall's back snipers, anchors and thralls, the mind's hall, elevator, depths and malice squads, the doors' devices and every spawn trigger) and the other slice bundles.",
    "Checkpoints and rewards: not in the rows.",
  ],
};

export function readmesBatch2() {
  for (const m of [SIEGE, WAKENING, DREAD, TURING]) write(path.join(OUT, m.world, "README.md"), readme(m));
}

// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The READMEs of the fourteenth batch of story missions (A March of Fire, A Ranger Lost and A Khvostov Rising).
// None of the three has a live capture. The replay figures are the test's own output (offline, script seconds).
import path from "node:path";
import { OUT, write } from "../strike-gen/lib.mjs";

const HEAD = "<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->\n<!-- SPDX-License-Identifier: GPL-2.0-or-later -->\n";
const TABLE = (head, rows) => `| ${head.join(" | ")} |\n|${head.map(() => "---").join("|")}|\n${rows.map((r) => `| ${r.join(" | ")} |`).join("\n")}\n`;
const LIST = (items) => items.map((x) => `- ${x}`).join("\n");
const COMMON_NOT_WRITTEN = "Checkpoints and rewards: not in the rows.";
const VALUES_COMMON = "- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective*.esu`). Open value, placeholder of ours.\n- 30 s: how long a boss's `is_alive()` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.\n";
const NOT_PUBLIC = "The squad and object rows the scripts place are rows of the 56578 export, in bundles served in the world's own slice sets; the bundles the world shares with other worlds or serves publicly are not mission content and are not written.";

function readme(m) {
  const { world, title, activity } = m;
  return `${HEAD}# ${world}: the project's own ${title} script (build 56578)

BullShcript source for the quest ${title} (world \`${world}\`; activity ${activity}). It is **ours**: written for this
project from the rows of the content export. It is not Bungie's script: the repo holds no script for this world; the restored sets were not read for this folder.
The activity host starts it with its own start-only stub otherwise. It is the mission's own folder: load it with \`D1_SCRIPTS_DIR_FOR=${world}=<this folder>\`. It is
written the way the strikes were (#506, \`tools/script-host/tools/strike-gen\`) and the way the other story missions were (#515, #519, #530); the generator is
\`tools/script-host/tools/story-gen\` (\`${m.spec}\`).

Offline results only: the replay below is a unit test (\`tools/script-host/test/story_batch14.test.mjs\`) on the content export, with no emulator, no
client and no player. Nothing here says the mission works in game.

## There is no capture behind this script

**No live capture of this world exists** (no run of the live capture, Xbox 360, build 51539, covers it). So nothing is taken from one: the order of the phases and objectives,
the start slice, the squad assignments and every wait below are inferred from the row names, the bundle structure and the slice sets (the way #530 did for King of the Mountain,
The Plaguelands and The Iron Tomb), and the way to confirm them is a lab run.

${m.startNote}

## Layout

| Path | What it is |
|---|---|
| \`es/${world}/${world}.es\` | the root: the phases in order, their slice regions, the lifetime start |
| \`es/${world}/${world}/${world}_missionN.esp\` | one file per phase (objectives, triggers, the flow of the phase) |
| \`es/${world}/${world}/bundle_*.es\` | one file per encounter bundle (${m.encCount}), named for its group id (no name found for any) |
| \`es/${world}/*.esu\` | small classes for rows that come in groups (${m.classes}) |

## The binder is written from the rows

The world's own group (\`0x4786c0e0\`, 21 rows: the lifetime, its timer, the scoreboard, \`players[0..15]\` and \`hard_wipe_globals\`; its name was not found among the names tried) is
not in this folder. The script host writes the binder in memory from the rows (\`synthesiseLifetimeBinders\` in
\`tools/script-host/src/scripts.mjs\`); the sidecar logs \`synthesised a lifetime binder for bundle 0x4786c0e0\`. No restored file is needed to load this folder.

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **inferred** = a reading of ours from the row names, the bundle structure and the slice sets the bundles are served in, with the way to confirm it (a lab run);
**ours** = an arrangement we chose; **open value** = a number that no row or source gives, a placeholder of ours (each is marked \`# open value: ours\` in the script).
Nothing is labelled capture: there is none.

${m.provenance}

${NOT_PUBLIC}

**No community source was consulted.** Every flow below is read from row names and is labelled ours or inferred.

## Bundle names

Every group id of the export is the FNV-1 of a file name. ${m.names}

${TABLE(["Bundle", "Group id", "What it holds"], m.bundles)}
${m.regionCheck}

## Phases and objectives

Order is inferred (above): ${m.orderLabel}. The objectives of a phase are listed in the order of the phase files.

${TABLE(["#", "Phase row", "Region (slice set)", "Objectives (row group)", "Encounter", "The phase"], m.phases)}
${m.regionNote}

## Offline replay against the content export (synthetic, the offline replay's assist release (20 s, ours, a test value); script seconds)

${m.replay}. Most of it is assist waits where a player would be the real wait. This is a unit test on the content export, not a play.
The test also checks that every declared member (${m.members} of them) is a row of its bundle with the row type of its native type, that the phases begin once each in the order above, that the start region holds the start slice, that every squad and object the encounter scripts and the phase files declare is placed (its rows change in the replay; every element of an array and every member of a class instance), and that the objectives are announced in the order of the phase files.

## Values that are not content rows

${VALUES_COMMON}${m.openValues}
## Not observable (open)

Sequences, music and cinematic playback, trigger conditions, what causes a transition, counters, the objectives (there is no capture), failure and retry, checkpoints and rewards are in the rows only as names.
${m.openList}
Everything the scripts do about them is ours and labelled so above. Where a section waits on a trigger or a monitor whose condition is inferred, it would stall in game if the trigger never fires.

## Not written

${LIST(m.notWritten)}

## Running it

\`\`\`sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch14.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
\`\`\`

The compile tests need only BullShcript; the replays skip, saying so, without \`D1_BUNDLES_DIR\`.
`;
}

const JOIN = (flag, cls) => `**Joining it:** the activity's join rule needs flag ${flag} (read from \`activity-rule-programs.json\`; that the flag means ${cls} is an inference). Run it with a ${cls} character.`;

const ROCK = {
  world: "quest_rock",
  title: "A March of Fire",
  activity: "264",
  spec: "rock.mjs",
  classes: "the cutscene class, the interaction class, the Vex cloud class and the objective classes",
  encCount: "two",
  startNote: `The world has 28 slice sets, each a region of its own (\`plaza\` is two of them, 120 and 121); our world table starts the world in slice set 0 (\`ps4/fixtures/56578/scripts/activities.txt\`, activity 264: \`start=0\`, a stand-in) and the script starts in \`plaza\`, the region of slice set 121, whose state hash is the FNV-1 of \`phase_opening_cri\` (inferred: a state belongs to the mission phase it is named for). The two encounter bundles are each served in one slice set only (engineering, 56; dig_site, 40). The world table is not changed in this change; with no capture, which slice set a party really starts in is not known.

${JOIN(2509, "Titan")}`,
  provenance: `**The phases** are the six type-60 rows (\`phase_opening_cri\`, \`phase_engineering_goto\`, \`phase_engineering_get_cache\`, \`phase_dig_site_goto\`, \`phase_dig_site_kill_vex\`, \`phase_dig_site_scan\`). The export lists the dig site's phases as kill_vex, scan, goto; their order here is read from the objectives' names (find the Sunbreakers, kill the Vex, scan the Titan) (inferred from the names only; the export's objective rows are in another order), and is inferred. There is no end phase row: the last phase completes the activity (ours). **The objectives** are \`pf_obj_travel_to_st\`, \`pf_obj_find_antenna\`, \`pf_obj_find_sunbreakers\`, \`pf_obj_kill_vex\` and \`pf_obj_scan_titan\` (each with an incoming and a completion line and no trigger of its own); the opening phase has none.

**The squads** are the two encounter bundles': \`0x7e4ce41d\` (engineering: eight squads, two player triggers with volumes, the antenna and its interaction) with the get-cache phase and \`0xff87b71e\` (the dig site: nine squads, three Vex clouds, two triggers with volumes, the dead Titan and its interaction) with the three dig site phases. Which squad belongs to which step is inferred from the names: each group waits for the trigger of its own name where one exists. The order of the groups is ours.`,
  names: "The phase bundle is the world's own name (`quest_rock`: the FNV-1 of that name is the bundle's group id); no name was found for the two encounter bundles, so each is a file named for its group id. The regions `plaza`, `engineering` and `dig_site` are the FNV-1 names of the region hashes.",
  bundles: [
    ["`quest_rock`", "`0x428729e3`", "the phase rows (type 60), the five objectives, the opening cinematic, the dig site's monitors and the action points (42 rows)"],
    ["(`0xaaaa42df`)", "`0xaaaa42df`", "the dialogue sequences and the music (6 rows); not written"],
    ["`bundle_7e4ce41d`", "`0x7e4ce41d`", "slice set 56: the engineering, 8 squads, the antenna's interaction, triggers and firing areas (66 rows)"],
    ["`bundle_ff87b71e`", "`0xff87b71e`", "slice set 40: the dig site, 9 squads, 3 Vex clouds, the dead Titan's interaction, triggers and firing areas (65 rows)"],
  ],
  regionCheck: "The regions `plaza` (slice sets 120 and 121), `engineering` (56) and `dig_site` (40) equal the region hashes of those slice sets.",
  orderLabel: "the phase names and the objectives' names",
  phases: [
    ["1", "`phase_opening_cri`", "`plaza` (120 and 121; 121 is the start)", "none", "none", "ready; the opening cinematic `pf_135b_wal`"],
    ["2", "`phase_engineering_goto`", "`engineering` (56)", "`pf_obj_travel_to_st`", "none", "the phase's trigger `pt_engineering`, bound to its location (inferred)"],
    ["3", "`phase_engineering_get_cache`", "`engineering`", "`pf_obj_find_antenna`", "`bundle_7e4ce41d`", "the antenna's squads, the upstairs squads on their trigger, the antenna used (ours), the squads that leave on their trigger (inferred)"],
    ["4", "`phase_dig_site_goto`", "`dig_site` (40)", "`pf_obj_find_sunbreakers`", "`bundle_ff87b71e`", "the way in on the staircase and downstairs triggers (inferred); the monitor `pm_apex`, bound to `tv_apex` (inferred)"],
    ["5", "`phase_dig_site_kill_vex`", "`dig_site`", "`pf_obj_kill_vex`", "`bundle_ff87b71e`", "the pit, the hydra and the ambush squads in groups, then the three Vex clouds (ours)"],
    ["6", "`phase_dig_site_scan`", "`dig_site`", "`pf_obj_scan_titan`", "`bundle_ff87b71e`", "the dead Titan's interaction used (ours); a 3 s wait (open value, ours); `set_activity_complete()` and the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: the world has 28 slice sets; the phases use three of them.",
  replay: "`phase_engineering_goto` begins at 21 s, `phase_engineering_get_cache` 44, `phase_dig_site_goto` 174, `phase_dig_site_kill_vex` 280, `phase_dig_site_scan` 384, `activity_complete` at about 409 s with 20 assist releases in that replay (the placeholder assist's own output; the first phase begins at 0 s)",
  members: 55,
  openValues: "- 3 s: the pause before the end. Open value, ours.\n- The order of the squad groups, which trigger or monitor each waits for, that the antenna and the dead Titan are used and that the objectives wait on them, and the order of the dig site's phases are ours.\n",
  openList: "Open: everything about the order and the slices (the way to confirm it is a lab run); what the two engineering triggers and the dig site's volumes do; what completes the antenna and the scan in the real mission; the conditions of every trigger and monitor.",
  notWritten: [
    "The dialogue bundle and the music, the objectives' own incoming and completion lines beyond waiting on them, the action points and the nav points.",
    "The engineering door and its monitor, the leaving despawn trigger, the vex block and the dig site door objects, the two enemy objectives, the goblin and hydra actor rows and the clouds' members, the teleport point set, the 15 dynamic and five explosive objects, the cover point set.",
    "The firing areas and influencer sets, the squad groups (the rows list no children), the kill volumes and the globals.",
    COMMON_NOT_WRITTEN,
  ],
};

const RANGER_LOST = {
  world: "quest_scissors",
  title: "A Ranger Lost",
  activity: "265",
  spec: "scissors.mjs",
  classes: "the cutscene class, the interaction class and the objective classes",
  encCount: "one",
  startNote: `The world has 28 slice sets (a slice set 169 is added beside 168 for the opening: both are \`southern_tides\`); our world table starts the world in slice set 0 (\`ps4/fixtures/56578/scripts/activities.txt\`, activity 265: \`start=0\`, a stand-in) and the script starts in \`southern_tides\`, the region of slice set 169, whose state hash is the FNV-1 of \`phase_opening_cri\` (inferred: a state belongs to the mission phase it is named for). The one encounter bundle is served in slice set 104 (\`northern_tides\`) only. The world table is not changed in this change; with no capture, which slice set a party really starts in is not known.

${JOIN(2487, "Hunter")}`,
  provenance: `**The phases** are the five type-60 rows (\`phase_opening_cri\`, \`phase_northerntides_goto\`, \`phase_northerntides_track\`, \`phase_northerntides_kill\`, \`phase_northerntides_gate\`); the order is ours, inferred from their names (the export's row order is kill, goto, track, gate, opening; its objective rows are kill, ghost, tvo, goto). There is no end phase row: the last phase completes the activity (ours). **The objectives** are \`pf_obj_northerntides_goto\` (an incoming and a completion line and a trigger with no volume row, bound to the phase's \`northern_tides\` location), \`pf_obj_northerntides_tvo\` (a trigger with its volume), \`pf_obj_northerntides_kill\` and \`pf_obj_northerntides_ghost\` (an incoming and a completion line, no trigger); the opening phase has none.

**The squads** are the encounter bundle's (\`0xe33925e9\`, served in slice set 104: 17 squads, four of the steps and six ambush squads with their six clouds, the dead Ghost's interaction and one monitor with its volume) with the kill and gate phases. Which squad belongs to which step is inferred from the names: the last ambush squad waits for the monitor \`pm_ambush06_spawn\` of its own name. The order of the groups is ours. The world's second own bundle (\`0x0c9a43ed\`: six dialogue sequences, the music, two triggers with volumes and a monitor) is served in every slice set and is not written.`,
  names: "The phase bundle is the world's own name (`quest_scissors`: the FNV-1 of that name is the bundle's group id); no name was found for the encounter bundle, so it is a file named for its group id. The regions `southern_tides` and `northern_tides` are the FNV-1 names of the region hashes.",
  bundles: [
    ["`quest_scissors`", "`0x7f205ec1`", "the phase rows (type 60), the four objectives, the opening cinematic and the nav points (33 rows)"],
    ["(`0x0c9a43ed`)", "`0x0c9a43ed`", "six dialogue sequences, the music, two triggers with volumes and a monitor (14 rows); not written"],
    ["`bundle_e33925e9`", "`0xe33925e9`", "slice set 104: the Northern Tides, 17 squads, the dead Ghost's interaction, a monitor and kill volumes (75 rows)"],
  ],
  regionCheck: "The regions `southern_tides` (slice sets 168 and 169) and `northern_tides` (104) equal the region hashes of those slice sets.",
  orderLabel: "the phase names (not the export's row order)",
  phases: [
    ["1", "`phase_opening_cri`", "`southern_tides` (168 and 169; 169 is the start)", "none", "none", "ready; the opening cinematic `pf_135a_wil`"],
    ["2", "`phase_northerntides_goto`", "`northern_tides` (104)", "`pf_obj_northerntides_goto`", "none", "the objective's own trigger, bound to the `northern_tides` location (inferred)"],
    ["3", "`phase_northerntides_track`", "`northern_tides`", "`pf_obj_northerntides_tvo`", "none", "the objective's trigger and volume (inferred)"],
    ["4", "`phase_northerntides_kill`", "`northern_tides`", "`pf_obj_northerntides_kill`", "`bundle_e33925e9`", "the steps squads, the ambush in three groups, the last on its monitor (inferred)"],
    ["5", "`phase_northerntides_gate`", "`northern_tides`", "`pf_obj_northerntides_ghost`", "`bundle_e33925e9`", "the dead Ghost's interaction used (ours); a 3 s wait (open value, ours); `set_activity_complete()` and the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: the world has 28 slice sets; the phases use two of them.",
  replay: "`phase_northerntides_goto` begins at 21 s, `phase_northerntides_track` 44, `phase_northerntides_kill` 66, `phase_northerntides_gate` 196, `activity_complete` at about 222 s with 10 assist releases in that replay (the placeholder assist's own output; the first phase begins at 0 s)",
  members: 38,
  openValues: "- 3 s: the pause before the end. Open value, ours.\n- The order of the squad groups, which monitor the last ambush squad waits for, that the Ghost is used and that the objective waits on it are ours.\n",
  openList: "Open: everything about the order and the slices (the way to confirm it is a lab run); what the track and goto triggers do; what completes the gate in the real mission; the conditions of every trigger and monitor.",
  notWritten: [
    "The dialogue bundle and the second bundle's sequences and triggers, the music, the objectives' own incoming and completion lines beyond waiting on them, the nav points.",
    "The enemy objective and its side gate, the Vex warpgate prefab (a squad, its gate squad and an animated object), the guards fallback volume, the kill volumes, the clouds' members, the squad in slice set 168 (`0x2f79b0c7`).",
    "The firing areas and influencer sets, the squad groups (the rows list no children) and the globals.",
    COMMON_NOT_WRITTEN,
  ],
};

const KHVOSTOV = {
  world: "mission_memory",
  title: "A Khvostov Rising",
  activity: "458",
  spec: "memory.mjs",
  classes: "the objective classes",
  encCount: "four",
  startNote: "The world has 26 slice sets, each a region of its own (the four the phases use are `hangar`, 80, `graveyard`, 56, `breach`, 16 and `highway`, 88); our world table starts the world in slice set 0 (`ps4/fixtures/56578/scripts/activities.txt`, activity 458: `start=0`, a stand-in) and the script starts in `hangar`. Each encounter bundle is served in one slice set only. The world table is not changed in this change; with no capture, which slice set a party really starts in is not known.",
  provenance: `**The phases** are the five type-60 rows (\`phase_hinthangar\`, \`phase_hintgraveyard\`, \`phase_hintbreach\`, \`phase_combatbreach\`, \`phase_hinthighway\`); the order is ours, inferred from the names and the mission's story order (hangar, graveyard, breach, combat, highway); it is not the export's row order, which is hintgraveyard, combatbreach, hinthangar, hinthighway, hintbreach. \`phase_combatbreach\` is placed in \`breach\` (inferred from its rows). There is no end phase row: the last phase completes the activity (ours). **The objectives** are \`pobj_hinthangar\`; \`pobj_gotograveyard\`, \`pobj_chasecaptain\`; \`pobj_goto_breach\`, \`pobj_hintbreach\`; \`pobj_combatbreach\`, \`pobj_stashbreach\`; \`pobj_gotorail\` and \`pobj_storm_ketch\` (each with an incoming and a completion line and no trigger of its own). The export lists the highway's two as storm_ketch and gotorail; their order here (gotorail first) is read from their names and is ours.

**The squads** are the four encounter bundles' (one per region, each served in its own slice set only): \`0x82e0ce44\` (the hangar: five squads), \`0xdc87362c\` (the graveyard: ten squads), \`0xd04b35d2\` (the breach: 25 squads written) and \`0x3d46de1e\` (the highway: 17 squads and two player triggers with volumes). Which squad belongs to which step is inferred from the names; the phases' own triggers (\`pt_breach_*\`, \`pt_rail\`) and the highway bundle's (\`pt_dropship\`, \`pt_gangplank\`) are waited on for the steps that carry their names. The order of the groups is ours.`,
  names: "The phase bundle is the world's own name (`mission_memory`: the FNV-1 of that name is the bundle's group id); no name was found for the four encounter bundles, so each is a file named for its group id. The regions `hangar`, `graveyard`, `breach` and `highway` are the FNV-1 names of the region hashes.",
  bundles: [
    ["`mission_memory`", "`0xd1a3a8d1`", "the phase rows (type 60), the ten objectives, the objects, the sequences, the triggers and volumes (94 rows)"],
    ["(`0xf0e87875`)", "`0xf0e87875`", "the music (1 row); not written"],
    ["`bundle_82e0ce44`", "`0x82e0ce44`", "slice set 80: the hangar, 5 squads (29 rows)"],
    ["`bundle_dc87362c`", "`0xdc87362c`", "slice set 56: the graveyard, 10 squads (69 rows)"],
    ["`bundle_d04b35d2`", "`0xd04b35d2`", "slice set 16: the breach, the squads, the dropships and their path points (157 rows)"],
    ["`bundle_3d46de1e`", "`0x3d46de1e`", "slice set 88: the highway and the ketch, 17 squads, two triggers (94 rows)"],
  ],
  regionCheck: "The regions `hangar` (slice set 80), `graveyard` (56), `breach` (16) and `highway` (88) equal the region hashes of those slice sets.",
  orderLabel: "the phase names, the objectives' names and the mission's story order (not the export's row order)",
  phases: [
    ["1", "`phase_hinthangar`", "`hangar` (80, the start)", "`pobj_hinthangar`", "`bundle_82e0ce44`", "ready; the five hangar squads one after the other; the Ghost's pulse and the beacon (ours)"],
    ["2", "`phase_hintgraveyard`", "`graveyard` (56)", "`pobj_gotograveyard`, `pobj_chasecaptain`", "`bundle_dc87362c`", "the ruins, the street and the captain in groups (ours)"],
    ["3", "`phase_hintbreach`", "`breach` (16)", "`pobj_goto_breach`, `pobj_hintbreach`", "`bundle_d04b35d2`", "the room trigger; the blood and boss triggers (inferred); the fake boss and the servitors"],
    ["4", "`phase_combatbreach`", "`breach`", "`pobj_combatbreach`, `pobj_stashbreach`", "`bundle_d04b35d2`", "the ambush in four waves and the captain; the stash and its trigger (inferred)"],
    ["5", "`phase_hinthighway`", "`highway` (88)", "`pobj_gotorail`, `pobj_storm_ketch`", "`bundle_3d46de1e`", "the way to the rail and the rail trigger (inferred); the reinforcements and the ketch on their triggers (inferred); a 3 s wait (open value, ours); `set_activity_complete()` and the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: the world has 26 slice sets; the phases use four of them.",
  replay: "`phase_hintgraveyard` begins at 106 s, `phase_hintbreach` 198, `phase_combatbreach` 265, `phase_hinthighway` 390, `activity_complete` at about 600 s with 30 assist releases in that replay (the placeholder assist's own output; the first phase begins at 0 s)",
  members: 105,
  openValues: "- 3 s: the pause before the end. Open value, ours.\n- The order of the squad groups and of the highway's two objectives, which trigger each step waits for, that the stash and the Siva scan follow the steps written, are ours.\n",
  openList: "Open: everything about the order and the slices (the way to confirm it is a lab run); what the breach's three triggers, the stash trigger and the rail trigger do; the conditions of every trigger and monitor.",
  notWritten: [
    "The music bundle, the sequences of every phase (the Ghost's lines, the rail lean, the boss warnings), the objectives' own incoming and completion lines beyond waiting on them, the monitors and the nav points.",
    "The interactable objects of the hangar, the graveyard, the Siva scan and the rail, the highway barrier, the eleven Siva areas of denial, the enemy objectives, the captain's boss actor, the escape timer, the ketch door device, the nanite swarm hop-on, the pilots and the dropship path points, the two test squads and the two trickle respawn squads.",
    "The firing areas and influencer sets, the squad groups (the rows list no children) and the globals.",
    COMMON_NOT_WRITTEN,
  ],
};

export function readmesBatch14() {
  for (const m of [ROCK, RANGER_LOST, KHVOSTOV]) write(path.join(OUT, m.world, "README.md"), readme(m));
}

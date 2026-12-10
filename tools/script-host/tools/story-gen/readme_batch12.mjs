// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The READMEs of the twelfth batch of story missions (A Ranger Found, Bound by Fire, A Symbol of Honor and Beauty in Delivery).
// None of the four has a live capture. The replay figures are the test's own output (offline, script seconds).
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

Offline results only: the replay below is a unit test (\`tools/script-host/test/story_batch12.test.mjs\`) on the content export, with no emulator, no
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
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch12.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
\`\`\`

The compile tests need only BullShcript; the replays skip, saying so, without \`D1_BUNDLES_DIR\`.
`;
}

const RANGER = {
  world: "mission_marathon_hunter",
  title: "A Ranger Found",
  activity: "247",
  spec: "hunter.mjs",
  classes: "the cutscene class, the interaction class and the objective class",
  encCount: "two",
  startNote: "The world has two slice sets (0 and 1) that share one region, `pvp_longshot`; our world table starts the world in slice set 0 (`ps4/fixtures/56578/scripts/activities.txt`, activity 247: `start=0`) and the script starts in that region. Slice set 0 serves the two encounter bundles; slice set 1 serves the phase bundle, a dialogue bundle and the world's group only. The world table is not changed in this change; with no capture, which slice set a party really starts in is not known.",
  provenance: `**The phases** are the four type-60 rows (\`phase_longshot_goto\`, \`phase_longshot_cinematic\`, \`phase_longshot_kill\`, \`phase_longshot_end\`); the order is inferred from their names (go to Tevis, the bow cinematic, kill the Vex, the end) and from the order of the export's rows. **The objectives** are \`pf_obj_tevis_interact\` and \`pf_obj_kill_vex\` (each with an incoming and a completion line and no trigger of its own); the cinematic and end phases have none.

**The squads** are the two encounter bundles' (both served in slice set 0): \`0xdef1e620\` (the push to Tevis: 19 squads, ten player triggers, Tevis's interaction and three objects) with the goto and cinematic phases and \`0xdf881839\` (the final: 17 squads and three player monitors) with the kill phase. Which squad belongs to which step is inferred from the names: each \`sq_push_<name>\` waits for the trigger \`pt_push_<name>_spawn\` of its own name where one exists, and the final's groups wait for the monitors \`pm_final_<name>_spawn\`. The order of the groups is ours.`,
  names: "The phase bundle is the world's own name (`mission_marathon_hunter`: the FNV-1 of that name is the bundle's group id); no name was found for the two encounter bundles, so each is a file named for its group id. The region `pvp_longshot` is the FNV-1 name of the region hash.",
  bundles: [
    ["`mission_marathon_hunter`", "`0xd3c61d97`", "the phase rows (type 60), the two objectives, the bow cinematic and the action points (18 rows)"],
    ["(`0xf6c84b0c`)", "`0xf6c84b0c`", "the dialogue sequences and the music (7 rows); not written"],
    ["`bundle_def1e620`", "`0xdef1e620`", "slice set 0: the push to Tevis, 19 squads, Tevis's interaction, triggers and firing areas (123 rows)"],
    ["`bundle_df881839`", "`0xdf881839`", "slice set 0: the final, 17 squads, monitors and firing areas (84 rows)"],
  ],
  regionCheck: "The region `pvp_longshot` equals the region hash of both slice sets (0 and 1).",
  orderLabel: "the phase names and the order of the export's rows",
  phases: [
    ["1", "`phase_longshot_goto`", "`pvp_longshot` (0 and 1, the start)", "`pf_obj_tevis_interact`", "`bundle_def1e620`", "ready; the push squads in groups, ten waits on the spawn and guard triggers (inferred); Tevis's interaction armed and used (ours)"],
    ["2", "`phase_longshot_cinematic`", "`pvp_longshot`", "none", "`bundle_def1e620`", "Tevis's cinematic object and the bow orb; the cinematic `pf_135d_bow`"],
    ["3", "`phase_longshot_kill`", "`pvp_longshot`", "`pf_obj_kill_vex`", "`bundle_df881839`", "Tevis's ambush, the anchors, the second and third ambush on their monitors (inferred)"],
    ["4", "`phase_longshot_end`", "`pvp_longshot`", "none", "none", "a 3 s wait (open value, ours); `set_activity_complete()` and the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: every phase is in the one region the world has (both slice sets).",
  replay: "`phase_longshot_cinematic` begins at 453 s, `phase_longshot_kill` 473, `phase_longshot_end` 616, `activity_complete` at about 619 s with 30 assist releases in that replay (the placeholder assist's own output; the first phase begins at 0 s)",
  members: 74,
  openValues: "- 3 s: the pause before the end. Open value, ours.\n- The order of the squad groups, which trigger or monitor each waits for, that the interaction follows the push and that the objective waits on it are ours.\n",
  openList: "Open: everything about the order and the slices (the way to confirm it is a lab run); what the disable triggers do; what completes the Tevis interaction in the real mission; the conditions of every trigger and monitor.",
  notWritten: [
    "The dialogue bundle and the music, the objectives' own incoming and completion lines beyond waiting on them, the two action points and the nav point.",
    "The nine disable triggers and their volumes, the three enemy objectives of the push, the final's objective and its trigger, the three ambush announcement sequences with their action points, the restrict monitors and volumes, the infinite super hop-on.",
    "The firing areas and influencer sets, the squad groups (the rows list no children), the kill volumes and the globals.",
    COMMON_NOT_WRITTEN,
  ],
};

const FORGE = {
  world: "mission_marathon_titan",
  title: "Bound by Fire",
  activity: "248",
  spec: "titan.mjs",
  classes: "the cutscene class, the interaction class and the objective class",
  encCount: "one",
  startNote: "The world has two slice sets (0 and 1) that share one region hash (`0xEF476688`; no name was found for it, so the script writes the hash); our world table starts the world in slice set 0 (`activities.txt`, activity 248: `start=0`) and the script starts in that region. Slice set 0 serves the encounter bundle; slice set 1 serves the phase bundle, a dialogue bundle and the world's group only. The world table is not changed in this change; with no capture, which slice set a party really starts in is not known.",
  provenance: `**The phases** are the five type-60 rows (\`phase_solarforge_goto\`, \`_activate\`, \`_cinematic\`, \`_kill\`, \`_end\`). The order is inferred from the names: go to the forge, activate and focus the lasers, the cinematic, kill, the end. **The export lists the lasers' phase before the goto phase**, so the order of those two is ours (a goto first is the natural start; a lab run would confirm it). **The objectives** are \`pf_obj_goto_forge\`, \`pf_obj_activate_laser\`, \`pf_obj_focus_laser\` and \`pf_obj_kill_vex\` (each with an incoming and a completion line and no trigger of its own).

**The squads and objects** are the one encounter bundle's (\`0x9bbee020\`, served in slice set 0): the first emitter and the first laser's four beam objects go with the activate objective, the second emitter, the focus squad and the second laser's two beam objects with the focus objective, and the eight ambush squads with their clouds with the kill phase. That split is inferred from the names; the order is ours.`,
  names: "The phase bundle's name was not found (`0xd21c7894`), so the root names it by its group id; no name was found for the encounter bundle either, so it is a file named for its group id.",
  bundles: [
    ["(`0xc17d6719`)", "`0xc17d6719`", "the dialogue sequences and the music (6 rows); not written"],
    ["(`0xd21c7894`)", "`0xd21c7894`", "the phase rows (type 60), four objectives, the cinematic, the forge monitor and volume (32 rows)"],
    ["`bundle_9bbee020`", "`0x9bbee020`", "slice set 0: the forge, the lasers, 19 squads, two laser placements, devices and firing areas (95 rows)"],
  ],
  regionCheck: "The region `0xEF476688` is the region hash of both slice sets (0 and 1).",
  orderLabel: "the phase names, with the first two phases' order ours (see above)",
  phases: [
    ["1", "`phase_solarforge_goto`", "`0xEF476688` (0 and 1, the start)", "`pf_obj_goto_forge`", "`bundle_9bbee020`", "ready; the forge raised; the monitor `pm_enter_forge` bound to `tv_enter_forge` (inferred)"],
    ["2", "`phase_solarforge_activate`", "`0xEF476688`", "`pf_obj_activate_laser`, `pf_obj_focus_laser`", "`bundle_9bbee020`", "each laser's placement used (ours) and its squads dead; the beam objects raised"],
    ["3", "`phase_solarforge_cinematic`", "`0xEF476688`", "none", "`bundle_9bbee020`", "the cinematic object and the forge's spark; the cinematic `pf_135e_ham`"],
    ["4", "`phase_solarforge_kill`", "`0xEF476688`", "`pf_obj_kill_vex`", "`bundle_9bbee020`", "the eight ambush squads and their clouds in two groups (ours)"],
    ["5", "`phase_solarforge_end`", "`0xEF476688`", "none", "none", "a 3 s wait (open value, ours); `set_activity_complete()` and the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: every phase is in the one region the world has (both slice sets).",
  replay: "`phase_solarforge_activate` begins at 23 s, `phase_solarforge_cinematic` 70, `phase_solarforge_kill` 91, `phase_solarforge_end` 136, `activity_complete` at about 140 s with 8 assist releases in that replay (the placeholder assist's own output; the first phase begins at 0 s)",
  members: 48,
  openValues: "- 3 s: the pause before the end. Open value, ours.\n- That the lasers' phase follows the goto phase, which squads belong to which laser, that a laser's objective is done by using its placement and the order of the ambush groups are ours.\n",
  openList: "Open: everything about the order and the slices (the way to confirm it is a lab run); what the lasers' sequences do; what kills the Vex in the kill phase (the world's squads are named for the ambush).",
  notWritten: [
    "The dialogue bundle and the music, the objectives' own incoming and completion lines beyond waiting on them, the two nav points and the action point `ap_forge`.",
    "The two enemy objectives (pre-forge and ambush), the squad members (the goblins and clouds), the three devices, the two laser activation sequences, the laser origins, the infinite super hop-on.",
    "The firing areas and influencer sets, the squad group (the rows list no children).",
    COMMON_NOT_WRITTEN,
  ],
};

const HONOR = {
  world: "mission_research",
  title: "A Symbol of Honor",
  activity: "459",
  spec: "research.mjs",
  classes: "the objective class",
  encCount: "one",
  startNote: "The world has one slice set (0) and one region, `pvp_city_battleground`; the script starts there, as our world table does (`activities.txt`, activity 459: `start=0`). There is no known difference, and with no capture no unknown one either.",
  provenance: `**The phases** are the four type-60 rows (\`phase_prep\`, \`phase_fight\`, \`phase_fight2\`, \`phase_boss\`); the order is inferred from the names (the preparations, the first and second bomb, the boss). **The objectives** are the eight \`pobj_*\` rows, one to five per phase; their order inside \`phase_prep\` (console, library, workshop, activate turrets, defend) is the order of the export's rows (inferred).

**The squads and objects** are the one encounter bundle's (\`0xc7ffb218\`): the ambush (three waves, a hawk and three skiffs) with the defend objective, the left side with the first bomb and the right side with the second (inferred from the names: the bomb sides are a guess, \`left_objective\` and \`right_objective\` being the export's enemy objectives), the boss and its fodder with the boss phase. The five turret objects, the alarm and the two salvage bombs are raised by their phases. What completes the console, the workshop and the turret activation is not in any row: an open value of ours does.`,
  names: "The phase bundle is the world's own name (`mission_research`: the FNV-1 of that name is the bundle's group id); no name was found for the encounter bundle, so it is a file named for its group id. The region `pvp_city_battleground` is the FNV-1 name of the region hash.",
  bundles: [
    ["`mission_research`", "`0x89c2dab7`", "the phase rows (type 60), eight objectives, the library, ambush and first bomb triggers, the bombs' objects, sequences (82 rows)"],
    ["(`0x6eddcc47`)", "`0x6eddcc47`", "the music (1 row); not written"],
    ["`bundle_c7ffb218`", "`0xc7ffb218`", "the world's one slice set: 47 squads, the turrets, bombs and alarm, path points and firing areas (341 rows)"],
  ],
  regionCheck: "The region `pvp_city_battleground` equals the region hash of the world's one slice set (0).",
  orderLabel: "the phase names and the order of the export's rows",
  phases: [
    ["1", "`phase_prep`", "`pvp_city_battleground` (0, the start)", "`pobj_console`, `pobj_library`, `pobj_workshop`, `pobj_activate_turrets`, `pobj_defend`", "`bundle_c7ffb218`", "ready; the console, the library trigger (inferred), the workshop and turrets (open values, ours); the ambush trigger (inferred) and the three waves"],
    ["2", "`phase_fight`", "`pvp_city_battleground`", "`pobj_defuse_bomb1`", "`bundle_c7ffb218`", "the bomb trigger (inferred); the bomb's interaction and the left side's squads (ours)"],
    ["3", "`phase_fight2`", "`pvp_city_battleground`", "`pobj_defuse_bomb2`", "`bundle_c7ffb218`", "the bomb's interaction and the right side's squads (ours)"],
    ["4", "`phase_boss`", "`pvp_city_battleground`", "`pobj_boss`", "`bundle_c7ffb218`", "the boss, its fodder and the second hawk; a 3 s wait (open value, ours); `set_activity_complete()` and the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: the world has one slice set.",
  replay: "`phase_fight` begins at 146 s, `phase_fight2` 233, `phase_boss` 297, `activity_complete` at about 324 s with 15 assist releases in that replay (the placeholder assist's own output; the first phase begins at 0 s)",
  members: 92,
  openValues: "- 10 s three times: what completes the console, the workshop and the turret activation. 3 s: the pause before the end. Open values, ours.\n- Which squads belong to which bomb and wave, and the order of the groups, are ours.\n",
  openList: "Open: everything about the order (the way to confirm it is a lab run); what the three untriggered objectives of the preparations are; the conditions of the three triggers; what the bombs' hack devices and capture zones do.",
  notWritten: [
    "The dialogue and music sequences (the 20-odd `s_*` sequences of the phases), the objectives' own incoming and completion lines beyond waiting on them, the six glyphs and the six nav points.",
    "The four enemy objectives (ambush, left, right and boss), the squad members (the skiffs' and hawks' pilots and the boss) and the path points of the skiffs and hawks.",
    "The firing areas and influencer sets (255 rows), the squad group (the rows list no children).",
    COMMON_NOT_WRITTEN,
  ],
};

const FIRE = {
  world: "mission_fireworks",
  title: "Beauty in Delivery",
  activity: "460",
  spec: "fireworks.mjs",
  classes: "the objective class",
  encCount: "one",
  startNote: "The world has one slice set (0) and one region, `pvp_cosmobattle`; the script starts there, as our world table does (`activities.txt`, activity 460: `start=0`). There is no known difference, and with no capture no unknown one either.",
  provenance: `**The phases** are the three type-60 rows (\`phase_approach\`, \`phase_defend\`, \`phase_finale\`); the order is inferred from the names. **The objectives** are the five \`pobj_*\` rows (approach; locate and defend; Gjallarhorn and finale), in the order of the export's rows (inferred).

**The squads and objects** are the one encounter bundle's (\`0x5a332d63\`, 73 squads): the scouts, snipers, pikes and guards with the approach phase, the right, centre, centre melee and left waves (the export's four defend enemy objectives, in that order: ours) with the defend phase, and the spider tanks, pikes, tank-dropping skiffs and the tower's squads with the finale. The grouping is inferred from the names. The Ghost's forge and the Gjallarhorn are interactions (an object with an interactable bound to it, done once used: ours).`,
  names: "The phase bundle is the world's own name (`mission_fireworks`: the FNV-1 of that name is the bundle's group id); no name was found for the encounter bundle, so it is a file named for its group id. The region `pvp_cosmobattle` is the FNV-1 name of the region hash.",
  bundles: [
    ["`mission_fireworks`", "`0x8dfd8722`", "the phase rows (type 60), five objectives, two triggers and their volumes, the objects and sequences (45 rows)"],
    ["(`0x331a99c2`)", "`0x331a99c2`", "the music (1 row); not written"],
    ["`bundle_5a332d63`", "`0x5a332d63`", "the world's one slice set: 73 squads, the heavy ammunition and prop objects, path points and firing areas (297 rows)"],
  ],
  regionCheck: "The region `pvp_cosmobattle` equals the region hash of the world's one slice set (0).",
  orderLabel: "the phase names and the order of the export's rows",
  phases: [
    ["1", "`phase_approach`", "`pvp_cosmobattle` (0, the start)", "`pobj_approach`", "`bundle_5a332d63`", "ready; the approach squads in three groups; the approach trigger (inferred)"],
    ["2", "`phase_defend`", "`pvp_cosmobattle`", "`pobj_locate`, `pobj_defend`", "`bundle_5a332d63`", "the locate trigger (inferred); the Ghost's forge used (ours); the hill objects, the heavy ammunition and four waves"],
    ["3", "`phase_finale`", "`pvp_cosmobattle`", "`pobj_gjallarhorn`, `pobj_finale`", "`bundle_5a332d63`", "the Gjallarhorn used (ours); the tanks, pikes and tower squads; a 3 s wait (open value, ours); `set_activity_complete()` and the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: the world has one slice set.",
  replay: "`phase_defend` begins at 64 s, `phase_finale` 195, `activity_complete` at about 286 s with 14 assist releases in that replay (the placeholder assist's own output; the first phase begins at 0 s)",
  members: 105,
  openValues: "- 3 s: the pause before the end. Open value, ours.\n- The order of the four defend waves, that the defend starts on the Ghost's forge being used, which squads belong to the approach, defend and finale, are ours.\n",
  openList: "Open: everything about the order (the way to confirm it is a lab run); what the countdown hill and the circle do; the defend's progress and warning sequences; the conditions of the two triggers.",
  notWritten: [
    "The dialogue and music sequences, the objectives' own incoming and completion lines beyond waiting on them, the three nav points and the zone volume.",
    "The six enemy objectives, the squad members (the skiffs' pilots and the spider tanks) and the two skiff passengers, the path points of the skiffs.",
    "The firing areas and influencer sets, the four squad groups (the rows list no children).",
    COMMON_NOT_WRITTEN,
  ],
};

export function readmesBatch12() {
  for (const m of [RANGER, FORGE, HONOR, FIRE]) write(path.join(OUT, m.world, "README.md"), readme(m));
}

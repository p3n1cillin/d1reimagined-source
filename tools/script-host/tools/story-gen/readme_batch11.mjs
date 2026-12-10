// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The READMEs of the eleventh batch of story missions (Fear's Embrace, Bottle the Arc and Shadows at Twilight).
// The replay figures are the test's own output (offline, script seconds).
import path from "node:path";
import { OUT, write } from "../strike-gen/lib.mjs";

const HEAD = "<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->\n<!-- SPDX-License-Identifier: GPL-2.0-or-later -->\n";
const TABLE = (head, rows) => `| ${head.join(" | ")} |\n|${head.map(() => "---").join("|")}|\n${rows.map((r) => `| ${r.join(" | ")} |`).join("\n")}\n`;
const LIST = (items) => items.map((x) => `- ${x}`).join("\n");
const COMMON_NOT_WRITTEN = "Checkpoints and rewards: not in the rows.";
const VALUES_COMMON = "- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective*.esu`, `*_goto*.esu`). Open value, placeholder of ours.\n- 30 s: how long a boss's `is_alive()` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.\n";
const NOT_PUBLIC = "The squad and object rows the scripts place are rows of the 56578 export, in bundles served in the world's own slice sets; the bundles the world shares with other worlds or serves publicly are not mission content and are not written.";

function readme(m) {
  const { world, title, activity } = m;
  return `${HEAD}# ${world}: the project's own ${title} script (build 56578)

BullShcript source for the quest ${title} (world \`${world}\`; ${m.activityNote ?? `activity ${activity}`}). It is **ours**: written for this
project from the rows of the content export. It is not Bungie's script: the repo holds no script for this world; the restored sets were not read for this folder.
The activity host starts it with its own start-only stub otherwise. It is the mission's own folder: load it with \`D1_SCRIPTS_DIR_FOR=${world}=<this folder>\`. It is
written the way the strikes were (#506, \`tools/script-host/tools/strike-gen\`) and the way the other story missions were (#515, #519, #530); the generator is
\`tools/script-host/tools/story-gen\` (\`${m.spec}\`).

Offline results only: the replay below is a unit test (\`tools/script-host/test/story_batch11.test.mjs\`) on the content export, with no emulator, no
client and no player. Nothing here says the mission works in game.

## What the live capture backs, and what it does not

${m.capture}

**No objective timeline was extracted from it.** The order of the phases and objectives, the squad assignments and every wait below are inferred from the row names (the way #530
did for King of the Mountain, The Plaguelands and The Iron Tomb), and the way to confirm them is a lab run. The capture backs the world's identity and its start slice, nothing else.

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

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **capture** = the live capture (Xbox 360, build 51539) of this same world, for the world's identity and start slice only;
**inferred** = a reading of ours from the row names, the bundle structure and the slice sets the bundles are served in, with the way to confirm it (a lab run); **ours** = an arrangement we chose;
**open value** = a number that no row or source gives, a placeholder of ours (each is marked \`# open value: ours\` in the script).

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
The test also checks that every declared member (${m.members} of them) is a row of its bundle with the row type of its native type, that the phases begin once each in the order above, that the start region holds the start slice (and that the capture's start slice is one of the world's), that every squad and object the encounter scripts and the phase files declare is placed (its rows change in the replay; every element of an array and every member of a class instance, including the elements of an array of class instances), and that the objectives are announced in the order of the phase files.

## Values that are not content rows

${VALUES_COMMON}${m.openValues}
## Not observable (open)

Sequences, music and cinematic playback, trigger conditions, what causes a transition, counters, the objectives (the capture gives no timeline), failure and retry, checkpoints and rewards are in neither the rows nor the capture as it is used here.
${m.openList}
Everything the scripts do about them is ours and labelled so above. Where a section waits on a trigger or a monitor whose condition is inferred, it would stall in game if the trigger never fires.

## Not written

${LIST(m.notWritten)}

## Running it

\`\`\`sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch11.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
\`\`\`

The compile tests need only BullShcript; the replays skip, saying so, without \`D1_BUNDLES_DIR\`.
`;
}

const FEAR = {
  world: "mission_microwave",
  title: "Fear's Embrace",
  activity: "250, 251 and 252",
  activityNote: "activities 250, 251 and 252, which share the world",
  spec: "microwave.mjs",
  classes: "the objective class and the polyp class",
  encCount: "two",
  capture: "One complete run of the live capture (Xbox 360, build 51539) of this world exists (696.6 s). Its first slice is region 8 (slice set 8, `base`), and the first slice's key list matches this world's phase bundle 36 of 36.",
  startNote: `**Known difference, left as it is:** our world table starts this world in slice set 0 (\`airfield\`; \`ps4/fixtures/56578/scripts/activities.txt\`, activities 250 to 252: \`start=0\`) and the script starts there too (\`@start_slice("airfield", "airfield_phase")\`). The live capture starts in slice set 8 (\`base\`). The world tables are not changed in this change; if the table is corrected, the root's \`@start_slice\` and the first phase's region follow it.`,
  provenance: `**The start slice differs from the table:** the capture shows slice set 8; our table and this script use slice set 0 (see above).

**The phases** are the three type-60 rows (\`airfield_phase\`, \`base_entrance_phase\`, \`base_boss_phase\`); the order is inferred from their names (airfield, then the base entrance, then the base boss). **The objectives** (\`track_shade_objective\`, \`kill_taken_objective\`, \`kill_shade_objective\`) are rows of the phase bundle that carry no phase prefix, so they belong to no phase by name: which phase announces which is ours (inferred from the names: tracking the shade first, killing the Taken at the base, killing the shade at the end).

**The squads** are the two encounter bundles': \`0xd46e0aaa\` (served in slice set 0 only: encounters a and b and the Taken effect object) is played in the airfield phase, \`0x6bb0c6e1\` (served in slice set 8 only: encounters c and d, the polyps, the boss, the mines, vents, darkness pools and shade spawner) in the base phases. Which squad belongs to which step, and the order inside an encounter, are ours (inferred from the names).`,
  names: "The phase bundle is the world's own name (`mission_microwave`: the FNV-1 of that name is the bundle's group id); no name was found for the two encounter bundles, so each is a file named for its group id.",
  bundles: [
    ["`mission_microwave`", "`0x0eaa3407`", "the phase rows (type 60), the three objectives, triggers, doors and sequences (36 rows)"],
    ["`bundle_d46e0aaa`", "`0xd46e0aaa`", "slice set 0: encounters a and b (nine squads), the Taken effect object, triggers, firing areas (55 rows)"],
    ["`bundle_6bb0c6e1`", "`0x6bb0c6e1`", "slice set 8: encounters c and d, the boss and its waves, the polyps, mines, vents, firing areas (196 rows)"],
  ],
  regionCheck: "The regions `airfield` (slice set 0), `base` (8) and `impactsite` (16) each equal the region hash of that slice set; slice set 24's name was not found and no phase is placed there.",
  orderLabel: "the phase names",
  phases: [
    ["1", "`airfield_phase`", "`airfield` (0, the start)", "`track_shade_objective`", "`bundle_d46e0aaa`", "ready; encounters a then b; the phase's trigger bound to its location `base` (inferred)"],
    ["2", "`base_entrance_phase`", "`base` (8)", "`kill_taken_objective`", "`bundle_6bb0c6e1`", "the arena trigger (inferred); encounter c and its polyps, then encounter d (ours)"],
    ["3", "`base_boss_phase`", "`base` (8)", "`kill_shade_objective`", "`bundle_6bb0c6e1`", "the lure object and trigger (inferred); the boss, its minions and the three waves (ours); `set_activity_complete()` and the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: a phase's region is the slice set whose bundle holds its squads (inferred): the airfield's encounters are served in slice set 0 and the base's in slice set 8.",
  replay: "`base_entrance_phase` begins at 170 s, `base_boss_phase` 318, `activity_complete` at about 421 s with 20 assist releases in that replay (the placeholder assist's own output; the first phase begins at 0 s)",
  members: 103,
  openValues: "- Which phase announces which objective, the order of the encounters and the grouping of the squads are ours.\n- 15 s: the incoming and completion lines of each objective. Open value, ours.\n",
  openList: "Open: everything about the order and the slices (the way to confirm it is a lab run); what the three objectives count; the conditions of every trigger; what the base door devices gate; the start slice (see above).",
  notWritten: [
    "The dialogue and music sequences, the objectives' own incoming and completion lines beyond waiting on them, and the three door devices.",
    "The track-shade navigation point and volume, the dialogue volumes and the quarantine, lure and dummy volumes beyond the lure trigger.",
    "The firing areas and influencer sets, the squad groups (the rows list no children), the psion utility rows and the boss's teleport points, performance, floor toggles, hop-on and filter.",
    COMMON_NOT_WRITTEN,
  ],
};

const ARC = {
  world: "mission_marathon_warlock",
  title: "Bottle the Arc",
  activity: "249",
  spec: "marathon_warlock.mjs",
  classes: "the cutscene class",
  encCount: "three",
  capture: "Two runs of the live capture (Xbox 360, build 51539) of this world exist, one of them complete (446 s). Its host served 199 distinct keys, all in this world (198 of 198 of our slice-0 keys), and the start slice was 1.",
  startNote: `**Known difference, harmless:** our world table starts this world in slice 0 (\`activities.txt\`, activity 249: \`start=0\`); the capture starts in slice 1. The world's two slice sets share one region hash, so the script's \`@start_slice\` names the one region and holds either. Slice 1 serves only the phase bundle; the encounter bundles are served in slice 0.`,
  provenance: `**The start slice is 1 in the capture** (slice 0 in our table), in the one region the two slice sets share (\`0xB5B5F1FE\`; no name was found for it, so the script writes the hash).

**The phases** are the four type-60 rows (\`cleanse_arc_01_phase\`, \`attune_arc_02_phase\`, \`attune_arc_cinematic_02a_phase\`, \`unleash_arc_03_phase\`); their numbers give the order (the cinematic 02a after 02: inferred). The objectives are the three \`pf_obj_*\` rows (cleanse, attune, unleash), one per numbered phase.

**The squads and objects** are the three encounter bundles' (all served in slice 0): \`0x89f003d7\` (the meditation sites and the arc waves alpha, beta and gamma) with the cleanse and unleash phases, \`0x5520742a\` (the encounters, the infinite cycle and the seekers) and \`0x81a527d2\` (the lead objects) with the attune phase. Which belongs to which phase is inferred from the names, and the steps inside are ours.`,
  names: "The phase bundle's name was not found (`0x9b7e4984`), so the root names it by its group id; no name was found for the three encounter bundles either, so each is a file named for its group id.",
  bundles: [
    ["(`0x9b7e4984`)", "`0x9b7e4984`", "the phase rows (type 60), three objectives, the arc waves, the cinematic, sequences and monitors (75 rows)"],
    ["`bundle_89f003d7`", "`0x89f003d7`", "slice 0: the meditation sites, ambient squads, arc wave objects (123 rows)"],
    ["`bundle_5520742a`", "`0x5520742a`", "slice 0: the three encounters, the infinite cycle, the seekers (113 rows)"],
    ["`bundle_81a527d2`", "`0x81a527d2`", "slice 0: the five lead sequence objects and a volume (6 rows)"],
  ],
  regionCheck: "The region `0xB5B5F1FE` is the region hash of both slice sets (0 and 1).",
  orderLabel: "the numbers in the phase names",
  phases: [
    ["1", "`cleanse_arc_01_phase`", "`0xB5B5F1FE` (0 and 1, the start)", "`pf_obj_cleanse_arc`", "`bundle_89f003d7`", "ready; the ambient squads; three meditation sites, each reached (inferred) and fought (ours)"],
    ["2", "`attune_arc_02_phase`", "`0xB5B5F1FE`", "`pf_obj_attune_arc`", "`bundle_5520742a`, `bundle_81a527d2`", "the linear arc waves; encounters 0, 1 and 2 one after the other (ours); the cycle, the seekers and the cycle waves; the cutscene trigger (inferred)"],
    ["3", "`attune_arc_cinematic_02a_phase`", "`0xB5B5F1FE`", "none", "none", "the cinematic `pf_135f_lit`"],
    ["4", "`unleash_arc_03_phase`", "`0xB5B5F1FE`", "`pf_obj_unleash_arc`", "`bundle_89f003d7`", "the arc waves alpha, beta and gamma; a 10 s wait (open value, ours); the sequences; `set_activity_complete()` and the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: every phase is in the one region the world has (both slice sets).",
  replay: "`attune_arc_02_phase` begins at 134 s, `attune_arc_cinematic_02a_phase` 257, `unleash_arc_03_phase` 277, `activity_complete` at about 318 s with 15 assist releases in that replay (the placeholder assist's own output; the first phase begins at 0 s)",
  members: 119,
  openValues: "- 10 s: what ends the unleashing; 5 s twice: the pause between the arc waves. Open values, ours.\n- That the meditation monitors are bound to the objective volumes of the same number, which squads belong to which encounter and the order of the encounters are ours.\n",
  openList: "Open: everything about the order (the way to confirm it is a lab run); what kills the Vex in the unleashing; the conditions of every trigger; the cycle's real end.",
  notWritten: [
    "The dialogue and music sequences (the music score row and the later meditation sequences), the objectives' own incoming and completion lines beyond waiting on them.",
    "The ambient lightning effect objects (22) and the lightning effect trigger, the nav points, the meditation progress monitors, volumes and effects.",
    "The respawn squads and dropships of the meditation sites and the pilots (squad members).",
    "The firing areas and influencer sets, the squad groups (the rows list no children), the infinite super hop-on and the cycle monitors.",
    COMMON_NOT_WRITTEN,
  ],
};

const TWILIGHT = {
  world: "pvp_city_defense_carbon",
  title: "Shadows at Twilight",
  activity: "226",
  spec: "carbon.mjs",
  classes: "the well class and the darkness class",
  encCount: "one",
  capture: "One complete solo run of the live capture (Xbox 360, build 51539) of this world exists (291.8 s), on a host of its own; the 43 keys it serves match this world's exactly.",
  startNote: "The world has one slice set (0); the capture's start is that slice. There is no known difference.",
  provenance: `**The world is one phase, one objective and one slice set** (rows: \`carbon_phase00\`, \`carbon_phase00.carbon_generic_objective\`). The mission's bundle (\`0x542fad1e\`, slice set 0, no name found) holds eight wells of light (\`quest_well_of_light00\` to \`07\`, each an object, a volume and a monitor), the darkness objective (a chest and a hop-on) and kill volumes: the world has no squads. The wells' order is inferred from their numbers, and that the darkness objective's chest follows them is ours.`,
  names: "The phase bundle's name was not found (`0x1b5f889f`), so the root names it by its group id; no name was found for the mission's one other bundle, so it is a file named for its group id. The region `pvp_city_defense` is the FNV-1 name of the region hash.",
  bundles: [
    ["(`0x1b5f889f`)", "`0x1b5f889f`", "the phase row (type 60) and its objective (5 rows)"],
    ["`bundle_542fad1e`", "`0x542fad1e`", "slice set 0: eight wells of light, the darkness objective, kill volumes, the Taken effect device (42 rows)"],
  ],
  regionCheck: "The region `pvp_city_defense` equals the region hash of slice set 0.",
  orderLabel: "one phase, so no order is needed; the order of the wells is the numbers in their names",
  phases: [["1", "`carbon_phase00`", "`pvp_city_defense` (0, the start)", "`carbon_generic_objective`", "`bundle_542fad1e`", "ready; the eight wells one after the other, each reached when a player is in its volume (inferred); the chest; `set_activity_complete()` and the lifetime's `end_game(30)`"]],
  regionNote: "Regions: the world has one slice set.",
  replay: "the one phase begins at 0 s, `activity_complete` at about 169 s with 8 assist releases in that replay (the placeholder assist's own output)",
  members: 28,
  openValues: "- The order of the wells (their numbers) and that the chest follows them are ours.\n- 15 s: the objective's incoming and completion lines. Open value, ours.\n",
  openList: "Open: whether the wells come in the order of their numbers; what the darkness objective is and what the marked-void hop-on does; the conditions of the monitors.",
  notWritten: [
    "The dialogue and music sequences, the objective's own incoming and completion lines beyond waiting on them.",
    "The kill volumes (`kv_death_fall` and the others), the soft-collision volumes, the marked-void hop-on and the Taken effect device.",
    COMMON_NOT_WRITTEN,
  ],
};

export function readmesBatch11() {
  for (const m of [FEAR, ARC, TWILIGHT]) write(path.join(OUT, m.world, "README.md"), readme(m));
}

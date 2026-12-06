// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The READMEs of the tenth batch of story missions (A Guardian Rises, Ritual of Sacrifice and the five Rise of Iron missions).
// The replay figures are the test's own output (offline, script seconds).
import path from "node:path";
import { OUT, write } from "../strike-gen/lib.mjs";

const HEAD = "<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->\n<!-- SPDX-License-Identifier: GPL-2.0-or-later -->\n";
const TABLE = (head, rows) => `| ${head.join(" | ")} |\n|${head.map(() => "---").join("|")}|\n${rows.map((r) => `| ${r.join(" | ")} |`).join("\n")}\n`;
const LIST = (items) => items.map((x) => `- ${x}`).join("\n");
const COMMON_NOT_WRITTEN = "Checkpoints and rewards: not in the rows.";
const VALUES_COMMON = "- 15 s: how long an objective's incoming and completion lines may hold it (`*_objective*.esu`, `*_goto*.esu`). Open value, placeholder of ours.\n- 30 s: how long a boss's `is_alive()` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.\n";
const NOT_PUBLIC = "The squad and object rows the scripts place are rows of the 56578 export, in bundles served in one slice set of the world; the bundles the world shares with other worlds or serves publicly are not mission content and are not written.";

function readme(m) {
  const { world, title, activity } = m;
  const labels = m.capture
    ? "**capture** = one run of the live capture (Xbox 360, build 51539) of this same world: its values are test targets, not constants, and no timing is taken from it (every row it serves exists in the export; type-60 phase rows and trigger state are never on its wire); **inferred** = a reading of ours with the way to confirm it; "
    : "**inferred** = a reading of ours from the row names, the bundle structure and the slice sets the bundles are served in, with the way to confirm it (a lab run; there is no live capture of this world); ";
  const origin = m.capture
    ? "with its start slice, phase and objective order and slice sequence taken from one run of the live capture (Xbox 360, build 51539) of this same world"
    : "with no live capture behind it: its phase and objective order and its slices are inferred from the row names";
  return `${HEAD}# ${world}: the project's own ${title} script (build 56578)

BullShcript source for the story mission ${title} (world \`${world}\`; activity ${activity} and the activities that name the same world). It is **ours**: written for this
project from the rows of the content export, ${origin}. It is not Bungie's script: the repo holds no script for this world; the restored sets were not read for this folder. The activity host starts it with its own start-only
stub otherwise. It is the mission's own folder: load it with \`D1_SCRIPTS_DIR_FOR=${world}=<this folder>\`. It is written the way the strikes were (#506,
\`tools/script-host/tools/strike-gen\`) and the way the other story missions were (#515, #519); the generator is \`tools/script-host/tools/story-gen\` (\`${m.spec}\`).

Offline results only: the replay below is a unit test (\`tools/script-host/test/story_batch10.test.mjs\`) on the content export, with no emulator, no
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

Labels: **row** = a row of the 56578 content export (a name, a type, an index); ${labels}**ours** = an arrangement we chose; **open value** = a number that no row or source gives, a placeholder of ours (each is marked
\`# open value: ours\` in the script).

${m.provenance}

${NOT_PUBLIC}

**No community source was consulted.** Every flow below is read from row names${m.capture ? " and one run of the live capture (Xbox 360, build 51539)" : ""} and is labelled ours or inferred.

## Bundle names

Every group id of the export is the FNV-1 of a file name. ${m.names}

${TABLE(["Bundle", "Group id", "What it holds"], m.bundles)}
${m.regionCheck}

## Phases and objectives

Order is ${m.orderLabel}. The objectives of a phase are listed in the order of the phase files${m.capture ? " (the order one run of the live capture (Xbox 360, build 51539) shows them, where it shows them)" : ""}.

${TABLE(["#", "Phase row", "Region (slice set)", "Objectives (row group)", "Encounter", "The phase"], m.phases)}
${m.regionNote}

## Offline replay against the content export (synthetic, the offline replay's assist release (20 s, ours, a test value); script seconds)

${m.replay}. Most of it is assist waits where a player would be the real wait. This is a unit test on the content export, not a play.
The test also checks that every declared member (${m.members} of them) is a row of its bundle with the row type of its native type, that the phases begin once each in the order above, that the start region holds the start slice, that every squad and object the encounter scripts and the phase files declare is placed (its rows change in the replay; every element of an array and every member of a class instance), and that the objectives are announced in the order of the phase files.

## Values that are not content rows

${VALUES_COMMON}${m.openValues}
## Not observable (open)

Sequences, music and cinematic playback, trigger conditions, what causes a transition, counters, the objectives${m.capture ? " one run of the live capture (Xbox 360, build 51539) never shows" : " (nothing shows any of them)"}, failure and retry, checkpoints and rewards are in neither the rows nor ${m.capture ? "the live capture (Xbox 360, build 51539)" : "any capture"}.
${m.openList}
Everything the scripts do about them is ours and labelled so above. Where a section waits on a trigger whose condition is inferred, it would stall in game if the trigger never fires.

## Not written

${LIST(m.notWritten)}

## Running it

\`\`\`sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch10.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
\`\`\`

The compile tests need only BullShcript; the replays skip, saying so, without \`D1_BUNDLES_DIR\`.
`;
}

const NOCAP = (how) => `**There is no live capture of this world. No run of the live capture (Xbox 360, build 51539) exists for it, so the order is inferred from the row names: ${how}; the way to confirm it is a lab run.** Every start slice, phase order, objective order and squad assignment below is ours or inferred, and the replay below shows only that the scripts compile and run offline on the export.`;
const ENC = (world, n) => `| \`es/${world}/${world}/bundle_*.es\` | one file per encounter bundle (${n}), named for its group id (no name found for any) |\n`;

const AGR = {
  world: "act_cosmo_m0_highway",
  title: "A Guardian Rises",
  activity: 164,
  spec: "agr.mjs",
  capture: true,
  extraClass: "the cutscene and placement classes",
  encLayout: ENC("act_cosmo_m0_highway", "four"),
  provenance: `**One run of the live capture (Xbox 360, build 51539) shows slice set 113 as the start** (\`highway\`, which shares its hash with slice set 112).

**One run of the live capture (Xbox 360, build 51539) shows the slice sequence:** 113, 112, 24, 96, 104, 105 (\`highway\` is slice sets 112 and 113, \`breach\` 24, \`graveyard\` 96, \`hangar\` 104 and 105). The objective order in that run is \`capture\`: the first highway objective (112); the wall investigation (112, then as the party enters 24); the weapon objective (announced only; scripted as announced and then done); the walk to the graveyard (24, then 96); the graveyard objective (96); the first hangar objective (104) and the second (104); then the activity completes (105). Never served in that run: the phase's go-to-the-hangar objective; it is not scripted (open).

**The phase order is \`capture\` for the five middle phases; the intro and the outro are inferred.** The type-60 rows are the intro, highway, breach (two), graveyard, hangar and outro phases. The intro phase (cinematics and a static skeleton) is placed first and ends at once; the outro phase (the cinematic \`pf_105_cto\`) is placed last because that run shows the activity complete just after the move to 105.

**The squads are the ones that run shows change on the mission host; which objective each belongs to is ours, read from when that run shows them change.** The 22 pigeon objects of \`0xecf574b5\` (slice 112); the 16 squads of \`0xfc0e45a3\` that change while the walk to the graveyard is active (slice 24); the six squads of \`0x9243dffb\` (96); the eight squads and the placement of \`0x062dd95d\` (104 and 105). The squads that never change in that run are not placed.`,
  names: "The phase bundle is the world's own name; no name was found for the four encounter bundles, so each is a file named for its group id. The dialogue and music bundle (`0x3c2f5ed5`) and the other slice bundles are not written.",
  bundles: [
    ["`act_cosmo_m0_highway`", "`0x992bb471`", "the phase rows (type 60), their objectives, triggers and cinematics (93 rows)"],
    ["`bundle_ecf574b5`", "`0xecf574b5`", "slice 112: the pigeons, the ghost objects and performance (40 rows)"],
    ["`bundle_fc0e45a3`", "`0xfc0e45a3`", "slice 24: the breach's Fallen squads, objects and triggers (244 rows)"],
    ["`bundle_9243dffb`", "`0x9243dffb`", "slice 96: the graveyard's drops, dropships and triggers (97 rows)"],
    ["`bundle_062dd95d`", "`0x062dd95d`", "slice 104: the hangar's Fallen squads and placement (47 rows)"],
  ],
  regionCheck: "The regions `highway` (slice sets 112 and 113), `breach` (24), `graveyard` (96) and `hangar` (104 and 105) each equal the region hash of those slice sets.",
  orderLabel: "`capture` except the intro's and the outro's places, which are inferred (above)",
  phases: [
    ["1", "`cosmo_m0_phase00_highway_intro`", "`highway` (113, the start)", "none (inferred)", "none", "ready; ends at once"],
    ["2", "`cosmo_m0_phase00_highway`", "`highway` (112)", "`obj_m0_phase00_m1`", "`bundle_ecf574b5`", "the pigeons; the objective's trigger (inferred)"],
    ["3", "`cosmo_m0_phase01_breach`", "`highway` (112)", "`obj_investigate_wall`, `obj_get_weapon`", "none", "the first objective's trigger (inferred); the weapon object; a 3 s wait (open value, ours)"],
    ["4", "`cosmo_m0_phase01b_breach`", "`breach` (24)", "`obj_goto_graveyard`", "`bundle_fc0e45a3`", "the breach's 16 squads, one after the other, not waited on (ours); the objective's trigger (inferred)"],
    ["5", "`cosmo_m0_phase02_graveyard`", "`graveyard` (96)", "`obj_m0_m04`", "`bundle_9243dffb`", "the six squads; done once they are dead (ours)"],
    ["6", "`cosmo_m0_phase03_hangar`", "`hangar` (104)", "`obj_m0_m04a`, `obj_m0_m04b`", "`bundle_062dd95d`", "the placement and the gating and playership squads; the first objective's trigger (inferred); the two hangar squads, done once they are dead (ours)"],
    ["7", "`cosmo_m0_phase04_outro`", "`hangar` (105)", "none (inferred)", "`bundle_062dd95d`", "the two initial squads; `set_activity_complete()`; the cinematic `pf_105_cto`; the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: a phase's region is the slice its first objective is served in in that run.",
  replay: "`cosmo_m0_phase00_highway` begins at 1 s, `cosmo_m0_phase01_breach` 24, `cosmo_m0_phase01b_breach` 51, `cosmo_m0_phase02_graveyard` 74, `cosmo_m0_phase03_hangar` 98, `cosmo_m0_phase04_outro` 146, `activity_complete` at about 146 s with 7 assist releases in that replay (the placeholder assist's own output; the first phase begins at 0 s)",
  members: 92,
  openValues: "- 3 s (twice): the wait before the weapon objective is done and the wait before the activity completes. Open value, ours.\n- Which objective each squad belongs to, that the breach and graveyard squads are placed one after the other and that the graveyard and hangar objectives count their squads are ours.\n",
  openList: "Open: the go-to-the-hangar objective; whether the weapon objective goes active; the conditions of every trigger; the intro's and the weapon's cinematics; the squads and objects that run never shows change.",
  notWritten: [
    "The dialogue and music sequences (`0x3c2f5ed5`), the objectives' own incoming and completion lines beyond waiting on them.",
    "The intro's cinematics, the weapon cinematic and its trigger, the gating trigger and volume, the wall monitor and the skeleton object.",
    "The breach's 14 squads that never change in that run, its objects (the controls, lights, cables, tripwires, grates, chest and invisible light), its 21 triggers, the sequences and the ghost performance.",
    "The graveyard's squads that never change (the dropships and the drop-down), the ketch, signal flare and gantry objects, the ten triggers, the skiff passenger and the objective.",
    "The hangar's gating, exit and ship objects, the placement's filter, the four triggers and the objective; the highway bundle's ghost objects, ghost squad and performance, and its triggers.",
    "The squad groups (the rows list no children).",
    COMMON_NOT_WRITTEN,
  ],
};

const SACRIFICE = {
  world: "quest_screw_dlc01",
  title: "Ritual of Sacrifice",
  activity: "213 and 612",
  spec: "screw.mjs",
  extraClass: "the goto-area variant",
  encLayout: ENC("quest_screw_dlc01", "two"),
  provenance: `${NOCAP("the phase rows carry the numbers 00 to 03 in their names (goto, kill, boss, end), the phases that name a location name strength, and the mission's own bundles are served in that one slice set (88), where the encounter's squads are named entrance, mid and final; slice sets 8, 16 and 48 are public and the other slice sets' bundles are shared with other worlds")}

**The start slice is inferred:** slice set 88 (\`strength\`).`,
  names: "The phase bundle is the world's own name; no name was found for the two encounter bundles, so each is a file named for its group id. The other slice bundles are public or shared with other worlds and are not written.",
  bundles: [
    ["`quest_screw_dlc01`", "`0x6eac4853`", "the phase rows (type 60), their objectives and triggers (36 rows)"],
    ["`bundle_b3127db4`", "`0xb3127db4`", "slice 88: the entrance and mid squads, the gate objects, two triggers (48 rows)"],
    ["`bundle_1870f9a8`", "`0x1870f9a8`", "slice 88: the final encounter's 22 squads, the door and urn objects (253 rows)"],
  ],
  regionCheck: "The region `strength` equals the region hash of slice set 88.",
  orderLabel: "inferred (above): the numbers in the phase names",
  phases: [
    ["1", "`screw_goto_phase00`", "`strength` (88, the start)", "`pf_goto_temple`", "`bundle_b3127db4`", "ready; the entrance squads; the objective's trigger (inferred)"],
    ["2", "`screw_kill_phase01`", "`strength` (88)", "`trigger_volume_objective`", "`bundle_b3127db4`", "the mid squads; the objective's trigger (inferred)"],
    ["3", "`screw_boss_phase02`", "`strength` (88)", "`screw_phase02_objective`, `screw_phase02_endure_objective`", "`bundle_1870f9a8`", "five waves and the two ogres, each once the one before is dead (ours); a 10 s wait (open value, ours)"],
    ["4", "`screw_end_phase03`", "`strength` (88)", "none (inferred)", "none", "a 3 s wait (open value, ours), then `set_activity_complete()` and the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: every phase is in `strength` (88), the one slice set whose bundles are the mission's own.",
  replay: "`screw_kill_phase01` begins at 23 s, `screw_boss_phase02` 46, `screw_end_phase03` 186, `activity_complete` at about 189 s with 8 assist releases in that replay (the placeholder assist's own output; the first phase begins at 0 s)",
  members: 46,
  openValues: "- 10 s: what completes the endure objective. Open value, placeholder of ours.\n- 3 s: the wait before the activity completes. Open value, ours.\n- Which objective each squad belongs to, that the waves are in the order a to e and that the ogres come last are ours.\n",
  openList: "Open: everything about the order and the slices (the way to confirm it is a lab run); what the endure objective waits for; the approach trigger; the conditions of every trigger; the slices other than 88 the mission may visit.",
  notWritten: [
    "The dialogue and music sequences, the objectives' own incoming and completion lines beyond waiting on them.",
    "The gate, door and urn objects, the cloud spawner on the players, the strength entrance and mid objectives and the final objective, the summon and arena monitors and volumes, the approach trigger's volume.",
    "The slice sets other than 88 (public, or bundles shared with other worlds).",
    "The squad groups (the rows list no children).",
    COMMON_NOT_WRITTEN,
  ],
};

const MOUNTAIN = {
  world: "mission_pug",
  title: "King of the Mountain",
  activity: "387 and 388",
  spec: "pug.mjs",
  extraClass: "the cutscene class",
  encLayout: "| `es/mission_pug/mission_pug/bundle_85519f31.es` | the one other bundle that holds squads, named for its group id (no name found) |\n",
  provenance: `${NOCAP("each phase's name says what it does (landing, intro to the gondola, the gondola, the mountain climb, the mountain top, the boss fight, the cave after the mountain is clear), the two cinematic phases are first and last by their names, and every phase that names a location names peak")}

**The start slice is inferred:** slice set 8 (\`peak\`; the world's four slice sets, 0, 8, 9 and 10, serve the same bundles). **The squads are mostly rows of the phase bundle itself** (named \`<phase>.<squad>\`), declared by the phase files; the one other bundle of squads is served in every slice set of the world.`,
  names: "The phase bundle is the world's own name; no name was found for the other bundle of squads, so it is a file named for its group id. The dialogue and music bundle (`0x67755624`) is not written.",
  bundles: [
    ["`mission_pug`", "`0x898e3eb8`", "the phase rows (type 60), their objectives, triggers, squads and objects (289 rows)"],
    ["`bundle_85519f31`", "`0x85519f31`", "27 squads (dropships, Sepiks, worshippers, boss reinforcements, gondola), objects, three triggers (178 rows)"],
  ],
  regionCheck: "The region `peak` equals the region hash of slice sets 8, 9 and 10 (which share one hash).",
  orderLabel: "inferred (above): the phase names",
  phases: [
    ["1", "`phase_landing_cinematic`", "`peak` (8, the start)", "none", "none", "ready; the cinematic `bookened_cine_220_lnd`"],
    ["2", "`phase_intro_to_gondola`", "`peak`", "`obj_goto_gondola`", "none", "the shank and dreg squads, the gondola defence once the approach trigger fired (inferred); the gondola trigger (inferred)"],
    ["3", "`phase_gondola`", "`peak`", "`obj_start_gondola`, `obj_ride_the_gondola`, `obj_escape_gondola`", "`bundle_85519f31`", "the interactable object; the ridgeline squads; the escape trigger (inferred); 10 s waits (open values, ours)"],
    ["4", "`phase_mountain_climb`", "`peak`", "`obj_ascend_mountain`", "`bundle_85519f31`", "the campfire squads; the climb dropship once its trigger fired (inferred); the objective's trigger (inferred)"],
    ["5", "`phase_mountain_top`", "`peak`", "`obj_mountain_clear`, `obj_sepiks_investigate`, `obj_kill_worshippers`, `obj_sepiks_kill`", "`bundle_85519f31`", "the stealth, mid, reinforcement, dropship and top squads; the worshippers and Sepiks; done once dead (ours)"],
    ["6", "`phase_boss_fight`", "`peak`", "`obj_kill_sepiks`", "`bundle_85519f31`", "the boss dropships and four pairs of reinforcements, in steps (ours)"],
    ["7", "`phase_post_mountain_clear`", "`peak`", "none (inferred)", "none", "`set_activity_complete()`, the cinematic `bookend_cine_230_cav`, the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: every phase is in `peak`, the one region of the world.",
  replay: "`phase_intro_to_gondola` begins at 21 s, `phase_gondola` 64, `phase_mountain_climb` 111, `phase_mountain_top` 135, `phase_boss_fight` 271, `phase_post_mountain_clear` 394, `activity_complete` at about 394 s with 20 assist releases in that replay (the placeholder assist's own output; the first phase begins at 0 s)",
  members: 156,
  openValues: "- 10 s (twice): what completes the start of the gondola and the ride. Open value, placeholder of ours.\n- Which phase and objective each squad belongs to and that the steps are sequential are ours.\n",
  openList: "Open: everything about the order and the slices (the way to confirm it is a lab run); what completes the gondola objectives; the conditions of every trigger; what the cinematics show.",
  notWritten: [
    "The dialogue and music sequences (`0x67755624` and the phase bundle's own), the objectives' own incoming and completion lines beyond waiting on them.",
    "The gondola object, its shoot objects, power box and AI objective, the three AI objectives of the mountain top, the swords and vandal-drop sequences, the siva clouds, the boss door and tower gate objects, the stim and signal objects.",
    "The boss-fight volumes and monitor.",
    "The squad groups (the rows list no children).",
    COMMON_NOT_WRITTEN,
  ],
};

const WALLS = {
  world: "mission_beagle",
  title: "The Walls Come Down",
  activity: "389 and 390",
  spec: "beagle.mjs",
  extraClass: "the goto-area variant",
  encLayout: ENC("mission_beagle", "four"),
  provenance: `${NOCAP("each phase's name says where it goes (highway, breach, graveyard, rocketyard) and its objective rows name that place as the phase's location, the intro and the reveal are first and last by their names, and the mission's own bundles are served in the slice set of the same name")}

**The start slice is inferred:** slice set 88 (\`highway\`). The bundles served in several worlds (the other Plaguelands missions') are not mission content.`,
  names: "The phase bundle is the world's own name; no name was found for the four encounter bundles, so each is a file named for its group id. The other slice bundles are shared with the other Plaguelands worlds or public and are not written.",
  bundles: [
    ["`mission_beagle`", "`0xe2277a66`", "the phase rows (type 60), their objectives and triggers (60 rows)"],
    ["`bundle_d7bf1a45`", "`0xd7bf1a45`", "slice 88: the highway's fodder, sniper, skiff and ketch squads (44 rows)"],
    ["`bundle_e5211e7b`", "`0xe5211e7b`", "slice 16: the breach's squads and two triggers (74 rows)"],
    ["`bundle_2abcc44b`", "`0x2abcc44b`", "slice 56: the graveyard's six cutter squads (31 rows)"],
    ["`bundle_9cf102d4`", "`0x9cf102d4`", "slice 112: the rocketyard's Hive and Fallen squads (76 rows)"],
  ],
  regionCheck: "The regions `highway` (slice set 88), `breach` (16), `graveyard` (56) and `rocketyard` (112) each equal the region hash of that slice set.",
  orderLabel: "inferred (above): the phase names",
  phases: [
    ["1", "`phase_highway_intro`", "`highway` (88, the start)", "none (inferred)", "none", "ready; ends at once"],
    ["2", "`phase_highway_gameplay`", "`highway` (88)", "`obj_goto_breach`", "`bundle_d7bf1a45`", "the highway squads; the objective's trigger (inferred)"],
    ["3", "`phase_goto_graveyard`", "`breach` (16)", "`obj_goto_graveyard`", "`bundle_e5211e7b`", "the breach squads; the objective's trigger (inferred)"],
    ["4", "`phase_scan_graveyard`", "`graveyard` (56)", "`obj_scannables`", "`bundle_2abcc44b`", "the scan objects; the cutter squads; the scan trigger (inferred)"],
    ["5", "`phase_goto_rocketyard`", "`graveyard` (56)", "`obj_goto_rocketyard`", "none", "the objective's trigger (inferred)"],
    ["6", "`phase_rocketyard_boss`", "`rocketyard` (112)", "`obj_kill_hive`", "`bundle_9cf102d4`", "the Hive squads, done once dead (ours)"],
    ["7", "`phase_siva_reveal`", "`rocketyard` (112)", "`obj_sensor_grid`, `obj_clear_out_hostiles`", "`bundle_9cf102d4`", "a 10 s wait (open value, ours); the Fallen groups, done once dead (ours); a 3 s wait, `set_activity_complete()`, the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: a phase's region is the slice set its objective's destination or its bundle is served in (inferred).",
  replay: "`phase_highway_gameplay` begins at 1 s, `phase_goto_graveyard` 24, `phase_scan_graveyard` 46, `phase_goto_rocketyard` 68, `phase_rocketyard_boss` 92, `phase_siva_reveal` 137, `activity_complete` at about 218 s with 9 assist releases in that replay (the placeholder assist's own output; the first phase begins at 0 s)",
  members: 81,
  openValues: "- 10 s: what completes the sensor grid. Open value, placeholder of ours.\n- 3 s: the wait before the activity completes. Open value, ours.\n- Which phase and objective each squad belongs to and that the steps are sequential are ours.\n",
  openList: "Open: everything about the order and the slices (the way to confirm it is a lab run); what the sensor grid waits for; the conditions of every trigger; the highway's dialogue trigger (no volume row of its own name); the seven sniper and five hall squads of the breach (their names are also rows of public bundles of the world, which the offline host cannot tell apart).",
  notWritten: [
    "The dialogue and music sequences (`0xdf5c1ea0` and the phase bundle's own), the objectives' own incoming and completion lines beyond waiting on them.",
    "The breach's seven sniper squads and five hall squads (names shared with public bundles of the world), the bundles' objectives, the rocketyard's laser wall, blocker and Hive attack object.",
    "The siva-stalk ghost link and the highway's dialogue trigger.",
    "The squad groups (the rows list no children).",
    COMMON_NOT_WRITTEN,
  ],
};

const PLAGUE = {
  world: "mission_hound",
  title: "The Plaguelands",
  activity: "391 and 392",
  spec: "hound.mjs",
  extraClass: "none beyond the objective classes",
  encLayout: ENC("mission_hound", "five"),
  provenance: `${NOCAP("each phase's name, and the names of its objectives and squads, say where it is (the rocketyard, the foundry, the bluff, the bunker, the trenches), the foundry, bluff, bunker and trenches bundles are named for those places, and the mission's own bundles are served in one slice set each")}

**The start slice is inferred:** slice set 112 (\`rocketyard\`). The slice sets of the foundry (168), the bluff (8) and the bunker (32) have no region name found: the phases there are in the region's hash. The bundles served in several worlds are not mission content.`,
  names: "The phase bundle is the world's own name; no name was found for the five encounter bundles, so each is a file named for its group id. The other slice bundles are shared with the other Plaguelands worlds or public and are not written.",
  bundles: [
    ["`mission_hound`", "`0xcb140fae`", "the phase rows (type 60), their objectives and triggers (96 rows)"],
    ["`bundle_79d0106b`", "`0x79d0106b`", "slice 112: the rocketyard's three squads (21 rows)"],
    ["`bundle_9d3694b6`", "`0x9d3694b6`", "slice 168: the foundry's 16 squads (154 rows)"],
    ["`bundle_d8f569fa`", "`0xd8f569fa`", "slice 8: the bluff's five squads (81 rows)"],
    ["`bundle_7aae6008`", "`0x7aae6008`", "slice 32: the bunker's 27 squads (168 rows)"],
    ["`bundle_56182075`", "`0x56182075`", "slice 160: the trenches' 30 squads (321 rows)"],
  ],
  regionCheck: "The regions `rocketyard` (slice set 112) and `turret` (160) each equal the region hash of that slice set; the slice sets 168, 8 and 32 are named by their hashes (`0x4eeec4db`, `0xd14405b8`, `0x9dc7da06`).",
  orderLabel: "inferred (above): the phase and objective names",
  phases: [
    ["1", "`phase_rocketyard_intro`", "`rocketyard` (112, the start)", "`rocketyard_goto_foundry_obj`", "`bundle_79d0106b`", "ready; the rocketyard squads; the objective's trigger (inferred)"],
    ["2", "`phase_foundry_arrival`", "`0x4eeec4db` (168)", "`foundry_interior_enter_plaguelands_generic_objective`, `foundry_interior_kill_ai_generic_objective`, `foundry_goto_bluff_obj`", "`bundle_9d3694b6`", "the skiff squad; a 10 s wait (open value, ours); the interior squads, done once dead (ours); the objective's trigger (inferred)"],
    ["3", "`phase_bluff_plaguelands`", "`0xd14405b8` (8)", "`bluff_wait_until_guns_generic_objective`, `bluff_goto_bunker_objective`", "`bundle_d8f569fa`", "the bluff squads, done once dead (ours); the objective's trigger (inferred)"],
    ["4", "`phase_bunker_takedown`", "`0x9dc7da06` (32)", "`bunker_go_to_gun_obj`, `bunker_goto_shield_obj`, `bunker_destroy_generators_generic_obj`, `bunker_go_to_trenches_obj`", "`bundle_7aae6008`", "the exterior, interior and top squads (ours); the two goto triggers (inferred)"],
    ["5", "`phase_trenches_infiltrate`", "`turret` (160)", "`trenches_go_to_exterior_obj`, `trenches_destroy_aaguns_generic_obj`", "`bundle_56182075`", "the objective's trigger (inferred); the trench squads one after the other, each once the one before is dead (ours)"],
    ["6", "`phase_trenches_destroy`", "`turret` (160)", "`trenches_kill_tank_generic_obj`", "`bundle_56182075`", "the tank squads in steps (ours); a 3 s wait (open value, ours), `set_activity_complete()`, the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: a phase's region is the slice set the bundle of its objectives is served in (inferred).",
  replay: "`phase_foundry_arrival` begins at 23 s, `phase_bluff_plaguelands` 81, `phase_bunker_takedown` 129, `phase_trenches_infiltrate` 223, `phase_trenches_destroy` 611, `activity_complete` at about 857 s with 40 assist releases in that replay (the placeholder assist's own output; the first phase begins at 0 s)",
  members: 132,
  openValues: "- 10 s: what completes the entry to the foundry. Open value, placeholder of ours.\n- 3 s: the wait before the activity completes. Open value, ours.\n- Which phase and objective each squad belongs to, the grouping of the squads and that each step is waited on are ours.\n",
  openList: "Open: everything about the order and the slices (the way to confirm it is a lab run); the conditions of every trigger; the bundles' own triggers (their volumes carry other names); the region names of three slice sets.",
  notWritten: [
    "The dialogue and music sequences, the objectives' own incoming and completion lines beyond waiting on them.",
    "The phases' dialogue triggers and the rocketyard's splicer ghost link.",
    "The bundles' triggers (the bluff's three, the bunker's four, the trenches' three captain triggers, the foundry's six; their volumes carry other names), shield barriers, scorch and light-up server objects and enemy objectives.",
    "The squad groups (the rows list no children).",
    COMMON_NOT_WRITTEN,
  ],
};

const COMPLETE = {
  world: "mission_pitbull",
  title: "Download Complete",
  activity: "393 and 394",
  spec: "pitbull.mjs",
  extraClass: "the placement class",
  encLayout: ENC("mission_pitbull", "three"),
  provenance: `${NOCAP("each phase's name says where it is and what it asks (the penthouse: go there, interact; the atrium: open the door, get the data, defend it; then the end), the phase bundle's objectives carry the same names, and the mission's own bundles are served in one slice set each (the courtyard 40, the penthouse 136, the atrium 0)")}

**The start slice is inferred:** slice set 40 (the courtyard, no region name found: \`0x1fe2db2a\`), because the first phase's objective walks to the penthouse and the courtyard bundle is the mission's only other bundle before it. **The phase bundle's name was not found** (the world's name is not its group id): the root names it by its group id, \`0xaf720cf5\`.`,
  names: "The phase bundle's name was not found (its group id is `0xaf720cf5`; the root names it by id); no name was found for the three encounter bundles either, so each is a file named for its group id. The dialogue and music bundle (`0x3c1908b9`) and the other slice bundles are not written.",
  bundles: [
    ["(no name found)", "`0xaf720cf5`", "the phase rows (type 60), their objectives and objects (65 rows)"],
    ["`bundle_b3107af0`", "`0xb3107af0`", "slice 40: the courtyard's eight squads (40 rows)"],
    ["`bundle_88fb49f0`", "`0x88fb49f0`", "slice 136: the penthouse's 15 squads and two placements (78 rows)"],
    ["`bundle_e45dbdc3`", "`0xe45dbdc3`", "slice 0: the atrium's 16 squads and two placements (95 rows)"],
  ],
  regionCheck: "The region `penthouse` (slice set 136) equals the region hash of that slice set; slice sets 40 and 0 are named by their hashes (`0x1fe2db2a`, `0x92a9921f`).",
  orderLabel: "inferred (above): the phase names",
  phases: [
    ["1", "`pitbull_penthouse_goto_phase`", "`0x1fe2db2a` (40, the start)", "`pitbull_penthouse_goto_objective`", "`bundle_b3107af0`", "ready; the courtyard squads; the penthouse monitor (inferred)"],
    ["2", "`pitbull_penthouse_interact_phase`", "`penthouse` (136)", "`pitbull_penthouse_interactable_objective`, `pitbull_penthouse_terminal_objective`", "`bundle_88fb49f0`", "the placements and the upper and lower squads; 10 s waits (open values, ours)"],
    ["3", "`pitbull_atrium_open_door_phase`", "`0x92a9921f` (0)", "`pitbull_atrium_open_door_objective`, `pitbull_atrium_drop_down_objective`", "`bundle_e45dbdc3`", "the door placement and squads; a 10 s wait (open value, ours); the drop-down trigger (inferred)"],
    ["4", "`pitbull_atrium_get_data_phase`", "`0x92a9921f` (0)", "`pitbull_atrium_clear_objective`", "`bundle_e45dbdc3`", "the engineering squads, done once dead (ours)"],
    ["5", "`pitbull_atrium_defend_phase`", "`0x92a9921f` (0)", "`pitbull_atrium_get_data_objective`, `pitbull_atrium_clear_again_objective`", "`bundle_e45dbdc3`", "the get-data placement; a 10 s wait (open value, ours); the three waves in steps (ours)"],
    ["6", "`pitbull_end_phase`", "`0x92a9921f` (0)", "none (inferred)", "none", "a 3 s wait (open value, ours), then `set_activity_complete()` and the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: a phase's region is the slice set the bundle of its objectives is served in (inferred).",
  replay: "`pitbull_penthouse_interact_phase` begins at 23 s, `pitbull_atrium_open_door_phase` 48, `pitbull_atrium_get_data_phase` 82, `pitbull_atrium_defend_phase` 149, `pitbull_end_phase` 227, `activity_complete` at about 230 s with 8 assist releases in that replay (the placeholder assist's own output; the first phase begins at 0 s)",
  members: 72,
  openValues: "- 10 s (four times): what completes the interaction, the terminal, the opening of the door and the get-data objective. Open value, placeholder of ours.\n- 3 s: the wait before the activity completes. Open value, ours.\n- Which phase and objective each squad belongs to, that the penthouse monitor is the first objective's end and that the waves are in steps are ours.\n",
  openList: "Open: everything about the order and the slices (the way to confirm it is a lab run); what completes the interaction, terminal, door and data objectives; the conditions of every trigger; the region names of two slice sets.",
  notWritten: [
    "The dialogue and music sequences (`0x3c1908b9`), the objectives' own incoming and completion lines beyond waiting on them.",
    "The archive ghost link, the clear volumes and the nav points of the phases.",
    "The courtyard's dummy door and control-panel objects, the spawn-ambush monitor and volume, the penthouse's door objects and fallback volumes and spawn trigger, the atrium's elevator door devices, screens, alert trigger and volumes, and the bundles' objectives.",
    "The squad groups (the rows list no children).",
    COMMON_NOT_WRITTEN,
  ],
};

const TOMB = {
  world: "mission_mutt",
  title: "The Iron Tomb",
  activity: "395 and 396",
  spec: "mutt.mjs",
  extraClass: "none beyond the objective classes",
  encLayout: ENC("mission_mutt", "six"),
  provenance: `${NOCAP("each phase's name says where it is and what it asks (the tanker, the fortress, then the tomb: find the elevator, enter the elevator, enter the chamber, the boss, the escape, the end), the squads' names say the same (coast, exterior, halls, engines, outside, thunderdome, pit, hvac, elevator, chamber, tomb, escape), and the mission's own bundles are served in one slice set each")}

**The start slice is inferred:** slice set 40 (the coast, no region name found: \`0x93f6c89d\`). The pit (64) and the thunderdome interior (144) have no phase of their own: their squads are placed by the fortress phase (ours). The bundles served in several worlds are not mission content.`,
  names: "The phase bundle is the world's own name; no name was found for the six encounter bundles, so each is a file named for its group id. The other slice bundles are shared with the other Plaguelands worlds or public and are not written.",
  bundles: [
    ["`mission_mutt`", "`0xde5cc722`", "the phase rows (type 60), their objectives, triggers and monitors (115 rows)"],
    ["`bundle_71eb65ee`", "`0x71eb65ee`", "slice 40: the coast's two squads (8 rows)"],
    ["`bundle_5ea85051`", "`0x5ea85051`", "slice 136: the ship's 16 squads and the tanker objects (97 rows)"],
    ["`bundle_87934d52`", "`0x87934d52`", "slice 48: the fortress's 12 squads (68 rows)"],
    ["`bundle_e1dfab35`", "`0xe1dfab35`", "slice 64: the pit's four squads (23 rows)"],
    ["`bundle_d13d9c8f`", "`0xd13d9c8f`", "slice 144: the thunderdome interior's four squads (26 rows)"],
    ["`bundle_eff29b22`", "`0xeff29b22`", "slice 152: the tomb's 46 squads and the axe objects (354 rows)"],
  ],
  regionCheck: "The regions `fortress` (slice set 48) and `tomb` (152) each equal the region hash of that slice set; slice sets 40 and 136 are named by their hashes (`0x93f6c89d`, `0xb1ccc4a0`).",
  orderLabel: "inferred (above): the phase names",
  phases: [
    ["1", "`mission_mutt_tanker_goto_phase`", "`0x93f6c89d` (40, the start)", "`mutt_tanker_goto_generic_objective`", "`bundle_71eb65ee`", "ready; the coast squads; the phase's trigger (inferred)"],
    ["2", "`mission_mutt_tanker_interact_phase`", "`0xb1ccc4a0` (136)", "`mutt_tanker_destroy_generic_objective`", "`bundle_5ea85051`", "the tanker objects; the ship squads in three steps (ours)"],
    ["3", "`mission_mutt_fortress_goto_phase`", "`fortress` (48)", "`mutt_fortress_goto_generic_objective`", "`bundle_87934d52`, `bundle_e1dfab35`, `bundle_d13d9c8f`", "the fortress, pit and thunderdome squads on their own threads (ours); the phase's trigger bound to its location (inferred)"],
    ["4", "`mission_mutt_tomb_find_elevator_phase`", "`tomb` (152)", "`mutt_tomb_goto_generic_objective`, `mutt_tomb_find_elev_interact_objective`", "`bundle_eff29b22`", "the duct squads, done once dead (ours); a 10 s wait (open value, ours)"],
    ["5", "`mission_mutt_tomb_enter_elevator_phase`", "`tomb` (152)", "`mutt_tomb_enter_elevator_trigger_objective`", "`bundle_eff29b22`", "the elevator squads; the objective's trigger (inferred)"],
    ["6", "`mission_mutt_tomb_enter_chamber_phase`", "`tomb` (152)", "`mutt_tomb_enter_chamber_trigger_objective`, `mutt_tomb_find_button_objective`", "`bundle_eff29b22`", "the chamber squads; the objective's trigger (inferred); done once dead (ours)"],
    ["7", "`mission_mutt_tomb_boss_phase`", "`tomb` (152)", "`mutt_tomb_press_button_objective`, `mutt_tomb_pick_up_axe_objective`, `mutt_tomb_boss_generic_objective`", "`bundle_eff29b22`", "10 s waits (open values, ours); the axe objects; the three Iron Lords and three waves in steps (ours)"],
    ["8", "`mission_mutt_tomb_escape_phase`", "`tomb` (152)", "`mutt_tomb_start_destruct_objective`, `mutt_tomb_escape_objective`", "`bundle_eff29b22`", "a 10 s wait (open value, ours); the escape squads (ours)"],
    ["9", "`mission_mutt_tomb_end_phase`", "`tomb` (152)", "none (inferred)", "none", "`set_activity_complete()`, the cinematic `black_screen_cinematic`, the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: a phase's region is the slice set the bundle of its objectives is served in (inferred).",
  replay: "`mission_mutt_tanker_interact_phase` begins at 23 s, `mission_mutt_fortress_goto_phase` 88, `mission_mutt_tomb_find_elevator_phase` 111, `mission_mutt_tomb_enter_elevator_phase` 148, `mission_mutt_tomb_enter_chamber_phase` 171, `mission_mutt_tomb_boss_phase` 218, `mission_mutt_tomb_escape_phase` 326, `mission_mutt_tomb_end_phase` 382, `activity_complete` at about 382 s with 16 assist releases in that replay (the placeholder assist's own output; the first phase begins at 0 s)",
  members: 138,
  openValues: "- 10 s (four times): what completes the elevator interaction, the button, the pick-up of the axe and the start of the destruct. Open value, placeholder of ours.\n- 3 s: the wait before the activity completes. Open value, ours.\n- Which phase and objective each squad belongs to, that the pit and thunderdome squads belong to the fortress phase and the grouping and the steps are ours.\n",
  openList: "Open: everything about the order and the slices (the way to confirm it is a lab run); what completes the interaction, button, axe and destruct objectives; the conditions of every trigger; the bundles' own triggers; the region names of two slice sets.",
  notWritten: [
    "The dialogue and music sequences, the objectives' own incoming and completion lines beyond waiting on them.",
    "The phases' ghost links and monitors and volumes (the tanker destroy volume, the find-button and escape monitors).",
    "The ship's doors, terminals' holder, carry, receptacle and interact objects, the cable object; the fortress's cable object and three triggers; the tomb's doors, flare, urns, Siva objects, lights, console screen, escape audio, seven triggers and six objectives; the pit's alert trigger; the thunderdome's two spawn triggers.",
    "The squad groups (the rows list no children).",
    COMMON_NOT_WRITTEN,
  ],
};

export function readmesBatch10() {
  for (const m of [AGR, SACRIFICE, MOUNTAIN, WALLS, PLAGUE, COMPLETE, TOMB]) write(path.join(OUT, m.world, "README.md"), readme(m));
}

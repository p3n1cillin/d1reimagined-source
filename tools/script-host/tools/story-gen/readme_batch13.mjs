// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The READMEs of the thirteenth batch of story missions (The Archon-Slayer and Bad Blood).
// Neither has a live capture. The replay figures are the test's own output (offline, script seconds).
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

Offline results only: the replay below is a unit test (\`tools/script-host/test/story_batch13.test.mjs\`) on the content export, with no emulator, no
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
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch13.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
\`\`\`

The compile tests need only BullShcript; the replays skip, saying so, without \`D1_BUNDLES_DIR\`.
`;
}


const NIGHTCRAWLER = {
  world: "quest_nightcrawler",
  title: "The Archon-Slayer",
  activity: "222",
  spec: "nightcrawler.mjs",
  classes: "the objective classes, the dropship prefab class",
  encCount: "three",
  startNote: "The world has 13 slice sets (8 to 112, in steps of 8). The script starts in `wormway` (slice set 112), the region of the first phase row in the export (inferred); our world table starts the world in slice set 24 (`ps4/fixtures/56578/scripts/activities.txt`, activity 222: `start=24`, a stand-in of the generated table, not a finding), which is not served by any phase, and that start is **not changed** here. The script's first phase is therefore in a slice set other than the table's; with no capture, which slice set a party really starts in is not known and a lab run is the way to find out.",
  provenance: `**The phases** are the three type-60 rows (\`phase_wormway\`, \`phase_lowercitadel\`, \`phase_lowercitadel_end\`); the order is inferred from their names and the order of the export's rows. **The objectives** are \`turret_trigger_volume_objective\` and \`kill_thrall_generic_objective\` (wormway) and \`ledge_trigger_volume_objective\` and \`kill_captain_generic_objective\` (lowercitadel); each has an incoming and a completion line, and the two \`trigger_volume\` objectives have a volume and a player trigger of their own.

**The squads** are the three encounter bundles' of the two regions the phases play in: \`0x94725a35\` (wormway, slice set 112: ten squads and two dropship prefabs), \`0x651ac41f\` (the halls and the arena, slice set 40: 16 squads and eight player triggers) and \`0x49082d24\` (the deck and the captain's chamber, slice set 40: the captain's squads, two dropship prefabs and a skiff monitor). Which squad belongs to which step is inferred from the names: the wisdom and strength halls wait for the trigger of their name, as do the two dropship groups; the order inside a section (left and right before mid before the wizards, the deck before the chamber, the captain last) is ours.`,
  names: "The phase bundle is the world's own name (`quest_nightcrawler`: the FNV-1 of that name is the bundle's group id); no name was found for the three encounter bundles, so each is a file named for its group id. The regions `wormway` and `lowercitadel` are the FNV-1 names of the region hashes of slice sets 112 and 40; so are `hellmouth` (16), `strength` (88), `uppercitadel` (96) and `wisdom` (104), which no phase plays in.",
  bundles: [
    ["`quest_nightcrawler`", "`0xed15ff26`", "the phase rows (type 60), the four objectives, the dialogue and music sequences and the nav points (33 rows)"],
    ["`bundle_94725a35`", "`0x94725a35`", "slice set 112 (wormway): the wormway squads and two dropship prefabs (74 rows)"],
    ["`bundle_651ac41f`", "`0x651ac41f`", "slice set 40 (lowercitadel): the halls and the arena, 16 squads (103 rows)"],
    ["`bundle_49082d24`", "`0x49082d24`", "slice set 40 (lowercitadel): the deck and the captain's chamber (72 rows)"],
  ],
  regionCheck: "The region `wormway` equals the region hash of slice set 112 and `lowercitadel` that of slice set 40.",
  orderLabel: "the phase names and the order of the export's rows",
  phases: [
    ["1", "`phase_wormway`", "`wormway` (112, the start)", "`turret_trigger_volume_objective`, `kill_thrall_generic_objective`", "`bundle_94725a35`", "ready; the left and right squads while the party goes to the turret volume (inferred), then the mid squads, the wizards and the two dropships"],
    ["2", "`phase_lowercitadel`", "`lowercitadel` (40)", "`ledge_trigger_volume_objective`, `kill_captain_generic_objective`", "`bundle_651ac41f`, `bundle_49082d24`", "the wisdom and strength halls on their triggers (inferred) while the party goes to the ledge; then the arena, the deck and the captain's chamber, one after the other"],
    ["3", "`phase_lowercitadel_end`", "`lowercitadel`", "none", "none", "a 3 s wait (open value, ours); `set_activity_complete()` and the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: the first phase is in wormway and the other two in lowercitadel, the two regions whose slice sets serve the encounter bundles; the other eleven slice sets of the world have no phase.",
  replay: "`phase_lowercitadel` begins at 149 s, `phase_lowercitadel_end` 600, `activity_complete` at about 603 s with 39 assist releases in that replay (the placeholder assist's own output; the first phase begins at 0 s)",
  members: 78,
  openValues: "- 3 s: the pause before the end. Open value, ours.\n- The order of the squads, which trigger each hall waits for, that the halls run while the party goes to the ledge and that the arena, the deck and the captain's chamber follow one another are ours.\n",
  openList: "Open: everything about the order and the slices (the way to confirm it is a lab run); which slice set the party starts in (the world table's 24 is a stand-in); what the door object does; the conditions of every trigger and monitor.",
  notWritten: [
    "The other eleven slice sets' bundles (slice sets 8 to 104 except 40: most of the world's 357 squad rows, among them the hellmouth, strength, upper citadel and wisdom slice sets): no phase plays in them, so nothing says what places them. They are not part of these scripts.",
    "The mission's dialogue and music (`landing_dialog`, `lowercitadel_enter_dialog`, `mission_done_dialog`, `music_intro`, `music_outro`), the lower citadel's entry volume and location, the phase's ledge nav point and the two nav points of the objectives.",
    "The wormway door object, the squad groups, the enemy objectives, the ten dynamic objects, the loot monitor and filter, the strike front and bouncers triggers, the kill volumes, the firing areas and influencer sets, the dropships' paths, and the three prefab objectives, monitors and volumes.",
    COMMON_NOT_WRITTEN,
  ],
};

const WORD = {
  world: "mission_word",
  title: "Bad Blood",
  activity: "457",
  spec: "word.mjs",
  classes: "none: every objective of this world is a plain row of the phase bundle and the phase files carry the two helpers they use",
  encCount: "five",
  startNote: "The world has 25 slice sets (0 to 192, in steps of 8). The script starts in slice set 8 (region hash `0xD14405B8`, no name found), where the bundle of the start squads (`sq_word_start`, an `obj_start` objective) is served (inferred from the name of the first phase, `phase_foundry_start`); our world table starts the world in slice set 0 (`ps4/fixtures/56578/scripts/activities.txt`, activity 457: `start=0`, a stand-in of the generated table, not a finding), which holds a blast squad bundle no phase uses, and that start is **not changed** here. With no capture, which slice set a party really starts in is not known and a lab run is the way to find out.",
  provenance: `**The phases** are the six type-60 rows (\`phase_foundry_start\`, \`phase_tanker_key\`, \`phase_tanker_lock\`, \`phase_tanker_clues\`, \`phase_fortress_discovery\`, \`phase_fortress_end\`); the order is inferred from their names, from the dialogue sequences' names (boots, goto tanker, key, opening, clues, goto fortress) and from the order of the export's objective rows. **The objectives** are 13 plain \`player_objective\` rows (\`po_*\`: the row itself, with no sub-rows): one in the start phase, four in the key phase, one in the lock phase, two in the clues phase and five in the discovery phase.

**The squads** are the five encounter bundles' of the phases' regions: \`0x65551f79\` (the start: the ten \`sq_word_start\` squads, slice set 8), \`0xd1b72768\` (the key, slice set 136), \`0xead3eaca\` (the dock, slice set 136), \`0x6387377f\` (the clues, slice set 136) and \`0x7af7ed6c\` (the fortress, slice set 48). Which squad belongs to which step is inferred from the names: the key phase's squads from \`tanker\`, \`underdock\` and \`key_miniboss\`; the dock's from the three dock triggers (near, mid, back) and the front and back dropships; the clues' nine from the nine container doors; the fortress's from the objective names (defenses, surprise). The order inside a step is ours.`,
  names: "The phase bundle is the world's own name (`mission_word`: the FNV-1 of that name is the bundle's group id); no name was found for the five encounter bundles, so each is a file named for its group id. The regions `tanker` and `fortress` are the FNV-1 names of the region hashes of slice sets 136 and 48; the same holds for `bridge` (24), `refinery` (104), `ship` (120), `silo` (128), `tomb` (152), `hangar` (80) and `grotto` (64), which no phase plays in. No name was found for the region of slice set 8.",
  bundles: [
    ["`mission_word`", "`0x306305f0`", "the phase rows (type 60), the 13 objectives, the five lock sequences, the triggers, monitors, volumes and action points (79 rows)"],
    ["(`0x6830b9bc`)", "`0x6830b9bc`", "the dialogue sequences, the music and three triggers (27 rows); not written"],
    ["`bundle_65551f79`", "`0x65551f79`", "slice set 8: the start squads (21 rows)"],
    ["`bundle_d1b72768`", "`0xd1b72768`", "slice set 136 (tanker): the key, the underdock, the miniboss (108 rows)"],
    ["`bundle_ead3eaca`", "`0xead3eaca`", "slice set 136 (tanker): the dock, the locks (134 rows)"],
    ["`bundle_6387377f`", "`0x6387377f`", "slice set 136 (tanker): the containers and the clues (40 rows)"],
    ["`bundle_7af7ed6c`", "`0x7af7ed6c`", "slice set 48 (fortress): the fortress (81 rows)"],
  ],
  regionCheck: "The region `tanker` equals the region hash of slice set 136, `fortress` that of slice set 48 and `0xD14405B8` that of slice set 8.",
  orderLabel: "the phase names, the dialogue sequence names and the order of the export's objective rows",
  phases: [
    ["1", "`phase_foundry_start`", "`0xD14405B8` (8, the start)", "`po_start`", "`bundle_65551f79`", "ready; the ten start squads; done on the foundry-to-tanker trigger (inferred)"],
    ["2", "`phase_tanker_key`", "`tanker` (136)", "`po_start`, `po_key`, `po_key_miniboss`, `po_key_gather`", "`bundle_d1b72768`", "the tanker's squads and the skirmish trigger; the underdock; the miniboss and his posse; a 10 s open value for the key"],
    ["3", "`phase_tanker_lock`", "`tanker`", "`po_lock`", "`bundle_ead3eaca`", "the dock trigger; the dock's squads on its three triggers; the five locks created; done on the near-lock trigger (inferred)"],
    ["4", "`phase_tanker_clues`", "`tanker`", "`po_open`, `po_clues_collect`", "`bundle_6387377f`", "the near-crate trigger; the nine container squads"],
    ["5", "`phase_fortress_discovery`", "`tanker`", "`po_goto_fortress`, `po_discover`, `po_kill_defenses`, `po_surprise`, `po_info`", "`bundle_7af7ed6c`", "the fortress and lab triggers; the defenses and the miniboss; the dropship and the hive surprise; the intel and the hideout monitor"],
    ["6", "`phase_fortress_end`", "`fortress` (48)", "none", "none", "a 3 s wait (open value, ours); `set_activity_complete()` and the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: the start phase is in slice set 8, the key, lock, clues and discovery phases in tanker and the end in fortress (the discovery phase walks from the tanker to the fortress, so it is placed where it starts: inferred).",
  replay: "`phase_tanker_key` begins at 21 s, `phase_tanker_lock` 157, `phase_tanker_clues` 322, `phase_fortress_discovery` 364, `phase_fortress_end` 586, `activity_complete` at about 589 s with 30 assist releases in that replay (the placeholder assist's own output; the first phase begins at 0 s)",
  members: 126,
  openValues: "- 3 s: the pause before the end. Open value, ours.\n- 10 s: how long the gathering of the key holds its objective (what completes it is not in the rows). Open value, ours.\n- The order of the squads, which trigger each step waits for and what completes each objective are ours (inferred from the names).\n",
  openList: "Open: everything about the order and the slices (the way to confirm it is a lab run); which slice set the party starts in (the world table's 0 is a stand-in); what completes the gathering of the key; the conditions of every trigger and monitor.",
  notWritten: [
    "The other slice sets' bundles (the bridge, hangar, ship, silo, refinery, grotto, tomb and the others: most of the world's squad rows): no phase plays in them, so nothing says what places them. They are not part of these scripts.",
    "The dialogue bundle (`0x6830b9bc`: 19 dialogue sequences and the music) and the five lock sequences, the five lock triggers, monitors, volumes and action points, the navigation-point triggers and monitors, the tanker-skirmish volumes beside the one used, the tanker volume and the phase's other volumes and action points.",
    "The key loot, the miniboss's loot and location and action point, the clue loot, the container doors (devices) and their action points, the explosion sequence, the ghost scan, axe and lock-interact objects, the ghost test object and device, the teleport sequence, the seraph turret prefab (squad, hop-on, filter and objects), the siva tendrils and hop-on and filter, the lava volumes (`0xbee35321`), the intel's global and the enemy objectives.",
    "The squad groups, the firing areas and influencer sets, the dropship paths and the squad members' own rows.",
    COMMON_NOT_WRITTEN,
  ],
};

export function readmesBatch13() {
  for (const m of [NIGHTCRAWLER, WORD]) write(path.join(OUT, m.world, "README.md"), readme(m));
}

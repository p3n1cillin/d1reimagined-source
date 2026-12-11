// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The READMEs of the third batch of story missions (The Dark Within, The Warmind, The Last Array, The Dark Beyond). The replay
// figures are the test's own output (script seconds, synthetic).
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
\`tools/script-host/tools/strike-gen\`) and the way the earlier story missions were (#515, #519, #520); the generator is \`tools/script-host/tools/story-gen\` (\`${m.spec}\`).

Offline results only: the replay below is a unit test (\`tools/script-host/test/story_batch3.test.mjs\`) on the content export, with no emulator, no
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

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **capture** = one run of the live capture (Xbox 360, build 51539) of this same world:
its values are test targets, not constants, and no timing is taken from it (phase membership comes from row-name prefixes; type-60 phase rows, trigger firing and cinematic state are never on its wire); **ours** =
an arrangement we chose; **inferred** = a reading of ours with the way to confirm it; **open value** = a number that no row or source gives, a placeholder of ours.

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

${m.replay}. Most of it is assist waits where a player would be the real wait; the figures are the replay's own, not the mission's.
The test also checks that every declared member (${m.members} of them) is a row of its bundle with the row type of its native type, and that the objectives are announced in the order one run of the live capture shows.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (\`*_objective*.esu\`, \`*_goto*.esu\`). Open value, placeholder of ours.
- 30 s: how long a boss's \`is_alive()\` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
${m.openValues}
## Not observable (open)

Dialogue, music and cinematics (playback and state), trigger conditions and firing, counters, failure and retry, checkpoints and rewards are in neither the rows nor the capture.
${m.openList}
Everything the scripts do about them is ours and labelled so above.

## Not written

${LIST(m.notWritten)}

## Running it

\`\`\`sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch3.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
\`\`\`

The compile tests need only BullShcript; the replays skip, saying so, without \`D1_BUNDLES_DIR\`.
`;
}

const ROADS = [
  ["`bundle_51f665ba`", "`0x51f665ba`", "the road's tank and dropship tank, ambient squad prefabs (85 rows; no name found)"],
  ["`bundle_6071a5f0`", "`0x6071a5f0`", "the road's Fallen and Hive squads, the Hive sea squads (62 rows; no name found)"],
];

const DARK_WITHIN = {
  world: "act_cosmo_m1_dome_a",
  sources: "**One community source:** the basement flow (the keypad, the console and door positions, the basement squads and their timing) and the Ghost's dialogue starts follow Blam Network's restored 56578 mission scripts (Fukugen Daihon, read from a local checkout; see THIRD_PARTY.md), as values and order in our own words. Those timings come from one retail capture. Every other flow below is read from row names and is labelled ours or inferred.",
  title: "The Dark Within",
  activity: 168,
  spec: "dark_within.mjs",
  extraClass: "the basement interaction",
  encLayout: "| `es/act_cosmo_m1_dome_a/act_cosmo_m1_dome_a/*.es` | one file per encounter bundle (the named one by its name, the two road bundles `bundle_<group id>.es`) |\n",
  provenance: `**The start slice is \`capture\`: slice set 56** (\`delta_s\`), which matches the activity table's start (its private start, 8, is never seen in the capture; open).

**The slice sequence is \`capture\`:** one run of the live capture shows 56, 48, 64 (\`delta_s\`, \`delta_n\`, \`dome_a\`; 48 is a long travel). The objective order in that run is \`capture\`: \`obj_m1_o1a\` (announced in 56 and again on entering 64), \`obj_m1_o1b\`, \`obj_m1_o1c\`, then \`obj_m1_o2\` of the second phase, then the activity completes. Phase membership (row-name prefixes) gives \`phase00_dome_a\` and \`phase01_dome_a\`; \`phase_end\` is inferred last. Two trigger rows (\`obj_m1_o1a._player_trigger\`, \`obj_m1_o1c._player_trigger\`) and the monitor \`pm_dome_a\` are served on entering 64.

**The squads are the ones one run of the live capture serves, in the order it serves them.** The Hive bundle \`enc_dome_a_m1\` (once 64 is entered): the basement placement, the basement thrall and troopers, the door, the four scare squads, the second basement troopers, the upper front, back and wizard squads, then the rush squads. The tank and road bundles (\`0x51f665ba\`, \`0x6071a5f0\`) are served from the start until 64 is entered. Which objective each belongs to is ours. The basement's flow after the keypad is used follows the 56578 reference script's order and timing (keypad device position 0.4, then 1, then the thrall and troopers, then the door's device position 1, then the scare squads in three steps); nothing in the basement is placed or opened before the keypad is used. The sequence bundle \`0x8bd80dbe\` is not written.`,
  names: "The phase bundle is the world's own name; one encounter matched a name (`enc_dome_a_m1`, found by hashing `enc_<region>_<mission>` candidates against the export's group ids); the two road bundles hold no name found, so their scripts are files named for their group id.",
  bundles: [
    ["`act_cosmo_m1_dome_a`", "`0xff4a0c1a`", "the three phase rows (type 60), their objectives, triggers and volumes (36 rows)"],
    ["`enc_dome_a_m1`", "`0x41d61614`", "the dome's Hive: basement, scare, upper and rush squads, placement, door (128 rows)"],
    ...ROADS,
  ],
  regionCheck: "The regions `delta_n` 48, `delta_s` 56 and `dome_a` 64 each equal the region hash of that slice set, which is the check that a match is not a hash coincidence.",
  orderLabel: "`capture` except the last phase, which is inferred (above)",
  phases: [
    ["1", "`cosmo_m1_phase00_dome_a`", "`delta_s` (56, the start)", "o1a (goto), o1b (the basement), o1c (goto)", "road bundles, `enc_dome_a_m1`", "ready, the road squads; o1a at its trigger; the basement squads and placement for o1b; o1c at its trigger"],
    ["2", "`cosmo_m1_phase01_dome_a`", "`dome_a` (64)", "o2", "`enc_dome_a_m1`", "the upper and rush squads are placed; done 0.8 s after the Hive wizard appears and dies (the original mission script's flow and value)"],
    ["3", "`cosmo_m1_phase_end`", "`dome_a` (64)", "none (inferred)", "none", "a player is in the trigger volume on the upper floor's far side (`pt_upper_rush02_spawn`), 1.7 s (from the original mission script), then `set_activity_complete()` and the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: the first phase plays in the start slice (56), the later two in `dome_a` (64), the slice their names carry; slice 48 is passed through and has no phase of its own.",
  replay: "`cosmo_m1_phase00_dome_a` begins at 0 s, `cosmo_m1_phase01_dome_a` 68, `cosmo_m1_phase_end` 155, `activity_complete` at about 158 s with 10 assists",
  members: 46,
  openValues: "- 0.8 s (after the wizard's death, `cosmo_m1_phase01_dome_a`) and 1.7 s (after that trigger, `cosmo_m1_phase_end`): from the original mission script, not open values.\n- Which squads each objective counts, and where and when each is placed, are ours (one run of the live capture serves them and says no more).\n",
  openList: "Open: the activity table's private start (8, never seen); what completes `obj_m1_o1b` (the placement's use is ours); whether the original's ending stops (three lines and music cues) are needed here (not written); the `phase_end` row's place (inferred last); the sequences.",
  notWritten: [
    "The mission's dialogue and music sequences (the sequence bundle `0x8bd80dbe`) and the objectives' own incoming and completion lines beyond waiting on them.",
    "The `ap_o2_fallback` action point, the volume `tv_obj_m1_o2` and the objectives' phase-side objects and nav points.",
    "The first scare squad and the tier-2 squads of the Hive bundle, its spawn triggers and monitors, squad groups and firing areas; the ambient squad prefabs (`amb_smpl_*`) and the skiff passenger of the tank bundle; the fourth sea cave squad, the exploratory squad, the shore door device and the small cave ambient of the road bundle.",
    "The other slice bundles (patrols, chests, events, ambient squads of the world).",
    "Checkpoints and rewards: not in the rows.",
  ],
};

const WARMIND = {
  world: "act_cosmo_m2_dome_c",
  sources: "**One community source:** the basement door's opening (device position 1, 1.3 s after the pipe room's first pair is dead; ours waits for both squads, the reference for the second alone) and the first console's device position 1 (13.3 s after the last wave is dead) follow Blam Network's restored 56578 mission scripts (Fukugen Daihon, read from a local checkout; see THIRD_PARTY.md), as values, order and timing in our own words. Every other flow below is read from row names and is labelled ours or inferred.",
  title: "The Warmind",
  activity: 170,
  spec: "warmind.mjs",
  extraClass: "the o1, o3a and o4b interactions",
  encLayout: "| `es/act_cosmo_m2_dome_c/act_cosmo_m2_dome_c/*.es` | one file per encounter bundle (the named one by its name, the others `bundle_<group id>.es`) |\n",
  provenance: `**The start slice is \`capture\`: slice set 56** (\`delta_s\`), which matches the activity table's start.

**The slice sequence is \`capture\`:** one run of the live capture shows 56, 48, 88, 72 (\`delta_s\`, \`delta_n\`, \`dry_sea\`, \`dome_c\`). The objective order in that run is \`capture\`: \`obj_m2_o1\` (56), \`obj_m2_o2a\` and \`obj_m2_o2b\` (each active in 48 then 88), \`obj_m2_o3\` (88, announced again after 72), \`obj_m2_o4a\`, \`obj_m2_o4b\`, then the activity completes. Phase membership (row-name prefixes) gives, in that order, \`phase00_delta_n\`, \`phase01_dry_sea\`, \`phase02_dome_c\`, \`phase03_dome_c\`, \`phase04_dome_c\`. The trigger \`obj_m2_o2a._player_trigger\` and the monitor \`pm_dry_sea\` are served on entering 88, the monitor \`pm_delta_n\` on entering 48.

**The squads are the ones one run of the live capture serves, in the order it serves them.** The dome bundle \`enc_dome_c_m2\` (once 72 is entered): the first placement, the pipe room squads and the basement door (created open 1.3 s after both of the first pair are dead; the 56578 reference script's timing, which waits for one of the two), the reinforcement, the guards with the early wave squads, the later guards, then the three waves (the first with \`obj_m2_o4a\`) and the second placement (with \`obj_m2_o4b\`); the first placement's console goes to device position 1 13.3 s after the last wave is dead (the 56578 reference script's timing). The tank and road bundles are served from the start until 72 is entered. The dry sea objects of \`0x96268dc5\` (the two antenna cages) are served by an area host and are in this world's export, so the script creates them as \`obj_m2_o2b\` starts (ours). Which objective each squad belongs to is ours. The sequence bundle \`0x82945a01\` is not written.`,
  names: "The phase bundle is the world's own name; one encounter matched a name (`enc_dome_c_m2`, found by hashing `enc_<region>_<mission>` candidates against the export's group ids); the road and dry sea bundles hold no name found, so their scripts are files named for their group id.",
  bundles: [
    ["`act_cosmo_m2_dome_c`", "`0x79d97fdd`", "the five phase rows (type 60), their objectives, triggers and volumes (59 rows)"],
    ["`enc_dome_c_m2`", "`0x85639451`", "the dome's Fallen: pipe room, guards, waves, two placements (166 rows)"],
    ...ROADS,
    ["`bundle_a2f66e1a`", "`0xa2f66e1a`", "a shared public bundle (the public Earth activities listed in `bubbles.tsv`): the vehicle grid placement `obj_placement_m2_o1` (no name found)"],
    ["`bundle_96268dc5`", "`0x96268dc5`", "the dry sea: antenna cages, the o2b placement (169 rows; no name found)"],
  ],
  regionCheck: "The regions `delta_n` 48, `delta_s` 56, `dome_c` 72 and `dry_sea` 88 each equal the region hash of that slice set, which is the check that a match is not a hash coincidence.",
  orderLabel: "`capture`",
  phases: [
    ["1", "`cosmo_m2_phase00_delta_n`", "`delta_s` (56, the start)", "o1", "`bundle_a2f66e1a`, road bundles", "ready, the vehicle grid armed (inferred: the original mission script declares the placement but does not arm it), the road squads, done once a player has used the grid or is in `pm_delta_n`, whichever comes first (the area fallback is ours, kept so the mission cannot stall while the grid prompt is unverified in game)"],
    ["2", "`cosmo_m2_phase01_dry_sea`", "`dry_sea` (88)", "o2a (goto), o2b", "`bundle_96268dc5`", "o2a at its trigger; the antenna cages created, then a wait (open value: ours) for o2b"],
    ["3", "`cosmo_m2_phase02_dome_c`", "`dome_c` (72)", "o3", "`enc_dome_c_m2`", "the placement armed and the pipe room and guards placed; done once the placement is used (ours)"],
    ["4", "`cosmo_m2_phase03_dome_c`", "`dome_c` (72)", "o4a", "`enc_dome_c_m2`", "the three waves, done once they are dead (ours)"],
    ["5", "`cosmo_m2_phase04_dome_c`", "`dome_c` (72)", "o4b", "`enc_dome_c_m2`", "the second placement, then a 3 s wait (open value: ours), `set_activity_complete()` and the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: the first phase plays in the start slice (56), the dry sea phase in `dry_sea` (88) and the later three in `dome_c` (72), the slices their names carry; slice 48 is passed through and has no phase of its own.",
  replay: "`cosmo_m2_phase00_delta_n` begins at 0 s, `cosmo_m2_phase01_dry_sea` 23, `cosmo_m2_phase02_dome_c` 58, `cosmo_m2_phase03_dome_c` 80, `cosmo_m2_phase04_dome_c` 146, `activity_complete` at about 173 s with 12 assists",
  members: 64,
  openValues: "- 10 s: how long `obj_m2_o2b` waits (`cosmo_m2_phase01_dry_sea`): nothing in the rows or the capture says what completes it. Open value, placeholder of ours.\n- 3 s: the wait before the activity completes (`cosmo_m2_phase04_dome_c`). Open value, ours.\n- Which squads each objective counts, and where and when each is placed, are ours (one run of the live capture serves them and says no more).\n",
  openList: "Open: what completes `obj_m2_o1`, `obj_m2_o2b`, `obj_m2_o3` and `obj_m2_o4a/b` beyond our readings; how the capture's early wave 2 squads map to the rows (the tier-2 rows are only a and b); the o2b placement objects.",
  notWritten: [
    "The mission's dialogue and music sequences (the sequence bundle `0x82945a01`) and the objectives' own incoming and completion lines beyond waiting on them.",
    "The phase volumes `tv_obj_m2_o2b`, `tv_obj_m2_04a`, `tv_obj_m2_04b`, the action point `ap_m2_o4a`, the o2b placement objects (`obj_m2_o2b._objects`, `obj_m2_o2b_placement`) and the objectives' phase-side objects and nav points.",
    "The other tier-2 squads, the stairs ambush squad, the spawn monitors and triggers, the wave announce sequence and the firing areas of the dome bundle; the ambient squad prefabs of the tank bundle; the fourth sea cave squad and exploratory squad of the road bundle.",
    "The other slice bundles (patrols, chests, events, ambient squads of the world).",
    "Checkpoints and rewards: not in the rows.",
  ],
};

const LAST_ARRAY = {
  world: "act_cosmo_m4_dome_c",
  sources: "**One community source:** the gate and the auto door opening (device position 1; ours: both at the mission's start, the reference does it at startup), the satellite objects (a01 set to 1 when the terminal appears, the reference first holds it at 0; a02 at 0, then 1 three seconds later) and the console's device position 0.28 follow Blam Network's restored 56578 mission scripts (Fukugen Daihon, read from a local checkout; see THIRD_PARTY.md), as values, order and timing in our own words; the console's flicker is not written. Every other flow below is read from row names and is labelled ours or inferred.",
  title: "The Last Array",
  activity: 172,
  spec: "last_array.mjs",
  extraClass: "the o2 and finish interactions",
  encLayout: "| `es/act_cosmo_m4_dome_c/act_cosmo_m4_dome_c/enc_*.es` | one file per encounter bundle, named for its bundle |\n",
  provenance: `**The start slice is \`capture\`: slice set 48** (\`delta_n\`), which matches the activity table's start.

**The slice sequence is \`capture\`:** one run of the live capture shows 48, 64, 72 (\`delta_n\`, \`dome_a\`, \`dome_c\`). The objective order in that run is \`capture\`: \`obj_m4_o1a\` (48), \`obj_m4_o1b\`, \`obj_m4_o2\` (announced again at 72), \`obj_m4_o3a\`, \`obj_m4_finish\`, then the activity completes. Phase membership (row-name prefixes) gives, in that order, \`phase00_array\`, \`phase01_dome_c\`, \`phase02_dome_c\` and \`phase_end\`. **\`obj_m4_o3b\` is never seen and is not scripted as reached (open).** The trigger \`obj_m4_o1a._player_trigger\` and the monitor \`pm_array\` are served; the finish trigger and the monitors \`pm_assault_start\` and \`pm_trigger_volume\` on entering 72; the loot row of \`obj_m4_o1b\` is also served.

**The squads are the ones one run of the live capture serves, in the order it serves them.** The upper level \`enc_dome_a_m4\` (on entering 64): the Hive and Fallen upper squads. The control level \`enc_dome_c_m4\` (once 72 is entered): the corridor squads, the landing, flank and raised squads, the control entrance, the control ambush, then the placement and the satellite objects with \`obj_m4_o3a\`, and the Hive assault in three groups. Which objective each belongs to is ours. The sequence bundle \`0xf9e600a7\` is not written.`,
  names: "The phase bundle is the world's own name; both encounters matched a name (`enc_dome_a_m4`, `enc_dome_c_m4`, found by hashing `enc_<region>_<mission>` candidates against the export's group ids).",
  bundles: [
    ["`act_cosmo_m4_dome_c`", "`0xead551eb`", "the four phase rows (type 60), their objectives, triggers and volumes (51 rows)"],
    ["`enc_dome_a_m4`", "`0x41d61611`", "the dome's upper level: Hive and Fallen squads, a door, two monitors (42 rows)"],
    ["`enc_dome_c_m4`", "`0x85639457`", "the control level: Fallen corridors, control, the Hive assault, two placements (210 rows)"],
  ],
  regionCheck: "The regions `array` 0, `delta_n` 48, `dome_a` 64 and `dome_c` 72 each equal the region hash of that slice set, which is the check that a match is not a hash coincidence (`array` is never seen in the capture).",
  orderLabel: "`capture`",
  phases: [
    ["1", "`cosmo_m4_phase00_array`", "`delta_n` (48, the start)", "o1a (goto), o1b", "`enc_dome_a_m4`", "ready, o1a at its trigger bound to the `array` location; the upper squads for o1b, done once dead (ours)"],
    ["2", "`cosmo_m4_phase01_dome_c`", "`dome_c` (72)", "o2", "`enc_dome_c_m4`", "the corridor, landing, control squads, then the o2 placement used (ours)"],
    ["3", "`cosmo_m4_phase02_dome_c`", "`dome_c` (72)", "o3a (o3b not scripted)", "`enc_dome_c_m4`", "the satellite objects and the three assault groups, done once the third is dead (ours)"],
    ["4", "`cosmo_m4_phase_end`", "`dome_c` (72)", "finish (goto)", "`enc_dome_c_m4`", "the finish placement, the finish at its trigger, a 3 s wait (open value: ours), `set_activity_complete()` and the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: the first phase plays in the start slice (48), the later three in `dome_c` (72), the slice their names carry; slice 64 is passed through with the first phase's second objective and has no phase of its own.",
  replay: "`cosmo_m4_phase00_array` begins at 0 s, `cosmo_m4_phase01_dome_c` 46, `cosmo_m4_phase02_dome_c` 154, `cosmo_m4_phase_end` 220, `activity_complete` at about 246 s with 11 assists",
  members: 66,
  openValues: "- 3 s: the wait before the activity completes (`cosmo_m4_phase_end`). Open value, ours.\n- Which squads each objective counts, and where and when each is placed, are ours (one run of the live capture serves them and says no more).\n",
  openList: "Open: `obj_m4_o3b` (never seen, not scripted as reached); what completes `obj_m4_o1b`, `obj_m4_o2` and `obj_m4_o3a` beyond our readings; the loot of `obj_m4_o1b`; the sequences.",
  notWritten: [
    "The mission's dialogue and music sequences (the sequence bundle `0xf9e600a7`) and the objectives' own incoming and completion lines beyond waiting on them.",
    "`obj_m4_o3b`, the loot and squad rows of `obj_m4_o1b`, the volumes `tv_obj_m4_o1b` and `tv_assault_start`, the action point `ap_mission05b`, and the objectives' phase-side objects and nav points.",
    "The monitors of the upper level; the other thrall elements, troopers, heavies, second landing and `sq_ds_*` squads, the sniper squad, the spawn monitors, the wave announce sequence and action points of the control level.",
    "The other slice bundles (patrols, chests, events, ambient squads of the world).",
    "Checkpoints and rewards: not in the rows.",
  ],
};

const DARK_BEYOND = {
  world: "act_moon_m1_launchtubes",
  title: "The Dark Beyond",
  activity: 174,
  spec: "dark_beyond.mjs",
  extraClass: "the cutscene, the button interactions",
  encLayout: "| `es/act_moon_m1_launchtubes/act_moon_m1_launchtubes/bundle_*.es` | one file per encounter bundle, named for its group id (no name found) |\n",
  provenance: `**The start slice is \`capture\`: slice 9** (\`accelerator\`; slices 8 and 9 share one region hash), which matches the activity table's start; the private start, 8, is seen afterwards.

**The slice sequence is \`capture\`:** one run of the live capture shows 9, 8, 48, 24, 25, 24 (\`accelerator\`, \`accelerator\`, \`moonbase\`, \`launchtubes\`, \`launchtubes\`, \`launchtubes\`). All 11 objectives are seen, in this order: \`pf_gen_obj_explore\`, \`pf_objective_button_a\`, \`pf_gen_obj_defend\`, \`pf_obj_moonbase_m1_terminal\` (slice 8 until 48), \`pf_objective_goto\`, \`pf_gen_obj_find_guardian\`, \`pf_objective_button_false\`, \`pf_gen_obj_kill_all\`, \`pf_trigger_ghost\`, \`pf_objective_kill\`, \`pf_objective_button_ghost\`, then the activity completes. Phase membership (row-name prefixes) gives the phase order \`phase_1_accelerator\`, \`phase_moonbase\`, \`phase_goto_launchtubes\`, \`phase_3_launchtubes\`, \`phase_door_launchtubes\`, \`phase_5_launchtubes\`, \`phase_launchtubes_complete\`.

**Two phases are inferred.** \`phase_intro_cin\` (the cinematic \`pf_cine_109_mnr\`) is placed first and \`phase_4_launchtubes\` (the cinematic \`pf_cine_110_mst\`) between the door and the fifth phase: neither has an objective and cinematic playback is never on the wire.

**The squads are the ones one run of the live capture serves.** The accelerator bundle (\`0x2495f541\`) is active in slice 8; the launch tubes bundle (\`0x43f9e8c0\`) wakes on entering 25, its gate squads around \`pf_gen_obj_kill_all\` and its court squads later. Which objective the rest belong to is ours. The sequence and audio bundles are not written.`,
  names: "The phase bundle is the world's own name (`act_moon_m1_launchtubes`); the two encounters hold no name found (the candidates tried did not hit), so each is a file named for its group id.",
  bundles: [
    ["`act_moon_m1_launchtubes`", "`0x7029bd3d`", "the nine phase rows (type 60), their objectives, triggers, volumes and the two cinematics (106 rows)"],
    ["`bundle_2495f541`", "`0x2495f541`", "the accelerator: interior, drop, north, east and pike squads, two placements (202 rows; no name found)"],
    ["`bundle_43f9e8c0`", "`0x43f9e8c0`", "the launch tubes: helipad, gate, court, tube and end squads, the gate objects (194 rows; no name found)"],
  ],
  regionCheck: "The regions `accelerator` (8 and 9), `launchtubes` (24 and 25) and `moonbase` 48 each equal the region hash of that slice set.",
  orderLabel: "`capture` except the two cinematic phases, which are inferred (above)",
  phases: [
    ["1", "`phase_intro_cin`", "`accelerator` (9, the start)", "none (inferred)", "none", "ready, then the introduction cinematic until it is done"],
    ["2", "`phase_1_accelerator`", "`accelerator`", "explore, button_a, defend", "`bundle_2495f541`", "the interior squads; the button used; the drop, north, east and pike squads, each done once dead or used (ours)"],
    ["3", "`phase_moonbase`", "`accelerator`", "moonbase terminal", "none", "a 10 s wait (open value: ours)"],
    ["4", "`phase_goto_launchtubes`", "`moonbase` (48)", "goto", "none", "the goto at its trigger bound to the `launchtubes` location"],
    ["5", "`phase_3_launchtubes`", "`launchtubes`", "find_guardian, button_false", "`bundle_43f9e8c0`", "the helipad squads, `pt_guardian_down` (inferred), then the button used"],
    ["6", "`phase_door_launchtubes`", "`launchtubes`", "kill_all", "`bundle_43f9e8c0`", "the gate objects and squads, done once the squads are dead (ours)"],
    ["7", "`phase_4_launchtubes`", "`launchtubes`", "none (inferred)", "none", "the cinematic until it is done"],
    ["8", "`phase_5_launchtubes`", "`launchtubes`", "trigger_ghost, kill", "`bundle_43f9e8c0`", "the ghost trigger (inferred), then the court, tube and end squads dead (ours)"],
    ["9", "`phase_launchtubes_complete`", "`launchtubes`", "button_ghost", "none", "the button used, a 3 s wait (open value: ours), `set_activity_complete()` and the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: a phase's region is the slice its first objective is active in (the terminal objective is active in 8 until 48 is entered); the introduction, accelerator and terminal phases are in `accelerator`, the walk in `moonbase`, the rest in `launchtubes`.",
  replay: "`phase_intro_cin` begins at 0 s, `phase_1_accelerator` 21, `phase_moonbase` 133, `phase_goto_launchtubes` 145, `phase_3_launchtubes` 169, `phase_door_launchtubes` 215, `phase_4_launchtubes` 239, `phase_5_launchtubes` 260, `phase_launchtubes_complete` 345, `activity_complete` at about 370 s with 17 assists",
  members: 102,
  openValues: "- 10 s: how long the moonbase terminal objective waits (`phase_moonbase`): nothing in the rows or the capture says what completes it. Open value, placeholder of ours.\n- 3 s: the wait before the activity completes (`phase_launchtubes_complete`). Open value, ours.\n- Which squads each objective counts, and where and when each is placed, are ours (one run of the live capture serves them and says no more).\n",
  openList: "Open: the two cinematic phases' places; what completes the terminal objective and each button; what `pt_guardian_down`, `pt_wizard` and the trigger groups gate; the wizard spawn; the sequences.",
  notWritten: [
    "The mission's dialogue and music sequences, the cinematics' contents and the objectives' own incoming and completion lines beyond waiting on them.",
    "The phases' trigger groups and volumes (`tg_m1_accel_combat`, `tg_moon_m1_door_so`, `tg_moon_m1_climax_so` and their volumes), the music triggers, `tv_obj_defend`, `tv_loot`, the wizard trigger's use, the action points and the objectives' phase-side objects and squads.",
    "The other drop squads, dropships, patrol objectives, audio sequences and kill volumes of the accelerator bundle; the exit gates, the spawn performance and prefabs, the friendly objective and the triggers of the launch tubes bundle.",
    "The other slice bundles (patrols, chests, events, ambient squads of the world).",
    "Checkpoints and rewards: not in the rows.",
  ],
};

export function readmesBatch3() {
  for (const m of [DARK_WITHIN, WARMIND, LAST_ARRAY, DARK_BEYOND]) write(path.join(OUT, m.world, "README.md"), readme(m));
}

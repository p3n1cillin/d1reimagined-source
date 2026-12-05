// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The READMEs of the seventh batch of story missions (A Kell Rising, Queen's Ransom, Cayde's Stash, Lost to Light).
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
\`tools/script-host/tools/strike-gen\`) and the way the other story missions were (#515, #519, #524); the generator is \`tools/script-host/tools/story-gen\` (\`${m.spec}\`).

Offline results only: the replay below is a unit test (\`tools/script-host/test/story_batch7.test.mjs\`) on the content export, with no emulator, no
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

**No community source was consulted.** Every flow below is read from row names and is labelled ours or inferred.

## Bundle names

Every group id of the export is the FNV-1 of a file name. ${m.names}

${TABLE(["Bundle", "Group id", "What it holds"], m.bundles)}
${m.regionCheck}

## Phases and objectives

Order is ${m.orderLabel}. The objectives of a phase are listed in the order one run of the live capture shows them.

${TABLE(["#", "Phase row", "Region (slice set)", "Objectives (row group)", "Encounter", "The phase"], m.phases)}
${m.regionNote}

## Offline replay against the content export (synthetic, the offline replay's assist release (20 s, ours, a test value); script seconds)

${m.replay}. Most of it is assist waits where a player would be the real wait. This is a unit test on the content export, not a play.
The test also checks that every declared member (${m.members} of them) is a row of its bundle with the row type of its native type, that the phases begin once each in the order above, that the start region holds the start slice, and that the objectives are announced in the order one run of the live capture shows.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (\`*_objective*.esu\`, \`*_goto*.esu\`). Open value, placeholder of ours.
- 30 s: how long a boss's \`is_alive()\` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
${m.openValues}
## Not observable (open)

Sequences, music and cinematic playback, trigger conditions, what causes a transition, counters, the objectives one run of the live capture never shows, failure and retry, checkpoints and rewards are in neither the rows nor the capture.
${m.openList}
A section that waits on an in-game trigger whose condition is inferred from its row name would stall the mission in game if that trigger never fires (open). Everything the scripts do about them is ours and labelled so above.

## Not written

${LIST(m.notWritten)}

## Running it

\`\`\`sh
cd tools/script-host
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch7.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
\`\`\`

The compile tests need only BullShcript; the replays skip, saying so, without \`D1_BUNDLES_DIR\`.
`;
}

const KELL = {
  world: "mission_pursuit",
  title: "A Kell Rising",
  activity: 214,
  spec: "pursuit.mjs",
  extraClass: "no other class",
  encLayout: "| `es/mission_pursuit/mission_pursuit/bundle_*.es` | one file per encounter bundle, named for its group id (no name found for any) |\n",
  provenance: `**The start slice is \`capture\`: slice set 8** (\`baby_dock\`), which matches the fixture.

**The slice sequence is \`capture\`:** one run of the live capture shows 8, 48, 184 (\`baby_dock\` is slice set 8, \`dock\` 48 and \`thieves_den\` 184). The objective order in that run is \`capture\`: the pike goto, the pool goto and the kill-tank objective in 8; the Skolas goto in 8 and then 48; damage Skolas, the summit goto and kill summit in 48; the ledge goto in 48 and then 184; the mesa and pit kills in 184; then the activity completes. The type-60 order of the phase rows in that run is \`capture\` for four of them (baby dock, dock, thieves den, thieves den boss); the fifth (\`phase_thieves_den_end\`) is **inferred** last.

**Overlapping objectives run one after the other here.** That run shows the mesa and pit kill objectives both active and both staying active until the activity completes, the mesa first. The script runs the mesa objective, then the pit objective, in that order (**ours**; the overlap is not written). In that run the pit's squads change before the mesa's, and the script places the mesa's first because it follows the objective order: which squads each objective counts is ours (open).

**The squads are the ones one run of the live capture shows change; which phase and objective each belongs to is ours.** The baby dock's squads (the pool skiff, the first-wave Dreg pairs, the second-wave Shank pairs, the deck servitor and the deck Shanks) in the kill-tank objective; the cliff's squads, served on the entry to 48, in the order that run shows them, split by us over the damage-Skolas and kill-summit objectives, with the laser web objects created for the last; the den's ledge squads, then the pit's three waves and the mesa's squads. The spider tank, the tunnel Dregs, the third pool wave, the Shank snipers of the cliff and the summit squads never change in that run and are not written.

**Trigger rows are \`row\`; what each gates is inferred.** The five objective triggers (pike, pool, Skolas, summit, ledge) are the goto objectives' own and end their objectives; the cliff's exploder and skiff triggers and the den's intro-spawn, ledge and Skolas-flee triggers are declared and the script waits on them where their names say what they place (inferred; trigger firing is never on the wire).`,
  names: "The phase bundle is the world's own name (`mission_pursuit`); no name was found for the three encounter bundles of the visited slices, so each is a file named for its group id. The phase bundle also holds the mission's dialogue and music sequences (not written); the bundles of the slices that run never visits are not used.",
  bundles: [
    ["`mission_pursuit`", "`0x77151182`", "the five phase rows (type 60), their objectives, triggers, volumes and the dialogue and music sequences (97 rows)"],
    ["`bundle_6d57825c`", "`0x6d57825c`", "the baby dock: the pool, deck and tunnel squads, the spider tank, the firing areas (83 rows)"],
    ["`bundle_53a9d3d7`", "`0x53a9d3d7`", "the cliff: the flat and cliff squads, the summit squads, the laser web objects, Skolas's flee performance (88 rows)"],
    ["`bundle_a4930efa`", "`0xa4930efa`", "the thieves' den: Skolas's squad, the ledge, mesa and pit squads and triggers (76 rows)"],
  ],
  regionCheck: "The regions `baby_dock` 8, `dock` 48 and `thieves_den` 184 each equal the region hash of that slice set.",
  orderLabel: "`capture` except the last phase, which is inferred (above)",
  phases: [
    ["1", "`phase_baby_dock_main`", "`baby_dock` (8, the start)", "pike (goto), pool (goto), kill the tank", "`bundle_6d57825c`", "ready; the two triggers; the seven squad steps, each done once dead (ours)"],
    ["2", "`phase_dock_main`", "`baby_dock` (8, then 48)", "Skolas (goto), damage Skolas, summit (goto), kill summit", "`bundle_53a9d3d7`", "the flat Dregs; the cliff squads behind two triggers; the last Dregs and the laser web objects"],
    ["3", "`phase_thieves_den_main`", "`dock` (48, then 184)", "ledge (goto)", "`bundle_a4930efa`", "the ledge squads behind the intro-spawn trigger; the ledge and Skolas-flee triggers"],
    ["4", "`phase_thieves_den_boss`", "`thieves_den` (184)", "kill the mesa, kill the pit (sequential here)", "`bundle_a4930efa`", "the mesa squads, then the pit's three waves, each done once dead (ours)"],
    ["5", "`phase_thieves_den_end`", "`thieves_den` (184)", "none", "none", "`set_activity_complete()` after a short wait (open value), the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: a phase's region is the slice its first objective is served in in that run.",
  replay: "`phase_dock_main` begins at 194 s, `phase_thieves_den_main` 368, `phase_thieves_den_boss` 471, `phase_thieves_den_end` 557, `activity_complete` at 560 s with 26 assists (the first phase begins at 0 s)",
  members: 109,
  openValues: "- 3 s: the wait before the activity completes. Open value, ours.\n- Which squads each objective counts, that the objective steps are sequential, and what damages Skolas are ours.\n",
  openList: "Open: what the kill-tank objective counts (the tank squad never changes in that run); what damages Skolas; the summit squads; the conditions of every trigger; the cinematics; the order of the overlapping mesa and pit objectives against their squads; the last phase.",
  notWritten: [
    "The dialogue and music sequences and the objectives' own incoming and completion lines beyond waiting on them.",
    "The phase bundle's block, tank, cove, baby-exit, dock-exit, Skolas-ambush, music-cue and second-reveal volumes (no phase prefix), the nav points and the dock's fallen door object.",
    "The baby dock's tunnel Dregs, spider tank and third pool wave; the skiff's entry and exit points; the cliff's Shank snipers, summit Vandals and captain, teleport point, kill volumes and dock monitor; the den's skiff entry and exit points and pit announce audio.",
    "Skolas's flee performance (declared, not driven), his squads in the cliff bundle and the cliff bundle's flee trigger.",
    "The firing areas and the squad groups (the rows list no children).",
    COMMON_NOT_WRITTEN,
  ],
};

const QUEEN = {
  world: "mission_traitor",
  title: "Queen's Ransom",
  activity: 218,
  spec: "traitor.mjs",
  extraClass: "no other class",
  encLayout: "| `es/mission_traitor/mission_traitor/bundle_*.es` | one file per encounter bundle, named for its group id (no name found for either) |\n",
  provenance: `**The start slice is \`capture\`: slice set 224** (\`warp_ruins\`), which matches the fixture. Slices 224 and 32 are served by public hosts; their content is not part of the mission script.

**The slice sequence is \`capture\`:** one run of the live capture shows 224, 32, 96, 192 (\`warp_ruins\` is slice set 224, \`lower_tower\` 96 and \`tower\` 192; \`complex\` is slice set 32, which is public too and not used). The objective order in that run is \`capture\`: enter the lower tower in 224; eliminate the vanguard and then the tower elevator in 96 (the activation order differs from the rows' index order, which the script follows from that run); ascend the tower in 96 and then 192; cross the chasm, find the boss and kill the boss in 192; then the activity completes. The type-60 order of the phase rows in that run is \`capture\` for five of them (lower tower main, elevator, cross, find, kill); the sixth (\`phase_tower_outro\`) is **inferred** last.

**The squads are the ones one run of the live capture shows change; which phase and objective each belongs to is ours.** The lower tower's squads, served on the entry to 96, in the order that run shows them (one Vex squad; the Fallen sniper and reinforcements, a second Vex squad and the cloud squad; the major Vandal blade squad); the tower's squads, served on the entry to 192, in the order that run shows them, split by us over the chasm, find-boss and kill-boss objectives by their names. The bundle served on the entry to 192 that holds only blocks and a volume (\`0x4c527387\`) is not written.

**Trigger rows are \`row\`; what each gates is inferred.** The goto objectives' triggers end their objectives (inferred from the names). The tower bundle's skiff and spawn triggers, the phase monitors and the music-cue trigger (no phase prefix) are declared; what they gate is not observed.`,
  names: "The phase bundle is the world's own name (`mission_traitor`); no name was found for the two script bundles of the visited slices, so each is a file named for its group id. The phase bundle also holds the mission's dialogue and music sequences (not written).",
  bundles: [
    ["`mission_traitor`", "`0x532e5a33`", "the six phase rows (type 60), their objectives, triggers, volumes and the dialogue and music sequences (86 rows)"],
    ["`bundle_253d3c66`", "`0x253d3c66`", "the lower tower: the Vex and Fallen squads, the cloud squad, the elevator object, the gravity lift shield (76 rows)"],
    ["`bundle_8a595800`", "`0x8a595800`", "the tower: the chasm, boss, adds, Shank and captain squads, the skiffs, the warp gate prefabs, the triggers (180 rows)"],
  ],
  regionCheck: "The regions `warp_ruins` 224, `lower_tower` 96 and `tower` 192 each equal the region hash of that slice set.",
  orderLabel: "`capture` except the last phase, which is inferred (above)",
  phases: [
    ["1", "`phase_lower_tower_main`", "`warp_ruins` (224, the start)", "enter the lower tower (goto)", "none", "ready; the objective's trigger; a location, a monitor and the music-cue trigger declared"],
    ["2", "`phase_lower_tower_elevator`", "`lower_tower` (96)", "eliminate the vanguard, then the tower elevator", "`bundle_253d3c66`", "the Vex and Fallen squads, then the Vex and cloud squads, each done once dead (ours)"],
    ["3", "`phase_tower_cross`", "`lower_tower` (96, then 192)", "ascend the tower (goto), cross the chasm (goto)", "`bundle_253d3c66`, `bundle_8a595800`", "the major Vandal squad; the chasm squads; the two triggers"],
    ["4", "`phase_tower_find`", "`tower` (192)", "find the boss (goto)", "`bundle_8a595800`", "the boss and end cloud squads; the trigger"],
    ["5", "`phase_tower_kill`", "`tower` (192)", "kill the boss", "`bundle_8a595800`", "seven squad steps, each done once dead (ours), then the boss squad"],
    ["6", "`phase_tower_outro`", "`tower` (192)", "none", "none", "`set_activity_complete()` after a short wait (open value), the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: a phase's region is the slice its first objective is served in in that run.",
  replay: "`phase_lower_tower_elevator` begins at 23 s, `phase_tower_cross` 70, `phase_tower_find` 116, `phase_tower_kill` 140, `phase_tower_outro` 309, `activity_complete` at 312 s with 14 assists (the first phase begins at 0 s)",
  members: 72,
  openValues: "- 3 s: the wait before the activity completes. Open value, ours.\n- Which squads each objective counts, that the kill-boss steps are sequential and that the boss squad is what the kill counts are ours.\n",
  openList: "Open: what the elevator objective waits for; what the vanguard is; what the skiff and spawn triggers of the tower gate; the conditions of every trigger; the cinematics; the last phase.",
  notWritten: [
    "The dialogue and music sequences and the objectives' own incoming and completion lines beyond waiting on them.",
    "The elevator phase's invisible device and object, the kill-Fallen volume and action point, the kill phase's defend-ghost action point, the bridge guardian filter, the nav points and the jump, grav and citadel volumes.",
    "The lower tower's other Vex and Fallen squads, major captain, entrance squad, lift shield, bridge cage, dynamic and explosive objects, triggers and monitor; the tower's other skiffs, second-tier adds, warp gate prefabs, escort prefab, monitors, boss capture performance, captain announce and kill volumes; the blocks bundle (`0x4c527387`).",
    "The firing areas and the squad groups (the rows list no children).",
    COMMON_NOT_WRITTEN,
  ],
};

const STASH = {
  world: "mission_elevator",
  title: "Cayde's Stash",
  activity: 241,
  spec: "elevator.mjs",
  extraClass: "no other class",
  encLayout: "| `es/mission_elevator/mission_elevator/bundle_*.es` | one file per encounter bundle, named for its group id (no name found for any) |\n",
  provenance: `**The start slice is \`capture\`: slice set 16** (\`blast\`), which matches the fixture.

**The slice sequence is \`capture\`:** one run of the live capture shows 16, 168, 8 (\`blast\` is slice set 16, \`ship\` 168 and \`ball\` 8). The objective order in that run is \`capture\`: the goto-ship objective in 16; the goto-ball objective in 16, then 168, then 8; the goto-bridge and gantry objectives in 8; then the goto-boss, boss and loot objectives; then the activity completes. The elevator objective and the checkpoint objective never appear in that run: they are declared, never announced, and not scripted as reached (open). The type-60 order of the phase rows in that run is \`capture\`. In that run the credits cinematic (activity 229) follows as a separate activity; it is not part of this script.

**The squads are the ones one run of the live capture shows change; which phase and objective each belongs to is ours.** The blast's squads (the dropship, the snipers, the left and right Taken, the centre anchor) in the order that run shows them, split over the first two phases; the ship's two psion squads, served on the entry to 168; the ball's squads, served on the entry to 8, in the order that run shows them, split by us over the goto-bridge, gantry, goto-boss and boss objectives, each group behind the bundle trigger its name says it belongs to (inferred from the row names).

**Trigger rows are \`row\`; what each gates is inferred.** The goto objectives' triggers end their objectives; the ball bundle's ten triggers are declared and the script waits on the nine whose names say what they place (the remove-elevator-squad trigger and the ketch-peace-out trigger are declared only). Trigger firing is never on the wire.`,
  names: "The phase bundle is the world's own name (`mission_elevator`); no name was found for the three encounter bundles of the visited slices, so each is a file named for its group id. The phase bundle also holds the mission's phase objects (not all written); the bundles of the slices that run never visits are not used.",
  bundles: [
    ["`mission_elevator`", "`0x5bf0aa06`", "the five phase rows (type 60), their objectives, triggers, volumes and objects (78 rows)"],
    ["`bundle_4a0f2dd9`", "`0x4a0f2dd9`", "the blast: the initial, Taken and dropship squads, the blights (78 rows)"],
    ["`bundle_73410941`", "`0x73410941`", "the ship: the psion, sniper and anchor squads, the hangar door (37 rows)"],
    ["`bundle_9d6d5f70`", "`0x9d6d5f70`", "the ball: the elevator, ambush, mid, ring, lift and boss squads, the ball elevators, the triggers (197 rows)"],
  ],
  regionCheck: "The regions `blast` 16, `ship` 168 and `ball` 8 each equal the region hash of that slice set.",
  orderLabel: "`capture`",
  phases: [
    ["1", "`goto_ship_phase`", "`blast` (16, the start)", "go to the ship (goto)", "`bundle_4a0f2dd9`", "ready; the dropship and sniper squads; the trigger"],
    ["2", "`gantry_ball_phase`", "`blast` (16, then 168, then 8)", "goto the ball (goto), the bridge (goto), the gantry; the elevator objective declared only", "`bundle_4a0f2dd9`, `bundle_73410941`, `bundle_9d6d5f70`", "the Taken squads, the psions, then the ball's elevator, ambush and mid squads behind their triggers"],
    ["3", "`climb_ball_phase`", "`ball` (8)", "goto the boss (goto); the checkpoint objective declared only", "`bundle_9d6d5f70`", "the ring and lift squads behind their triggers; the three gantry-fall triggers declared"],
    ["4", "`boss_ball_phase`", "`ball` (8)", "the boss", "`bundle_9d6d5f70`", "the boss, psion and sniper squads once the boss trigger has fired; done once the boss squad is dead (ours)"],
    ["5", "`get_item_ball_phase`", "`ball` (8)", "the loot button", "none", "a wait (open value, ours), then `set_activity_complete()`, the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: a phase's region is the slice its first objective is served in in that run.",
  replay: "`gantry_ball_phase` begins at 23 s, `climb_ball_phase` 178, `boss_ball_phase` 201, `get_item_ball_phase` 246, `activity_complete` at 262 s with 17 assists (the first phase begins at 0 s)",
  members: 102,
  openValues: "- 10 s: what completes the loot. Nothing in the rows or in one run of the live capture (Xbox 360, build 51539) says. Open value, placeholder of ours.\n- 3 s: the wait before the activity completes. Open value, ours.\n- Which squads each objective counts and which trigger gates which group are ours or inferred.\n",
  openList: "Open: the elevator and checkpoint objectives (never appear in that run); what completes the gantry objective and the loot; the conditions of every trigger; the cinematics.",
  notWritten: [
    "The dialogue and music sequences and the objectives' own incoming and completion lines beyond waiting on them.",
    "The phase bundle's door controller, pipes, gantry ghost link, elevator device and objects, nav points, loot button object and filter.",
    "The blast's initial squads, mid snipers, skiff, blights, Taken fx and schism loop objects; the ship's snipers, anchors, psion spawn trigger, hangar door and device; the ball's first ambush sniper, ball elevators and their monitors, panels and crate devices, hop-on and filters, spawn overrides, teleport point and ketch monitor.",
    "The shade performance (declared, not driven).",
    "The firing areas and the squad groups (the rows list no children).",
    COMMON_NOT_WRITTEN,
  ],
};

const LIGHT = {
  world: "mission_deja",
  title: "Lost to Light",
  activity: "238 (the normal path; activity 230 is a derived cinematic row of it)",
  spec: "deja.mjs",
  extraClass: "the objective with an incoming and a completion line and no trigger (rows with no phase prefix)",
  encLayout: "| `es/mission_deja/mission_deja/bundle_*.es` | one file per encounter bundle, named for its group id (no name found for any) |\n",
  provenance: `**The start slice is \`capture\`: slice set 40** (\`lowercitadel\`), which matches the fixture (activity 238's row).

**The slice sequence is \`capture\`:** one run of the live capture shows 40, 88, 80, 88, 24 (\`lowercitadel\` is slice set 40, \`strength\` 88, \`selection\` 80 and \`launchtubes\` 24). The objective order in that run is \`capture\`: the goto-selection objective from 40 (announced again in 80); kill the boss (announced only), gather the shard and the dummy objective (announced only) in 80; the escape objective in 80 and then 88; the pick-up-key objective in 88; the escape objective again in 88 and then 24; then the activity completes. The explore-ketch and clear-ketch objectives belong to the secret branch (activity 239, the heroic variant; slices 64 and 56), not the normal path, and are not scripted (open).

**The phase order is the export's, not the capture's.** The eleven phase rows are type 60, which never appear on that run's wire; the order here is the order the export lists them. **Which phase holds which objective is inferred from the phase names** (goto-selection and selection-entrance for the goto objective; selection-boss for kill-boss and the shard; selection-crystal for the dummy objective; selection-escape through moon bay for the escape objective, the key and the escape again). The objective rows carry no phase prefix (except the dummy objective): placing them is ours. The pick-up-key objective is put in the phase where the return to slice 88 fits (ours). The escape objective is one objective across the last phases; the phase that announces it again, and the one that finishes it, are ours.

**The squads are the ones one run of the live capture shows change; which phase and objective each belongs to is ours.** The citadel's ambient squads (40); the strength bundle's ambient squads (88, the first visit) and the three ambush groups the export holds (a, b and c) together on the return to 88; the selection's ambient squads, the boss squad with its reinforcements, thralls, anchors and Oryx, and the ambush that follows (80); the launch tubes' D, E and F ambushes (24), the E ambush's squads and the D ambush's last items placed together in the second tubes phase (ours). The two bundles of the slices the party never visits in the normal path (\`0xd1250fdc\`, \`0x61b7ee6b\`) are not used.

**Trigger rows are \`row\`; what each gates is inferred.** The phase triggers end the phases that wait on them (inferred from the names: a trigger named for a location is bound to the phase's location of that name). The moon bay trigger is declared and not waited on: that run shows the activity complete in slice 24 and the moon bay is slice set 56, which it does not visit (open). The secret door trigger is not used.`,
  names: "The phase bundle is the world's own name (`mission_deja`); no name was found for the four script bundles of the visited slices, so each is a file named for its group id. The phase bundle also holds the doors' devices and the music row (not written); `0xd1250fdc` and `0x61b7ee6b` and the bundles of the slices that run never visits are not used.",
  bundles: [
    ["`mission_deja`", "`0xff0bf112`", "the eleven phase rows (type 60), the seven objectives (rows with no phase prefix), the triggers and volumes (86 rows)"],
    ["`bundle_f9ce1750`", "`0xf9ce1750`", "the lower citadel: three ambient squads (30 rows)"],
    ["`bundle_63e75cfa`", "`0x63e75cfa`", "the strength: the ambient and ambush squads, the doors' locks and keys (242 rows)"],
    ["`bundle_72133705`", "`0x72133705`", "the selection: the ambient, boss, thrall, anchor, Oryx and ambush squads (190 rows)"],
    ["`bundle_f3b33635`", "`0xf3b33635`", "the launch tubes: the D, E and F ambushes (180 rows)"],
  ],
  regionCheck: "The regions `lowercitadel` 40, `selection` 80, `strength` 88 and `launchtubes` 24 each equal the region hash of that slice set.",
  orderLabel: "the export's (type-60 rows are never on the wire); the objective order is `capture`",
  phases: [
    ["1", "`goto_selection_phase`", "`lowercitadel` (40, the start)", "goto selection", "`bundle_f9ce1750`, `bundle_63e75cfa`", "ready; the ambient squads; the selection trigger (bound to the `selection` location)"],
    ["2", "`selection_entrance_phase`", "`selection` (80)", "goto selection again", "`bundle_72133705`", "the selection's ambient squads; the destination trigger"],
    ["3", "`selection_boss_phase`", "`selection` (80)", "kill the boss, gather the shard", "`bundle_72133705`", "the boss fight, done once the boss squad is dead (ours); a wait (open value)"],
    ["4", "`selection_crystal_phase`", "`selection` (80)", "the dummy objective", "none", "set incoming, active, a wait (open value), complete"],
    ["5", "`selection_escape_phase`", "`selection` (80, then 88)", "escape", "`bundle_72133705`", "the ambush; the strength trigger; two triggers declared"],
    ["6", "`strength_escape_a_phase`", "`strength` (88)", "pick up the key", "`bundle_63e75cfa`", "the three ambush groups; the quarantine trigger"],
    ["7", "`strength_escape_b_phase`", "`strength` (88)", "escape (again)", "none", "the destination trigger"],
    ["8", "`goto_launchtubes_phase`", "`strength` (88, then 24)", "none", "none", "the launch tubes trigger (bound to the `launchtubes` location)"],
    ["9", "`launchtubes_escape_a_phase`", "`launchtubes` (24)", "none", "`bundle_f3b33635`", "the D ambush's first steps; the destination trigger"],
    ["10", "`launchtubes_escape_b_phase`", "`launchtubes` (24)", "none", "`bundle_f3b33635`", "the D ambush's last items and the E ambush; the destination trigger"],
    ["11", "`moonbay_phase`", "`launchtubes` (24)", "finishes the escape", "`bundle_f3b33635`", "the F ambush; `set_activity_complete()` after a short wait (open value), the lifetime's `end_game(30)`; the moon bay location and trigger declared"],
  ],
  regionNote: "Regions: a phase's region is the slice its first objective is served in in that run; the phases without an objective take the slice around them, and the last three take `launchtubes`, where that run ends (the moon bay phase's own location is slice set 56, which it does not visit).",
  replay: "`selection_entrance_phase` begins at 23 s, `selection_boss_phase` 46, `selection_crystal_phase` 81, `selection_escape_phase` 92, `strength_escape_a_phase` 115, `strength_escape_b_phase` 138, `goto_launchtubes_phase` 161, `launchtubes_escape_a_phase` 182, `launchtubes_escape_b_phase` 306, `moonbay_phase` 447, `activity_complete` at 472 s with 21 assists (the first phase begins at 0 s)",
  members: 152,
  openValues: "- 10 s (twice): what completes the shard and the dummy objective. Nothing in the rows or in one run of the live capture (Xbox 360, build 51539) says. Open value, placeholder of ours.\n- 3 s: the wait before the activity completes. Open value, ours.\n- Which squads each objective counts, that the ambush steps are sequential and which phase holds which objective are ours or inferred.\n",
  openList: "Open: the secret branch (the explore-ketch and clear-ketch objectives, the secret door trigger and volume, activity 239); what completes the shard, the dummy objective and the escape; the moon bay trigger; the conditions of every trigger; the cinematics.",
  notWritten: [
    "The music row and the objectives' own incoming and completion lines beyond waiting on them.",
    "The phase bundle's door devices (strength, launch tubes, secret), the nav points and the quarantine, third-door, approaching-surface, approaching-arena, secret-door and trans-to-selection volumes (no phase prefix) and the secret door trigger.",
    "The lower citadel's AI objective and volumes; the strength bundle's other ambient squads, doors, locks, keys, receptacles and monitor; the selection's boss door, crystal and blight objects, spawners, performances and triggers; the launch tubes' F suppressor, E suppressors, E and F triggers, doors and locks.",
    "The secret-path bundles and the two unused bundles.",
    "The squad groups and firing areas (the rows list no children).",
    COMMON_NOT_WRITTEN,
  ],
};

export function readmesBatch7() {
  for (const m of [KELL, QUEEN, STASH, LIGHT]) write(path.join(OUT, m.world, "README.md"), readme(m));
}

// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The READMEs of the eighth batch of story missions (Last Rites, Outbound Signal, Regicide, Summoner's Circle).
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

Offline results only: the replay below is a unit test (\`tools/script-host/test/story_batch8.test.mjs\`) on the content export, with no emulator, no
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

## Offline replay against the content export (synthetic, the the offline replay's assist release (20 s, ours, a test value); script seconds)

${m.replay}. Most of it is assist waits where a player would be the real wait. This is a unit test on the content export, not a play.
The test also checks that every declared member (${m.members} of them) is a row of its bundle with the row type of its native type, that the phases begin once each in the order above, that the start region holds the start slice, that every squad and object the encounter scripts declare is placed (its rows change in the replay), and that the objectives are announced in the order one run of the live capture shows.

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
D1_BUNDLES_DIR=<content export> D1_TIGER_DIR=<BullShcript checkout> node --test test/story_batch8.test.mjs
D1_BUNDLES_DIR=<content export> node tools/story-gen/gen.mjs        # regenerates this folder and its siblings, byte for byte
\`\`\`

The compile tests need only BullShcript; the replays skip, saying so, without \`D1_BUNDLES_DIR\`.
`;
}


const RITES = {
  world: "mission_souvenir",
  title: "Last Rites",
  activity: 268,
  spec: "souvenir.mjs",
  extraClass: "the objective class for rows with no phase prefix, the carry prefab, the blight and the Taken effect",
  encLayout: "| `es/mission_souvenir/mission_souvenir/bundle_*.es` | one file per encounter bundle, named for its group id (no name found for any) |\n",
  provenance: `**The start slice is \`capture\`: slice set 32** (\`lens\`), which matches the fixture. In that run the client reports slice 0 first (\`abyss\`; the first objective goes active there and a slice-0-only group, \`0x23064a8e\` with \`eris_squad\`, is served) and then 32. The script starts at 32 (the fixture's) and does not start in slice 0: that the approach may start in slice set 0 is **open**.

**The slice sequence is \`capture\`:** slice 0, then 32 (\`lens\` is slice set 32, \`abyss\` 0; the region name of slice set 16 was not found). The objective order in that run is \`capture\`: the go-to-the-lens objective (shown active); the get-the-key and summon-the-bridge objectives (each announced, never shown active: scripted as reached, labelled so); the go-to-the-funeral objective; the coffin ghost link objective; the survive-the-Taken objective of the bomb phase (announced only: scripted as reached, labelled so); then the activity completes. Never activated in that run: the hellmouth Eris, go-to-the-abyss, abyss maze, abyss Eris and plant-bomb objectives; they are not scripted (open).

**The phase order is \`capture\`:** the type-60 rows are the bridge, hallway, funeral, bomb and outro phases and the abyss phase. The bridge, funeral and bomb phases follow the objectives; the hallway phase's boundary with the bridge phase is **inferred** (the go-to-the-funeral objective is its only row group), and the outro phase's place (completion, the teleport objects) is read from the capture's last object changes. The abyss phase (\`abyss_phase\`) is never observed in that run and is not scripted (open); nothing needs it as a start, so the first scripted phase is the bridge phase.

**The squads are the ones one run of the live capture shows change; which phase and objective each belongs to is ours.** The sentry group's ten squads (the six patrols, the three door patrols and the wizard, together) on the entry to 32; the funeral's wizard, catwalk, tower and pit patrols; the bomb's Taken squads in steps and the ultra ogre and centurion. The oryx, knight, worshipper, bouncer and failure squads and the anchors never change in that run and are not placed.

**The five story objectives' rows (all but the bomb phase's) carry no phase prefix** (\`goto_lens_objective._player_objective\`): they belong to no phase by name. The script declares each in a phase file and the host binds a phase member under the phase's name and then bare; the placement is ours.

**The objects** one run of the live capture shows served are placed where the phase's name suggests (ours): the carry prefab (\`carry_hive\`) in the bridge phase, the sarcophagus and the four deathsinger chants in the funeral phase, the Taken effect object, the five blights and the ring controller in the bomb phase, the four teleport points in the outro. The two hop-ons (tomb activated, teleport) are not written (no verb).`,
  names: "The phase bundle is the world's own name; no name was found for the three encounter bundles of the visited slices, so each is a file named for its group id. The slice-0 bundles (`0x23064a8e`, `0x8962f2a4`) and the dialogue and music bundle (`0x2879c98c`) are not written.",
  bundles: [
    ["`mission_souvenir`", "`0x6828d1a7`", "the phase rows (type 60), their objectives, the carry prefab and the sarcophagus (78 rows)"],
    ["`bundle_b6cb0732`", "`0xb6cb0732`", "the sentry group: the sentries, the patrols, the wizard, the bridge and door devices (51 rows)"],
    ["`bundle_04c4619a`", "`0x04c4619a`", "the funeral and the bomb: the patrols, the Taken waves, the blights, the teleport points (189 rows)"],
    ["`bundle_7cfedd66`", "`0x7cfedd66`", "the ring controller and the failure rows (8 rows)"],
  ],
  regionCheck: "The regions `lens` (slice set 32) and `abyss` (slice set 0) each equal the region hash of that slice set; only `lens` is used by a phase.",
  orderLabel: "`capture` except the hallway phase's boundary and the outro's place, which are inferred (above)",
  phases: [
    ["1", "`lens_bridge_phase`", "`lens` (32, the start)", "go to the lens, get the key, summon the bridge (the last two announced only)", "`bundle_b6cb0732`", "ready; the sentry group's ten squads; the interior trigger; the carry prefab used; the bridge trigger; the end trigger"],
    ["2", "`lens_hallway_phase`", "`lens` (32)", "go to the funeral", "none", "the phase's end trigger"],
    ["3", "`lens_funeral_phase`", "`lens` (32)", "the coffin ghost link", "`bundle_04c4619a`", "the sarcophagus and chants; the funeral's squads (ours: done once they are dead)"],
    ["4", "`lens_bomb_phase`", "`lens` (32)", "survive the Taken (announced only)", "`bundle_04c4619a`, `bundle_7cfedd66`", "the Taken effect object, blights and ring controller; the Taken steps one at a time (ours)"],
    ["5", "`lens_outro_phase`", "`lens` (32)", "none", "`bundle_04c4619a`", "the four teleport points, a 3 s wait (open value, ours), then `set_activity_complete()` and the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: all five phases play in `lens` (32), the slice the run stays in after the first report.",
  replay: "`lens_hallway_phase` begins at 88 s, `lens_funeral_phase` 112, `lens_bomb_phase` 136, `lens_outro_phase` 264, `activity_complete` at about 267 s with 12 assists (the first phase begins at 0 s)",
  members: 80,
  openValues: "- 3 s: the wait before the activity completes. Open value, ours.\n- Which squads each objective counts, that the funeral and bomb squads are waited on in steps, and where each object is placed are ours.\n",
  openList: "Open: whether the approach starts in slice set 0 (the first objective is active there); the abyss phase and the five objectives that never activate (hellmouth Eris, go to the abyss, abyss maze, abyss Eris, plant bomb); what completes the coffin objective (the Crota ghost link is not written); the conditions of every trigger; the hop-ons; the cinematics.",
  notWritten: [
    "The abyss phase and its exit trigger, volume and nav point; the five objectives that never activate.",
    "The dialogue and music sequences (`0x2879c98c`), the objectives' own incoming and completion lines beyond waiting on them.",
    "The slice-0-only bundles (`0x23064a8e`, with `eris_squad`, its checkpoints, bridge and door devices; `0x8962f2a4`).",
    "The bridge phase's door and bridge devices and triggers and the bundle's bridge objective, the wizard performance and the patrol sequences.",
    "The funeral's Oryx and knight squads, the worshippers, the bouncer, the failure squads, the anchors, the performances, the battleship device, the tomb sequence and the two hop-ons; the ring controller's failure rows; the Crota ghost link and the teleport success monitor and volume.",
    "The squad groups (the rows list no children).",
    COMMON_NOT_WRITTEN,
  ],
};

const SIGNAL = {
  world: "mission_toaster",
  title: "Outbound Signal",
  activity: 270,
  spec: "toaster.mjs",
  extraClass: "the objective class and its goto variant",
  encLayout: "| `es/mission_toaster/mission_toaster/bundle_*.es` | one file per encounter bundle, named for its group id (no name found for either) |\n",
  provenance: `**The start slice is \`capture\`: slice set 8** (\`breech\`), which matches the fixture.

**The slice sequence is \`capture\`:** 8, 96, 88 (\`breech\` is slice set 8, \`hold\` 96, \`deck\` 88). The objective order in that run is \`capture\`: go to the hold (8 and then 96); kill the AI (96); go to the deck (96 and then 88); defend the Ghost (88); then the activity completes. The breech phase's one objective (\`breech_hold\`) never activates in that run and is not scripted (open).

**The phase order is \`capture\` for the three middle phases; the first and the last are inferred.** The type-60 rows are the breech, hold, deck and defend phases and the outro. The breech phase (\`infiltrate_breech_phase\`) is placed first from its name and ends at once (it holds the start); the outro phase (\`phase_toaster_outro\`) is placed last and completes the activity by our choice.

**The squads are the ones one run of the live capture shows change; which phase and objective each belongs to is ours.** The hold's squads in four steps in the order that run shows them after slice 96 is entered; the deck's squads in eleven steps in that order after slice 88 is entered (the guards and intruders, the Taken ultra, the three waves with the first Hive wave's summon). The squads are placed one step at a time, each once the one before is dead (ours). Public-instance content that the same slices serve is not part of the mission script and is not written.`,
  names: "The phase bundle is the world's own name; no name was found for the two encounter bundles of the visited slices, so each is a file named for its group id. The dialogue and trigger bundle (`0x24360d4c`, whose triggers that run shows change: hold, deck, hold-to-deck and door-alarm) and the other slices' bundles are not written.",
  bundles: [
    ["`mission_toaster`", "`0x6e899d7c`", "the phase rows (type 60), their objectives, triggers and volumes (50 rows)"],
    ["`bundle_438dbb7b`", "`0x438dbb7b`", "the hold: the guards, the Hive minions and anchors, the officers (114 rows)"],
    ["`bundle_14ea3af7`", "`0x14ea3af7`", "the deck: the guards, the intruders, the Taken ultra, the three waves (138 rows)"],
  ],
  regionCheck: "The regions `breech` 8, `hold` 96 and `deck` 88 each equal the region hash of that slice set.",
  orderLabel: "`capture` for the middle three phases, inferred for the first and the last (above)",
  phases: [
    ["1", "`infiltrate_breech_phase`", "`breech` (8, the start)", "none (inferred; `breech_hold` never active)", "none", "ready; ends at once"],
    ["2", "`assassinate_hold_phase`", "`breech` (8)", "go to the hold, kill the AI", "`bundle_438dbb7b`", "the hold volume; the four squad steps one at a time (ours)"],
    ["3", "`infiltrate_deck_phase`", "`hold` (96)", "go to the deck", "none", "the deck volume"],
    ["4", "`defend_deck_phase`", "`deck` (88)", "defend the Ghost", "`bundle_14ea3af7`", "the eleven squad steps one at a time (ours)"],
    ["5", "`phase_toaster_outro`", "`deck` (88)", "none (inferred)", "none", "a 3 s wait (open value, ours), then `set_activity_complete()` and the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: a phase's region is the slice its first objective is served in in that run.",
  replay: "`assassinate_hold_phase` begins at 1 s, `infiltrate_deck_phase` 109, `defend_deck_phase` 132, `phase_toaster_outro` 360, `activity_complete` at about 364 s with 17 assists (the first phase begins at 0 s)",
  members: 55,
  openValues: "- 3 s: the wait before the activity completes. Open value, ours.\n- That the squad steps are sequential, which objective each squad belongs to and what counts as defending the Ghost are ours.\n",
  openList: "Open: the breech phase and its objective; what the triggers of the dialogue bundle gate (hold, deck, hold-to-deck, door alarm); the conditions of every trigger; the terminal ghost link and console; the cinematics.",
  notWritten: [
    "The dialogue and cue sequences (`0x24360d4c`), its music, triggers and volumes; the objectives' own incoming and completion lines beyond waiting on them.",
    "The breech phase's three triggers, navigation and stern door point; the hold phase's trigger and hold location; the deck phase's trigger, location, console object and terminal ghost link.",
    "The hold's third anchor, assassinate objective, monitors and triggers; the deck's blight objects and spawn points, the Taken effect object, the immune hop-on and filter, the defend objective and triggers, and the summon squads of the second and third Hive waves.",
    "The squad groups (the rows list no children).",
    COMMON_NOT_WRITTEN,
  ],
};

const REGICIDE = {
  world: "mission_topknot",
  title: "Regicide",
  activity: 273,
  spec: "topknot.mjs",
  extraClass: "the cutscene and the four patrol prefab shapes",
  encLayout: "| `es/mission_topknot/mission_topknot/bundle_*.es` | one file per encounter bundle, named for its group id (no name found for any) |\n",
  provenance: `**The start slice is \`capture\`: slice set 8** (\`breech\`), which matches the fixture.

**The slice sequence is \`capture\`:** 8, 152, 0, 136, 128, 104, 105 (\`breech\` is slice set 8, \`wall\` 152, \`block\` 0, \`tower\` 136, \`shroud\` 128, \`orb\` 104 and 105, which share one hash; 105 is the completion). The objective order in that run is \`capture\`: go to the wall (8 and then 152); assault the gateway and enter the gateway (152); go to the tower (0 and then 136); kill the AI, pursue Oryx and kill the henchmen (the henchmen objective announced only: scripted as reached, labelled so; 136); go to the shroud (136); go to the orb (136 and then 128); the opening stage (104); the closing stage (104 and then 105); then the activity completes.

**The tower objectives overlap in that run** (the kill-the-AI, pursue-Oryx, kill-the-henchmen and go-to-the-shroud objectives are active together): the script runs them one after another, in phase order (ours).

**The phase order is \`capture\`;** the outro phase (\`phase_topknot_cri_outro\`) is **inferred** last: that run plays a cinematic after the completion, so the script completes the activity as the outro starts and plays the cinematic after (the cinematic's identity is inferred from the phase's name and its cinematic row).

**The squads are the ones one run of the live capture shows change; which phase and objective each belongs to is ours.** The patrol bundle (\`0x4e8d6ed0\`: public-style patrol encounters, served on the mission host) on the entry to 8, the prefabs in the order that run shows; which squads of the Hive plateau patrol changed is not stated, so all four are placed (open). The wall's squads in eight steps; the courtyard's six squads (slice 0); the tower's door, visage, henchmen and arena squads; the shroud door's three minions (128); the orb's first-stage squads, the Dead King and the later stages (104). The mass change on entering 105 is not an activation and is not scripted. The squads are placed one step at a time, each once the one before is dead (ours). The wall's rapture hop-on has no verb and is not written.`,
  names: "The phase bundle is the world's own name; no name was found for the seven encounter bundles of the visited slices, so each is a file named for its group id. `0xa8d24bcb` holds the Oryx spawn line trigger and its volume (served in every slice). The other slice bundles (`0xabd45f37`, `0x92fe2532`, `0x50e92c05`, `0x6c4aec54` and the rest) are not written.",
  bundles: [
    ["`mission_topknot`", "`0x0e42addb`", "the phase rows (type 60), their objectives, triggers and volumes (107 rows)"],
    ["`bundle_4e8d6ed0`", "`0x4e8d6ed0`", "the patrols: the public-style patrol, champion and Taken blight prefabs (724 rows)"],
    ["`bundle_71a2d9c5`", "`0x71a2d9c5`", "the wall: the Cabal, Hive and Taken squads, the gateway prefab (142 rows)"],
    ["`bundle_9e35e180`", "`0x9e35e180`", "the courtyard: the summoners, sentries, shards, blight squads (552 rows)"],
    ["`bundle_9caeadd0`", "`0x9caeadd0`", "the tower: the door, arena, gladiator, ogre and visage squads (184 rows)"],
    ["`bundle_efe9269e`", "`0xefe9269e`", "the shroud door: the door minions (49 rows)"],
    ["`bundle_d07a6888`", "`0xd07a6888`", "the orb: the Dead King, the four stages, the blight spawners (266 rows)"],
    ["`bundle_a8d24bcb`", "`0xa8d24bcb`", "the Oryx spawn line trigger and the music (50 rows)"],
  ],
  regionCheck: "The regions `breech` 8, `wall` 152, `block` 0, `tower` 136, `shroud` 128 and `orb` (104 and 105, one hash for both) each equal the region hash of those slice sets; the shroud region is not used by a phase.",
  orderLabel: "`capture` except the outro phase, which is inferred (above)",
  phases: [
    ["1", "`phase_topknot_goto_wall`", "`breech` (8, the start)", "go to the wall", "`bundle_4e8d6ed0`", "ready; the patrols placed in that run's order; the wall volume"],
    ["2", "`phase_topknot_assault_wall`", "`wall` (152)", "assault the gateway, enter the gateway", "`bundle_71a2d9c5`", "the eight squad steps one at a time (ours); the gateway volume"],
    ["3", "`phase_topknot_goto_tower`", "`block` (0)", "go to the tower", "`bundle_9e35e180`", "the courtyard's six squads; the tower volume"],
    ["4", "`phase_topknot_assault_tower`", "`tower` (136)", "kill the AI", "`bundle_9caeadd0`", "the four door steps one at a time (ours)"],
    ["5", "`phase_topknot_henchmen_tower`", "`tower` (136)", "pursue Oryx, kill the henchmen (the second announced only)", "`bundle_9caeadd0`, `bundle_a8d24bcb`", "the visage, the Oryx spawn line trigger (inferred); the henchmen and arena steps one at a time (ours)"],
    ["6", "`phase_topknot_goto_shroud`", "`tower` (136)", "go to the shroud", "none", "the shroud volume"],
    ["7", "`phase_topknot_goto_orb`", "`tower` (136)", "go to the orb", "`bundle_efe9269e`", "the orb volume; then the shroud door's squads"],
    ["8", "`phase_topknot_deadking_opening_orb`", "`orb` (104)", "the opening stage", "`bundle_d07a6888`", "the first stage's squads and the Dead King; done once the stage is dead (ours)"],
    ["9", "`phase_topknot_deadking_closing_orb`", "`orb` (104)", "the closing stage", "`bundle_d07a6888`", "the later stages in six steps (ours); done once the Dead King's squad is dead (ours)"],
    ["10", "`phase_topknot_cri_outro`", "`orb` (104)", "none (inferred)", "none", "`set_activity_complete()`, then the cinematic, then the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: a phase's region is the slice its first objective is served in in that run.",
  replay: "`phase_topknot_assault_wall` begins at 23 s, `phase_topknot_goto_tower` 215, `phase_topknot_assault_tower` 239, `phase_topknot_henchmen_tower` 322, `phase_topknot_goto_shroud` 428, `phase_topknot_goto_orb` 450, `phase_topknot_deadking_opening_orb` 472, `phase_topknot_deadking_closing_orb` 515, `phase_topknot_cri_outro` 658, `activity_complete` at about 659 s with 32 assists (the first phase begins at 0 s)",
  members: 108,
  openValues: "- That the squad steps are sequential, which objective each squad belongs to, what counts as killing the henchmen and the Dead King's stages and that the Oryx spawn line trigger gates the pursuit are ours.\n- Which turret squads the first stage's turrets are (read as the first two minions') and which Hive plateau patrol squads changed (all four placed): open.\n",
  openList: "Open: the conditions of every trigger; the rapture hop-on and the gateway prefab; the Oryx and henchmen performances; what the mass change on entering 105 is; the cinematics but the outro's.",
  notWritten: [
    "The dialogue and music sequences, the objectives' own incoming and completion lines beyond waiting on them.",
    "The patrol bundle's other prefabs (the other patrols, the champion encounters, the Taken blight sets, the beacons and screens, the champion summon terminals, the landing zone device).",
    "The wall's second Cabal anchor, fifth Hive minion, Taken major, second anchor and summoner, blight spawners, gateway prefab and device and approach triggers; the rapture hop-on and filter, the wall monitor and the gateway triggers.",
    "The courtyard's mezzanine, other sentry, door sentry, champion, shard and blight squads and objects; the tower's other door and arena squads, portal blight, lure, immune hop-ons, performances and triggers; the shroud door's defenders and bridge objects.",
    "The orb's other minions, anchors and nodes, the blight spawners, the veil and the Dead King's camouflage and teleport destinations, the intro prefab, the hop-ons and filters and the inner door device.",
    "The squad groups (the rows list no children).",
    COMMON_NOT_WRITTEN,
  ],
};

const CIRCLE = {
  world: "mission_destroyer",
  title: "Summoner's Circle",
  activity: 240,
  spec: "destroyer.mjs",
  extraClass: "the objective class and its goto and area variants",
  encLayout: "| `es/mission_destroyer/mission_destroyer/bundle_*.es` | one file per encounter bundle, named for its group id (no name found for either) |\n",
  provenance: `**The start slice is \`capture\`: slice set 8** (\`breech\`), which matches the fixture.

**The slice sequence is \`capture\`:** 8, 152, 0 (\`breech\` is slice set 8, \`block\` 0; 152 is passed through and has no phase of its own). The objective order in that run is \`capture\`: go to the block (the bubble objective: 8, 152 and then 0); collect the loot (0; its count goes up, which is not observable); go to the carry, get the key, place the key; kill the Kraken; then the activity completes. The block-volume objective (\`goto_volume_block\`) never activates in that run and is not scripted (open).

**The phase order is \`capture\`;** the outro phase (\`phase_destroyer_outro\`) is **inferred** last and completes the activity by our choice.

**The squads are the ones one run of the live capture shows change; which phase and objective each belongs to is ours.** The block's squads in the order that run shows them after slice 0 is entered (the summoners, mezzanine squads and shadows, the sentries and hounds, the Kraken, the swarm squads one after another, the Kraken's adds), split by us into three groups; the bubbling tar object changes during the Kraken fight. The 20 object rows the export holds in \`0x50e92c05\` are served on the entry to 0. The squads are placed one step at a time, each once the one before is dead (ours).`,
  names: "The phase bundle is the world's own name; no name was found for the two encounter bundles of the visited slices, so each is a file named for its group id. The tower-door and catacomb-gate bundle (`0x92fe2532`), the dialogue bundle (`0xeb839ccf`) and the other slices' bundles are not written.",
  bundles: [
    ["`mission_destroyer`", "`0x8f0f5cdf`", "the phase rows (type 60), their objectives, triggers and volumes (52 rows)"],
    ["`bundle_b3cdc348`", "`0xb3cdc348`", "the block: the summoners, shadows, sentries, hounds, the Kraken, the swarms and adds (371 rows)"],
    ["`bundle_50e92c05`", "`0x50e92c05`", "the dynamic and explosive objects (20 rows)"],
  ],
  regionCheck: "The regions `breech` 8 and `block` 0 each equal the region hash of that slice set.",
  orderLabel: "`capture` except the outro phase, which is inferred (above)",
  phases: [
    ["1", "`goto_block_phase`", "`breech` (8, the start)", "go to the block (the bubble objective)", "none", "ready; the objective's trigger, bound to the phase's block location (ours)"],
    ["2", "`recon_core_phase`", "`block` (0)", "collect the loot", "`bundle_b3cdc348`, `bundle_50e92c05`", "the objects; the five recon steps one at a time (ours); a 10 s wait (open value, ours)"],
    ["3", "`contain_block_phase`", "`block` (0)", "go to the carry, get the key, place the key", "`bundle_b3cdc348`", "the hound and sentry steps; the carry volume; two 10 s waits (open values, ours)"],
    ["4", "`kraken_block_phase`", "`block` (0)", "kill the Kraken", "`bundle_b3cdc348`", "the bubbling tar; the Kraken, the swarms one at a time and the adds; done once the Kraken is dead (ours)"],
    ["5", "`phase_destroyer_outro`", "`block` (0)", "none (inferred)", "none", "a 3 s wait (open value, ours), then `set_activity_complete()` and the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: a phase's region is the slice its first objective is served in in that run.",
  replay: "`recon_core_phase` begins at 23 s, `contain_block_phase` 140, `kraken_block_phase` 187, `phase_destroyer_outro` 654, `activity_complete` at about 657 s with 34 assists (the first phase begins at 0 s)",
  members: 89,
  openValues: "- 10 s (three times): what completes the loot count, the key pick-up and the key placing. Nothing in the rows or the live capture says. Open value, placeholder of ours.\n- 3 s: the wait before the activity completes. Open value, ours.\n- That the squad steps are sequential, which objective each squad belongs to and that the Kraken's squad is what the kill objective counts are ours.\n- The objects are placed with one line per element: in the offline host a loop over an array of its 20 object rows also took in same-named rows of other bundles.\n",
  openList: "Open: the block-volume objective; what completes the loot, key and key-placing objectives; what the bubbling tar does; the conditions of every trigger; the carry prefab; the cinematics.",
  notWritten: [
    "The dialogue and music sequences, the objectives' own incoming and completion lines beyond waiting on them.",
    "The loot and squad rows of the recon phase, the block trigger, the nav points and the phase's point rows.",
    "The block's first two hounds, seventh and eighth hounds, fourth sentry, carry prefab and filter, stun and immune hop-ons and filters, monitors, triggers, sentry alert tasks, objectives and ultra ogre performance.",
    "The tower-door and catacomb-gate devices (`0x92fe2532`).",
    "The squad groups (the rows list no children).",
    COMMON_NOT_WRITTEN,
  ],
};

export function readmesBatch8() {
  for (const m of [RITES, SIGNAL, REGICIDE, CIRCLE]) write(path.join(OUT, m.world, "README.md"), readme(m));
}

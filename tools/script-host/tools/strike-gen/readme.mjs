// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { OUT, write } from "./lib.mjs";

const HEAD = `<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
`;

export function readme(w) {
  const t = `${HEAD}# ${w.world}: the project's own ${w.title} script (build 56578)

BullShcript source for the strike ${w.title} (world \`${w.world}\`; activity ${w.activity} and the weekly, nightfall and playlist strike activities that name the same world). It is **ours**: written for this
project ${w.originNote ?? "from the rows of the content export, with no live capture of this strike behind it (there is none)"}. It is not
Bungie's script and nothing here is copied from the restored scripts. There is no restored script for this world: the
activity host starts it with its own start-only stub (the 'start-only stub; the scripts do not drive the lifetime' path in \`tools/script-host\`). It is the strike's own folder: load it
with \`D1_SCRIPTS_DIR_FOR=${w.world}=<this folder>\`.

Offline results only: the replay below is a unit test on the content export, with no emulator, no
client and no player. Nothing here says the strike works in game.

## Layout

| Path | What it is |
|---|---|
| \`es/${w.world}/${w.world}.es\` | the root: the phases in order, their slice regions, the lifetime start |
| \`es/${w.world}/${w.world}/${w.world}_missionN.esp\` | one file per phase (objectives, triggers, the flow of the phase) |
| \`es/${w.world}/${w.world}/enc_*.es\`, \`strike_*.es\` | one file per encounter bundle, named for its bundle (squads, objects, the encounter's flow) |
| \`es/${w.world}/*.esu\` | small classes for rows that come in groups (the phase objective and its variants${w.carry ? ", the carry prefab" : ""}) |

## The binder is written from the rows

The world's own group (\`${w.binder}\`${w.binderName}) holds the lifetime, the lifetime
timer, the scoreboard, \`players[0..15]\` and \`hard_wipe_globals\`. No script of this folder is its script.
The script host writes the binder in memory from the rows (\`synthesiseLifetimeBinders\` in
\`tools/script-host/src/scripts.mjs\`); the sidecar logs \`synthesised a lifetime binder for bundle
${w.binder}\`. Nothing about the binder is stored in this repository, and no restored file is needed to
load this folder (the shared binders of \`D1_SCRIPTS_DIR\` are not required, but harmless when set).

## Provenance of each thing

Labels: **row** = a row of the 56578 content export (a name, a type, an index); **capture** = a live capture:
${w.captureNote ?? "**none of this folder's content is labelled capture, because there is no live capture of this world**"}; **ours** = an arrangement we
chose; **inferred** = a reading of ours with the way to confirm it; **open value** = a number that no row
or source gives, a placeholder of ours.

${w.orderHead ?? "**The order is from row names only.**"} ${w.orderNote}

**No community source was consulted.** The brief for this script named no mechanic from the community and no page was read, so no mechanic or number is cited to the community. Every flow
below is read from row names and is labelled ours or inferred. A reviewer with the
D1 pages can compare the flows with the strike as it was played; where they differ, the pages win.

## Bundle names

Every group id of the export is the FNV-1 of a file name. Candidate names were hashed against the
export's ${w.bundleCount} bundle hashes; ${w.hits} match a name (the patterns tried and the hit rate are below), and the rest (ambient, public-event and object bundles, the empty ones and one audio bundle at most) hold neither a phase row nor an encounter of the strike${w.unnamed ? `, except ${w.unnamed}` : ""}. ${w.ownCount} are the strike's own:

| Bundle | Group id | What it holds |
|---|---|---|
${w.bundles.map((b) => `| \`${b[0]}\` | \`${b[1]}\` | ${b[2]} |`).join("\n")}

${w.patternNote}

## Phase to encounter mapping

${w.mapNote}

| # | Phase row | Region (slice set) | Encounter bundle | The phase |
|---|---|---|---|---|
${w.phases.map((p, i) => `| ${i + 1} | \`${p[0]}\` | \`${p[1]}\` (${p[2]}) | ${p[3]} | ${p[4]} |`).join("\n")}

${w.regionNote}

Replay (script seconds, from the test): ${w.replay}; nearly all
of it assist waits (20 s each) where a player would be the real wait.

## Values that are not content rows

- 15 s: how long an objective's incoming and completion lines may hold it (\`*_objective*.esu\`, \`*_goto*.esu\`). Open value, placeholder of ours.
- 30 s: how long a boss's \`is_alive()\` is waited on before its death is (so a boss killed before it is seen standing does not hang a phase). Ours.
- 3 s: the pause before the last phase completes the activity. Ours.
- \`end_game(30)\`: follows the restored scripts' usage, unverified (the label of the #506 scripts, e.g. cosmo_portal_2, which this folder follows; the restored scripts were not read for this folder).
- Test budgets (assist 20 s, 7200 s limit) are ours.
- The order of the squads within a phase and which squads belong to which phase: ours (the rows say neither).
- No hard wipe is armed (\`@hard_wipe()\` appears nowhere): retail's flags for this strike are unknown, and a
  phase without the decorator is never wiped.
${w.openValues ?? ""}
## Not written (open items)

${w.notWritten.map((n) => `- ${n}`).join("\n")}

## Run it

\`\`\`sh
node --test test/${w.test ?? "strikes_ttk_b.test.mjs"}     # in tools/script-host; the replay needs D1_BUNDLES_DIR
\`\`\`

\`D1_BUNDLES_DIR\` is the content export folder holding \`${w.world}.json\`. The test compiles the folder (no
errors), checks that every declared member is a row of its bundle with the row's type (${w.members} members), then
replays from phase 0 with an assist of 20 s and expects the ${w.phases.length} phases once each, in order,
\`activity_complete\` and \`ended\`, no failed thread, no "is not a row" log line (0 in this replay) and every assist logged (${w.assists} in this replay). The same test file runs the other
${w.others ?? "three strikes of the batch"} (${w.siblings}).

In the lab, the sidecar knob \`D1_SCRIPTS_DIR_FOR=${w.world}=<this folder>\` (one world per run, set in the profile's \`[sidecar]\` section; the lab's extra-settings list is itself split on \`;\`, so pass one entry) and
\`D1_AH_SCRIPTS_ASSIST=15\` run the strike's own scripts for activity ${w.activity}, the same way King's Fall and the Vault of
Glass are loaded; no profile knob names it. Whether it runs in game has not been tried.
`;
  write(`${OUT}/${w.world}/README.md`, t);
}

const sib = (me) => ["strike_tracker", "strike_oath", "strike_starfish", "strike_turtle_dlc03"].filter((x) => x !== me).map((x) => `\`${x}\``).join(", ");

readme({
  world: "strike_tracker", title: "Echo Chamber", activity: 89, binder: "0x4786c0e0", binderName: ", the FNV-1 of `story_common`",
  originNote: "from the rows of the content export, with its phase order, start slice and phase slices taken from the live capture (Xbox 360, build 51539) of this same world",
  captureNote: "the phase order, the start slice (the public slice 224) and the slice of each phase come from the live capture (Xbox 360, build 51539) of this same world, the same strike (activity 297 there); everything else (the flow inside a phase, the squads of each phase) is read from the rows and is not captured",
  orderHead: "**The order and the start are `capture`.**",
  orderNote: "The six phase rows are named for what they hold (`goto_southerntides_phase`, `gates_southerntides_phase`, `fallen_northerntides_phase`, `goto_tracker_phase`, `boss_tracker_phase`, `end_tracker_phase`). The live capture (Xbox 360, build 51539) of this same world shows them in that order: the Southern Tides first, then the Northern Tides, then the Tracker, with the end phase last. The earlier reading of this folder, the Northern Tides first, was an inference from the names and the capture contradicts it. The objectives seen going active, in order, are `pf_obj_goto_southerntides`, `pf_find_charge`, `pf_obj_goto_northerntides`, `pf_tracker_door_obj`, `pf_obj_goto_tracker`, `pf_obj_enter_tracker` and `pf_obj_disrupt_power`; the flow between them and inside each phase is ours.",
  bundleCount: 57, hits: "30 (and 27 hold nothing the strike needs)", ownCount: "Five",
  bundles: [
    ["strike_tracker", "0x14d36b1a", "the six phase rows (type 60), their objectives, triggers and volumes (76 rows)"],
    ["strike_tracker_northerntides", "0xebdaafc6", "the Northern Tides: Vex, cyclopes, Taken, skiffs, the spider tank, the cave, the carry prefab and the Blight prefabs (246 rows)"],
    ["strike_tracker_southerntides", "0x8e24a7e8", "the Southern Tides: the campus, the charge zone, the timotaurs and three carry prefabs (494 rows)"],
    ["strike_tracker_tracker", "0x9a907e17", "the Tracker: the harpies, the adds, the six relay carries and the boss (299 rows)"],
    ["strike_tracker_audio", "0xde6a20d5", "dialogue and audio sequences (12 rows, not scripted)"],
  ],
  patternNote: "The names follow the pattern `strike_<world suffix>` for the phase bundle (the world's own name), `strike_<suffix>_audio` and `strike_<suffix>_<region without underscores>` for the encounters (`northern_tides` becomes `northerntides`): the #506 scripts' `<world>_activity` and `enc_<region>_<name>` patterns, tried first, hit none of the strike's own bundles here. The other 25 matches are ambient and shared bundles that follow `enc_<region>_amb1`, `<region>_loot` and `<region>_materials`, and the region names (25 of the 27 slice sets' region hashes) were cracked from words of the row names. Each encounter bundle sits in the slice set of the region its name carries, which is the check that the match is not a hash coincidence (a hit on a name list this size can be one). Hit rate for the strike's own bundles: 5 of 5 (the phase bundle, the audio bundle and three encounters); the #506 scripts' `<world>_activity` pattern was tried and hit none; 30 of 57 bundles in all.",
  mapNote: "Order is `capture` (Xbox 360, build 51539, the same world; one run, so no timing is taken from it).",
  phases: [
    ["goto_southerntides_phase", "warp_ruins", 224, "none", "goto the Southern Tides (bound to its location row); the party starts in the public slice (224)"],
    ["gates_southerntides_phase", "southern_tides", 168, "`strike_tracker_southerntides`", "find, get and bring the charge: the campus, the charge zone, the carries, the timotaurs"],
    ["fallen_northerntides_phase", "northern_tides", 104, "`strike_tracker_northerntides`", "goto the Northern Tides, the Vex, cyclopes, Taken and the cave, the tracker door (the gate volume)"],
    ["goto_tracker_phase", "northern_tides", 104, "none", "goto the Tracker (bound to its location row)"],
    ["boss_tracker_phase", "tracker", 200, "`strike_tracker_tracker`", "enter (the reveal volume), disrupt the power (six relay carries and the adds), kill the ultra harpy"],
    ["end_tracker_phase", "tracker", 200, "none", "`set_activity_complete()`; the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions (`capture`, Xbox 360, build 51539, the same world): the start is `warp_ruins`, the public slice set 224, and the party then moves 224, 168, 104, 200. A goto objective is active in the slice before its destination and is done by a trigger volume in the destination, so `goto_southerntides_phase` plays in 224 and `goto_tracker_phase` in 104 (the slice the party leaves for the Tracker); `goto_tracker_phase` placed in 104 is read from that rule and not seen as such. The other phases play in the slice their names carry. The encounter bundles each sit in their own region's slice set.",
  replay: "`goto_southerntides_phase` begins at 0 s, `gates_southerntides_phase` 23, `fallen_northerntides_phase` 111, `goto_tracker_phase` 322, `boss_tracker_phase` 344, `end_tracker_phase` 475, `activity_complete` at about 478 s with 29 assists",
  openValues: "- The carry prefabs (`strike_tracker_carry.esu`): the objects are placed and the party is assumed to use the interact object once; how a carried object is held, moved and delivered to a receptacle is not written (the rows list the objects and a holder filter and nothing about the rules).\n- Which of the three faction variants of the campus and the charge zone a run gets (Fallen: no suffix or `_fallen`; `_vex`; `_taken`): the Fallen set is placed, ours.\n",
  notWritten: [
    "The Vex clouds, the warpgates, the Blight prefabs (the Taken, polyps and tendril clouds), the seven intro skiffs' flight, the Taken area effect, the turrets and the boss pillar's altar and monitor: the squads they own are not placed.",
    "The doors of the Southern Tides and the Tracker (devices), the wall and centre-avoidance objects, the beam and the pit floor, the boss's invulnerability hop-on, the 29 kill-volume triggers.",
    "The squad groups (`sg_*`: the rows list no children), the AI objectives (`obj_*` rows of type objective), the firing areas and the influencers.",
    "`po_left_behind` (a bare player objective with no lines), the shenanigans monitors and volumes, the ammo drops.",
    "The audio bundle (dialogue sequences and its trigger); the phase's `ap_*` action points.",
    "The two other faction variants of the Southern Tides' campus and charge zone; the Northern Tides' own carry prefab (the tracker door is read as the walk to the gate).",
    "Whether the strike starts in the Northern Tides or in the warp ruins (above).",
  ],
  members: 243, assists: 29, siblings: sib("strike_tracker"),
});

readme({
  world: "strike_oath", title: "The Wretched Eye", activity: 90, binder: "0x4786c0e0", binderName: ", the FNV-1 of `story_common`",
  orderNote: "The eight phase rows are named for what they hold: `phase_gotobunker`, `phase_hubbunker`, `phase_gotosilo`, `phase_hubsilo`, `phase_gotoboss`, `phase_boss`, `phase_midboss`, `phase_outro`. The names fix the pairs (a goto phase before its hub, the boss after the boss door, the outro last). Where the mid-boss goes is **inferred**: the bunker hub's second objective is `pobj_gotomidboss`, so the mid-boss follows the bunker and comes before the silo; the silo hub's lock is `pt_oath_locked_boss`, so the boss follows the silo.",
  bundleCount: 50, hits: "10", ownCount: "Four",
  bundles: [
    ["strike_oath", "0xf58ad78e", "the eight phase rows (type 60), their objectives, triggers and volumes (44 rows)"],
    ["enc_oath_bridge", "0xf5babc9e", "the bridge: the Fallen set and the Hive set (`sq_oath_h_*`) (72 rows)"],
    ["enc_oath_bunker", "0xf71dac2a", "the bunker: outside, inside, the halls, the mid-boss and the Hive set (`_b`) of all of them (303 rows)"],
    ["enc_oath_silo", "0xfa12681a", "the silo: four stages and their rooms, the boss (Korvik and the blind ogre), adds and the scan object (299 rows)"],
    ["strike_oath_audio", "0x128a5b29", "dialogue and audio sequences (24 rows, not scripted)"],
  ],
  patternNote: "Here the encounters are named `enc_<strike suffix>_<region>` (`enc_oath_bridge`), not `<region>_<strike>` and not with a `_portalN` suffix, and the phase and audio bundles are `strike_<suffix>` and `strike_<suffix>_audio` (hit rate for the strike's own bundles: 5 of 5; the #506 scripts' `<world>_activity` pattern hit none). Candidate patterns tried: `<prefix><region>_<suffix><tail>`, `<prefix><suffix>_<region><tail>`, `<prefix><region><suffix>`, with prefix in {none, `enc_`, `strike_`, `act_`, `amb_`, `encounter_`} and tail in {none, `_activity`, `_audio`, `_amb1`, `_loot`, `_materials`, ...}; only the strike's own five, the world binder `story_common` and the shared names (a graveyard loot and materials bundle, `enc_foundry_amb1`, `public_common`) hit, 10 of 50 in all. The other 40 hold no phase row and no squad of the strike's three regions as far as the slice sets show (the strike's own regions bridge, bunker and silo each list one encounter bundle, all found), and are read as the public-space bundles of the slice sets this world shares with other strikes; that reading is not checked bundle by bundle. Each encounter bundle sits in the slice set of the region its name carries, which is the check that the match is not a hash coincidence.",
  mapNote: "Order is read from the names of the phase rows (there is no capture to check it against).",
  phases: [
    ["phase_gotobunker", "bridge", 24, "`enc_oath_bridge`", "the Fallen hold the bridge, the reinforcement drop at its volume, to the bunker's dialogue trigger"],
    ["phase_hubbunker", "bunker", 32, "`enc_oath_bunker`", "outside, inside and the two halls' ambushes; then the way to the mid-boss (the inner door)"],
    ["phase_midboss", "bunker", 32, "`enc_oath_bunker`", "the mid-boss captain and his adds (the Fallen variant)"],
    ["phase_gotosilo", "silo", 128, "none", "goto the silo (the silo monitor)"],
    ["phase_hubsilo", "silo", 128, "`enc_oath_silo`", "four silo stages and their rooms, to the boss door's lock"],
    ["phase_gotoboss", "silo", 128, "none", "goto the boss room (the boss door's trigger)"],
    ["phase_boss", "silo", 128, "`enc_oath_silo`", "scan the ogre, kill Korvik and the blind ogre"],
    ["phase_outro", "silo", 128, "none", "`set_activity_complete()`; the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: each phase's `@phase` region is the region of the encounter it fights in (the goto phases of the silo and the boss play in the silo's slice, where their destination is). The start is `bridge`, a reading of ours: the compiler wants the start slice to be the slice of the first phase, and the first phase's fight is the bridge (the first encounter). The activity table's own start for this world is a stand-in (the first private slice set, `blast`), which has no encounter of the strike; the start here replaces it and has not been checked.",
  replay: "`phase_gotobunker` begins at 0 s, `phase_hubbunker` 83, `phase_midboss` 232, `phase_gotosilo` 275, `phase_hubsilo` 295, `phase_gotoboss` 457, `phase_boss` 477, `phase_outro` 560, `activity_complete` at about 563 s with 27 assists",
  openValues: "- Which of the two variants of each fight a run gets: every encounter of the world has a Fallen set and a Hive set (`_b` or `_h_` squads; `pobj_midboss_fallen` and `_hive`, `pobj_gotosilo_fallen` and `_hive`). The rows carry both and no rule picking one. The Fallen set is placed, ours.\n- The scan (`pobj_scanogre`): the scan object is placed with an interactable bound to it and the phase waits for one use; the scan's own rules are not in the rows.\n",
  notWritten: [
    "The Hive variants of every fight (the `_b` squads, `sq_oath_h_*`), their objective rows (`pobj_midboss_hive`, `pobj_gotosilo_hive`) and the Hive mid-boss's wizard.",
    "The tripwires, bone traps, nanite colonies, pheromone clouds, the three seraph turrets with their destruction hop-ons, the punisher and the blocker, the ammo drops.",
    "The bunker doors and the silo's seventeen doors (devices), the final panel, the chains, the ogre's invulnerability hop-on, the boss's four action points, the quarantine volume.",
    "The squad groups (the rows list no children), the AI objectives, the phase's lock triggers (`pt_oath_locked_outer`, `pt_oath_locked_inner`), the getting-hivey trigger, the fake door's action point.",
    "The audio bundle; the first phase's player monitor (`pm_bunker`) and location row (`bunker`), the boss room's volume and monitor.",
    "Whether the strike starts on the bridge (above).",
  ],
  members: 120, assists: 27, siblings: sib("strike_oath"),
});

readme({
  world: "strike_starfish", title: "Sepiks Perfected", activity: 91, binder: "0xf29221f5", binderName: " (a group of 20 rows; its name was not found among the names tried)",
  orderNote: "The eight phase rows are `phase00` to `phase07` and the order is their number. What each holds fixes its place: `phase00` goes from the rocket yard to the blast furnace (its volume is `tv_rocketyard_to_blast01`), `phase01` and `phase02` hold the refinery's triggers and an alarm, `phase04` has the ship-entry volume `tv_d9_ship_entry`, `phase05` the hangar door and the guards, `phase06` the boss kill objective and `phase07` only an objective. Which region and encounter each plays in (below) is read from those names and is **inferred**.",
  bundleCount: 52, hits: "11", ownCount: "Five",
  bundles: [
    ["strike_starfish", "0xaf096108", "the eight phase rows (type 60), their objectives, triggers and volumes (110 rows)"],
    ["enc_refinery_starfish", "0xb7d71df3", "the refinery: the playfight, the trash and the objective's rounds, with their Hive variants (696 rows)"],
    ["enc_blast_starfish", "0xe7a4c0c5", "the blast furnace: the ground Fallen, the shanks and the tank, with their Hive variants (366 rows)"],
    ["enc_ship_starfish", "0x7e83354d", "the ship: the guards and the servitor boss fight with the three cannons (176 rows)"],
    ["strike_starfish_audio", "0x85ecd423", "dialogue and audio sequences (44 rows, not scripted)"],
  ],
  patternNote: "The encounters are named `enc_<region>_<strike suffix>` (`enc_refinery_starfish`), the pattern of the first #506 strikes without the number, and the phase and audio bundles are `strike_<suffix>` and `strike_<suffix>_audio`. Hit rate for the strike's own bundles: 5 of 5 (the #506 scripts' `<world>_activity` pattern hit none); all names tried hit 11 of 52 bundles (the rest are the public-space bundles of the slice sets this world shares with its group, with names not found). Each encounter bundle sits in the slice set of the region its name carries (refinery 104, blast 0, ship 120), which is the check that the match is not a hash coincidence.",
  mapNote: "Order is the number in the phase rows' names (there is no capture to check it against). The region and encounter of each phase is inferred from what its rows are named.",
  phases: [
    ["phase00", "rocketyard", 112, "none", "goto the blast furnace (`rocketyard_to_blast`)"],
    ["phase01", "refinery", 104, "`enc_refinery_starfish`", "goto the refinery, then the trash and the playfight, to the central volume"],
    ["phase02", "refinery", 104, "`enc_refinery_starfish`", "the alarm: three Fallen rounds with the captain major, then the Hive and the suppressors"],
    ["phase03", "blast", 0, "none", "goto the blast furnace (its volume)"],
    ["phase04", "blast", 0, "`enc_blast_starfish`", "eliminate the Fallen (ground, shanks, tank) with the door object, to the ship entry volume"],
    ["phase05", "ship", 120, "`enc_ship_starfish`", "goto the ship, kill the guards at the hangar door"],
    ["phase06", "ship", 120, "`enc_ship_starfish`", "the servitor boss fight and the three cannons"],
    ["phase07", "ship", 120, "none", "the closing objective; `set_activity_complete()`; the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: the start is `rocketyard`, a reading of ours: the compiler wants the start slice to be the slice of the first phase, and `phase00` goes from the rocket yard to the blast furnace. The activity table's own start for this world is a stand-in (the first private slice set, `blast`), which is the region of `phase03` and `phase04` here; the start here replaces it and has not been checked. That the refinery's phases (`phase01`, `phase02`) come before the blast furnace's (`phase03`, `phase04`) although `phase00` goes to the blast furnace is the order of the numbers and is **inferred**: the alternative reading (the refinery's triggers are the later phases) is not excluded by the rows.",
  replay: "`phase00` begins at 0 s, `phase01` 23, `phase02` 132, `phase03` 241, `phase04` 263, `phase05` 368, `phase06` 413, `phase07` 497, `activity_complete` at about 502 s with 25 assists",
  openValues: "- Which variant of each fight a run gets: the refinery's and the blast furnace's squads exist twice (`_althive` for the Hive standing in), with no rule picking one. The plain set is placed, ours.\n",
  notWritten: [
    "The `_althive` variants of the refinery and the blast furnace (including three ogres and their dropships at the blast furnace) and their objective rows (`obj_*_althive`).",
    "The laser webs, the ghost scan cage, the Hive objects (95 in the refinery, 80 at the blast furnace), bone traps, tendril clouds, the seven seraph turrets and the interact turret, the ammo drops.",
    "The doors (devices) of the refinery and the hangar, the cheese-test monitors and volumes, the servitor's shield and invulnerability hop-ons, the soul effects, the boss teleport points, the kill volumes.",
    "The squad groups (the rows list no children), the AI objectives, the firing areas, the phase's `ap_*` action points, the phase's dialogue triggers (`pt_play_s01_*`, `pt_s01_xx40`) and the dialogue lines `m02_x20` to `m02_x60`.",
    "The countdown's encounter binding of `phase02` (row type 61).",
    "Which region the refinery and blast phases play in (above).",
  ],
  members: 131, assists: 25, siblings: sib("strike_starfish"),
});

readme({
  world: "strike_turtle_dlc03", title: "The Abomination Heist", activity: 92, binder: "0xf29221f5", binderName: " (a group of 20 rows; its name was not found among the names tried)",
  orderNote: "The bundle holds seven phase rows: `phase00_dark`, `phase00`, `phase01` to `phase05`. Six are played here, in the order of their numbers; what each holds agrees (the upper citadel's entrance in `phase00`, the lower citadel in `phase02`, the wormway in `phase03` and `phase04`, a location row and nothing else in `phase05`). `phase00_dark` is a second copy of `phase00`'s rows (the same objectives, triggers and volumes under its own name) and is **not played**: nothing in the rows says when a run would start in it (a darkness modifier is the obvious reading and is not evidence), so the host's phase list leaves it out and a run that wants it needs a rule this folder cannot write.",
  bundleCount: 29, hits: "16", ownCount: "Four", unnamed: "the launch tubes' bundle `0x43f9e8c3` (167 rows), which holds its own squads and triggers, shares no name with the patterns tried and is not scripted",
  bundles: [
    ["strike_turtle_dlc03", "0xe42df8e1", "the seven phase rows (type 60), their objectives, triggers and volumes (163 rows)"],
    ["enc_turtle_uppercitadel_dlc03", "0xa576c04e", "the upper citadel: the overlook, the lower hall, three wave rounds and the wave boss, with a Fallen set (450 rows)"],
    ["enc_turtle_lowercitadel_dlc03", "0x256fec07", "the lower citadel: the hall, the floor, the balcony, the skiff ambush, the agitators (287 rows)"],
    ["enc_turtle_wormway_dlc03", "0xf6337af2", "the wormway: the Fallen start and reinforcements and the ogre boss fight (234 rows)"],
    ["strike_turtle_audio", "0x8fe8b05f", "dialogue and audio sequences (42 rows, not scripted; note `turtle`, not `turtle_dlc03`)"],
  ],
  patternNote: "The encounters are named `enc_turtle_<region>_dlc03` (the strike's short name, then the region, then the DLC tag), the phase bundle is the world's own name `strike_turtle_dlc03` and the audio bundle is `strike_turtle_audio` (short name only). The #506 scripts' `<world>_activity` pattern hit none. Hit rate: 3 encounters found by a search over joins of the pieces `enc`, `turtle`, the region names and `dlc03` (the standard pattern list missed them because of the infix); the launch tubes' bundle was not found by the same search (spellings of launch tubes, tunnel, gate and bay were tried); all names tried hit 16 of 29 bundles. Each encounter bundle sits in the slice set of the region its name carries (upper citadel 96, lower citadel 40, wormway 112), which is the check that the match is not a hash coincidence.",
  mapNote: "Order is the number in the phase rows' names (there is no capture to check it against). Regions are inferred from what each phase's rows are named; `phase00` plays in the launch tubes (where this world's activity table puts its start, a stand-in) although its objectives go to the upper citadel.",
  phases: [
    ["phase00", "launchtubes", 24, "none (the launch tubes' bundle is not scripted)", "goto the upper citadel's entrance, the objective's entrance, use the door"],
    ["phase01", "uppercitadel", 96, "`enc_turtle_uppercitadel_dlc03`", "the overlook and the lower hall, three survive rounds with announce lines, kill the reinforcements and the wave boss"],
    ["phase02", "lowercitadel", 40, "`enc_turtle_lowercitadel_dlc03`", "goto the lower citadel's entrance while the hall, floor, balcony, skiffs and blockers fight"],
    ["phase03", "wormway", 112, "`enc_turtle_wormway_dlc03`", "three goto objectives (entrance, follow, push through the hall) with the Fallen of the wormway"],
    ["phase04", "wormway", 112, "`enc_turtle_wormway_dlc03`", "go to the ogre: the boss fight and its reinforcement waves"],
    ["phase05", "wormway", 112, "none", "`set_activity_complete()`; the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: the start is `launchtubes` (slice set 24), which is the activity table's own start for this world (a stand-in: the first private slice set) and the compiler wants the start slice to be the slice of the first phase. Whether a run really starts there is **open**.",
  replay: "`phase00` begins at 0 s, `phase01` 88, `phase02` 305, `phase03` 508, `phase04` 633, `phase05` 798, `activity_complete` at about 801 s with 40 assists",
  openValues: "- `phase00_dark`: not played (above).\n- Which of the Hive set and the Fallen set (`_fallen` squads) of the upper citadel a run gets: the Hive set is placed, ours. The lower citadel's rows hold both factions with no suffix to tell them apart; all are placed.\n- The countdown (`pf_countdown_survive`): the rows give three rounds of squads, three announce lines and a countdown encounter binding (a timer); how long the countdown runs is not in the rows, so the phase runs the three rounds and waits for them to be dead.\n",
  notWritten: [
    "`phase00_dark` (above), the launch tubes' encounter bundle (`0x43f9e8c3`: gate, court, tube and end squads and sixteen triggers; name not found) and the phase-00 dialogue triggers, the Hive door panel and the respiration points.",
    "The Fallen variant of the upper citadel (`_fallen` squads and the two `hive_fallen` mixes) and its objective rows.",
    "The seraph turrets with their destruction hop-ons, the bone traps, the tendril clouds, the ogre-roar, fly-by and room-b volumes, the cutter-platform objects and monitor, the grounded hop-on, the no-spawn and spawn-override volumes, the kill volumes, the ammo drops.",
    "The wormway's anti-camp squads and monitors, the stealth test squad, the damage hop-on and volumes, the phogoth proximity trigger, the boss room's quarantine volume, the dropship's enter and exit points.",
    "The squad groups (the rows list no children), the AI objectives, the firing areas, the wave-announce and ogre-roar lines' use beyond starting the announce lines.",
    "The countdown's encounter binding of `phase01` (row type 61).",
  ],
  members: 159, assists: 40, siblings: sib("strike_turtle_dlc03"),
});

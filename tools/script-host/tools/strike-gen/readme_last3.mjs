// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The READMEs of the last three strike worlds (strike_oyster, strike_dolphin_dlc03, strike_lobster), written with
// the template of readme.mjs (importing it also rewrites the four READMEs it owns, byte for byte as they are).
import { readme } from "./readme.mjs";

const TEST = "strikes_last3.test.mjs";
const sib = (me) => ["strike_oyster", "strike_dolphin_dlc03", "strike_lobster"].filter((x) => x !== me).map((x) => `\`${x}\``).join(", ");
const BINDER = " (a group of 20 rows; its name was not found among the names tried)";
const SHARED = "the other bundles of the export are the public-space and ambient bundles of the slice sets this world shares with other strikes (their `enc_<region>_amb1`, `_loot` and `_materials` bundles and the unnamed encounters of regions this strike's phases never name); that reading is not checked bundle by bundle.";

readme({
  world: "strike_oyster", title: "The Shadow Thief", activity: 555, binder: "0xf29221f5", binderName: BINDER, test: TEST, others: "other two strikes of the batch",
  originNote: "from the rows of the content export (the live capture, Xbox 360, build 51539, of the original world of this strike, `strike_vampire`, is applied by analogy, see below)",
  captureNote: "the live capture (Xbox 360, build 51539) of the **original** world of this strike, `strike_vampire`, shows the same phase order and the start in slice set 24; it is applied here by analogy and is labelled _capture of the original world, applied by analogy_ (the Taken King rework may differ). Nothing is captured of this reworked world itself",
  orderHead: "**The order is inferred from the rows, and the original world's capture agrees with it (analogy only).**",
  orderNote: "The eight phase rows carry no number and the bundle lists them in no order: `phase_launchtubes_main`, `phase_moonthrone_main`, `phase_moonbay_eye`, `phase_moonbay_pretank`, `phase_moonbay_tank`, `phase_moonbay_chase`, `phase_moonbay_boss`, `phase_moonbay_end`. Only the first and the last are fixed by their names with any force (the launch tubes are where the world starts and `end` closes), so the order is **inferred**: the throne and its ketch follow the launch tubes (the only two phases with a location row of their own besides the bay's `tank` and `boss`), then the bay in the order eye, pre-tank, tank, chase, boss, which is how a bay with an entrance (`pretank`: its entrance door), a tank (`tank`), a chase to the depot (`chase`) and a boss reads. Whether the eye comes before the pre-tank, and whether the throne comes before the bay at all, is not in the rows; the live capture of the original world (`strike_vampire`) shows the same order and the same start (slice set 24), applied here by analogy only.",
  bundleCount: 29, hits: "16", ownCount: "Five", unnamed: "three encounter bundles (`0x6e792092` in the launch tubes, `0xcc212d95` at the moon throne and `0xf35bc347` in the moon bay), which hold the strike's squads and triggers and share no name with the patterns tried: they are scripted by their group ids",
  bundles: [
    ["strike_oyster", "0xd55d4686", "the eight phase rows (type 60), their objectives, triggers and volumes (107 rows)"],
    ["bundle_6e792092", "0x6e792092", "the launch tubes (slice set 24): the gateway, the court, the tube and its objective squads, the pods, the siva turrets, the bone traps (259 rows; no name found; the file is named for the group id)"],
    ["bundle_cc212d95", "0xcc212d95", "the moon throne (slice set 64): the captain and the guard, the ships' crews, the boss (181 rows; no name found; the file is named for the group id)"],
    ["bundle_f35bc347", "0xf35bc347", "the moon bay (slice set 56): the eye, the bay, the tank, the chase, the boss fight and the end dregs, 82 anti-cheese objects (529 rows; no name found; the file is named for the group id)"],
    ["strike_oyster_audio", "0x068f6111", "dialogue and audio sequences (11 rows, not scripted)"],
  ],
  patternNote: `The phase and audio bundles are \`strike_oyster\` and \`strike_oyster_audio\` (the world's own name), as in the other strikes of this generator (hit rate for the strike's own named bundles: 2 of 2; the #506 scripts' \`<world>_activity\` pattern hit none). The three encounter bundles were looked for under \`enc_<region>_oyster\`, \`enc_oyster_<region>\`, \`strike_oyster_<region>\`, \`<region>_oyster\` and the same with the other short names and prefixes of the earlier strikes (and with the pieces of the rows' own names), for the three regions the phases name (\`launchtubes\` 24, \`moonthrone\` 64, \`moonbay\` 56: the names whose FNV-1 equals the slice sets' region hashes) and none was found. 16 of the 29 bundles have a name in all (the strike's two, \`public_common\` and the ambient \`enc_<region>_amb1\`, \`_loot\` and \`_materials\` bundles of the slice sets); ${SHARED} Each encounter bundle sits alone, beside its region's ambient bundle where there is one, in the slice set of the region it is scripted for (24, 64, 56), which is the check that the bundle is the region's.`,
  mapNote: "Order is inferred from the names of the phase rows and agrees with the live capture of the original world (`strike_vampire`, Xbox 360, build 51539; analogy only). The encounter of each phase is the bundle of its region; which squads belong to which phase of the bay is ours.",
  phases: [
    ["phase_launchtubes_main", "launchtubes", 24, "`bundle_6e792092`", "the gateway and court at their volumes; the kill-the-bowl objective with the pods, tube and objective squads; the exit volume"],
    ["phase_moonthrone_main", "moonthrone", 64, "`bundle_cc212d95`", "goto the ketch (volume), the captain's guard and the ships' crews, the boss at the teleport entry"],
    ["phase_moonbay_eye", "moonbay", 56, "`bundle_f35bc347`", "goto the eye (volume), the eye's squads and its boss"],
    ["phase_moonbay_pretank", "moonbay", 56, "`bundle_f35bc347`", "goto the bay (volume), the hall, the overlook's snipers and the bay's squads"],
    ["phase_moonbay_tank", "moonbay", 56, "`bundle_f35bc347`", "kill the tank (the tank and its drop)"],
    ["phase_moonbay_chase", "moonbay", 56, "`bundle_f35bc347`", "goto the depot (volume), the chase's squads"],
    ["phase_moonbay_boss", "moonbay", 56, "`bundle_f35bc347`", "kill the bay: the boss's escorts, the boss's tank, then the final boss"],
    ["phase_moonbay_end", "moonbay", 56, "`bundle_f35bc347`", "the end dregs, then `set_activity_complete()`; the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: each phase's `@phase` region is the region of its location row where it holds one (`launchtubes`, `moonthrone`, and `moonbay` for the tank and boss phases), and the moon bay's for the other four (they hold none, and a bay phase plays in the bay: inferred). The start is `launchtubes` (slice set 24), the region of the first phase, and the activity table also names slice set 24 for this world (as a stand-in: the first private slice set), so the two agree by chance; the live capture of the original world (`strike_vampire`) also starts in slice set 24, which supports the start by analogy only: whether this reworked strike starts there is not captured.",
  replay: "`phase_launchtubes_main` begins at 0 s, `phase_moonthrone_main` 169, `phase_moonbay_eye` 358, `phase_moonbay_pretank` 461, `phase_moonbay_tank` 583, `phase_moonbay_chase` 628, `phase_moonbay_boss` 670, `phase_moonbay_end` 755, `activity_complete` at about 779 s with 44 assists",
  openValues: "- Which of the two variants of each fight a run gets: every squad of the launch tubes, the throne and the eye and bay of the moon bay also has an `_alt` copy, with no rule picking one in the rows. The plain set is placed, ours.\n- What the `ketch` objective asks beyond reaching its volume, and where the boss of the throne stands relative to it, are ours.\n",
  notWritten: [
    "The `_alt` variants of every fight and their AI objectives (`obj_launchtubes_hive_alt`, `obj_moonthrone_*_alt`, `obj_moonbay_tank_alt`).",
    "The launch tubes' three siva turrets (power nodes, generators, mounts, destruction hop-ons), the six tendril clouds, the eighteen bone traps, the two control-point sets and the gate's door objects; the waypoint monitor and volume (`pm_waypoint`, `tv_waypoint`) and the phase's action points.",
    "The throne's non-combat boss, the two dropship squads with their enter and exit paths, the boss-flee performance, the boss teleport and non-combat states, the teleporter objects, the turret prefab, the five tendril clouds.",
    "The bay's doors (devices) and bubble shield, the 82 anti-cheese objects with their monitors and volumes, the teleports and their hop-ons, the damage and invulnerability hop-ons, the spider tank's state, the dropship passengers, the 28 tendril clouds, the control volume, the spawn-override volume and the kill volumes.",
    "The squad groups (the rows list no children), the AI objectives, the firing areas, the ammo drops, the music and dialogue volumes of the phase bundle (`tv_mns02_*`, `music_cue1_trigger_volume`, `first_boss_fight_trigger_volume`, `on_ketch_trigger_volume`, `final_fight_trigger_volume`) and the audio bundle.",
    "Whether the reworked strike's order and start differ from the original's (above: analogy only).",
  ],
  members: 188, assists: 44, siblings: sib("strike_oyster"),
});

readme({
  world: "strike_dolphin_dlc03", title: "The Will of Crota", activity: 561, binder: "0xf29221f5", binderName: BINDER, test: TEST, others: "other two strikes of the batch",
  originNote: "from the rows of the content export (the live capture, Xbox 360, build 51539, of the original world of this strike, `cosmo_portal_2`, is applied by analogy, see below)",
  captureNote: "the live capture (Xbox 360, build 51539) of the **original** world of this strike, `cosmo_portal_2`, is applied here by analogy and is labelled _capture of the original world, applied by analogy_ (the Taken King rework may differ). Nothing is captured of this reworked world itself",
  orderHead: "**The order is the number in the phase rows' names; the original world's capture agrees with it where it has a counterpart (analogy only).**",
  orderNote: "The nine phase rows are `phase00` to `phase07` and `phase03_trans`; the order is the number in their names, and what each holds agrees with the project's own `cosmo_portal_2` script (the same objective names `obj_r1_s2_strike2_phase0N_mM`, dome C's central console, the scan codes, the dialogue volumes, the awakening volume), which is read as an analogy and never as a capture of this world; the live capture of the original world (`cosmo_portal_2`) is the same kind of analogy. `phase03_trans` has no number to place it by: it holds a player trigger with no volume row (`pt_array`) and a location row `array`, so it is read as the transition at the array and placed **after `phase03`**, whose second objective goes to the same location. Placing it before `phase03` is not excluded by the rows, and the original world has no counterpart of it in its capture, so its place is still unconfirmed. The title is the activity table's (\"The Will of Crota\", the same title as `cosmo_portal_2`'s), not ours.",
  bundleCount: 49, hits: "28", ownCount: "Six",
  bundles: [
    ["strike_dolphin_dlc03", "0xb70dc6f3", "the nine phase rows (type 60), their objectives, triggers and volumes (110 rows)"],
    ["enc_dolphin_dome_c_dlc03", "0x7c0c3adf", "dome C: the Fallen ground floor, the majors, the dropships and drop squads, the Hive of the array, the trash and the basement's Hive (395 rows)"],
    ["enc_dolphin_dome_hive_dlc03", "0xf4ebf7bc", "the Hive dome: the ground, the hillside, the Fallen of the hill, the witch with five doppelgangers, the adds' waves and the last boss (569 rows)"],
    ["enc_dolphin_array_dlc03", "0x40852929", "the array (slice set 0): two Fallen overwatch squads, two Hive brawl squads and the Hive interior (21 rows)"],
    ["strike_dolphin_boss_chest", "0x78f5fe34", "the boss chest: one object row (not scripted)"],
    ["strike_dolphin_audio", "0x617e690d", "dialogue and audio sequences (12 rows, not scripted)"],
  ],
  patternNote: "The encounters are named `enc_dolphin_<region>_dlc03` (the strike's short name, then the region, then the DLC tag: the pattern of the Taken King strikes of #511 with the short name first), the phase bundle is the world's own name `strike_dolphin_dlc03`, the audio bundle `strike_dolphin_audio` (short name only) and the chest `strike_dolphin_boss_chest`. The #506 scripts' `<world>_activity` pattern hit none. Hit rate for the strike's own bundles: 6 of 6 once the pattern was found (the standard patterns missed the encounters because of the infix); 28 of the 49 bundles have a name in all. Each encounter bundle sits in the slice set of the region its name carries (array 0, dome C 72, Hive dome 80: `dome_c` and `dome_hive` are the FNV-1 of the names whose hashes the export gives as the regions of slice sets 72 and 80, as in `cosmo_portal_2`), which is the check that the match is not a hash coincidence. " + SHARED,
  mapNote: "Order is the number in the phase rows' names, the transition phase excepted (above); the live capture of the original world (`cosmo_portal_2`, Xbox 360, build 51539) agrees with the order by analogy only. Which squads belong to which phase of dome C is ours, set by analogy with `cosmo_portal_2` (the encounter of this world has other squads, so the assignment is not copied).",
  phases: [
    ["phase00", "dry_sea", 88, "none", "goto dome C (volume)"],
    ["phase01", "dome_c", 72, "`enc_dolphin_dome_c_dlc03`", "the ground floor's Fallen in four rounds, then the party upstairs and at the central console"],
    ["phase02", "dome_c", 72, "`enc_dolphin_dome_c_dlc03`", "the scan codes, the door, the phase-two squads, then the two majors"],
    ["phase03", "dome_c", 72, "`enc_dolphin_dome_c_dlc03`", "the three Fallen dropships' drop squads, the Hive of the array at its volume, then a goto bound to the `array` location"],
    ["phase03_trans", "array", 0, "`enc_dolphin_array_dlc03`", "the array's squads at the spawn volume; the player trigger bound to the `array` location"],
    ["phase04", "dome_c", 72, "`enc_dolphin_dome_c_dlc03`", "the last squad, the Hive and Fallen trash at the two trash volumes, the basement's Hive, then the way to the dome"],
    ["phase05", "dome_hive", 80, "`enc_dolphin_dome_hive_dlc03`", "the ground Hive, the Fallen of the hill and the hillside at their volumes"],
    ["phase06", "dome_hive", 80, "`enc_dolphin_dome_hive_dlc03`", "the witch, five doppelganger rounds with the adds' waves, the last boss"],
    ["phase07", "dome_hive", 80, "none", "`set_activity_complete()`; the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: the start is `dry_sea` (slice set 88), a reading of ours by the analogy of `cosmo_portal_2` (whose capture put the party there): `phase00`'s objective goes to dome C. The activity table's own start for this world is a stand-in (the first private slice set, `array`, 0), which is the region of `phase03_trans` here; the start here replaces it and has not been checked. `phase03_trans` plays in the array because its location row is the array (inferred); `phase04` plays in dome C (inferred: its trash volumes are in dome C's bundle), so a run that follows the order here leaves dome C for the array and comes back: whether `phase03_trans` really sits between `phase03` and `phase04` is **open**. A second open point from the capture of the original world (analogy only): there `phase04`'s objective is active in the array (slice set 0) and the party then goes to the Hive dome (80), not back to dome C (72), so `phase04` here playing in dome C is **open**, and is likely to be the array or a transit to 80.",
  replay: "`phase00` begins at 0 s, `phase01` 23, `phase02` 192, `phase03` 298, `phase03_trans` 463, `phase04` 505, `phase05` 690, `phase06` 974, `phase07` 1254, `activity_complete` at about 1257 s with 65 assists",
  openValues: "- Which of the Hive and Fallen sets stands where in dome C is ours (the rows say neither): the basement's Hive is placed with `phase04`, the array's Hive with `phase03`.\n- The witch's rounds: which squads come with which doppelganger, and the three waves of adds with the rounds (round 1, 3 and 5) and the thralls with round 4, are ours.\n",
  notWritten: [
    "The Fallen dropships' flight (pilots, enter and exit control-point sets) and the Hive ship's commands; the lasers' and blocking grids' behaviour and nutblocks; the shrieker spawn objects; the pheromone and tendril clouds; the ammo drops.",
    "The squad groups (the rows list no children), the AI objectives (`obj_*` rows of type objective, the witch intro, battle and doppelganger ones among them), the firing areas, the kill volumes, the Ghost prefabs (`pf_strike_ghost01`, `pf_strike_ghost02`) and the scan the first objective of `phase01` points at (an object import and a nav point).",
    "The phases' action points and nav points, the dialogue prefab of `phase04` (`pf_md_020_30`) and the dialogue triggers of the audio bundle, the flame sequences, the boss's invincibility and debuff-removal hop-ons, the Hive lock and arena door controller objects, the reinforcement timer, the skiff's four commands, the teleport.",
    "The boss chest bundle; the countdown-like encounter bindings and objective imports (row type 61) of `phase01` and `phase04`.",
    "Whether `phase03_trans` sits where it does and where `phase04` plays (above), and whether the strike starts in the dry sea.",
  ],
  members: 334, assists: 65, siblings: sib("strike_dolphin_dlc03"),
});

readme({
  world: "strike_lobster", title: "The Nexus", activity: 558, binder: "0xf29221f5", binderName: BINDER, test: TEST, others: "other two strikes of the batch",
  originNote: "from the rows of the content export, with its phase order, start and slices taken from the live capture (Xbox 360, build 51539) of the original world of this strike (`venus_portal_1`) by analogy",
  captureNote: "the phase order, the start slice (the public slice set 120) and the slice sequence 120, 56, 40, 216 come from the live capture (Xbox 360, build 51539) of the **original** world of this strike, `venus_portal_1`, which has the same slice table and the same five phase names; the label is _capture of the original world (venus_portal_1), applied by analogy; the Taken King rework may differ_. Nothing is captured of this reworked world itself",
  orderHead: "**The order and the start are `capture` of the original world, applied by analogy.**",
  orderNote: "The five phase rows carry no number and the bundle lists them in no order: `ruins_phase`, `dig_site_phase`, `engineering_trans_phase`, `engineering_phase`, `end_phase`. The live capture (Xbox 360, build 51539) of the original world (`venus_portal_1`, the same slice table and the same five phase names) shows `engineering_phase`, then `engineering_trans_phase` (the walk from engineering to the dig site, whose location row is the dig site and whose bubble monitor is the dig site's), then `dig_site_phase`, then `ruins_phase`, with `end_phase` last: that order is used here. It is applied by analogy; the Taken King rework may differ. The earlier reading of this folder (the dig site first, from the row names) is replaced. The title in the activity table is the table's (\"The Nexus\"; the 2014 table named venus_portal_1 for it).",
  bundleCount: 56, hits: "33", ownCount: "Five",
  bundles: [
    ["strike_lobster_activity", "0x4b971033", "the five phase rows (type 60), their objectives, triggers and volumes (82 rows)"],
    ["enc_dig_site_lobster", "0xf9e63eee", "the dig site: ten strike waves, the pad's counter squads, the carry prefab (193 rows)"],
    ["enc_engineering_lobster", "0x022bd5c5", "engineering: the two floors' Fallen and the eight objective squads (208 rows)"],
    ["enc_ruins_lobster", "0x0f9ce1f1", "the ruins (slice set 216, `vex_ruins`): the ledge, the warp storms, the strike waves, the ultra hydra and its guards, the relics and the wells of light (272 rows)"],
    ["strike_lobster_audio", "0x2667ec3a", "dialogue and audio sequences (30 rows, not scripted)"],
  ],
  patternNote: "The encounters are named `enc_<region>_lobster` (`enc_dig_site_lobster`, `enc_engineering_lobster`, and `enc_ruins_lobster`: the ruins' region is `vex_ruins` but the bundle says `ruins`), the phase bundle is `strike_lobster_activity` (not the world's own name: the #506 scripts' `<world>_activity` pattern, with the `strike_` world name) and the audio bundle is `strike_lobster_audio`. Hit rate for the strike's own bundles: 5 of 5; 33 of the 56 bundles have a name in all. Each encounter bundle sits in the slice set of its region (dig site 40, engineering 56, vex ruins 216: the names whose FNV-1 equals the slice sets' region hashes), which is the check that the match is not a hash coincidence. " + SHARED,
  mapNote: "Order is `capture` of the original world (`venus_portal_1`, Xbox 360, build 51539), applied by analogy. Which squads belong to which objective of a phase is ours.",
  phases: [
    ["engineering_phase", "(public slice set)", 120, "`enc_engineering_lobster`", "goto engineering (bound to the phase's location row), the floors' Fallen, kill the objective squads; the first phase, in the start slice"],
    ["engineering_trans_phase", "engineering", 56, "none", "the walk from engineering to the dig site: done when a player is in the dig site's bubble monitor"],
    ["dig_site_phase", "dig_site", 40, "`enc_dig_site_lobster`", "goto the dig site, the carry (use the interact object), the pad's counter squads, the strike waves"],
    ["ruins_phase", "vex_ruins", 216, "`enc_ruins_lobster`", "goto the ruins, the ledge, the warp storms and strike waves, kill the ultra hydra and its guards"],
    ["end_phase", "vex_ruins", 216, "none", "`set_activity_complete()`; the lifetime's `end_game(30)`"],
  ],
  regionNote: "Regions: the start is the public slice set 120 (the region has no name found, so the script writes its region hash `0x1AD5E415`), and the party then moves 120, 56 (engineering), 40 (dig site), 216 (vex ruins): `capture` of the original world, applied by analogy. Which phase plays in which slice is **inferred** from that sequence: the first phase (its goto is active in 120 and ends in engineering) plays in the start slice, the transition in engineering, the dig site phase in the dig site, the ruins phase and the end phase in the ruins. The activity table's own start for this world is a stand-in (the first private slice set, `archive`, 0), which has no encounter of the strike; the start here replaces it.",
  replay: "`engineering_phase` begins at 0 s, `engineering_trans_phase` 68, `dig_site_phase` 91, `ruins_phase` 198, `end_phase` 412, `activity_complete` at about 415 s with 24 assists",
  openValues: "- Which of the plain set and the Taken set (`_taken` squads) of each fight a run gets: the rows hold both and no rule picking one. The plain set is placed, ours.\n- The carry prefab (`strike_lobster_carry.esu`): the objects are placed and the party is assumed to use the interact object once; how a carried object is held, moved and delivered to a receptacle is not written (the rows list the objects and a holder filter and nothing about the rules).\n- What the ruins' `word_objective` and `relic_objective` ask beyond their names is not in the rows; they run the ledge's squads and the strike waves, ours.\n",
  notWritten: [
    "The Taken variant of every fight (`_taken` squads) and of the objectives (`kill_squad_engineering_taken`, `obj_dig_site_taken`, the ruins' and engineering's Taken objectives); the Blight prefabs (Taken, polyps and tendril clouds) of all three encounters.",
    "The ruins' four relics (shatter and well hop-ons), three wells of light with their monitors and volumes, four Vex block doors, rings, aperture and steps, the quarantine and numbered monitors and volumes, the boss's invincibility, shield and void-mark hop-ons and the safe volume.",
    "The dig site's pad prefab (altar, volume, monitor), the Vex clouds, the door device and the music and shenanigans volumes; engineering's bubble monitor and the phase's portal end door.",
    "The mines, turret prefabs, ammo drops and candy objects of all three bundles, the squad groups (the rows list no children), the AI objectives, the firing areas and the kill volumes; the phases' action points and nav points; the audio bundle.",
    "Whether the reworked strike's order, start and slices differ from the original's (above: analogy only).",
  ],
  members: 120, assists: 24, siblings: sib("strike_lobster"),
});

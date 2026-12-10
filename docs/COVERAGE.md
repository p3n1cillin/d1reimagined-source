# Full-game coverage matrix (12 November 2026)

One row per player-facing system of Destiny 1 as it stood in Year 3 (Rise of Iron), against what
this project serves for PS4 build 56578. It is the reference for the integrated native test and
for the fixing phase after it. Every system D1 had is listed, built or not.

**Most rows below are offline only.** About twenty build streams merged on 5–6 November (#304–#327).
Each was built and unit-tested on its own behind an off-by-default knob. The integrated native test
([full-game test](full-game-test.md), [`full-game.env`](../ps4/profiles/full-game.env)) ran them
together on 6 November ([results](../notes/ps4-56578-full-game-test-2026-11-06.md)): the reveal played
from the scripts, the Director launched Restoration, and the Guardian spawned in its public bubble and
on A Guardian Rises' highway. Later runs added character creation, The Speaker, The Awoken, the
reveal's hand-off to Tower North, the sight reticle, settings persistence, and A Guardian Rises' own
scripted ending through the rewards screen to the Tower. A row says "native" in
its Tested column only where a note names the run. The rows were not all re-read after those runs:
where a row says "unit" and a note below says otherwise, the note wins, and the row is marked.
Where a system was seen in a native run before the build-out, the Tested column says
"baseline native" and names the run. That run used the older, step-driven servers, so the new
code path for that system has still not run.

**Merged since:** #328 (live patrol, public events and Tower captures) and stream O3 (#330). The lab's
emulator is the fork's `d1` branch at 73ef311, built locally as 1ac34e4 ([account settings note](../notes/ps4-56578-account-settings-2026-11-12.md)).

Section 21 is the whole-game register: every system and every activity index with a state, its evidence, the next step and the Bungie architecture, mirrored in [`ps4/status/coverage.tsv`](../ps4/status/coverage.tsv).

## How to read it

| Column | Values |
|---|---|
| Built | **yes**: the server or emulator side exists for the whole system as D1 had it. **partial**: some of it. **no**: nothing yet. |
| Source of truth | Where the system's values come from. **verified**: the game's own data, checked (the owned 56578 executable or content, or Bungie's manifest and patch notes). **capture**: the private Xbox 360 live captures (build 51539; [notes](../notes/d1-live-captures-2026-11-05.md)). **community**: community collation or D1 knowledge (the Cryptarch guide, DIM). **placeholder**: a labelled stand-in. **n/a**: no game values involved. A row can name several. |
| Knob | What switches it on in `full-game.env`. "lab-base" means the base session serves it (`lab-base.env`). "–" means no knob. |
| PR(s) | Source-repository PRs (#NNN), fork PRs ("fork #N") or streams. "earlier" is work before #304. |
| Tested | **unit**: unit and offline tests only. **baseline native**: seen in a native run with the pre-build-out servers. **none**. |

## 1. Sign-on and characters

| System | Built | Source of truth | Knob | PR(s) | Tested | Known gaps and evidence needed |
|---|---|---|---|---|---|---|
| Platform sign-on (shadNet PSN, auth, content manifest, BAP sign-in) | yes | verified (the owned build's manifest and codecs) | lab-base | earlier | baseline native (every lab run) | Contained lab network only. |
| Character select and the served Guardian | yes | verified (family 3/4 objects); the Guardian is a lab fixture (Titan, level 40, Light 385) | lab-base; `D1_STORE=1` serves it from the store after the first sign-on | earlier, #307 | baseline native (fixtures); store path unit | The store's first serve matches the fixtures byte for byte in a unit test only. The character screen shows a black silhouette, and Intellect, Discipline and Strength read 0. |
| Character creation and deletion (501, 502, 504) | partial | verified: 501's layout, each class's preload lists; placeholder: the starting grant | `D1_SOCIAL=1`; `D1_STARTING_KIT` unset (empty) | #308, #309, #318, #322 | native: a Titan, a Hunter and a Warlock created in the lab (runs new1 to new6, cf2, 7–8 Nov; [notes](../notes/ps4-56578-character-creation-2026-11-07.md)); deletion unit | Each created Guardian went on to the prologue and A Guardian Rises. A preload list is not a proven server grant: a capture of a creation settles it. The creation preview is empty and the screen is a black silhouette (F47), so the chosen look is unconfirmed. Deletion has not been run. |
| Three characters per account | partial | verified (record schema) | `D1_STORE=1` | #307 | unit | One character is served. Account-owned reward counters are kept per character (integration review 26). |
| A new Guardian at level 1 in starter gear | partial | verified (level and item curves) | not in full-game (lab-base serves level 40) | earlier, #51 | baseline native (level1-run2, 3 Nov; [notes](../notes/ps4-56578-level1-2026-11-02.md)) | Not the default. Post-game pushes still carry Light 385. The full-game store seeds from the geared Guardian. |
| Appearance (501 identity, 506 change) | partial | verified (layout); the selectors' meanings are unknown | – | #308, #318 | unit (codec only) | 506 is not served. Palette, face and marking selectors are unknown. |

## 2. Client, emulator and PC

| System | Built | Source of truth | Knob | PR(s) | Tested | Known gaps and evidence needed |
|---|---|---|---|---|---|---|
| Emulator boot and runtime (fork `d1`) | yes | n/a | – | fork #6, #19; lab emulator 7b9202fd (tree of fork `d1` 7aec94f6, upstream 9e69bc0b; 30 Nov) | baseline native | Load on the host machine freezes the client (6–24 s gaps, the game's block detector; [lab stalls](../notes/ps4-56578-lab-stalls-2026-11-05.md)). Nothing heavy may run beside a test. |
| Fatal-path stability: exception handlers, clean exit, hitch halt | yes | verified (the game's handlers and its `ud2` halt, read from the executable) | `?D1_EXCEPTION_HANDLERS=1`, `?D1_CLEAN_EXIT=1`, `?D1_HITCH_HALT=0` | fork #8 | unit | Not in the deployed emulator, so the launcher drops these knobs. Needs the boot-log lines in [the full-game test](full-game-test.md#fork-8-the-pc-client). |
| Renderer fidelity | partial | n/a | – | earlier (colour-LUT cache fix) | baseline native | Characters and wider scene coverage; combined stability. |
| Sight reticle (F53) | yes | n/a | `D1_STENCIL_CLEAR_MASK=1` (full-game; baseline off) | fork 16, #379 | native: the reticle draws when aiming (gh40, gh41, 12 Nov, fork 81edaea; [notes](../notes/ps4-56578-sight-reticle-f53-2026-11-12.md)) | The glass overlays were not checked separately. |
| The Ghost over the palm (F54) | no | n/a | – | #383 (note only) | native: the fault is seen in gh42 to gh47 (12 Nov); **open** ([notes](../notes/ps4-56578-ghost-palm-f54-2026-11-12.md)) | Outdoors the open hand and Ghost stay until the first weapon; in the Wall the player's Ghost is drawn. Cause unknown. |
| Per-draw CPU cost and frame rate | partial | n/a (the saving is an estimate) | `?D1_DRAW_FAST=1`, `?D1_DRAW_STATS=1`, `?D1_GPU_WAIT_YIELD=1` | fork #7, #112 | baseline native: 34–38 fps in heavy scenes; #7 unit | Estimated 5–15% of the command processor's time. Needs the A/B in [the full-game test](full-game-test.md#fork-7-the-draw-path). |
| Frame-rate targets and resolution (native Settings → Display) | yes | verified (the game's own settings screen) | lab-base | fork #6 | baseline native ([settings](../notes/ps4-56578-native-video-settings-2026-11-03.md), [rates](../notes/ps4-56578-frame-rate-2026-11-02.md)) | The added labels are English only. A no-jump ledge drop and other weapons' cadence are unchecked. |
| One-command full-game launcher and profiles | yes | n/a | the profile | #320, #323, #327 | unit (profile tests, dry run) | Never launched for a full run. |
| An installable release | no | – | – | – | none | Contributors supply their own build and inputs. |

## 3. Orbit and the Director

| System | Built | Source of truth | Knob | PR(s) | Tested | Known gaps and evidence needed |
|---|---|---|---|---|---|---|
| Orbit (load, Set Destination, announcements) | yes | verified | lab-base | earlier | baseline native (cine-live13 arrived in orbit with "Crucible Unlocked") | – |
| Director rules: launch, join and visibility (653 programs) | partial | verified (all 653 launch programs and 28 shared groups) | `D1_SOCIAL=1` | #309, #322 | unit | The server-side predictor reads every unlock value as zero. What the Director lists still follows the served unlock flags. |
| Activity → world binding | partial | verified (the client's own activity table names each activity's world: 477 generated); capture (57 cross-checked, all agreeing with the client's table) | `D1_AH_WORLDS`; `D1_AH_WORLDS_ACTIVITIES=all` | #314, stream Q | unit (`tests/all_worlds.rs`: every bound activity plans; 330 frames build natively in 0.2 s) | 534 of 653 activities have a world. The 119 without one name none: 82 playlists, 24 Private Match modes, 10 credits and cinematics, three rows naming 2014 bundles with no scenario. 235 starts are stand-ins (the first private slice set). Generated lists carry default values. None has been served in the lab; the hand rows (164, 165, 168, 0, 410, 416) win. [worlds note](../notes/ps4-56578-worlds-2026-11-05.md). |
| Launch requirements (fireteam size) | partial | verified (`minParty`/`maxParty`) | `D1_MP=1` | #312 | unit | – |
| Insertion points | partial | verified (`insertion-points.tsv`) | – | #314 | unit | The host sends no transition name, so the client always takes `default`. |
| Story progression: CONTINUE and the next activity | partial | verified (profile field [6]); 2014 table (`next=`) | `D1_STORE=1`, `D1_REWARDS=1` | earlier, #324, #327 | baseline native: CONTINUE 164 → 165 ([29 Oct](../notes/ps4-56578-continue-tower-2026-10-29.md)); native: 165 → Tower North by the client's own launch (run rev11, 8 Nov, through the lab's step schedule; [notes](../notes/ps4-56578-reveal-tower-2026-11-08.md)) | The hand-off needed the Towers in `D1_AH_TEAM0_ACTIVITIES`. Only 165 has a `next=`. It has not been seen from the real mission scripts' completion. |
| Ships and sparrows (vehicle bucket) | partial | verified | lab-base | earlier | baseline native (bucket equips) | Sparrow use in patrol has not been run. |

## 4. Story missions and cinematics

| System | Built | Source of truth | Knob | PR(s) | Tested | Known gaps and evidence needed |
|---|---|---|---|---|---|---|
| Missions driven by Destiny's own scripts (sidecar and bridge) | partial | restored 56578 scripts (Fukugen Daihon; a local input, unlicensed) on verified content | `D1_AH_SCRIPTS=1`, `D1_AH_SCRIPTS_SIDECAR`, `D1_AH_SCRIPTS_ACTIVITIES`, `D1_SCRIPTS_DIR`, `D1_BUNDLES_DIR` | #310, #319, #324, #327 | unit (a deterministic replay of 164 and 165); native: the reveal (fg2g) and A Guardian Rises to the rifle and the Divide (agr22, agr24) played from the scripts, 6–7 Nov ([full-game test](../notes/ps4-56578-full-game-test-2026-11-06.md)) | The bridge's table lists every bound PvE activity (473: story, cinematic, quest, strike, raid, arena); 250 name a world no restored script starts, which the sidecar serves as a start-only stub on its content bundles (stream Q). Timer, hard-wipe and object-filter rows are refused. One bridge per connection, so a fireteam runs N copies (review 9, 10). BullShcript answers natives with 01.29 semantics. [Story missions](../notes/ps4-56578-story-missions-2026-11-05.md). No run with the real scripts has reached A Guardian Rises' own completion: the hangar's Fallen never appeared (F46) and the scripted player dies before it. |
| Missions driven by step schedules (the earlier route) | partial (164, 165, 167 and 186) | capture and memory reads | lab-base (`D1_AH_MISSION_STEPS`) | earlier | baseline native (sense116: all of A Guardian Rises; cine-live13: 165); native (spk3, spk7: 167; awk5: 186, 7 Nov; [Speaker](../notes/ps4-56578-speaker-2026-11-07.md), [Awoken](../notes/ps4-56578-awoken-2026-11-07.md)) | Perching Fallen, the Ghost's performances and dialogue fidelity; some cutscenes skipped. |
| Completion and post-game (965, lifetime 6 → 7/8, reward screens) | partial | verified (965 body decoded, #318; the rewards screen's player rows are the host's kind-15 scoreboard row, #390); capture (lifetime order); placeholder (A Guardian Rises' 900 XP, the counters and session id) | `D1_REWARDS=1`, `D1_STORE=1`, `D1_AH_SCRIPTS_SCOREBOARD=1` | #318, #324, #327, #389, #390 | native: A Guardian Rises' scripted ending → outro → ACTIVITY REWARDS → CONTINUE → reveal → Tower (gh64, started at the last phase); the player's row with kills and deaths (sb2) | Precision kills are not counted (no client incident); the REWARDS column's item slots are empty. `D1_AH_SCRIPTS_MISSION_PHASE` stays off (meaning unknown). |
| Enemies and squads | partial | verified (squad states, cells) | lab-base; script bridge | earlier, #324 | baseline native (the Breach's waves) | Combat runs on the clients. Squad task and roster fields have no map. |
| Objective banners (NEW MISSION repeats) | yes | capture (build 51539 traffic) | `D1_AH_OBJECTIVE_INCOMING_MODE=2` (full-game; baseline off) | #384 | native: run gh51, build 56578, emulator 1ac34e4: across 80 sampled frames from spawn to after the rifle pickup no NEW MISSION banner appeared, and ENTER THE WALL, FIND A WEAPON, GRAB THE RIFLE and FIGHT THROUGH THE WALL all did (per #384's body); unit (305 host tests) | Sampled frames only. |
| Every mission and cinematic | – | see below | – | – | – | – |

The 78 story, cinematic and quest missions with a bound world (201 activities), from the generated
[`scripts/activities.txt`](../ps4/fixtures/56578/scripts/activities.txt) and stream K's offline
replay. "Phases" is phases reached of phases written in 600 s of synthetic play, which measures
the driver, not a player. Every row loads in the default full-game profile
(`D1_AH_WORLDS_ACTIVITIES=all`, stream Q). "none (start-only stub)": no restored script starts the
world, so the sidecar serves it on its content bundles alone; "restored (not replayed)": a script
exists but stream K's replay did not cover the world.

| Mission | Index | Kind | World | World evidence | Script | Phases, end (offline) | Native |
|---|---|---|---|---|---|---|---|
| A Guardian Rises | 164 | story | `act_cosmo_m0_highway` | cross-checked | written | 5/7, no end | baseline (step-driven) |
| A Guardian Rises (the reveal) | 165 | cinematic | `cine_reveal` | cross-checked | written | 2/2, ends | baseline (step-driven) |
| Restoration | 166, 606 | story | `act_cosmo_m0_5_hangar` | cross-checked | written | 1/3, no end | loads with the live mission host's list (rst8), first objective RECON THE CRASH SITE shows (rst11, rst13; #392, #394, #395; with the 56578 scripts and readiness on the loaded sense: rst17); its interaction ("Deploy Ghost" at the crash site) reaches the mission script and the Ghost scans the wreck (rst25, #407); its last phase from the hangar completes, the rewards screen shows and CONTINUE goes to orbit (rst29, #409, started at that phase); the middle phases not played through |
| The Speaker | 167 | cinematic | `cine_speaker` | cross-checked | stub (runs from a step schedule) | – | plays end to end (spk3, spk7, 7 Nov) |
| The Dark Within | 168, 169, 607 | story | `act_cosmo_m1_dome_a` | cross-checked | written | 1/3, no end | public start and hard-wipe row as live (dw2, dw3); phase 1 in the dome loads (dw5, #409); whole in game with the lab assist (mw168, 4 Dec) |
| The Warmind | 170, 171, 608 | story | `act_cosmo_m2_dome_c` | cross-checked | written | 3/5, no end | none |
| The Last Array | 172, 173, 520, 578 | story | `act_cosmo_m4_dome_c` | cross-checked | written | 1/4, no end | whole in game with the lab assist, 29 releases (mw172b, 5 Dec) |
| The Dark Beyond | 174, 175, 609 | story | `act_moon_m1_launchtubes` | cross-checked | written | 2/9, no end | whole in game with the lab assist (mw174, 4 Dec) |
| The World's Grave | 176, 177, 610 | story | `act_moon_m3_lowercitadel` | cross-checked | written | 2/5, no end | whole in game with the lab assist, 13 releases (mw176b, 5 Dec) |
| The Sword of Crota | 178, 179, 521, 579 | story | `act_moon_m4_uppercitadel` | cross-checked | stub | – | in game, 5 Dec (wh178): the start-only stub started no phase |
| Chamber of Night | 180, 181, 522, 580 | story | `act_moon_m5_strength` | cross-checked | written | 7/8, no end | whole in game with the lab assist (mw180, 4 Dec) |
| Shrine of Oryx | 182, 183, 523, 581 | story | `act_moon_m6_reactor` | cross-checked | stub | – | in game, 5 Dec (wh182): the start-only stub started no phase |
| A Stranger's Call | 184, 185, 616 | story | `act_venus_m01_engineering` | cross-checked | written | 4/6, no end | none |
| The Awoken | 186 | cinematic | `act_cinematic_queen_101` | cross-checked | stub (runs from a step schedule) | – | plays end to end (awk5, 7 Nov) |
| Ishtar Collective | 187, 188, 617 | story | `act_venus_m02_southern_tides` | cross-checked | stub | – | in game, 5 Dec (wh187): the start-only stub started no phase |
| The Archive | 189, 190, 524, 582 | story | `act_venus_m05_vault` | cross-checked | stub | – | in game, 5 Dec (wh189): the start-only stub started no phase |
| Scourge of Winter | 191, 192, 525, 583 | story | `act_venus_m06_ketch` | cross-checked | stub | – | in game, 5 Dec (wh191): the start-only stub started no phase |
| Eye of a Gate Lord | 193, 194, 526, 584 | story | `act_venus_m07_northern_tides` | cross-checked | written | 1/5, no end | none |
| A Key Awaits | 195 | cinematic | `act_cinematic_queen_102` | cross-checked | stub | – | none |
| Exclusion Zone | 196, 197, 618 | story | `act_mars_m01_valley` | cross-checked | written | 3/6, no end | whole in game with the lab assist, 18 releases (mw196h, 5 Dec) |
| The Buried City | 198, 199, 527, 585 | story | `act_mars_m03_penthouse` | cross-checked | stub | – | in game, 5 Dec (wh198): the start-only stub started no phase |
| The Garden's Spire | 200, 201, 528, 586 | story | `act_mars_m05_warbase` | cross-checked | written | 3/9, no end | none |
| A Rising Tide | 202, 203, 529, 587 | story | `act_mars_m06_subway` | cross-checked | written | 2/8, no end | whole in game with the lab assist, 21 releases (mw202h, 5 Dec) |
| The Black Garden | 204, 205, 530, 588 | story | `act_mars_m07_lowergarden` | cross-checked | written | 4/10, no end | whole in game with the lab assist (mw204, 4 Dec) |
| A Hero's Return | 206 | cinematic | `cine_end` | cross-checked | stub | – | none |
| Fist of Crota | 207, 208, 611 | story | `quest_bonzo_dlc01` | cross-checked | written | 2/2, no end | whole in game with the lab assist (mw207h45, mw207h150, and mw207fix, mw207fix2 from #504 with only its default 60 s start delay (full-game.env value), no extra lab hold, 5 Dec) |
| Siege of the Warmind | 209, 210, 531, 589 | story | `act_cosmo_m6_rasputin` | cross-checked | stub | – | in game, 5 Dec: wh209 crashed before any phase; wh209t (test emulator) crashed at eboot+0x4cd7ea, the deferred-command handle-pool release family; open |
| The Wakening | 211, 212, 532, 590 | story | `act_moon_m7_selection` | cross-checked | stub | – | in game, 5 Dec (wh211): the start-only stub started no phase |
| Ritual of Sacrifice | 213, 612 | quest | `quest_screw_dlc01` | generated | none (start-only stub) | – | none |
| A Kell Rising | 214, 215, 613 | story | `mission_pursuit` | cross-checked | written | 5/5, ends | none |
| The Ruling House | 216, 217, 533, 591 | story | `mission_pact` | cross-checked | written | 5/5, ends (one thread failure: a BullShcript hash collision) | none |
| Queen's Ransom | 218, 219, 534, 592 | story | `mission_traitor` | cross-checked | written | 2/6, no end | whole in game with the lab assist, 32 releases (mw218h, 5 Dec) |
| The Silent Fang | 220, 221, 614 | story | `quest_infidel` | cross-checked | written | 3/4, no end | none |
| The Archon-Slayer | 222 | quest | `quest_nightcrawler` | generated | authored (story batch 13) | offline only, with the lab assist | phases 0 to 2 and the script's completion in game with the lab assist; results screen not seen (qb12c, 10 Dec) |
| Wolves' Gambit | 223, 224, 615 | story | `quest_safari` | cross-checked | written | 3/5, no end | whole in game with the lab assist (mw223d, 4 Dec) |
| Tenebrous Tunnels | 225 | quest | `quest_apollo` | generated | none (start-only stub) | – | none |
| Shadows at Twilight | 226 | quest (solo) | `pvp_city_defense_carbon` | generated | authored (story batch 11) | offline only, with the lab assist | whole in game with the lab assist (qb11c, 10 Dec) |
| Entropy's Pinnacle | 227, 228, 535 | quest | `quest_catalyst` | generated | none (start-only stub) | – | none |
| Hangar Stakes | 229 | credits | `cine_hangar` | cross-checked | written | 1/1, ends | whole in game, launched by the client from the Director and ended on its own cinematic incidents, no lab assist in its part of the run (one run, dc166c, 6 Dec; build 56578, emulator fork d1 5fc3a74b) |
| Lost to Light | 230, 238, 239, 537, 594 | cinematic | `mission_deja` | cross-checked | none | – | none |
| The Coming War | 234, 235, 236, 536, 593 | cinematic | `mission_darksnow` | cross-checked | written | 7/7, ends | in game, 5 Dec: the launch gate needs player flag 435 (pg235a1, pg235a2); with it, wh235b ran phases 0 and 1, then the emulator ended on a Vulkan device loss; retry pending |
| Dread Patrol | 237 | quest | `quest_deadflower` | cross-checked | none | – | none |
| Summoner's Circle | 240 | story | `mission_destroyer` | generated | none (start-only stub) | – | none |
| Cayde's Stash | 241, 242, 538, 595 | story | `mission_elevator` | cross-checked | written | 4/5, no end | whole in game with the lab assist (cs1, 4 Dec, permission flags seeded in the lab store) |
| Shadow Call | 243 | quest (solo) | `quest_helium` | generated | none (start-only stub) | – | none |
| The Prime's Path | 244, 245, 539 | quest | `quest_hydrogen` | generated | none (start-only stub) | – | none |
| Knock Knock | 246 | quest | `quest_lithium` | generated | none (start-only stub) | – | none |
| A Ranger Found | 247 | quest (solo) | `mission_marathon_hunter` | generated | authored (story batch 12) | offline only, with the lab assist | none |
| Bound by Fire | 248 | quest (solo) | `mission_marathon_titan` | generated | authored (story batch 12) | offline only, with the lab assist | none |
| Bottle the Arc | 249 | quest (solo) | `mission_marathon_warlock` | generated | authored (story batch 11) | offline only, with the lab assist | refused at the permission gate (flag 2516, qb11b, 10 Dec) |
| Fear's Embrace | 250, 251, 252 | quest | `mission_microwave` | generated | authored (story batch 11) | offline only, with the lab assist | whole in game with the lab assist (250 only: qb11a, 10 Dec) |
| Blood in the Garden | 253 | quest | `quest_nitrogen` | generated | none (start-only stub) | – | none |
| Enemy of My Enemy | 254, 255, 540, 596 | story | `mission_omen` | cross-checked | none | – | none |
| A New Den | 256, 257, 541 | quest | `quest_oxygen` | generated | none (start-only stub) | – | none |
| A Spark in Shadow | 258 | quest (solo) | `quest_paper` | generated | none (start-only stub) | – | none |
| Paradox | 259, 260, 542 | story | `mission_paradox` | generated | none (start-only stub) | – | none |
| Blighted Coven | 261, 262, 543 | quest | `quest_peekaboo` | generated | none (start-only stub) | – | none |
| The First Firewall | 263 | quest | `quest_radium` | generated | none (start-only stub) | – | none |
| A March of Fire | 264 | quest (solo) | `quest_rock` | generated | authored (story batch 14) | offline only, with the lab assist | none |
| A Ranger Lost | 265 | quest (solo) | `quest_scissors` | generated | authored (story batch 14) | offline only, with the lab assist | none |
| Kings of Decay | 266, 267, 544 | quest | `quest_sightline` | generated | none (start-only stub) | – | none |
| Last Rites | 268, 269, 545, 597 | story | `mission_souvenir` | cross-checked | none | – | none |
| Outbound Signal | 270, 271, 272, 546 | story | `mission_toaster` | generated | none (start-only stub) | – | none |
| Regicide | 273, 274, 547, 598 | story | `mission_topknot` | cross-checked | none | – | none |
| The Dreadnaught | 275, 276, 548, 599 | story | `mission_touchdown` | cross-checked | written | 4/6, no end | none |
| The Promethean Code | 277, 278, 279, 549, 600 | story | `mission_turing` | cross-checked | none | – | none |
| Pretender to the Throne | 339 | quest | `mission_rook` | generated | none (start-only stub) | – | none |
| - | 382 | cinematic | `cinematic_peace` | generated | none (start-only stub) | – | none |
| - | 384 | cinematic | `cinematic_fall` | generated | none (start-only stub) | – | none |
| King of the Mountain | 387, 388, 601 | story | `mission_pug` | generated | none (start-only stub) | – | none |
| The Walls Come Down | 389, 390, 602 | story | `mission_beagle` | generated | none (start-only stub) | – | none |
| The Plaguelands | 391, 392, 603 | story | `mission_hound` | generated | none (start-only stub) | – | none |
| Download Complete | 393, 394, 604 | story | `mission_pitbull` | generated | none (start-only stub) | – | none |
| The Iron Tomb | 395, 396, 605 | story | `mission_mutt` | generated | none (start-only stub) | – | none |
| Bad Blood | 457 | quest | `mission_word` | generated | authored (story batch 13) | offline only, with the lab assist | whole in game with the lab assist (qb12d, 10 Dec) |
| A Khvostov Rising | 458 | quest | `mission_memory` | generated | authored (story batch 14) | offline only, with the lab assist | none |
| A Symbol of Honor | 459 | quest | `mission_research` | generated | authored (story batch 12) | offline only, with the lab assist | whole in game with the lab assist (qb12a, 10 Dec) |
| Beauty in Delivery | 460 | quest | `mission_fireworks` | generated | authored (story batch 12) | offline only, with the lab assist | whole in game with the lab assist (qb12b, 10 Dec) |

**No world (15 story-kind activities; built: no).** Their definitions in the client's own activity
table name no world: the five story playlists (Earth and Moon, Mars and Venus, Dark Champions, The
Taken War, The Iron Lords), Oryx Triumphant, King of the Mountain's cinematic (386), the Taken King
and Rise of Iron preludes, Destiny Credits, The Dawning, Age of Triumph (2), Destiny 2 Pre-Order and
one unnamed cinematic (233). They play a video or launch another activity.

## 5. Patrol and public events

| System | Built | Source of truth | Knob | PR(s) | Tested | Known gaps and evidence needed |
|---|---|---|---|---|---|---|
| Patrol zones (a mission host beside public instances) | partial | capture (Patrol Venus, the Dreadnaught and the Cosmodrome cross-checked); verified (the client's activity table binds the Moon, Mars and the Plaguelands) | `D1_AH_PUBLIC_HOST=1`, `D1_AH_PUBLIC_TABLE`, `D1_AH_WORLDS_ACTIVITIES=all` | #316, #323, #327, #328, stream Q | in game: six patrol worlds load (93 to 97 and 424, 7 Dec; [notes](../notes/ps4-56578-patrol-worlds-2026-12-07.md)), empty and started by a lab shortcut | Patrol Cosmodrome (8), a 2014 row whose `cosmo_patrols_1` has no scenario, stays unbound (93 is the Taken King's). The Plaguelands patrol (424) starts in a stand-in. |
| Public instances (region lists, joins, the bubble swap, the slot handover) | partial | capture (every region's groups and timings) | `D1_AH_PUBLIC_HOST=1`, `D1_AH_DISTINCT_HOST_IDS=1`, `D1_AH_PUBLIC_INSTANCES_FILE` | #316, #323, #327 | unit | The entry-only lists carry default values and have never been served. The PUBLIC checksum is the client's own index reading, not measured. The authority reset (udt 27–31, 42) and peer reservations (12, 13) are not served. The registry never enforces its cap. Since #398 the public instance serves the mission's rows it lists and mirrors the mission's activity flags into the player record (server side seen, rst14); since #400 each member of a shared instance has its own player record (its peer slot) and a leave or a dropped connection frees it (offline only). [Public instances](../notes/ps4-56578-public-instances-2026-11-05.md). |
| Mission host ↔ public host link (interactions, mission rows, flags) | partial | capture (Restoration: the flare's interaction went to the public host, the mission host completed the objective ~0.7 s later; the public host mirrored the flag) | `D1_AH_SCRIPTS_INTERACTABLE=1` | #397, #398, #407 | native (Restoration's "Deploy Ghost" used in game: run rst25); unit | The public instance re-sends the routed rows after each periodic full list (#407); the flag mirror copies the mission's state, not the client's echo (~0.6 s earlier than live). |
| Players ready on the client's loaded sense (`all_players_are_ready`) | partial | capture (10 mission hosts: the second, one-bit-changed player-row sense → lifetime active ~0.6 s later → spawn +0.07 s) | `D1_AH_SCRIPTS_READY_ON_SENSE=1` (off) | #399 | unit | Not run in game; the 56578 bit is not measured (the rule is used). Without it the lifetime goes active before the client has loaded and objectives at lifetime-active can precede the spawn. |
| Restoration's public start | partial | capture | the live public region 56; every region's ambassadorship (`D1_AH_PUBLIC_AMBASSADOR=1`); `+0x19` releases a lone ambassador after 10 s (a stand-in trigger) | #314, #316 | native: fg4b the Director launch works; fg6 the `+0x19` release started the client's own public instance; fg7b it reached `in_world` and the Guardian spawned in the public bubble ([full-game test](../notes/ps4-56578-full-game-test-2026-11-06.md)) | The mission's completion has not been seen. The `+0x19` trigger is a stand-in. |
| Patrol beacons | partial | capture: six live beacons by region, accept and `bounty_complete` incidents (#328); placeholder: goals | `D1_AH_PUBLIC_HOST=1` | #316, #328 | unit | Beacon rewards past the Glimmer cap and their XP are unread. Accept incidents have no names. |
| Public events | partial | capture: first event 485–494 s after the instance starts, tier incident sets (#328); placeholder: later spells, time limits, event activity hashes | `D1_AH_PUBLIC_HOST=1`, `D1_AH_SCRIPTS=1` | #316, #324, #328 | unit | An event starts only once a scripted run exists in the bubble, and the open world's bridge has no join, so it may never start (review 20). Event rewards would pay as activity completions (review 21). |
| Taken spawn cycles and champions | no | capture (177-s cycles on the bubble's host, #328) | – | #328 (note only) | none | Not built. |
| Chests and resource nodes | partial | placeholder (60 s per character) | `D1_AH_PUBLIC_HOST=1` | #316 | unit | Chest grants are refused (activity hash 0, review 21). |
| Loot pickups (601) | yes | verified | lab-base | earlier | baseline native (the starter rifle) | Open-world drop tables are not modelled. |
| Court of Oryx | no | – | – | – | none | No world, script or capture. |

## 6. Strikes, Nightfall and Heroic

| System | Built | Source of truth | Knob | PR(s) | Tested | Known gaps and evidence needed |
|---|---|---|---|---|---|---|
| Strike runs (encounters, checkpoints, darkness zones, wipes) | partial | restored scripts (5 strikes); capture (4); placeholder (8: one encounter each) | `D1_AH_ACTIVITY_FRAMEWORK` | #313, #327 | unit | O2 drives `ActivityRun` from the wire; never run. "A respawn after a wipe ends it" is a stand-in. [Strikes, raids, Crucible](../notes/ps4-56578-strikes-raids-crucible-2026-11-05.md). |
| Strike worlds | yes | verified (the client's activity table: 230 generated); capture (9 cross-checked) | `D1_AH_WORLDS` | #314, stream Q | unit | Every one of the 239 strike rows (heroic, Nightfall, weekly and playlist copies) has a world and loads in the default full-game profile. The client's table moved 60 rows off the 2014 worlds (the Taken King's `mars_portal_*_com01`, `venus_portal_2_redux`, `strike_oyster`, `strike_lobster`, `strike_dolphin_dlc03`). Starts for uncaptured strikes are stand-ins. |
| The 17 strikes | partial | scripts: The Devils' Lair, The Summoning Pits, The Nexus, The Undying Mind, The Shadow Thief; since #506 also The Will of Crota, Dust Palace, Cerberus Vae III and Winter's Run, authored from content rows and captures (the 56578 restored set holds only a 9-line start-only stub for those four; all four ran whole in game with the lab assist on 5 December, synthetic, nobody played them). Capture: The Will of Crota, Winter's Run, Cerberus Vae III, Dust Palace. Neither: Fallen S.A.B.E.R., Shield Brothers, The Sunless Cell, Blighted Chalice, Echo Chamber, Sepiks Perfected, The Wretched Eye, The Abomination Heist | as above | #313 | unit | The eight with neither are one encounter, `needs-evidence`. Capture-derived checkpoints and bosses are guesses. |
| Strike playlists (Vanguard Legacy, Taken War, SIVA Crisis and Heroics) | partial | verified (manifest rows); members inferred and labelled | `D1_MP=1`, `D1_AH_ACTIVITY_FRAMEWORK` | #312, #313, #327 | unit | The year-one weekly rows name no strike. |
| Nightfall | partial | verified (the skull's own text: a wipe returns to orbit) | `D1_AH_ACTIVITY_FRAMEWORK` | #313 | unit | Which strike and skulls run each week was server-side: no rotation is built. |
| Heroic modifiers and skulls | partial | verified (skull definitions) | as above | #313 | unit | Noted on the run only; the clients simulate combat. |
| Strike rewards (Marks, playlist page, end-of-strike engrams) | partial | community (Cryptarch guide pages); placeholder (drop chances) | `D1_REWARDS=1` | #311, #313 | unit | The host never sends the reward page or the engram flag (review 24). |

## 7. Raids

| System | Built | Source of truth | Knob | PR(s) | Tested | Known gaps and evidence needed |
|---|---|---|---|---|---|---|
| Raid framework: weekly checkpoints, the leader's checkpoint, loot lockouts | yes | community (D1's rules) | `D1_AH_ACTIVITY_FRAMEWORK`, `D1_STORE_CONTROL` | #313, #323, #327 | unit | Checkpoints and lockouts reach the store and are read back at launch; never run. |
| Vault of Glass | partial | world generated (the client's table and the 2014 table agree, start 120); authored script (#488); encounters community | as above | #313, #314, #488 | native with the lab assist (synthetic, nobody played it): whole, 10 phases in order, rewards and CONTINUE, no crash (vogh3, 5 Dec) | No capture. The earlier runs vogh1 and vogh2 ended at the lab launcher's own 25-minute session limit, not a game or server fault; their phase-0 restarts followed host-loop stalls of 27 to 44 s (the client's 20.5 s host-silence limit). After the lab moved the host's status file off the slow disk, vogh3 had neither: one run, consistent, not proof. |
| Crota's End | partial | capture (encounter sequence; world cross-checked); encounters community | as above | #313, #314 | none | Which segment is which encounter is our reading. |
| King's Fall | partial | world verified (the client's table: `raid_epiphany`); authored script (#483); encounters community | as above | #313, #483, stream Q | native with the lab assist (synthetic, nobody played it): whole, 9 phases in order, rewards and CONTINUE, no crash (kfh3, 5 Dec; 136 releases) | No capture; the start is a stand-in (slice set 0). The earlier runs kfh1 and kfh2 ended at the lab launcher's own 25-minute session limit, now set per run; kfh3 ran with a 90-minute limit. |
| Wrath of the Machine | partial | world verified (the client's table: `raid_promise`); encounters community | as above | #313, stream Q | native with the lab assist (synthetic, nobody played it): whole, phases 0 to 9, 77 releases (wotmh1, 5 Dec) | The script follows the content rows. No capture; the start is a stand-in (slice set 0). The lab client does not walk: every phase (0 to 9) ran in another bubble than the client's slice, and it still completed. |
| Raid loot | partial | community (Cryptarch loot tables, item hashes only) | `D1_REWARDS=1` | #311, #313 | unit | – |
| Difficulties and Age of Triumph challenges | no | – | – | – | none | Needs evidence. |

## 8. Prison of Elders, Challenge of the Elders and Archon's Forge

| System | Built | Source of truth | Knob | PR(s) | Tested | Known gaps and evidence needed |
|---|---|---|---|---|---|---|
| Prison of Elders (and Prison of Elders: Taken) | partial | world verified (the client's table: `arena_champion`, Taken `arena_goldfish`); community (five rounds, the last a boss) | `D1_AH_ACTIVITY_FRAMEWORK` | #313, stream Q | unit | Waves and bosses need evidence. The two arena playlists (332, 333, 334) name no world. |
| Challenge arenas (Skolas's Revenge and the others) | partial | world verified (the client's table: `arena_champion`, Challenge of the Elders `arena_angelfish`); community | as above | #313, stream Q | unit | As above. |
| Challenge of the Elders (scored rounds) | partial | placeholder (threshold 30,000) | as above | #313 | unit | Scoring needs evidence. |
| Archon's Forge | partial | community, `needs-evidence` (no manifest row of its own) | as above | #313 | unit | The Plaguelands patrol (424) now has its world (`plaguelands_patrol`, the client's table). Rise of Iron was never on the 360, so no capture. Tiers, timer and SIVA offerings are unknown. |

## 9. Crucible, Iron Banner and Trials

| System | Built | Source of truth | Knob | PR(s) | Tested | Known gaps and evidence needed |
|---|---|---|---|---|---|---|
| Match flow (lobby, countdown, rounds, sudden death, mercy, results) | partial | placeholder (every limit); capture (how a client reports kills and deaths, PvE) | `D1_AH_CRUCIBLE` | #313, #326, stream R | unit (every mode plays to an end; whole Control and Elimination matches through fake clients) | Stream R drives the match from the clients' udt 18 and serves lifetime 1, 2, 3, 6, 7, 8 ([Crucible wire](../notes/ps4-56578-crucible-wire-2026-11-06.md)). Kills are credited to the reporting console (stand-in: the selector-1 body `0x80800AAB` does not decode yet). The countdown's 2, the round breaks and the 7 → 8 delay are unverified. Combat is peer to peer on a physics host, elected by `group.rs`. |
| Modes (Control, Zone Control, Clash, Mayhem, Rumble, Skirmish, Doubles, Salvage, Rift, Supremacy, Rumble Supremacy, Elimination, Trials, Combined Arms, Sparrow Racing, Arsenal) | partial | verified: team and party sizes; placeholder: score limits, time limits, points, mercy, rounds | as above | #313, #326 | unit | The client reads only `score_to_win`; no matchmade playlist sets it in content, and `time_limit` is server-side ([limits](../notes/ps4-56578-strikes-raids-crucible-2026-11-05.md#needs-evidence)). A capture of a Crucible match settles it. |
| Scoreboard (row 15) | partial | verified: layout, 23 exported scoreboard programs, three columns (kills, precision kills, deaths); placeholder: which program a mode uses, the other columns, the team score column | `D1_AH_CRUCIBLE_COLUMNS` (unset: the defaults) | #313, #322, stream R | unit; native RSAT encode with the eboot | Stream R writes every player, team, global and notification row. `score_to_win` can ride the lifetime's named-value list, but the int type tag is a candidate (`D1_AH_CRUCIBLE_SCORE_TO_WIN`, unset). |
| Maps (36) | partial | verified (map rows); worlds: 35 of 60 activities bound by the client's table; the 24 Private Match modes and one unnamed row name none | `D1_AH_WORLDS_ACTIVITIES=all` | #314, stream Q | baseline native: `pvp_city_defense` (Twilight Gap) loaded and spawned armed (citydef, [14 Oct](../notes/ps4-56578-blockers-2026-10-14.md)); `pvp_moonbase` is the lab's boot world | The rotation is a stand-in (every map). |
| Playlists and matchmaking (86) | partial | verified (manifest playlists); placeholder (`min_players`) | `D1_MP=1`, `D1_AH_ACTIVITY_FRAMEWORK` | #312, #313, #327 | unit | Teams are assigned peer-side. A match can form with one team empty (review 22). |
| Private matches | partial | lab hand rows (First Light) | lab-base | earlier | none | – |
| Iron Banner | partial | verified: level 40, level advantages, its progression | as above | #307, #313, stream R | unit (an Iron Banner match's grant: `faction_event_iron_banner`) | The Iron Banner Tower (`city_tower_iron_banner`) has no world. |
| Trials of Osiris (cards, boons, the Lighthouse) | partial | community (nine wins, three losses, the boons); verified (passage progressions, fireteam of 3) | as above | #307, #313, stream R | unit (a card over nine matches through fake clients) | The Lighthouse (40) has its world (`mercury_social`, public slice sets only, so it starts public). Trials could form from one fireteam (review 22). The cards are kept in the host's memory; a new card replaces a finished one at the next match (stand-in). |
| Crucible rewards | partial | verified (playlist reward items, faction progressions); placeholder (drop chances, reputation amounts) | `D1_REWARDS=1` | #311, #313, stream R | unit | One grant per player present at the results (`ActivityOutcome::Crucible`), its reputation as `rep=` tokens on the grant line. |
| Skill matchmaking (BAP 34/35) | no | – | – | #308 (shape only) | none | Field meanings unknown. |

## 10. The Tower, the Reef and Felwinter Peak

| System | Built | Source of truth | Knob | PR(s) | Tested | Known gaps and evidence needed |
|---|---|---|---|---|---|---|
| Tower North | partial | memory read and capture (hand world table) | lab-base (`world-table-tower.txt`) | earlier, #328 (the full 252-record list) | baseline native: populated, vendors open ([evening](../notes/ps4-56578-tower-evening-2026-10-29.md)) | The plaza and hangar regions. The generated table starts in slice set 24 (the plaza); the hand table uses 0 and wins. |
| Other Guardians in the Tower (shared social space) | partial | capture | `D1_AH_SHARED_INSTANCES=1`, `D1_AH_PUBLIC_HOST=1` | #312, #316 | unit | A join registers under the wrong host id (review 11, still open after #327). The cap is a placeholder (16); the live Tower showed at most 5 peers. |
| Tower set pieces (the Fan, the Jukebox) | no | capture (client incidents only, #328) | – | – | none | No services message is involved. |
| The Reef (Vestian Outpost) | partial | capture (world cross-checked, a reference list) | `D1_AH_WORLDS_ACTIVITIES=all` | #314, #316 | none | Never served. |
| Felwinter Peak (Iron Temple, 398) | partial | world verified (the client's table: `social_observatory`; the Iron Banner and Festival copies `social_observatory_iron_banner`, `fotl_observatory`) | `D1_AH_WORLDS_ACTIVITIES=all` | stream Q | none | Never served; the start is a stand-in. 383 is the `cinematic_efrideet` cinematic row. |
| Idle return to orbit | yes | verified (the client's own 15-minute limit) | lab-base (`D1_INACTIVITY_MS`) | earlier | baseline native | – |

## 11. Vendors

| System | Built | Source of truth | Knob | PR(s) | Tested | Known gaps and evidence needed |
|---|---|---|---|---|---|---|
| Buying (901) | yes | verified (sales, costs, required levels); capture confirms nine prices (#328) | lab-base; `D1_SOCIAL=1` | earlier, #309, #327 | baseline native (an emblem from Eva, [30 Oct](../notes/ps4-56578-vendor-purchase-2026-10-30.md)); social path unit | Three live prices differ (Outfitter sale 71, the Speaker's 106, Gunsmith 374). |
| Stock and resets | partial | verified (reset schedules, quantities); placeholder (which sales a refresh picks) | `D1_SOCIAL_STOCK=0` (off) | #307, #309 | unit | Not enforced: the client lists the whole catalogue and asks for no stock (#328). |
| Xûr | partial | verified (Friday reset); placeholder (the 48-hour stay) | `D1_SOCIAL=1` | #309 | baseline native (placed in Tower North) | His weekly stock history is not public. |
| Eververse refunds (905, 15 minutes) | partial | verified (67 of 123 sales; per sale since #327) | `D1_REFUND_POLICIES` | #307, #309, #327 | unit | 905 is decoded, not applied. The 901 stamp's unit (seconds) is assumed. No screen has sent one. |
| Silver purchases (Eververse) | no | – | – | – | none | Real-money currency; no store. |
| Selling (903) | yes (D1 refused it) | verified (`Unsellable`) | `D1_SOCIAL=1` | #309 | unit | Never seen on the wire. |
| Buyback (902) | partial | placeholder (read as "take back") | `D1_SOCIAL=1` | #309 | unit | No static sender of 902 in 56578: probably unused. |
| Cryptarch decryption | partial | verified (a "Decode Engram" sale); community and placeholder (the outcome pool) | `D1_SOCIAL=1`, `D1_REWARDS=1` | #309, #311 | unit | #328's seven live decrypts give the push's shape. |
| Bounties (pick-up, turn-in) | partial | verified (objectives, rewards); capture: turn-in is 402 action 1 with 10 item XP updates (#328) | `D1_SOCIAL=1`, `D1_STORE=1` | #309, #328, stream P | unit | The turn-in is served in the live order (the bounty deleted, each equipped grid item's XP, the profile; reply 0). Completion is checked only when the store keeps the bounty's progress. |
| Faction and rank-up packages | partial | capture: 904 at the vendor, contents into the inventory (#328); placeholder: the gear pick, 500 Glimmer, 4 Motes for a faction | `D1_SOCIAL=1`, `D1_STORE=1` | #309, stream P | unit | 904 claims one package a rank, straight into the inventory (no longer Lost Items). The capture's fourth item ("material slot 6") is unnamed. |
| Reputation and ranks | partial | verified (curves and runtime indices) | `D1_STORE=1` | #307, #326 | unit | Whether the client shows the rank from the progress field alone. Daily and weekly fields are never reset. |
| Gunsmith (Armsday orders, weapon tests) | partial | verified (5 of 25 orders, 2,500 Glimmer); placeholder (one order a week) | `D1_SOCIAL=1` | #309, stream P | unit | The weapon-test turn-in (904) gives its sale's item; which test weapon it consumes is open. |
| Speaker's exchange, faction donations, Shipwright, Outfitter, kiosks | partial | verified (sale costs match the capture); capture (kiosks are free 901 sales) | `D1_SOCIAL=1` | #309 | unit | The Shipwright's freebie is a 904 with sale -1: refused until its item is known. |
| Postmaster | partial | verified (vendor rows 20 and 36); placeholder (Lost Items is bucket 0x10) | `D1_SOCIAL=1` | #309 | unit | The claim path (601 or 405) is unknown. |

## 12. Inventory and the vault

| System | Built | Source of truth | Knob | PR(s) | Tested | Known gaps and evidence needed |
|---|---|---|---|---|---|---|
| Equip (403) | yes | verified (exotic and class rules) | lab-base; `D1_SOCIAL=1` | earlier, #309 | baseline native ([1 Nov](../notes/ps4-56578-equip-2026-11-01.md)) | – |
| Unequip (404) | partial | placeholder (the next item takes the slot) | `D1_SOCIAL=1` | #309 | unit | No run has sent one. |
| Transfer and the vault (405) | partial | verified (vault row 26, buckets and sizes); capture (405's bytes, #328) | `D1_SOCIAL=1` | #309, #323 | unit | The direction is inferred from where the item is. Never sent natively. |
| Dismantle (402) | partial | capture: per-tier yields (#328); placeholder: basic and exotic | `D1_DISMANTLE_PLACEHOLDER=1` | earlier, #309, #328 | baseline native: the item is removed (sense125); yields unit | Three yield tables disagree (review 27). |
| Item lock (406) | partial | verified (bit 0 is the lock; the word is the slot entry's `+0x18`) | `D1_SOCIAL=1`, `D1_STORE=1` | #318, stream P | unit | Served for character buckets; a vault item is refused (the store's account slots keep no flags). |
| Buckets beyond weapons, armour, subclass, vehicle and Ghost | partial | verified (39 buckets, 29 named) | lab-base | earlier, #309 | baseline native (partial) | Emotes, emblems, shaders, horns, artifacts and consumables are not exercised. |
| New item instances (element writer) | partial | verified (offsets); placeholder (node states, level for a Light) | `D1_REWARDS=1` | #311, #327 | unit | Level, grid, node states and stat positions are the template's. |

## 13. Loot, engrams and Light

| System | Built | Source of truth | Knob | PR(s) | Tested | Known gaps and evidence needed |
|---|---|---|---|---|---|---|
| Completion rewards (the activity's reward list) | yes | verified (manifest) | `D1_REWARDS=1`, `D1_STORE=1` | #311, #323, #327 | unit | Granted from scripted runs and `ActivityRun` only. Every item has a content index since #327. |
| End-of-activity engram drops | partial | placeholder (Rare 400‰, Legendary 100‰, Exotic 10‰) | `D1_REWARDS=1`, `D1_REWARDS_SEED` | #311 | unit | The fixed seed rolls the same engrams every completion (review 29). |
| Engram decryption | partial | verified (bucket, Uncommon → materials at 40); community (pools, class, minimum tier); placeholder (upgrade chance, fallback pool) | `D1_REWARDS=1` | #311 | unit | – |
| Drop Light | partial | verified (caps 400 and 385, at-or-above rule, Rare 365, Exotic 400); community (Legendary 390, the basis); placeholder (spread, slow zone) | `D1_REWARDS=1` | #311 | unit | – |
| Character Light | partial | community (DIM's weights) | – | #311 | unit | Read the client's own sum (`0x265EF0`). The lab Guardian is Light 385 throughout. |
| Infusion (804) | partial | verified (the client's refusal mask, formula and rates); placeholder (no cost, level rounding, talent quality taken as 0) | `D1_REWARDS=1`, `D1_STORE=1` | #311, #318, #322, stream P | unit | Served; no reply or push was ever seen, so the push is by analogy. The category bits are not exported. |
| Personal loot per member | yes | community | `D1_REWARDS=1` | #311 | unit | With two players, grants pay player 1 (review 4; O3 is #330). |
| Post-game reward screens | yes | verified | lab-base | earlier | baseline native | – |

## 14. Talent grids and subclasses

| System | Built | Source of truth | Knob | PR(s) | Tested | Known gaps and evidence needed |
|---|---|---|---|---|---|---|
| Subclass abilities | partial | verified (subclass grid ability rows and perks) | lab-base | earlier (#134) | baseline native (the Striker's grenade, melee and super) | The other eight subclasses have not been seen. |
| Choosing nodes (801, 802) | partial | verified (grid rules); capture (one node: 500 Glimmer, 10 Weapon Parts, 10 materials; #328); placeholder (the cost for every node, the node-state bytes) | `D1_REWARDS=1`, `D1_STORE=1` | #311, stream P | unit | Served in the live order; the node cost stand-in replaces "free". The node steps' requirement lists are not exported. |
| Item and subclass XP, grid levels | partial | verified (step costs); placeholder (XP share) | `D1_REWARDS=1` | #311 | unit | The node-state bytes are not decoded. |

## 15. Grimoire, Record Books, quests and bounties

| System | Built | Source of truth | Knob | PR(s) | Tested | Known gaps and evidence needed |
|---|---|---|---|---|---|---|
| Grimoire (cards, score 5,610) | partial | verified (cards, points, ranks); placeholder (what unlocks a card) | `D1_REWARDS=1` | #311, #327 | unit | No wire structure is decoded and the client has no request for it. |
| Record Books (1801, 1802, 1803) | partial | verified (books, records, rewards); placeholder (1,000 points a record) | `D1_REWARDS=1`, `D1_STORE=1` | #311, #318, stream P | unit | Answered and remembered once each; the ordinals' tables are not exported, so nothing is granted or pushed. |
| Quests | partial | verified (steps and questline order); community (advancing) | `D1_REWARDS=1`, `D1_SOCIAL=1` | #309, #311 | unit | Quest objectives' wire state is unknown. |
| Bounties | partial | see §11 | `D1_SOCIAL=1` | #309 | unit | See §11. |

## 16. Currencies

| System | Built | Source of truth | Knob | PR(s) | Tested | Known gaps and evidence needed |
|---|---|---|---|---|---|---|
| Glimmer | yes | verified (cap 25,000, account slot 308); capture (the cap holds) | lab-base; `D1_REWARDS=1` | earlier, #311, #327 | baseline native (shown and spent) | – |
| Legendary Marks | partial | verified (cap 200, slot 310); placeholder (100 a week) | `D1_REWARDS=1` | #311, #327 | unit | Reach the client only since #327. |
| Vanguard and Crucible Marks (profile slots 278, 279) | partial | verified | lab-base | earlier | baseline native (in the inventory header) | Purchases priced in marks are untested. |
| Silver Dust | partial | verified (cap 250, dismantle 1 or 5) | `D1_REWARDS=1` | #311 | unit | – |
| Materials (planetary, Weapon Parts, Armor Materials, Motes of Light, Strange Coins, Ascendant) | partial | verified (caps 200); capture (amounts, #328); community (per-character scope) | `D1_REWARDS=1` | #311, #327 | unit | – |
| Silver | no | – | – | – | none | See §11. |

## 17. Fireteams, matchmaking, multiple players and P2P

| System | Built | Source of truth | Knob | PR(s) | Tested | Known gaps and evidence needed |
|---|---|---|---|---|---|---|
| Per-player identity (BAP 23) | partial | placeholder (the own-id rule is a guess) | `D1_MP=1` | #312, #327, O3 (#330) | unit | Every connection gets the same SOIDs until O3 lands (review 4). |
| Several players on one responder | partial | – | `D1_MP=1` | O3 (#330) | none | One player per store process; QueueZ goes only to the primary BAP connection. |
| Fireteams (invite, join, leave, kick, leader) on the PSN Session WebAPI | partial | verified (party sizes); our design | `D1_MP=1` | #312 | unit (fake clients) | Never with two clients. The party invite blob is unknown. |
| Matchmaking directory (42/43) and relaxation | partial | capture (51539 shapes and timings); placeholder (search scores; the 56578 fields in `f7`/`f8` are inferred) | `D1_MP=1`, `D1_MM_CONFIG_FILE` | #312, #327 | unit | The 43 answer lists the clients' own advertisements. Fullest-first against emptiest-first (review 8). |
| Public placement across processes | partial | Bungie's stated design (emptiest first) | `D1_AH_PUBLIC_INSTANCES_FILE` | #323, #327 | unit | The live rule is not in the captures. |
| Join in progress | partial | capture (a strike advertised open slots) | `D1_MP=1` | #312 | unit | – |
| Shared activity instances (membership, physics-host election, entity indices) | partial | capture (500 indices a slot) | `D1_AH_SHARED_INSTANCES=1` | #312 | unit | The per-peer token sits at the configured index. No reconcile on a host migration. Scripts run per connection (review 9). |
| P2P game sessions between consoles | partial | – | – | #312 | none | Two emulators have never shared a session. |
| Friends and presence (BAP 36/37) | partial | verified (shapes only) | – | #308 | none | Relay only; the 360 captures carry none. |
| Voice and text chat | no | – | – | – | none | Platform functions. |
| Reporting a player (1501) | no | – | – | – | none | – |

## 18. Saving

| System | Built | Source of truth | Knob | PR(s) | Tested | Known gaps and evidence needed |
|---|---|---|---|---|---|---|
| Player store (account, characters, inventory, currencies, completions, flags) | yes | Bungie's GDC 2021 design (save on important events, else every 5 minutes) | `D1_STORE=1`, `D1_STORE_DIR` | #307, #326, #327 | unit (crash safety included) | Character data has not been seen across a restart in game. One process owns the store since #327 (review 2). A refused social op loses the side store (review 12). |
| Account user data (Settings choices, 701) | yes | verified (the schema layout of build 56578) | `D1_ACCOUNT_USER_DATA=1` (full-game; baseline off) | #387 | native: a Settings choice kept across a server and emulator restart on the same store (runs set2, set3, 12 Nov, emulator 1ac34e4; [notes](../notes/ps4-56578-account-settings-2026-11-12.md)) | Account user data only, and Subtitles is the one setting checked. With the store off it lasts the server process. |
| Reward overlay (instances, grids, Grimoire, objectives, counters) | yes | – | `D1_REWARDS=1`, `D1_STORE=1` | #327 | unit | – |
| Raid checkpoints and loot lockouts | yes | community | `D1_STORE_CONTROL` | #313, #323 | unit | – |
| Vault instances, refund records, vendor resets | yes | verified | `D1_STORE=1` | #307, #323 | unit | – |
| The command file between the servers | yes | – | `D1_STORE_CONTROL` | #323 | unit | A late writer's line can still be lost (review 30). |

## 19. Network codec coverage

| System | Built | Source of truth | Knob | PR(s) | Tested | Known gaps and evidence needed |
|---|---|---|---|---|---|---|
| BAP envelopes and sign-on messages | yes | verified | lab-base | earlier | baseline native | – |
| Investment services served (901, 402, 403, 601 and the sign-on set) | yes | verified | lab-base | earlier | baseline native | 702's purpose is open. |
| Investment services decoded, not seen on the wire (903, 902, 404, 405, 905) | partial | verified (layouts) | `D1_SOCIAL=1` | #308, #309, #318 | unit | 405's bytes from #328's capture. |
| Investment services not served (1501) | no | verified (layouts) | – | #308, #318 | none | 402 turn-in, 406, 801, 802, 804, 904 and 1801–1803 are served since stream P. |
| QueueZ pushes (BAP 123) | partial | verified (families 2–4) | lab-base | earlier | baseline native | Family 6 (fireteam) unknown. |
| Activity-host udts (33 schema-coded) | yes | verified (byte-identical to the client's codec, 1,089 images) | `D1_RSAT_NATIVE=1` | #317, #321 | unit | Raw udts 6, 8 and 15 are passed verbatim. No comparison against captures and no native run. |
| udt 5 sensor lists (10 value schemas) | partial | verified (66 of 66 fixture lists native) | `D1_RSAT_NATIVE=1` | #317, #321 | unit | No production delta encoder. World-bounds position compression is not native. The sensor cache key ignores the codec (review 18). |
| udt 5 stamp, init and heartbeats | yes | verified (static analysis) | `D1_AH_SENSOR_STAMP=1` | #298 | unit | No stamp-age timeout found, which is not proof of none ([note](../notes/ps4-56578-udt5-stamp-init-2026-11-05.md)). |
| Script row kinds (sequence, actor, machine, trigger group) | partial | verified (56578 layouts, round-tripped) | `D1_AH_SCRIPTS=1` | #324 | unit | Timer, hard-wipe globals and object filter are refused. |
| Incidents (udt 18) | yes | verified (the full catalogue and the 51539 mapping) | `D1_AH_SCRIPTS_INCIDENTS` | #306 | unit | The host reads at most 8 of a 25-incident envelope (review 31). |
| Lifetime and completion 965 | partial | verified (layouts); capture (order) | – | #318 | unit | Lifetime values 2, 5 and 9, the seven counters and the session id are unknown. |
| Public-event objective deltas | no | – | – | #318 | none | Not decoded. |
| Slot handover (udt 23–26) | yes | capture | on for public instances | earlier, #316 | unit | – |
| Authority reset (27–31, 42), peer reservations (12, 13) | no | capture | – | – | none | – |
| The responder's codec | partial | verified (the client's own codec) | – | earlier | baseline native | The responder still runs `d1-oracle` (Unicorn). |

## 20. Audio, video and input

| System | Built | Source of truth | Knob | PR(s) | Tested | Known gaps and evidence needed |
|---|---|---|---|---|---|---|
| Audio output pacing | partial | n/a | `?D1_AUDIO_SYNC=1` | fork #8 | baseline native (upstream pacing); #8 unit | Upstream allows up to 341 ms of lag. Needs the long-run check in fork #8's list. |
| In-engine cinematics | yes | verified (no Bink or AvPlayer) | – | earlier | baseline native (cine-live13) | 165's second cinematic showed a loading screen until the arrival (cine-live15). Dialogue sync is unchecked. |
| Pad input | yes | n/a | – | earlier | baseline native | – |
| PC keyboard and mouse | partial | n/a | `?D1_MOUSE_CURSOR`, `?D1_MOUSE_BUTTONS`, `?D1_MOUSE_LOOK` (deployed); `?D1_PC_LAYOUT=1` (fork #8) | #113, fork #8 | baseline native (cursor, buttons, look); the layout unit | No mouse aim assist (as Destiny 2 on PC). Raw look replaces cursor re-centring in #8. |
| Pad hot-plug and keyboard fallback | partial | n/a | `?D1_PAD_KEEP_KEYBOARD=1` | fork #8 | unit | – |
| Languages other than English (the added settings labels) | partial | n/a | – | fork #6 | none | – |

## 21. Whole-game register (5 December 2026)

Every system and every activity index, with one of five states. The machine-readable copy is [`ps4/status/coverage.tsv`](../ps4/status/coverage.tsv) (one row per activity index, 0 to 652, and one per system); `tests/test_coverage_register.py` fails when the two disagree. Indices, names and kinds are those the repo already publishes in [`worlds/activities.tsv`](../ps4/fixtures/56578/worlds/activities.tsv). Offline results are not in-game results.

| State | Meaning |
|---|---|
| works in game | seen working in a native run |
| partial | some of it seen in game; the row says which. A run that completes only with the lab assist (synthetic releases, nobody played it) is partial |
| offline only | built and unit-tested or replayed offline; never run in game |
| stub | a world or row exists and the start-only stub or a placeholder covers it; the real content is not built |
| missing | nothing serves it; the row says what it needs |

Each row names `bungie_architecture` (who owned it in live D1), `source` (the repo note that says so; "unknown" where none does) and the crate or module its stub belongs in.

**Corrections from the 4 December audit.** The warning "a stub Activity Host yields a LOADED BUT EMPTY world" printed at `d1-activity-host/src/main.rs:280` is stale: it is logged unconditionally at startup, but Crota's End (ce1) and King's Fall (kf3) ran real scripts with squads placed, so the world is not empty when scripts are on. The King's Fall rows in section 7 above are also stale: King's Fall loaded in game on 4 December. The raid runs reached the raid through an activity remap of an A Guardian Rises launch (`D1_AH_ACTIVITY_REMAP`), not through the Director. Every whole run so far was carried by the lab assist; real kills have been seen only in A Guardian Rises.

**Corrections from the 5 December runs.** (1) King's Fall (kfh3, run 20261205-094522Z, raid 160) and Vault of Glass (vogh3, run 20261205-103519Z, raid 12) ran whole in game, nine and ten phases in order respectively, to the results screen and CONTINUE, with no crash. A synthetic lab assist did the encounter mechanics (136 and 57 releases), so these are not hand-played encounters. (2) The earlier "silent exits" of those raids were the lab launcher's own 25-minute session limit, not the game or the server; the limit is now set per run. (3) Earlier Vault of Glass phase-0 restarts came from the client's 20.5 s host-silence limit after host-loop stalls of 27 to 44 s; with the host's status file off the slow disk neither raid restarted, in one run each (consistent, not proof). (4) The Coming War (235) needs player flag 435 to pass the permission gate (read in game, pg235a1 and pg235a2); its whole run wh235b ended on a Vulkan device loss in phase 1, retry pending. (5) Siege of the Warmind (209): wh209t on a fault-dump test emulator showed the crash is the eboot+0x4cd7ea family (handle-pool release in the deferred-command flush); still open. (6) The Nexus (85) ran whole in game with the lab assist (wh85, run 20261205-070319Z).

**Stub correction (5 December).** Twelve activities (79, 80, 81, 86, 178, 182, 187, 189, 191, 198, 209, 211) have only a 9-line start-only stub in the restored 56578 script set, so an earlier register line saying "a script exists" for them was wrong. Their first in-game runs on 5 December (wh79 to wh211, `phase never started`) started no phase, which is what a stub does, not a crash (209 crashed before any phase). Four of them (79, 80, 81, 86) have project-authored scripts since #506 (all four ran whole in game with the lab assist on 5 December: st79, st80, st81, st86). The other eight are now `stub`. A third-party restoration of Bungie's July 2014 live scripts, used locally only and not in this repo, has real scripts for seven of the twelve: five (178, 187, 191, 198, 209) replay offline against the 56578 content from phase 0 to activity_complete; 79 and 211 are different mission revisions; 80, 81, 86, 182 and 189 have no Bungie script in either build. Offline only.

The four authored strikes (79, 80, 81, 86) ran whole in game on 5 December (build 56578, emulator fork build 8d939d95): cosmo_portal_2 st79 (20261205-110702Z, phases 0 to 7, 58 assist releases), mars_portal_1 st80 (20261205-112718Z, phases 0 to 8, 44), mars_portal_2 st81 (20261205-114613Z, phases 0 to 6, 37) and venus_portal_2 st86 (20261205-120157Z, phases 0 to 7, 45). Each reached the rewards screen and CONTINUE with no crash. A synthetic lab assist did the encounter mechanics; nobody played them.

The locally loaded restored scripts for 178, 187, 191, 198 and 209 have not yet run in game.

**Start-only stub coverage.** The script bridge's activity list (`D1_AH_SCRIPTS_ACTIVITIES`, full-game profile only) holds 473 indices; 249 of them have no restored script and are served by the sidecar's start-only stub (`stubActivity`, used when content bundles exist). 180 indices fall outside the list: the 27 without a world (playlists that launch another activity, credits and cinematics that play a video), and 153 that are not PvE (Tower and social spaces, patrols, Crucible modes, Private Match modes). The stub cannot help the 27: it needs a world. No change is made here. Proposed, not made: none for the list itself; the gap is world binding for the no-world rows and content for the 249 stubs.

### 21.1 Systems

| Id | System | State | Evidence | Next step | Bungie architecture | Source | Module |
|---|---|---|---|---|---|---|---|
| sys-signon | Platform sign-on and content manifest | works in game | every lab run (docs/COVERAGE.md section 1) | none | unknown (a Bungie-side service; the GDC note names only a world server for characters and progression) | unknown | ps4/d1-server/crates/d1-responder/src/main.rs |
| sys-story | Story missions | partial | eighteen whole with the lab assist by 5 Dec (mw168, mw174, mw180, mw204, mw223d, me214y, mw184, mw200, mw170, mw216c, mw193b, mw220b, mw172b, mw176b, mw218h, mw202h, mw196h, mw207fix), Cayde's Stash too (cs1); cinematics 165, 167, 186 play; four more whole (187, 191, 198, 209) on a third-party restoration loaded locally (not in this repo); the project's own story scripts for every story world, 45 (#515, #519-#524, #526, #527, #529, #530; order from the live captures where one exists, otherwise inferred from the row names and labelled), seventeen of them whole in game with the assist (Shrine of Oryx os182, The Archive os189; 6 Dec: os168, os170, os172, os174, os176, os178, os184, os187, os191, os193, os198, os209, os211, os275, os277); Chamber of Night's first try (os180) stopped in emulator graphics setup before the game; others offline or stub | replace the assist with played runs; author missing scripts (see activity rows) | Mission activity host (one per fireteam, in Bungie's data centre) | notes/d1-gdc2015-activity-hosts.md | ps4/d1-server/crates/d1-activity-host/src/script_bridge.rs, tools/script-host |
| sys-cine | Cinematics | partial | 165, 167 and 186 play start to finish; others unrun | bind and run the remaining cinematic rows | Mission activity host (one per fireteam, in Bungie's data centre) | notes/d1-gdc2015-activity-hosts.md | ps4/d1-server/crates/d1-activity-host/src/script_bridge.rs |
| sys-strikes | Strikes (incl. Nightfall and Heroic playlists) | partial | eight whole with the assist (synthetic, nobody played them): The Summoning Pits (me83b), The Shadow Thief (mw84b), The Devils' Lair (mw78h, 5 Dec), The Nexus (wh85, 5 Dec), and the four authored by #506 on 5 Dec: The Will of Crota (st79), Dust Palace (st80), Cerberus Vae III (st81), Winter's Run (st86); since 5 Dec afternoon seventeen: The Wretched Eye (sn90), Sepiks Perfected (sn91) and The Abomination Heist (sn92) on scripts authored in #511, and on the capture-corrected scripts of #514 with unlock flag 435 Echo Chamber (sp297), The Sunless Cell (sp291), Shield Brothers (sp294), Fallen S.A.B.E.R. (sp288) and the Taken King versions of The Shadow Thief (sp555) and The Will of Crota (sp561); Blighted Chalice crashed in phase 3 (sp340); every strike world now has a script (#511-#514, eight checked against the live captures in #514), but the Taken King and reworked strikes' playlist indices (72-77, 87, 89) are refused by the client's permission gate (URCHIN) before any script runs unless the save has unlock flag 435; The Undying Mind crashes in world even with the hold (mw82h); playlists served by the no-world stub (#516) | played runs of the strikes; whole runs of the other strikes; Nightfall modifiers | Mission activity host (one per fireteam, in Bungie's data centre); the Bungie service side: unknown | notes/d1-gdc2015-activity-hosts.md | ps4/d1-server/crates/d1-activity-host/src/encounter_framework.rs, activity_driver.rs |
| sys-raids | Raids (Vault of Glass, Crota's End, King's Fall, Wrath of the Machine) | partial | four whole with the assist (synthetic, nobody played them): Crota's End (ce1), Wrath of the Machine (wotmh1, 5 Dec), King's Fall (kfh3, 9 phases, 5 Dec) and Vault of Glass (vogh3, 10 phases, 5 Dec); earlier kfh1, kfh2, vogh1 and vogh2 ended at the lab launcher's 25-minute session limit, and the vogh phase-0 restarts came from host-loop stalls of 27 to 44 s | played runs without the assist; derive the permission flags from content | Mission activity host (one per fireteam, in Bungie's data centre) | notes/d1-gdc2015-activity-hosts.md | ps4/d1-server/crates/d1-activity-host/src/encounter_framework.rs, checkpoints.rs |
| sys-raid-hard | Raid Normal and Hard difficulties | stub | the Hard rows (13, 14, 16, 161, 381, 619 to 626) are separate indices; no difficulty-specific content served | read the Hard modifiers from content; wire them in the framework | unknown (a Bungie-side service; the GDC note names only a world server for characters and progression) | unknown | ps4/d1-server/crates/d1-activity-host/src/encounter_framework.rs |
| sys-aot | Age of Triumph (raid challenges, Triumph rows) | stub | D1_AOT_STUB (#517, default off): d1-responder logs the record-book progression rows (Triumph) from its rewards tables; raid challenge rules not built; the Age of Triumph credits rows are served by the no-world stub (#516); unit-tested | needs evidence of the challenge rules; unknown owner | unknown (a Bungie-side service; the GDC note names only a world server for characters and progression) | unknown | ps4/d1-server/crates/d1-responder/src/age_of_triumph.rs |
| sys-patrol | Patrol per destination (Cosmodrome, Moon, Venus, Mars, Dreadnaught, Plaguelands) | partial | six patrol worlds load in game (Cosmodrome, Moon, Venus, Mars, Dreadnaught, Plaguelands; pat93f to pat97f and pat424f, 7 Dec; notes/ps4-56578-patrol-worlds-2026-12-07.md), started by a lab launch shortcut; nobody moved, no enemies or events seen | start one from the Director and cross an area border; run the patrol scripts (enemies, beacons, public events); Taken spawn cycles; chests | Bubble activity host (one per public bubble instance) | notes/d1-gdc2015-activity-hosts.md | ps4/d1-server/crates/d1-activity-host/src/public_host.rs, open_world.rs |
| sys-events | Public events | offline only | tier incident sets from captures; unit tests only | a native event run | Bubble activity host (one per public bubble instance) | notes/d1-gdc2015-activity-hosts.md | ps4/d1-server/crates/d1-activity-host/src/public_events.rs |
| sys-poe | Prison of Elders and Challenge of the Elders | offline only | framework waves with stand-in scoring; the playlists (332 to 334) name no world | wave and boss evidence; resolve the playlists | Mission activity host (one per fireteam, in Bungie's data centre) | notes/d1-gdc2015-activity-hosts.md | ps4/d1-server/crates/d1-activity-host/src/encounter_framework.rs |
| sys-forge | Archon's Forge | stub | no manifest row of its own; no capture (Rise of Iron was never on the 360) | needs evidence from the client; unknown owner | unknown (a Bungie-side service; the GDC note names only a world server for characters and progression) | unknown | ps4/d1-server/crates/d1-activity-host/src/encounter_framework.rs |
| sys-crucible | Crucible (every mode, match flow, scoreboard) | offline only | MatchDriver whole matches through fake clients; no native match yet | two-client harness native match (#486) | Combat on the console physics host, peer-to-peer; the server owns match state, scoring, scoreboard and rewards | notes/ps4-56578-strikes-raids-crucible-2026-11-05.md:53 | ps4/d1-server/crates/d1-activity-host/src/pvp_driver.rs, pvp_wire.rs |
| sys-ib | Iron Banner | offline only | grant path unit-tested; Iron Banner Tower has no world | bind the Iron Banner Tower; run natively | Combat on the console physics host, peer-to-peer; the server owns match state, scoring, scoreboard and rewards | notes/ps4-56578-strikes-raids-crucible-2026-11-05.md:53 | ps4/d1-server/crates/d1-activity-host/src/pvp_driver.rs, rewards.rs |
| sys-trials | Trials of Osiris | offline only | card over nine matches through fake clients; Lighthouse world bound | native run; card persistence | Combat on the console physics host, peer-to-peer; the server owns match state, scoring, scoreboard and rewards | notes/ps4-56578-strikes-raids-crucible-2026-11-05.md:53 | ps4/d1-server/crates/d1-activity-host/src/pvp_driver.rs |
| sys-private | Private matches | partial | hand rows only (First Light); 24 Private Match modes name no world | bind the map set for each mode | Combat on the console physics host, peer-to-peer; the server owns match state, scoring, scoreboard and rewards | notes/ps4-56578-strikes-raids-crucible-2026-11-05.md:53 | ps4/d1-server/crates/d1-activity-host/src/worlds.rs |
| sys-oryx | Court of Oryx | stub | D1_AH_COURT_OF_ORYX_STUB (#517, default off): d1-activity-host declares the Court of Oryx content of the Dreadnaught patrol export (ring_of_blood groups, tiered squads, rune statues); declared, not wired: nothing calls it yet; rune summons and tier bosses not built | needs the activity table row, a world and a script; owner unknown | unknown (a Bungie-side service; the GDC note names only a world server for characters and progression) | unknown | ps4/d1-server/crates/d1-activity-host/src/public_events.rs |
| sys-quests | Quests and bounties | partial | patrol beacons and bounty_complete incidents from captures; quest steps unit-tested | native bounty accept and complete | unknown (a Bungie-side service; the GDC note names only a world server for characters and progression) | unknown | ps4/d1-server/crates/d1-responder/src/bounties.rs |
| sys-vendors | Vendors and the Tower, Reef and Felwinter Peak social spaces | partial | Tower North populated with vendors open and the Tower walk with all areas live; Reef and Felwinter Peak never served | serve the Reef and Felwinter natively | unknown (a Bungie-side service; the GDC note names only a world server for characters and progression) | unknown | ps4/d1-server/crates/d1-responder/src/vendor.rs |
| sys-eververse | Eververse | stub | refund policy decoded; Silver purchase has no store | vendor stock and Bright Dust paths; Silver stays absent by design | unknown (a Bungie-side service; the GDC note names only a world server for characters and progression) | unknown | ps4/d1-server/crates/d1-responder/src/vendors |
| sys-gunsmith | Gunsmith | offline only | the Gunsmith vendor and its Armsday orders are served by d1-responder (vendors/armsday.rs, D1_SOCIAL=1), unit-tested: 5 of 25 orders verified, one order a week is a placeholder; not seen in game | buy an Armsday order in game; read stock and focus ranks from content | unknown (a Bungie-side service; the GDC note names only a world server for characters and progression) | unknown | ps4/d1-server/crates/d1-responder/src/vendors |
| sys-records | Record Books | partial | record rewards unit-tested; no capture of an account with progress | a capture or an eboot read of the readers | unknown (a Bungie-side service; the GDC note names only a world server for characters and progression) | unknown | ps4/d1-server/crates/d1-responder/src/progression.rs |
| sys-grimoire | Grimoire | partial | cards and score as data; no wire structure decoded | decode the wire structure from the client | unknown (a Bungie-side service; the GDC note names only a world server for characters and progression) | unknown | ps4/d1-server/crates/d1-responder/src/progression.rs |
| sys-srl | Sparrow Racing League | offline only | PVP_RACING rows have worlds; no racing match run | native race; the SRL Tower (index 4) | Combat on the console physics host, peer-to-peer; the server owns match state, scoring, scoreboard and rewards | notes/ps4-56578-strikes-raids-crucible-2026-11-05.md:53 | ps4/d1-server/crates/d1-activity-host/src/pvp_driver.rs |
| sys-fotl | Festival of the Lost | stub | the Tower variant (index 5) and Felwinter copies have worlds; no event content served | event vendors and masks from content; owner unknown | unknown (a Bungie-side service; the GDC note names only a world server for characters and progression) | unknown | ps4/d1-server/crates/d1-responder/src/vendors |
| sys-dawning | The Dawning | stub | credits row (570) names no world; the Tower variant (index 3 harvest/other) unconfirmed | event vendor and rewards from content; unknown | unknown (a Bungie-side service; the GDC note names only a world server for characters and progression) | unknown | ps4/d1-server/crates/d1-responder/src/vendors |
| sys-factions | Factions and reputation | partial | faction progressions as data; reputation amounts placeholder | real reputation amounts; native grant | World server (holds characters and progression) | notes/d1-gdc2015-activity-hosts.md | ps4/d1-server/crates/d1-responder/src/progression.rs |
| sys-creation | Character creation and progression (Light, levels, subclasses, talent grids) | partial | Titan, Hunter, Warlock created natively; deletion and appearance change unrun; talent grids unit-tested | run deletion; serve 506; native talent grid | World server (holds characters and progression) | notes/d1-gdc2015-activity-hosts.md | ps4/d1-server/crates/d1-responder/src/character_create.rs, ps4/d1-server/crates/d1-bap/src/character_lifecycle.rs |
| sys-gear | Gear (infusion, upgrades, exotics, engrams, Cryptarch) | partial | inventory ops and loot tables unit-tested; starter rifle pickup seen | native infusion and engram decode | unknown (a Bungie-side service; the GDC note names only a world server for characters and progression) | unknown | ps4/d1-server/crates/d1-responder/src/inventory_ops.rs; ps4/d1-server/crates/d1-bap/src/investment_ops.rs, loot.rs |
| sys-materials | Materials and currencies | partial | currency rows unit-tested; caps placeholder | native spend and cap checks | unknown (a Bungie-side service; the GDC note names only a world server for characters and progression) | unknown | ps4/d1-server/crates/d1-responder/src/inventory_ops.rs |
| sys-mail | Mail (Postmaster) | partial | vendor rows decoded; the claim path unknown | a capture of a Postmaster claim | unknown (a Bungie-side service; the GDC note names only a world server for characters and progression) | unknown | ps4/d1-server/crates/d1-responder/src/inventory_ops.rs |
| sys-clans | Clans | stub | D1_CLAN_STUB (#517, default off): d1-responder recognises and logs clan messages 44/45; no clan service, replies unchanged; unit-tested | unknown wire; needs a capture | unknown (a Bungie-side service; the GDC note names only a world server for characters and progression) | unknown | ps4/d1-server/crates/d1-responder/src/social_hooks.rs |
| sys-fireteams | Fireteams and the party | partial | fireteam code unit-tested; fireteam of N runs N script bridges | native two-client fireteam | unknown (a Bungie-side service; the GDC note names only a world server for characters and progression) | unknown | ps4/d1-server/crates/d1-mp/src/fireteam.rs |
| sys-matchmaking | Matchmaking | offline only | playlists and queue unit-tested; skill matchmaking (BAP 34/35) fields unknown | native playlist match | unknown (a Bungie-side service; the GDC note names only a world server for characters and progression) | unknown | ps4/d1-server/crates/d1-bap/src/matchmaking.rs, d1-mp/src/matchmaking.rs |
| sys-orbit | Orbit and the Director | works in game | orbit loads, Set Destination, Director launches (docs/COVERAGE.md section 3); the launch rules' unlock flags still read zero | keep the predictor in step with served flags | unknown (a Bungie-side service; the GDC note names only a world server for characters and progression) | unknown | ps4/d1-server/crates/d1-responder/src/director.rs |
| sys-settings | Settings | works in game | native Settings display and persistence (docs/COVERAGE.md section 2; notes/ps4-56578-account-settings-2026-11-12.md) | non-English labels | unknown (a Bungie-side service; the GDC note names only a world server for characters and progression) | unknown | ps4/d1-server/crates/d1-responder/src/account_user_data.rs |
| sys-permissions | Activity launch permissions (the unlock-flag gate) | partial | King's Fall passes with probe-seeded flags +435 -3390 -307 (pg160d1 20261204-143217Z); Vault of Glass passes with flag 128 (vogh1 to vogh3, 5 Dec); The Coming War (235) needs flag 435 (pg235a1 refused, pg235a2 passed, 5 Dec); 241 and 275 refused (4 Dec probes) | derive the requirement expressions from content and serve their flags | unknown (a Bungie-side service; the GDC note names only a world server for characters and progression) | unknown | ps4/d1-server/crates/d1-responder/src/player_store.rs |
| sys-rewards | Completion and rewards screen | partial | rewards screen with the player row reached on every whole run; item slots and counters partly placeholder | real counters, item rows | Mission activity host (one per fireteam, in Bungie's data centre); the Bungie service side: unknown | notes/d1-gdc2015-activity-hosts.md | ps4/d1-server/crates/d1-activity-host/src/rewards.rs, completion.rs |
| sys-store | Account and character store | partial | store path matches fixtures in unit; first-serve in game | native store sign-on | World server (holds characters and progression) | notes/d1-gdc2015-activity-hosts.md | ps4/d1-server/crates/d1-responder/src/store.rs |
| act-triggers | Activity systems: trigger volumes | partial | seen with the walker in A Guardian Rises only; assist releases elsewhere (player-path audit of 4 Dec (private; run ids in the 4 Dec op log)) | generate a trigger-volume table per mission; fix the probe trigger-to-box pairing | Client-owned: the clients are the physics host and simulate it | notes/d1-gdc2015-activity-hosts.md | ps4/d1-server/crates/d1-activity-host/src/sense.rs, script_bridge.rs |
| act-interactables | Activity systems: interactables, plates, relics | partial | Restoration Deploy Ghost works (#407); assist elsewhere (player-path audit of 4 Dec (private; run ids in the 4 Dec op log)) | map each to the client use report (template #407) | Client-owned: the clients are the physics host and simulate it | notes/d1-gdc2015-activity-hosts.md | ps4/d1-server/crates/d1-activity-host/src/script_bridge.rs |
| act-squad-deaths | Activity systems: squad and boss deaths | partial | the udt 6 squad-sense path exists and kills were seen in A Guardian Rises only (sense35/97/116); the assist writes reported-dead elsewhere | one real fight in a scripted strike with D1_AH_SENSE_SCHEMAS on | Client-owned: the clients are the physics host and simulate it | notes/d1-gdc2015-activity-hosts.md | ps4/d1-server/crates/d1-activity-host/src/sense.rs (sidecar reportSquadAlive) |
| act-brands | Activity systems: brands, buffs, sigils, glyphs, Oculus and Monoliths | stub | assist only; the client signal is unknown | find the buff-applied incident; decode the Monolith report | Client-owned: the clients are the physics host and simulate it | notes/d1-gdc2015-activity-hosts.md | ps4/d1-server/crates/d1-activity-host/src/script_bridge.rs |
| act-timers | Activity systems: timers and world-object waits | partial | real timers run; timer-or-squad waits stall (mw223b); writer threads mostly fixed offline (#480, #482, #490) | rerun mw223b with the squad kind off; confirm the slice-entry event starts the writers | Mission activity host (one per fireteam, in Bungie's data centre) | notes/d1-gdc2015-activity-hosts.md | tools/script-host, ps4/d1-server/crates/d1-activity-host/src/script_bridge.rs |
| act-enemy-ai | Activity systems: enemy spawning, AI, damage, shields, ammo, supers, orbs | partial | spawning seen in A Guardian Rises; others placed by scripts, client spawn unseen; the Striker super works there; AI and damage not decoded for the bot | check frames and sensors in kf3 and ce1; bot combat decode | Client-owned: the clients are the physics host and simulate it | notes/d1-gdc2015-activity-hosts.md | ps4/d1-server/crates/d1-activity-host/src/sense.rs, entity.rs |
| act-boss-health | Activity systems: boss health | stub | the assist fakes fractions; udt 6 actor_health exists | confirm actor_health in a real boss fight | Client-owned: the clients are the physics host and simulate it | notes/d1-gdc2015-activity-hosts.md | ps4/d1-server/crates/d1-activity-host/src/sense.rs |
| act-wipe | Activity systems: darkness zones, wipes, death, revive and respawn | offline only | offline only (#442, D1_AH_HARD_WIPE unset in ce1 and kf3); the respawn deadline is a lab stand-in | kill the lab player in a darkness-zone world and watch the death counters | Mission activity host (one per fireteam, in Bungie's data centre) | notes/d1-gdc2015-activity-hosts.md | ps4/d1-server/crates/d1-activity-host/src/script_bridge.rs |
| act-checkpoints | Activity systems: mid-activity checkpoints | stub | framework present; never written in scripted raids (ce1 wrote none); script phases do not drive ActivityRun::EncounterComplete | script phase to EncounterComplete | Mission activity host (one per fireteam, in Bungie's data centre) | notes/d1-gdc2015-activity-hosts.md | ps4/d1-server/crates/d1-activity-host/src/checkpoints.rs, encounter_framework.rs |
| act-lockout | Activity systems: raid weekly lockout | offline only | never run; follows checkpoints | restart a raid after checkpoints work | unknown (a Bungie-side service; the GDC note names only a world server for characters and progression) | unknown | ps4/d1-server/crates/d1-activity-host/src/checkpoints.rs |
| act-hud | Activity systems: objectives and HUD | partial | A Guardian Rises, Restoration and 14 endings seen in game | per-mission frame checks | Mission activity host (one per fireteam, in Bungie's data centre) | notes/d1-gdc2015-activity-hosts.md | ps4/d1-server/crates/d1-activity-host/src/script_bridge.rs |
| act-loot | Activity systems: end-of-activity loot | partial | the grant path ran in game (ce1); rows incomplete for 176, 196, 200 | fix those rows | Mission activity host (one per fireteam, in Bungie's data centre); the Bungie service side: unknown | notes/d1-gdc2015-activity-hosts.md | ps4/d1-server/crates/d1-activity-host/src/rewards.rs |
| act-chests | Activity systems: raid chests and per-encounter drops | stub | a stand-in raid chest: raid chest and loot pushes are forwarded as item grants (activity_driver.rs, D1_RAID_LOOT_PUSH=1); per-encounter drop tables not built | capture a Crota chest (51539) and serve it behind a knob | unknown (a Bungie-side service; the GDC note names only a world server for characters and progression) | unknown | ps4/d1-server/crates/d1-activity-host/src/activity_driver.rs |
| act-engrams | Activity systems: engram and material drops | offline only | placeholder chances, fixed seed | source the drop rates from client data | unknown (a Bungie-side service; the GDC note names only a world server for characters and progression) | unknown | ps4/d1-server/crates/d1-bap/src/loot.rs |
| act-xp | Activity systems: XP, Light and reputation | stub | placeholders (XP 900, Light 385) | XP curves and the Light sum from client data | World server (holds characters and progression) | notes/d1-gdc2015-activity-hosts.md | ps4/d1-server/crates/d1-responder/src/progression.rs |
| act-fireteam | Activity systems: fireteam, join in progress | offline only | fake clients only | a second emulated client (#486 harness) | Mission activity host (one per fireteam, in Bungie's data centre) | notes/d1-gdc2015-activity-hosts.md | ps4/d1-server/crates/d1-activity-host/src/fireteam.rs |

System counts: works in game 3, partial 26, offline only 12, stub 13, missing 0. Total 54.

### 21.2 Activities by group

Every index is grouped by kind and state. Per-index evidence, next step and architecture are in the TSV.

| Group | Count | Indices |
|---|---:|---|
| arena / offline only | 16 | 27-38, 335-338 |
| arena / stub | 3 | 332-334 |
| cinematic / works in game | 3 | 165, 167, 186 |
| cinematic / partial | 2 | 230, 234 |
| cinematic / offline only | 2 | 195, 206 |
| cinematic / stub | 5 | 231, 233, 382, 384, 386 |
| credits / works in game | 1 | 229 |
| credits / stub | 7 | 163, 232, 385, 570-572, 652 |
| crucible / offline only | 35 | 131-159, 374-379 |
| crucible / stub | 88 | 98-130, 343-373, 400-423 |
| patrol / partial | 6 | 93-97, 424 |
| patrol / offline only | 3 | 9-11 |
| patrol / stub | 1 | 8 |
| quest / partial | 7 | 213, 222, 226, 250, 457, 459-460 |
| quest / offline only | 8 | 247-249, 251-252, 264-265, 458 |
| quest / stub | 23 | 225, 227-228, 237, 243-246, 253, 256-258, 261-263, 266-267, 339, 535, 539, 541, 543-544 |
| raid / partial | 4 | 12, 15, 160, 380 |
| raid / offline only | 13 | 13-14, 16, 161, 381, 619-626 |
| social / partial | 2 | 0-1 |
| social / offline only | 18 | 2-7, 39-40, 162, 383, 397-399, 550-554 |
| story / partial | 38 | 164, 166, 168, 170, 172, 174, 176, 178, 180, 182, 184, 187, 189, 191, 193, 196, 198, 200, 202, 204, 207, 209, 211, 214, 216, 218, 220, 223, 235, 241, 275, 277, 387, 389, 391, 393, 395, 606 |
| story / offline only | 115 | 169, 171, 173, 175, 177, 179, 181, 183, 185, 188, 190, 192, 194, 197, 199, 201, 203, 205, 208, 210, 212, 215, 217, 219, 221, 224, 236, 238-240, 242, 254-255, 259-260, 268-274, 276, 278-279, 388, 390, 392, 394, 396, 520-534, 536-538, 540, 542, 545-549, 578-605, 607-618 |
| story / stub | 5 | 573-577 |
| strike / partial | 18 | 78-86, 90-92, 288, 291, 294, 297, 555, 561 |
| strike / offline only | 191 | 17-26, 41-70, 72-77, 87-89, 289-290, 292-293, 295-296, 300, 302-310, 340-341, 426-456, 462-482, 484-504, 506-519, 556-560, 562-569, 628-651 |
| strike / stub | 6 | 71, 425, 461, 483, 505, 627 |
| strike-playlist / offline only | 33 | 280-287, 298-299, 301, 311-331, 342 |

Activity counts: works in game 4, partial 77, offline only 434, stub 138, missing 0. Total 653.


## Summary counts

Counted over the 146 system rows above, not the per-mission table. A row can name several
sources, so the source counts overlap.

| | Rows |
|---|---:|
| Built: yes | 30 |
| Built: partial | 102 |
| Built: no | 14 |
| Source names verified game data | 77 |
| Source names a live capture | 32 |
| Source names community data | 19 |
| Source names a labelled placeholder | 34 |
| Tested: a baseline native run (before the build-out; some of them failures) | 35 |
| Tested: unit only | 87 |
| Tested: none | 24 |
| Tested natively since the build-out | not recounted (see below) |

These counts are as of 6 November and were not recomputed for the rows added on 12 November. Seen natively since the
build-out, from the notes: the reveal and A Guardian Rises to the rifle and the Divide from the scripts (6–7 Nov); the
Director launch and Restoration's public start (fg4b to fg7b); character creation (7–8 Nov); The Speaker and The Awoken
(7 Nov); the reveal's hand-off to Tower North (8 Nov); the sight reticle and account settings persistence (12 Nov).
Everything else in the unit-only rows has still not run in the game.

Missions: 78 story, cinematic and quest missions (201 activities) have a world, and 15 story-kind
activities name none. Of 653 activities, 534 have a world (stream Q). Rewards rules alone ([rewards note](../notes/ps4-56578-rewards-and-growth-2026-11-05.md)):
20 verified, 14 community, 19 placeholder.

## What the integrated native test must check first

In order. Each step needs the ones before it. Compare each against `-Profile baseline` on the same
emulator build.

1. **The launch.** `d1-full-game.ps1 -DryRun`, then a run: every `[server]` knob reads SET in the
   responder's table, and `manifest.json` lists only the expected `dropped` knobs. Only one
   responder opens the store.
2. **Sign-on from the store.** The store's first serve reaches character select and orbit with the
   same Guardian as baseline.
3. **The native codec and the stamp.** Under `D1_RSAT_NATIVE=1` and `D1_AH_SENSOR_STAMP=1`, the boot
   world and Tower North load and stay connected through an idle stretch, with no native codec
   error. Compare slow-turn warnings against baseline.
4. **Tower North as a social space** with the public host on: it loads populated, vendors open,
   and the join registers one shared instance.
5. **Vendor and inventory ops through the social path and the store:** a purchase (901), an equip
   (403), a dismantle (402) and the first native vault transfer (405). Each is pushed back and shows
   in the client.
6. **Persistence.** Sign off, start a second run with the same store: everything from step 5 is
   still there, and `account-<soid>.json`'s `history` names it.
7. **The reveal, script-driven.** `D1_AH_ACTIVITY_REMAP=164:165`: the bridge sends lifetime
   0 → 1 → 4 → 6 → 8 and both cinematics play. The grant and the completion reach the store once
   (sub 41, no double XP).
8. **The hand-off.** After 165 the client launches the Tower, not orbit. Seen in run rev11 (8 Nov) through the lab's step schedule ([notes](../notes/ps4-56578-reveal-tower-2026-11-08.md)).
9. **Rewards into the wallet.** A grant changes Glimmer and Legendary Marks (slot 310) in the
   client. Two vendor ops inside one push round trip lose no XP (review 3).
10. **A generated world.** Restoration (166) from the Director, with the private start: a world
    loads. Seen in run fg7b (6 Nov): the Guardian spawned in the public bubble. Then The Dark Within (168) and The Speaker (167); the
    sidecar answers every tick.
11. **A Guardian Rises, script-driven, end to end:** 164 to its post-game, the CONTINUE gate (subs
    40/673) set by the scripted completion.
12. **A public instance.** Restoration's public start (the full-game profile since fg5): the
    ambassador's search, the `+0x19` release, the client's new public instance, the
    region-56 instance's entry-only list served and its slot freed on leave.
13. **The emulator PRs.** Deploy an integration build of fork #7 and #8 and run their A/B: the boot
    log lines, the PC layout, audio sync and the draw-stats medians.
14. **A strike** through the framework (add one to `D1_AH_WORLDS_ACTIVITIES`, for example The
    Devils' Lair): encounters open, a checkpoint is saved, Nightfall's wipe returns to orbit.
15. **Two clients** (after O3): two identities, one fireteam, one shared instance, grants to the
    right player.
16. **A Crucible playlist or private match** on a generated map: the match state and the
    scoreboard row (`D1_AH_CRUCIBLE=1` with the map's line in `D1_AH_CRUCIBLE_ACTIVITIES`; two
    clients for a real match).

## Placeholders that need new evidence

| Placeholder | Where | What would settle it |
|---|---|---|
| Crucible score limits, time limits, points, mercy and round counts | `activities/crucible.json` | A capture of a matchmade Crucible match of each mode, or a whole-package scan for what references the 46 preset option tags |
| Which scoreboard program each mode uses | `crucible.json`, `scoreboard-definitions.json` | The same capture (its row 15), or the content that references the 23 definitions |
| Crucible kill attribution, the countdown's lifetime, round breaks, the 7 → 8 delay, `score_to_win`'s list and type | `pvp_driver.rs`, `scoreboard_rows.rs` | The same capture: [what to record](../notes/ps4-56578-crucible-wire-2026-11-06.md#placeholders-and-what-one-captured-match-would-settle) |
| `min_players` and the map rotation | `encounter_framework.rs` | A capture of a playlist's matchmaking |
| Encounters of the eight strikes with neither script nor capture | `definitions/strikes.json` | Captures of those strikes, or Codie's scripts for them |
| Checkpoints and darkness zones of capture-derived strikes | `definitions/strikes.json` | A capture with a wipe, or the scripts |
| Raid encounter lists, difficulties and Age of Triumph challenges | `definitions/raids.json` | Raid captures (none for King's Fall or Wrath of the Machine on the 360), or the raids' scripts |
| Prison of Elders and Challenge of the Elders waves, scoring, threshold 30,000 | `definitions/arenas.json` | Arena captures, or the arena scripts |
| Archon's Forge tiers and timer | `definitions/arenas.json` | A PS4 capture of Rise of Iron, or its scripts |
| Weekly Heroic and Nightfall strike and skull rotation | `catalog.json` | A history of the weekly rotation (community archives), checked against a capture |
| "A respawn after a wipe ends it" | `activity_driver.rs` | An eboot read of the hard-wipe handshake, or a capture of a wipe |
| Engram drop chances, the Light spread and slow zone, decrypt upgrades, the fallback pool | `rewards/placeholders.rs` | Counts from recordings or PS4 captures of Year 3 play (the 360 captures are Year 1) |
| Legendary Marks weekly cap (100) | `rewards/placeholders.rs` | Rise of Iron patch notes or a capture that reaches the cap |
| Dismantle yields: basic and exotic, and Marks for armour (2) | `inventory_ops.rs`, `rewards/placeholders.rs` | #328 settles uncommon, rare and legendary (3 Marks for armour too); a capture dismantling basic and exotic gear settles the rest |
| Uncommon engram → material amount | `rewards/placeholders.rs` | A capture of a level-40 pickup |
| Talent node costs and random rolls | `rewards/placeholders.rs` | #328's one 801 is the stand-in for every node; the node steps' requirement lists from the owned content (step `+0x98`), or more 801s across item tiers |
| Item XP share | `rewards/placeholders.rs` | #328's 10 item updates on a turn-in fit "every equipped grid item"; a decoded 56578 item object would confirm it |
| Node-state bytes, level for a Light, stat rolls | `item_instance.rs` | Serve an instance with one node toggled and read it back; read the level curve (`d1-oracle character derived-stat`) |
| Character Light weights | `rewards` (community) | An eboot read of `0x265EF0` against a known loadout |
| Infusion cost | `rewards/placeholders.rs` | A capture of an 804, and its push |
| Grimoire card triggers, Record Book points | `rewards` | A capture of an account with Grimoire and Record Book progress, or the eboot's readers |
| A Guardian Rises' 900 XP and the other stand-in completion rows | `progression/activity-rewards.tsv` | A capture of each mission's completion push (XP is in the profile's later fields, which need a 51539 executable's descriptors to read) |
| The 901 stamp's unit | `player_store.rs` | #328 shows it rising about one a second: a run that buys twice, timed |
| Which sales a stock refresh picks; one Armsday order a week; Xûr's 48 hours | `vendors/rotation.rs` | A history of vendor stock (community archives); the "Max Orders Placed" number from content |
| 902 as "take back" | `social_hooks.rs` | Nothing sends it in 56578: drop it unless a sender is found |
| Lost Items bucket (0x10 or 0x14), the Postmaster claim path | `inventory_ops.rs` | A capture or native run of a Postmaster claim |
| The unequip replacement; the transfer direction | `inventory_ops.rs` | A native run of each from the character screen |
| Character creation grant | `starting-kit.tsv` | A native create, or a capture of one |
| Public-event later spells and time limits; event activity hashes | `public_events.rs` | A capture that stays through two events in one instance; content for the hashes |
| Patrol beacon goals | `open_world.rs` | The beacons' content rows, or the incidents' names |
| Chest and node respawn (60 s); empty-instance retire (300 s) | `open_world.rs`, `public_registry.rs` | A capture that revisits a chest |
| Social-space cap (16) | `open_world.rs` | A capture in a busy Tower, or the names of the matchmaking configuration's numbers |
| Matchmaking search scores; the `f7`/`f8` field numbers; BAP 23's own-id rule | `d1-mp` | A PS4 capture of matchmaking, or an eboot read of the search encoder |
| The completion body's counters and session id; the mission-phase tuple | `completion.rs`, `script_bridge.rs` | An eboot read of the counter names, or a PS4 capture |
| Generated list values and five stand-in starts | `worlds/` | Memory reads or captures of each world |
| Light 385 on the lab Guardian and its post-game pushes | `lab-base.env`, fixtures | Serve the level-1 Guardian by default once the route allows it |

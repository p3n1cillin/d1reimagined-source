<!-- SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# Generated base scripts for build 56578

Rough, working BullShcript bases for every PvE activity that has no restored script: one folder per
world, written by `tools/ps4_setup/d1-script-base.py` from the world's content export. They are not
Bungie's scripts and not the Fukugen Daihon restorations: the flow is inferred from row order and row
names, so each file says so in its header. A hand-authored script replaces a base one world at a time
(King's Fall, `raid_epiphany`, is authored separately and is not generated here).

Offline results only: every number below is from the script host's replay with the lab assist
(`D1_AH_SCRIPTS_ASSIST` semantics, synthetic), never from a game run.

**Generate locally; never commit the output.** The generated folders are derived from the private content
exports (row names, import identifiers and bundle hashes for every world), so `ps4/scripts/56578/generated/`
is in `.gitignore`. Each user generates them from their own exports:

```
python tools/ps4_setup/d1-script-base.py --exports <content export folder> --restored <restored scripts folder> --out ps4/scripts/56578/generated
node tools/script-host/tools/replay-generated.mjs ps4/scripts/56578/generated --seconds 1800
```

**Loading in the lab** uses `D1_SCRIPTS_DIR_FOR=<world>=<generated folder>` and needs the script host's
merge of the shared binders from `D1_SCRIPTS_DIR` (PR #483). The replay runner overlays the generated
folder on `D1_SCRIPTS_DIR` in memory, which is the same result.

## Layout

```
generated/<world>/es/generated/<world>/
    <world>.es              root: @activity_bundle (the bundle holding the phase rows), @activity,
                            @start_slice, one @phase per phase row, one member per phase
    <world>_missionN.esp    phase N: objectives, the phase's own squads and triggers
    gen_<bundle>.es         one autonomous encounter per bundle that holds squads
```

The folders hold generator output only. They have no `bs/` binders or utility scripts: those come
from the restored folder (`D1_SCRIPTS_DIR`), which is local use only and is never copied here.

## Ordering rule

1. Phases run in the order of the export's phase rows (type 60). If every phase name carries a
   distinct number (`phase00`, `objective02`) they run in that number's order instead.
2. Inside a phase, objectives run in row order: each is begun, waited for and ended in turn. A trigger
   objective waits for its own trigger; an interactable objective is bound to its object's import
   identifier and waits for the interaction; a generic one waits for the phase's squads placed so far.
3. A phase's own squads (rows named `<phase>.sq_*`, flat names and arrays only) are placed in at most 6
   waves, one wave per objective, the rest after the last objective, each wave after the previous one
   is cleared, or 60 s pass: the 60 s only lets the next wave be PLACED without the earlier squads dying; the
   phase itself still ends only when all its squads are cleared. After the objectives the phase waits for all its squads cleared, then for
   its own player triggers and monitors to be met.
4. A bundle with squads that is not the phase bundle is an autonomous encounter (`@startup`): its
   squads, in at most 6 waves (grouped by the first two name tokens), wave i behind the bundle's i-th
   player trigger in row order when it has one, otherwise after the previous wave is cleared.
5. The first phase waits for all players ready and sets the lifetime active. The last phase ends with
   `set_activity_complete()`, and its `complete()` ends the game (`end_game(30)`).

What it does not do: archetype instances (`name[0].member` rows), objects, doors, sequences,
cinematics, AI objectives and tasks, loot, named squad members. Phase order comes from row order, which
is not always the story order (several worlds list boss phases before their approach phases). Start
region: a phase's own location row, else the previous phase's, else the lowest slice set's region (a
stand-in). Squads of a bundle some restored script already covers are left to that script.

## Regenerate and replay

```sh
python tools/ps4_setup/d1-script-base.py --exports <D1_BUNDLES_DIR> --out ps4/scripts/56578/generated     --restored <D1_SCRIPTS_DIR>          # --list prints the include/skip table only
D1_SCRIPTS_DIR=<restored> D1_BUNDLES_DIR=<exports> node tools/script-host/tools/replay-generated.mjs     ps4/scripts/56578/generated --seconds 1800 --md summary.md
```

## Loading one in the host

A generated folder is an overlay, not a complete script folder. The replay tool merges it in memory
over `D1_SCRIPTS_DIR` (a restored file that starts the same activity is dropped, so the base replaces a
start stub). `D1_SCRIPTS_DIR_FOR=<world>=<folder>` needs the host loader to take shared binders from
`D1_SCRIPTS_DIR` for an activity folder; until that loader change lands, stage a merged copy outside
the repository.

## Include and skip list

- **include, no restored script** (61): `arena_angelfish`, `arena_champion`, `arena_goldfish`, `cinematic_efrideet`, `cinematic_fall`, `cinematic_peace`, `mars_portal_1_com01`, `mars_portal_2_com01`, `mars_portal_3_com01`, `mission_beagle`, `mission_deja`, `mission_destroyer`, `mission_fireworks`, `mission_hound`, `mission_marathon_hunter`, `mission_marathon_titan`, `mission_marathon_warlock`, `mission_memory`, `mission_microwave`, `mission_mutt`, `mission_omen`, `mission_paradox`, `mission_pitbull`, `mission_pug`, `mission_research`, `mission_rook`, `mission_souvenir`, `mission_toaster`, `mission_topknot`, `mission_turing`, `mission_word`, `moon_raid_1`, `quest_apollo`, `quest_catalyst`, `quest_deadflower`, `quest_helium`, `quest_hydrogen`, `quest_lithium`, `quest_nightcrawler`, `quest_nitrogen`, `quest_oxygen`, `quest_paper`, `quest_peekaboo`, `quest_radium`, `quest_rock`, `quest_scissors`, `quest_screw_dlc01`, `quest_sightline`, `raid_promise`, `strike_dolphin_dlc03`, `strike_kingpin`, `strike_lobster`, `strike_oath`, `strike_overlord`, `strike_oyster`, `strike_pandora`, `strike_reliquary`, `strike_starfish`, `strike_tracker`, `strike_turtle_dlc03`, `venus_portal_2_redux`
- **include, restored start stub only** (18): `act_cinematic_queen_101`, `act_cosmo_m5_refinery`, `act_cosmo_m6_rasputin`, `act_mars_m03_penthouse`, `act_moon_m4_uppercitadel`, `act_moon_m6_reactor`, `act_moon_m7_selection`, `act_venus_m02_southern_tides`, `act_venus_m05_vault`, `act_venus_m06_ketch`, `cine_end`, `cine_speaker`, `cosmo_portal_2`, `mars_portal_1`, `mars_portal_2`, `venus_portal_1`, `venus_portal_2`, `venus_raid_1`
- **skip, hand-authored elsewhere (King's Fall)** (1): `raid_epiphany`
- **skip, no phase rows** (41): `ambient_bootstrap`, `ambient_cinematic_queen`, `ambient_cinematic_trv`, `ambient_city_tower`, `ambient_cosmo`, `ambient_cosmo_plaguelands`, `ambient_fenrir_fireworks`, `ambient_fenrir_research`, `ambient_hiveship`, `ambient_impactsite`, `ambient_marathon_hunter`, `ambient_marathon_titan`, `ambient_marathon_tower`, `ambient_marathon_warlock`, `ambient_mars`, `ambient_mercury`, `ambient_moon`, `ambient_moon_hive_raid1`, `ambient_observatory_iron`, `ambient_reef`, `ambient_venus`, `city_tower_chalice`, `city_tower_crimson`, `city_tower_default1`, `city_tower_fol`, `city_tower_harvest`, `city_tower_queen`, `city_tower_srl`, `fotl_observatory`, `hiveship_patrols_1`, `mission_marathon_tower`, `orbit`, `patrol_accel_com01`, `patrol_deltas_com01`, `patrol_plains_com01`, `patrol_shat_com01`, `plaguelands_patrol`, `social_fotl`, `social_landing`, `social_observatory`, `social_observatory_iron_banner`
- **skip, pvp** (71): `ambient_pvp_anomaly`, `ambient_pvp_arena_hive`, `ambient_pvp_breach`, `ambient_pvp_cabal_camp`, `ambient_pvp_city_battleground`, `ambient_pvp_city_defense`, `ambient_pvp_colony_ship`, `ambient_pvp_cosmobattle`, `ambient_pvp_den`, `ambient_pvp_dos`, `ambient_pvp_eq`, `ambient_pvp_factory`, `ambient_pvp_greenhouse`, `ambient_pvp_hive_cell`, `ambient_pvp_icarus`, `ambient_pvp_ketch`, `ambient_pvp_longshot`, `ambient_pvp_marsbattle`, `ambient_pvp_moonbase`, `ambient_pvp_oasis`, `ambient_pvp_outskirts`, `ambient_pvp_refinery`, `ambient_pvp_rift`, `ambient_pvp_rooftops`, `ambient_pvp_srl_cosmo01`, `ambient_pvp_srl_mars01`, `ambient_pvp_srl_mercury01`, `ambient_pvp_srl_venus01`, `ambient_pvp_subway`, `ambient_pvp_tomb`, `ambient_pvp_venus_hcc`, `ambient_pvp_vertigo`, `ambient_pvp_vex_tube`, `ambient_pvp_well`, `ambient_pvp_wilderness_town`, `pvp_anomaly`, `pvp_arena_hive`, `pvp_breach`, `pvp_cabal_camp`, `pvp_city_battleground`, `pvp_city_defense`, `pvp_city_defense_carbon`, `pvp_colony_ship`, `pvp_cosmobattle`, `pvp_den`, `pvp_dos`, `pvp_eq`, `pvp_factory`, `pvp_greenhouse`, `pvp_hive_cell`, `pvp_icarus`, `pvp_ketch`, `pvp_longshot`, `pvp_marsbattle`, `pvp_moonbase`, `pvp_oasis`, `pvp_outskirts`, `pvp_refinery`, `pvp_rift`, `pvp_rooftops`, `pvp_srl_cosmo01`, `pvp_srl_mars01`, `pvp_srl_mercury01`, `pvp_srl_venus01`, `pvp_subway`, `pvp_tomb`, `pvp_venus_hcc`, `pvp_vertigo`, `pvp_vex_tube`, `pvp_well`, `pvp_wilderness_town`
- **skip, restored script with phases** (30): `act_cinematic_queen_102`, `act_cosmo_m0_5_hangar`, `act_cosmo_m0_highway`, `act_cosmo_m1_dome_a`, `act_cosmo_m2_dome_c`, `act_cosmo_m4_dome_c`, `act_mars_m01_valley`, `act_mars_m05_warbase`, `act_mars_m06_subway`, `act_mars_m07_lowergarden`, `act_moon_m1_launchtubes`, `act_moon_m3_lowercitadel`, `act_moon_m5_strength`, `act_venus_m01_engineering`, `act_venus_m07_northern_tides`, `cine_hangar`, `cine_reveal`, `cosmo_portal_1`, `mars_portal_3`, `mission_darksnow`, `mission_elevator`, `mission_pact`, `mission_pursuit`, `mission_touchdown`, `mission_traitor`, `moon_portal_2`, `quest_bonzo_dlc01`, `quest_infidel`, `quest_safari`, `strike_vampire`
- **skip, social space** (2): `fotl_mercury_social`, `mercury_social`

## Replay summary (offline, assist 20 s, up to 1800 script seconds)

| world | phases | reached | compile errors | activity_complete | script s | first blocking wait |
|---|---:|---:|---:|---|---:|---|
| act_cinematic_queen_101 | 2 | 2 | 0 | yes | 3 |  |
| act_cosmo_m5_refinery | 4 | 4 | 0 | yes | 85 |  |
| act_cosmo_m6_rasputin | 4 | 4 | 0 | yes | 121 |  |
| act_mars_m03_penthouse | 8 | 8 | 0 | yes | 263 |  |
| act_moon_m4_uppercitadel | 6 | 6 | 0 | yes | 130 |  |
| act_moon_m6_reactor | 6 | 6 | 0 | yes | 196 |  |
| act_moon_m7_selection | 6 | 6 | 0 | yes | 145 |  |
| act_venus_m02_southern_tides | 5 | 5 | 0 | yes | 166 |  |
| act_venus_m05_vault | 5 | 5 | 0 | yes | 169 |  |
| act_venus_m06_ketch | 5 | 5 | 0 | yes | 114 |  |
| arena_angelfish | 4 | 4 | 0 | yes | 238 |  |
| arena_champion | 3 | 3 | 0 | yes | 109 |  |
| arena_goldfish | 3 | 3 | 0 | yes | 109 |  |
| cine_end | 1 | 1 | 0 | yes | 2 |  |
| cine_speaker | 1 | 1 | 0 | yes | 2 |  |
| cinematic_efrideet | 1 | 1 | 0 | yes | 2 |  |
| cinematic_fall | 1 | 1 | 0 | yes | 2 |  |
| cinematic_peace | 1 | 1 | 0 | yes | 2 |  |
| cosmo_portal_2 | 8 | 8 | 0 | yes | 238 |  |
| mars_portal_1 | 9 | 9 | 0 | yes | 267 |  |
| mars_portal_1_com01 | 9 | 9 | 0 | yes | 291 |  |
| mars_portal_2 | 7 | 7 | 0 | yes | 167 |  |
| mars_portal_2_com01 | 7 | 7 | 0 | yes | 192 |  |
| mars_portal_3_com01 | 6 | 6 | 0 | yes | 172 |  |
| mission_beagle | 7 | 7 | 0 | yes | 190 |  |
| mission_deja | 11 | 11 | 0 | yes | 192 |  |
| mission_destroyer | 5 | 5 | 0 | yes | 127 |  |
| mission_fireworks | 3 | 3 | 0 | yes | 83 |  |
| mission_hound | 6 | 6 | 0 | yes | 245 |  |
| mission_marathon_hunter | 4 | 4 | 0 | yes | 35 |  |
| mission_marathon_titan | 5 | 5 | 0 | yes | 87 |  |
| mission_marathon_warlock | 4 | 4 | 0 | yes | 72 |  |
| mission_memory | 5 | 5 | 0 | yes | 179 |  |
| mission_microwave | 3 | 3 | 0 | yes | 62 |  |
| mission_mutt | 9 | 9 | 0 | yes | 272 |  |
| mission_omen | 6 | 6 | 0 | yes | 208 |  |
| mission_paradox | 10 | 10 | 0 | yes | 90 |  |
| mission_pitbull | 6 | 6 | 0 | yes | 167 |  |
| mission_pug | 7 | 7 | 0 | yes | 951 |  |
| mission_research | 4 | 4 | 0 | yes | 108 |  |
| mission_rook | 3 | 3 | 0 | yes | 42 |  |
| mission_souvenir | 6 | 6 | 0 | yes | 94 |  |
| mission_toaster | 5 | 5 | 0 | yes | 136 |  |
| mission_topknot | 10 | 10 | 0 | yes | 295 |  |
| mission_turing | 6 | 6 | 0 | yes | 182 |  |
| mission_word | 6 | 6 | 0 | yes | 132 |  |
| moon_raid_1 | 6 | 6 | 0 | yes | 155 |  |
| quest_apollo | 7 | 7 | 0 | yes | 86 |  |
| quest_catalyst | 5 | 5 | 0 | yes | 45 |  |
| quest_deadflower | 5 | 5 | 0 | yes | 59 |  |
| quest_helium | 1 | 1 | 0 | yes | 9 |  |
| quest_hydrogen | 4 | 4 | 0 | yes | 64 |  |
| quest_lithium | 3 | 3 | 0 | yes | 76 |  |
| quest_nightcrawler | 3 | 3 | 0 | yes | 65 |  |
| quest_nitrogen | 2 | 2 | 0 | yes | 33 |  |
| quest_oxygen | 4 | 4 | 0 | yes | 85 |  |
| quest_paper | 5 | 5 | 0 | yes | 144 |  |
| quest_peekaboo | 3 | 3 | 0 | yes | 24 |  |
| quest_radium | 3 | 3 | 0 | yes | 56 |  |
| quest_rock | 6 | 6 | 0 | yes | 116 |  |
| quest_scissors | 5 | 5 | 0 | yes | 102 |  |
| quest_screw_dlc01 | 4 | 4 | 0 | yes | 86 |  |
| quest_sightline | 3 | 3 | 0 | yes | 43 |  |
| raid_promise | 10 | 10 | 0 | yes | 417 |  |
| strike_dolphin_dlc03 | 9 | 9 | 0 | yes | 282 |  |
| strike_kingpin | 8 | 8 | 0 | yes | 220 |  |
| strike_lobster | 5 | 5 | 0 | yes | 181 |  |
| strike_oath | 8 | 8 | 0 | yes | 128 |  |
| strike_overlord | 7 | 7 | 0 | yes | 188 |  |
| strike_oyster | 8 | 8 | 0 | yes | 164 |  |
| strike_pandora | 8 | 8 | 0 | yes | 165 |  |
| strike_reliquary | 7 | 7 | 0 | yes | 288 |  |
| strike_starfish | 8 | 8 | 0 | yes | 247 |  |
| strike_tracker | 6 | 6 | 0 | yes | 148 |  |
| strike_turtle_dlc03 | 7 | 7 | 0 | yes | 360 |  |
| venus_portal_1 | 5 | 5 | 0 | yes | 590 |  |
| venus_portal_2 | 8 | 8 | 0 | yes | 155 |  |
| venus_portal_2_redux | 8 | 8 | 0 | yes | 180 |  |
| venus_raid_1 | 10 | 10 | 0 | yes | 300 |  |

79 worlds, 79 compile-clean, 79 reached activity_complete.

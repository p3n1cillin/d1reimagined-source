# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\venus_raid_1\venus_raid_1\enc_raid_bridge_boss.es
#
# The Templar: the encounter of bridge_phase03, in the bundle
# enc_raid_bridge_boss. The boss squad (sq_ultra_hydra, its member __boss), five
# teleports with their red circles (venus_raid_ultra_hydra_teleport[0..4]), five
# add squads and five minotaur squads, four snipers a side, twelve Oracle
# stations in two sets (oracle[0..5] and oracle_h[0..5]), the enrage timer.
# Authored from the row names and the community's description of the D1 raid
# (Destinypedia, unverified): the Templar teleports unless a player stands in
# the red circle (a minotaur comes when one does), Oracles after the teleports
# (kill them within about fifteen seconds), enrage after seven to eight minutes.
# Our arrangement: the Templar and the first Oracle set; each of the five
# teleports shows its circle, brings its adds and, once someone stands in the
# circle, its minotaurs and the next Oracle; the snipers come at the second and
# third teleports. oracle_h is the hard-mode set (inferred from the suffix)
# and is not used. The enrage length 450 s is the middle of the community's
# seven to eight minutes (ours; Bungie's value is unknown) and, when it runs out,
# only the flag is set (the rows have nothing for it). Not written: the shield and
# prophecy hostile objects, the target filters, ultra_enemy, the teleport
# action point and its cue, o_raid_pit_secret, the squad groups.

@activity_bundle("enc_raid_bridge_boss")
objective obj_hydra_adds
objective obj_snipers
static_array<objective, 5> obj_ultra_hydra
squad sq_ultra_hydra
squad_member sq_ultra_hydra__boss
static_array<squad, 5> sq_boss_adds
static_array<squad, 5> sq_minotaur_adds
static_array<squad, 4> sq_left_sniper
static_array<squad, 4> sq_right_sniper
static_array<venus_raid_1_teleport, 5> venus_raid_ultra_hydra_teleport
static_array<venus_raid_1_oracle, 6> oracle
timer ultra_hydra_enrage_timer
# community (Destinypedia) "about 7 to 8 minutes", unverified; the middle of it is ours
int enrage_seconds = 450
# open value: the time an Oracle is given
int station_seconds = 15
bool enraged = false
bool templar_dead = false

def begin():
    sc_templar.wake()
    sc_enrage.wake()

def place_group(squads, objective_row):
    for sq in squads:
        sq.set_objective(objective_row)
        sq.place()

def station_round(station):
    station.appear()
    sleep_until_timeout(station.destroyed(), station_seconds)
    station.vanish()

def snipers(n):
    if n == 1:
        return [sq_left_sniper[0], sq_left_sniper[1], sq_left_sniper[2], sq_left_sniper[3]]
    return [sq_right_sniper[0], sq_right_sniper[1], sq_right_sniper[2], sq_right_sniper[3]]

script sc_enrage():
    sleep_until(ultra_hydra_enrage_timer.is_expired())
    enraged = true

script sc_templar():
    place_group([sq_ultra_hydra], obj_ultra_hydra[0])
    ultra_hydra_enrage_timer.reset(enrage_seconds)
    ultra_hydra_enrage_timer.start()
    station_round(oracle[0])
    for i in range(0, 5):
        venus_raid_ultra_hydra_teleport[i].show()
        place_group([sq_boss_adds[i]], obj_hydra_adds)
        if i == 1:
            place_group(snipers(1), obj_snipers)
        if i == 2:
            place_group(snipers(2), obj_snipers)
        sleep_until(venus_raid_ultra_hydra_teleport[i].stood_in())
        place_group([sq_minotaur_adds[i]], obj_hydra_adds)
        venus_raid_ultra_hydra_teleport[i].hide()
        station_round(oracle[i + 1])
    sleep_until_timeout(sq_ultra_hydra__boss.is_alive(), 30)  # open value: a boss killed before it is seen standing must not hang the phase
    sleep_until(not sq_ultra_hydra__boss.is_alive())
    templar_dead = true

def cleared():
    return templar_dead

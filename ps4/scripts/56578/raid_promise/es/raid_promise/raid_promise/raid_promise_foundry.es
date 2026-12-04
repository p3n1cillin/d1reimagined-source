# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\raid_promise\raid_promise\raid_promise_foundry.es
#
# The Foundry: the encounter of foundry_phase, in bundle 2454209309
# (fnv1("raid_promise_foundry")). The community's Vosik at the generators
# (Destinypedia, unverified). Three stations and, around them, four sets of ten
# beacons; grunts in a centre, a right and a left lane, four waves of each; three
# shank squads; the machine boss (sq_machine). Authored from the row names and
# the community description. Ours, not data: the party's walk-in trigger starts
# it (pt_engagement); each of four rounds lights a set of beacons (the four sets
# and four waves per lane suggest four rounds, inferred), raises a station in the
# first three, and brings one wave per lane; the shanks come after the last round.
# Not written: the voltage charges and what they do, the generators' device
# doors, the ho_* hooks, the object monitors, the resurrection prototype and the
# station triggers (README, open items).

@activity_bundle("raid_promise_foundry")
objective obj_machine
static_array<objective, 3> obj_grunts_side
objective obj_shank
squad sq_machine
squad_member sq_machine__boss
static_array<squad, 4> sq_grunts_center
static_array<squad, 4> sq_grunts_right
static_array<squad, 4> sq_grunts_left
squad sq_shank_center
squad sq_shank_right
squad sq_shank_left
static_array<object, 3> station
static_array<object, 10> station_zero_beacon
static_array<object, 10> station_one_beacon
static_array<object, 10> station_two_beacon
static_array<object, 10> station_three_beacon
trigger_volume tv_engagement
player_trigger pt_engagement bind(tv_engagement)
bool boss_dead = false

def begin():
    sc_foundry.wake()

def place_group(squads, objective_row):
    for sq in squads:
        sq.set_objective(objective_row)
        sq.place()

def group_dead(squads):
    for sq in squads:
        if sq.alive_count() > 0:
            return false
    return true

def light_beacons(round):
    if round == 0:
        for b in station_zero_beacon:
            b.create()
    elif round == 1:
        for b in station_one_beacon:
            b.create()
    elif round == 2:
        for b in station_two_beacon:
            b.create()
    else:
        for b in station_three_beacon:
            b.create()

def shanks():
    return [sq_shank_center, sq_shank_right, sq_shank_left]

script sc_foundry():
    sleep_until(pt_engagement.is_triggered())
    place_group([sq_machine], obj_machine)
    for round in range(0, 4):
        light_beacons(round)
        if round < 3:
            station[round].create()
        place_group([sq_grunts_center[round]], obj_grunts_side[0])
        place_group([sq_grunts_right[round]], obj_grunts_side[1])
        place_group([sq_grunts_left[round]], obj_grunts_side[2])
        sleep_until(group_dead([sq_grunts_center[round], sq_grunts_right[round], sq_grunts_left[round]]))
    place_group(shanks(), obj_shank)
    sleep_until(group_dead(shanks()))
    sleep_until_timeout(sq_machine__boss.is_alive(), 30)  # open value: a boss killed before it is seen standing must not hang the phase
    sleep_until(not sq_machine__boss.is_alive())
    boss_dead = true

def cleared():
    return boss_dead

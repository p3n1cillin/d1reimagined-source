# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\raid_promise\raid_promise\raid_promise_guard.es
#
# The Server Farm's approach: the encounter of guard_phase, in bundle 3307148441
# (fnv1("raid_promise_guard")). Fallen waves in three lanes before the way to
# Aksis opens. Authored from the row names; community (Destinypedia), unverified,
# only for the idea of lane waves. Ours, not data: the party's walk-in trigger
# (pt_intro) wakes the intro squad and a roar; the three lanes then send three
# infantry squads each, one a round, and the dregs of each lane join in the
# second round; the four shank squads come last. Not written: the cannons'
# objectives, the exhaust vents, the servitor plates, the shields and wipe
# hooks and the squad groups (README, open items).

@activity_bundle("raid_promise_guard")
objective obj_infantry
objective obj_shanks
squad sq_intro
squad sq_fallen_spawn_points
static_array<squad, 3> sq_left_infantry
static_array<squad, 3> sq_right_infantry
static_array<squad, 3> sq_mid_infantry
squad sq_left_dregs
squad sq_right_dregs
squad sq_mid_dregs
static_array<squad, 4> sq_shanks
sequence s_roar
trigger_volume tv_intro
player_trigger pt_intro bind(tv_intro)
bool lanes_done = false

def begin():
    sc_guard.wake()

def place_group(squads, objective_row):
    for sq in squads:
        sq.set_objective(objective_row)
        sq.place()

def group_dead(squads):
    for sq in squads:
        if sq.alive_count() > 0:
            return false
    return true

def lane_round(round):
    if round == 1:
        return [sq_left_infantry[1], sq_mid_infantry[1], sq_right_infantry[1], sq_left_dregs, sq_mid_dregs, sq_right_dregs]
    return [sq_left_infantry[round], sq_mid_infantry[round], sq_right_infantry[round]]

def shank_squads():
    return [sq_shanks[0], sq_shanks[1], sq_shanks[2], sq_shanks[3]]

script sc_guard():
    sleep_until(pt_intro.is_triggered())
    s_roar.start()
    place_group([sq_fallen_spawn_points, sq_intro], obj_infantry)
    sleep_until(group_dead([sq_fallen_spawn_points, sq_intro]))
    for round in range(0, 3):
        place_group(lane_round(round), obj_infantry)
        sleep_until(group_dead(lane_round(round)))
    place_group(shank_squads(), obj_shanks)
    sleep_until(group_dead(shank_squads()))
    lanes_done = true

def cleared():
    return lanes_done

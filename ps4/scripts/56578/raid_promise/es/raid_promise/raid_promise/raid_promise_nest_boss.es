# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\raid_promise\raid_promise\raid_promise_nest_boss.es
#
# The Splicer's Den: the encounter of nest_boss_phase, in bundle 2639388952
# (fnv1("raid_promise_nest_boss")). The community's second Vosik fight
# (Destinypedia, unverified): a trigger on the middle platform starts it, adds
# come in lanes, monitors light and the party must be in a safe house when they
# run out, and Vosik is brought down. Authored from the row names and the
# community description; ours, not data: the fight starts when a player is in
# the fight volume (pm_start_fight); three rounds of adds (anchors, then the
# centre, right, left and rush squads), each lighting five of the fifteen
# monitors (a third each) and opening the four safe houses; the monitors become
# shootable once the round's adds are down; the "_p2" squads come at half the
# boss's health (community: below half, unverified; the squad names suggest the
# second phase, inferred). Not written: the hard-mode monitors and blockers, the
# grenade dispensers and doors, the shields and the other ho_*/of_* hooks, the
# alpha strike and the countdown length (README, open items).

@activity_bundle("raid_promise_nest_boss")
objective obj_machine
objective obj_add_waves
squad sq_machine
squad_member sq_machine__boss
static_array<squad, 4> sq_center_adds
static_array<squad, 2> sq_right_adds
static_array<squad, 2> sq_left_adds
static_array<squad, 4> sq_rush_adds
static_array<squad, 3> sq_add_anchors
static_array<squad, 3> sq_add_anchors_p2
static_array<squad, 2> sq_right_adds_p2
static_array<squad, 2> sq_left_adds_p2
static_array<squad, 4> sq_center_adds_p2
static_array<raid_promise_nest_monitor, 15> promise_nest_boss_monitor
static_array<raid_promise_safe_house, 4> promise_safe_house
trigger_volume tv_start_fight
player_monitor pm_start_fight bind(tv_start_fight)
bool boss_dead = false

def begin():
    sc_nest_boss.wake()

def place_group(squads, objective_row):
    for sq in squads:
        sq.set_objective(objective_row)
        sq.place()

def group_dead(squads):
    for sq in squads:
        if sq.alive_count() > 0:
            return false
    return true

# The monitors a round lights: five a round, round 0 the first five.
def light_round(round):
    for i in range(round * 5, round * 5 + 5):
        promise_nest_boss_monitor[i].light()
    for house in promise_safe_house:
        house.open_up()

def settle_round(round):
    for i in range(round * 5, round * 5 + 5):
        promise_nest_boss_monitor[i].open_to_fire()
    for i in range(round * 5, round * 5 + 5):
        promise_nest_boss_monitor[i].clear()
    for house in promise_safe_house:
        house.seal()

def round_squads(round):
    if round == 0:
        return [sq_add_anchors[0], sq_center_adds[0], sq_right_adds[0], sq_left_adds[0], sq_rush_adds[0]]
    elif round == 1:
        return [sq_add_anchors[1], sq_center_adds[1], sq_right_adds[1], sq_left_adds[1], sq_rush_adds[1]]
    return [sq_add_anchors[2], sq_center_adds[2], sq_rush_adds[2], sq_center_adds[3], sq_rush_adds[3]]

def second_phase():
    return [sq_add_anchors_p2[0], sq_add_anchors_p2[1], sq_add_anchors_p2[2], sq_center_adds_p2[0], sq_center_adds_p2[1], sq_center_adds_p2[2], sq_center_adds_p2[3], sq_right_adds_p2[0], sq_right_adds_p2[1], sq_left_adds_p2[0], sq_left_adds_p2[1]]

script sc_nest_boss():
    for house in promise_safe_house:
        house.seal()
    sleep_until(pm_start_fight.test_any_inside())
    place_group([sq_machine], obj_machine)
    for round in range(0, 3):
        place_group(round_squads(round), obj_add_waves)
        light_round(round)
        sleep_until(group_dead(round_squads(round)))
        settle_round(round)
    sleep_until(sq_machine__boss.get_health_fraction() < 0.5)  # community, unverified
    place_group(second_phase(), obj_add_waves)
    sleep_until(group_dead(second_phase()))
    sleep_until_timeout(sq_machine__boss.is_alive(), 30)  # open value: a boss killed before it is seen standing must not hang the phase
    sleep_until(not sq_machine__boss.is_alive())
    boss_dead = true

def cleared():
    return boss_dead

# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\raid_promise\raid_promise\raid_promise_guard_boss.es
#
# The Perfection Complex: the encounter of guard_boss_phase, in bundle 992285239
# (fnv1("raid_promise_guard_boss")). The community's Aksis, Archon Prime
# (Destinypedia, unverified; its timers are uncited): lane adds, cannon captains
# whose cannons kill the Servitor of their own colour, and the back pillars the
# party stands on when the SIVA density turns critical. The row names only a
# "boss"; that it is Aksis is the community's reading. Ours, not data: the boss
# is placed first; three rounds of lane infantry, one set of cannon captains and
# one set of Servitors each (the bundle has three of each; the dregs join in the
# second round), and after each round the party reaches the next back pillar
# (three of the four pillars); a fourth pillar is for the end, when the boss is
# at about five percent of its health (community, unverified); then he falls.
# The 5 percent is the community's, uncited. Not written: the laser webs and
# punishment objects, the dome shields, the charges and buff volumes, the
# hard-mode shield, the intro devices, the meta chest and the squad groups
# (README, open items).

@activity_bundle("raid_promise_guard_boss")
objective obj_infantry
objective obj_boss
static_array<object, 3> o_servitor_plate
static_array<squad, 3> sq_left_infantry
static_array<squad, 3> sq_right_infantry
static_array<squad, 3> sq_mid_infantry
squad sq_left_dregs
squad sq_right_dregs
squad sq_mid_dregs
sequence s_roar
static_array<raid_promise_cannon_captain, 3> cannon_captain
static_array<raid_promise_servitor, 3> promise_servitor
raid_promise_aksis boss
bool boss_dead = false

def begin():
    sc_aksis.wake()

def place_group(squads, objective_row):
    for sq in squads:
        sq.set_objective(objective_row)
        sq.place()

def lane_round(round):
    if round == 1:
        return [sq_left_infantry[1], sq_mid_infantry[1], sq_right_infantry[1], sq_left_dregs, sq_mid_dregs, sq_right_dregs]
    return [sq_left_infantry[round], sq_mid_infantry[round], sq_right_infantry[round]]

script sc_aksis():
    s_roar.start()
    for plate in o_servitor_plate:
        plate.create()
    boss.arm_pillars()
    place_group([boss.sq_boss], obj_boss)
    for round in range(0, 3):
        place_group(lane_round(round), obj_infantry)
        cannon_captain[round].place_set(obj_infantry)
        promise_servitor[round].place_set(obj_boss)
        sleep_until(promise_servitor[round].all_down())
        sleep_until(boss.safe_zone[round].reached())
    sleep_until(boss.sq_boss__boss.get_health_fraction() < 0.05)  # community, uncited
    sleep_until(boss.safe_zone[3].reached())
    sleep_until_timeout(boss.sq_boss__boss.is_alive(), 30)  # open value: a boss killed before it is seen standing must not hang the phase
    sleep_until(not boss.sq_boss__boss.is_alive())
    boss_dead = true

def cleared():
    return boss_dead

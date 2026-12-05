# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_lobster\strike_lobster\enc_engineering_lobster.es
#
# Engineering: the encounter of engineering_phase, in the bundle enc_engineering_lobster (slice
# set 56). The second floor's five Fallen squads, the first floor's eight (with three second
# parts) and the eight objective squads. Every squad also has a _taken copy (the plain set is
# placed, ours). Authored from the row names; the order, and which squad belongs to which
# objective, are ours. Not written: the Taken polyps and Blight prefabs, the turret prefab, the
# mines, the ammo drops, the candy objects, the bubble monitor, the kill volumes and the AI
# objectives (obj_engineering_strike and its _phase and _taken variants).

@activity_bundle("enc_engineering_lobster")
bool floors_done = false
bool objective_done = false
squad sq_floor1_fallen01
squad sq_floor1_fallen02
squad sq_floor1_fallen03
squad sq_floor1_fallen04
squad sq_floor1_fallen04a
squad sq_floor1_fallen05
squad sq_floor1_fallen06
squad sq_floor1_fallen06a
squad sq_floor1_fallen07
squad sq_floor1_fallen08
squad sq_floor1_fallen08a
squad sq_floor2_fallen01
squad sq_floor2_fallen02
squad sq_floor2_fallen03
squad sq_floor2_fallen04
squad sq_floor2_fallen05
squad sq_objective01
squad sq_objective02
squad sq_objective03
squad sq_objective04
squad sq_objective05
squad sq_objective06
squad sq_objective07
squad sq_objective08

def place_group(squads):
    for sq in squads:
        sq.place()

def place_arrays(groups):
    for group in groups:
        for sq in group:
            sq.place()

def place_squads(squads, groups):
    place_group(squads)
    place_arrays(groups)

def group_dead(squads):
    for sq in squads:
        if sq.alive_count() > 0:
            return false
    return true

def arrays_dead(groups):
    for group in groups:
        for sq in group:
            if sq.alive_count() > 0:
                return false
    return true

def squads_dead(squads, groups):
    return group_dead(squads) and arrays_dead(groups)

# Place a group (single squads and arrays of squads) and wait for it to be dead.
def fight(squads, groups):
    place_squads(squads, groups)
    sleep_until(squads_dead(squads, groups))

# A boss killed before it is seen standing must not hang the phase: wait
# briefly for it to stand, then for it to fall.
def wait_fall(boss):
    sleep_until_timeout(boss.is_alive(), 30)  # open value: ours
    sleep_until(not boss.is_alive())

def begin_floors():
    sc_floors.wake()

script sc_floors():
    fight([sq_floor1_fallen01, sq_floor1_fallen02, sq_floor1_fallen03, sq_floor1_fallen04, sq_floor1_fallen04a, sq_floor1_fallen05, sq_floor1_fallen06, sq_floor1_fallen06a, sq_floor1_fallen07, sq_floor1_fallen08, sq_floor1_fallen08a], [])
    fight([sq_floor2_fallen01, sq_floor2_fallen02, sq_floor2_fallen03, sq_floor2_fallen04, sq_floor2_fallen05], [])
    floors_done = true

def floors_cleared():
    return floors_done

def begin_objective():
    sc_objective.wake()

script sc_objective():
    fight([sq_objective01, sq_objective02, sq_objective03, sq_objective04, sq_objective05, sq_objective06, sq_objective07, sq_objective08], [])
    objective_done = true

def objective_cleared():
    return objective_done

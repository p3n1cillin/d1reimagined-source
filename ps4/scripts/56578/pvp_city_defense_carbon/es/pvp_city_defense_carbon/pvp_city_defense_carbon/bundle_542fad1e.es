# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\pvp_city_defense_carbon\pvp_city_defense_carbon\bundle_542fad1e.es
#
# The wells: the bundle 0x542fad1e (the world's one slice set; no name found for it). Written: the
# eight wells of light (each its object, volume and monitor) and the darkness objective's chest.
# The order of the wells (their numbers) and that the chest follows them are ours (inferred). Not
# written: the kill volumes (kv_death_fall and the others), the soft-collision volumes, the
# marked-void hop-on and the Taken effect device: nothing says what places them.

@activity_bundle(0x542fad1e)
bool wells_done = false
pvp_city_defense_carbon_well quest_well_of_light00
pvp_city_defense_carbon_well quest_well_of_light01
pvp_city_defense_carbon_well quest_well_of_light02
pvp_city_defense_carbon_well quest_well_of_light03
pvp_city_defense_carbon_well quest_well_of_light04
pvp_city_defense_carbon_well quest_well_of_light05
pvp_city_defense_carbon_well quest_well_of_light06
pvp_city_defense_carbon_well quest_well_of_light07
pvp_city_defense_carbon_darkness quest_darkness_objective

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

def begin_wells():
    sc_wells.wake()

script sc_wells():
    quest_well_of_light00.raise()
    sleep_until(quest_well_of_light00.reached())
    quest_well_of_light01.raise()
    sleep_until(quest_well_of_light01.reached())
    quest_well_of_light02.raise()
    sleep_until(quest_well_of_light02.reached())
    quest_well_of_light03.raise()
    sleep_until(quest_well_of_light03.reached())
    quest_well_of_light04.raise()
    sleep_until(quest_well_of_light04.reached())
    quest_well_of_light05.raise()
    sleep_until(quest_well_of_light05.reached())
    quest_well_of_light06.raise()
    sleep_until(quest_well_of_light06.reached())
    quest_well_of_light07.raise()
    sleep_until(quest_well_of_light07.reached())
    quest_darkness_objective.raise()
    wells_done = true

def wells_cleared():
    return wells_done

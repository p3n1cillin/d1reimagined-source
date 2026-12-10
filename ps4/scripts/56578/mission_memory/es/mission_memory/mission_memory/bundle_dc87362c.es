# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_memory\mission_memory\bundle_dc87362c.es
#
# The graveyard: the bundle 0xdc87362c (slice set 56; no name found for it). Written: the ten
# squads, in three groups (the ruins: the spider tank's squad, the two tank ruins and the power
# boxes; the street: the garage, the roof, the rushers and the two truck squads; the captain), in
# the order of their names (ours). Not written: the two enemy objectives (chase and adds), the
# captain's boss actor, the escape timer, the firing areas and influencer sets: nothing says what
# places them.

@activity_bundle(0xdc87362c)
bool ruins_done = false
bool street_done = false
bool boss_done = false
squad sq_spidertank_ruins
squad sq_tank_ruins_1
squad sq_tank_ruins_2
squad sq_power_boxes
squad sq_garage
squad sq_roof
squad sq_rushers
squad sq_trucks
squad sq_trucks_roof
squad sq_captain_boss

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

def begin_ruins():
    sc_ruins.wake()

script sc_ruins():
    place_squads([sq_spidertank_ruins, sq_tank_ruins_1, sq_tank_ruins_2, sq_power_boxes], [])
    sleep_until(squads_dead([sq_spidertank_ruins, sq_tank_ruins_1, sq_tank_ruins_2, sq_power_boxes], []))
    ruins_done = true

def ruins_cleared():
    return ruins_done

def begin_street():
    sc_street.wake()

script sc_street():
    place_squads([sq_garage, sq_roof], [])
    sleep_until(squads_dead([sq_garage, sq_roof], []))
    place_squads([sq_rushers, sq_trucks, sq_trucks_roof], [])
    sleep_until(squads_dead([sq_rushers, sq_trucks, sq_trucks_roof], []))
    street_done = true

def street_cleared():
    return street_done

def begin_boss():
    sc_boss.wake()

script sc_boss():
    place_squads([sq_captain_boss], [])
    sleep_until(squads_dead([sq_captain_boss], []))
    boss_done = true

def boss_cleared():
    return boss_done

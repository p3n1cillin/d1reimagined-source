# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_cosmo_m0_highway\act_cosmo_m0_highway\bundle_fc0e45a3.es
#
# The breach: the bundle 0xfc0e45a3 (slice set 24; no name found for it). Written: the 16 squads
# one run of the live capture (Xbox 360, build 51539) shows change after the party enters slice
# 24, in that order: the first Vandal, the third bounce-down, the third left-wall, the fifth
# drop-down, the first and second Fallen squads, the sixth drop-down, floor and right-wall squads,
# the seventh drop-down and left-wall squads, the eighth Fallen squad, the second and third garage
# Vandal squads, the garage melee squad and the garage exit. They are placed one after the other,
# not waited on (ours). Not written: the 14 squads that never change in that run, the objects (the
# breach controls, lights, cables, tripwires, grates and chest), the 21 triggers, the sequences
# and the performances: that run does not show them change or nothing says what places them.

@activity_bundle(0xfc0e45a3)
bool breach_done = false
squad sq_fallen_first_vandal
squad sq_fallen_bouncedown_c
squad sq_fallen_wall_l_c
squad sq_fallen_dropdown_e
squad sq_fallen_1c
squad sq_fallen_2
squad sq_fallen_dropdown_f
squad sq_fallen_floor_f
squad sq_fallen_wall_r_f
squad sq_fallen_dropdown_g
squad sq_fallen_wall_l_g
squad sq_fallen_h
squad sq_fallen_garage_vandals_2
squad sq_fallen_garage_vandals_3
squad sq_fallen_garage_melee
squad sq_fallen_garage_exit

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

def begin_breach():
    sc_breach.wake()

script sc_breach():
    place_squads([sq_fallen_first_vandal], [])
    place_squads([sq_fallen_bouncedown_c], [])
    place_squads([sq_fallen_wall_l_c], [])
    place_squads([sq_fallen_dropdown_e], [])
    place_squads([sq_fallen_1c], [])
    place_squads([sq_fallen_2], [])
    place_squads([sq_fallen_dropdown_f], [])
    place_squads([sq_fallen_floor_f], [])
    place_squads([sq_fallen_wall_r_f], [])
    place_squads([sq_fallen_dropdown_g], [])
    place_squads([sq_fallen_wall_l_g], [])
    place_squads([sq_fallen_h], [])
    place_squads([sq_fallen_garage_vandals_2], [])
    place_squads([sq_fallen_garage_vandals_3], [])
    place_squads([sq_fallen_garage_melee], [])
    place_squads([sq_fallen_garage_exit], [])
    breach_done = true

def breach_cleared():
    return breach_done

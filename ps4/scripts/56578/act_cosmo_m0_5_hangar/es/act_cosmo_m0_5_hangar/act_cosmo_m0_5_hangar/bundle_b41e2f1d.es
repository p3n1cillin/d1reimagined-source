# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_cosmo_m0_5_hangar\act_cosmo_m0_5_hangar\bundle_b41e2f1d.es
#
# The hangar's ultra and Vandals: the bundle 0xb41e2f1d (slice set 104; no name found for it).
# Written: the ultra squad and the Vandal squads 1 to 3, the squads of it that one run of the live
# capture shows change on the mission host, in that order. Not written: the Vandal squads 4 to 7,
# the ultra gang squads and group, the ultra audio object and the firing areas: that run does not
# show them change.

@activity_bundle(0xb41e2f1d)
bool ambush_done = false
squad sq_amb_fallen_ultra
squad sq_amb_fallen_vandal_1
squad sq_amb_fallen_vandal_2
squad sq_amb_fallen_vandal_3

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

def begin_ambush():
    sc_ambush.wake()

script sc_ambush():
    place_squads([sq_amb_fallen_ultra], [])
    place_squads([sq_amb_fallen_vandal_1], [])
    place_squads([sq_amb_fallen_vandal_2], [])
    place_squads([sq_amb_fallen_vandal_3], [])
    ambush_done = true

def ambush_cleared():
    return ambush_done

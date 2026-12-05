# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_cosmo_m2_dome_c\act_cosmo_m2_dome_c\bundle_51f665ba.es
#
# The road's tank: in the bundle 0x51f665ba (no name found for it), served by one run of the live
# capture from the start until slice 72 is entered. Written: the tank (sq_tank) and the dropship
# tank (sq_dropship_tank). Not written: the ambient squad prefabs (amb_smpl_*, each a squad, an
# objective, a monitor and a volume), the skiff passenger, the placed object and its filter.
# Authored from the row names.

@activity_bundle(0x51f665ba)
squad sq_tank
squad sq_dropship_tank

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

def place_tank():
    place_squads([sq_tank, sq_dropship_tank], [])

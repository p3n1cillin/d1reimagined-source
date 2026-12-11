# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_cosmo_m2_dome_c\act_cosmo_m2_dome_c\bundle_a2f66e1a.es
#
# The shared public bundle 0xa2f66e1a (no name found for it; the public Earth activities listed in
# the public bubbles fixture, bubbles.tsv, name it as a shared group, and it is not in this
# mission's phase bundle). Written: the vehicle grid's placement (obj_placement_m2_o1, an object
# with an interactable and a filter), armed as obj_m2_o1 starts and used to end that objective (or
# the area fallback, ours, ends it first). That arming is inferred: the original mission script
# declares the placement but does not arm it. Not written: the Sparrow pod cage
# (o_sparrow_pod_cage, which the original script never uses), what using the grid does in the
# world, and the rest of the bundle. Authored from the row names.

@activity_bundle(0xa2f66e1a)
act_cosmo_m2_dome_c_interact obj_placement_m2_o1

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

def arm_grid():
    obj_placement_m2_o1.arm()

def grid_used():
    return obj_placement_m2_o1.used()

# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_cosmo_m2_dome_c\act_cosmo_m2_dome_c\bundle_96268dc5.es
#
# The dry sea: in the bundle 0x96268dc5 (no name found for it; the capture serves it from an area
# host, and the bundle is in this world's export). Written: the two antenna cages
# (o_m02_antenna1_cage, o_m02_antenna2_cage), created as obj_m2_o2b starts (ours). Not written:
# the o2b placement (obj_m2_o2b_placement, its objects and filters) and the rest of the bundle,
# which the capture does not tie to this mission's phases. Authored from the row names.

@activity_bundle(0x96268dc5)
object o_m02_antenna1_cage
object o_m02_antenna2_cage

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

def place_cages():
    o_m02_antenna1_cage.create()
    o_m02_antenna2_cage.create()

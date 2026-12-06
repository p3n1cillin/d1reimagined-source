# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_cosmo_m0_5_hangar\act_cosmo_m0_5_hangar\bundle_d7f68da0.es
#
# The placements: the bundle 0xd7f68da0 (slice set 56; no name found for it). Written: the
# mission's own placements, obj_placement_m0_5_o1 and obj_placement_m0_5_o2 (one object each) and
# the map marker o_m0_5_map_marker, which one run of the live capture shows served by the public
# instance of slice 56 (labelled: not the mission host). Not written: everything else of the
# bundle (the ambient encounters, the patrols, the dropships, the beacons and candy objects, the
# cable placement, the hive spawner and the volumes): not mission content and not shown to change
# on the mission host.

@activity_bundle(0xd7f68da0)
object o_m0_5_map_marker
act_cosmo_m0_5_hangar_placement obj_placement_m0_5_o1
act_cosmo_m0_5_hangar_placement obj_placement_m0_5_o2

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

def place_o1():
    obj_placement_m0_5_o1.place()
    o_m0_5_map_marker.create()

def place_o2():
    obj_placement_m0_5_o2.place()

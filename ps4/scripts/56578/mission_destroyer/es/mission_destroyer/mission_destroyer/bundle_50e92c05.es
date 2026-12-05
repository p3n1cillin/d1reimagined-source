# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_destroyer\mission_destroyer\bundle_50e92c05.es
#
# The objects: the bundle 0x50e92c05 (slice set 0; no name found for it). Written: the 20 object
# rows the export holds (15 dynamic and 5 explosive), which one run of the live capture shows
# served on the entry to slice 0. It holds nothing else.

@activity_bundle(0x50e92c05)
static_array<object, 15> dynamic_objects
static_array<object, 5> explosive_objects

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

def arm_objects():
    dynamic_objects[0].create()
    dynamic_objects[1].create()
    dynamic_objects[2].create()
    dynamic_objects[3].create()
    dynamic_objects[4].create()
    dynamic_objects[5].create()
    dynamic_objects[6].create()
    dynamic_objects[7].create()
    dynamic_objects[8].create()
    dynamic_objects[9].create()
    dynamic_objects[10].create()
    dynamic_objects[11].create()
    dynamic_objects[12].create()
    dynamic_objects[13].create()
    dynamic_objects[14].create()
    explosive_objects[0].create()
    explosive_objects[1].create()
    explosive_objects[2].create()
    explosive_objects[3].create()
    explosive_objects[4].create()

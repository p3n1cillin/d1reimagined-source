# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_beagle\mission_beagle\bundle_2abcc44b.es
#
# The graveyard: the bundle 0x2abcc44b (slice set 56; no name found for it). Written: its six
# squads (three cutter squads and their dudes). Not written: the graveyard objective: nothing says
# what places it.

@activity_bundle(0x2abcc44b)
bool cutters_done = false
squad sq_cutter_1
squad sq_cutter_1_dudes
squad sq_cutter_2
squad sq_cutter_2_dudes
squad sq_cutter_3
squad sq_cutter_3_dudes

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

def begin_cutters():
    sc_cutters.wake()

script sc_cutters():
    place_squads([sq_cutter_1, sq_cutter_1_dudes], [])
    place_squads([sq_cutter_2, sq_cutter_2_dudes], [])
    place_squads([sq_cutter_3, sq_cutter_3_dudes], [])
    cutters_done = true

def cutters_cleared():
    return cutters_done

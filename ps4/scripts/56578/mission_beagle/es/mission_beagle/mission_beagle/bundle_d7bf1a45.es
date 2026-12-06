# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_beagle\mission_beagle\bundle_d7bf1a45.es
#
# The highway: the bundle 0xd7bf1a45 (slice set 88; no name found for it). Written: its seven
# squads (the three fodder squads, the sniper, the skiff and the two ketch squads) and its two
# triggers (pt_approach_wall and pt_landing, with volumes), declared and not waited on. Not
# written: the highway objective: nothing says what places it.

@activity_bundle(0xd7bf1a45)
bool highway_done = false
trigger_volume tv_approach_wall
player_trigger pt_approach_wall bind(tv_approach_wall)
trigger_volume tv_landing
player_trigger pt_landing bind(tv_landing)
static_array<squad, 3> sq_fodder
squad sq_sniper
squad sq_skiff
static_array<squad, 2> sq_ketch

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

def begin_highway():
    sc_highway.wake()

script sc_highway():
    place_squads([sq_sniper], [sq_fodder])
    place_squads([sq_skiff], [sq_ketch])
    highway_done = true

def highway_cleared():
    return highway_done

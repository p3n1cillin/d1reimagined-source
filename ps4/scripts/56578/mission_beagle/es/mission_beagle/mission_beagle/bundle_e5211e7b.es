# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_beagle\mission_beagle\bundle_e5211e7b.es
#
# The breach: the bundle 0xe5211e7b (slice set 16; no name found for it). Written: its four single
# squads (the dropship and its dudes and the two garage Vandal squads) and its two triggers
# (pt_hallway and pt_fallen_vandal_spawn, with volumes), declared and not waited on. Not written:
# the seven sniper squads and the five hall squads (their names are also rows of public bundles of
# the world, 0xbadc6729 and 0xbd4c32bf, which the offline host cannot tell apart: open), the
# breach objective: nothing says what places it.

@activity_bundle(0xe5211e7b)
bool breach_done = false
trigger_volume tv_hallway
player_trigger pt_hallway bind(tv_hallway)
trigger_volume tv_fallen_vandal_spawn
player_trigger pt_fallen_vandal_spawn bind(tv_fallen_vandal_spawn)
squad dropship
squad dropship_dudes
squad sq_fallen_garage_vandals_2
squad sq_fallen_garage_vandals_3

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
    place_squads([dropship, dropship_dudes], [])
    place_squads([sq_fallen_garage_vandals_2, sq_fallen_garage_vandals_3], [])
    breach_done = true

def breach_cleared():
    return breach_done

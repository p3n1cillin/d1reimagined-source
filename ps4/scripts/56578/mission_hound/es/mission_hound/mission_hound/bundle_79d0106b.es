# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_hound\mission_hound\bundle_79d0106b.es
#
# The rocketyard: the bundle 0x79d0106b (slice set 112; no name found for it). Written: its three
# squads (a dreg, a Vandal and an exterior squad). Not written: the rocketyard enemy objective.

@activity_bundle(0x79d0106b)
bool rocketyard_done = false
squad hound_rocketyard_dreg_2_squad
squad hound_rocketyard_vandal_1_squad
squad hound_rocketyard_exterior_squad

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

def begin_rocketyard():
    sc_rocketyard.wake()

script sc_rocketyard():
    place_squads([hound_rocketyard_dreg_2_squad, hound_rocketyard_vandal_1_squad, hound_rocketyard_exterior_squad], [])
    rocketyard_done = true

def rocketyard_cleared():
    return rocketyard_done

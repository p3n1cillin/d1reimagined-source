# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_cosmo_m0_5_hangar\act_cosmo_m0_5_hangar\bundle_7556a7bb.es
#
# The Fallen of the hangar: the bundle 0x7556a7bb (slice set 104; no name found for it). Written:
# the north Fallen squad 2 and the south Fallen squad 1, the two squads of it that one run of the
# live capture shows change on the mission host, and the final fallback trigger with its volume
# (declared; what it gates is not observed). Not written: the other ambient squads, the Shank
# squad, the ship's squads, the firing areas, the squad group and the bubble monitor: that run
# does not show them change.

@activity_bundle(0x7556a7bb)
bool ambush_done = false
trigger_volume tv_final_fallback
player_trigger pt_final_fallback bind(tv_final_fallback)
squad sq_amb_fallen_north_2
squad sq_amb_fallen_south_1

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
    place_squads([sq_amb_fallen_north_2, sq_amb_fallen_south_1], [])
    ambush_done = true

def ambush_cleared():
    return ambush_done

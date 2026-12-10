# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_memory\mission_memory\bundle_82e0ce44.es
#
# The hangar: the bundle 0x82e0ce44 (slice set 80; no name found for it). Written: the five squads
# (the locker room, the overwatch, the computer room, the transition and the scan), placed in the
# order of their names (ours). Not written: the main objective, the squad members, the firing
# areas and influencer sets: nothing says what places them.

@activity_bundle(0x82e0ce44)
bool hangar_done = false
squad sq_locker_room
squad sq_overwatch
squad sq_computer_room
squad sq_transition
squad sq_scan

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

def begin_hangar():
    sc_hangar.wake()

script sc_hangar():
    place_squads([sq_locker_room], [])
    sleep_until(squads_dead([sq_locker_room], []))
    place_squads([sq_overwatch], [])
    sleep_until(squads_dead([sq_overwatch], []))
    place_squads([sq_computer_room], [])
    sleep_until(squads_dead([sq_computer_room], []))
    place_squads([sq_transition], [])
    sleep_until(squads_dead([sq_transition], []))
    place_squads([sq_scan], [])
    sleep_until(squads_dead([sq_scan], []))
    hangar_done = true

def hangar_cleared():
    return hangar_done

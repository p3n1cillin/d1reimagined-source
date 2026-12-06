# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_mutt\mission_mutt\bundle_d13d9c8f.es
#
# The thunderdome: the bundle 0xd13d9c8f (slice set 144; no name found for it). Written: its four
# squads (the top infantry squad, the two bowl infantry squads and the bowl anchor). Not written:
# the two spawn triggers and the interior objective.

@activity_bundle(0xd13d9c8f)
bool dome_done = false
squad thunderdome_int_top_inf01_squad
squad thunderdome_int_bowl_inf01_squad
squad thunderdome_int_bowl_inf02_squad
squad thunderdome_int_bowl_anchor01_squad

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

def begin_dome():
    sc_dome.wake()

script sc_dome():
    place_squads([thunderdome_int_top_inf01_squad], [])
    place_squads([thunderdome_int_bowl_inf01_squad, thunderdome_int_bowl_inf02_squad, thunderdome_int_bowl_anchor01_squad], [])
    dome_done = true

def dome_cleared():
    return dome_done

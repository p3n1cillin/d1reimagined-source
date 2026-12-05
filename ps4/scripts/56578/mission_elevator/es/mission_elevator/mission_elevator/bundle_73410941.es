# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_elevator\mission_elevator\bundle_73410941.es
#
# The ship: the bundle 0x73410941 (slice set 168; no name found for it). Written: the squads one
# run of the live capture shows change, in that order: the right psion squad, then the left. Not
# written: the snipers, the anchors, the psion spawn trigger and volume, the hangar door and its
# device, the Taken fx object, the kill volumes, the firing areas and the squad group: one run of
# the live capture does not show them change and what places them is not in the rows.

@activity_bundle(0x73410941)
bool psions_done = false
squad psion_right_squad
squad psion_left_squad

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

def begin_psions():
    sc_psions.wake()

script sc_psions():
    place_squads([psion_right_squad], [])
    place_squads([psion_left_squad], [])
    sleep_until(squads_dead([psion_right_squad, psion_left_squad], []))
    psions_done = true

def psions_cleared():
    return psions_done

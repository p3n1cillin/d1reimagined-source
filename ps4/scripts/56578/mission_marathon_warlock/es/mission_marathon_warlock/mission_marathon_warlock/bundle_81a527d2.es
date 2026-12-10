# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_marathon_warlock\mission_marathon_warlock\bundle_81a527d2.es
#
# The arc wave lead: the bundle 0x81a527d2 (slice set 0; no name found for it). Written: the five
# lead sequence objects. That they belong to the attuning phase (the phase that has the linear arc
# waves) is inferred from the name. Not written: the bundle's volume: nothing says what places it.

@activity_bundle(0x81a527d2)
static_array<object, 5> _o_arc_wave_lead_sequence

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

def create_all(objs):
    for o in objs:
        o.create()

def raise_lead():
    create_all(_o_arc_wave_lead_sequence)

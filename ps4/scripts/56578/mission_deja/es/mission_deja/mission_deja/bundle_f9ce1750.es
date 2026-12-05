# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_deja\mission_deja\bundle_f9ce1750.es
#
# The lower citadel: the bundle 0xf9ce1750 (slice set 40; no name found for it). Written: the
# squads one run of the live capture shows change, in that order: ambient squads 2, 1 and 0. Not
# written: the AI objective, the two kill volumes and the squad group: one run of the live capture
# does not show them change and what places them is not in the rows.

@activity_bundle(0xf9ce1750)
bool ambient_done = false
static_array<squad, 3> ambient_squads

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

def begin_ambient():
    sc_ambient.wake()

script sc_ambient():
    place_squads([ambient_squads[2]], [])
    place_squads([ambient_squads[1]], [])
    place_squads([ambient_squads[0]], [])
    ambient_done = true

def ambient_cleared():
    return ambient_done

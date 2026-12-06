# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\quest_infidel\quest_infidel\bundle_bf1d6e1a.es
#
# The landing: the bundle 0xbf1d6e1a (slice set 24; no name found for it). Written: the landing
# squad, the one squad of it that one run of the live capture shows change on the mission host.
# Not written: the bridge, corridor, sniper and rear-landing squads and the main squad and
# objective: that run does not show them change.

@activity_bundle(0xbf1d6e1a)
bool landing_done = false
squad sq_landing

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

def begin_landing():
    sc_landing.wake()

script sc_landing():
    place_squads([sq_landing], [])
    landing_done = true

def landing_cleared():
    return landing_done

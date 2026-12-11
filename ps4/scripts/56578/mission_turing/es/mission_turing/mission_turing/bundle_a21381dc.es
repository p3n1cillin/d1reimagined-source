# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_turing\mission_turing\bundle_a21381dc.es
#
# Rasputin's vendor: the encounter of goto_rasputin_phase, in the bundle 0xa21381dc (no name found
# for it). Written: the vendor (sq_rasputin_vendor, member __vendor) and the repairing Fallen
# (sq_fotc_repairing), the squads one run of the live capture serves briefly at the load of slice
# 144, placed by the bundle's startup thread (ours: the capture never spawns them). Not written:
# the doors' devices, the two performance sensors, the proximity trigger and the location.
# Authored from the row names.

@activity_bundle(0xa21381dc)
squad_member sq_rasputin_vendor__vendor
squad sq_rasputin_vendor
squad sq_fotc_repairing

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

# The bundle's own thread: it runs once slice 144 is loaded (capture: the rows are first served then).
@startup()
script ss_place_vendor():
    place_squads([sq_rasputin_vendor, sq_fotc_repairing], [])

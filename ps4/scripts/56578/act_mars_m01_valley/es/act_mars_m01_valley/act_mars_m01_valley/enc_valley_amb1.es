# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_mars_m01_valley\act_mars_m01_valley\enc_valley_amb1.es
#
# The valley: the bundle enc_valley_amb1 (slice set 208; an ambient bundle of the world, shared
# with the free-roam valley). Written: the sunken warp gate of the gate prefab
# (scp_specops_gate.o_sunken_warpgate), created shut as the last phase starts and opened once the
# party is near the overlook (ours: the 56578 reference script opens it 2.5 s after the Vex squad
# at the gate is dead, and the squads of this bundle are not written). Not written: the strike
# squads, the beacons, the cable, the taken base, the monitor placement and the rest of the
# ambient rows.

@activity_bundle("enc_valley_amb1")
act_mars_m01_valley_gate scp_specops_gate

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

def place_warpgate():
    scp_specops_gate.place()

def open_warpgate():
    scp_specops_gate.open()

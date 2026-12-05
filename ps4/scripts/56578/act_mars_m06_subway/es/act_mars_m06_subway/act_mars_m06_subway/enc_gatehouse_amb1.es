# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_mars_m06_subway\act_mars_m06_subway\enc_gatehouse_amb1.es
#
# The gatehouse ambush bundle: enc_gatehouse_amb1 (71 rows). Written: the lights trigger
# (pt_lights, behind tv_lights), which one run of the live capture lists; none of its squads
# changed in that run and none is written. pt_bubble has no volume of its own name in this bundle
# and is not written. The doors, the lights device, the dynamics, the monitor and the location are
# not written.

@activity_bundle("enc_gatehouse_amb1")
trigger_volume tv_lights
player_trigger pt_lights bind(tv_lights)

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

def lights_on():
    return pt_lights.is_triggered()

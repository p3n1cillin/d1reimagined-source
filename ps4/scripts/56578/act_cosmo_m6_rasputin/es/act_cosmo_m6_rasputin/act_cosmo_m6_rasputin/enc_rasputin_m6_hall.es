# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_cosmo_m6_rasputin\act_cosmo_m6_rasputin\enc_rasputin_m6_hall.es
#
# The hall: the bundle enc_rasputin_m6_hall (slice set 136, the hall of the core door). Written:
# the two hall troopers (sq_hall_trooper_a and sq_hall_trooper_b), the squads one run of the live
# capture serves. Not written: the other squads (the hall's knights and thralls, the control
# room's knight, thralls and troopers), the core door (o_door_core) and its monitor, the announce
# sequence, the hall triggers (pt_hall, pt_hall_mid, pt_control, pt_core, pt_control_entrance) and
# the encounter's objective: one run of the live capture does not show them, and what places them
# is not in the rows.

@activity_bundle("enc_rasputin_m6_hall")
squad sq_hall_trooper_a
squad sq_hall_trooper_b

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

def place_hall():
    place_squads([sq_hall_trooper_a, sq_hall_trooper_b], [])

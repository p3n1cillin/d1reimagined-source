# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_cosmo_m0_highway\act_cosmo_m0_highway\bundle_ecf574b5.es
#
# The highway: the bundle 0xecf574b5 (slice set 112; no name found for it). Written: the 22 pigeon
# objects, which one run of the live capture (Xbox 360, build 51539) shows change on the entry to
# slice 112. Not written: the ghost objects and performance, the ghost squad, the four triggers
# (the bubble and a-b triggers) and the rest: that run does not show them change.

@activity_bundle(0xecf574b5)
object pigeon_1
object pigeon_2
object pigeon_3
object pigeon_4
object pigeon_5
object pigeon_6
object pigeon_7
object pigeon_8
object pigeon_9
object pigeon_10
object pigeon_11
object pigeon_12
object pigeon_13
object pigeon_14
object pigeon_15
object pigeon_16
object pigeon_17
object pigeon_18
object pigeon_19
object pigeon_20
object pigeon_21
object pigeon_22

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

def arm_pigeons():
    pigeon_1.create()
    pigeon_2.create()
    pigeon_3.create()
    pigeon_4.create()
    pigeon_5.create()
    pigeon_6.create()
    pigeon_7.create()
    pigeon_8.create()
    pigeon_9.create()
    pigeon_10.create()
    pigeon_11.create()
    pigeon_12.create()
    pigeon_13.create()
    pigeon_14.create()
    pigeon_15.create()
    pigeon_16.create()
    pigeon_17.create()
    pigeon_18.create()
    pigeon_19.create()
    pigeon_20.create()
    pigeon_21.create()
    pigeon_22.create()

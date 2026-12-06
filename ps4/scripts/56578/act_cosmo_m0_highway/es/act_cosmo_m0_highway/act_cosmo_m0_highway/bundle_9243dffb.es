# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_cosmo_m0_highway\act_cosmo_m0_highway\bundle_9243dffb.es
#
# The graveyard: the bundle 0x9243dffb (slice set 96; no name found for it). Written: the six
# squads one run of the live capture (Xbox 360, build 51539) shows change after the party enters
# slice 96, in that order: the first drop, the sniper, the second drop and its b squad, the
# upgrade squad and the exit shanks. Not written: the six squads that never change in that run
# (the four dropships, the tank dropship and the drop-down), the ketch objects, the signal flare,
# the gantry, the ten triggers, the skiff passenger, the objective and the cinematic: that run
# does not show them change or nothing says what places them.

@activity_bundle(0x9243dffb)
bool graveyard_done = false
squad sq_fallen_m0_drop_1
squad sq_fallen_m0_sniper
squad sq_fallen_m0_drop_2
squad sq_fallen_m0_drop_2_b
squad sq_fallen_m0_upgrade
squad sq_fallen_m0_exit_shanks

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

def begin_graveyard():
    sc_graveyard.wake()

script sc_graveyard():
    place_squads([sq_fallen_m0_drop_1], [])
    place_squads([sq_fallen_m0_sniper], [])
    place_squads([sq_fallen_m0_drop_2, sq_fallen_m0_drop_2_b], [])
    place_squads([sq_fallen_m0_upgrade], [])
    place_squads([sq_fallen_m0_exit_shanks], [])
    sleep_until(squads_dead([sq_fallen_m0_drop_1, sq_fallen_m0_sniper, sq_fallen_m0_drop_2, sq_fallen_m0_drop_2_b, sq_fallen_m0_upgrade, sq_fallen_m0_exit_shanks], []))
    graveyard_done = true

def graveyard_cleared():
    return graveyard_done

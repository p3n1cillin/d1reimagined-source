# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_cosmo_m0_highway\act_cosmo_m0_highway\bundle_062dd95d.es
#
# The hangar: the bundle 0x062dd95d (slice set 104; no name found for it). Written: the eight
# squads one run of the live capture (Xbox 360, build 51539) shows change, in that order: the
# gating squad and the three playership squads (slice 104, while the first hangar objective is
# active), the first and second hangar Fallen squads (slice 104), and the two initial squads (the
# entry to slice 105); and the mission's placement (obj_placement_m0_m05), which that run shows
# change as the first hangar objective starts. Not written: the placement's filter, the hangar
# objective, the gating, exit, ship and wire objects, the four triggers: that run does not show
# them change or nothing says what places them.

@activity_bundle(0x062dd95d)
bool fallen_done = false
squad sq_m0_fallen_gating
squad sq_ch1_fallen_on_playership_1
squad sq_ch1_fallen_on_playership_2
squad sq_ch1_fallen_on_playership_3
squad sq_m0_fallen_1
squad sq_m0_fallen_2
squad sq_m0_fallen_init
squad sq_m0_fallen_init_b
act_cosmo_m0_highway_placement obj_placement_m0_m05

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

def begin_gating():
    obj_placement_m0_m05.place()
    sc_gating.wake()

script sc_gating():
    place_squads([sq_m0_fallen_gating], [])
    place_squads([sq_ch1_fallen_on_playership_1, sq_ch1_fallen_on_playership_2, sq_ch1_fallen_on_playership_3], [])

def begin_fallen():
    sc_fallen.wake()

script sc_fallen():
    place_squads([sq_m0_fallen_1], [])
    place_squads([sq_m0_fallen_2], [])
    sleep_until(squads_dead([sq_m0_fallen_1, sq_m0_fallen_2], []))
    fallen_done = true

def fallen_cleared():
    return fallen_done

def begin_outro():
    sc_outro.wake()

script sc_outro():
    place_squads([sq_m0_fallen_init, sq_m0_fallen_init_b], [])

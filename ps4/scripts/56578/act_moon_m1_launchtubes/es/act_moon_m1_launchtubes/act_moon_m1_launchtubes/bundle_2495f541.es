# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_moon_m1_launchtubes\act_moon_m1_launchtubes\bundle_2495f541.es
#
# The accelerator: in the bundle 0x2495f541 (no name found for it), active in slice 8 in the
# capture. Written: the interior squads (sq_interior_back, melee, front), the drop squads
# (sq_drop_initial, a, c, d), the north dome and ridge squads, the east left and right squads and
# the pike squads (sq_pike, a, b). Which objective they belong to is ours. Not written: the other
# drop squads (b, sniper, servitor) and the dropships, the patrol objectives (obj_patrol,
# obj_patrol_exit), the two placements (pf_placement_button_a, button_b: the phase holds its own),
# the wave announce sequences and action points, the audio sequences, the triggers, volumes and
# kill volumes, and what places any of them (trigger firing is never on the wire). Authored from
# the row names.

@activity_bundle(0x2495f541)
bool interior_done = false
bool defend_done = false
squad sq_interior_back
squad sq_interior_melee
squad sq_interior_front
squad sq_drop_initial
squad sq_drop_a
squad sq_drop_c
squad sq_drop_d
squad sq_north_dome
squad sq_north_ridge
squad sq_east_left
squad sq_east_right
squad sq_pike
squad sq_pike_a
squad sq_pike_b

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

def begin_interior():
    sc_interior.wake()

script sc_interior():
    fight([sq_interior_back, sq_interior_melee, sq_interior_front], [])
    interior_done = true

def interior_cleared():
    return interior_done

def begin_defend():
    sc_defend.wake()

script sc_defend():
    fight([sq_drop_initial, sq_drop_a, sq_drop_c, sq_drop_d], [])
    fight([sq_north_dome, sq_north_ridge, sq_east_left, sq_east_right], [])
    fight([sq_pike, sq_pike_a, sq_pike_b], [])
    defend_done = true

def defend_cleared():
    return defend_done

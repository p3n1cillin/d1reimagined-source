# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_moon_m5_strength\act_moon_m5_strength\enc_strength_m5.es
#
# Strength: the bundle enc_strength_m5 (slice set 88). Written: sq_cave_ledge and sq_hall (served
# on the entry to 88), then the squads one run of the live capture shows later (sq_m5_thrall_a and
# sq_m5_thrall_b, sq_annex_troopers, sq_cave_floor, sq_tower and sq_bridge). Not written: the cave
# thrall, the annex ogre, the cutter, the gate objects, the triggers and the squad groups: one run
# of the live capture does not show them change and what places them is not in the rows.

@activity_bundle("enc_strength_m5")
bool later_done = false
squad sq_cave_ledge
squad sq_hall
squad sq_m5_thrall_a
squad sq_m5_thrall_b
squad sq_annex_troopers
squad sq_cave_floor
squad sq_tower
squad sq_bridge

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

def place_entry():
    place_squads([sq_cave_ledge], [])
    place_squads([sq_hall], [])

def begin_later():
    sc_later.wake()

script sc_later():
    place_squads([sq_m5_thrall_a], [])
    place_squads([sq_m5_thrall_b], [])
    place_squads([sq_annex_troopers], [])
    place_squads([sq_cave_floor], [])
    place_squads([sq_tower], [])
    place_squads([sq_bridge], [])
    sleep_until(squads_dead([sq_m5_thrall_a, sq_m5_thrall_b, sq_annex_troopers, sq_cave_floor, sq_tower, sq_bridge], []))
    later_done = true

def later_cleared():
    return later_done

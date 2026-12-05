# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_moon_m3_lowercitadel\act_moon_m3_lowercitadel\enc_strength_m3.es
#
# Strength: the bundle enc_strength_m3 (slice set 88). Written: the squads one run of the live
# capture lists on the entry to slice 88, in that order (the cave, the guards, the stairs, the
# pushes, the two first exploders and sq_m3_rear), and the four objects it shows during the
# interaction and the defence (o_m3_console_scan, o_m3_doors, o_m3_console_cage, o_m3_spec_ops).
# Not written: the squads that run does not list (sq_cave_ledge, sq_hall, sq_annex_ogre,
# sq_annex_troopers, sq_tower, sq_bridge, sq_m3_push_b_c, the exploders 3 and 4 and the shrieker),
# the gate objects, the bubble, intro, guard-entry, objective and rush triggers, the firing areas
# and squad groups: what places them is not in the rows.

@activity_bundle("enc_strength_m3")
bool kill_done = false
bool rear_done = false
object o_m3_console_scan
object o_m3_doors
object o_m3_console_cage
object o_m3_spec_ops
squad sq_cave_thrall
squad sq_cave_floor
squad sq_m3_guard_front
squad sq_m3_guard_rear
squad sq_m3_thrall_intro
squad sq_m3_guard_entry
squad sq_m3_thrall_stairs
squad sq_m3_trooper_stairs
squad sq_m3_thrall_a
squad sq_m3_push_a_a
squad sq_m3_push_a_b
squad sq_m3_push_a_c
squad sq_m3_exploder1
squad sq_m3_exploder2
squad sq_m3_push_b_a
squad sq_m3_push_b_b
squad sq_m3_rear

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

def begin_kill():
    sc_kill.wake()

# The squads in the order one run of the live capture lists them; the placement is ours, the order is capture.
script sc_kill():
    place_squads([sq_cave_thrall], [])
    place_squads([sq_cave_floor], [])
    place_squads([sq_m3_guard_front], [])
    place_squads([sq_m3_guard_rear], [])
    place_squads([sq_m3_thrall_intro], [])
    place_squads([sq_m3_guard_entry], [])
    place_squads([sq_m3_thrall_stairs], [])
    place_squads([sq_m3_trooper_stairs], [])
    place_squads([sq_m3_thrall_a], [])
    place_squads([sq_m3_push_a_a], [])
    place_squads([sq_m3_push_a_b], [])
    place_squads([sq_m3_push_a_c], [])
    place_squads([sq_m3_exploder1], [])
    place_squads([sq_m3_exploder2], [])
    place_squads([sq_m3_push_b_a], [])
    place_squads([sq_m3_push_b_b], [])
    sleep_until(squads_dead([sq_cave_thrall, sq_cave_floor, sq_m3_guard_front, sq_m3_guard_rear, sq_m3_thrall_intro, sq_m3_guard_entry, sq_m3_thrall_stairs, sq_m3_trooper_stairs, sq_m3_thrall_a, sq_m3_push_a_a, sq_m3_push_a_b, sq_m3_push_a_c, sq_m3_exploder1, sq_m3_exploder2, sq_m3_push_b_a, sq_m3_push_b_b], []))
    kill_done = true

def kill_cleared():
    return kill_done

def begin_interact():
    o_m3_console_scan.create()
    o_m3_doors.create()
    o_m3_console_cage.create()
    o_m3_spec_ops.create()
    sc_rear.wake()

script sc_rear():
    fight([sq_m3_rear], [])
    rear_done = true

def rear_cleared():
    return rear_done

# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_moon_m1_launchtubes\act_moon_m1_launchtubes\bundle_43f9e8c0.es
#
# The launch tubes: in the bundle 0x43f9e8c0 (no name found for it), woken on entering slice 25 in
# the capture. Written: the helipad squads (sq_hp_*), the gate squads (sq_gate_knights,
# thrall_intro, a to d) with the gate's intro, blocker and three lock objects, the court squads
# (sq_court_*), the tube squads (sq_tube_*) and the end squads (sq_end_*). The gate squads come
# around the kill-all objective and the court squads later (capture); which objective the others
# belong to is ours. Not written: the exit gates (o_gate_exit, o_gate_exit_ketch), the knight and
# trooper spawn performance and prefabs (ps_*, sq_court_high_b_major_spawn_performance), the
# friendly objective, the triggers and volumes (pt_*, tv_*, kill volumes) and what places any of
# them (trigger firing is never on the wire). Authored from the row names.

@activity_bundle(0x43f9e8c0)
bool helipad_done = false
bool gate_done = false
bool court_done = false
object o_gate_intro
object o_gate_blocker
object o_gate_lock01
object o_gate_lock02
object o_gate_lock03
squad sq_hp_1_troopers_l
squad sq_hp_1_troopers_r
squad sq_hp_2_thrall
squad sq_hp_3_thrall
squad sq_hp_2_troopers
squad sq_hp_2_troopers_tower
squad sq_gate_knights
squad sq_gate_thrall_intro
squad sq_gate_thrall_a
squad sq_gate_thrall_b
squad sq_gate_thrall_c
squad sq_gate_thrall_d
squad sq_court_low_a
squad sq_court_low_b
squad sq_court_high_a
squad sq_court_high_a_b
squad sq_court_high_b
squad sq_court_high_b_melee
squad sq_tube_front
squad sq_tube_shuttle
squad sq_tube_rear
squad sq_tube_rear_upper
squad sq_tube_thrall_a
squad sq_tube_thrall_b
squad sq_tube_thrall_c
squad sq_end_right_a
squad sq_end_right_b
squad sq_end_right_thrall
squad sq_end_center_a
squad sq_end_center_b
squad sq_end_center_thrall
squad sq_end_exit_a
squad sq_end_exit_b
squad sq_end_exit_thrall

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

def begin_helipad():
    sc_helipad.wake()

script sc_helipad():
    fight([sq_hp_1_troopers_l, sq_hp_1_troopers_r, sq_hp_2_thrall, sq_hp_3_thrall, sq_hp_2_troopers, sq_hp_2_troopers_tower], [])
    helipad_done = true

def begin_gate():
    o_gate_intro.create()
    o_gate_blocker.create()
    o_gate_lock01.create()
    o_gate_lock02.create()
    o_gate_lock03.create()
    sc_gate.wake()

script sc_gate():
    fight([sq_gate_knights, sq_gate_thrall_intro, sq_gate_thrall_a, sq_gate_thrall_b, sq_gate_thrall_c, sq_gate_thrall_d], [])
    gate_done = true

def gate_cleared():
    return gate_done

def begin_court():
    sc_court.wake()

script sc_court():
    fight([sq_court_low_a, sq_court_low_b, sq_court_high_a, sq_court_high_a_b, sq_court_high_b, sq_court_high_b_melee], [])
    fight([sq_tube_front, sq_tube_shuttle, sq_tube_rear, sq_tube_rear_upper, sq_tube_thrall_a, sq_tube_thrall_b, sq_tube_thrall_c], [])
    fight([sq_end_right_a, sq_end_right_b, sq_end_right_thrall, sq_end_center_a, sq_end_center_b, sq_end_center_thrall, sq_end_exit_a, sq_end_exit_b, sq_end_exit_thrall], [])
    court_done = true

def court_cleared():
    return court_done

# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_cosmo_m2_dome_c\act_cosmo_m2_dome_c\enc_dome_c_m2.es
#
# The dome's Fallen: the bundle enc_dome_c_m2 (slice set 72), served by one run of the live
# capture once slice 72 is entered. Written, in the order that run serves them: the first
# placement (obj_placement_m2_o3a), the pipe room squads (sq_fallen_piperoom01a and b, then the
# basement door o_basement_door01, created 1.3 s after both 01a and 01b are dead (the reference
# waits for 01b alone; ours is the pair) with device position 1, 3 s before the next pair (the
# 56578 reference script's value and timings); sq_fallen_piperoom02a and b, then the reinforcement
# sq_fallen_piperoom_reinf01), the guards (sq_fallen_guards01 with the early wave 2 squads
# sq_t2_fallen_wave02a, sq_t2_fallen_wave02b and sq_fallen_wave02c to e and wave 3 squad
# sq_fallen_wave03c, then sq_fallen_guards02a to d), the waves (sq_fallen_wave01a to c;
# sq_fallen_wave02a and b; sq_fallen_wave03a and b) and the second placement
# (obj_placement_m2_o4b). Which objective each belongs to is ours; the group order is capture. How
# the early wave 2 squads of the capture map to the rows is read from the row names (the tier-2
# rows are only a and b). The first placement's console (obj_placement_m2_o3a) goes to device
# position 1 13.3 s after the last wave's squads (sq_fallen_wave03a and b) are dead (the 56578
# reference script's value and timing; the squads it tracks are ours to match). Not written: the
# other tier-2 squads, the stairs ambush squad, the spawn monitors and triggers (pm_*, pt_*), the
# wave announce sequence and action points, the squad groups, the firing areas and what places any
# of them (trigger firing is never on the wire).

@activity_bundle("enc_dome_c_m2")
bool pipe_done = false
bool waves_done = false
object o_basement_door01
squad sq_fallen_piperoom01a
squad sq_fallen_piperoom01b
squad sq_fallen_piperoom02a
squad sq_fallen_piperoom02b
squad sq_fallen_piperoom_reinf01
squad sq_fallen_guards01
squad sq_t2_fallen_wave02a
squad sq_t2_fallen_wave02b
squad sq_fallen_wave02c
squad sq_fallen_wave02d
squad sq_fallen_wave02e
squad sq_fallen_wave03c
squad sq_fallen_guards02a
squad sq_fallen_guards02b
squad sq_fallen_guards02c
squad sq_fallen_guards02d
squad sq_fallen_wave01a
squad sq_fallen_wave01b
squad sq_fallen_wave01c
squad sq_fallen_wave02a
squad sq_fallen_wave02b
squad sq_fallen_wave03a
squad sq_fallen_wave03b
act_cosmo_m2_dome_c_interact obj_placement_m2_o3a
act_cosmo_m2_dome_c_interact_plain obj_placement_m2_o4b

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

def begin_pipe_room():
    obj_placement_m2_o3a.arm()
    sc_pipe_room.wake()

def o3a_used():
    return obj_placement_m2_o3a.used()

script sc_pipe_room():
    fight([sq_fallen_piperoom01a, sq_fallen_piperoom01b], [])
    sleep(1.3)  # the 56578 reference script's timing
    o_basement_door01.create()
    o_basement_door01.set_device_position(1)
    sleep(3)  # the 56578 reference script's timing
    fight([sq_fallen_piperoom02a, sq_fallen_piperoom02b], [])
    fight([sq_fallen_piperoom_reinf01], [])
    fight([sq_fallen_guards01, sq_t2_fallen_wave02a, sq_t2_fallen_wave02b, sq_fallen_wave02c, sq_fallen_wave02d, sq_fallen_wave02e, sq_fallen_wave03c], [])
    fight([sq_fallen_guards02a, sq_fallen_guards02b, sq_fallen_guards02c, sq_fallen_guards02d], [])
    pipe_done = true

def begin_waves():
    sc_fallen_waves_run.wake()

script sc_fallen_waves_run():
    fight([sq_fallen_wave01a, sq_fallen_wave01b, sq_fallen_wave01c], [])
    fight([sq_fallen_wave02a, sq_fallen_wave02b], [])
    fight([sq_fallen_wave03a, sq_fallen_wave03b], [])
    waves_done = true
    sleep(13.3)  # the 56578 reference script's timing, from the last wave's death; objectives do not wait for it
    obj_placement_m2_o3a._object.set_device_position(1)

def waves_cleared():
    return waves_done

def arm_o4b():
    obj_placement_m2_o4b.arm()

def o4b_used():
    return obj_placement_m2_o4b.used()

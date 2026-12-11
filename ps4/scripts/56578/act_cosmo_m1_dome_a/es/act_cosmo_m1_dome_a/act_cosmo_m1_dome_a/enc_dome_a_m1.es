# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_cosmo_m1_dome_a\act_cosmo_m1_dome_a\enc_dome_a_m1.es
#
# The dome's Hive: the bundle enc_dome_a_m1 (slice set 64), served by one run of the live capture
# once slice 64 is entered. Written, in the order that run serves them: the basement's placement
# (obj_placement_m1_o1b, an object with an interactable), the basement thrall and troopers
# (sq_hive_basement_thrall01, sq_hive_basement_troopers01), the basement door (o_door01), the four
# scare squads (sq_hive_scare02a to d), the second troopers (sq_hive_basement_troopers02), the
# upper front, back and wizard squads (sq_hive_upper_front02, front03, back01, wizard01, then
# front01) and the rush squads (sq_hive_upper_rush01, then rush02 with back02). Which objective
# each belongs to is ours; the group order is capture. The basement's flow follows the 56578
# reference script's order and timing, not the capture: once the keypad is used the console's
# device position is set to 0.4, 5.2 s later to 1, 1.1 s later the thrall and troopers are placed,
# 2.7 s later the door's device position is set to 1, 2.5 s later the scare squads come in three
# steps 0.5 s apart (02b; 02a and 02c; 02d); nothing opens or is placed before the use. The second
# troopers are placed once the basement is dead (ours; the reference places them from a player
# trigger, which is never on the wire). Not written: the first scare squad (sq_hive_scare01) and
# the tier-2 squads (sq_t2_*), which that run does not serve, the other spawn triggers and
# monitors (pt_*, pm_*; pt_upper_rush02_spawn, the trigger on the upper floor's far side, is
# written and ends the mission, as the original does), the wave announce sequence and action
# point, the squad groups, the firing areas and what places any of them (trigger firing is never
# on the wire).

@activity_bundle("enc_dome_a_m1")
bool basement_done = false
object o_door01
trigger_volume tv_upper_rush02_spawn
player_trigger pt_upper_rush02_spawn bind(tv_upper_rush02_spawn)
squad sq_hive_basement_thrall01
squad sq_hive_basement_troopers01
squad sq_hive_scare02b
squad sq_hive_scare02a
squad sq_hive_scare02c
squad sq_hive_scare02d
squad sq_hive_basement_troopers02
squad sq_hive_upper_front02
squad sq_hive_upper_front03
squad sq_hive_upper_back01
squad sq_hive_upper_wizard01
squad sq_hive_upper_front01
squad sq_hive_upper_rush01
squad sq_hive_upper_rush02
squad sq_hive_upper_back02
act_cosmo_m1_dome_a_interact obj_placement_m1_o1b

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

def begin_basement():
    obj_placement_m1_o1b.arm()
    sc_basement.wake()

def placement_used():
    return obj_placement_m1_o1b.used()

script sc_basement():
    o_door01.create()
    sleep_until(obj_placement_m1_o1b.used())
    keypad = obj_placement_m1_o1b._object
    keypad.set_device_position(0.4)  # the 56578 reference script's value
    sleep(5.2)  # the 56578 reference script's timing, from one retail capture
    keypad.set_device_position(1)
    sleep(1.1)  # the 56578 reference script's timing, from one retail capture
    place_squads([sq_hive_basement_thrall01, sq_hive_basement_troopers01], [])
    sleep(2.7)  # the 56578 reference script's timing, from one retail capture
    o_door01.set_device_position(1)
    sleep(2.5)  # the 56578 reference script's timing, from one retail capture
    place_squads([sq_hive_scare02b], [])
    sleep(0.5)  # the 56578 reference script's timing, from one retail capture
    place_squads([sq_hive_scare02a, sq_hive_scare02c], [])
    sleep(0.5)  # the 56578 reference script's timing, from one retail capture
    place_squads([sq_hive_scare02d], [])
    sleep_until(squads_dead([sq_hive_basement_thrall01, sq_hive_basement_troopers01, sq_hive_scare02a, sq_hive_scare02b, sq_hive_scare02c, sq_hive_scare02d], []))
    fight([sq_hive_basement_troopers02], [])
    basement_done = true

def begin_upper():
    sc_upper.wake()

script sc_upper():
    place_squads([sq_hive_upper_front02, sq_hive_upper_front03, sq_hive_upper_back01, sq_hive_upper_wizard01], [])
    fight([sq_hive_upper_front01], [])
    place_squads([sq_hive_upper_rush01], [])
    sleep_until(squads_dead([sq_hive_upper_wizard01], []))
    place_squads([sq_hive_upper_rush02, sq_hive_upper_back02], [])

# the wizard has appeared, then is dead (the original's order: it waits for one alive, then for none)
def wizard_seen():
    return sq_hive_upper_wizard01.alive_count() > 0

def wizard_dead():
    return sq_hive_upper_wizard01.alive_count() == 0

# a player is in the trigger volume on the upper floor's far side
def far_side_reached():
    return pt_upper_rush02_spawn.is_triggered()

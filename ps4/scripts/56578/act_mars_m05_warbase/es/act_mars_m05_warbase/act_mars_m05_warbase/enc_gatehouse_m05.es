# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_mars_m05_warbase\act_mars_m05_warbase\enc_gatehouse_m05.es
#
# The gatehouse: the bundle enc_gatehouse_m05 (slice set 72). Written: the three waves and the
# mini-boss with its backup, the squads one run of the live capture shows activate on the entry to
# 72, in that order, and the bubble trigger (declared and not waited on). The exit squads, the
# doors, the dynamics, the wave announcement sequences and nav points are not written. Each group
# is placed once the one before is dead (ours). Written besides (the 56578 reference script's
# values and order): the side doors (mc_door_left and mc_door_right) and the invisible ambush
# device start at device position 0; the side doors and the device go to 1 and two more doors
# (mc_door_a, mc_door_b) are created as the first wave is placed; the side doors go back to 0 as
# the second is placed; the ambush door goes to 1 0.7 s after the door button is used (the
# reference does it as the mini-boss is placed after the button) and the two extra doors are
# deleted. The mini-boss's eye cage (o_minoeye_cage) and the warbase's cable, laser and eye key
# animation are cosmetic and not written.

@activity_bundle("enc_gatehouse_m05")
bool waves_done = false
bool ambush_door_done = false
object o_device_invis_ambush
object ambush_door
object mc_door_left
object mc_door_right
object mc_door_a
object mc_door_b
trigger_volume tv_bubble
player_trigger pt_bubble bind(tv_bubble)
squad sq_wave_1_a
squad sq_wave_1_b
squad sq_wave_2_a
squad sq_wave_2_b
squad sq_wave_3_a
squad sq_wave_3_b
squad sq_miniboss
squad sq_miniboss_backup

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

# the doors stand at device position 0 from the start (the 56578 reference script creates them at startup)
def place_doors():
    mc_door_left.create()
    mc_door_left.set_device_position(0)
    mc_door_right.create()
    mc_door_right.set_device_position(0)
    ambush_door.create()
    ambush_door.set_device_position(0)
    o_device_invis_ambush.create()
    o_device_invis_ambush.set_device_position(0)

def begin_waves():
    sc_gatehouse_waves.wake()

# The groups in the order one run of the live capture shows them activate; each is placed once the one before is dead (ours). The side doors go to 1
# as the first wave is placed and back to 0 as the second is placed (the 56578 reference script's values).
script sc_gatehouse_waves():
    place_squads([sq_wave_1_a, sq_wave_1_b], [])
    mc_door_left.set_device_position(1)
    mc_door_right.set_device_position(1)
    mc_door_a.create()
    mc_door_b.create()
    o_device_invis_ambush.set_device_position(1)
    sleep_until(squads_dead([sq_wave_1_a, sq_wave_1_b], []))
    place_squads([sq_wave_2_a, sq_wave_2_b], [])
    mc_door_left.set_device_position(0)
    mc_door_right.set_device_position(0)
    sleep_until(squads_dead([sq_wave_2_a, sq_wave_2_b], []))
    place_squads([sq_wave_3_a, sq_wave_3_b], [])
    sleep_until(squads_dead([sq_wave_3_a, sq_wave_3_b], []))
    place_squads([sq_miniboss, sq_miniboss_backup], [])
    sleep_until(squads_dead([sq_miniboss, sq_miniboss_backup], []))
    waves_done = true

# the ambush door opens 0.7 s after the door button has been used, and the two doors the first wave created go (the 56578 reference script's timing;
# the reference places the mini-boss then, ours has it with the waves)
def begin_ambush_door():
    sc_ambush_door.wake()

script sc_ambush_door():
    sleep(0.7)
    ambush_door.set_device_position(1)
    mc_door_a.delete_object()
    mc_door_b.delete_object()
    ambush_door_done = true

def ambush_door_opened():
    return ambush_door_done

def waves_cleared():
    return waves_done

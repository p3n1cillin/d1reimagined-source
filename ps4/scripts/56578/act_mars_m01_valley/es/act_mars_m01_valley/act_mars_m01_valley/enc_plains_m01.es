# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_mars_m01_valley\act_mars_m01_valley\enc_plains_m01.es
#
# The plains: the bundle enc_plains_m01 (slice set 144). Written: the squads one run of the live
# capture shows activate, in that order (the base dropship; the base's legionaries and phalanx;
# the backup legionaries; the sand dropship, the anchor centurion and the sand legionaries), the
# three triggers (pt_plains, pt_base_mid, pt_door, each behind a volume; pt_plains is read as
# watching tv_base, ours: it has no volume of its own name) and the vent and control placements.
# sq_anchor_phalanx never changed in that run and is not placed. The pilots, firing areas, squad
# groups, objects, sequences and nav points are not written. Which trigger starts which group is
# read from the names (ours). Written besides (the 56578 reference script's values, order and
# timing): the garage door and lights (created shut once the party has reached the dunes, so
# before the control appears; device position 1 once the control has been used and its cage has
# been raised), the garage control (created 6 s after begin_garage_control, which runs after
# pt_control_near; position 1 14 s later) and the cage (created with it, position 1 3 s after).

@activity_bundle("enc_plains_m01")
bool plains_done = false
bool garage_done = false
object o_door
object o_lights
object o_garage_holo_control
object o_sparrow_terminal_cage
trigger_volume tv_base
player_trigger pt_plains bind(tv_base)
trigger_volume tv_base_mid
player_trigger pt_base_mid bind(tv_base_mid)
trigger_volume tv_door
player_trigger pt_door bind(tv_door)
squad sq_dropship_base
squad sq_base_legionary_a
squad sq_base_legionary_b
squad sq_base_legionary_c
squad sq_base_phalanx
squad sq_backup_legionary_a
squad sq_backup_legionary_b
squad sq_dropship_sand
squad sq_anchor_centurion
squad sq_sand_legionary_a
squad sq_sand_legionary_b
squad sq_sand_legionary_c
act_mars_m01_valley_interact sp_placement_vent
act_mars_m01_valley_interact sp_placement_control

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

def begin_plains():
    sc_plains.wake()

# The squads in the order one run of the live capture shows them activate; the triggers are read from the names (ours).
script sc_plains():
    place_squads([sq_dropship_base], [])
    sleep_until(pt_plains.is_triggered())
    place_squads([sq_base_legionary_a, sq_base_legionary_b, sq_base_legionary_c, sq_base_phalanx], [])
    sleep_until(pt_base_mid.is_triggered())
    place_squads([sq_backup_legionary_a, sq_backup_legionary_b], [])
    sleep_until(pt_door.is_triggered())
    place_squads([sq_dropship_sand, sq_anchor_centurion, sq_sand_legionary_a, sq_sand_legionary_b, sq_sand_legionary_c], [])
    sleep_until(squads_dead([sq_base_legionary_a, sq_base_legionary_b, sq_base_legionary_c, sq_base_phalanx, sq_backup_legionary_a, sq_backup_legionary_b, sq_dropship_sand, sq_anchor_centurion, sq_sand_legionary_a, sq_sand_legionary_b, sq_sand_legionary_c, sq_dropship_base], []))
    plains_done = true

def plains_cleared():
    return plains_done

# the garage's door and lights stand shut before the control appears (the 56578 reference script creates them at startup; ours: once the party has reached
# the dunes, because the plains bundle is served in slice 144 only)
def place_garage():
    o_door.create()
    o_lights.create()

def begin_garage_control():
    sc_garage_control.wake()

# the garage control and its cage, then the door and the lights. The values, the order and the 6, 14 and 3 s are the 56578 reference script's; the
# reference then waits for the cage to be destroyed before it opens the door, which nothing here does, so the door opens once the control placement has
# been used (ours: the party cannot go on without it)
script sc_garage_control():
    sleep(6)
    o_garage_holo_control.create()
    sleep(14)
    o_sparrow_terminal_cage.create()
    o_garage_holo_control.set_device_position(1)
    sleep(3)
    o_sparrow_terminal_cage.set_device_position(1)
    sleep_until(sp_placement_control.used())
    o_door.set_device_position(1)
    o_lights.set_device_position(1)
    garage_done = true

def garage_opened():
    return garage_done

def arm_vent():
    sp_placement_vent.arm()

def vent_used():
    return sp_placement_vent.used()

def arm_control():
    sp_placement_control.arm()

def control_used():
    return sp_placement_control.used()

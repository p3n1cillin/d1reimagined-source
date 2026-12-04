# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\moon_raid_1\moon_raid_1\raid1_lens_hall.es
#
# The hall: the encounter of raid1_lens_hall_phase, in bundle 3590342641
# (fnv1("raid1_lens_hall")). Posed and intro thrall on the way in, six thrall
# squads with two exploders and a dredge, two turrets, then the door and the
# chest. The capture reports the triggers in the order enc_start, door,
# enc_end (13.5 s, then 1.7 s apart), which is the order of the waits below.
# Authored from the row names and that order; which squad comes when is ours.
# The left and right hall objectives (obj_hall_left, obj_hall_right) are
# given to the two halves of the thrall squads, also our arrangement.

@activity_bundle("raid1_lens_hall")
objective obj_hall_left
objective obj_hall_right
static_array<squad, 2> sq_turret
static_array<squad, 6> sq_thrall
static_array<squad, 2> sq_exploder
squad sq_dredge
squad sq_posed_thrall_1
squad_member sq_posed_thrall_1__cell_1
squad sq_posed_thrall_2
squad_member sq_posed_thrall_2__cell_1
squad sq_posed_thrall_3
squad_member sq_posed_thrall_3__cell_1
static_array<squad, 5> sq_intro_thrall
object no_wall_device_1
object no_wall_device_2
object no_door_device
object no_chest
trigger_volume tv_enc_start
player_trigger pt_enc_start bind(tv_enc_start)
trigger_volume tv_enc_end
player_trigger pt_enc_end bind(tv_enc_end)
trigger_volume tv_door
player_trigger pt_door bind(tv_door)
bool hall_done = false

@startup()
script ss_hall():
    for i in range(0, 6):
        if i < 3:
            sq_thrall[i].set_objective(obj_hall_left)
        else:
            sq_thrall[i].set_objective(obj_hall_right)

def begin():
    sc_hall.wake()

def group_dead(squads):
    for sq in squads:
        if sq.alive_count() > 0:
            return false
    return true

script sc_hall():
    no_wall_device_1.create()
    no_wall_device_2.create()
    sleep_until(pt_enc_start.is_triggered())
    sq_posed_thrall_1.place()
    sq_posed_thrall_2.place()
    sq_posed_thrall_3.place()
    for sq in sq_intro_thrall:
        sq.place()
    for sq in sq_turret:
        sq.place()
    sleep_until(group_dead(sq_intro_thrall))
    for sq in sq_thrall:
        sq.place()
    for sq in sq_exploder:
        sq.place()
    sq_dredge.place()
    sleep_until(group_dead(sq_thrall) and group_dead(sq_exploder) and sq_dredge.alive_count() == 0)
    # The door opens, then the party reaches the end of the hall (the
    # capture's order).
    no_wall_device_1.delete_object()
    no_wall_device_2.delete_object()
    no_door_device.create()
    sleep_until(pt_door.is_triggered())
    sleep_until(pt_enc_end.is_triggered())
    no_chest.create()
    hall_done = true

def cleared():
    return hall_done

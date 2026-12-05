# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mars_portal_3_com01\mars_portal_3_com01\enc_uppergarden_portal3_com01.es
#
# The upper garden: the encounter of phase_uppergarden and phase_upper_uppergarden,
# in the bundle enc_uppergarden_portal3_com01 (slice set 200). Authored from the row
# names alone (no capture, no script of ours for the base world): the climb (the
# first Taken and Vex, the hypo, ledge, pit, annex, stair and bottom squads, a
# harpy), the exterior (snipers with jester-major members, supports, turrets,
# polyps and beasts, the blight, two named majors), the turret with its cyclops member
# and minions, and the interior (the necromancer major, the shadows, snipers, exit
# squads and a named necromancer). Which squads go with which objective, and the
# order, are ours; the volumes are waited on in the order of their names. Not
# written: the doors (devices d_door_*, objects o_door_*), the polyp prefabs, the
# AI objectives, the squad groups (the rows list no children), the kill volumes and
# the props.

@activity_bundle("enc_uppergarden_portal3_com01")
bool climb_done = false
bool exterior_done = false
bool cyclops_done = false
bool interior_done = false
squad sq_turret_minions
squad sq_turret
squad sq_hypo
squad sq_ledge
squad sq_pit
squad sq_annex
squad sq_stair_a
squad sq_stair_b
squad sq_stair_c
squad sq_stair_d
squad sq_bottom
squad sq_harpy1
squad sq_stair_upper
squad sq_bottom_1
squad sq_initial_taken_1
squad sq_initial_taken_2
squad sq_initial_vex_1
squad sq_initial_vex_2
squad sq_ext_sniper_1
squad sq_ext_support_1
squad sq_ext_turret_1
squad sq_ext_sniper_2
squad sq_ext_support_2
squad sq_ext_turret_2
squad sq_ext_polyp_1
squad sq_ext_beast_1
squad sq_ext_polyp_2
squad sq_ext_beast_2
squad sq_ext_polyp_add
squad sq_ext_beast_add
squad sq_ext_blight_beast
squad sq_ext_blight_sniper
squad sq_int_necro
squad sq_int_shadow_summon
squad sq_int_shadow_1
squad sq_int_shadow_2
squad sq_int_shadow_3
squad sq_int_sniper_1
squad sq_int_sniper_2
squad sq_int_sniper_3
squad sq_int_exit_taken_1
squad sq_int_exit_taken_2
squad sq_int_exit_vex
squad sq_int_exit_blight
squad sq_ext_named_1
squad sq_ext_named_2
squad sq_int_named
squad_member sq_turret__cyclops
squad_member sq_int_necro__necromancer_major
trigger_volume tv_stair
player_trigger pt_stair bind(tv_stair)
trigger_volume tv_upper_stair
player_trigger pt_upper_stair bind(tv_upper_stair)
trigger_volume tv_trigger_b
player_trigger pt_trigger_b bind(tv_trigger_b)
trigger_volume tv_trigger_c
player_trigger pt_trigger_c bind(tv_trigger_c)
trigger_volume tv_trigger_d
player_trigger pt_trigger_d bind(tv_trigger_d)
trigger_volume tv_trigger_e
player_trigger pt_trigger_e bind(tv_trigger_e)
trigger_volume tv_trigger_f
player_trigger pt_trigger_f bind(tv_trigger_f)
trigger_volume tv_ext_stair_start
player_trigger pt_ext_stair_start bind(tv_ext_stair_start)
trigger_volume tv_ext_stair_a
player_trigger pt_ext_stair_a bind(tv_ext_stair_a)
trigger_volume tv_ext_stair_b
player_trigger pt_ext_stair_b bind(tv_ext_stair_b)
trigger_volume tv_ext_stair_c
player_trigger pt_ext_stair_c bind(tv_ext_stair_c)
trigger_volume tv_ext_stair_d
player_trigger pt_ext_stair_d bind(tv_ext_stair_d)
trigger_volume tv_ext_stair_e
player_trigger pt_ext_stair_e bind(tv_ext_stair_e)
trigger_volume tv_ext_stair_f
player_trigger pt_ext_stair_f bind(tv_ext_stair_f)
trigger_volume tv_int_stair_start
player_trigger pt_int_stair_start bind(tv_int_stair_start)
trigger_volume tv_int_stair_a
player_trigger pt_int_stair_a bind(tv_int_stair_a)
trigger_volume tv_int_stair_b
player_trigger pt_int_stair_b bind(tv_int_stair_b)
trigger_volume tv_int_stair_c
player_trigger pt_int_stair_c bind(tv_int_stair_c)
trigger_volume tv_int_stair_d
player_trigger pt_int_stair_d bind(tv_int_stair_d)
trigger_volume tv_int_stair_exit
player_trigger pt_int_stair_exit bind(tv_int_stair_exit)

def place_group(squads):
    for sq in squads:
        sq.place()

def group_dead(squads):
    for sq in squads:
        if sq.alive_count() > 0:
            return false
    return true

# Place a group and wait for it to be dead.
def fight(squads):
    place_group(squads)
    sleep_until(group_dead(squads))

# A boss killed before it is seen standing must not hang the phase: wait
# briefly for it to stand, then for it to fall.
def wait_fall(boss):
    sleep_until_timeout(boss.is_alive(), 30)  # open value: ours
    sleep_until(not boss.is_alive())

def begin_climb():
    sc_climb.wake()

script sc_climb():
    fight([sq_initial_taken_1, sq_initial_taken_2, sq_initial_vex_1, sq_initial_vex_2])
    sleep_until(pt_stair.is_triggered())
    fight([sq_hypo, sq_ledge, sq_pit, sq_annex])
    fight([sq_stair_a, sq_stair_b, sq_stair_c, sq_stair_d])
    sleep_until(pt_upper_stair.is_triggered())
    fight([sq_bottom, sq_bottom_1, sq_harpy1, sq_stair_upper])
    climb_done = true

def climb_cleared():
    return climb_done

def begin_exterior():
    sc_exterior.wake()

script sc_exterior():
    sleep_until(pt_ext_stair_start.is_triggered())
    fight([sq_ext_sniper_1, sq_ext_support_1, sq_ext_turret_1])
    sleep_until(pt_ext_stair_a.is_triggered())
    fight([sq_ext_sniper_2, sq_ext_support_2, sq_ext_turret_2])
    fight([sq_ext_polyp_1, sq_ext_beast_1, sq_ext_polyp_2, sq_ext_beast_2])
    fight([sq_ext_polyp_add, sq_ext_beast_add, sq_ext_blight_beast, sq_ext_blight_sniper])
    fight([sq_ext_named_1, sq_ext_named_2])
    exterior_done = true

def exterior_cleared():
    return exterior_done

def begin_cyclops():
    sc_cyclops.wake()

script sc_cyclops():
    fight([sq_turret_minions])
    place_group([sq_turret])
    wait_fall(sq_turret__cyclops)
    cyclops_done = true

def cyclops_dead():
    return cyclops_done

def begin_interior():
    sc_interior.wake()

script sc_interior():
    sleep_until(pt_int_stair_start.is_triggered())
    fight([sq_int_shadow_summon, sq_int_shadow_1, sq_int_shadow_2, sq_int_shadow_3])
    fight([sq_int_sniper_1, sq_int_sniper_2, sq_int_sniper_3])
    sleep_until(pt_int_stair_exit.is_triggered())
    fight([sq_int_exit_taken_1, sq_int_exit_taken_2, sq_int_exit_vex, sq_int_exit_blight])
    place_group([sq_int_necro, sq_int_named])
    wait_fall(sq_int_necro__necromancer_major)
    interior_done = true

def interior_cleared():
    return interior_done

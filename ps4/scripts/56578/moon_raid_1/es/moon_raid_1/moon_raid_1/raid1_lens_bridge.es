# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\moon_raid_1\moon_raid_1\raid1_lens_bridge.es
#
# The Bridge: the encounter of raid1_lens_bridge_phase, in bundle 2494653663
# (fnv1("raid1_lens_bridge")). The near side of a chasm (Hive on the hill, on
# the cliffs, on two levels), four crystals with a sentinel each, a sigil
# platform that raises the bridge, the far side (left, right, middle), a far
# sigil and the final waves with the two boss squads and the swords. The
# community (unverified) has the sword bearer and the Gatekeeper here; which
# squad is the Gatekeeper is not in the rows (sq_boss_left and sq_boss_right
# are the two squads with a named member). The order of the stages follows the
# names (nearside, farside, finale objectives) and the sigil and crystal
# rows; the capture only has the phase's end (the sq_final_thrall squads' own
# trigger, 2.5 s before pt_raid1_lens_bridge_complete). Which wave is which
# is ours. Not written: the poison and gravity volumes' logic, the statues
# (d_statue), the hostile objects (ho_wipe) and the spawn override.

@activity_bundle("raid1_lens_bridge")
objective obj_nearside
objective obj_farside
objective obj_finale
squad sq_red_knight
static_array<squad, 4> sq_blue_knight
squad sq_cliff_thrall
squad sq_cliff_thrall_upper
squad sq_cliff_thrall_lower
static_array<squad, 2> sq_near_lower_aco
static_array<squad, 2> sq_near_lower_thrall
squad sq_near_lower_exploder
squad sq_near_lower_knight_0
static_array<squad, 2> sq_near_upper_aco
static_array<squad, 2> sq_near_upper_thrall
squad sq_near_upper_exploder
static_array<squad, 2> sq_near_mid_thrall
squad sq_near_mid_aco_0
squad sq_near_mid_exploder
static_array<squad, 2> sq_far_left_aco
static_array<squad, 2> sq_far_left_thrall
squad sq_far_left_knight_0
squad sq_far_left_exploder
squad sq_far_left_wizard
static_array<squad, 2> sq_far_right_aco
static_array<squad, 2> sq_far_right_thrall
squad sq_far_right_knight_0
squad sq_far_right_exploder
squad sq_far_right_wizard
squad sq_far_mid_aco_0
static_array<squad, 2> sq_far_mid_thrall
squad sq_far_mid_knight_0
squad sq_far_mid_exploder
squad sq_far_mid_wizard
squad sq_far_random
squad sq_boss_left
squad_member sq_boss_left__cell_1
squad sq_boss_right
squad_member sq_boss_right__cell_1
static_array<squad, 6> sq_final_blue_knight
static_array<squad, 6> sq_final_thrall
static_array<squad, 6> sq_final_normal_knight
object no_crystal1_hill
object no_crystal2_hill
object no_crystal3_hill
object no_crystal4_hill
object o_bridge_poison
object o_bridge_volume
static_array<object, 15> o_nutblocker
static_array<object, 8> finale_sword
moon_raid_1_sentinel specops_bridge_sentinel_1
moon_raid_1_sentinel specops_bridge_sentinel_2
moon_raid_1_sentinel specops_bridge_sentinel_3
moon_raid_1_sentinel specops_bridge_sentinel_4
moon_raid_1_lens_sigil specops_lens_sigil
moon_raid_1_lens_sigil_far specops_lens_sigil_far
moon_raid_1_lens_bridge_segments specops_lens_bridge
trigger_volume tv_crystal_r1
player_monitor pm_crystal_r1 bind(tv_crystal_r1)
trigger_volume tv_crystal_r2
player_monitor pm_crystal_r2 bind(tv_crystal_r2)
trigger_volume tv_crystal_r3
player_monitor pm_crystal_r3 bind(tv_crystal_r3)
trigger_volume tv_crystal_r4
player_monitor pm_crystal_r4 bind(tv_crystal_r4)
trigger_volume tv_start_hill
player_monitor pm_start_hill bind(tv_start_hill)
trigger_volume tv_bridge_crossed
player_monitor pm_bridge_crossed bind(tv_bridge_crossed)
trigger_volume tv_sword_crossed
player_monitor pm_sword_crossed bind(tv_sword_crossed)
trigger_volume tv_wave_check_1
player_trigger pt_wave_check_1 bind(tv_wave_check_1)
trigger_volume tv_wave_check_2
player_trigger pt_wave_check_2 bind(tv_wave_check_2)
trigger_volume tv_complete
player_trigger pt_complete bind(tv_complete)
bool bridge_done = false

def begin():
    sc_bridge.wake()

def group_dead(squads):
    for sq in squads:
        if sq.alive_count() > 0:
            return false
    return true

def all_dead(squads):
    for sq in squads:
        if sq.alive_count() > 0:
            return false
    return true

# One crystal and its sentinel: the party reaches the crystal, the sentinel
# stands, the party reaches the sentinel.
def crystal_round(n):
    if n == 1:
        no_crystal1_hill.create()
        sleep_until(pm_crystal_r1.test_any_inside())
        specops_bridge_sentinel_1.raise()
        sleep_until(specops_bridge_sentinel_1.reached())
    elif n == 2:
        no_crystal2_hill.create()
        sleep_until(pm_crystal_r2.test_any_inside())
        specops_bridge_sentinel_2.raise()
        sleep_until(specops_bridge_sentinel_2.reached())
    elif n == 3:
        no_crystal3_hill.create()
        sleep_until(pm_crystal_r3.test_any_inside())
        specops_bridge_sentinel_3.raise()
        sleep_until(specops_bridge_sentinel_3.reached())
    else:
        no_crystal4_hill.create()
        sleep_until(pm_crystal_r4.test_any_inside())
        specops_bridge_sentinel_4.raise()
        sleep_until(specops_bridge_sentinel_4.reached())

script sc_bridge():
    o_bridge_poison.create()
    o_bridge_volume.create()
    for blocker in o_nutblocker:
        blocker.create()
    # The near side: the hill, the cliffs and the two levels.
    sleep_until(pm_start_hill.test_any_inside())
    for sq in sq_blue_knight:
        sq.set_objective(obj_nearside)
        sq.place()
    for sq in [sq_cliff_thrall, sq_cliff_thrall_upper, sq_cliff_thrall_lower, sq_near_lower_exploder, sq_near_lower_knight_0, sq_near_upper_exploder, sq_near_mid_aco_0, sq_near_mid_exploder]:
        sq.set_objective(obj_nearside)
        sq.place()
    for group in [sq_near_lower_aco, sq_near_lower_thrall, sq_near_upper_aco, sq_near_upper_thrall, sq_near_mid_thrall]:
        for sq in group:
            sq.set_objective(obj_nearside)
            sq.place()
    sleep_until(near_cleared())
    # Four crystals, each with its sentinel, then the sigil raises the bridge.
    for n in range(1, 5):
        crystal_round(n)
    specops_lens_sigil.raise()
    sleep_until(specops_lens_sigil.occupied())
    specops_lens_bridge.build()
    sleep_until(pm_bridge_crossed.test_any_inside())
    # The sword is carried over (community, unverified).
    for sword in finale_sword:
        sword.create()
    sleep_until(pm_sword_crossed.test_any_inside())
    # The far side: left, right and middle, and a random squad.
    for sq in [sq_far_left_knight_0, sq_far_left_exploder, sq_far_left_wizard, sq_far_right_knight_0, sq_far_right_exploder, sq_far_right_wizard, sq_far_mid_aco_0, sq_far_mid_knight_0, sq_far_mid_exploder, sq_far_mid_wizard, sq_far_random, sq_red_knight]:
        sq.set_objective(obj_farside)
        sq.place()
    for group in [sq_far_left_aco, sq_far_left_thrall, sq_far_right_aco, sq_far_right_thrall, sq_far_mid_thrall]:
        for sq in group:
            sq.set_objective(obj_farside)
            sq.place()
    sleep_until(far_cleared())
    specops_lens_sigil_far.raise()
    sleep_until(specops_lens_sigil_far.occupied())
    # The finale: two waves on the wave checks, then the boss squads.
    sleep_until(pt_wave_check_1.is_triggered())
    for i in range(0, 3):
        sq_final_thrall[i].set_objective(obj_finale)
        sq_final_thrall[i].place()
        sq_final_normal_knight[i].set_objective(obj_finale)
        sq_final_normal_knight[i].place()
    sleep_until(group_dead([sq_final_thrall[0], sq_final_thrall[1], sq_final_thrall[2], sq_final_normal_knight[0], sq_final_normal_knight[1], sq_final_normal_knight[2]]))
    sleep_until(pt_wave_check_2.is_triggered())
    for i in range(3, 6):
        sq_final_thrall[i].set_objective(obj_finale)
        sq_final_thrall[i].place()
        sq_final_normal_knight[i].set_objective(obj_finale)
        sq_final_normal_knight[i].place()
    for sq in sq_final_blue_knight:
        sq.set_objective(obj_finale)
        sq.place()
    sq_boss_left.place()
    sq_boss_right.place()
    sleep_until(not sq_boss_left__cell_1.is_alive() and not sq_boss_right__cell_1.is_alive())
    sleep_until(pt_complete.is_triggered())
    bridge_done = true

def near_cleared():
    return all_dead([sq_cliff_thrall, sq_cliff_thrall_upper, sq_cliff_thrall_lower, sq_near_lower_exploder, sq_near_lower_knight_0, sq_near_upper_exploder, sq_near_mid_aco_0, sq_near_mid_exploder]) and all_dead(sq_blue_knight) and all_dead(sq_near_lower_aco) and all_dead(sq_near_lower_thrall) and all_dead(sq_near_upper_aco) and all_dead(sq_near_upper_thrall) and all_dead(sq_near_mid_thrall)

def far_cleared():
    return all_dead([sq_far_left_knight_0, sq_far_left_exploder, sq_far_left_wizard, sq_far_right_knight_0, sq_far_right_exploder, sq_far_right_wizard, sq_far_mid_aco_0, sq_far_mid_knight_0, sq_far_mid_exploder, sq_far_mid_wizard, sq_far_random, sq_red_knight]) and all_dead(sq_far_left_aco) and all_dead(sq_far_left_thrall) and all_dead(sq_far_right_aco) and all_dead(sq_far_right_thrall) and all_dead(sq_far_mid_thrall)

def cleared():
    return bridge_done

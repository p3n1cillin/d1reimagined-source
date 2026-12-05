# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mars_portal_3_com01\mars_portal_3_com01\enc_lowergarden_portal3_com01.es
#
# The lower garden: the encounter of phase_lowergarden, in the bundle
# enc_lowergarden_portal3_com01 (slice set 104). Authored from the row names alone (no
# capture, no script of ours for the base world): the first Vex (four squads and a
# sniper), the harpies and snipers, the Taken (base, sniper, centre, left, right and
# their turrets), the polyps (a, and b with turrets, stealth squads and snipers),
# the two blight bosses, the exits c, d and e (d_1 has a minotaur member) and the two
# named blight squads, and the seven volumes (the gate, the approach, two
# entrances, the centre and two exits). Which squads go with which of the phase's
# objectives, and the order, are ours; the volumes are waited on in the order of
# their names. Not written: the doors (devices d_original_door and d_taken_door,
# objects o_lowergarden_door*), the blight and polyp prefabs, the AI objectives,
# the squad groups (the rows list no children), the kill volumes and the props.

@activity_bundle("enc_lowergarden_portal3_com01")
bool lower_done = false
bool taken_kill_done = false
bool taken_polyps_done = false
bool taken_boss_done = false
squad sq_harpy_right
squad sq_harpy_left
squad sq_sniper_right
squad sq_sniper_left
squad sq_initial_vex_left_1
squad sq_initial_vex_left_2
squad sq_initial_vex_right_1
squad sq_initial_vex_right_2
squad sq_initial_vex_sniper
squad sq_initial_taken_base
squad sq_initial_taken_sniper
squad sq_initial_taken_center
squad sq_taken_turret_center
squad sq_initial_taken_left
squad sq_taken_turret_left
squad sq_initial_taken_right
squad sq_taken_turret_right
squad sq_taken_polyp_a_1
squad sq_taken_polyp_b_1
squad sq_taken_turret_b_1
squad sq_taken_polyp_b_2
squad sq_taken_turret_b_2
squad sq_taken_polyp_b_3
squad sq_taken_turret_b_3
squad sq_taken_stealth_b_1
squad sq_taken_stealth_b_2
squad sq_taken_stealth_b_3
squad sq_taken_sniper_b_1
squad sq_taken_sniper_b_2
squad sq_taken_sniper_b_3
squad sq_taken_blight_boss_1
squad sq_taken_blight_boss_2
squad sq_taken_exit_c_1
squad sq_taken_exit_c_2
squad sq_taken_exit_c_3
squad sq_taken_exit_d_1
squad sq_taken_exit_d_2
squad sq_taken_exit_e_1
squad sq_taken_exit_e_2
squad sq_taken_blight_named_1
squad sq_taken_blight_named_2
squad_member sq_taken_exit_d_1__minotaur
trigger_volume tv_gate
player_trigger pt_gate bind(tv_gate)
trigger_volume tv_lower_approach
player_trigger pt_lower_approach bind(tv_lower_approach)
trigger_volume tv_lower_entrance_1
player_trigger pt_lower_entrance_1 bind(tv_lower_entrance_1)
trigger_volume tv_lower_entrance_2
player_trigger pt_lower_entrance_2 bind(tv_lower_entrance_2)
trigger_volume tv_lower_center
player_trigger pt_lower_center bind(tv_lower_center)
trigger_volume tv_lower_exit_1
player_trigger pt_lower_exit_1 bind(tv_lower_exit_1)
trigger_volume tv_lower_exit_2
player_trigger pt_lower_exit_2 bind(tv_lower_exit_2)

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

def begin_lower():
    sc_lower.wake()

script sc_lower():
    sleep_until(pt_lower_approach.is_triggered())
    fight([sq_initial_vex_left_1, sq_initial_vex_left_2, sq_initial_vex_right_1, sq_initial_vex_right_2, sq_initial_vex_sniper])
    fight([sq_harpy_right, sq_harpy_left, sq_sniper_right, sq_sniper_left])
    lower_done = true

def lower_cleared():
    return lower_done

# The gate objective ends where the party reaches the gate's volume.
def at_gate():
    return pt_gate.is_triggered()

def begin_taken_kill():
    sc_taken_kill.wake()

script sc_taken_kill():
    sleep_until(pt_lower_entrance_1.is_triggered())
    fight([sq_initial_taken_base, sq_initial_taken_sniper, sq_initial_taken_center, sq_taken_turret_center])
    sleep_until(pt_lower_entrance_2.is_triggered())
    fight([sq_initial_taken_left, sq_taken_turret_left, sq_initial_taken_right, sq_taken_turret_right])
    taken_kill_done = true

def taken_kill_cleared():
    return taken_kill_done

def begin_taken_polyps():
    sc_taken_polyps.wake()

script sc_taken_polyps():
    sleep_until(pt_lower_center.is_triggered())
    fight([sq_taken_polyp_a_1])
    fight([sq_taken_polyp_b_1, sq_taken_turret_b_1, sq_taken_polyp_b_2, sq_taken_turret_b_2, sq_taken_polyp_b_3, sq_taken_turret_b_3])
    fight([sq_taken_stealth_b_1, sq_taken_stealth_b_2, sq_taken_stealth_b_3, sq_taken_sniper_b_1, sq_taken_sniper_b_2, sq_taken_sniper_b_3])
    taken_polyps_done = true

def taken_polyps_cleared():
    return taken_polyps_done

def begin_taken_boss():
    sc_taken_boss.wake()

script sc_taken_boss():
    sleep_until(pt_lower_exit_1.is_triggered())
    fight([sq_taken_blight_boss_1, sq_taken_blight_boss_2])
    fight([sq_taken_exit_c_1, sq_taken_exit_c_2, sq_taken_exit_c_3])
    sleep_until(pt_lower_exit_2.is_triggered())
    fight([sq_taken_exit_d_1, sq_taken_exit_d_2, sq_taken_exit_e_1, sq_taken_exit_e_2])
    fight([sq_taken_blight_named_1, sq_taken_blight_named_2])
    taken_boss_done = true

def taken_boss_cleared():
    return taken_boss_done

# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_venus_m05_vault\act_venus_m05_vault\enc_vault_m05.es
#
# The vault: the encounter of phase_vault_objective02, in the bundle enc_vault_m05 (slice set
# 208). Five waves of Fallen (wave0 to wave4, with a servitor major), two interior groups (int1,
# int2, with two vandals) and six follow squads, with the two ambush volumes and the follow-up
# monitor and volume. Authored from the row names; the order is ours (the rows say neither). Not
# written: the dynamic and explosive candy objects, the 60 firing areas and their influencers, the
# squad groups (the rows list no children), the follow tasks (obj_vault_m05__task_follow and its
# stealth variant) and the kill volume.

@activity_bundle("enc_vault_m05")
bool defend_done = false
bool kill_done = false
trigger_volume tv_ambush1
player_trigger pt_ambush1 bind(tv_ambush1)
trigger_volume tv_ambush2
player_trigger pt_ambush2 bind(tv_ambush2)
player_monitor pm_follow_up
squad sq_wave0_f1
squad sq_wave0_f2
squad sq_wave1_f1
squad sq_wave1_f2
squad sq_wave1_f3
squad sq_wave1_f4
squad sq_wave2_f1
squad sq_wave2_f2
squad sq_wave2_f3
squad sq_wave2_f4
squad sq_wave3_f1
squad sq_wave3_f2
squad sq_wave3_f3
squad sq_wave3_f4
squad sq_wave3_f5
squad sq_wave4_f1
squad sq_wave4_f2
squad sq_wave4_f3
squad sq_wave4_f4
squad sq_wave4_f5
squad sq_wave4_f6
squad sq_int1_f1
squad sq_int1_f2
squad sq_int1_f3
squad sq_int1_f4
squad sq_int1_f5
squad sq_int2_f1
squad sq_int2_f2
squad sq_int2_f3
squad sq_int2_f4
squad sq_int2_f5
squad sq_int2_f6
squad sq_follow_f1
squad sq_follow_f2
squad sq_follow_f3
squad sq_follow_f4
squad sq_follow_f5
squad sq_follow_f6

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

def begin_defend():
    sc_defend.wake()

script sc_defend():
    fight([sq_wave0_f1, sq_wave0_f2], [])
    fight([sq_wave1_f1, sq_wave1_f2, sq_wave1_f3, sq_wave1_f4], [])
    fight([sq_wave2_f1, sq_wave2_f2, sq_wave2_f3, sq_wave2_f4], [])
    fight([sq_wave3_f1, sq_wave3_f2, sq_wave3_f3, sq_wave3_f4, sq_wave3_f5], [])
    fight([sq_wave4_f1, sq_wave4_f2, sq_wave4_f3, sq_wave4_f4, sq_wave4_f5, sq_wave4_f6], [])
    defend_done = true

def defended():
    return defend_done

def begin_kill():
    sc_kill.wake()

script sc_kill():
    sleep_until(pt_ambush1.is_triggered())
    fight([sq_int1_f1, sq_int1_f2, sq_int1_f3, sq_int1_f4, sq_int1_f5], [])
    sleep_until(pt_ambush2.is_triggered())
    fight([sq_int2_f1, sq_int2_f2, sq_int2_f3, sq_int2_f4, sq_int2_f5, sq_int2_f6], [])
    sleep_until(pm_follow_up.test_any_inside())
    fight([sq_follow_f1, sq_follow_f2, sq_follow_f3, sq_follow_f4, sq_follow_f5, sq_follow_f6], [])
    kill_done = true

def kill_cleared():
    return kill_done

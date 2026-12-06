# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_hound\mission_hound\bundle_56182075.es
#
# The trenches: the bundle 0x56182075 (slice set 160; no name found for it). Written: its 30
# squads, in two groups by the names: the trench squads (the three trench dreg squads, the
# captain, Vandal, Servitor and shank squads) and the tank squads (the Siva tank and its skiff
# squad, the three skiffs, the reinforcement squads, the melee squads and the reinforcement
# captain). The groups, the order and that each is placed once the one before is dead are ours.
# Not written: the scorch objects, the server light-up objects, the two enemy objectives and the
# three captain triggers (their volumes carry other names).

@activity_bundle(0x56182075)
bool trenches_done = false
bool tank_done = false
squad hound_trench_1_dreg_squad
squad hound_trench_2_dreg_squad
squad hound_trench_3_dreg_squad
squad hound_trenches_dreg_2_capt_1_squad
squad hound_trenches_vandal_2_shank_1_squad
squad hound_trenches_shank_2_capt_1_squad
squad hound_trenches_capt_1_squad_1
squad hound_trenches_capt_1_squad_2
squad hound_trenches_capt_1_squad_3
squad hound_trenches_dreg_3_squad
squad hound_trenches_vandal_1_squad
squad hound_trenches_vandal_1_squad_1
squad hound_trenches_serv_2_squad
squad hound_trenches_dreg_2_squad
squad hound_trenches_vandal_1_dreg_2_squad
squad hound_trenches_dreg_4_squad
squad hound_trenches_vandal_1_shank_2_squad
squad hound_trenches_shank_2_squad
squad hound_trenches_siva_tank_squad
squad hound_trenches_sivatank_skiff_squad
squad hound_trenches_skiff_1_squad
squad hound_trenches_skiff_2_squad
squad hound_trenches_skiff_3_squad
squad hound_trenches_reinforce_left_squad
squad hound_trenches_reinforce_left_squad_2
squad hound_trenches_reinforce_right_squad
squad hound_trenches_reinforce_right_squad_2
squad hound_trenches_melee_left_squad
squad hound_trenches_melee_right_squad
squad hound_trenches_reinforce_captain_squad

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

def begin_trenches():
    sc_trenches.wake()

script sc_trenches():
    place_squads([hound_trench_1_dreg_squad], [])
    sleep_until(squads_dead([hound_trench_1_dreg_squad], []))
    place_squads([hound_trench_2_dreg_squad], [])
    sleep_until(squads_dead([hound_trench_2_dreg_squad], []))
    place_squads([hound_trench_3_dreg_squad], [])
    sleep_until(squads_dead([hound_trench_3_dreg_squad], []))
    place_squads([hound_trenches_dreg_2_capt_1_squad], [])
    sleep_until(squads_dead([hound_trenches_dreg_2_capt_1_squad], []))
    place_squads([hound_trenches_vandal_2_shank_1_squad], [])
    sleep_until(squads_dead([hound_trenches_vandal_2_shank_1_squad], []))
    place_squads([hound_trenches_shank_2_capt_1_squad], [])
    sleep_until(squads_dead([hound_trenches_shank_2_capt_1_squad], []))
    place_squads([hound_trenches_capt_1_squad_1], [])
    sleep_until(squads_dead([hound_trenches_capt_1_squad_1], []))
    place_squads([hound_trenches_capt_1_squad_2], [])
    sleep_until(squads_dead([hound_trenches_capt_1_squad_2], []))
    place_squads([hound_trenches_capt_1_squad_3], [])
    sleep_until(squads_dead([hound_trenches_capt_1_squad_3], []))
    place_squads([hound_trenches_dreg_3_squad], [])
    sleep_until(squads_dead([hound_trenches_dreg_3_squad], []))
    place_squads([hound_trenches_vandal_1_squad], [])
    sleep_until(squads_dead([hound_trenches_vandal_1_squad], []))
    place_squads([hound_trenches_vandal_1_squad_1], [])
    sleep_until(squads_dead([hound_trenches_vandal_1_squad_1], []))
    place_squads([hound_trenches_serv_2_squad], [])
    sleep_until(squads_dead([hound_trenches_serv_2_squad], []))
    place_squads([hound_trenches_dreg_2_squad], [])
    sleep_until(squads_dead([hound_trenches_dreg_2_squad], []))
    place_squads([hound_trenches_vandal_1_dreg_2_squad], [])
    sleep_until(squads_dead([hound_trenches_vandal_1_dreg_2_squad], []))
    place_squads([hound_trenches_dreg_4_squad], [])
    sleep_until(squads_dead([hound_trenches_dreg_4_squad], []))
    place_squads([hound_trenches_vandal_1_shank_2_squad], [])
    sleep_until(squads_dead([hound_trenches_vandal_1_shank_2_squad], []))
    place_squads([hound_trenches_shank_2_squad], [])
    sleep_until(squads_dead([hound_trenches_shank_2_squad], []))
    trenches_done = true

def trenches_cleared():
    return trenches_done

def begin_tank():
    sc_tank.wake()

script sc_tank():
    place_squads([hound_trenches_siva_tank_squad], [])
    sleep_until(squads_dead([hound_trenches_siva_tank_squad], []))
    place_squads([hound_trenches_sivatank_skiff_squad], [])
    sleep_until(squads_dead([hound_trenches_sivatank_skiff_squad], []))
    place_squads([hound_trenches_skiff_1_squad], [])
    sleep_until(squads_dead([hound_trenches_skiff_1_squad], []))
    place_squads([hound_trenches_skiff_2_squad], [])
    sleep_until(squads_dead([hound_trenches_skiff_2_squad], []))
    place_squads([hound_trenches_skiff_3_squad], [])
    sleep_until(squads_dead([hound_trenches_skiff_3_squad], []))
    place_squads([hound_trenches_reinforce_left_squad], [])
    sleep_until(squads_dead([hound_trenches_reinforce_left_squad], []))
    place_squads([hound_trenches_reinforce_left_squad_2], [])
    sleep_until(squads_dead([hound_trenches_reinforce_left_squad_2], []))
    place_squads([hound_trenches_reinforce_right_squad], [])
    sleep_until(squads_dead([hound_trenches_reinforce_right_squad], []))
    place_squads([hound_trenches_reinforce_right_squad_2], [])
    sleep_until(squads_dead([hound_trenches_reinforce_right_squad_2], []))
    place_squads([hound_trenches_melee_left_squad], [])
    sleep_until(squads_dead([hound_trenches_melee_left_squad], []))
    place_squads([hound_trenches_melee_right_squad], [])
    sleep_until(squads_dead([hound_trenches_melee_right_squad], []))
    place_squads([hound_trenches_reinforce_captain_squad], [])
    sleep_until(squads_dead([hound_trenches_reinforce_captain_squad], []))
    tank_done = true

def tank_cleared():
    return tank_done

# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_omen\mission_omen\bundle_14d44d70.es
#
# The Wall: the bundle 0x14d44d70 (slice set 152; no name found for it). Written: the squads one
# run of the live capture shows change, in that order, and the two triggers with volumes it
# crosses (pt_spawn_two_thrall_on_wall_entry and pt_start_rocksteady_retreat). The squads are
# split into the groups the phases place by our reading of their names. Not written: the statue
# objects and ghost links, the gateway prefab and its objects, the blight objects, the
# first-tier-only and second-tier squads that run does not show (_t2, the explosive thrall, the
# Taken thrall 1 and 3, the cheese punish squads other than the one under the portal, the boss
# knights), the wall trigger, the Rocksteady's death trigger, the thrall trackers, the boss
# performance and the portal anchors' spawn information: one run of the live capture does not show
# them change and what places them is not in the rows, or they have no volume row. The boss fodder
# squads are the six whose names start _sq_hive_boss_fodder_ and do not name a Taken thrall (open:
# whether that run's list means those six).

@activity_bundle(0x14d44d70)
bool contain_done = false
trigger_volume _tr_spawn_two_thrall_on_wall_entry
player_trigger pt_spawn_two_thrall_on_wall_entry bind(_tr_spawn_two_thrall_on_wall_entry)
trigger_volume _tr_start_rocksteady_retreat
player_trigger pt_start_rocksteady_retreat bind(_tr_start_rocksteady_retreat)
squad _sq_rocksteady
squad _sq_rocksteady_fodder_front
squad _sq_rocksteady_fodder_rear
squad _sq_hive_range_vs_rocksteady_a
squad _sq_hive_range_vs_rocksteady_b
squad _sq_hive_range_vs_rocksteady_b_anchor
squad _sq_hive_ambient_pillar_1
squad _sq_hive_ambient_front
squad _sq_hive_1_time_single_thrall_l
squad _sq_hive_1_time_single_thrall_r
squad _sq_hive_ambient_front_turret
squad _sq_hive_ambient_pillar_2
squad _sq_wizards_vs_rocksteady
squad _sq_hive_portal_thrall_bot
squad _sq_hive_portal_thrall_mid
squad _sq_hive_portal_thrall_top
squad _sq_hive_range_vs_rocksteady_c
squad _sq_echo
squad _sq_hive_boss_portal_anchor_left_t1
squad _sq_hive_boss_portal_anchor_right_t1
squad _sq_hive_boss_fodder_low_side
squad _sq_hive_boss_fodder_high_side
squad _sq_hive_boss_fodder_rear
squad _sq_hive_boss_fodder_turret_low_side
squad _sq_hive_boss_fodder_turret_high_side
squad _sq_hive_boss_fodder_turret_rear
squad _sq_hive_boss_fodder_taken_thrall_2
squad _sq_hive_boss_cheese_punish_under_portal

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

def place_entry():
    place_squads([_sq_rocksteady], [])
    place_squads([_sq_rocksteady_fodder_front], [])
    place_squads([_sq_rocksteady_fodder_rear], [])
    place_squads([_sq_hive_range_vs_rocksteady_a], [])
    place_squads([_sq_hive_range_vs_rocksteady_b], [])
    place_squads([_sq_hive_range_vs_rocksteady_b_anchor], [])
    place_squads([_sq_hive_ambient_pillar_1], [])
    place_squads([_sq_hive_ambient_front], [])
    place_squads([_sq_hive_1_time_single_thrall_l], [])
    place_squads([_sq_hive_1_time_single_thrall_r], [])

def wall_entered():
    return pt_spawn_two_thrall_on_wall_entry.is_triggered()

def place_rupture():
    place_squads([_sq_hive_ambient_front_turret], [])
    place_squads([_sq_hive_ambient_pillar_2], [])
    place_squads([_sq_wizards_vs_rocksteady], [])

def retreat_started():
    return pt_start_rocksteady_retreat.is_triggered()

def begin_contain():
    sc_contain.wake()

script sc_contain():
    place_squads([_sq_hive_portal_thrall_bot], [])
    place_squads([_sq_hive_portal_thrall_mid], [])
    place_squads([_sq_hive_portal_thrall_top], [])
    place_squads([_sq_hive_range_vs_rocksteady_c], [])
    sleep_until(squads_dead([_sq_hive_portal_thrall_bot, _sq_hive_portal_thrall_mid, _sq_hive_portal_thrall_top, _sq_hive_range_vs_rocksteady_c], []))
    contain_done = true

def contain_cleared():
    return contain_done

def place_boss():
    place_squads([_sq_echo], [])
    place_squads([_sq_hive_boss_portal_anchor_left_t1], [])
    place_squads([_sq_hive_boss_portal_anchor_right_t1], [])
    place_squads([_sq_hive_boss_fodder_low_side], [])
    place_squads([_sq_hive_boss_fodder_high_side], [])
    place_squads([_sq_hive_boss_fodder_rear], [])
    place_squads([_sq_hive_boss_fodder_turret_low_side], [])
    place_squads([_sq_hive_boss_fodder_turret_high_side], [])
    place_squads([_sq_hive_boss_fodder_turret_rear], [])
    place_squads([_sq_hive_boss_fodder_taken_thrall_2], [])
    place_squads([_sq_hive_boss_cheese_punish_under_portal], [])

def echo_dead():
    return squads_dead([_sq_echo], [])

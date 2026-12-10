# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_fireworks\mission_fireworks\bundle_5a332d63.es
#
# The hill: the bundle 0x5a332d63 (the world's one slice set; no name found for it). Written: the
# seven heavy ammunition objects and the Gjallarhorn prop, and the squads in groups by their names
# (the approach: scouts, snipers, pikes, guards; the defend: the right, centre, centre melee and
# left waves with their three skiffs; the finale: two spider tanks with their shanks, four pikes,
# two tank-dropping skiffs and the tower's exploders and fodder). The groups, the order and which
# phase places which are ours (inferred from the names and the export's enemy objectives). Not
# written: the six enemy objectives, the squad members (pilots and tanks), the two skiff
# passengers, the path points of the skiffs (cps_*), the squad groups (sg_*), the firing areas and
# influencer sets: nothing says what places them.

@activity_bundle(0x5a332d63)
bool approach_done = false
bool defend_done = false
bool finale_done = false
static_array<object, 7> o_heavy
object o_gjallarhorn_prop
squad sq_scouts_1
squad sq_scouts_2
squad sq_scouts_3
squad sq_airplane_scouts_1
squad sq_airplane_scouts_2
squad sq_airplane_scouts_3
squad sq_depot_scouts_1
squad sq_depot_scouts_2
squad sq_depot_scouts_3
squad sq_highway_snipers
squad sq_pikes_right
squad sq_pikes_left
squad sq_bridge_guards
squad sq_base_guards_1
squad sq_base_guards_2
squad sq_tower_ledge
squad sq_tower_snipers
squad sq_tower_front
squad sq_skiff_defend_right
squad sq_right_drop_1
squad sq_right_drop_2
squad sq_right_drop_3
squad sq_right_drop_4
squad sq_right_drop_5
squad sq_right_drop_6
squad sq_right_depot_1
squad sq_right_depot_2
squad sq_right_depot_3
squad sq_right_depot_4
squad sq_right_depot_5
squad sq_right_depot_6
squad sq_skiff_defend_center
squad sq_center_drop_1
squad sq_center_drop_2
squad sq_center_drop_3
squad sq_center_drop_4
squad sq_center_drop_5
squad sq_center_drop_6
squad sq_center_tower_1
squad sq_center_tower_2
squad sq_center_tower_3
squad sq_center_tower_4
squad sq_center_tower_5
squad sq_center_tower_6
squad sq_tower_melee
squad sq_clearing_melee
squad sq_skiff_defend_left
squad sq_left_drop_1
squad sq_left_drop_2
squad sq_left_drop_3
squad sq_left_drop_4
squad sq_left_drop_5
squad sq_left_drop_6
squad sq_left_tower_1
squad sq_left_tower_2
squad sq_left_tower_3
squad sq_left_tower_4
squad sq_left_tower_5
squad sq_left_tower_6
squad sq_spidertank_1
squad sq_spidertank_2
squad sq_spidertank_shanks_1
squad sq_spidertank_shanks_2
squad sq_pike_1
squad sq_pike_2
squad sq_pike_3
squad sq_pike_4
squad sq_skiff_tank_dropper_1
squad sq_skiff_tank_dropper_2
squad sq_tower_exploders_1
squad sq_tower_exploders_2
squad sq_tower_fodder_1
squad sq_tower_fodder_2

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

def raise_heavy():
    for o in o_heavy:
        o.create()

def raise_horn():
    o_gjallarhorn_prop.create()

def begin_approach():
    sc_approach.wake()

script sc_approach():
    place_squads([sq_scouts_1, sq_scouts_2, sq_scouts_3, sq_airplane_scouts_1, sq_airplane_scouts_2, sq_airplane_scouts_3, sq_depot_scouts_1, sq_depot_scouts_2, sq_depot_scouts_3], [])
    sleep_until(squads_dead([sq_scouts_1, sq_scouts_2, sq_scouts_3, sq_airplane_scouts_1, sq_airplane_scouts_2, sq_airplane_scouts_3, sq_depot_scouts_1, sq_depot_scouts_2, sq_depot_scouts_3], []))
    place_squads([sq_highway_snipers, sq_pikes_right, sq_pikes_left, sq_bridge_guards], [])
    sleep_until(squads_dead([sq_highway_snipers, sq_pikes_right, sq_pikes_left, sq_bridge_guards], []))
    place_squads([sq_base_guards_1, sq_base_guards_2, sq_tower_ledge, sq_tower_snipers, sq_tower_front], [])
    sleep_until(squads_dead([sq_base_guards_1, sq_base_guards_2, sq_tower_ledge, sq_tower_snipers, sq_tower_front], []))
    approach_done = true

def approach_cleared():
    return approach_done

def begin_defend():
    sc_defend.wake()

script sc_defend():
    place_squads([sq_skiff_defend_right, sq_right_drop_1, sq_right_drop_2, sq_right_drop_3, sq_right_drop_4, sq_right_drop_5, sq_right_drop_6, sq_right_depot_1, sq_right_depot_2, sq_right_depot_3, sq_right_depot_4, sq_right_depot_5, sq_right_depot_6], [])
    sleep_until(squads_dead([sq_skiff_defend_right, sq_right_drop_1, sq_right_drop_2, sq_right_drop_3, sq_right_drop_4, sq_right_drop_5, sq_right_drop_6, sq_right_depot_1, sq_right_depot_2, sq_right_depot_3, sq_right_depot_4, sq_right_depot_5, sq_right_depot_6], []))
    place_squads([sq_skiff_defend_center, sq_center_drop_1, sq_center_drop_2, sq_center_drop_3, sq_center_drop_4, sq_center_drop_5, sq_center_drop_6, sq_center_tower_1, sq_center_tower_2, sq_center_tower_3, sq_center_tower_4, sq_center_tower_5, sq_center_tower_6], [])
    sleep_until(squads_dead([sq_skiff_defend_center, sq_center_drop_1, sq_center_drop_2, sq_center_drop_3, sq_center_drop_4, sq_center_drop_5, sq_center_drop_6, sq_center_tower_1, sq_center_tower_2, sq_center_tower_3, sq_center_tower_4, sq_center_tower_5, sq_center_tower_6], []))
    place_squads([sq_tower_melee, sq_clearing_melee], [])
    sleep_until(squads_dead([sq_tower_melee, sq_clearing_melee], []))
    place_squads([sq_skiff_defend_left, sq_left_drop_1, sq_left_drop_2, sq_left_drop_3, sq_left_drop_4, sq_left_drop_5, sq_left_drop_6, sq_left_tower_1, sq_left_tower_2, sq_left_tower_3, sq_left_tower_4, sq_left_tower_5, sq_left_tower_6], [])
    sleep_until(squads_dead([sq_skiff_defend_left, sq_left_drop_1, sq_left_drop_2, sq_left_drop_3, sq_left_drop_4, sq_left_drop_5, sq_left_drop_6, sq_left_tower_1, sq_left_tower_2, sq_left_tower_3, sq_left_tower_4, sq_left_tower_5, sq_left_tower_6], []))
    defend_done = true

def defend_cleared():
    return defend_done

def begin_finale():
    sc_finale.wake()

script sc_finale():
    place_squads([sq_spidertank_1, sq_spidertank_2, sq_spidertank_shanks_1, sq_spidertank_shanks_2], [])
    sleep_until(squads_dead([sq_spidertank_1, sq_spidertank_2, sq_spidertank_shanks_1, sq_spidertank_shanks_2], []))
    place_squads([sq_pike_1, sq_pike_2, sq_pike_3, sq_pike_4, sq_skiff_tank_dropper_1, sq_skiff_tank_dropper_2], [])
    sleep_until(squads_dead([sq_pike_1, sq_pike_2, sq_pike_3, sq_pike_4, sq_skiff_tank_dropper_1, sq_skiff_tank_dropper_2], []))
    place_squads([sq_tower_exploders_1, sq_tower_exploders_2, sq_tower_fodder_1, sq_tower_fodder_2], [])
    sleep_until(squads_dead([sq_tower_exploders_1, sq_tower_exploders_2, sq_tower_fodder_1, sq_tower_fodder_2], []))
    finale_done = true

def finale_cleared():
    return finale_done

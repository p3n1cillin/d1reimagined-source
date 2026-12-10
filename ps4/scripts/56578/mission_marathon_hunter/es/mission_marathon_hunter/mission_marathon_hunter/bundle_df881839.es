# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_marathon_hunter\mission_marathon_hunter\bundle_df881839.es
#
# The final: the bundle 0xdf881839 (slice set 0; no name found for it). Written: the 17 squads of
# the final (Tevis's five ambush squads, the six anchor squads and the six cloud squads) and the
# three spawn monitors with their volumes. The order, the groups and which group waits for which
# monitor (the one of its own name) are ours (inferred from the names). Not written: the final
# objective (obj_final and its trigger), the three ambush announcement sequences and their action
# points, the restrict monitors and volumes, the infinite super hop-on, the squad groups, the
# firing areas and influencer sets, the kill volume and the globals: nothing says what places
# them.

@activity_bundle(0xdf881839)
bool final_done = false
squad sq_final_tevis_ambush01a
squad sq_final_tevis_ambush01b
squad sq_final_cloud01a
squad sq_final_cloud01b
squad sq_final_anchors01
squad sq_final_anchors02
squad sq_final_anchor_cloud01
squad sq_final_tevis_ambush02a
squad sq_final_tevis_ambush02b
squad sq_final_cloud02a
squad sq_final_cloud02b
squad sq_final_tevis_ambush03
squad sq_final_anchors03_right
squad sq_final_anchors03_mid
squad sq_final_anchors03_left
squad sq_final_anchors04
squad sq_final_cloud03
trigger_volume tv_final_anchors01_spawn
player_monitor pm_final_anchors01_spawn bind(tv_final_anchors01_spawn)
trigger_volume tv_final_ambush02_spawn
player_monitor pm_final_ambush02_spawn bind(tv_final_ambush02_spawn)
trigger_volume tv_final_ambush03_spawn
player_monitor pm_final_ambush03_spawn bind(tv_final_ambush03_spawn)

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

def begin_final():
    sc_final.wake()

script sc_final():
    fight([sq_final_tevis_ambush01a, sq_final_tevis_ambush01b, sq_final_cloud01a, sq_final_cloud01b], [])
    sleep_until(pm_final_anchors01_spawn.test_any_inside())
    fight([sq_final_anchors01, sq_final_anchors02, sq_final_anchor_cloud01], [])
    sleep_until(pm_final_ambush02_spawn.test_any_inside())
    fight([sq_final_tevis_ambush02a, sq_final_tevis_ambush02b, sq_final_cloud02a, sq_final_cloud02b], [])
    sleep_until(pm_final_ambush03_spawn.test_any_inside())
    fight([sq_final_tevis_ambush03, sq_final_anchors03_right, sq_final_anchors03_mid, sq_final_anchors03_left, sq_final_anchors04, sq_final_cloud03], [])
    final_done = true

def final_cleared():
    return final_done

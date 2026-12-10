# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\quest_rock\quest_rock\bundle_ff87b71e.es
#
# The dig site: the bundle 0xff87b71e (slice set 40; no name found for it). Written: the nine
# squads (the hallways, staircase, downstairs, balcony and pit squads, the hydra and the three pit
# ambush squads), the three Vex clouds (static_array of quest_rock_cloud: rows
# vex_cloud[i]._cloud_squad), the dead Titan and its interaction (pf_placement_dead_titan, an
# object with an interactable) and the two spawn triggers with their volumes. The groups, their
# order and which trigger each waits for (the one of its own name) are ours (inferred from the
# names). Not written: the vex block and the dig site door objects, the enemy objective
# (obj_dig_site), the squad members (the hydra and the clouds' members), the teleport point set,
# the four squad groups (the rows list no children), the firing areas and influencer sets.

@activity_bundle(0xff87b71e)
bool approach_done = false
bool pit_done = false
trigger_volume tv_staircase_spawn
player_trigger pt_staircase_spawn bind(tv_staircase_spawn)
trigger_volume tv_downstairs_spawn
player_trigger pt_downstairs_spawn bind(tv_downstairs_spawn)
object o_dead_titan
squad sq_hallways01
squad sq_staircase01
squad sq_downstairs01
squad sq_balcony01
squad sq_pit01
squad sq_pit_hydra
squad sq_pit_ambush01a
squad sq_pit_ambush01b
squad sq_pit_ambush02
quest_rock_interact pf_placement_dead_titan
static_array<quest_rock_cloud, 3> vex_cloud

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

def place_clouds():
    for cloud in vex_cloud:
        cloud.place_all()

def clouds_dead():
    for cloud in vex_cloud:
        if not cloud.dead():
            return false
    return true

def arm_titan():
    o_dead_titan.create()
    pf_placement_dead_titan.arm()

def titan_used():
    return pf_placement_dead_titan.used()

def begin_approach():
    sc_approach.wake()

script sc_approach():
    place_squads([sq_hallways01], [])
    sleep_until(squads_dead([sq_hallways01], []))
    sleep_until(pt_staircase_spawn.is_triggered())
    place_squads([sq_staircase01], [])
    sleep_until(squads_dead([sq_staircase01], []))
    sleep_until(pt_downstairs_spawn.is_triggered())
    place_squads([sq_downstairs01, sq_balcony01], [])
    sleep_until(squads_dead([sq_downstairs01, sq_balcony01], []))
    approach_done = true

def approach_cleared():
    return approach_done

def begin_pit():
    sc_pit.wake()

script sc_pit():
    place_squads([sq_pit01], [])
    sleep_until(squads_dead([sq_pit01], []))
    place_squads([sq_pit_hydra], [])
    sleep_until(squads_dead([sq_pit_hydra], []))
    place_squads([sq_pit_ambush01a, sq_pit_ambush01b], [])
    sleep_until(squads_dead([sq_pit_ambush01a, sq_pit_ambush01b], []))
    place_squads([sq_pit_ambush02], [])
    sleep_until(squads_dead([sq_pit_ambush02], []))
    pit_done = true

def pit_cleared():
    return pit_done

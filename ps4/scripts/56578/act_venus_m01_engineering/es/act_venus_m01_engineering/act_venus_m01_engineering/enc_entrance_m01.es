# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_venus_m01_engineering\act_venus_m01_engineering\enc_entrance_m01.es
#
# The entrance: the bundle enc_entrance_m01 (slice set 64). Written: the Vex block prefab
# (pf_vex_block: an object and its filter), the target dummies and the squads one run of the live
# capture shows activate, in that order (the first cloud and the three marching squads, the middle
# snipers and goblins and the fifth cloud, the anchor, centre and second cloud, the defensive
# centre squads, the right and left ledge snipers and clouds, the defensive anchors and the fourth
# cloud), and the three monitors of the defensive front. Not written: the Vex block network object
# (o_vex_block_network_a), the door hack prefab, the minotaur, the tier 2 anchors, the squad
# members, the marchers' control point paths, the spawn volumes and the action point, the squad
# groups (the rows list no children), the candy objects and the loot: one run of the live capture
# does not show them change and what places them is not in the rows.

@activity_bundle("enc_entrance_m01")
bool march_done = false
bool mid_done = false
bool defence_done = false
player_monitor pm_spawn02
player_monitor pm_top_left
player_monitor pm_top_right
squad sq_def_center01
squad sq_def_center02
squad sq_right_ledge_sniper
squad sq_cloud03
squad sq_right_ledge_cloud
squad sq_left_ledge_sniper
squad sq_left_ledge_cloud
squad sq_def_anchor01
squad sq_def_anchor02
squad sq_cloud04
squad sq_dummies
squad sq_cloud01
squad sq_march01
squad sq_march02
squad sq_march03
squad sq_mid_snipers
squad sq_mid_goblins
squad sq_cloud05
squad sq_anchor
squad sq_center01
squad sq_cloud02
act_venus_m01_engineering_interact pf_vex_block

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

def arm_block():
    pf_vex_block.arm()

def block_used():
    return pf_vex_block.used()

def begin_march():
    sc_march.wake()

# The target dummies are placed and not waited on (ours); the cloud and the marchers are the squads the Vex block waits on.
script sc_march():
    place_squads([sq_dummies], [])
    fight([sq_cloud01, sq_march01, sq_march02, sq_march03], [])
    march_done = true

def march_cleared():
    return march_done

def begin_mid():
    sc_mid.wake()

script sc_mid():
    fight([sq_mid_snipers, sq_mid_goblins, sq_cloud05, sq_anchor, sq_center01, sq_cloud02], [])
    mid_done = true

def mid_cleared():
    return mid_done

def begin_defence():
    sc_defence.wake()

script sc_defence():
    place_squads([sq_def_center01, sq_def_center02, sq_right_ledge_sniper, sq_cloud03, sq_right_ledge_cloud], [])
    place_squads([sq_left_ledge_sniper, sq_left_ledge_cloud], [])
    place_squads([sq_def_anchor01, sq_def_anchor02, sq_cloud04], [])
    sleep_until(squads_dead([sq_def_center01, sq_def_center02, sq_right_ledge_sniper, sq_cloud03, sq_right_ledge_cloud, sq_left_ledge_sniper, sq_left_ledge_cloud, sq_def_anchor01, sq_def_anchor02, sq_cloud04], []))
    defence_done = true

def defence_cleared():
    return defence_done

# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_traitor\mission_traitor\bundle_8a595800.es
#
# The tower: the bundle 0x8a595800 (slice set 192; no name found for it). Written: the squads one
# run of the live capture shows change, in that order: the top front, top side, top anchor and
# back platform squads with the bridge, neck and bend cloud squads; the boss with the end cloud
# squad; the two servitors with the two boss skiffs; the two boss adds; the top Shanks; the mid
# Shanks with the mid cloud squad; the captain's reinforcement, the captain and his Vandals; the
# bottom Shanks; and the four triggers with volumes it crosses (pt_skiff01 to pt_skiff03 and
# pt_spawn03), declared. Not written: the other skiffs, the second-tier add squads, the warp gate
# prefabs, the escort prefab, the monitors, the boss capture performance, the captain's announce
# sequence and action point, the kill volumes, the skiff entry and exit points, the dynamic and
# explosive objects and the squad groups: one run of the live capture does not show them change
# and what places them is not in the rows.

@activity_bundle(0x8a595800)
bool chasm_done = false
bool find_done = false
bool kill_done = false
trigger_volume tv_skiff01
player_trigger pt_skiff01 bind(tv_skiff01)
trigger_volume tv_skiff02
player_trigger pt_skiff02 bind(tv_skiff02)
trigger_volume tv_skiff03
player_trigger pt_skiff03 bind(tv_skiff03)
trigger_volume tv_spawn03
player_trigger pt_spawn03 bind(tv_spawn03)
squad sq_top_front01
squad cloud_bridge_squad
squad sq_top_side01
squad cloud_neck_squad
squad sq_top_anchor
squad sq_back_platform
squad cloud_bend_squad
squad sq_boss
squad cloud_end_squad
squad sq_servitor01
squad sq_servitor02
squad sq_boss_skiff01
squad sq_boss_skiff02
squad sq_boss_adds01
squad sq_boss_adds02
squad sq_shanks_top
squad sq_shanks_mid
squad cloud_mid_squad
squad sq_cap_reinf01
squad sq_captain
squad sq_cap_vandals
squad sq_shanks_btm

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

def begin_chasm():
    sc_chasm.wake()

script sc_chasm():
    place_squads([sq_top_front01, cloud_bridge_squad], [])
    place_squads([sq_top_side01, cloud_neck_squad], [])
    place_squads([sq_top_anchor], [])
    place_squads([sq_back_platform, cloud_bend_squad], [])
    chasm_done = true

def chasm_cleared():
    return chasm_done

def begin_find():
    sc_find.wake()

script sc_find():
    place_squads([sq_boss, cloud_end_squad], [])
    find_done = true

def find_cleared():
    return find_done

def begin_kill():
    sc_kill.wake()

script sc_kill():
    place_squads([sq_servitor01, sq_servitor02, sq_boss_skiff01, sq_boss_skiff02], [])
    sleep_until(squads_dead([sq_servitor01, sq_servitor02, sq_boss_skiff01, sq_boss_skiff02], []))
    place_squads([sq_boss_adds01, sq_boss_adds02], [])
    sleep_until(squads_dead([sq_boss_adds01, sq_boss_adds02], []))
    place_squads([sq_shanks_top], [])
    sleep_until(squads_dead([sq_shanks_top], []))
    place_squads([sq_shanks_mid, cloud_mid_squad], [])
    sleep_until(squads_dead([sq_shanks_mid, cloud_mid_squad], []))
    place_squads([sq_cap_reinf01], [])
    sleep_until(squads_dead([sq_cap_reinf01], []))
    place_squads([sq_captain, sq_cap_vandals], [])
    sleep_until(squads_dead([sq_captain, sq_cap_vandals], []))
    place_squads([sq_shanks_btm], [])
    sleep_until(squads_dead([sq_shanks_btm], []))
    sleep_until(squads_dead([sq_boss], []))
    kill_done = true

def kill_cleared():
    return kill_done

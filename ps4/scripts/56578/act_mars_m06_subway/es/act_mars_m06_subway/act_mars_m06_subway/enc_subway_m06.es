# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_mars_m06_subway\act_mars_m06_subway\enc_subway_m06.es
#
# The subway: the bundle enc_subway_m06 (slice set 176). Written: the squads one run of the live
# capture shows activate on the entry to 176, in that order (the wide platform's supports and
# cloud, the thin platform's supports, the first gate's supports, the second gate's supports, the
# squads of gates 3 to 5, the second wave of 3 and 5, the second support of 4, and the infinite
# support of 5), and the triggers (pt_entry, pt_tracks_slope_enter, pt_plat_thin_despawn,
# pt_warpgate1, pt_warpgate2, pt_warpgate3and4and5resident, pt_warpgate3and4and5, each behind a
# volume; the entry, slope, gate 1, gate 2 and gates 3 to 5 triggers start groups, read from the
# names, ours; the others are declared and not waited on). Not written: the warp gate prefabs
# (pf_warp_gate1 to 5 with their squads), the warp gate hop-on (ho_warpgate_invincible) and
# filter, the objectives' rows and the squad groups.

@activity_bundle("enc_subway_m06")
bool gates_done = false
bool clear_done = false
trigger_volume tv_entry
player_trigger pt_entry bind(tv_entry)
trigger_volume tv_tracks_slope_enter
player_trigger pt_tracks_slope_enter bind(tv_tracks_slope_enter)
trigger_volume tv_plat_thin_despawn
player_trigger pt_plat_thin_despawn bind(tv_plat_thin_despawn)
trigger_volume tv_warpgate1
player_trigger pt_warpgate1 bind(tv_warpgate1)
trigger_volume tv_warpgate2
player_trigger pt_warpgate2 bind(tv_warpgate2)
trigger_volume tv_warpgate3and4and5resident
player_trigger pt_warpgate3and4and5resident bind(tv_warpgate3and4and5resident)
trigger_volume tv_warpgate3and4and5
player_trigger pt_warpgate3and4and5 bind(tv_warpgate3and4and5)
squad sq_plat_wide_support1
squad sq_plat_wide_support2
squad sq_plat_wide_support3
squad sq_plat_wide_support4
squad sq_plat_wide_cloud
squad sq_plat_thin_support1
squad sq_plat_thin_support2
squad sq_warpgate1_support1
squad sq_warpgate1_support3
squad sq_warpgate1_support4
squad sq_warpgate2_support1
squad sq_warpgate2_support4
squad sq_warpgate2_support2
squad sq_warpgate2_support3
squad sq_warpgate3_support1
squad sq_warpgate4_major_anchor1
squad sq_warpgate4_support1
squad sq_warpgate5_support1
squad sq_warpgate3_support2
squad sq_warpgate5_support2
squad sq_warpgate4_support2
squad sq_warpgate5_support_infinite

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

def begin_gates():
    sc_gates.wake()

# The squads in the order one run of the live capture shows them activate; the triggers are read from the names (ours).
script sc_gates():
    sleep_until(pt_entry.is_triggered())
    place_squads([sq_plat_wide_support1, sq_plat_wide_support2, sq_plat_wide_support3, sq_plat_wide_support4, sq_plat_wide_cloud], [])
    sleep_until(pt_tracks_slope_enter.is_triggered())
    place_squads([sq_plat_thin_support1, sq_plat_thin_support2], [])
    sleep_until(pt_warpgate1.is_triggered())
    place_squads([sq_warpgate1_support1, sq_warpgate1_support3, sq_warpgate1_support4], [])
    sleep_until(pt_warpgate2.is_triggered())
    place_squads([sq_warpgate2_support1, sq_warpgate2_support4], [])
    place_squads([sq_warpgate2_support2, sq_warpgate2_support3], [])
    sleep_until(pt_warpgate3and4and5.is_triggered())
    place_squads([sq_warpgate3_support1, sq_warpgate4_major_anchor1, sq_warpgate4_support1, sq_warpgate5_support1], [])
    place_squads([sq_warpgate3_support2, sq_warpgate5_support2], [])
    place_squads([sq_warpgate4_support2], [])
    sleep_until(squads_dead([sq_plat_wide_support1, sq_plat_wide_support2, sq_plat_wide_support3, sq_plat_wide_support4, sq_plat_wide_cloud, sq_plat_thin_support1, sq_plat_thin_support2, sq_warpgate1_support1, sq_warpgate1_support3, sq_warpgate1_support4, sq_warpgate2_support1, sq_warpgate2_support4, sq_warpgate2_support2, sq_warpgate2_support3, sq_warpgate3_support1, sq_warpgate4_major_anchor1, sq_warpgate4_support1, sq_warpgate5_support1, sq_warpgate3_support2, sq_warpgate5_support2, sq_warpgate4_support2], []))
    gates_done = true

def gates_cleared():
    return gates_done

def begin_clear():
    sc_clear.wake()

script sc_clear():
    place_squads([sq_warpgate5_support_infinite], [])
    sleep_until(squads_dead([sq_warpgate5_support_infinite], []))
    clear_done = true

def clear_cleared():
    return clear_done

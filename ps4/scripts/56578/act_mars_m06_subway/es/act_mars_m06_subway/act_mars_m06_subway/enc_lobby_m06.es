# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_mars_m06_subway\act_mars_m06_subway\enc_lobby_m06.es
#
# The lobby: the bundle enc_lobby_m06 (slice set 96). Written: the south and north squads one run
# of the live capture shows activate on the entry to 96, in that order, and the seven triggers
# (pt_s_cloud_spawn, pt_s_mid_spawn, pt_s_back_spawn, pt_n_plat_spawn, pt_n_plat_entered,
# pt_n_pit_approach, pt_n_pit_mid, each behind a volume; the cloud, back, platform and
# pit-approach triggers start groups, read from the names, ours; the rest are declared and not
# waited on). Not written: the squads that never changed in that run (sq_s_cloud3 and its
# support), the clouds' members, the squad groups, the firing areas and the lobby objectives'
# encounter rows.

@activity_bundle("enc_lobby_m06")
trigger_volume tv_s_cloud_spawn
player_trigger pt_s_cloud_spawn bind(tv_s_cloud_spawn)
trigger_volume tv_s_mid_spawn
player_trigger pt_s_mid_spawn bind(tv_s_mid_spawn)
trigger_volume tv_s_back_spawn
player_trigger pt_s_back_spawn bind(tv_s_back_spawn)
trigger_volume tv_n_plat_spawn
player_trigger pt_n_plat_spawn bind(tv_n_plat_spawn)
trigger_volume tv_n_plat_entered
player_trigger pt_n_plat_entered bind(tv_n_plat_entered)
trigger_volume tv_n_pit_approach
player_trigger pt_n_pit_approach bind(tv_n_pit_approach)
trigger_volume tv_n_pit_mid
player_trigger pt_n_pit_mid bind(tv_n_pit_mid)
squad sq_s_cloud1_support1
squad sq_s_cloud2
squad sq_s_cloud2_support1
squad sq_n_plat_support1
squad sq_n_mezz_support1
squad sq_n_pit_turret
squad sq_n_cloud1
squad sq_n_cloud1_support1
squad sq_n_cloud1_support2
squad sq_n_cloud1_support3
squad sq_n_cloud2
squad sq_n_cloud2_support3
squad sq_n_cloud2_support4
squad sq_s_cloud1
squad sq_s_cloud2_support2
squad sq_s_back_support1
squad sq_s_back_support2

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

def begin_south():
    sc_south.wake()

# The squads in the order one run of the live capture shows them activate; the triggers are read from the names (ours).
script sc_south():
    sleep_until(pt_s_cloud_spawn.is_triggered())
    place_squads([sq_s_cloud1, sq_s_cloud2_support2], [])
    place_squads([sq_s_cloud1_support1], [])
    place_squads([sq_s_cloud2], [])
    place_squads([sq_s_cloud2_support1], [])
    sleep_until(pt_s_back_spawn.is_triggered())
    place_squads([sq_s_back_support1, sq_s_back_support2], [])

def begin_north():
    sc_north.wake()

script sc_north():
    sleep_until(pt_n_plat_spawn.is_triggered())
    place_squads([sq_n_plat_support1], [])
    place_squads([sq_n_mezz_support1], [])
    sleep_until(pt_n_pit_approach.is_triggered())
    place_squads([sq_n_pit_turret], [])
    place_squads([sq_n_cloud1, sq_n_cloud1_support1, sq_n_cloud1_support2, sq_n_cloud1_support3], [])
    place_squads([sq_n_cloud2, sq_n_cloud2_support3, sq_n_cloud2_support4], [])

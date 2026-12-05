# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_venus_m02_southern_tides\act_venus_m02_southern_tides\enc_southern_tides_m02.es
#
# Southern Tides: the encounter of phase01 and phase02, in the bundle enc_southern_tides_m02
# (slice set 168). Nine Fallen squads and two dropships (with pilots), eight Vex cloud squads
# (with pilots), and four waves of Vex (the fourth with a hydra). Authored from the row names; the
# order, and which squads belong to which objective, are ours (the rows say neither). Not written:
# the dynamic and explosive candy objects, the firing areas and their influencers, the squad
# groups (the rows list no children), the follow task (obj_southern_tides_m02__follow_vex_task),
# the bubble and drop monitors, the dropships' control-point sets and the kill volumes.

@activity_bundle("enc_southern_tides_m02")
bool secure_done = false
bool defend_done = false
trigger_volume tv_fallen_fallback01
player_trigger pt_fallen_fallback01 bind(tv_fallen_fallback01)
trigger_volume tv_fallen_fallback02
player_trigger pt_fallen_fallback02 bind(tv_fallen_fallback02)
squad sq_vexcloud_gate1
squad sq_vexcloud_gate2
squad sq_vexcloud_center
squad sq_vexcloud_dome1
squad sq_vexcloud_dome2
squad sq_vexcloud_square
squad sq_vexcloud_round
squad sq_vexcloud_ruins
squad sq_fallen01
squad sq_fallen02
squad sq_fallen03
squad sq_fallen04
squad sq_fallen_dropship1
squad sq_fallen05
squad sq_fallen06
squad sq_fallen07
squad sq_fallen08
squad sq_fallen09
squad sq_fallen_dropship2
squad sq_wave1_v1
squad sq_wave1_v2
squad sq_wave1_v3
squad sq_wave1_v4
squad sq_wave1_v5
squad sq_wave2_v1
squad sq_wave2_v2
squad sq_wave2_v3
squad sq_wave2_v4
squad sq_wave2_v5
squad sq_wave2_v6
squad sq_wave2_v7
squad sq_wave2_v8
squad sq_wave3_v1
squad sq_wave3_v2
squad sq_wave3_v3
squad sq_wave3_v4
squad sq_wave3_v5
squad sq_wave3_v6
squad sq_wave3_v7
squad sq_wave3_v8
squad sq_wave4_v1
squad sq_wave4_v2
squad sq_wave4_v3
squad sq_wave4_v4
squad sq_wave4_v5
squad sq_wave4_v6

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

def begin_follow():
    sc_follow.wake()

script sc_follow():
    place_squads([sq_vexcloud_gate1, sq_vexcloud_gate2, sq_vexcloud_center, sq_vexcloud_dome1, sq_vexcloud_dome2, sq_vexcloud_square, sq_vexcloud_round, sq_vexcloud_ruins], [])

def begin_secure():
    sc_secure.wake()

# The Fallen in three groups, the second and third once the party is at a fallback volume.
script sc_secure():
    fight([sq_fallen01, sq_fallen02, sq_fallen03, sq_fallen04, sq_fallen_dropship1], [])
    sleep_until(pt_fallen_fallback01.is_triggered())
    fight([sq_fallen05, sq_fallen06, sq_fallen07], [])
    sleep_until(pt_fallen_fallback02.is_triggered())
    fight([sq_fallen08, sq_fallen09, sq_fallen_dropship2], [])
    secure_done = true

def secured():
    return secure_done

def begin_defend():
    sc_defend.wake()

script sc_defend():
    fight([sq_wave1_v1, sq_wave1_v2, sq_wave1_v3, sq_wave1_v4, sq_wave1_v5], [])
    fight([sq_wave2_v1, sq_wave2_v2, sq_wave2_v3, sq_wave2_v4, sq_wave2_v5, sq_wave2_v6, sq_wave2_v7, sq_wave2_v8], [])
    fight([sq_wave3_v1, sq_wave3_v2, sq_wave3_v3, sq_wave3_v4, sq_wave3_v5, sq_wave3_v6, sq_wave3_v7, sq_wave3_v8], [])
    fight([sq_wave4_v1, sq_wave4_v2, sq_wave4_v3, sq_wave4_v4, sq_wave4_v5, sq_wave4_v6], [])
    defend_done = true

def defended():
    return defend_done

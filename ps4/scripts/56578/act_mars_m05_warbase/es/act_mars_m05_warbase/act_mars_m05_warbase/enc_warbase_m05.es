# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_mars_m05_warbase\act_mars_m05_warbase\enc_warbase_m05.es
#
# The warbase: the bundle enc_warbase_m05 (slice set 224). Written: the squads one run of the live
# capture shows activate, in that order (the bridge, the last line and the dropship; the last
# line's top squad and the second bridge squads; the two pre-boss squads; the boss intro, the
# boss, its reinforcement, the second dropship, the first boss wave, the first dropship and the
# second boss wave) and the triggers (pt_hardpoint, pt_bridge_spawn, pt_bridge_spawn_close,
# pt_preboss, pt_boss, pt_bridge_approach, pt_legionary_sq2, pt_phalanx_trench, each behind a
# volume; the others are declared and not waited on; pt_bubble has no volume of its own name in
# this bundle and is not written). Which trigger starts which group is read from the names (ours).
# Not written: the invulnerability hop-on (ho_ultra_invuln), the squads that never changed in that
# run, the key prefab's objects, the boss arena volume, the squad groups, the control points and
# the sequences.

@activity_bundle("enc_warbase_m05")
bool bridge_done = false
bool boss_done = false
trigger_volume tv_hardpoint
player_trigger pt_hardpoint bind(tv_hardpoint)
trigger_volume tv_bridge_spawn
player_trigger pt_bridge_spawn bind(tv_bridge_spawn)
trigger_volume tv_bridge_spawn_close
player_trigger pt_bridge_spawn_close bind(tv_bridge_spawn_close)
trigger_volume tv_preboss
player_trigger pt_preboss bind(tv_preboss)
trigger_volume tv_boss
player_trigger pt_boss bind(tv_boss)
trigger_volume tv_bridge_approach
player_trigger pt_bridge_approach bind(tv_bridge_approach)
trigger_volume tv_legionary_sq2
player_trigger pt_legionary_sq2 bind(tv_legionary_sq2)
trigger_volume tv_phalanx_trench
player_trigger pt_phalanx_trench bind(tv_phalanx_trench)
squad sq_bridge_a_a
squad sq_bridge_b_a
squad sq_lastline
squad sq_dropship
squad sq_lastline_top_a
squad sq_bridge_a_b
squad sq_bridge_b_b
squad sq_bridge_b_c
squad sq_preboss1
squad sq_preboss2
squad sq_boss_intro
squad sq_boss
squad sq_boss_reinforce
squad sq_dropship_c2
squad sq_boss_wave_a
squad sq_dropship_c1
squad sq_boss_wave_b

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

def begin_bridge():
    sc_bridge_approach.wake()

# The squads in the order one run of the live capture shows them activate; the triggers are read from the names (ours).
script sc_bridge_approach():
    sleep_until(pt_bridge_spawn.is_triggered())
    place_squads([sq_bridge_a_a, sq_bridge_b_a, sq_lastline, sq_dropship], [])
    sleep_until(pt_bridge_approach.is_triggered())
    place_squads([sq_lastline_top_a], [])
    place_squads([sq_bridge_a_b], [])
    place_squads([sq_bridge_b_b], [])
    place_squads([sq_bridge_b_c], [])
    sleep_until(squads_dead([sq_bridge_a_a, sq_bridge_b_a, sq_lastline, sq_dropship, sq_lastline_top_a, sq_bridge_a_b, sq_bridge_b_b, sq_bridge_b_c], []))
    bridge_done = true

def bridge_cleared():
    return bridge_done

def begin_boss():
    sc_boss.wake()

script sc_boss():
    sleep_until(pt_preboss.is_triggered())
    place_squads([sq_preboss1, sq_preboss2], [])
    sleep_until(pt_boss.is_triggered())
    place_squads([sq_boss_intro], [])
    place_squads([sq_boss], [])
    place_squads([sq_boss_reinforce], [])
    place_squads([sq_dropship_c2], [])
    place_squads([sq_boss_wave_a], [])
    place_squads([sq_dropship_c1], [])
    place_squads([sq_boss_wave_b], [])
    sleep_until(squads_dead([sq_boss], []))
    boss_done = true

def boss_cleared():
    return boss_done

# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_mars_m01_valley\act_mars_m01_valley\enc_checkpoint_m01.es
#
# The Cabal checkpoint: the bundle enc_checkpoint_m01 (slice set 24). Written: the road, overlook
# and bunker squads in the order one run of the live capture shows them activate, behind pt_road,
# pt_front and pt_bunker (read from the names, ours); the boss part (the dropship, three
# phalanxes, three psions, the boss and two legionaries, in that order); and the console
# placement. Not written: the boss's member, the ghost cage, the dynamic objects, the squad
# groups, the firing areas, the sequence, the nav point and the location.

@activity_bundle("enc_checkpoint_m01")
bool boss_done = false
object o_checkpoint_ghost_cage
trigger_volume tv_road
player_trigger pt_road bind(tv_road)
trigger_volume tv_front
player_trigger pt_front bind(tv_front)
trigger_volume tv_bunker
player_trigger pt_bunker bind(tv_bunker)
squad sq_road_front_legionary
squad sq_road_front_phalanx
squad sq_road_overlook_legionary
squad sq_road_overlook_phalanx
squad sq_bunker_legionary_a
squad sq_bunker_legionary_b
squad sq_bunker_legionary_c
squad sq_bunker_legionary_d
squad sq_bunker_phalanx
squad sq_dropship_boss
squad sq_boss_phalanx_a
squad sq_boss_phalanx_b
squad sq_boss_phalanx_c
squad sq_boss_psion_a
squad sq_boss_psion_b
squad sq_boss_psion_c
squad sq_boss
squad sq_boss_legionary_a
squad sq_boss_legionary_b
act_mars_m01_valley_interact sp_placement_console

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

def begin_road():
    sc_checkpoint_road.wake()

# The groups in the order one run of the live capture shows them activate; the triggers are read from the names (ours).
script sc_checkpoint_road():
    sleep_until(pt_road.is_triggered())
    place_squads([sq_road_front_legionary, sq_road_front_phalanx], [])
    sleep_until(pt_front.is_triggered())
    place_squads([sq_road_overlook_legionary, sq_road_overlook_phalanx], [])
    sleep_until(pt_bunker.is_triggered())
    place_squads([sq_bunker_legionary_a, sq_bunker_legionary_b], [])
    place_squads([sq_bunker_legionary_c, sq_bunker_legionary_d], [])
    place_squads([sq_bunker_phalanx], [])

def arm_console():
    sp_placement_console.arm()

def console_used():
    return sp_placement_console.used()

def begin_boss():
    sc_ghost_cage.wake()
    sc_boss.wake()

# the Ghost's cage (ours: after the console is used; the reference times it from startup): created 11 s after the console is used, device position 1 4 s after that (the 56578 reference script's timing; the reference
# then waits for the cage to be destroyed, which nothing here does)
script sc_ghost_cage():
    sleep(11)
    o_checkpoint_ghost_cage.create()
    sleep(4)
    o_checkpoint_ghost_cage.set_device_position(1)

script sc_boss():
    place_squads([sq_dropship_boss], [])
    place_squads([sq_boss_phalanx_a, sq_boss_phalanx_b, sq_boss_phalanx_c], [])
    place_squads([sq_boss_psion_a, sq_boss_psion_b, sq_boss_psion_c], [])
    place_squads([sq_boss], [])
    place_squads([sq_boss_legionary_a, sq_boss_legionary_b], [])
    sleep_until(squads_dead([sq_boss], []))
    boss_done = true

def boss_cleared():
    return boss_done

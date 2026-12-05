# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_dolphin_dlc03\strike_dolphin_dlc03\enc_dolphin_array_dlc03.es
#
# The array: the encounter of phase03_trans, in the bundle enc_dolphin_array_dlc03 (slice set 0).
# Two Fallen overwatch squads, two Hive brawl squads and the Hive interior, spawned at the spawn
# volume (pt_spawn_enemies). Authored from the row names; the order is ours. Not written: the AI
# objective (obj_all).

@activity_bundle("enc_dolphin_array_dlc03")
bool array_done = false
trigger_volume tv_spawn_enemies
player_trigger pt_spawn_enemies bind(tv_spawn_enemies)
squad sq_fallen_overwatch
squad sq_fallen_overwatch_1
squad sq_hive_brawl
squad sq_hive_brawl_1
squad sq_hive_interior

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

def begin_array():
    sc_array.wake()

script sc_array():
    sleep_until(pt_spawn_enemies.is_triggered())
    fight([sq_fallen_overwatch, sq_fallen_overwatch_1, sq_hive_brawl, sq_hive_brawl_1, sq_hive_interior], [])
    array_done = true

def array_cleared():
    return array_done

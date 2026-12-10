# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_word\mission_word\bundle_d1b72768.es
#
# The key: the bundle 0xd1b72768 (slice set 136; no name found for it). Written: the squads of the
# tanker (five snipers and three hive squads), the underdock (three hive and six fallen squads),
# the key miniboss and his posse, and the trigger pt_on_dock with its volume (the underdock squads
# wait for it, inferred from the names). The order is ours. Not written: the seraph turret prefab,
# the siva tendrils, the three enemy objectives, the key loot, the miniboss's location and action
# point, the teleport sequence, the triggers pt_tanker_to_foundry and pt_siva_nearby, the squad
# groups, the firing areas and influencer sets: nothing says what places them.

@activity_bundle(0xd1b72768)
bool tanker_done = false
bool underdock_done = false
bool miniboss_done = false
trigger_volume tv_on_dock
player_trigger pt_on_dock bind(tv_on_dock)
static_array<squad, 5> sq_tanker_sniper
static_array<squad, 3> sq_tanker_hive
static_array<squad, 3> sq_underdock_hive
static_array<squad, 6> sq_underdock_fallen
squad sq_key_boss_posse
squad sq_key_miniboss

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

def begin_tanker():
    sc_tanker.wake()

script sc_tanker():
    place_squads([], [sq_tanker_sniper])
    sleep_until(squads_dead([], [sq_tanker_sniper]))
    place_squads([], [sq_tanker_hive])
    sleep_until(squads_dead([], [sq_tanker_hive]))
    tanker_done = true

def tanker_cleared():
    return tanker_done

def begin_underdock():
    sc_underdock.wake()

script sc_underdock():
    sleep_until(pt_on_dock.is_triggered())
    place_squads([], [sq_underdock_hive])
    sleep_until(squads_dead([], [sq_underdock_hive]))
    place_squads([], [sq_underdock_fallen])
    sleep_until(squads_dead([], [sq_underdock_fallen]))
    underdock_done = true

def underdock_cleared():
    return underdock_done

def begin_miniboss():
    sc_miniboss.wake()

script sc_miniboss():
    place_squads([sq_key_boss_posse], [])
    sleep_until(squads_dead([sq_key_boss_posse], []))
    place_squads([sq_key_miniboss], [])
    sleep_until(squads_dead([sq_key_miniboss], []))
    miniboss_done = true

def miniboss_cleared():
    return miniboss_done

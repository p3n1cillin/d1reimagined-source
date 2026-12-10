# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_word\mission_word\bundle_ead3eaca.es
#
# The dock: the bundle 0xead3eaca (slice set 136; no name found for it). Written: the squads (17
# fallen, eight snipers and the two dropships), the five lock objects (o_lock) and the three dock
# triggers with their volumes (pt_near_dock, pt_mid_dock and pt_back_dock; the groups wait for
# them in the order of their names, inferred). The order is ours. Not written: the seraph turret
# prefab, the ghost test object and device, the dock objective, the four dropship paths, the squad
# groups, the firing areas and influencer sets: nothing says what places them.

@activity_bundle(0xead3eaca)
bool dock_done = false
trigger_volume tv_near_dock
player_trigger pt_near_dock bind(tv_near_dock)
trigger_volume tv_mid_dock
player_trigger pt_mid_dock bind(tv_mid_dock)
trigger_volume tv_back_dock
player_trigger pt_back_dock bind(tv_back_dock)
static_array<object, 5> o_lock
static_array<squad, 17> sq_dock_fallen
static_array<squad, 8> sq_dock_snipers
squad sq_dropship_front
squad sq_dropship_back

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

def begin_dock():
    sc_dock.wake()

script sc_dock():
    sleep_until(pt_near_dock.is_triggered())
    place_squads([], [sq_dock_fallen])
    sleep_until(squads_dead([], [sq_dock_fallen]))
    sleep_until(pt_mid_dock.is_triggered())
    place_squads([sq_dropship_front], [sq_dock_snipers])
    sleep_until(squads_dead([sq_dropship_front], [sq_dock_snipers]))
    sleep_until(pt_back_dock.is_triggered())
    place_squads([sq_dropship_back], [])
    sleep_until(squads_dead([sq_dropship_back], []))
    dock_done = true

def dock_cleared():
    return dock_done

def arm_locks():
    for o in o_lock:
        o.create()

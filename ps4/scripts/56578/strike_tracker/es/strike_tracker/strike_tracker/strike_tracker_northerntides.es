# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_tracker\strike_tracker\strike_tracker_northerntides.es
#
# The Northern Tides: the encounter of fallen_northerntides_phase, in the bundle
# strike_tracker_northerntides (slice set 104). The Vex near, mid, far and on the hill with their
# sniper, the cyclopes (one at the crush turret), the Taken in ten squads, three skiffs and four
# step drops, the spider tank and the cave's captain and dregs, with the gate, step, enter and
# cave volumes. Authored from the row names; the order, and which squads come at which volume, are
# ours (the rows say neither). Not written: the seven intro skiffs' flight, the Blight prefabs
# (their Taken, polyps and tendril clouds), the Vex clouds and the warpgate, the carry prefab, the
# four turrets, the ammo drops, the firing areas and squad groups (the rows list no children), the
# boss pillar and the monitor of the shenanigans.

@activity_bundle("strike_tracker_northerntides")
bool approach_done = false
trigger_volume tv_trigger_lower_steps
player_trigger pt_trigger_lower_steps bind(tv_trigger_lower_steps)
trigger_volume tv_trigger_upper_steps
player_trigger pt_trigger_upper_steps bind(tv_trigger_upper_steps)
trigger_volume tv_cave_approach
player_trigger pt_cave_approach bind(tv_cave_approach)
trigger_volume tv_gate
player_trigger pt_gate bind(tv_gate)
squad_member sq_spider__tank
squad_member sq_cave_captain__captain
static_array<squad, 2> sq_vex_near
squad sq_vex_mid
static_array<squad, 3> sq_vex_far
static_array<squad, 2> sq_vex_hill
squad sq_vex_sniper
static_array<squad, 2> sq_cyclops
squad sq_cyclops_crush
static_array<squad, 10> sq_taken
static_array<squad, 4> sq_steps_drop
squad sq_skiff_trench
squad sq_skiff_steps
squad sq_skiff_tank
squad sq_spider
squad sq_cave_captain
squad sq_cave_dreg0
squad sq_cave_dreg1
squad sq_cave_dreg2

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

def begin_approach():
    sc_approach.wake()

# The Vex first; the cyclopes when the party reaches the lower steps; the Taken,
# the step drops and the skiffs at the upper steps; the spider tank and the cave
# at the cave approach.
script sc_approach():
    fight([sq_vex_mid, sq_vex_sniper], [sq_vex_near, sq_vex_far, sq_vex_hill])
    sleep_until(pt_trigger_lower_steps.is_triggered())
    fight([sq_cyclops_crush], [sq_cyclops])
    sleep_until(pt_trigger_upper_steps.is_triggered())
    fight([sq_skiff_trench, sq_skiff_steps, sq_skiff_tank], [sq_taken, sq_steps_drop])
    sleep_until(pt_cave_approach.is_triggered())
    place_squads([sq_spider, sq_cave_captain, sq_cave_dreg0, sq_cave_dreg1, sq_cave_dreg2], [])
    wait_fall(sq_spider__tank)
    wait_fall(sq_cave_captain__captain)
    sleep_until(squads_dead([sq_spider, sq_cave_captain, sq_cave_dreg0, sq_cave_dreg1, sq_cave_dreg2], []))
    approach_done = true

def approach_cleared():
    return approach_done

def at_gate():
    return pt_gate.is_triggered()

# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_deja\mission_deja\bundle_72133705.es
#
# The selection: the bundle 0x72133705 (slice set 80; no name found for it). Written: the squads
# one run of the live capture shows change, in that order: ambient squads 0, 1, 2 and 3, 4, 5; the
# boss squad with the ambient reinforcement squads 0 to 2; boss thrall squad 0; boss thrall squad
# 1 with the boss anchors 0 to 3; Oryx's squad; the Taken boss squad, the rear squads, the chaser
# squads and the forward squads A, B and C. Not written: the boss door, Taken fx, blight and
# crystal objects, the invulnerability hop-on and filter, the blight and closet spawners, the
# performances, the boss, forward and rear-advance triggers and volumes, the objective rows and
# the squad groups: one run of the live capture does not show them change and what places them is
# not in the rows.

@activity_bundle(0x72133705)
bool ambient_done = false
bool boss_done = false
bool escape_done = false
static_array<squad, 6> ambient_squads
static_array<squad, 3> ambient_reinforcement_squads
static_array<squad, 2> boss_thrall_squads
static_array<squad, 4> boss_anchor_squads
static_array<squad, 2> ambush_rear_squads
static_array<squad, 4> ambush_chaser_squads
static_array<squad, 3> ambush_forward_a_squads
static_array<squad, 4> ambush_forward_b_squads
static_array<squad, 4> ambush_forward_c_squads
squad boss_squad
squad oryx_squad
squad taken_boss_squad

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

def begin_ambient():
    sc_ambient.wake()

script sc_ambient():
    place_squads([ambient_squads[0]], [])
    place_squads([ambient_squads[1]], [])
    place_squads([ambient_squads[2], ambient_squads[3]], [])
    place_squads([ambient_squads[4]], [])
    place_squads([ambient_squads[5]], [])
    ambient_done = true

def ambient_cleared():
    return ambient_done

def begin_boss():
    sc_boss.wake()

script sc_boss():
    place_squads([boss_squad, ambient_reinforcement_squads[0], ambient_reinforcement_squads[1], ambient_reinforcement_squads[2]], [])
    place_squads([boss_thrall_squads[0]], [])
    place_squads([boss_thrall_squads[1], boss_anchor_squads[0], boss_anchor_squads[1], boss_anchor_squads[2], boss_anchor_squads[3]], [])
    place_squads([oryx_squad], [])
    sleep_until(squads_dead([boss_squad], []))
    boss_done = true

def boss_cleared():
    return boss_done

def begin_escape():
    sc_escape.wake()

script sc_escape():
    place_squads([taken_boss_squad], [])
    place_squads([ambush_rear_squads[0], ambush_rear_squads[1]], [])
    place_squads([ambush_chaser_squads[0], ambush_chaser_squads[1], ambush_chaser_squads[2], ambush_chaser_squads[3]], [])
    place_squads([ambush_forward_a_squads[0], ambush_forward_a_squads[1], ambush_forward_a_squads[2], ambush_forward_b_squads[0], ambush_forward_b_squads[1], ambush_forward_b_squads[2], ambush_forward_b_squads[3], ambush_forward_c_squads[0], ambush_forward_c_squads[1], ambush_forward_c_squads[2], ambush_forward_c_squads[3]], [])
    escape_done = true

def escape_cleared():
    return escape_done

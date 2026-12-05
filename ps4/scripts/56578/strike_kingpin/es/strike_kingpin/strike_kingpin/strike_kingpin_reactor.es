# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_kingpin\strike_kingpin\strike_kingpin_reactor.es
#
# The reactor: the encounter of outer_reactor and boss_reactor, in the bundle
# strike_kingpin_reactor (group id 0x41a5545b, slice set 72, region reactor). The outer beasts
# and rings at the bubble volume (pt_enter_bubble) and the trolls after them (the goop trigger
# pt_outer_goop has no volume row and is not used), the worshipers, the boss's skivers and the
# boss (sq_kingpin_boss, with its knight actor). Authored from the row names (the bundle's
# objectives are obj_reactor and the miasma prefab's obj_blights); which squads belong to the
# destroy-the-blight objective and which to the boss is ours. Not written: the miasma prefab
# (about a hundred rows: its squads, its blight floors, fences and status volumes), the initial
# and outer blight prefabs, the six capacitor monitors and volumes, the encounter starter, the
# ammo crates, the kill volumes and the Taken effect object.

@activity_bundle("strike_kingpin_reactor")
bool outer_done = false
bool blight_done = false
bool boss_done = false
squad sq_kingpin_boss
squad_member sq_kingpin_boss__knight
squad sq_boss_skivers
static_array<squad, 3> sq_outer_beast
static_array<squad, 3> sq_outer_ring
static_array<squad, 6> sq_outer_troll
squad sq_worshipers
trigger_volume tv_enter_bubble
player_trigger pt_enter_bubble bind(tv_enter_bubble)

def place_group(squads):
    for sq in squads:
        sq.place()

def group_dead(squads):
    for sq in squads:
        if sq.alive_count() > 0:
            return false
    return true

# Place a group and wait for it to be dead.
def fight(squads):
    place_group(squads)
    sleep_until(group_dead(squads))

# A boss killed before it is seen standing must not hang the phase: wait
# briefly for it to stand, then for it to fall.
def wait_fall(boss):
    sleep_until_timeout(boss.is_alive(), 30)  # open value: ours
    sleep_until(not boss.is_alive())

def begin_outer():
    sc_outer.wake()

script sc_outer():
    sleep_until(pt_enter_bubble.is_triggered())
    fight([sq_outer_beast[0], sq_outer_beast[1], sq_outer_beast[2]])
    fight([sq_outer_ring[0], sq_outer_ring[1], sq_outer_ring[2]])
    fight([sq_outer_troll[0], sq_outer_troll[1], sq_outer_troll[2], sq_outer_troll[3], sq_outer_troll[4], sq_outer_troll[5]])
    outer_done = true

def outer_cleared():
    return outer_done

def begin_blight():
    sc_blight.wake()

script sc_blight():
    fight([sq_worshipers])
    blight_done = true

def blight_cleared():
    return blight_done

def begin_boss():
    sc_boss.wake()

script sc_boss():
    fight([sq_boss_skivers])
    place_group([sq_kingpin_boss])
    wait_fall(sq_kingpin_boss__knight)
    boss_done = true

def boss_dead():
    return boss_done

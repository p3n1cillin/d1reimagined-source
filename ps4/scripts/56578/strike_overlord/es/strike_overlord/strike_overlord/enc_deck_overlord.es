# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_overlord\strike_overlord\enc_deck_overlord.es
#
# The deck: the encounter of deck_goto, in the bundle whose group id is 0xce021118 (slice set
# 88, region deck; its name was not found, so the file name is ours). The performance squads,
# the guards, the fodder and the rush at the lockdown volume (pt_lockdown). The Taken variants
# (names ending in _taken) and the Taken turrets are not placed. Authored from the row names
# (the bundle's objectives are obj_deck_performance and obj_deck_battle, in this order); the
# order of the squads is ours. Not written: the retreat and hull volumes (pt_retreat01,
# pt_retreat02, pt_enter_hull, pt_enter_crux), the mines, the dynamic objects, the racial loot
# and the ammo crates.

@activity_bundle(0xCE021118)
bool deck_done = false
squad sq_performance01
squad sq_performance02
squad sq_performance03
squad sq_anchor
squad sq_named_centurion
squad sq_guard01
squad sq_guard02
squad sq_fodder01
squad sq_fodder02
squad sq_rabbit
squad sq_rush
squad sq_named_wizard
trigger_volume tv_lockdown
player_trigger pt_lockdown bind(tv_lockdown)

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

def begin_deck():
    sc_deck.wake()

script sc_deck():
    fight([sq_performance01, sq_performance02, sq_performance03])
    fight([sq_anchor, sq_named_centurion, sq_guard01, sq_guard02])
    fight([sq_fodder01, sq_fodder02, sq_rabbit, sq_named_wizard])
    sleep_until(pt_lockdown.is_triggered())
    fight([sq_rush])
    deck_done = true

def deck_cleared():
    return deck_done

# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_topknot\mission_topknot\bundle_9caeadd0.es
#
# The tower: the bundle 0x9caeadd0 (slice set 136; no name found for it). Written: the squads one
# run of the live capture shows change after the party enters slice 136, in that order (the first
# three door minions, then the sixth and seventh, the first door anchor, the fourth and fifth door
# minions; the visage; the gladiator and the ogre; then the first arena anchor, the first arena
# minion and the fourth arena anchor). The split into the door steps, the visage and the henchmen
# steps is ours. Not written: the other door and arena squads, the portal blight, the lure, the
# immune hop-ons and filters, the performances, the monitors, the triggers and the objectives: one
# run of the live capture does not show them change and what places them is not in the rows.

@activity_bundle(0x9caeadd0)
bool door_done = false
bool henchmen_done = false
squad door_minion1_squad
squad door_minion2_squad
squad door_minion3_squad
squad door_minion6_squad
squad door_minion7_squad
squad door_anchor1_squad
squad door_minion4_squad
squad door_minion5_squad
squad visage_squad
squad gladiator_squad
squad ogre_squad
squad arena_anchor1_squad
squad arena_minion1_squad
squad arena_anchor4_squad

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

def begin_door():
    sc_door.wake()

# The door squads in the four steps one run of the live capture shows them change; the placement and the wait between steps are ours, the order is capture.
script sc_door():
    place_squads([door_minion1_squad, door_minion2_squad, door_minion3_squad], [])
    sleep_until(squads_dead([door_minion1_squad, door_minion2_squad, door_minion3_squad], []))
    place_squads([door_minion6_squad, door_minion7_squad], [])
    sleep_until(squads_dead([door_minion6_squad, door_minion7_squad], []))
    place_squads([door_anchor1_squad], [])
    sleep_until(squads_dead([door_anchor1_squad], []))
    place_squads([door_minion4_squad, door_minion5_squad], [])
    sleep_until(squads_dead([door_minion4_squad, door_minion5_squad], []))
    door_done = true

def door_cleared():
    return door_done

def place_visage():
    place_squads([visage_squad], [])

def begin_henchmen():
    sc_henchmen.wake()

# The henchmen and arena squads in the order that run shows them change; the placement and the wait between steps are ours, the order is capture.
script sc_henchmen():
    place_squads([gladiator_squad, ogre_squad], [])
    sleep_until(squads_dead([gladiator_squad, ogre_squad], []))
    place_squads([arena_anchor1_squad], [])
    sleep_until(squads_dead([arena_anchor1_squad], []))
    place_squads([arena_minion1_squad], [])
    sleep_until(squads_dead([arena_minion1_squad], []))
    place_squads([arena_anchor4_squad], [])
    sleep_until(squads_dead([arena_anchor4_squad], []))
    henchmen_done = true

def henchmen_cleared():
    return henchmen_done

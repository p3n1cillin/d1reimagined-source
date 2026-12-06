# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_mutt\mission_mutt\bundle_5ea85051.es
#
# The ship: the bundle 0x5ea85051 (slice set 136; no name found for it). Written: its 16 squads
# (the exterior ground, sniper, ship infantry and anchor squads; the halls' two squads; the
# engines' front, mid, anchor, shank, crawler and swinger squads), in three steps by the names,
# and its two tanker objects (mutt_tanker_destroy_object[0] and [1]). Not written: the ship doors,
# the terminals' holder, carry, receptacle and interact objects, the cable object, the three
# triggers and the three objectives: nothing says what places them.

@activity_bundle(0x5ea85051)
bool ship_done = false
static_array<object, 2> mutt_tanker_destroy_object
squad exterior_ground_inf01_squad
squad exterior_ground_inf02_squad
squad exterior_ship_sniper01_squad
squad exterior_ship_inf01_squad
squad exterior_ship_anchor01_squad
squad halls_fallen_inf01_squad
squad halls_fallen_inf02_squad
squad engines_fallen_front01_squad
squad engines_fallen_mid01_squad
squad engines_fallen_mid02_squad
squad engines_fallen_anchor01_squad
squad engines_fallen_anchor02_squad
squad engines_fallen_shanks_left_squad
squad engines_fallen_crawler1_squad
squad engines_fallen_crawler2_squad
squad engines_fallen_swinger1_squad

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

def begin_ship():
    sc_ship.wake()

script sc_ship():
    for o in mutt_tanker_destroy_object:
        o.create()
    place_squads([exterior_ground_inf01_squad, exterior_ground_inf02_squad, exterior_ship_sniper01_squad, exterior_ship_inf01_squad, exterior_ship_anchor01_squad], [])
    sleep_until(squads_dead([exterior_ground_inf01_squad, exterior_ground_inf02_squad, exterior_ship_sniper01_squad, exterior_ship_inf01_squad, exterior_ship_anchor01_squad], []))
    place_squads([halls_fallen_inf01_squad, halls_fallen_inf02_squad], [])
    sleep_until(squads_dead([halls_fallen_inf01_squad, halls_fallen_inf02_squad], []))
    place_squads([engines_fallen_front01_squad, engines_fallen_mid01_squad, engines_fallen_mid02_squad, engines_fallen_anchor01_squad, engines_fallen_anchor02_squad, engines_fallen_shanks_left_squad, engines_fallen_crawler1_squad, engines_fallen_crawler2_squad, engines_fallen_swinger1_squad], [])
    sleep_until(squads_dead([engines_fallen_front01_squad, engines_fallen_mid01_squad, engines_fallen_mid02_squad, engines_fallen_anchor01_squad, engines_fallen_anchor02_squad, engines_fallen_shanks_left_squad, engines_fallen_crawler1_squad, engines_fallen_crawler2_squad, engines_fallen_swinger1_squad], []))
    ship_done = true

def ship_cleared():
    return ship_done

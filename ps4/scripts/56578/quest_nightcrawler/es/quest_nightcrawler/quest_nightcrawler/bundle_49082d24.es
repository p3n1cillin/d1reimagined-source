# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\quest_nightcrawler\quest_nightcrawler\bundle_49082d24.es
#
# The deck and the captain's chamber: the bundle 0x49082d24 (slice set 40; no name found for it).
# Written: the squads (the captain's, the two dreg squads, the deck squads left, right, high left,
# high right, high mid and mid, the three captain squads, the chamber squad, the ultra and its add
# and the skiff), the two dropship prefabs (sp_drop_a and sp_drop_b: each one squad and its
# dropship) and the skiff's monitor with its volume (the skiff waits on it, inferred from the
# names). The order, and that the deck comes before the captain's chamber, are ours. Not written:
# the main objective, the prefabs' objectives, monitors, volumes and paths, the skiff's control
# point, the squad groups, the firing areas and influencer sets: nothing says what places them.

@activity_bundle(0x49082d24)
bool deck_done = false
bool captain_done = false
static_array<squad, 2> dreg_squads
squad sq_left
squad sq_right
squad sq_hi_left
squad sq_hi_right
squad sq_hi_mid
squad sq_mid
squad sq_skiff_a
squad sq_chamber_int_a
squad sq_cap_a
squad sq_cap_b
squad sq_cap_c
squad sq_ultra
squad sq_ultra_add
squad captain_squad
quest_nightcrawler_prefab1_ship sp_drop_a
quest_nightcrawler_prefab1_ship sp_drop_b
trigger_volume tv_skiff
player_monitor pm_skiff bind(tv_skiff)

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

def begin_deck():
    sc_deck.wake()

script sc_deck():
    place_squads([sq_left, sq_right], [dreg_squads])
    sleep_until(squads_dead([sq_left, sq_right], [dreg_squads]))
    place_squads([sq_hi_left, sq_hi_right, sq_hi_mid], [])
    sleep_until(squads_dead([sq_hi_left, sq_hi_right, sq_hi_mid], []))
    place_squads([sq_mid], [])
    sleep_until(squads_dead([sq_mid], []))
    sp_drop_a.place_all()
    sleep_until(sp_drop_a.dead())
    sp_drop_b.place_all()
    sleep_until(sp_drop_b.dead())
    sleep_until(pm_skiff.test_any_inside())
    place_squads([sq_skiff_a], [])
    sleep_until(squads_dead([sq_skiff_a], []))
    deck_done = true

def deck_cleared():
    return deck_done

def begin_captain():
    sc_captain.wake()

script sc_captain():
    place_squads([sq_chamber_int_a], [])
    sleep_until(squads_dead([sq_chamber_int_a], []))
    place_squads([sq_cap_a, sq_cap_b, sq_cap_c], [])
    sleep_until(squads_dead([sq_cap_a, sq_cap_b, sq_cap_c], []))
    place_squads([sq_ultra, sq_ultra_add], [])
    sleep_until(squads_dead([sq_ultra, sq_ultra_add], []))
    place_squads([captain_squad], [])
    sleep_until(squads_dead([captain_squad], []))
    captain_done = true

def captain_cleared():
    return captain_done

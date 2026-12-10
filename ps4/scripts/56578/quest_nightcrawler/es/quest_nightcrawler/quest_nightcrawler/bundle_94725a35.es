# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\quest_nightcrawler\quest_nightcrawler\bundle_94725a35.es
#
# The wormway: the bundle 0x94725a35 (slice set 112; no name found for it). Written: the ten
# squads (the left, right and mid squads and the two wizards) and the two dropship prefabs
# (sp_drop_a and sp_drop_b: each one squad and its dropship). The order is ours (inferred from the
# names: the left and right squads first, the mid squads and the wizards next, the dropships
# last). Not written: the door object, the prefabs' objectives, monitors, volumes and paths, the
# enemy objective, the squad groups, the firing areas and influencer sets: nothing says what
# places them.

@activity_bundle(0x94725a35)
bool front_done = false
bool rest_done = false
squad sq_left_1_a
squad sq_right_1_a
squad sq_left_1_b
squad sq_right_1_b
squad sq_mid_l_1_a
squad sq_mid_r_1_a
squad sq_mid_l_2_a
squad sq_mid_r_2_a
squad sq_wiz_l
squad sq_wiz_r
quest_nightcrawler_prefab1_ship sp_drop_a
quest_nightcrawler_prefab1_ship sp_drop_b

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

def begin_front():
    sc_front.wake()

script sc_front():
    place_squads([sq_left_1_a, sq_right_1_a], [])
    sleep_until(squads_dead([sq_left_1_a, sq_right_1_a], []))
    place_squads([sq_left_1_b, sq_right_1_b], [])
    sleep_until(squads_dead([sq_left_1_b, sq_right_1_b], []))
    front_done = true

def front_cleared():
    return front_done

def begin_rest():
    sc_rest.wake()

script sc_rest():
    place_squads([sq_mid_l_1_a, sq_mid_r_1_a], [])
    sleep_until(squads_dead([sq_mid_l_1_a, sq_mid_r_1_a], []))
    place_squads([sq_mid_l_2_a, sq_mid_r_2_a], [])
    sleep_until(squads_dead([sq_mid_l_2_a, sq_mid_r_2_a], []))
    place_squads([sq_wiz_l, sq_wiz_r], [])
    sleep_until(squads_dead([sq_wiz_l, sq_wiz_r], []))
    sp_drop_a.place_all()
    sleep_until(sp_drop_a.dead())
    sp_drop_b.place_all()
    sleep_until(sp_drop_b.dead())
    rest_done = true

def rest_cleared():
    return rest_done

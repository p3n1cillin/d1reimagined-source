# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\quest_rock\quest_rock\bundle_7e4ce41d.es
#
# The engineering: the bundle 0x7e4ce41d (slice set 56; no name found for it). Written: the eight
# squads (the antenna's three, the upstairs three and the two that leave), the antenna and its
# light and the antenna's interaction (pf_placement_find_antenna, an object with an interactable),
# and the two spawn triggers with their volumes. The groups, their order and which trigger each
# waits for (the one of its own name) are ours (inferred from the names). Not written: the
# engineering door and its monitor, the leaving despawn trigger, the enemy objective
# (obj_engineering_main), the goblin actor row, the squad members, the 15 dynamic and five
# explosive objects, the cover point set, the firing areas and influencer sets: nothing says what
# places them.

@activity_bundle(0x7e4ce41d)
bool antenna_done = false
bool upstairs_done = false
bool leaving_done = false
trigger_volume tv_eng_upstairs_spawn
player_trigger pt_eng_upstairs_spawn bind(tv_eng_upstairs_spawn)
trigger_volume tv_eng_leaving_spawn
player_trigger pt_eng_leaving_spawn bind(tv_eng_leaving_spawn)
object o_antenna
object o_antenna_light
squad sq_eng_antenna_anchor01
squad sq_eng_antenna_back01
squad sq_eng_antenna_left01
squad sq_eng_upstairs_main
squad sq_eng_upstairs_balcony
squad sq_eng_upstairs_flank
squad sq_eng_leaving01
squad sq_eng_leaving02
quest_rock_interact pf_placement_find_antenna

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

def raise_antenna():
    o_antenna.create()
    o_antenna_light.create()

def arm_antenna():
    pf_placement_find_antenna.arm()

def antenna_used():
    return pf_placement_find_antenna.used()

def begin_antenna():
    sc_antenna.wake()

script sc_antenna():
    place_squads([sq_eng_antenna_anchor01, sq_eng_antenna_back01, sq_eng_antenna_left01], [])
    sleep_until(squads_dead([sq_eng_antenna_anchor01, sq_eng_antenna_back01, sq_eng_antenna_left01], []))
    antenna_done = true

def antenna_cleared():
    return antenna_done

def begin_upstairs():
    sc_upstairs.wake()

script sc_upstairs():
    sleep_until(pt_eng_upstairs_spawn.is_triggered())
    place_squads([sq_eng_upstairs_main, sq_eng_upstairs_balcony, sq_eng_upstairs_flank], [])
    sleep_until(squads_dead([sq_eng_upstairs_main, sq_eng_upstairs_balcony, sq_eng_upstairs_flank], []))
    upstairs_done = true

def upstairs_cleared():
    return upstairs_done

def begin_leaving():
    sc_leaving.wake()

script sc_leaving():
    sleep_until(pt_eng_leaving_spawn.is_triggered())
    place_squads([sq_eng_leaving01, sq_eng_leaving02], [])
    sleep_until(squads_dead([sq_eng_leaving01, sq_eng_leaving02], []))
    leaving_done = true

def leaving_cleared():
    return leaving_done

# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mars_portal_2\mars_portal_2\enc_gatehouse_outer_portal2.es
#
# The outer gatehouse: the encounter of phase01 to phase03, in the bundle
# enc_gatehouse_outer_portal2 (slice set 80). The garage squads, the outpost's squads
# (outer, centre, platform, the drop and the push; the phalanx members are the drop
# and push anchors) with the object the party uses, and the arena (a major goliath,
# a drop ship carrying a harvester, an anchor and three supports). Authored from
# the row names; the order, and which outpost squads go with which objective, are
# ours. Not written: the three vehicles, the two interceptor squads, the drop ship's
# flight (the harvester passenger and the enter and exit paths), the squad groups (the
# rows list no children), the placement's filter and the shared strike prefab.

@activity_bundle("enc_gatehouse_outer_portal2")
mars_portal_2_placement pf_obj_gatehouse_outer_outpost_placement
bool outpost_done = false
bool drop_done = false
bool push_done = false
bool arena_done = false
squad sq_garage_anchor
squad sq_garage_support1
squad sq_outpost_outer_support1
squad sq_outpost_outer_support2
squad sq_outpost_outer_support3
squad sq_outpost_center_anchor
squad sq_outpost_center_support1
squad sq_outpost_platform_anchor
squad sq_outpost_platform_support1
squad sq_outpost_drop_ship
squad sq_outpost_drop_anchor1
squad sq_outpost_drop_anchor2
squad sq_outpost_drop_support1
squad sq_outpost_drop_support2
squad sq_outpost_push_anchor1
squad sq_outpost_push_support1
squad_member sq_outpost_push_anchor2__major_phalanx
squad sq_outpost_push_anchor2
squad sq_outpost_push_support2
squad sq_arena_dropship
squad sq_arena_anchor
squad sq_arena_support1
squad sq_arena_support2
squad sq_arena_support3
squad sq_arena_major
squad_member sq_arena_major__goliath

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

def begin_garage():
    place_group([sq_garage_anchor, sq_garage_support1])

def begin_outpost():
    sc_outpost.wake()

script sc_outpost():
    fight([sq_outpost_outer_support1, sq_outpost_outer_support2, sq_outpost_outer_support3])
    fight([sq_outpost_center_anchor, sq_outpost_center_support1])
    fight([sq_outpost_platform_anchor, sq_outpost_platform_support1])
    outpost_done = true

def outpost_cleared():
    return outpost_done

def arm_placement():
    pf_obj_gatehouse_outer_outpost_placement.arm()

def placement_used():
    return pf_obj_gatehouse_outer_outpost_placement.used()

def begin_drop():
    sc_drop.wake()

script sc_drop():
    place_group([sq_outpost_drop_ship, sq_outpost_drop_anchor1, sq_outpost_drop_anchor2])
    sleep_until(group_dead([sq_outpost_drop_anchor1, sq_outpost_drop_anchor2]))
    fight([sq_outpost_drop_support1, sq_outpost_drop_support2])
    drop_done = true

def drop_cleared():
    return drop_done

def begin_push():
    sc_push.wake()

script sc_push():
    fight([sq_outpost_push_anchor1, sq_outpost_push_support1])
    wait_fall(sq_outpost_push_anchor2__major_phalanx)
    fight([sq_outpost_push_anchor2, sq_outpost_push_support2])
    push_done = true

def push_cleared():
    return push_done

def begin_arena():
    sc_arena.wake()

script sc_arena():
    fight([sq_arena_dropship, sq_arena_anchor, sq_arena_support1])
    fight([sq_arena_support2, sq_arena_support3])
    place_group([sq_arena_major])
    wait_fall(sq_arena_major__goliath)
    arena_done = true

def arena_cleared():
    return arena_done

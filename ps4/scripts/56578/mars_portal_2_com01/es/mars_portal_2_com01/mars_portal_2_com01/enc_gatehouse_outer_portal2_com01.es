# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mars_portal_2_com01\mars_portal_2_com01\enc_gatehouse_outer_portal2_com01.es
#
# The outer gatehouse: the encounter of phase01 to phase03, in the bundle
# enc_gatehouse_outer_portal2_com01 (slice set 80). The garage squads, the outpost's squads
# (outer, centre, platform, the drop and the push; the phalanx members are the drop
# and push anchors) with the object the party uses, and the arena (a major goliath,
# a drop ship carrying a harvester, an anchor and three supports). Authored from
# the row names; the order, and which outpost squads go with which objective, are
# ours. Not written: the three vehicles, the two interceptor squads, the drop ship's
# flight (the harvester passenger and the enter and exit paths), the squad groups (the
# rows list no children), the placement's filter and the shared strike prefab.

@activity_bundle("enc_gatehouse_outer_portal2_com01")
mars_portal_2_com01_placement pf_obj_gatehouse_outer_outpost_placement
bool outpost_done = false
bool drop_done = false
bool push_done = false
bool arena_done = false
bool taken_outpost_done = false
bool scan_done = false
bool arena_boss_done = false
squad sq_taken_outpost_garage
squad sq_taken_outpost_tower
squad sq_taken_outpost_platform_front
squad sq_taken_outpost_platform_side
squad sq_taken_outpost_wave1_platform_major
squad sq_taken_outpost_wave1_platform_support
squad sq_taken_outpost_wave1_fork_right
squad sq_taken_outpost_wave1_fork_left
squad sq_taken_outpost_wave2_behind_major
squad sq_taken_outpost_wave2_behind_support1
squad sq_taken_outpost_wave2_behind_support2
squad sq_taken_outpost_wave2_garage_major
squad sq_taken_outpost_wave2_garage_major_named
squad sq_taken_outpost_wave2_garage_support1
squad sq_taken_outpost_wave2_garage_support2
squad sq_taken_outpost_wave2_center_major
squad sq_taken_outpost_wave2_center_support
squad sq_taken_outpost_sniper1
squad sq_taken_outpost_sniper3
static_array<squad, 4> sq_taken_gatehouse_arena_stage1
static_array<squad, 4> sq_taken_gatehouse_arena_stage2
static_array<squad, 4> sq_taken_gatehouse_arena_stage3
squad sq_taken_gatehouse_arena_boss
squad_member sq_taken_gatehouse_arena_boss__taken_gate_lord
squad sq_taken_arena_cliff_center
squad sq_taken_arena_cliff_left
squad sq_taken_arena_cliff_right
trigger_volume tv_lure_gatehouse_arena_1
player_trigger pt_lure_gatehouse_arena_1 bind(tv_lure_gatehouse_arena_1)
trigger_volume tv_lure_gatehouse_arena_2
player_trigger pt_lure_gatehouse_arena_2 bind(tv_lure_gatehouse_arena_2)
trigger_volume tv_lure_gatehouse_arena_3
player_trigger pt_lure_gatehouse_arena_3 bind(tv_lure_gatehouse_arena_3)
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

# The reworked world's own Taken squads (rows the base world does not have). The
# outpost's Taken majors (phase02's pf_obj_taken_outpost_kill_majors): the garage
# and tower squads, two waves with their majors (the names carry wave1 and wave2)
# and the snipers. The order inside is ours; which of the base's Cabal squads the
# rework dropped is not known, so both sets are played.
def begin_taken_outpost():
    sc_taken_outpost.wake()

script sc_taken_outpost():
    fight([sq_taken_outpost_garage, sq_taken_outpost_tower, sq_taken_outpost_platform_front, sq_taken_outpost_platform_side, sq_taken_outpost_sniper1, sq_taken_outpost_sniper3])
    fight([sq_taken_outpost_wave1_platform_major, sq_taken_outpost_wave1_platform_support, sq_taken_outpost_wave1_fork_right, sq_taken_outpost_wave1_fork_left])
    fight([sq_taken_outpost_wave2_behind_major, sq_taken_outpost_wave2_behind_support1, sq_taken_outpost_wave2_behind_support2, sq_taken_outpost_wave2_center_major, sq_taken_outpost_wave2_center_support])
    fight([sq_taken_outpost_wave2_garage_major, sq_taken_outpost_wave2_garage_major_named, sq_taken_outpost_wave2_garage_support1, sq_taken_outpost_wave2_garage_support2])
    taken_outpost_done = true

def taken_outpost_cleared():
    return taken_outpost_done

# The arena's scan (phase03's pf_obj_gatehouse_arena_scan, with a nav point
# np_obj_lure_first and three lure triggers pt_lure_gatehouse_arena_1..3): reading
# of the names is that the party scans three lures and each brings a Taken stage
# (stage1..stage3, four squads each). Inferred; the cliff squads wait with them.
def begin_scan():
    sc_scan.wake()

script sc_scan():
    sleep_until(pt_lure_gatehouse_arena_1.is_triggered())
    fight([sq_taken_gatehouse_arena_stage1[0], sq_taken_gatehouse_arena_stage1[1], sq_taken_gatehouse_arena_stage1[2], sq_taken_gatehouse_arena_stage1[3]])
    sleep_until(pt_lure_gatehouse_arena_2.is_triggered())
    fight([sq_taken_gatehouse_arena_stage2[0], sq_taken_gatehouse_arena_stage2[1], sq_taken_gatehouse_arena_stage2[2], sq_taken_gatehouse_arena_stage2[3]])
    sleep_until(pt_lure_gatehouse_arena_3.is_triggered())
    fight([sq_taken_gatehouse_arena_stage3[0], sq_taken_gatehouse_arena_stage3[1], sq_taken_gatehouse_arena_stage3[2], sq_taken_gatehouse_arena_stage3[3]])
    fight([sq_taken_arena_cliff_center, sq_taken_arena_cliff_left, sq_taken_arena_cliff_right])
    scan_done = true

def scan_cleared():
    return scan_done

# The arena boss (pf_obj_gatehouse_arena_boss): the Taken Gate Lord (the actor
# member of sq_taken_gatehouse_arena_boss). Waited on like the base arena's major.
def begin_arena_boss():
    sc_arena_boss.wake()

script sc_arena_boss():
    place_group([sq_taken_gatehouse_arena_boss])
    wait_fall(sq_taken_gatehouse_arena_boss__taken_gate_lord)
    arena_boss_done = true

def arena_boss_dead():
    return arena_boss_done

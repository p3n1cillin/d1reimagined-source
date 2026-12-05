# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_reliquary\strike_reliquary\enc_mind_a_reliquary.es
#
# Mind A: the encounter of access_minda, in the bundle whose group id is 0x31978f1d (slice set
# 128, region mind_a; its name was not found, so the file name is ours). The fodder squads at
# the room's volume, the vent and hallway shanks, the blight squads and the arc hall, then the
# Fallen. The Taken fodder squads (names with taken) are not placed. Authored from the row names
# (objective_reliquary_mind_a is the bundle's one objective); the order of the squads is ours.
# Not written: the shank spawn machines, the arc fences and arc hallway objects, the carried
# object and its receptacles (specops_carry_seraph), the destructible placement, the blight and
# polyp prefabs, the Taken mines and the ammo crates.

@activity_bundle(0x31978F1D)
bool fodder_done = false
bool blight_done = false
bool fallen_done = false
squad sq_mind_a_fodder
squad sq_mind_a_fodder_anchor
squad sq_mind_a_fodder_1
squad sq_mind_a_fodder_1a
squad sq_mind_a_fodder_1b
squad sq_mind_a_fodder_1_named
squad sq_mind_a_fodder_anchor_1
squad sq_mind_a_fodder_2
squad sq_mind_a_fodder_2a
squad sq_mind_a_fodder_anchor_2
squad sq_mind_a_fodder_3
squad sq_mind_a_fodder_anchor_3
squad sq_mind_a_fodder_4
squad sq_mind_a_fodder_anchor_4
squad sq_mind_a_blight
squad sq_mind_a_blight_1
squad sq_mind_a_blight_2
squad sq_mind_a_blight_2a
squad sq_mind_a_blight_anchor
squad sq_mind_a_blight_1_anchor
squad sq_mind_a_blight_2_anchor
squad sq_mind_a_blight_2_anchor_named
squad sq_mind_a_blight_2_anchor_thrall
squad sq_mind_a_blight_2_anchor_named_thrall
squad sq_mind_a_blight_turrets
squad sq_mind_a_hallway_shanks
squad sq_mind_a_fallen
squad sq_mind_a_fallen_anchor
squad sq_mind_a_fallen_anchor_named
squad sq_mind_a_fallen_1
squad sq_mind_a_fallen_anchor_1
squad sq_mind_a_fallen_2
squad sq_mind_a_fallen_2a
squad sq_mind_a_fallen_3
squad sq_mind_a_fallen_3a
squad sq_mind_a_fallen_3b
squad sq_mind_a_fallen_3c
squad sq_mind_a_vents
squad sq_mind_a_vents_1
squad sq_mind_a_arc_hall
squad sq_mind_a_arc_hall_1
squad sq_mind_a_arc_hall_2
squad sq_mind_a_arc_hall_3
squad sq_mind_a_arc_hall_4
squad sq_mind_a_arc_hall_5
trigger_volume tv_sq_mind_a_fodder
player_trigger pt_sq_mind_a_fodder bind(tv_sq_mind_a_fodder)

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

def begin_fodder():
    sc_fodder.wake()

script sc_fodder():
    sleep_until(pt_sq_mind_a_fodder.is_triggered())
    fight([sq_mind_a_fodder, sq_mind_a_fodder_anchor, sq_mind_a_fodder_1, sq_mind_a_fodder_1a, sq_mind_a_fodder_1b, sq_mind_a_fodder_1_named, sq_mind_a_fodder_anchor_1, sq_mind_a_fodder_2, sq_mind_a_fodder_2a, sq_mind_a_fodder_anchor_2, sq_mind_a_fodder_3, sq_mind_a_fodder_anchor_3, sq_mind_a_fodder_4, sq_mind_a_fodder_anchor_4])
    fight([sq_mind_a_hallway_shanks, sq_mind_a_vents, sq_mind_a_vents_1])
    fodder_done = true

def fodder_cleared():
    return fodder_done

def begin_blight():
    sc_blight.wake()

script sc_blight():
    fight([sq_mind_a_blight, sq_mind_a_blight_1, sq_mind_a_blight_2, sq_mind_a_blight_2a, sq_mind_a_blight_anchor, sq_mind_a_blight_1_anchor, sq_mind_a_blight_2_anchor, sq_mind_a_blight_2_anchor_named, sq_mind_a_blight_2_anchor_thrall, sq_mind_a_blight_2_anchor_named_thrall, sq_mind_a_blight_turrets])
    fight([sq_mind_a_arc_hall, sq_mind_a_arc_hall_1, sq_mind_a_arc_hall_2, sq_mind_a_arc_hall_3, sq_mind_a_arc_hall_4, sq_mind_a_arc_hall_5])
    blight_done = true

def blight_cleared():
    return blight_done

def begin_fallen():
    sc_fallen.wake()

script sc_fallen():
    fight([sq_mind_a_fallen, sq_mind_a_fallen_anchor, sq_mind_a_fallen_anchor_named, sq_mind_a_fallen_1, sq_mind_a_fallen_anchor_1, sq_mind_a_fallen_2, sq_mind_a_fallen_2a, sq_mind_a_fallen_3, sq_mind_a_fallen_3a, sq_mind_a_fallen_3b, sq_mind_a_fallen_3c])
    fallen_done = true

def fallen_cleared():
    return fallen_done

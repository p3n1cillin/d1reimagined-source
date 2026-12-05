# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_pandora\strike_pandora\enc_block_pandora.es
#
# The block: the encounter of block_goto, in the bundle whose group id is 0x62f33e56 (slice set
# 0, region block; its name was not found, so the file name is ours and the bundle is written as
# its hash). The Hive thrall and trooper squads of the start, the door, the spawn, second-spawn
# and reinforce volumes. The squads whose names end in _taken (the Taken variants of the same
# ground) are not placed; the Hive ones are, which of the two the strike plays is open. Authored
# from the row names; the order of the squads and which squad answers which volume are ours. Not
# written: the thrall machines, the Taken mines, the blight polyp, the ammo crates and the fx
# object.

@activity_bundle(0x62F33E56)
bool block_done = false
squad sq_initial_lower
squad sq_initial_thrall01
squad sq_initial_thrall02
squad sq_rabbit
squad sq_main_trooper
squad sq_troopers1
squad sq_troopers2
squad sq_wizard1
squad sq_wizard2
squad sq_reinf_left
squad sq_reinf_right
squad sq_anchor_wizard
squad sq_named_wizard
squad sq_named_knight
squad sq_thrall_from_soup
squad sq_shadow_thrall1
squad sq_shadow_thrall2
squad sq_lurkturret_left
squad sq_lurkturret_right
trigger_volume tv_open_door
player_trigger pt_open_door bind(tv_open_door)
trigger_volume tv_spawn_thrall
player_trigger pt_spawn_thrall bind(tv_spawn_thrall)
trigger_volume tv_second_spawn
player_trigger pt_second_spawn bind(tv_second_spawn)
trigger_volume tv_reinforce
player_trigger pt_reinforce bind(tv_reinforce)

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

def begin_block():
    sc_block.wake()

script sc_block():
    fight([sq_initial_lower, sq_initial_thrall01, sq_initial_thrall02])
    sleep_until(pt_open_door.is_triggered())
    fight([sq_rabbit, sq_main_trooper])
    sleep_until(pt_spawn_thrall.is_triggered())
    fight([sq_thrall_from_soup, sq_shadow_thrall1, sq_shadow_thrall2])
    sleep_until(pt_second_spawn.is_triggered())
    fight([sq_troopers1, sq_troopers2, sq_wizard1, sq_wizard2])
    sleep_until(pt_reinforce.is_triggered())
    fight([sq_reinf_left, sq_reinf_right, sq_anchor_wizard, sq_named_wizard, sq_named_knight, sq_lurkturret_left, sq_lurkturret_right])
    block_done = true

def block_cleared():
    return block_done

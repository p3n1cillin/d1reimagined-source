# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_pandora\strike_pandora\enc_cell_pandora.es
#
# The cell: the encounter of cell_intro and cell_boss, in the bundle whose group id is
# 0xc6b5b997 (slice set 24, region cell; its name was not found, so the file name is ours). The
# guards in three rounds at the guard volumes, the bridge and the blademasters at the bridge
# volumes, then the boss with its adds. Authored from the row names (the bundle lists three
# objectives: obj_cell_pandora, obj_cell_initial and obj_cell_bridge; that the guards come
# first, the bridge next and the boss last is our reading of the volumes' names and of the phase
# names cell_intro and cell_boss); the squads of each round are ours. The boss squad has no
# actor row: it is waited on as a squad. Not written: the ammo squads, the crow advance volume,
# the quarantine and no-stand volumes, the slippery hop-on and the wave announcement sequence.

@activity_bundle(0xC6B5B997)
bool guard_done = false
bool bridge_done = false
bool boss_done = false
squad sq_boss
squad sq_adds1
squad sq_inconcievable
squad sq_adds2
squad sq_adds3
squad sq_adds4
squad sq_adds5
squad sq_adds6
squad sq_shrieker_always1
squad sq_shrieker_always2
squad sq_shrieker_always3
squad sq_shrieker_left1
squad sq_shrieker_left2
squad sq_shrieker_left3
squad sq_shrieker_left4
squad sq_shrieker_right1
squad sq_shrieker_right2
squad sq_shrieker_right3
squad sq_shrieker_right4
squad sq_fodder_left1
squad sq_fodder_left2
squad sq_fodder_left3
squad sq_fodder_right1
squad sq_fodder_right2
squad sq_fodder_right3
squad sq_enforcers
squad sq_anchor_left
squad sq_anchor_right
squad sq_goalie_left
squad sq_goalie_right
squad sq_bridge01
squad sq_bridge03
squad sq_bridge02
squad sq_bridge04
squad sq_turret_left
squad sq_turret_right
squad sq_named_knight
squad sq_named_wizard
squad sq_blademaster0
squad sq_blademaster1
squad sq_blademaster2
trigger_volume tv_guard_enter
player_trigger pt_guard_enter bind(tv_guard_enter)
trigger_volume tv_guard_mid
player_trigger pt_guard_mid bind(tv_guard_mid)
trigger_volume tv_guard_hall
player_trigger pt_guard_hall bind(tv_guard_hall)
trigger_volume tv_bridge_center
player_trigger pt_bridge_center bind(tv_bridge_center)
trigger_volume tv_far_platform
player_trigger pt_far_platform bind(tv_far_platform)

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

def begin_guard():
    sc_guard.wake()

script sc_guard():
    sleep_until(pt_guard_enter.is_triggered())
    fight([sq_fodder_left1, sq_fodder_left2, sq_fodder_left3, sq_fodder_right1, sq_fodder_right2, sq_fodder_right3, sq_enforcers])
    sleep_until(pt_guard_mid.is_triggered())
    fight([sq_shrieker_always1, sq_shrieker_always2, sq_shrieker_always3, sq_anchor_left, sq_anchor_right, sq_goalie_left, sq_goalie_right, sq_turret_left, sq_turret_right])
    sleep_until(pt_guard_hall.is_triggered())
    fight([sq_shrieker_left1, sq_shrieker_left2, sq_shrieker_left3, sq_shrieker_left4, sq_shrieker_right1, sq_shrieker_right2, sq_shrieker_right3, sq_shrieker_right4, sq_named_knight, sq_named_wizard])
    guard_done = true

def guard_cleared():
    return guard_done

def begin_bridge():
    sc_bridge.wake()

script sc_bridge():
    sleep_until(pt_bridge_center.is_triggered())
    fight([sq_bridge01, sq_bridge03, sq_bridge02, sq_bridge04])
    sleep_until(pt_far_platform.is_triggered())
    fight([sq_blademaster0, sq_blademaster1, sq_blademaster2])
    bridge_done = true

def bridge_cleared():
    return bridge_done

def begin_boss():
    sc_boss.wake()

# The first adds, then the boss with the next ones; the last adds come when the boss is down.
script sc_boss():
    fight([sq_adds1, sq_inconcievable, sq_adds2])
    place_group([sq_boss, sq_adds3, sq_adds4])
    sleep_until(group_dead([sq_boss]))
    fight([sq_adds3, sq_adds4, sq_adds5, sq_adds6])
    boss_done = true

def boss_dead():
    return boss_done

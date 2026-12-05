# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_pandora\strike_pandora\enc_tower_pandora.es
#
# The tower: the encounter of tower_defeat_taken and tower_open_cell, in the bundle whose group
# id is 0x36befb56 (slice set 136, region tower; its name was not found, so the file name is
# ours). Hive fodder, shriekers, sentinels, the balconies, cutters, wizards and the terrace
# first; then the door guards, and after the door the stormers, the after-door squads and the
# sweepers. The Taken variants (names ending in _taken, and the blight prefabs' squads) are not
# placed. Authored from the row names; which squads answer which of the phases and their order
# are ours. Not written: the scanners' devices (scan_left, scan_right), the cutters' objects,
# the Taken mines, the blight and transmat prefabs, the door devices and the ammo crates.

@activity_bundle(0x36BEFB56)
bool taken_done = false
bool door_done = false
bool cleanup_done = false
squad sq_right_shrieker
squad sq_left_shrieker
squad sq_initial_fodder
squad sq_sentinel1
squad sq_sentinel2
squad sq_balcony1
squad sq_balcony2
squad sq_cutter
squad sq_cutter_1
squad sq_cutter_2
squad sq_cutter_3
squad sq_left
squad sq_right
squad sq_thrall1
squad sq_thrall2
squad sq_left_wizard
squad sq_right_wizard
squad sq_left_surge_wizard01
squad sq_left_surge_wizard02
squad sq_right_surge_wizard01
squad sq_right_surge_wizard02
squad sq_door_guardian
squad sq_door_enforcer
squad sq_door_bouncer
squad sq_door_shadow
squad sq_blight_left
squad sq_blight_right
squad sq_blight_left2
squad sq_blight_right2
squad sq_terrace_left
squad sq_terrace_right
squad sq_terrace_anchor
squad sq_lurkturret_left
squad sq_suppressturret_left
squad sq_lurkturret_right
squad sq_surpressturret_right
squad sq_suppress_left
squad sq_suppress_right
squad sq_stormers_weak
squad sq_stormers_strong
squad sq_after_door_fodder
squad sq_after_door_enforcer
squad sq_after_door_anchor
squad sq_after_door_turret
squad sq_sweeper1
squad sq_sweeper2
squad sq_sweeper3
trigger_volume tv_players_advanced
player_trigger pt_players_advanced bind(tv_players_advanced)
trigger_volume tv_back_platform
player_trigger pt_back_platform bind(tv_back_platform)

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

def begin_taken():
    sc_taken.wake()

script sc_taken():
    fight([sq_right_shrieker, sq_left_shrieker, sq_initial_fodder, sq_sentinel1, sq_sentinel2])
    fight([sq_balcony1, sq_balcony2, sq_thrall1, sq_thrall2])
    sleep_until(pt_players_advanced.is_triggered())
    fight([sq_cutter, sq_cutter_1, sq_cutter_2, sq_cutter_3, sq_left, sq_right, sq_left_wizard, sq_right_wizard])
    fight([sq_left_surge_wizard01, sq_left_surge_wizard02, sq_right_surge_wizard01, sq_right_surge_wizard02])
    fight([sq_blight_left, sq_blight_right, sq_blight_left2, sq_blight_right2, sq_terrace_left, sq_terrace_right, sq_terrace_anchor, sq_lurkturret_left, sq_suppressturret_left, sq_lurkturret_right, sq_surpressturret_right, sq_suppress_left, sq_suppress_right])
    taken_done = true

def taken_cleared():
    return taken_done

def begin_door():
    sc_door.wake()

script sc_door():
    fight([sq_door_guardian, sq_door_enforcer, sq_door_bouncer, sq_door_shadow])
    door_done = true

def door_cleared():
    return door_done

def begin_cleanup():
    sc_cleanup.wake()

script sc_cleanup():
    fight([sq_stormers_weak, sq_stormers_strong, sq_after_door_fodder, sq_after_door_enforcer, sq_after_door_anchor, sq_after_door_turret])
    sleep_until(pt_back_platform.is_triggered())
    fight([sq_sweeper1, sq_sweeper2, sq_sweeper3])
    cleanup_done = true

def cleanup_cleared():
    return cleanup_done

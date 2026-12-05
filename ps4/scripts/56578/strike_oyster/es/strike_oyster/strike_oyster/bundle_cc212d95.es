# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_oyster\strike_oyster\bundle_cc212d95.es
#
# The moon throne: the encounter of phase_moonthrone_main, in the bundle 0xcc212d95 (slice set 64;
# no name found for it). The captain with the vandals, snipers (rock, back left and right, the two
# teleporters, far right), the sword vandals and the dreg majors; the ships' crews on both sides
# (melee, captains, snipers); and the boss (squad sq_boss, member __boss). Every squad also has an
# _alt copy (the plain set is placed, ours). Authored from the row names; the order, and which
# squad belongs to which volume, are ours. Not written: sq_boss_noncombat (a second, non-combat
# boss squad with its _alt), the two dropship squads (the _alt dropship and its reinforcements,
# with the enter and exit paths), the boss-flee performance, the boss teleport and non-combat
# states, the spawn-effect and invincibility hop-ons, the turret prefab, the teleporter objects,
# the five tendril clouds, the kill volumes and the AI objectives.

@activity_bundle(0xcc212d95)
bool guard_done = false
bool boss_done = false
trigger_volume tv_start
player_trigger pt_start bind(tv_start)
trigger_volume tv_player_advanced
player_trigger pt_player_advanced bind(tv_player_advanced)
trigger_volume tv_teleport_entry
player_trigger pt_teleport_entry bind(tv_teleport_entry)
squad_member sq_boss__boss
squad sq_captain
squad sq_vandals_right
squad sq_sniper_rock
squad sq_sniper_back_left
squad sq_sniper_back_right
squad sq_sniper_teleporter_left
squad sq_sniper_teleporter_right
squad sq_sniper_far_right
squad sq_vandal_sword_left
squad sq_vandal_sword_right
squad sq_dreg_major_left
squad sq_dreg_major_right
squad sq_ship_right_melee
squad sq_ship_right_captain
squad sq_ship_left_captain
squad sq_ship_left_melee
squad sq_ship_left_snipers
squad sq_boss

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

def begin_guard():
    sc_guard.wake()

script sc_guard():
    sleep_until(pt_start.is_triggered())
    fight([sq_captain, sq_vandals_right, sq_sniper_rock, sq_sniper_back_left, sq_sniper_back_right, sq_sniper_teleporter_left, sq_sniper_teleporter_right, sq_sniper_far_right, sq_vandal_sword_left, sq_vandal_sword_right, sq_dreg_major_left, sq_dreg_major_right], [])
    sleep_until(pt_player_advanced.is_triggered())
    fight([sq_ship_right_melee, sq_ship_right_captain, sq_ship_left_captain, sq_ship_left_melee, sq_ship_left_snipers], [])
    guard_done = true

def guard_cleared():
    return guard_done

def begin_boss():
    sc_boss.wake()

script sc_boss():
    sleep_until(pt_teleport_entry.is_triggered())
    place_squads([sq_boss], [])
    wait_fall(sq_boss__boss)
    sleep_until(squads_dead([sq_boss], []))
    boss_done = true

def boss_cleared():
    return boss_done

# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_turtle_dlc03\strike_turtle_dlc03\enc_turtle_lowercitadel_dlc03.es
#
# The lower citadel: the encounter of phase02, in the bundle enc_turtle_lowercitadel_dlc03 (slice
# set 40). The hall (wizards, fodder, captains, Fallen), the floor (boomers, fodder, snipers) and
# its reinforcements, the balcony (knights, fodder, wizards), the skiff ambush with its shanks,
# the agitator wizards and the tomb wizard, and the two door blockers. The rows hold Hive and
# Fallen squads side by side with no suffix to tell the variants apart, so all of them are placed.
# Authored from the row names; the order is ours. Not written: the two seraph turrets, the
# grounded hop-on and its trigger, the bone traps, the tendril clouds, the cutter-platform
# objects, the cutter-start monitor, the no-spawn and spawn-override volumes, the kill volumes,
# the ammo drops and the squad groups (the rows list no children).

@activity_bundle("enc_turtle_lowercitadel_dlc03")
bool lower_done = false
trigger_volume tv_floor_reinf
player_trigger pt_floor_reinf bind(tv_floor_reinf)
trigger_volume tv_skiff_reinf
player_trigger pt_skiff_reinf bind(tv_skiff_reinf)
trigger_volume tv_door_blockers
player_trigger pt_door_blockers bind(tv_door_blockers)
squad_member sq_tomb_wizard__wizard
squad sq_hall_wizard
squad sq_hall_fodder
squad sq_hall_captain
squad sq_hall_fallen_fodder
squad sq_hall_fallen
squad sq_floor_boomer
squad sq_floor_fodder
squad sq_floor_sniper
squad sq_floor_fallen_fodder
squad sq_floor_reinf
squad sq_floor_fallen_reinf
squad sq_hall_reinf
squad sq_hall_fallen_reinf
squad sq_balcony_knight
squad sq_balcony_fodder
squad sq_balcony_wizard
squad sq_balcony_hive_fodder
squad sq_skiff_pilot
squad sq_skiff_fallen
squad sq_skiff_ambush_pilot
squad sq_ambush_shanks
squad sq_agitators_wizard
squad sq_tomb_wizard
squad sq_blocker_hive
squad sq_blocker_fallen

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

def begin_hall():
    sc_lower.wake()

script sc_lower():
    fight([sq_hall_wizard, sq_hall_fodder, sq_hall_captain, sq_hall_fallen_fodder, sq_hall_fallen], [])
    fight([sq_floor_boomer, sq_floor_fodder, sq_floor_sniper, sq_floor_fallen_fodder], [])
    sleep_until(pt_floor_reinf.is_triggered())
    fight([sq_floor_reinf, sq_floor_fallen_reinf, sq_hall_reinf, sq_hall_fallen_reinf], [])
    fight([sq_balcony_knight, sq_balcony_fodder, sq_balcony_wizard, sq_balcony_hive_fodder], [])
    sleep_until(pt_skiff_reinf.is_triggered())
    fight([sq_skiff_pilot, sq_skiff_fallen, sq_skiff_ambush_pilot, sq_ambush_shanks], [])
    sleep_until(pt_door_blockers.is_triggered())
    place_squads([sq_agitators_wizard, sq_tomb_wizard, sq_blocker_hive, sq_blocker_fallen], [])
    wait_fall(sq_tomb_wizard__wizard)
    sleep_until(squads_dead([sq_agitators_wizard, sq_tomb_wizard, sq_blocker_hive, sq_blocker_fallen], []))
    lower_done = true

def lower_cleared():
    return lower_done

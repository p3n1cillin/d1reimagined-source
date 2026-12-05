# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_oyster\strike_oyster\bundle_f35bc347.es
#
# The moon bay: the encounter of the six moon-bay phases, in the bundle 0xf35bc347 (slice set 56;
# no name found for it). The eye (sword vandals, the bouncer captain, snipers, shock vandals,
# shanks, dagger dregs, exit dregs, bait and the eye's boss, member sq_eye_boss__boss); the bay's
# squads (front, mid and far, left and right, the balcony snipers, suicide shanks, panic vandals,
# exit dregs and shanks); the tank (sq_tank, pilot member __pilot, and sq_tank_drop with its
# holder); the chase (shanks, dregs, vandals); the boss fight (the boss's tank, sq_boss_tank, and
# the final boss, sq_boss_final, members __boss, with the right and left escorts, expedition
# shanks and dregs, the shanks' rain and the shriekers) and the end dregs. Every squad of the eye
# and of the bay also has an _alt copy (the plain set is placed, ours). Authored from the row
# names; the order, and which squad belongs to which phase, are ours (the rows say neither). Not
# written: the two doors (devices), the bubble shield, the 82 anti-cheese objects with their
# monitors and volumes and the teleport objects and hop-ons, the damage and invulnerability
# hop-ons, the spider tank's state, the dropship passengers, the 28 tendril clouds, the kill
# volumes, the spawn-override volume, the AI objectives and the control volume.

@activity_bundle(0xf35bc347)
bool eye_done = false
bool bay_done = false
bool tank_done = false
bool chase_done = false
bool boss_done = false
bool end_done = false
trigger_volume tv_eye_start
player_trigger pt_eye_start bind(tv_eye_start)
trigger_volume hall_trigger_volume
player_trigger hall_player_trigger bind(hall_trigger_volume)
trigger_volume overlook_trigger_volume
player_trigger overlook_player_trigger bind(overlook_trigger_volume)
trigger_volume bay_trigger_volume
player_trigger bay_player_trigger bind(bay_trigger_volume)
trigger_volume depot_trigger_volume
player_trigger depot_player_trigger bind(depot_trigger_volume)
trigger_volume tv_boss_trigger
player_trigger pt_boss_trigger bind(tv_boss_trigger)
squad_member sq_eye_boss__boss
squad_member sq_tank__pilot
squad_member sq_boss_tank__boss
squad_member sq_boss_final__boss
static_array<squad, 2> sq_eye_sword_vandal
squad sq_eye_capt_bouncer
squad sq_eye_snipers
squad sq_eye_shock_vandals
squad sq_eye_shanks
squad sq_eye_dagger_dregs
squad sq_eye_shank_bait
static_array<squad, 3> sq_eye_exit_dregs
squad sq_eye_boss
squad sq_front_left_dreg
squad sq_captain_left_flank
squad sq_mid_left_dreg
squad sq_far_left_vandals
squad sq_maj_captain_left_flank
squad sq_left_flank_vandals
squad sq_front_left_captain
squad sq_front_left_vandals
squad sq_far_balcony_sniper_left
squad sq_far_balcony_sniper_center
squad sq_far_balcony_sniper_right
squad sq_near_balcony_snipers
squad sq_front_right_vandals
squad sq_far_right_dregs
squad sq_mid_right_vandals
squad sq_front_right_captain
squad sq_mid_right_captain
squad sq_far_suicide_shanks
squad sq_near_suicide_shanks
squad sq_panic_vandal_front
squad sq_panic_vandal_back
squad sq_exit_dregs
squad sq_exit_shanks
squad sq_tank
squad sq_tank_drop
squad sq_chase_shanks
squad sq_chase_dregs
squad sq_chase_vandals
static_array<squad, 2> sq_boss_right_vandal
static_array<squad, 5> sq_boss_right_shank
static_array<squad, 2> sq_boss_right_capt
static_array<squad, 4> sq_boss_left_dreg
static_array<squad, 7> sq_boss_left_sniper
static_array<squad, 2> sq_boss_left_maj_shank
static_array<squad, 4> sq_boss_third_exp_shanks
static_array<squad, 4> sq_boss_third_dreggs
squad sq_boss_left_capt
static_array<squad, 4> sq_boss_shanks_rain
squad sq_shrieker_left
squad sq_shrieker_center
squad sq_shrieker_right
squad sq_boss_tank
squad sq_boss_final
static_array<squad, 4> sq_end_dregs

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

def begin_eye():
    sc_eye.wake()

script sc_eye():
    sleep_until(pt_eye_start.is_triggered())
    fight([sq_eye_capt_bouncer, sq_eye_snipers, sq_eye_shock_vandals, sq_eye_shanks, sq_eye_dagger_dregs, sq_eye_shank_bait], [sq_eye_sword_vandal])
    fight([], [sq_eye_exit_dregs])
    place_squads([sq_eye_boss], [])
    wait_fall(sq_eye_boss__boss)
    sleep_until(squads_dead([sq_eye_boss], []))
    eye_done = true

def eye_cleared():
    return eye_done

def begin_bay():
    sc_bay.wake()

# The hall at its volume, the overlook's snipers at theirs, the bay's squads at the bay's.
script sc_bay():
    sleep_until(hall_player_trigger.is_triggered())
    fight([sq_front_left_dreg, sq_captain_left_flank, sq_mid_left_dreg, sq_far_left_vandals, sq_maj_captain_left_flank, sq_left_flank_vandals, sq_front_left_captain, sq_front_left_vandals], [])
    sleep_until(overlook_player_trigger.is_triggered())
    fight([sq_far_balcony_sniper_left, sq_far_balcony_sniper_center, sq_far_balcony_sniper_right, sq_near_balcony_snipers], [])
    sleep_until(bay_player_trigger.is_triggered())
    fight([sq_front_right_vandals, sq_far_right_dregs, sq_mid_right_vandals, sq_front_right_captain, sq_mid_right_captain, sq_far_suicide_shanks, sq_near_suicide_shanks, sq_panic_vandal_front, sq_panic_vandal_back, sq_exit_dregs, sq_exit_shanks], [])
    bay_done = true

def bay_cleared():
    return bay_done

def begin_tank():
    sc_tank.wake()

script sc_tank():
    place_squads([sq_tank, sq_tank_drop], [])
    wait_fall(sq_tank__pilot)
    sleep_until(squads_dead([sq_tank, sq_tank_drop], []))
    tank_done = true

def tank_cleared():
    return tank_done

def begin_chase():
    sc_chase.wake()

script sc_chase():
    sleep_until(depot_player_trigger.is_triggered())
    fight([sq_chase_shanks, sq_chase_dregs, sq_chase_vandals], [])
    chase_done = true

def chase_cleared():
    return chase_done

def begin_boss():
    sc_boss.wake()

# The escorts, the boss's tank, then the final boss; the shanks' rain and the shriekers with the escorts.
script sc_boss():
    sleep_until(pt_boss_trigger.is_triggered())
    place_squads([sq_boss_left_capt, sq_shrieker_left, sq_shrieker_center, sq_shrieker_right, sq_boss_tank], [sq_boss_right_vandal, sq_boss_right_shank, sq_boss_right_capt, sq_boss_left_dreg, sq_boss_left_sniper, sq_boss_left_maj_shank, sq_boss_third_exp_shanks, sq_boss_third_dreggs, sq_boss_shanks_rain])
    wait_fall(sq_boss_tank__boss)
    place_squads([sq_boss_final], [])
    wait_fall(sq_boss_final__boss)
    sleep_until(squads_dead([sq_boss_left_capt, sq_shrieker_left, sq_shrieker_center, sq_shrieker_right, sq_boss_tank, sq_boss_final], [sq_boss_right_vandal, sq_boss_right_shank, sq_boss_right_capt, sq_boss_left_dreg, sq_boss_left_sniper, sq_boss_left_maj_shank, sq_boss_third_exp_shanks, sq_boss_third_dreggs, sq_boss_shanks_rain]))
    boss_done = true

def boss_cleared():
    return boss_done

def begin_end():
    sc_end.wake()

script sc_end():
    fight([], [sq_end_dregs])
    end_done = true

def end_cleared():
    return end_done

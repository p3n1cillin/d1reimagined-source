# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_mutt\mission_mutt\bundle_eff29b22.es
#
# The tomb: the bundle 0xeff29b22 (slice set 152; no name found for it). Written: its 46 squads,
# in the groups the phases place (the duct squads, the elevator squads, the chamber squads, the
# three Iron Lord squads, the three waves of adds and the escape squads, among them the array of
# five escape infantry squads), in the order of the names, and the four axe artifact objects.
# Which phase each group belongs to and that the groups are waited on are ours. Not written: the
# doors, the signal flare, the urns, the Siva objects, the lights, the console screen and the
# escape audio, the seven triggers and the six objectives: nothing says what places them.

@activity_bundle(0xeff29b22)
bool hvac_done = false
bool chamber_done = false
bool boss_done = false
bool escape_done = false
object axe_artifact_object
object axe_artifact2_object
object axe_artifact3_object
object axe_artifact4_object
squad hvac_dropdown_inf01_squad
squad hvac_midlevel_inf01_squad
squad hvac_midlevel_inf02_squad
squad hvac_defence_front01_squad
squad hvac_defence_front02_squad
squad hvac_defence_anchor01_squad
squad elevator_dummy01_squad
squad elevator_dummy02_squad
squad elevator_left_top01_squad
squad elevator_left_mid01_squad
squad elevator_left_mid02_squad
squad elevator_left_lower01_squad
squad elevator_left_bottom01_squad
squad elevator_right_top01_squad
squad elevator_anchor01_squad
squad elevator_back_reinf01a_squad
squad elevator_back_reinf01b_squad
squad chamber_front_lower01_squad
squad chamber_front_upper01_squad
squad chamber_interior_mid01_squad
squad chamber_interior_upper01_squad
squad chamber_bridge_front01_squad
squad chamber_bridge_back01_squad
squad chamber_door_inf01_squad
squad chamber_door_anchor01_squad
squad tomb_iron_lord1_squad
squad tomb_iron_lord2_squad
squad tomb_iron_lord3_squad
squad tomb_wave1_infantry1_squad
squad tomb_wave1_infantry2_squad
squad tomb_wave1_infantry3_squad
squad tomb_wave2_infantry1_squad
squad tomb_wave2_infantry2_squad
squad tomb_wave2_infantry3_squad
squad tomb_wave3_infantry1_squad
squad tomb_wave3_infantry2_squad
squad tomb_wave3_infantry3_squad
squad tomb_wave3_infantry4_squad
squad tomb_wave3_infantry5_squad
squad escape_initial01_squad
squad escape_initial02_squad
static_array<squad, 5> escape_inf_squad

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

def arm_axes():
    axe_artifact_object.create()
    axe_artifact2_object.create()
    axe_artifact3_object.create()
    axe_artifact4_object.create()

def begin_hvac():
    sc_hvac.wake()

script sc_hvac():
    place_squads([hvac_dropdown_inf01_squad, hvac_midlevel_inf01_squad, hvac_midlevel_inf02_squad, hvac_defence_front01_squad, hvac_defence_front02_squad, hvac_defence_anchor01_squad], [])
    sleep_until(squads_dead([hvac_dropdown_inf01_squad, hvac_midlevel_inf01_squad, hvac_midlevel_inf02_squad, hvac_defence_front01_squad, hvac_defence_front02_squad, hvac_defence_anchor01_squad], []))
    hvac_done = true

def hvac_cleared():
    return hvac_done

def begin_elevator():
    sc_elevator.wake()

script sc_elevator():
    place_squads([elevator_dummy01_squad, elevator_dummy02_squad, elevator_left_top01_squad, elevator_left_mid01_squad, elevator_left_mid02_squad, elevator_left_lower01_squad, elevator_left_bottom01_squad, elevator_right_top01_squad, elevator_anchor01_squad, elevator_back_reinf01a_squad, elevator_back_reinf01b_squad], [])

def begin_chamber_front():
    sc_chamber_front.wake()

script sc_chamber_front():
    place_squads([chamber_front_lower01_squad, chamber_front_upper01_squad], [])

def begin_chamber():
    sc_chamber.wake()

script sc_chamber():
    place_squads([chamber_interior_mid01_squad, chamber_interior_upper01_squad, chamber_bridge_front01_squad, chamber_bridge_back01_squad, chamber_door_inf01_squad, chamber_door_anchor01_squad], [])
    sleep_until(squads_dead([chamber_interior_mid01_squad, chamber_interior_upper01_squad, chamber_bridge_front01_squad, chamber_bridge_back01_squad, chamber_door_inf01_squad, chamber_door_anchor01_squad], []))
    chamber_done = true

def chamber_cleared():
    return chamber_done

def begin_boss():
    sc_boss.wake()

script sc_boss():
    place_squads([tomb_iron_lord1_squad, tomb_iron_lord2_squad, tomb_iron_lord3_squad], [])
    sleep_until(squads_dead([tomb_iron_lord1_squad, tomb_iron_lord2_squad, tomb_iron_lord3_squad], []))
    place_squads([tomb_wave1_infantry1_squad, tomb_wave1_infantry2_squad, tomb_wave1_infantry3_squad], [])
    sleep_until(squads_dead([tomb_wave1_infantry1_squad, tomb_wave1_infantry2_squad, tomb_wave1_infantry3_squad], []))
    place_squads([tomb_wave2_infantry1_squad, tomb_wave2_infantry2_squad, tomb_wave2_infantry3_squad], [])
    sleep_until(squads_dead([tomb_wave2_infantry1_squad, tomb_wave2_infantry2_squad, tomb_wave2_infantry3_squad], []))
    place_squads([tomb_wave3_infantry1_squad, tomb_wave3_infantry2_squad, tomb_wave3_infantry3_squad, tomb_wave3_infantry4_squad, tomb_wave3_infantry5_squad], [])
    sleep_until(squads_dead([tomb_wave3_infantry1_squad, tomb_wave3_infantry2_squad, tomb_wave3_infantry3_squad, tomb_wave3_infantry4_squad, tomb_wave3_infantry5_squad], []))
    boss_done = true

def boss_cleared():
    return boss_done

def begin_escape():
    sc_escape.wake()

script sc_escape():
    place_squads([escape_initial01_squad, escape_initial02_squad], [])
    sleep_until(squads_dead([escape_initial01_squad, escape_initial02_squad], []))
    place_squads([], [escape_inf_squad])
    sleep_until(squads_dead([], [escape_inf_squad]))
    escape_done = true

def escape_cleared():
    return escape_done

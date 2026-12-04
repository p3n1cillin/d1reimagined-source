# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\venus_raid_1\venus_raid_1\enc_warp_ruins_amb1.es
#
# The opening: the encounter of landing_phase01, in the bundle enc_warp_ruins_amb1
# (the FNV-1 of that name is its group id). Three switch pillars (left, right,
# centre) with the squads that defend and attack them, three leader squads
# with their minotaurs, three dropships (cloud and pilot), six small
# encounters on the way, the tower and the Vault portal gate. Authored from
# the row names and the community's description of the D1 raid
# (Destinypedia, unverified): three sync plates held continuously for about
# five minutes raise the Spire, Vex waves try to take the plates, the
# Praetorian minotaurs capture a plate, and the Vault portal opens when it is
# done. Our arrangement: all three plates stand together, each side's squad
# defends its plate, the leaders and the dropships come once the plates are
# held, and the hold is a plain wait (the rule that a plate lost resets the
# count has no row and is not written). Not written: the Praetorian shields
# (ho_raid_praetorian_*), the leader filters, the firing areas, the attack
# points, the patrol beacons and the ambient sequence.

@activity_bundle("enc_warp_ruins_amb1")
objective obj_raid_bridge_minotaur_phase00
venus_raid_1_switch_pillar left_switch_pillar
venus_raid_1_switch_pillar right_switch_pillar
venus_raid_1_switch_pillar center_switch_pillar
squad sq_raid_phase00_left
squad sq_raid_phase00_right
squad sq_raid_phase00_center
squad sq_raid_phase00_left_leader
squad sq_raid_phase00_right_leader
squad sq_raid_phase00_center_leader
squad sq_raid_phase00_cloud
squad sq_raid_phase00_left_cloud
squad sq_raid_phase00_right_cloud
venus_raid_1_simple_encounter simple_encounter_1
venus_raid_1_simple_encounter simple_encounter_2
venus_raid_1_simple_encounter simple_encounter_3
venus_raid_1_simple_encounter simple_encounter_4
venus_raid_1_simple_encounter simple_encounter_5
venus_raid_1_simple_encounter simple_encounter_6
object vex_infinity_portal_gate
venus_raid_1_tower venus_raid_warp_ruins_tower
static_array<object, 7> candy_dynamic_objects
static_array<object, 3> candy_explosive_objects
# community (Destinypedia), unverified: about five minutes
int hold_seconds = 300
bool opening_done = false

def begin():
    sc_opening.wake()
    sc_small.wake()

def place_group(squads, objective_row):
    for sq in squads:
        sq.set_objective(objective_row)
        sq.place()

def group_dead(squads):
    for sq in squads:
        if sq.alive_count() > 0:
            return false
    return true

def plates_held():
    return left_switch_pillar.held() and right_switch_pillar.held() and center_switch_pillar.held()

# The six small encounters wake as the party comes near each.
script sc_small():
    simple_encounter_1.arm()
    simple_encounter_2.arm()
    simple_encounter_3.arm()
    simple_encounter_4.arm()
    simple_encounter_5.arm()
    simple_encounter_6.arm()
    sleep_until(simple_encounter_1.reached())
    simple_encounter_1.start()
    sleep_until(simple_encounter_2.reached())
    simple_encounter_2.start()
    sleep_until(simple_encounter_3.reached())
    simple_encounter_3.start()
    sleep_until(simple_encounter_4.reached())
    simple_encounter_4.start()
    sleep_until(simple_encounter_5.reached())
    simple_encounter_5.start()
    sleep_until(simple_encounter_6.reached())
    simple_encounter_6.start()

script sc_opening():
    for i in range(0, 7):
        candy_dynamic_objects[i].create()
    for i in range(0, 3):
        candy_explosive_objects[i].create()
    venus_raid_warp_ruins_tower.raise()
    left_switch_pillar.raise()
    right_switch_pillar.raise()
    center_switch_pillar.raise()
    place_group([sq_raid_phase00_left], obj_raid_bridge_minotaur_phase00)
    place_group([sq_raid_phase00_right], obj_raid_bridge_minotaur_phase00)
    place_group([sq_raid_phase00_center], obj_raid_bridge_minotaur_phase00)
    sleep_until(plates_held())
    # The leaders (with their minotaurs) and the dropships come once the
    # plates are held.
    place_group([sq_raid_phase00_left_leader, sq_raid_phase00_right_leader, sq_raid_phase00_center_leader], obj_raid_bridge_minotaur_phase00)
    place_group([sq_raid_phase00_cloud, sq_raid_phase00_left_cloud, sq_raid_phase00_right_cloud], obj_raid_bridge_minotaur_phase00)
    sleep(hold_seconds)
    sleep_until(group_dead([sq_raid_phase00_left_leader, sq_raid_phase00_right_leader, sq_raid_phase00_center_leader]))
    # The Spire is up: the Vault portal opens.
    vex_infinity_portal_gate.create()
    opening_done = true

def cleared():
    return opening_done

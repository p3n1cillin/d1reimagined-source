# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\raid_epiphany\raid_epiphany\raid_epiphany_platforming.es
#
# The Hive ship jumps: the encounter of platforming_phase, in bundle
# 1440387140 (fnv1("raid_epiphany_platforming")). A canal crossed by cutter
# ships in stages, Hive on the way, and four door plates that open the canal
# door. The canal-cutter object rows (some 160 of them) are only created in
# their stages' first and last pieces, not one by one. Authored from the row
# names and the community description of the D1 raid.

@activity_bundle(0x55DA9044)
objective obj_canal
static_array<squad, 2> sq_start_knight
squad sq_mid_boomer
squad sq_mid_acolytes_right
squad sq_mid_acolytes_left
squad sq_mid_knights
squad sq_mid_cleaver_right
squad sq_mid_cleaver_left
squad sq_mid_shrieker
static_array<squad, 2> sq_mid_far_acolytes_hall
raid_epiphany_hive_spawner_elite hive_spawner_start_acolytes_1
raid_epiphany_hive_spawner_elite hive_spawner_start_acolytes_2
raid_epiphany_hive_spawner_elite hive_spawner_mid_acolytes_1
raid_epiphany_hive_spawner_elite hive_spawner_mid_acolytes_2
raid_epiphany_hive_spawner_elite hive_spawner_mid_acolytes_3
raid_epiphany_hive_spawner_elite hive_spawner_mid_acolytes_4
raid_epiphany_hive_spawner hive_spawner_mid_knights
object no_canal_cutter_start
object no_canal_cutter_start_b_a
object no_canal_cutter_start_b_b
object no_canal_cutter_start_c
static_array<object, 4> no_canal_cutter_final
object no_canal_gravlift_a
object no_canal_gravlift_b
object no_canal_door
object no_secret_door
object no_door_plate_front_left
object no_door_plate_front_right
object no_door_plate_back_left
object no_door_plate_back_right
player_monitor pm_canal_cutter_start
player_monitor pm_canal_cutter_start_b
player_monitor pm_canal_cutter_start_c
player_monitor pm_canal_cutter_final
player_monitor pm_door_plate_front_left
player_monitor pm_door_plate_front_right
player_monitor pm_door_plate_back_left
player_monitor pm_door_plate_back_right
player_monitor pm_encounter_complete
player_trigger pt_canal_b_right_spawns
player_trigger pt_canal_b_left_spawns
player_trigger pt_mid_far_ambush
player_trigger pt_mid_far_hive_spawners
bool canal_done = false

@startup()
script ss_platforming():
    for sq in [sq_mid_boomer, sq_mid_acolytes_right, sq_mid_acolytes_left, sq_mid_knights, sq_mid_cleaver_right, sq_mid_cleaver_left, sq_mid_shrieker]:
        sq.set_objective(obj_canal)
    for sq in sq_start_knight:
        sq.set_objective(obj_canal)
    for sq in sq_mid_far_acolytes_hall:
        sq.set_objective(obj_canal)

def begin():
    sc_canal.wake()

def mid_clear():
    for sq in [sq_mid_boomer, sq_mid_acolytes_right, sq_mid_acolytes_left, sq_mid_knights, sq_mid_cleaver_right, sq_mid_cleaver_left, sq_mid_shrieker]:
        if sq.alive_count() > 0:
            return false
    return true

def plates_held():
    return pm_door_plate_front_left.test_any_inside() and pm_door_plate_front_right.test_any_inside() and pm_door_plate_back_left.test_any_inside() and pm_door_plate_back_right.test_any_inside()

script sc_canal():
    # The first cutter and the Hive that wait on it.
    no_canal_cutter_start.create()
    for sq in sq_start_knight:
        sq.place()
    hive_spawner_start_acolytes_1.spawn()
    hive_spawner_start_acolytes_2.spawn()
    sleep_until(pm_canal_cutter_start.test_any_inside())
    # Second stage: the pair of cutters, and the Hive on each side as the party
    # reaches that side.
    no_canal_cutter_start_b_a.create()
    no_canal_cutter_start_b_b.create()
    no_canal_gravlift_a.create()
    sleep_until(pt_canal_b_right_spawns.is_triggered())
    sq_mid_acolytes_right.place()
    sleep_until(pt_canal_b_left_spawns.is_triggered())
    sq_mid_acolytes_left.place()
    sleep_until(pm_canal_cutter_start_b.test_any_inside())
    # Third stage, with the ambush at the far hall.
    no_canal_cutter_start_c.create()
    sleep_until(pt_mid_far_ambush.is_triggered())
    for sq in sq_mid_far_acolytes_hall:
        sq.place()
    sq_mid_boomer.place()
    sq_mid_shrieker.place()
    sleep_until(pt_mid_far_hive_spawners.is_triggered())
    hive_spawner_mid_acolytes_1.spawn()
    hive_spawner_mid_acolytes_2.spawn()
    hive_spawner_mid_acolytes_3.spawn()
    hive_spawner_mid_acolytes_4.spawn()
    hive_spawner_mid_knights.spawn()
    sq_mid_knights.place()
    sq_mid_cleaver_right.place()
    sq_mid_cleaver_left.place()
    sleep_until(pm_canal_cutter_start_c.test_any_inside())
    sleep_until(mid_clear())
    # The last cutters, then the plates: the rows have four door plates (the
    # community text says two plates and a ship: unverified) and the door
    # opens when all four are held.
    for cutter in no_canal_cutter_final:
        cutter.create()
    no_canal_gravlift_b.create()
    sleep_until(pm_canal_cutter_final.test_any_inside())
    no_door_plate_front_left.create()
    no_door_plate_front_right.create()
    no_door_plate_back_left.create()
    no_door_plate_back_right.create()
    sleep_until(plates_held())
    no_canal_door.set_device_position(1)
    no_secret_door.create()
    canal_done = true

def cleared():
    return canal_done

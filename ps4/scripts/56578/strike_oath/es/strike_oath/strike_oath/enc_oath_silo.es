# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_oath\strike_oath\enc_oath_silo.es
#
# The silo: the encounter of phase_hubsilo and phase_boss, in the bundle enc_oath_silo (slice set
# 128). Four silo stages, each with its rooms (stage 1: three silo squads and five room squads;
# stage 4 the last silo squad and rooms 4 and 5), the boss (Korvik, squad sq_oath_boss member
# __korvik, and the blind ogre, sq_oath_boss_1 member __blind_ogre) with five add squads and
# fifteen add shank squads, and the scan object. The _b set of each stage is the Hive variant and
# is not written. Authored from the row names; which room goes with which silo stage is the number
# in its name, and the order inside a stage is ours. Not written: the chains, the ogre's
# invulnerability hop-on, the pheromone clouds, the nanite colonies, the seventeen doors
# (devices), the four boss points, the quarantine volume, the ammo drops and the squad groups (the
# rows list no children).

@activity_bundle("enc_oath_silo")
bool silo_done = false
bool boss_done = false
trigger_volume tv_silo2
player_trigger pt_silo2 bind(tv_silo2)
trigger_volume tv_silo3
player_trigger pt_silo3 bind(tv_silo3)
trigger_volume tv_silo4
player_trigger pt_silo4 bind(tv_silo4)
object o_scanogre
squad_member sq_oath_boss__korvik
squad_member sq_oath_boss_1__blind_ogre
squad sq_oath_silo1
squad sq_oath_silo1_1
squad sq_oath_silo1_2
squad sq_oath_room1
squad sq_oath_room1_1
squad sq_oath_room1_2
squad sq_oath_room1_3
squad sq_oath_room1_4
squad sq_oath_silo2
squad sq_oath_silo2_1
squad sq_oath_silo2_2
squad sq_oath_silo2_3
squad sq_oath_room2
squad sq_oath_room2_1
squad sq_oath_silo3
squad sq_oath_silo3_1
squad sq_oath_silo3_2
squad sq_oath_room3
squad sq_oath_room3_1
squad sq_oath_room3_2
squad sq_oath_room3_3
squad sq_oath_room3_4
squad sq_oath_room3_5
squad sq_oath_room3_6
squad sq_oath_silo4
squad sq_oath_silo4_1
squad sq_oath_room4
squad sq_oath_room4_1
squad sq_oath_room5
squad sq_oath_room5_1
squad sq_oath_room5_2
squad sq_oath_boss
squad sq_oath_boss_1
static_array<squad, 5> sq_oath_adds
static_array<squad, 15> sq_oath_addshank
interactable scan_use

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

def user_import():
    scan_use.import_only_bind(o_scanogre)

def begin_silo():
    sc_silo.wake()

script sc_silo():
    fight([sq_oath_silo1, sq_oath_silo1_1, sq_oath_silo1_2, sq_oath_room1, sq_oath_room1_1, sq_oath_room1_2, sq_oath_room1_3, sq_oath_room1_4], [])
    sleep_until(pt_silo2.is_triggered())
    fight([sq_oath_silo2, sq_oath_silo2_1, sq_oath_silo2_2, sq_oath_silo2_3, sq_oath_room2, sq_oath_room2_1], [])
    sleep_until(pt_silo3.is_triggered())
    fight([sq_oath_silo3, sq_oath_silo3_1, sq_oath_silo3_2, sq_oath_room3, sq_oath_room3_1, sq_oath_room3_2, sq_oath_room3_3, sq_oath_room3_4, sq_oath_room3_5, sq_oath_room3_6], [])
    sleep_until(pt_silo4.is_triggered())
    fight([sq_oath_silo4, sq_oath_silo4_1, sq_oath_room4, sq_oath_room4_1, sq_oath_room5, sq_oath_room5_1, sq_oath_room5_2], [])
    silo_done = true

def silo_cleared():
    return silo_done

def arm_scan():
    o_scanogre.create()
    scan_use.enable_all_players()

def scanned():
    return scan_use.is_active()

def begin_boss():
    sc_boss.wake()

script sc_boss():
    place_squads([sq_oath_boss, sq_oath_boss_1], [sq_oath_adds, sq_oath_addshank])
    wait_fall(sq_oath_boss__korvik)
    wait_fall(sq_oath_boss_1__blind_ogre)
    sleep_until(squads_dead([], [sq_oath_adds, sq_oath_addshank]))
    boss_done = true

def boss_cleared():
    return boss_done

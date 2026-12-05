# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_dolphin_dlc03\strike_dolphin_dlc03\enc_dolphin_dome_c_dlc03.es
#
# Dome C: the encounter of phase01 to phase04, in the bundle enc_dolphin_dome_c_dlc03 (slice set
# 72). Fallen squads on the ground floor (initials, captains, shanks, stealth and snipers), the
# phase-two squads and the two majors, the three Fallen dropships and their drop squads, the Hive
# of the array (initial, trickle, boomers, drops, melee, shriekers, the final drops and fodder,
# the ship) with the Fallen initial squads, the last squad, the Hive and Fallen trash that come at
# the two trash volumes and the Hive of the basement (ogres, base and anchor squads). Authored
# from the row names; which squad belongs to which phase, and the order inside a phase, are ours
# (the rows say neither), set by analogy with the cosmo_portal_2 script of this project. Not
# written: the dropships' flight (their pilots, enter and exit paths), the lasers' and blocking
# grids' behaviour and their nutblocks, the shrieker spawn objects, the pheromone and tendril
# clouds, the heavy and special ammo drops, the Ghost prefab, the squad groups (the rows list no
# children), the AI objectives, the firing areas, the kill volume and the upstairs volume.

@activity_bundle("enc_dolphin_dome_c_dlc03")
bool ground_done = false
bool majors_done = false
bool array_done = false
bool end_done = false
trigger_volume tv_hivetrash01
player_trigger pt_hivetrash01 bind(tv_hivetrash01)
trigger_volume tv_hivetrash02
player_trigger pt_hivetrash02 bind(tv_hivetrash02)
trigger_volume tv_hive_array
player_trigger pt_hive_array bind(tv_hive_array)
squad sq_fallen_initial01
squad sq_fallen_captain01
squad sq_fallen_sniper01
squad sq_fallen_sniper02
squad sq_fallen_initial02
squad sq_fallen_initial02_major
squad sq_fallen_captain02
squad sq_fallen_sniper03
squad sq_fallen_sniper04
squad sq_fallen_initial03
squad sq_fallen_initial03_major
squad sq_fallen_captain03
squad sq_fallen_captain03_major
squad sq_fallen_sniper05
squad sq_fallen_sniper06
squad sq_fallen_captain05
squad sq_fallen_shanks
squad sq_fallen_shanks_1
squad sq_fallen_stealth
squad sq_fallen_stealth_1
squad sq_phase02_initial01
squad sq_phase02_initial02
squad sq_phase02_initial03
squad sq_phase02_initial04
squad sq_objective_major00
squad sq_objective_major00_adds
squad sq_phase02_reinforce01
squad sq_phase02_reinforce01_1
squad sq_objective_major01
squad sq_objective_major01_adds
squad sq_phase02_reinforce02
squad sq_phase02_reinforce02_1
squad sq_dropship_fallen01
squad sq_objective_dropsquad01
squad sq_objective_dropsquad02
squad sq_dropship_fallen02
squad sq_objective_dropsquad03
squad sq_objective_dropsquad04
squad sq_dropship_fallen03
squad sq_objective_dropsquad05
squad sq_objective_dropsquad06
squad sq_array_hive_initial
squad sq_array_hive_initial_1
squad sq_array_hive_initial_2
squad sq_array_fallen_initial
squad sq_array_fallen_initial_1
squad sq_array_hive_trickle
squad sq_array_hive_trickle_1
squad sq_array_hive_boomer
squad sq_array_hive_boomer_1
squad sq_array_hive_dropsquad
squad sq_array_hive_dropsquad_1
squad sq_array_hive_dropsquad_melee
squad sq_array_hive_dropsquad_melee_1
squad sq_array_hive_shrieker
squad sq_array_hive_shrieker_1
squad sq_array_hive_dropsquad_final
squad sq_array_hive_dropsquad_final_1
squad sq_array_hive_dropsquad_final_2
squad sq_array_hive_dropsquad_final_fodder
squad sq_array_hive_dropsquad_final_fodder_1
squad sq_array_hive_ship
squad sq_objective_endsquad
squad sq_hive_trash00
squad sq_hive_trash01
squad sq_hive_trash02
squad sq_hive_trash03
squad sq_hive_trash04
squad sq_hive_trash05
squad sq_hive_trash06
squad sq_fallen_trash05
squad sq_fallen_trash06
squad sq_fallen_trash_boss01
squad sq_fallen_trash_boss02
squad sq_fallen_trash_door
squad sq_hive_initial
squad sq_hive_initial_1
squad sq_hive_initial_2
squad sq_hive_initial_ogre
squad sq_hive_initial_ogre_1
squad sq_hive_initial_ogre_2
squad sq_hive_initial_reinforce
squad sq_hive_initial_reinforce_1
squad sq_base_fallen
squad sq_base_fallen_1
squad sq_base_fallen_2
squad sq_base_anchor
squad sq_base_anchor_1
squad sq_base_hive
squad sq_base_hive_1
squad sq_base_final_hive
squad sq_base_final_hive_1
squad sq_base_final_hive_2
squad sq_base_final_hive_3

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

def begin_ground():
    sc_ground.wake()

# Four rounds: the initial squads, then the captains, then the stealth squads and
# shanks; the snipers come two at a time with the first three rounds.
script sc_ground():
    fight([sq_fallen_initial01, sq_fallen_captain01, sq_fallen_sniper01, sq_fallen_sniper02], [])
    fight([sq_fallen_initial02, sq_fallen_initial02_major, sq_fallen_captain02, sq_fallen_sniper03, sq_fallen_sniper04], [])
    fight([sq_fallen_initial03, sq_fallen_initial03_major, sq_fallen_captain03, sq_fallen_captain03_major, sq_fallen_sniper05, sq_fallen_sniper06], [])
    fight([sq_fallen_captain05, sq_fallen_shanks, sq_fallen_shanks_1, sq_fallen_stealth, sq_fallen_stealth_1], [])
    ground_done = true

def ground_cleared():
    return ground_done

def begin_majors():
    sc_majors.wake()

script sc_majors():
    fight([sq_phase02_initial01, sq_phase02_initial02, sq_phase02_initial03, sq_phase02_initial04], [])
    fight([sq_objective_major00, sq_objective_major00_adds, sq_phase02_reinforce01, sq_phase02_reinforce01_1], [])
    fight([sq_objective_major01, sq_objective_major01_adds, sq_phase02_reinforce02, sq_phase02_reinforce02_1], [])
    majors_done = true

def majors_cleared():
    return majors_done

def begin_array():
    sc_array.wake()

# The six drop squads in pairs behind their dropships; then the Hive of the array at its volume.
script sc_array():
    fight([sq_dropship_fallen01, sq_objective_dropsquad01, sq_objective_dropsquad02], [])
    fight([sq_dropship_fallen02, sq_objective_dropsquad03, sq_objective_dropsquad04], [])
    fight([sq_dropship_fallen03, sq_objective_dropsquad05, sq_objective_dropsquad06], [])
    sleep_until(pt_hive_array.is_triggered())
    fight([sq_array_hive_initial, sq_array_hive_initial_1, sq_array_hive_initial_2, sq_array_fallen_initial, sq_array_fallen_initial_1, sq_array_hive_trickle, sq_array_hive_trickle_1], [])
    fight([sq_array_hive_boomer, sq_array_hive_boomer_1, sq_array_hive_dropsquad, sq_array_hive_dropsquad_1, sq_array_hive_dropsquad_melee, sq_array_hive_dropsquad_melee_1, sq_array_hive_shrieker, sq_array_hive_shrieker_1], [])
    fight([sq_array_hive_dropsquad_final, sq_array_hive_dropsquad_final_1, sq_array_hive_dropsquad_final_2, sq_array_hive_dropsquad_final_fodder, sq_array_hive_dropsquad_final_fodder_1, sq_array_hive_ship], [])
    array_done = true

def array_cleared():
    return array_done

def begin_end():
    sc_end.wake()

# The last Fallen squad, then the Hive trash at the first trash volume and the rest,
# with the Fallen trash and its two bosses, at the second; then the basement's Hive.
script sc_end():
    fight([sq_objective_endsquad], [])
    sleep_until(pt_hivetrash01.is_triggered())
    fight([sq_hive_trash00, sq_hive_trash01, sq_hive_trash02], [])
    sleep_until(pt_hivetrash02.is_triggered())
    fight([sq_hive_trash03, sq_hive_trash04, sq_hive_trash05, sq_hive_trash06, sq_fallen_trash05, sq_fallen_trash06, sq_fallen_trash_boss01, sq_fallen_trash_boss02, sq_fallen_trash_door], [])
    fight([sq_hive_initial, sq_hive_initial_1, sq_hive_initial_2, sq_hive_initial_ogre, sq_hive_initial_ogre_1, sq_hive_initial_ogre_2, sq_hive_initial_reinforce, sq_hive_initial_reinforce_1], [])
    fight([sq_base_fallen, sq_base_fallen_1, sq_base_fallen_2, sq_base_anchor, sq_base_anchor_1, sq_base_hive, sq_base_hive_1, sq_base_final_hive, sq_base_final_hive_1, sq_base_final_hive_2, sq_base_final_hive_3], [])
    end_done = true

def end_cleared():
    return end_done

# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\cosmo_portal_2\cosmo_portal_2\enc_dome_c_portal2.es
#
# Dome C: the encounter of phase01 to phase04, in the bundle enc_dome_c_portal2
# (slice set 72). Fallen squads on the ground floor (initials, captains, shanks,
# stealth and snipers), the majors and the phase-two squads, the array's ground
# and drop squads, the last squad, and the Hive and Fallen trash that come at
# the two trash volumes. Authored from the row names; which squad belongs to
# which phase, and the order inside a phase, are ours (the rows say neither).
# Not written: the Fallen dropships' flight (their pilots, enter and exit paths),
# the lasers' behaviour and blocking grids' behaviour, the squad groups (the
# rows list no children), the AI objectives, the firing areas, the kill volumes
# and the Ghost prefab.

@activity_bundle("enc_dome_c_portal2")
bool ground_done = false
bool majors_done = false
bool array_done = false
bool end_done = false
object o_fallen_laser01
object o_fallen_laser02
object o_fallen_laser03
object o_fallen_blockinggrid01
object o_fallen_blockinggrid02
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
squad sq_fallen_captain04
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
squad sq_objective_groundsquad01
squad sq_objective_groundsquad02
squad sq_dropship_fallen01
squad sq_objective_dropsquad01
squad sq_objective_dropsquad02
squad sq_dropship_fallen02
squad sq_objective_dropsquad03
squad sq_objective_dropsquad04
squad sq_dropship_fallen03
squad sq_objective_dropsquad05
squad sq_objective_dropsquad06
object o_basement_door01
squad sq_objective_endsquad
trigger_volume tv_hivetrash01
player_trigger pt_hivetrash01 bind(tv_hivetrash01)
squad sq_hive_trash00
squad sq_hive_trash01
squad sq_hive_trash02
squad sq_fallen_trash00
squad sq_fallen_trash01
squad sq_fallen_trash02
trigger_volume tv_hivetrash02
player_trigger pt_hivetrash02 bind(tv_hivetrash02)
squad sq_hive_trash03
squad sq_hive_trash04
squad sq_hive_trash05
squad sq_hive_trash06
squad sq_fallen_trash03
squad sq_fallen_trash04
squad sq_fallen_trash05
squad sq_fallen_trash06
squad sq_fallen_trash_boss01
squad sq_fallen_trash_boss02

def place_group(squads):
    for sq in squads:
        sq.place()

def group_dead(squads):
    for sq in squads:
        if sq.alive_count() > 0:
            return false
    return true

# A boss killed before it is seen standing must not hang the phase: wait
# briefly for it to stand, then for it to fall.
def wait_fall(boss):
    sleep_until_timeout(boss.is_alive(), 30)  # open value: ours
    sleep_until(not boss.is_alive())

def begin_ground():
    o_fallen_laser01.create()
    o_fallen_laser02.create()
    o_fallen_laser03.create()
    o_fallen_blockinggrid01.create()
    o_fallen_blockinggrid02.create()
    sc_ground.wake()

# Four rounds: the initial squads, then the captains, then the stealth squads and
# shanks; the snipers come two at a time with the first three rounds.
script sc_ground():
    place_group([sq_fallen_initial01, sq_fallen_captain01, sq_fallen_sniper01, sq_fallen_sniper02])
    sleep_until(group_dead([sq_fallen_initial01, sq_fallen_captain01]))
    place_group([sq_fallen_initial02, sq_fallen_initial02_major, sq_fallen_captain02, sq_fallen_sniper03, sq_fallen_sniper04])
    sleep_until(group_dead([sq_fallen_initial02, sq_fallen_initial02_major, sq_fallen_captain02]))
    place_group([sq_fallen_initial03, sq_fallen_initial03_major, sq_fallen_captain03, sq_fallen_captain03_major, sq_fallen_sniper05, sq_fallen_sniper06])
    sleep_until(group_dead([sq_fallen_initial03, sq_fallen_initial03_major, sq_fallen_captain03, sq_fallen_captain03_major]))
    place_group([sq_fallen_captain04, sq_fallen_captain05, sq_fallen_shanks, sq_fallen_shanks_1, sq_fallen_stealth, sq_fallen_stealth_1])
    sleep_until(group_dead([sq_fallen_captain04, sq_fallen_captain05, sq_fallen_shanks, sq_fallen_shanks_1, sq_fallen_stealth, sq_fallen_stealth_1]))
    o_fallen_laser01.delete_object()
    o_fallen_laser02.delete_object()
    o_fallen_laser03.delete_object()
    o_fallen_blockinggrid01.delete_object()
    o_fallen_blockinggrid02.delete_object()
    ground_done = true

def ground_cleared():
    return ground_done

def begin_majors():
    sc_majors.wake()

script sc_majors():
    place_group([sq_phase02_initial01, sq_phase02_initial02, sq_phase02_initial03, sq_phase02_initial04])
    sleep_until(group_dead([sq_phase02_initial01, sq_phase02_initial02, sq_phase02_initial03, sq_phase02_initial04]))
    place_group([sq_objective_major00, sq_objective_major00_adds, sq_phase02_reinforce01, sq_phase02_reinforce01_1])
    sleep_until(group_dead([sq_objective_major00, sq_objective_major00_adds]))
    place_group([sq_objective_major01, sq_objective_major01_adds, sq_phase02_reinforce02, sq_phase02_reinforce02_1])
    sleep_until(group_dead([sq_objective_major01, sq_objective_major01_adds]))
    majors_done = true

def majors_cleared():
    return majors_done

def begin_array():
    sc_array.wake()

# Two ground squads, then the six drop squads in pairs behind their dropships.
script sc_array():
    place_group([sq_objective_groundsquad01, sq_objective_groundsquad02])
    sleep_until(group_dead([sq_objective_groundsquad01, sq_objective_groundsquad02]))
    place_group([sq_dropship_fallen01, sq_objective_dropsquad01, sq_objective_dropsquad02])
    sleep_until(group_dead([sq_objective_dropsquad01, sq_objective_dropsquad02]))
    place_group([sq_dropship_fallen02, sq_objective_dropsquad03, sq_objective_dropsquad04])
    sleep_until(group_dead([sq_objective_dropsquad03, sq_objective_dropsquad04]))
    place_group([sq_dropship_fallen03, sq_objective_dropsquad05, sq_objective_dropsquad06])
    sleep_until(group_dead([sq_objective_dropsquad05, sq_objective_dropsquad06]))
    array_done = true

def array_cleared():
    return array_done

def begin_end():
    o_basement_door01.create()
    sc_end.wake()

# The last Fallen squad, then the Hive trash at the first trash volume and the
# rest, with the Fallen trash and its two bosses, at the second.
script sc_end():
    place_group([sq_objective_endsquad])
    sleep_until(group_dead([sq_objective_endsquad]))
    sleep_until(pt_hivetrash01.is_triggered())
    place_group([sq_hive_trash00, sq_hive_trash01, sq_hive_trash02, sq_fallen_trash00, sq_fallen_trash01, sq_fallen_trash02])
    sleep_until(group_dead([sq_hive_trash00, sq_hive_trash01, sq_hive_trash02, sq_fallen_trash00, sq_fallen_trash01, sq_fallen_trash02]))
    sleep_until(pt_hivetrash02.is_triggered())
    place_group([sq_hive_trash03, sq_hive_trash04, sq_hive_trash05, sq_hive_trash06, sq_fallen_trash03, sq_fallen_trash04, sq_fallen_trash05, sq_fallen_trash06, sq_fallen_trash_boss01, sq_fallen_trash_boss02])
    sleep_until(group_dead([sq_hive_trash03, sq_hive_trash04, sq_hive_trash05, sq_hive_trash06, sq_fallen_trash03, sq_fallen_trash04, sq_fallen_trash05, sq_fallen_trash06, sq_fallen_trash_boss01, sq_fallen_trash_boss02]))
    o_basement_door01.delete_object()
    end_done = true

def end_cleared():
    return end_done

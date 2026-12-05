# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_turtle_dlc03\strike_turtle_dlc03\enc_turtle_uppercitadel_dlc03.es
#
# The upper citadel: the encounter of phase01, in the bundle enc_turtle_uppercitadel_dlc03 (slice
# set 96). The Hive set (the overlook, the lower hall, three rounds of left, right and rear waves
# with sustain squads, and the wave boss: a wave-boss squad and two ogre squads with members
# __ogre) and, not written, the Fallen set (the _fallen squads and the two hive_fallen mixes).
# Authored from the row names; the order, and the number in a name as the round, are ours. Not
# written: the three seraph turrets, the bone traps, the tendril clouds, the ogre-roar, room-b
# spawn and fly-by volumes, the kill volume, the AI objectives and the squad groups (the rows list
# no children).

@activity_bundle("enc_turtle_uppercitadel_dlc03")
bool hall_done = false
bool round1_done = false
bool round2_done = false
bool round3_done = false
bool boss_done = false
trigger_volume tv_spawn_overlook_skirmish
player_trigger pt_spawn_overlook_skirmish bind(tv_spawn_overlook_skirmish)
trigger_volume tv_spawn_skirmish
player_trigger pt_spawn_skirmish bind(tv_spawn_skirmish)
squad_member sq_wave_boss_ogre__ogre
squad_member sq_wave_boss_ogre_1__ogre
squad sq_overlook_hive01a
squad sq_overlook_hive01b
squad sq_overlook_hive02
squad sq_lowerhall_bouncer01
squad sq_lowerhall_hive01
squad sq_lowerhall_hive03
squad sq_wave_left01
squad sq_wave_right01
squad sq_wave_rear01
squad sq_wave_rear02
squad sq_wave_left02
squad sq_wave_right02
squad sq_wave_left_sustain01
squad sq_wave_right_sustain01
squad sq_wave_rear03
squad sq_wave_left03
squad sq_wave_right03
squad sq_wave_left_sustain02
squad sq_wave_right_sustain02
squad sq_wave_rear04
squad sq_wave_boss
squad sq_wave_boss_ogre
squad sq_wave_boss_ogre_1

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
    sc_hall.wake()

# The overlook at its skirmish volume, then the lower hall at its own.
script sc_hall():
    sleep_until(pt_spawn_overlook_skirmish.is_triggered())
    fight([sq_overlook_hive01a, sq_overlook_hive01b, sq_overlook_hive02], [])
    sleep_until(pt_spawn_skirmish.is_triggered())
    fight([sq_lowerhall_bouncer01, sq_lowerhall_hive01, sq_lowerhall_hive03], [])
    hall_done = true

def hall_cleared():
    return hall_done

def begin_round1():
    sc_round1.wake()

script sc_round1():
    fight([sq_wave_left01, sq_wave_right01, sq_wave_rear01, sq_wave_rear02], [])
    round1_done = true

def round1_cleared():
    return round1_done

def begin_round2():
    sc_round2.wake()

script sc_round2():
    fight([sq_wave_left02, sq_wave_right02, sq_wave_left_sustain01, sq_wave_right_sustain01, sq_wave_rear03], [])
    round2_done = true

def round2_cleared():
    return round2_done

def begin_round3():
    sc_round3.wake()

script sc_round3():
    fight([sq_wave_left03, sq_wave_right03, sq_wave_left_sustain02, sq_wave_right_sustain02, sq_wave_rear04], [])
    round3_done = true

def round3_cleared():
    return round3_done

def begin_boss():
    sc_boss.wake()

script sc_boss():
    place_squads([sq_wave_boss, sq_wave_boss_ogre, sq_wave_boss_ogre_1], [])
    wait_fall(sq_wave_boss_ogre__ogre)
    wait_fall(sq_wave_boss_ogre_1__ogre)
    sleep_until(squads_dead([sq_wave_boss, sq_wave_boss_ogre, sq_wave_boss_ogre_1], []))
    boss_done = true

def boss_cleared():
    return boss_done

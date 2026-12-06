# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_pug\mission_pug\bundle_85519f31.es
#
# The other squads: the bundle 0x85519f31 (served in every slice set of the world; no name found
# for it). Written: the 27 squads of it (the dropships, the Sepiks and worshipper squads, the boss
# dropships and reinforcement squads and the two gondola squads) and the climb and the Sepiks
# intro triggers (pt_climb_dropship, pt_sepiks_intro_front and pt_sepiks_intro_side), declared.
# Which phase each belongs to is inferred from the names (ours). Not written: the siva clouds, the
# gondola and boss door objects, the stim and signal objects, the iron tower gate and the two
# objectives: nothing says what places them.

@activity_bundle(0x85519f31)
bool worshippers_done = false
bool sepiks_done = false
bool boss_done = false
trigger_volume tv_climb_dropship
player_trigger pt_climb_dropship bind(tv_climb_dropship)
trigger_volume tv_sepiks_intro_front
player_trigger pt_sepiks_intro_front bind(tv_sepiks_intro_front)
trigger_volume tv_sepiks_intro_side
player_trigger pt_sepiks_intro_side bind(tv_sepiks_intro_side)
squad sq_gondola_1
squad sq_gondola_2
squad sq_dropship_gondola_destroy
squad sq_dropship_mtn_climb_1
squad sq_worshippers_intro
squad sq_dropship_1
squad sq_dropship_2
squad sq_dropship_3
squad sq_dropship_4
squad sq_dropship_5
squad sq_worshippers
squad sq_worshippers_reinforce
squad sq_sepiks
squad sq_boss_dropship_1
squad sq_boss_dropship_2
squad sq_boss_dropship_3
squad sq_boss_dropship_4
squad sq_boss_reinforce_1
squad sq_boss_reinforce_1b
squad sq_boss_reinforce_2
squad sq_boss_reinforce_2b
squad sq_boss_reinforce_3
squad sq_boss_reinforce_3b
squad sq_boss_reinforce_4
squad sq_boss_reinforce_4b
squad sq_worshippers_final
squad sq_sepiks_final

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

def begin_gondola():
    sc_gondola.wake()

script sc_gondola():
    place_squads([sq_gondola_1, sq_gondola_2], [])
    place_squads([sq_dropship_gondola_destroy], [])

def begin_climb():
    sc_climb.wake()

script sc_climb():
    sleep_until(pt_climb_dropship.is_triggered())
    place_squads([sq_dropship_mtn_climb_1], [])

def begin_worshippers():
    sc_worshippers.wake()

script sc_worshippers():
    place_squads([sq_worshippers_intro], [])
    sleep_until(squads_dead([sq_worshippers_intro], []))
    place_squads([sq_dropship_1, sq_dropship_2, sq_dropship_3, sq_dropship_4, sq_dropship_5], [])
    sleep_until(squads_dead([sq_dropship_1, sq_dropship_2, sq_dropship_3, sq_dropship_4, sq_dropship_5], []))
    place_squads([sq_worshippers, sq_worshippers_reinforce], [])
    sleep_until(squads_dead([sq_worshippers, sq_worshippers_reinforce], []))
    worshippers_done = true

def worshippers_cleared():
    return worshippers_done

def begin_sepiks():
    sc_sepiks.wake()

script sc_sepiks():
    place_squads([sq_sepiks], [])
    sleep_until(squads_dead([sq_sepiks], []))
    sepiks_done = true

def sepiks_cleared():
    return sepiks_done

def begin_boss():
    sc_boss.wake()

script sc_boss():
    place_squads([sq_boss_dropship_1, sq_boss_dropship_2, sq_boss_dropship_3, sq_boss_dropship_4], [])
    sleep_until(squads_dead([sq_boss_dropship_1, sq_boss_dropship_2, sq_boss_dropship_3, sq_boss_dropship_4], []))
    place_squads([sq_boss_reinforce_1, sq_boss_reinforce_1b], [])
    sleep_until(squads_dead([sq_boss_reinforce_1, sq_boss_reinforce_1b], []))
    place_squads([sq_boss_reinforce_2, sq_boss_reinforce_2b], [])
    sleep_until(squads_dead([sq_boss_reinforce_2, sq_boss_reinforce_2b], []))
    place_squads([sq_boss_reinforce_3, sq_boss_reinforce_3b], [])
    sleep_until(squads_dead([sq_boss_reinforce_3, sq_boss_reinforce_3b], []))
    place_squads([sq_boss_reinforce_4, sq_boss_reinforce_4b], [])
    sleep_until(squads_dead([sq_boss_reinforce_4, sq_boss_reinforce_4b], []))
    place_squads([sq_worshippers_final, sq_sepiks_final], [])
    sleep_until(squads_dead([sq_worshippers_final, sq_sepiks_final], []))
    boss_done = true

def boss_cleared():
    return boss_done

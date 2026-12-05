# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_turtle_dlc03\strike_turtle_dlc03\enc_turtle_wormway_dlc03.es
#
# The wormway: the encounter of phase03 and phase04, in the bundle enc_turtle_wormway_dlc03 (slice
# set 112). The Fallen start squads, two reinforcement waves and a skiff (the _d squads are the
# dark variants of the first two reinforcements and are placed with them), and the boss fight: the
# ogre (squad sq_bossbattle_boss01, member __ogre) with the Hive, snipers and their
# reinforcements, ground squads, sword knights, shriekers (members __shrieker), a dropship (with
# its enter and exit points) and the third-bounty reinforcement. Authored from the row names; the
# order is ours. Not written: the anti-camp squads and monitors, the stealth test squad, the
# damage-the-player hop-on, the upper-floor damage volume, the phogoth proximity trigger, the test
# trigger, the boss room's quarantine volume, the kill volumes, the AI objectives and the squad
# groups (the rows list no children).

@activity_bundle("enc_turtle_wormway_dlc03")
bool fallen_done = false
bool boss_done = false
trigger_volume tv_start_fighting
player_trigger pt_start_figthing bind(tv_start_fighting)
squad_member sq_bossbattle_boss01__ogre
squad sq_fallen_start
squad sq_fallen_skiff
squad sq_fallen_reinf01_d
squad sq_fallen_reinf01_1_d
squad sq_fallen_reinf01_2
squad sq_fallen_reinf01_3
squad sq_fallen_reinf02_d
squad sq_fallen_reinf02_1_d
squad sq_fallen_reinf02_2
squad sq_fallen_reinf02_3
squad sq_bossbattle_boss01
squad sq_bossbattle_hive01
squad sq_bossbattle_hive02
squad sq_bossbattle_hive03
squad sq_bossbattle_hive04
squad sq_bossbattle_snipers01
squad sq_bossbattle_snipers01_1
squad sq_bossbattle_snipers02
squad sq_bossbattle_snipers03
squad sq_bossbattle_ground01
squad sq_bossbattle_ground01_1
squad sq_bossbattle_ground02
squad sq_bossbattle_ground02_1
squad sq_bossbattle_sword_knight
squad sq_bossbattle_sword_knight_1
squad sq_dropship_hive01
squad sq_bossbattle_shrieker
squad sq_bossbattle_shrieker_1
squad sq_bossbattle_shrieker_2
squad sq_bossbattle_shrieker_3
squad sq_bossbattle_snipers_reinf01
squad sq_bossbattle_snipers_reinf01_1
squad sq_bossbattle_snipers_reinf02
squad sq_bossbattle_snipers_reinf02_1
squad sq_bossbattle_reinf01_3rd
squad sq_bossbattle_reinf01_4th
squad sq_bossbattle_reinf01_2nd
squad sq_bossbattle_reinf02_1st
squad sq_bossbattle_reinf02_3rd
squad sq_bossbattle_reinf02_4th
squad sq_bossbattle_reinf03_bounty
squad sq_bossbattle_reinf03_4th
squad sq_bossbattle_reinf03_1st
squad sq_bossbattle_reinf03_3rd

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

def begin_fallen():
    sc_fallen.wake()

script sc_fallen():
    sleep_until(pt_start_figthing.is_triggered())
    fight([sq_fallen_start, sq_fallen_skiff], [])
    fight([sq_fallen_reinf01_d, sq_fallen_reinf01_1_d, sq_fallen_reinf01_2, sq_fallen_reinf01_3], [])
    fight([sq_fallen_reinf02_d, sq_fallen_reinf02_1_d, sq_fallen_reinf02_2, sq_fallen_reinf02_3], [])
    fallen_done = true

def fallen_cleared():
    return fallen_done

def begin_boss():
    sc_boss.wake()

# The ogre with the Hive, snipers and ground squads; then the reinforcement waves
# one after the other; the boss is down when the ogre falls and the rest is dead.
script sc_boss():
    place_squads([sq_bossbattle_boss01, sq_bossbattle_hive01, sq_bossbattle_hive02, sq_bossbattle_hive03, sq_bossbattle_hive04, sq_bossbattle_snipers01, sq_bossbattle_snipers01_1, sq_bossbattle_snipers02, sq_bossbattle_snipers03, sq_bossbattle_ground01, sq_bossbattle_ground01_1, sq_bossbattle_ground02, sq_bossbattle_ground02_1, sq_bossbattle_sword_knight, sq_bossbattle_sword_knight_1, sq_dropship_hive01], [])
    fight([sq_bossbattle_shrieker, sq_bossbattle_shrieker_1, sq_bossbattle_shrieker_2, sq_bossbattle_shrieker_3, sq_bossbattle_snipers_reinf01, sq_bossbattle_snipers_reinf01_1, sq_bossbattle_snipers_reinf02, sq_bossbattle_snipers_reinf02_1], [])
    fight([sq_bossbattle_reinf01_3rd, sq_bossbattle_reinf01_4th, sq_bossbattle_reinf01_2nd], [])
    fight([sq_bossbattle_reinf02_1st, sq_bossbattle_reinf02_3rd, sq_bossbattle_reinf02_4th], [])
    fight([sq_bossbattle_reinf03_bounty, sq_bossbattle_reinf03_4th, sq_bossbattle_reinf03_1st, sq_bossbattle_reinf03_3rd], [])
    wait_fall(sq_bossbattle_boss01__ogre)
    sleep_until(squads_dead([sq_bossbattle_boss01, sq_bossbattle_hive01, sq_bossbattle_hive02, sq_bossbattle_hive03, sq_bossbattle_hive04, sq_bossbattle_snipers01, sq_bossbattle_snipers01_1, sq_bossbattle_snipers02, sq_bossbattle_snipers03, sq_bossbattle_ground01, sq_bossbattle_ground01_1, sq_bossbattle_ground02, sq_bossbattle_ground02_1, sq_bossbattle_sword_knight, sq_bossbattle_sword_knight_1, sq_dropship_hive01], []))
    boss_done = true

def boss_cleared():
    return boss_done

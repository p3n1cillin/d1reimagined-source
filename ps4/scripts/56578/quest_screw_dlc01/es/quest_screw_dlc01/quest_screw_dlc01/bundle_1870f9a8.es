# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\quest_screw_dlc01\quest_screw_dlc01\bundle_1870f9a8.es
#
# The final encounter: the bundle 0x1870f9a8 (slice set 88; no name found for it). Written: the 22
# squads of it: five waves of a thrall, an acolyte, a knight and a wizard squad (a to e) and two
# ogre squads. That they are waves one after the other, each once the one before is dead, and in
# the order a to e then the ogres, is inferred from the names. Not written: the door and urn
# objects, the cloud spawner on the players and the final objective: nothing says what places
# them.

@activity_bundle(0x1870f9a8)
bool waves_done = false
squad sq_final_thrall_a
squad sq_final_alcolyte_a
squad sq_final_knights_a
squad sq_final_wizards_a
squad sq_final_thrall_b
squad sq_final_alcolyte_b
squad sq_final_knights_b
squad sq_final_wizards_b
squad sq_final_thrall_c
squad sq_final_alcolyte_c
squad sq_final_knights_c
squad sq_final_wizards_c
squad sq_final_thrall_d
squad sq_final_alcolyte_d
squad sq_final_knights_d
squad sq_final_wizards_d
squad sq_final_thrall_e
squad sq_final_alcolyte_e
squad sq_final_knights_e
squad sq_final_wizards_e
squad sq_final_ogre_a
squad sq_final_ogre_b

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

def begin_waves():
    sc_waves.wake()

script sc_waves():
    place_squads([sq_final_thrall_a, sq_final_alcolyte_a, sq_final_knights_a, sq_final_wizards_a], [])
    sleep_until(squads_dead([sq_final_thrall_a, sq_final_alcolyte_a, sq_final_knights_a, sq_final_wizards_a], []))
    place_squads([sq_final_thrall_b, sq_final_alcolyte_b, sq_final_knights_b, sq_final_wizards_b], [])
    sleep_until(squads_dead([sq_final_thrall_b, sq_final_alcolyte_b, sq_final_knights_b, sq_final_wizards_b], []))
    place_squads([sq_final_thrall_c, sq_final_alcolyte_c, sq_final_knights_c, sq_final_wizards_c], [])
    sleep_until(squads_dead([sq_final_thrall_c, sq_final_alcolyte_c, sq_final_knights_c, sq_final_wizards_c], []))
    place_squads([sq_final_thrall_d, sq_final_alcolyte_d, sq_final_knights_d, sq_final_wizards_d], [])
    sleep_until(squads_dead([sq_final_thrall_d, sq_final_alcolyte_d, sq_final_knights_d, sq_final_wizards_d], []))
    place_squads([sq_final_thrall_e, sq_final_alcolyte_e, sq_final_knights_e, sq_final_wizards_e], [])
    sleep_until(squads_dead([sq_final_thrall_e, sq_final_alcolyte_e, sq_final_knights_e, sq_final_wizards_e], []))
    place_squads([sq_final_ogre_a, sq_final_ogre_b], [])
    sleep_until(squads_dead([sq_final_ogre_a, sq_final_ogre_b], []))
    waves_done = true

def waves_cleared():
    return waves_done

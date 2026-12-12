# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_moon_m7_selection\act_moon_m7_selection\enc_selection_m7.es
#
# The selection chamber: the bundle enc_selection_m7 (slice set 80). Written: the left and right
# twist troopers (sq_twist_left_trooper, sq_twist_right_trooper), the squads one run of the live
# capture serves. Written, ours (the capture serves none of them; the grouping is read from the
# row names): the arena squads (the four wizards with their major wizard actors, the four knights,
# thralls and troopers and the two minion troopers), placed together when the party enters the
# Crota volume, then the oversoul prefab's squad (sp_specops_oversoul.sq_oversoul) once they are
# dead. Stand-in: which actor is Crota and what kills him is not in our data. Not written: the
# rest of the bundle (the twist knights and troopers, the hall's knights and troopers, the cave,
# the deck and its ogre, the boss objective obj_selection_m7_boss, the Crota thrall spawns, the
# flame sequences, the enforcers, the oversoul's crystal, darkness and cast objects, the triggers
# and monitors): one run of the live capture does not serve them and what places them is not in
# the rows.

@activity_bundle("enc_selection_m7")
bool arena_done = false
squad sq_twist_left_trooper
squad sq_twist_right_trooper
squad sq_arena_a_wizard_a
squad sq_arena_a_wizard_b
squad sq_arena_a_wizard_c
squad sq_arena_a_wizard_d
squad sq_arena_a_knight_a
squad sq_arena_a_knight_b
squad sq_arena_a_knight_c
squad sq_arena_a_knight_d
squad sq_arena_a_thrall_a
squad sq_arena_a_thrall_b
squad sq_arena_a_thrall_c
squad sq_arena_a_thrall_d
squad sq_arena_a_trooper_a
squad sq_arena_a_trooper_b
squad sq_arena_a_trooper_c
squad sq_arena_a_trooper_d
squad sq_arena_minion_trooper_a
squad sq_arena_minion_trooper_b
act_moon_m7_selection_oversoul sp_specops_oversoul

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

def place_twist():
    place_squads([sq_twist_left_trooper, sq_twist_right_trooper], [])

def begin_arena():
    sc_arena.wake()

# Stand-in (ours): the arena squads, then the oversoul, are the fight; the capture shows neither, and which actor is Crota is not in our data.
script sc_arena():
    fight([sq_arena_a_wizard_a, sq_arena_a_wizard_b, sq_arena_a_wizard_c, sq_arena_a_wizard_d, sq_arena_a_knight_a, sq_arena_a_knight_b, sq_arena_a_knight_c, sq_arena_a_knight_d, sq_arena_a_thrall_a, sq_arena_a_thrall_b, sq_arena_a_thrall_c, sq_arena_a_thrall_d, sq_arena_a_trooper_a, sq_arena_a_trooper_b, sq_arena_a_trooper_c, sq_arena_a_trooper_d, sq_arena_minion_trooper_a, sq_arena_minion_trooper_b], [])
    sp_specops_oversoul.place_oversoul()
    sleep_until(sp_specops_oversoul.oversoul_dead())
    arena_done = true

def arena_cleared():
    return arena_done

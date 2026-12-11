# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_cosmo_m1_dome_a\act_cosmo_m1_dome_a\bundle_8bd80dbe.es
#
# The sequence bundle 0x8bd80dbe (no name found for it): the Ghost's lines and the music. Written:
# the lines the 56578 reference script starts as soon as the party is ready (seq_d_o1_s018,
# seq_d_o1_s02, seq_d_o2_s015, seq_d_o2_s04 and the music intro seq_m_intro), in its order. The
# first phase calls the methods that start and stop the others the reference's mission starts and
# stops (the first line, the door line and the scan line, the basement line). Not written: the
# music cue seq_m_cue1 and its switch mask (no duration), and the lines the reference starts from
# the dome's other point triggers (seq_d_o3_s01, seq_d_o3_s016, seq_d_o3_s05, seq_m_outro, which
# the reference starts on the far-end trigger the last phase now waits on): not done, the outro is
# not started.

@activity_bundle(0x8bd80dbe)
sequence seq_d_o1_s015
sequence seq_d_o1_s018
sequence seq_d_o1_s02
sequence seq_d_o2_s015
sequence seq_d_o2_s02
sequence seq_d_o2_s03
sequence seq_d_o2_s04
sequence seq_d_o3_s01
sequence seq_d_o3_s012
sequence seq_m_intro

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

def begin_lines():
    seq_d_o1_s018.start()
    seq_d_o1_s02.start()
    seq_d_o2_s015.start()
    seq_d_o2_s04.start()
    seq_m_intro.start()

def first_line():
    sc_ghost_opening.wake()

script sc_ghost_opening():
    sleep(1.3)  # the 56578 reference script's timing
    seq_d_o1_s015.start()

# the line that sends the player to the door, then the scan line once it is done, waiting at most 30 s
# (the 56578 reference script's timeout)
def door_line():
    seq_d_o2_s02.start()
    sc_door_followup.wake()

script sc_door_followup():
    sleep_until_timeout(seq_d_o2_s02.is_done(), 30)
    seq_d_o2_s03.start()

def stop_early_lines():
    seq_d_o1_s018.stop()
    seq_d_o1_s02.stop()
    seq_d_o2_s015.stop()

def basement_line():
    seq_d_o3_s01.stop()
    seq_d_o3_s012.start()

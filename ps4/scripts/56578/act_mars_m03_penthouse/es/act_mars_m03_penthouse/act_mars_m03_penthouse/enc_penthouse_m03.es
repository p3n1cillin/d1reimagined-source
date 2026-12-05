# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_mars_m03_penthouse\act_mars_m03_penthouse\enc_penthouse_m03.es
#
# The penthouse: the encounter of phase_m03_penthouse and phase_m03_penthouse_darkness, in the
# bundle enc_penthouse_m03 (slice set 136). Room 0 to 3: the first room's support, the second
# room's anchor and six supports, two supports of the third, and the last room's three waves with
# a major centurion. Authored from the row names; the order, and which squads come at which
# volume, are ours (the rows say neither). Not written: the courtyard door (object), the squad
# groups (the rows list no children), the second room's exit volume (pt_room2_exit) and the
# encounter's AI objectives.

@activity_bundle("enc_penthouse_m03")
bool waves_done = false
bool major_done = false
trigger_volume tv_room0_entry
player_trigger pt_room0_entry bind(tv_room0_entry)
trigger_volume tv_room1_entry
player_trigger pt_room1_entry bind(tv_room1_entry)
trigger_volume tv_room1_mid
player_trigger pt_room1_mid bind(tv_room1_mid)
trigger_volume tv_room2and3
player_trigger pt_room2and3 bind(tv_room2and3)
trigger_volume tv_room3_whole
player_trigger pt_room3_whole bind(tv_room3_whole)
squad_member sq_room3_wave3_major1__major_centurion
squad sq_room0_support1
squad sq_room1_anchor1
squad sq_room1_support1
squad sq_room1_support2
squad sq_room1_support3
squad sq_room1_support4
squad sq_room1_support5
squad sq_room1_support6
squad sq_room2_support1
squad sq_room2_support2
squad sq_room3_wave1_support1
squad sq_room3_wave1_support2
squad sq_room3_wave1_support3
squad sq_room3_wave2_support1
squad sq_room3_wave2_support2
squad sq_room3_wave2_support3
squad sq_room3_wave3_support1
squad sq_room3_wave3_support2
squad sq_room3_wave3_support3
squad sq_room3_wave3_major1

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

def begin_rooms():
    sc_rooms.wake()

script sc_rooms():
    sleep_until(pt_room0_entry.is_triggered())
    fight([sq_room0_support1], [])
    sleep_until(pt_room1_entry.is_triggered())
    fight([sq_room1_anchor1, sq_room1_support1, sq_room1_support2, sq_room1_support3], [])
    sleep_until(pt_room1_mid.is_triggered())
    fight([sq_room1_support4, sq_room1_support5, sq_room1_support6], [])
    sleep_until(pt_room2and3.is_triggered())
    fight([sq_room2_support1, sq_room2_support2], [])

def begin_room3():
    sc_room3.wake()

script sc_room3():
    sleep_until(pt_room3_whole.is_triggered())
    fight([sq_room3_wave1_support1, sq_room3_wave1_support2, sq_room3_wave1_support3], [])
    fight([sq_room3_wave2_support1, sq_room3_wave2_support2, sq_room3_wave2_support3], [])
    fight([sq_room3_wave3_support1, sq_room3_wave3_support2, sq_room3_wave3_support3], [])
    waves_done = true

def waves_cleared():
    return waves_done

def begin_major():
    sc_major.wake()

script sc_major():
    place_squads([sq_room3_wave3_major1], [])
    wait_fall(sq_room3_wave3_major1__major_centurion)
    major_done = true

def major_dead():
    return major_done

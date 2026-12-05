# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_mars_m05_warbase\act_mars_m05_warbase\enc_rubicon_amb1.es
#
# The Rubicon: the bundle enc_rubicon_amb1 (slice set 160). Written: the squads one run of the
# live capture shows activate on the entry to 160, in that order (the second floor's rear and
# cover squads, then the three countdown squads), and the three triggers (pt_bubble, pt_countdown,
# pt_psions, each behind a volume; the countdown trigger starts the countdown squads, read from
# the name, ours; the other two are declared and not waited on). The other squads of the bundle
# never changed in that run and are not placed; the dynamics, sequences, firing areas, drop
# assault paths and squad groups are not written.

@activity_bundle("enc_rubicon_amb1")
trigger_volume tv_bubble
player_trigger pt_bubble bind(tv_bubble)
trigger_volume tv_countdown
player_trigger pt_countdown bind(tv_countdown)
trigger_volume tv_psions
player_trigger pt_psions bind(tv_psions)
squad sq_second_floor_rear
squad sq_second_floor_cover
squad sq_countdown_1_a
squad sq_countdown_1_b
squad sq_countdown_1_c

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

def begin_rubicon():
    sc_rubicon.wake()

# The squads in the order one run of the live capture shows them activate; the countdown trigger is read from the name (ours).
script sc_rubicon():
    place_squads([sq_second_floor_rear, sq_second_floor_cover], [])
    sleep_until(pt_countdown.is_triggered())
    place_squads([sq_countdown_1_a, sq_countdown_1_b, sq_countdown_1_c], [])

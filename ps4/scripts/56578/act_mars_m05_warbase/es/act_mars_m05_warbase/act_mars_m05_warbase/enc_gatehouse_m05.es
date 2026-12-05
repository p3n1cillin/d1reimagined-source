# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_mars_m05_warbase\act_mars_m05_warbase\enc_gatehouse_m05.es
#
# The gatehouse: the bundle enc_gatehouse_m05 (slice set 72). Written: the three waves and the
# mini-boss with its backup, the squads one run of the live capture shows activate on the entry to
# 72, in that order, and the bubble trigger (declared and not waited on). The exit squads, the
# doors, the dynamics, the wave announcement sequences and nav points are not written. Each group
# is placed once the one before is dead (ours).

@activity_bundle("enc_gatehouse_m05")
bool waves_done = false
trigger_volume tv_bubble
player_trigger pt_bubble bind(tv_bubble)
squad sq_wave_1_a
squad sq_wave_1_b
squad sq_wave_2_a
squad sq_wave_2_b
squad sq_wave_3_a
squad sq_wave_3_b
squad sq_miniboss
squad sq_miniboss_backup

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

# The groups in the order one run of the live capture shows them activate; each is placed once the one before is dead (ours).
script sc_waves():
    fight([sq_wave_1_a, sq_wave_1_b], [])
    fight([sq_wave_2_a, sq_wave_2_b], [])
    fight([sq_wave_3_a, sq_wave_3_b], [])
    fight([sq_miniboss, sq_miniboss_backup], [])
    sleep_until(squads_dead([sq_wave_1_a, sq_wave_1_b, sq_wave_2_a, sq_wave_2_b, sq_wave_3_a, sq_wave_3_b, sq_miniboss, sq_miniboss_backup], []))
    waves_done = true

def waves_cleared():
    return waves_done

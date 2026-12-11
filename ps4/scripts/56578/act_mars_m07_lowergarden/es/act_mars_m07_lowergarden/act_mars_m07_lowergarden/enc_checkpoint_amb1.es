# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_mars_m07_lowergarden\act_mars_m07_lowergarden\enc_checkpoint_amb1.es
#
# The Cabal checkpoint's ambush: the bundle enc_checkpoint_amb1 (slice set 24). Written: the two
# psion squads one run of the live capture shows activate on the entry to 24, and the bunker
# trigger (pt_bunker, behind tv_bunker; declared and not waited on). The road and bunker
# legionaries and the phalanx never changed in that run and are not placed; the dynamic objects,
# the monitor, the location and the globals are not written.

@activity_bundle("enc_checkpoint_amb1")
bool bunker_done = false
trigger_volume tv_bunker
player_trigger pt_bunker bind(tv_bunker)
squad sq_bunker_psion_a
squad sq_bunker_psion_b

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

def begin_bunker():
    sc_bunker_psions.wake()

script sc_bunker_psions():
    place_squads([sq_bunker_psion_a, sq_bunker_psion_b], [])
    sleep_until(squads_dead([sq_bunker_psion_a, sq_bunker_psion_b], []))
    bunker_done = true

def bunker_cleared():
    return bunker_done

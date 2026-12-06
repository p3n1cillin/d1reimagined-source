# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_hound\mission_hound\bundle_d8f569fa.es
#
# The bluff: the bundle 0xd8f569fa (slice set 8; no name found for it). Written: its five squads
# (two Vandal squads and three shank squads). Not written: the shield barrier, the enemy objective
# and the three triggers (their volumes carry other names).

@activity_bundle(0xd8f569fa)
bool bluff_done = false
squad hound_bluff_ext_vandal_2_squad
squad hound_bluff_ext_shank_1_squad
squad hound_bluff_ext_shank_3_squad
squad hound_bluff_ext_shank_3_squad_2
squad hound_bluff_ext_vandal_3_squad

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

def begin_bluff():
    sc_bluff.wake()

script sc_bluff():
    place_squads([hound_bluff_ext_vandal_2_squad, hound_bluff_ext_shank_1_squad, hound_bluff_ext_shank_3_squad, hound_bluff_ext_shank_3_squad_2, hound_bluff_ext_vandal_3_squad], [])
    sleep_until(squads_dead([hound_bluff_ext_vandal_2_squad, hound_bluff_ext_shank_1_squad, hound_bluff_ext_shank_3_squad, hound_bluff_ext_shank_3_squad_2, hound_bluff_ext_vandal_3_squad], []))
    bluff_done = true

def bluff_cleared():
    return bluff_done

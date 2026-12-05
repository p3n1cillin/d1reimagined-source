# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_touchdown\mission_touchdown\bundle_0c6ea3a4.es
#
# The assault: the encounter of phase_touchdown_secure_breech, in the bundle 0x0c6ea3a4 (no name
# found for it). Written: the ten Cabal squads (cabal_w1s1..5 and cabal_w2s1..5), served by the
# capture to the end of the mission. Not written: the Hive squads, the cutters and the goliath
# with their pilots, the kickoff and approach triggers. Authored from the row names.

@activity_bundle(0x0c6ea3a4)
bool assault_done = false
squad cabal_w1s1_squad
squad cabal_w1s2_squad
squad cabal_w1s3_squad
squad cabal_w1s4_squad
squad cabal_w1s5_squad
squad cabal_w2s1_squad
squad cabal_w2s2_squad
squad cabal_w2s3_squad
squad cabal_w2s4_squad
squad cabal_w2s5_squad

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

def begin_assault():
    sc_assault.wake()

script sc_assault():
    fight([cabal_w1s1_squad, cabal_w1s2_squad, cabal_w1s3_squad, cabal_w1s4_squad, cabal_w1s5_squad, cabal_w2s1_squad, cabal_w2s2_squad, cabal_w2s3_squad, cabal_w2s4_squad, cabal_w2s5_squad], [])
    assault_done = true

def assault_cleared():
    return assault_done

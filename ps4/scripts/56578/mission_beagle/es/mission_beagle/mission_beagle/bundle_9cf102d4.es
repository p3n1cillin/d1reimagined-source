# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_beagle\mission_beagle\bundle_9cf102d4.es
#
# The rocketyard: the bundle 0x9cf102d4 (slice set 112; no name found for it). Written: its 19
# squads (two initial Hive squads and two Hive squads; the Fallen Vandal squad, the three Fallen
# squads, the Vandal reinforcement squad, the five Fallen reinforcement squads and the five ambush
# Vandal squads) and its welder-area trigger (pt_welderarea, with volume), declared and not waited
# on. Which of them the Hive objective and which the hostiles objective counts is inferred from
# the names (ours). Not written: the laser wall and blocker, the Hive attack object, the two
# objectives: nothing says what places them.

@activity_bundle(0x9cf102d4)
bool hive_done = false
bool hostiles_done = false
trigger_volume tv_welderarea
player_trigger pt_welderarea bind(tv_welderarea)
static_array<squad, 2> sq_initial_hive
static_array<squad, 2> sq_hive
squad sq_fallen_vandals_1
static_array<squad, 3> sq_fallen
squad sq_fallen_vandals_reinforce_1
static_array<squad, 5> sq_fallen_reinforce
squad sq_fallen_ambush_vandal_1
squad sq_fallen_ambush_vandal_2
squad sq_fallen_ambush_vandal_3
squad sq_fallen_ambush_vandal_4
squad sq_fallen_ambush_vandal_5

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

def begin_hive():
    sc_hive.wake()

script sc_hive():
    place_squads([], [sq_initial_hive])
    sleep_until(squads_dead([], [sq_initial_hive]))
    place_squads([], [sq_hive])
    sleep_until(squads_dead([], [sq_hive]))
    hive_done = true

def hive_cleared():
    return hive_done

def begin_hostiles():
    sc_hostiles.wake()

script sc_hostiles():
    place_squads([sq_fallen_vandals_1], [sq_fallen])
    sleep_until(squads_dead([sq_fallen_vandals_1], [sq_fallen]))
    place_squads([sq_fallen_vandals_reinforce_1], [sq_fallen_reinforce])
    sleep_until(squads_dead([sq_fallen_vandals_reinforce_1], [sq_fallen_reinforce]))
    place_squads([sq_fallen_ambush_vandal_1, sq_fallen_ambush_vandal_2, sq_fallen_ambush_vandal_3, sq_fallen_ambush_vandal_4, sq_fallen_ambush_vandal_5], [])
    sleep_until(squads_dead([sq_fallen_ambush_vandal_1, sq_fallen_ambush_vandal_2, sq_fallen_ambush_vandal_3, sq_fallen_ambush_vandal_4, sq_fallen_ambush_vandal_5], []))
    hostiles_done = true

def hostiles_cleared():
    return hostiles_done

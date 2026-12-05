# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_topknot\mission_topknot\bundle_71a2d9c5.es
#
# The wall: the bundle 0x71a2d9c5 (slice set 152; no name found for it). Written: the squads one
# run of the live capture shows change after the party enters slice 152, in eight steps in that
# order (the Cabal minion, the two Hive minions and anchor together; then one Hive minion at a
# time; then the Taken minion and anchor, the first turret and summoner, the second minion and the
# second turret). Not written: the second Cabal anchor, the fifth Hive minion, the Taken major,
# the second anchor and summoner, the blight spawners, the gateway prefab, the gateway device, the
# approach triggers and the assault objective: one run of the live capture does not show them
# change and what places them is not in the rows.

@activity_bundle(0x71a2d9c5)
bool assault_done = false
squad cabal_minion1_squad
squad hive_minion2_squad
squad hive_anchor1_squad
squad hive_minion1_squad
squad hive_minion3_squad
squad hive_minion4_squad
squad taken_minion1_squad
squad taken_anchor1_squad
squad taken_turret1_squad
squad taken_summon1_squad
squad taken_minion2_squad
squad taken_turret2_squad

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

# The squads in the eight steps one run of the live capture shows them change; the placement and the wait between steps are ours, the order is capture.
script sc_assault():
    place_squads([cabal_minion1_squad, hive_minion2_squad, hive_anchor1_squad], [])
    sleep_until(squads_dead([cabal_minion1_squad, hive_minion2_squad, hive_anchor1_squad], []))
    place_squads([hive_minion1_squad], [])
    sleep_until(squads_dead([hive_minion1_squad], []))
    place_squads([hive_minion3_squad], [])
    sleep_until(squads_dead([hive_minion3_squad], []))
    place_squads([hive_minion4_squad], [])
    sleep_until(squads_dead([hive_minion4_squad], []))
    place_squads([taken_minion1_squad, taken_anchor1_squad], [])
    sleep_until(squads_dead([taken_minion1_squad, taken_anchor1_squad], []))
    place_squads([taken_turret1_squad, taken_summon1_squad], [])
    sleep_until(squads_dead([taken_turret1_squad, taken_summon1_squad], []))
    place_squads([taken_minion2_squad], [])
    sleep_until(squads_dead([taken_minion2_squad], []))
    place_squads([taken_turret2_squad], [])
    sleep_until(squads_dead([taken_turret2_squad], []))
    assault_done = true

def assault_cleared():
    return assault_done

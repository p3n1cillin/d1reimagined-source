# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_toaster\mission_toaster\bundle_438dbb7b.es
#
# The hold: the bundle 0x438dbb7b (slice set 96; no name found for it). Written: the squads one
# run of the live capture shows change after the party enters slice 96, in four steps in that
# order (the first guard and the first Hive minions and anchor; the second guard; the two officers
# and the third guard; the other Hive minions and anchor). Not written: the third anchor, the
# assassinate objective, the monitors of the bundle, the hold trigger, the assassinate kickoff,
# shortcut and shift triggers: one run of the live capture does not show them change and what
# places them is not in the rows.

@activity_bundle(0x438dbb7b)
bool hold_done = false
squad guard01_squad
squad minion_hive01_squad
squad minion_hive02_squad
squad minion_hive03_squad
squad anchor_hive01_squad
squad guard02_squad
squad officer01_squad
squad officer02_squad
squad guard03_squad
squad minion_hive04_squad
squad minion_hive05_squad
squad minion_hive06_squad
squad anchor_hive02_squad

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

def begin_hold():
    sc_hold.wake()

# The squads in the four steps one run of the live capture shows them change; the placement and the wait between steps are ours, the order is capture.
script sc_hold():
    place_squads([guard01_squad, minion_hive01_squad, minion_hive02_squad, minion_hive03_squad, anchor_hive01_squad], [])
    sleep_until(squads_dead([guard01_squad, minion_hive01_squad, minion_hive02_squad, minion_hive03_squad, anchor_hive01_squad], []))
    place_squads([guard02_squad], [])
    sleep_until(squads_dead([guard02_squad], []))
    place_squads([officer01_squad, officer02_squad, guard03_squad], [])
    sleep_until(squads_dead([officer01_squad, officer02_squad, guard03_squad], []))
    place_squads([minion_hive04_squad, minion_hive05_squad, minion_hive06_squad, anchor_hive02_squad], [])
    sleep_until(squads_dead([minion_hive04_squad, minion_hive05_squad, minion_hive06_squad, anchor_hive02_squad], []))
    hold_done = true

def hold_cleared():
    return hold_done

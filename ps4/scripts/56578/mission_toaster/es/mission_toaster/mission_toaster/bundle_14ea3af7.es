# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_toaster\mission_toaster\bundle_14ea3af7.es
#
# The deck: the bundle 0x14ea3af7 (slice set 88; no name found for it). Written: the squads one
# run of the live capture shows change after the party enters slice 88, in eleven steps in that
# order (the guards and intruders in four steps, the Taken ultra, the first Fallen wave in two
# steps, the second wave's Cabal in two steps with the first Hive wave and its summon, then the
# second and third Hive waves). Not written: the blight objects and spawn points, the Taken effect
# object, the immune hop-on and filter, the defend objective and the kickoff, fallback and deck
# triggers, the summon squads of the second and third Hive waves: one run of the live capture does
# not show them change and what places them is not in the rows.

@activity_bundle(0x14ea3af7)
bool defence_done = false
squad guard1_squad
squad intruder1_squad
squad guard2_squad
squad guard7_squad
squad intruder2_squad
squad guard3_squad
squad guard4_squad
squad guard5_squad
squad guard6_squad
squad taken_ultra_squad
squad wave1_fallen1_squad
squad wave1_fallen2_squad
squad wave1_fallen3_squad
squad wave1_fallen4_squad
squad wave1_fallen5_squad
squad wave1_fallen6_squad
squad wave2_cabal1_squad
squad wave2_cabal3_squad
squad wave2_cabal4_squad
squad wave2_cabal2_squad
squad wave2_cabal5_squad
squad wave2_cabal6_squad
squad wave3_hive1_squad
squad wave3_hive1_summon_squad
squad wave3_hive2_squad
squad wave3_hive3_squad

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

def begin_defence():
    sc_defence.wake()

# The squads in the eleven steps one run of the live capture shows them change; the placement and the wait between steps are ours, the order is capture.
script sc_defence():
    place_squads([guard1_squad, intruder1_squad], [])
    sleep_until(squads_dead([guard1_squad, intruder1_squad], []))
    place_squads([guard2_squad, guard7_squad, intruder2_squad], [])
    sleep_until(squads_dead([guard2_squad, guard7_squad, intruder2_squad], []))
    place_squads([guard3_squad, guard4_squad], [])
    sleep_until(squads_dead([guard3_squad, guard4_squad], []))
    place_squads([guard5_squad, guard6_squad], [])
    sleep_until(squads_dead([guard5_squad, guard6_squad], []))
    place_squads([taken_ultra_squad], [])
    sleep_until(squads_dead([taken_ultra_squad], []))
    place_squads([wave1_fallen1_squad, wave1_fallen2_squad, wave1_fallen3_squad], [])
    sleep_until(squads_dead([wave1_fallen1_squad, wave1_fallen2_squad, wave1_fallen3_squad], []))
    place_squads([wave1_fallen4_squad, wave1_fallen5_squad, wave1_fallen6_squad], [])
    sleep_until(squads_dead([wave1_fallen4_squad, wave1_fallen5_squad, wave1_fallen6_squad], []))
    place_squads([wave2_cabal1_squad, wave2_cabal3_squad, wave2_cabal4_squad], [])
    sleep_until(squads_dead([wave2_cabal1_squad, wave2_cabal3_squad, wave2_cabal4_squad], []))
    place_squads([wave2_cabal2_squad, wave2_cabal5_squad, wave2_cabal6_squad, wave3_hive1_squad, wave3_hive1_summon_squad], [])
    sleep_until(squads_dead([wave2_cabal2_squad, wave2_cabal5_squad, wave2_cabal6_squad, wave3_hive1_squad, wave3_hive1_summon_squad], []))
    place_squads([wave3_hive2_squad], [])
    sleep_until(squads_dead([wave3_hive2_squad], []))
    place_squads([wave3_hive3_squad], [])
    sleep_until(squads_dead([wave3_hive3_squad], []))
    defence_done = true

def defence_cleared():
    return defence_done

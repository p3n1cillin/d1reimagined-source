# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_pact\mission_pact\bundle_61b048de.es
#
# The refinery: the bundle 0x61b048de (slice set 152; no name found for it). Written: the eight
# squads one run of the live capture shows change, in that order (sq_fallen_strike01,
# sq_hive_strike01 and 02, sq_hive_pod01, sq_hive_runners01, sq_fallen_pod01, sq_hive_guards01,
# sq_fallen_guards01), and the two spawn triggers it crosses (pt_hive_faction_spawn,
# pt_servitor_spawn), declared (what each gates is not observed). Not written: the Fallen strike
# 02, pod 02 and guards 02, the servitor, the Hive pod 02, the runner monitors, the Hive runners'
# volumes and the two objective rows: one run of the live capture does not show them change and
# what places them is not in the rows.

@activity_bundle(0x61b048de)
bool fight_done = false
trigger_volume tv_hive_faction_spawn
player_trigger pt_hive_faction_spawn bind(tv_hive_faction_spawn)
trigger_volume tv_servitor_spawn
player_trigger pt_servitor_spawn bind(tv_servitor_spawn)
squad sq_fallen_strike01
squad sq_hive_strike01
squad sq_hive_strike02
squad sq_hive_pod01
squad sq_hive_runners01
squad sq_fallen_pod01
squad sq_hive_guards01
squad sq_fallen_guards01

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

def begin_fight():
    sc_fight.wake()

# The squads in the order one run of the live capture shows them change; the placement is ours, the order is capture.
script sc_fight():
    place_squads([sq_fallen_strike01], [])
    place_squads([sq_hive_strike01], [])
    place_squads([sq_hive_strike02], [])
    place_squads([sq_hive_pod01], [])
    place_squads([sq_hive_runners01], [])
    place_squads([sq_fallen_pod01], [])
    place_squads([sq_hive_guards01], [])
    place_squads([sq_fallen_guards01], [])
    sleep_until(squads_dead([sq_fallen_strike01, sq_hive_strike01, sq_hive_strike02, sq_hive_pod01, sq_hive_runners01, sq_fallen_pod01, sq_hive_guards01, sq_fallen_guards01], []))
    fight_done = true

def fight_cleared():
    return fight_done

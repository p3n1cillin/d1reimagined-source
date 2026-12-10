# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_microwave\mission_microwave\bundle_d46e0aaa.es
#
# The airfield: the bundle 0xd46e0aaa (slice set 0; no name found for it). Written: the squads of
# encounters a and b (the primary, secondary and anchor squads of a; the centurion, knight and
# phalanx squads of b), the Taken effect object and the two encounter triggers with their volumes.
# Encounter a is fought before b and inside an encounter the squads in the order primary,
# secondary, anchor (ours: inferred from the names). Not written: the firing areas and influencer
# sets, the squad groups, the psion utility, the objectives and the phalanx advance and kill
# volumes: nothing says what places them.

@activity_bundle(0xd46e0aaa)
bool a_done = false
bool b_done = false
trigger_volume encounter_a_trigger_volume
player_trigger encounter_a_trigger bind(encounter_a_trigger_volume)
trigger_volume encounter_b_trigger_volume
player_trigger encounter_b_trigger bind(encounter_b_trigger_volume)
object taken_fx_object
static_array<squad, 1> encounter_a_primary_squads
static_array<squad, 2> encounter_a_secondary_squads
static_array<squad, 2> encounter_a_anchor_squads
squad encounter_b_centurion_squad
static_array<squad, 2> encounter_b_knight_squads
squad encounter_b_phalanx_squad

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

def begin_a():
    sc_a.wake()

script sc_a():
    taken_fx_object.create()
    sleep_until(encounter_a_trigger.is_triggered())
    place_squads([], [encounter_a_primary_squads])
    sleep_until(squads_dead([], [encounter_a_primary_squads]))
    place_squads([], [encounter_a_secondary_squads])
    sleep_until(squads_dead([], [encounter_a_secondary_squads]))
    place_squads([], [encounter_a_anchor_squads])
    sleep_until(squads_dead([], [encounter_a_anchor_squads]))
    a_done = true

def a_cleared():
    return a_done

def begin_b():
    sc_b.wake()

script sc_b():
    sleep_until(encounter_b_trigger.is_triggered())
    place_squads([encounter_b_centurion_squad], [encounter_b_knight_squads])
    sleep_until(squads_dead([encounter_b_centurion_squad], [encounter_b_knight_squads]))
    place_squads([encounter_b_phalanx_squad], [])
    sleep_until(squads_dead([encounter_b_phalanx_squad], []))
    b_done = true

def b_cleared():
    return b_done

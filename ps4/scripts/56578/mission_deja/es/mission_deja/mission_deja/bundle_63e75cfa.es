# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_deja\mission_deja\bundle_63e75cfa.es
#
# The strength: the bundle 0x63e75cfa (slice set 88; no name found for it). Written: the squads
# one run of the live capture shows change, in that order: ambient skirmisher 0, ambient hunter 0
# and the ambient wizard squad; then, on the return to slice 88, the A, B and C ambush squads
# together. Not written: the other ambient skirmishers and hunter, the doors' devices and locks,
# the keys and receptacles, the first-door monitor and ghost link, the ambush triggers and
# volumes, the objective rows, the Taken fx object, the kill volumes, the trooper utility objects
# and the squad groups: one run of the live capture does not show them change and what places them
# is not in the rows.

@activity_bundle(0x63e75cfa)
bool ambient_done = false
bool ambush_done = false
static_array<squad, 3> ambient_skirmisher_squads
static_array<squad, 2> ambient_hunter_squads
squad ambient_wizard_squad
static_array<squad, 1> ambush_a_anchor_squads
static_array<squad, 3> ambush_a_skirmisher_squads
static_array<squad, 1> ambush_a_turret_squads
static_array<squad, 1> ambush_b_skirmisher_squads
static_array<squad, 1> ambush_b_turret_squads
static_array<squad, 2> ambush_b_suppressor_squads
static_array<squad, 2> ambush_b_hunter_squads
static_array<squad, 1> ambush_b_orb_guardian_squads
static_array<squad, 2> ambush_c_orb_guardian_squads
static_array<squad, 1> ambush_c_hunter_squads
static_array<squad, 8> ambush_c_skirmisher_squads
static_array<squad, 2> ambush_c_suppressor_squads
static_array<squad, 1> ambush_c_wizard_squads
static_array<squad, 1> ambush_c_turret_squads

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

def begin_ambient():
    sc_ambient.wake()

script sc_ambient():
    place_squads([ambient_skirmisher_squads[0]], [])
    place_squads([ambient_hunter_squads[0]], [])
    place_squads([ambient_wizard_squad], [])
    ambient_done = true

def ambient_cleared():
    return ambient_done

def begin_ambush():
    sc_ambush.wake()

script sc_ambush():
    place_squads([], [ambush_a_anchor_squads, ambush_a_skirmisher_squads, ambush_a_turret_squads, ambush_b_skirmisher_squads, ambush_b_turret_squads, ambush_b_suppressor_squads, ambush_b_hunter_squads, ambush_b_orb_guardian_squads, ambush_c_orb_guardian_squads, ambush_c_hunter_squads, ambush_c_skirmisher_squads, ambush_c_suppressor_squads, ambush_c_wizard_squads, ambush_c_turret_squads])
    ambush_done = true

def ambush_cleared():
    return ambush_done

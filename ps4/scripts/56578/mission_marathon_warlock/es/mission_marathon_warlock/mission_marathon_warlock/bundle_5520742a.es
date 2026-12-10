# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_marathon_warlock\mission_marathon_warlock\bundle_5520742a.es
#
# The encounters: the bundle 0x5520742a (slice set 0; no name found for it). Written: the ambient
# squads (the rear and the interior), encounters 0, 1 and 2 (their fodder squads and dropship
# squads), the infinite-cycle squads of the left and the right (with their dropships), the seekers
# (with their dropships) and the spawn trigger with its volume. Encounters 0, 1 and 2 in that
# order (1 after the spawn trigger), the dropships placed before the squads and not waited on, and
# the cycle and the seekers placed and left running are ours (inferred from the names). Not
# written: the pilots, the infinite super hop-on, the cycle monitors, the firing areas and
# influencer sets, the dropship squad groups, the encounter volumes and the objectives: nothing
# says what places them.

@activity_bundle(0x5520742a)
bool ambient_done = false
bool e0_done = false
bool e1_done = false
bool e2_done = false
bool cycle_done = false
bool seekers_done = false
trigger_volume _tr_spawn_encounter
player_trigger pt_spawn_encounters_1_2 bind(_tr_spawn_encounter)
squad _sq_ambient_rear
squad _sq_ambient_interior_fodder_goblins
squad _sq_ambient_interior_fodder_harpies
squad _sq_dropship_encounter_0_fodder
squad _sq_encounter_0_fodder_a
squad _sq_encounter_0_fodder_b
squad _sq_dropship_encounter_1_fodder_a
squad _sq_dropship_encounter_1_fodder_b
squad _sq_dropship_encounter_1_fodder_c
squad _sq_encounter_1_fodder_a
squad _sq_encounter_1_fodder_b
squad _sq_encounter_1_fodder_c
squad _sq_dropship_encounter_2_fodder_ab
squad _sq_dropship_encounter_2_fodder_c
squad _sq_encounter_2_fodder_a
squad _sq_encounter_2_fodder_b
squad _sq_encounter_2_fodder_c
squad _sq_encounter_infinite_cycle_left_minotaur
squad _sq_encounter_infinite_cycle_left_rear_goblins
squad _sq_encounter_infinite_cycle_left_front_harpies
squad _sq_encounter_infinite_cycle_right_rear_goblins
squad _sq_encounter_infinite_cycle_right_bottom_goblins
squad _sq_encounter_infinite_cycle_right_hobgoblins
squad _sq_dropship_encounter_infinite_cycle_left_minotaur
squad _sq_dropship_encounter_infinite_cycle_left_rear_goblins
squad _sq_dropship_encounter_infinite_cycle_left_front_harpies
squad _sq_dropship_encounter_infinite_cycle_right_rear_goblins
squad _sq_dropship_encounter_infinite_cycle_right_bottom_goblins
squad _sq_dropship_encounter_infinite_cycle_right_hogoblins
static_array<squad, 2> _sq_seekers
squad _sq_dropship_seekers_1
squad _sq_dropship_seekers_2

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
    place_squads([_sq_ambient_rear, _sq_ambient_interior_fodder_goblins, _sq_ambient_interior_fodder_harpies], [])
    ambient_done = true

def ambient_cleared():
    return ambient_done

def begin_e0():
    sc_e0.wake()

script sc_e0():
    place_squads([_sq_dropship_encounter_0_fodder], [])
    place_squads([_sq_encounter_0_fodder_a, _sq_encounter_0_fodder_b], [])
    sleep_until(squads_dead([_sq_encounter_0_fodder_a, _sq_encounter_0_fodder_b], []))
    e0_done = true

def e0_cleared():
    return e0_done

def begin_e1():
    sc_e1.wake()

script sc_e1():
    sleep_until(pt_spawn_encounters_1_2.is_triggered())
    place_squads([_sq_dropship_encounter_1_fodder_a, _sq_dropship_encounter_1_fodder_b, _sq_dropship_encounter_1_fodder_c], [])
    place_squads([_sq_encounter_1_fodder_a, _sq_encounter_1_fodder_b, _sq_encounter_1_fodder_c], [])
    sleep_until(squads_dead([_sq_encounter_1_fodder_a, _sq_encounter_1_fodder_b, _sq_encounter_1_fodder_c], []))
    e1_done = true

def e1_cleared():
    return e1_done

def begin_e2():
    sc_e2.wake()

script sc_e2():
    place_squads([_sq_dropship_encounter_2_fodder_ab, _sq_dropship_encounter_2_fodder_c], [])
    place_squads([_sq_encounter_2_fodder_a, _sq_encounter_2_fodder_b, _sq_encounter_2_fodder_c], [])
    sleep_until(squads_dead([_sq_encounter_2_fodder_a, _sq_encounter_2_fodder_b, _sq_encounter_2_fodder_c], []))
    e2_done = true

def e2_cleared():
    return e2_done

def begin_cycle():
    sc_cycle.wake()

script sc_cycle():
    place_squads([_sq_encounter_infinite_cycle_left_minotaur, _sq_encounter_infinite_cycle_left_rear_goblins, _sq_encounter_infinite_cycle_left_front_harpies, _sq_encounter_infinite_cycle_right_rear_goblins, _sq_encounter_infinite_cycle_right_bottom_goblins, _sq_encounter_infinite_cycle_right_hobgoblins, _sq_dropship_encounter_infinite_cycle_left_minotaur, _sq_dropship_encounter_infinite_cycle_left_rear_goblins, _sq_dropship_encounter_infinite_cycle_left_front_harpies, _sq_dropship_encounter_infinite_cycle_right_rear_goblins, _sq_dropship_encounter_infinite_cycle_right_bottom_goblins, _sq_dropship_encounter_infinite_cycle_right_hogoblins], [])
    cycle_done = true

def cycle_cleared():
    return cycle_done

def begin_seekers():
    sc_seekers.wake()

script sc_seekers():
    place_squads([_sq_dropship_seekers_1, _sq_dropship_seekers_2], [_sq_seekers])
    seekers_done = true

def seekers_cleared():
    return seekers_done

# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_omen\mission_omen\bundle_66bd8c9f.es
#
# The Cabal ship: the bundle 0x66bd8c9f (slice set 8; no name found for it). Written: the squads
# one run of the live capture shows change, in that order: the initial Cabal squads (center,
# center deep, left, right), the initial Hive squads (center left, center right, left, right, rear
# anchor), the Hive thralls (left, center, right), the drop troops, the Cabal dropship, the Hive
# center reinforcements, and the miniboss with the two advance fodder squads. Not written: the
# second-tier squads (_t2), the rearguard phalanx, the invulnerability and half-damage hop-ons and
# filters, the two objective rows, the dropship's entry and exit command scripts and the firing
# areas and squad groups: one run of the live capture does not show them change and what places
# them is not in the rows.

@activity_bundle(0x66bd8c9f)
bool fight_done = false
squad sq_cabal_initial_center
squad sq_cabal_initial_center_deep
squad sq_cabal_initial_left
squad sq_cabal_initial_right
squad sq_hive_initial_center_left
squad sq_hive_initial_center_right
squad sq_hive_initial_left
squad sq_hive_initial_right
squad sq_hive_initial_rear_anchor
squad sq_hive_thrall_left
squad sq_hive_thrall_center
squad sq_hive_thrall_right
squad sq_cabal_drop_troops
squad sq_cabal_dropship
squad sq_hive_center_reinforcements
squad sq_cabal_miniboss
squad sq_cabal_advance_fodder_left
squad sq_cabal_advance_fodder_right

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
    place_squads([sq_cabal_initial_center], [])
    place_squads([sq_cabal_initial_center_deep], [])
    place_squads([sq_cabal_initial_left], [])
    place_squads([sq_cabal_initial_right], [])
    place_squads([sq_hive_initial_center_left], [])
    place_squads([sq_hive_initial_center_right], [])
    place_squads([sq_hive_initial_left], [])
    place_squads([sq_hive_initial_right], [])
    place_squads([sq_hive_initial_rear_anchor], [])
    place_squads([sq_hive_thrall_left], [])
    place_squads([sq_hive_thrall_center], [])
    place_squads([sq_hive_thrall_right], [])
    place_squads([sq_cabal_drop_troops], [])
    place_squads([sq_cabal_dropship], [])
    place_squads([sq_hive_center_reinforcements], [])
    sleep_until(squads_dead([sq_cabal_initial_center, sq_cabal_initial_center_deep, sq_cabal_initial_left, sq_cabal_initial_right, sq_hive_initial_center_left, sq_hive_initial_center_right, sq_hive_initial_left, sq_hive_initial_right, sq_hive_initial_rear_anchor, sq_hive_thrall_left, sq_hive_thrall_center, sq_hive_thrall_right, sq_cabal_drop_troops, sq_cabal_dropship, sq_hive_center_reinforcements], []))
    fight_done = true

def fight_cleared():
    return fight_done

def place_advance():
    place_squads([sq_cabal_miniboss], [])
    place_squads([sq_cabal_advance_fodder_left], [])
    place_squads([sq_cabal_advance_fodder_right], [])

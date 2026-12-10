# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_word\mission_word\bundle_6387377f.es
#
# The clues: the bundle 0x6387377f (slice set 136; no name found for it). Written: the nine hive
# squads of the containers (the array sq_dock_hive), placed together (ours). Not written: the nine
# container doors and their action points, the explosion sequence, the ghost scan, axe and lock
# objects, the two clue loot rows, the clues objective, the squad group, the firing areas and
# influencer sets: nothing says what places them.

@activity_bundle(0x6387377f)
bool clues_done = false
static_array<squad, 9> sq_dock_hive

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

def begin_clues():
    sc_clues.wake()

script sc_clues():
    place_squads([], [sq_dock_hive])
    sleep_until(squads_dead([], [sq_dock_hive]))
    clues_done = true

def clues_cleared():
    return clues_done

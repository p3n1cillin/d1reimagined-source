# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_elevator\mission_elevator\bundle_4a0f2dd9.es
#
# The blast: the bundle 0x4a0f2dd9 (slice set 16; no name found for it). Written: the squads one
# run of the live capture shows change, in that order: the Fallen dropship squad; the left and
# right Taken snipers; the left and right Taken squads; the centre anchor. Not written: the
# initial Fallen and Taken squads, the mid snipers, the skiff, the blight prefabs, the schism loop
# objects, the Taken fx object, the blight trigger, the dropship's entry and exit paths, the
# firing areas and the squad groups: one run of the live capture does not show them change and
# what places them is not in the rows.

@activity_bundle(0x4a0f2dd9)
bool start_done = false
bool second_done = false
squad dropship_fallen_squad
squad taken_sniper_left_squad
squad taken_sniper_right_squad
squad taken_left_squad01
squad taken_right_squad01
squad center_anchor_squad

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

def begin_start():
    sc_start.wake()

script sc_start():
    place_squads([dropship_fallen_squad], [])
    place_squads([taken_sniper_left_squad, taken_sniper_right_squad], [])
    start_done = true

def start_cleared():
    return start_done

def begin_second():
    sc_second.wake()

script sc_second():
    place_squads([taken_left_squad01, taken_right_squad01], [])
    sleep_until(squads_dead([taken_left_squad01, taken_right_squad01], []))
    place_squads([center_anchor_squad], [])
    sleep_until(squads_dead([center_anchor_squad], []))
    second_done = true

def second_cleared():
    return second_done

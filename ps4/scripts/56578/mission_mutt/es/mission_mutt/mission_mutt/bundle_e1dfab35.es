# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_mutt\mission_mutt\bundle_e1dfab35.es
#
# The pit: the bundle 0xe1dfab35 (slice set 64; no name found for it). Written: its four squads
# (the pit captain, infantry and two Vandal drop squads) and its alert trigger is not written (its
# volume carries another name). Not written: the grotto objective.

@activity_bundle(0xe1dfab35)
bool pit_done = false
squad pit_inf01_squad
squad pit_captain01_squad
squad pit_vandal_drop01_squad
squad pit_vandal_drop02_squad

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

def begin_pit():
    sc_pit.wake()

script sc_pit():
    place_squads([pit_inf01_squad, pit_captain01_squad], [])
    place_squads([pit_vandal_drop01_squad, pit_vandal_drop02_squad], [])
    pit_done = true

def pit_cleared():
    return pit_done

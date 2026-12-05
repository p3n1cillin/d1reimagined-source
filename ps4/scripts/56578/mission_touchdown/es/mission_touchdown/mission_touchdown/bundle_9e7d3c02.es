# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_touchdown\mission_touchdown\bundle_9e7d3c02.es
#
# The breech defence: the encounter of phase_touchdown_goto_breech, in the bundle 0x9e7d3c02 (no
# name found for it). Written: the breech task's squads (breech_d1_squad, breech_anchor1_squad,
# breech_anchor2_squad, breech_minion1_squad), served by the capture from the start until slice 8
# loads. Not written: the gateway, passage, wall, shroud, transept and null squads, the turrets,
# the summons, the triggers and the defend objective's devices. Authored from the row names.

@activity_bundle(0x9e7d3c02)
squad breech_d1_squad
squad breech_anchor1_squad
squad breech_anchor2_squad
squad breech_minion1_squad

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

def place_breech():
    place_squads([breech_d1_squad, breech_anchor1_squad, breech_anchor2_squad, breech_minion1_squad], [])

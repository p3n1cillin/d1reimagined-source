# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_turing\mission_turing\bundle_5e50029c.es
#
# The mind: the encounter of the phases in slice 128, in the bundle 0x5e50029c (no name found for
# it). Written: the entry's upper and lower snipers (entry_upper_sniper_squad,
# entry_lower_sniper_squad), the squads one run of the live capture serves on the load of slice
# 128. Not written: the rest of the entry, the hall, the elevator, the depths and the malice
# squads, the vendor squad, the elevator and strike door devices, the spawn and summon triggers,
# the boss teleport point set and the vendor's performance sensor: one run of the live capture
# does not serve them and what places them is not in the rows.

@activity_bundle(0x5e50029c)
squad entry_upper_sniper_squad
squad entry_lower_sniper_squad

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

def place_entry():
    place_squads([entry_upper_sniper_squad, entry_lower_sniper_squad], [])

def entry_cleared():
    return squads_dead([entry_upper_sniper_squad, entry_lower_sniper_squad], [])

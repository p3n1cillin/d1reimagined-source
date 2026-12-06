# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_mutt\mission_mutt\bundle_87934d52.es
#
# The fortress: the bundle 0x87934d52 (slice set 48; no name found for it). Written: its 12 squads
# (the outside infantry and pike squads, the thunderdome entrance squads, the three fleeing and
# the waiting dropship squads and the entrance sniper), in the order of the names, one after the
# other, not waited on. Not written: the cable object, the two objectives and the three triggers
# (the explosion and music triggers): nothing says what places them.

@activity_bundle(0x87934d52)
bool fortress_done = false
squad outside_inf01_squad
squad outside_inf02_squad
squad outside_inf03_squad
squad outside_pike01_squad
squad outside_pike02_squad
squad thunderdome_entrance_inf01_squad
squad thunderdome_entrance_inf02_squad
squad fleeing_dropship01_squad
squad fleeing_dropship02_squad
squad fleeing_dropship03_squad
squad waiting_dropship01_squad
squad entrance_sniper01_squad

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

def begin_fortress():
    sc_fortress.wake()

script sc_fortress():
    place_squads([outside_inf01_squad, outside_inf02_squad, outside_inf03_squad, outside_pike01_squad, outside_pike02_squad], [])
    place_squads([thunderdome_entrance_inf01_squad, thunderdome_entrance_inf02_squad], [])
    place_squads([fleeing_dropship01_squad, fleeing_dropship02_squad, fleeing_dropship03_squad, waiting_dropship01_squad], [])
    place_squads([entrance_sniper01_squad], [])
    fortress_done = true

def fortress_cleared():
    return fortress_done

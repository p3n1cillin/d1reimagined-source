# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_souvenir\mission_souvenir\bundle_b6cb0732.es
#
# The sentry group: the bundle 0xb6cb0732 (slice set 32; no name found for it). Written: the ten
# squads one run of the live capture shows change on the entry to slice 32, in that order (the
# balcony, key room, left, right, far left and door patrols, then the wizard squad, together). Not
# written: the four sentry squads, the bridge objective, the bridge and door devices, the wizard
# performance and the patrol sequences: one run of the live capture does not show them change and
# what places them is not in the rows.

@activity_bundle(0xb6cb0732)
squad right_balcony_patrol_squad
squad left_balcony_patrol_squad
squad key_room_patrol_squad
squad left_patrol_squad
squad right_patrol_squad
squad far_left_patrol_squad
squad door_patrol_squad
squad right_door_patrol_squad
squad left_door_patrol_squad
squad wizard_squad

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

def place_sentries():
    place_squads([right_balcony_patrol_squad, left_balcony_patrol_squad, key_room_patrol_squad, left_patrol_squad, right_patrol_squad, far_left_patrol_squad, door_patrol_squad, right_door_patrol_squad, left_door_patrol_squad, wizard_squad], [])

# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_omen\mission_omen\bundle_1c988963.es
#
# The hold: the bundle 0x1c988963 (slice set 96; no name found for it). Written: the squads one
# run of the live capture shows change after the party enters slice 96, in that order: the front
# room's floor fodder and phalanx, the mid room's catwalk legionary and under-catwalk fodder, the
# final room's lure psions, the terminal phalanx and core and the terminal psions. Not written:
# the front room's psions and nook fodder, the mid room's catwalk anchor, the second-tier squads
# (_t2), the terminal object and its ghost link, the four room triggers and the objective row: one
# run of the live capture does not show them change and what places them is not in the rows.

@activity_bundle(0x1c988963)
bool hold_done = false
squad _sq_front_room_floor_fodder
squad _sq_front_room_phalanx
squad _sq_mid_room_catwalk_legionary
squad _sq_mid_room_under_catwalk_fodder
squad _sq_final_room_lure_psions
squad _sq_final_room_terminal_phalanx
squad _sq_final_room_terminal_core
squad _sq_final_room_terminal_psions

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
    place_squads([_sq_front_room_floor_fodder], [])
    place_squads([_sq_front_room_phalanx], [])
    place_squads([_sq_mid_room_catwalk_legionary], [])
    place_squads([_sq_mid_room_under_catwalk_fodder], [])
    place_squads([_sq_final_room_lure_psions], [])
    place_squads([_sq_final_room_terminal_phalanx], [])
    place_squads([_sq_final_room_terminal_core], [])
    place_squads([_sq_final_room_terminal_psions], [])
    sleep_until(squads_dead([_sq_front_room_floor_fodder, _sq_front_room_phalanx, _sq_mid_room_catwalk_legionary, _sq_mid_room_under_catwalk_fodder, _sq_final_room_lure_psions, _sq_final_room_terminal_phalanx, _sq_final_room_terminal_core, _sq_final_room_terminal_psions], []))
    hold_done = true

def fight_cleared():
    return hold_done

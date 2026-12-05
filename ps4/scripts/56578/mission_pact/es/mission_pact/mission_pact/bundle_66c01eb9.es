# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_pact\mission_pact\bundle_66c01eb9.es
#
# The command centre: the bundle 0x66c01eb9 (slice set 32; no name found for it). Written: the
# squads one run of the live capture shows change, in that order (the locker room, the lunch
# rooms, the two-level rooms and the servitor, then the adds and the three bosses), and the six
# triggers it crosses (pt_lunchroom_spawn, pt_lunchroom_ambush_spawn, pt_tightroom_spawn,
# pt_2levels_lower_spawn, pt_2levels_upper_spawn, captains_flee_player_trigger), declared (what
# each gates is not observed). Not written: the second-tier squads (sq_t2_*), the sword vandals,
# the ammo adds, the wave announce sequences and action points, the monitors, the flee
# performances, the kill volumes and the two objective rows: one run of the live capture does not
# show them change and what places them is not in the rows.

@activity_bundle(0x66c01eb9)
bool rooms_done = false
bool bosses_done = false
trigger_volume tv_lunchroom_spawn
player_trigger pt_lunchroom_spawn bind(tv_lunchroom_spawn)
trigger_volume tv_lunchroom_ambush_spawn
player_trigger pt_lunchroom_ambush_spawn bind(tv_lunchroom_ambush_spawn)
trigger_volume tv_tightroom_spawn
player_trigger pt_tightroom_spawn bind(tv_tightroom_spawn)
trigger_volume tv_2levels_lower_spawn
player_trigger pt_2levels_lower_spawn bind(tv_2levels_lower_spawn)
trigger_volume tv_2levels_upper_spawn
player_trigger pt_2levels_upper_spawn bind(tv_2levels_upper_spawn)
trigger_volume captains_flee_trigger_volume
player_trigger captains_flee_player_trigger bind(captains_flee_trigger_volume)
squad sq_fallen_lockerroom01
squad sq_fallen_lunchroom01
squad sq_fallen_lunchroom02
squad sq_fallen_lunchroom03
squad sq_fallen_2levels_lower01
squad sq_fallen_2levels_upper01
squad sq_fallen_2levels_lower02
squad sq_fallen_2levels_upper02
squad sq_fallen_2levels_upper03
squad sq_fallen_servitor
squad sq_adds_devils01
squad sq_adds_kings_left01
squad sq_adds_kings_right01
squad sq_adds_wolves_center01
squad sq_boss_devils
squad sq_adds_wolves_left01
squad sq_adds_wolves_right01
squad sq_boss_wolves
squad sq_boss_kings
squad sq_adds_kings_left02
squad sq_adds_kings_right02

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

def begin_rooms():
    sc_rooms.wake()

# The squads in the order one run of the live capture shows them change; the placement is ours, the order is capture.
script sc_rooms():
    place_squads([sq_fallen_lockerroom01], [])
    place_squads([sq_fallen_lunchroom01], [])
    place_squads([sq_fallen_lunchroom02], [])
    place_squads([sq_fallen_lunchroom03], [])
    place_squads([sq_fallen_2levels_lower01], [])
    place_squads([sq_fallen_2levels_upper01], [])
    place_squads([sq_fallen_2levels_lower02], [])
    place_squads([sq_fallen_2levels_upper02], [])
    place_squads([sq_fallen_2levels_upper03], [])
    place_squads([sq_fallen_servitor], [])
    sleep_until(squads_dead([sq_fallen_lockerroom01, sq_fallen_lunchroom01, sq_fallen_lunchroom02, sq_fallen_lunchroom03, sq_fallen_2levels_lower01, sq_fallen_2levels_upper01, sq_fallen_2levels_lower02, sq_fallen_2levels_upper02, sq_fallen_2levels_upper03, sq_fallen_servitor], []))
    rooms_done = true

def rooms_cleared():
    return rooms_done

def begin_bosses():
    sc_bosses.wake()

script sc_bosses():
    place_squads([sq_adds_devils01], [])
    place_squads([sq_adds_kings_left01], [])
    place_squads([sq_adds_kings_right01], [])
    place_squads([sq_adds_wolves_center01], [])
    place_squads([sq_boss_devils], [])
    place_squads([sq_adds_wolves_left01], [])
    place_squads([sq_adds_wolves_right01], [])
    place_squads([sq_boss_wolves], [])
    place_squads([sq_boss_kings], [])
    place_squads([sq_adds_kings_left02], [])
    place_squads([sq_adds_kings_right02], [])
    sleep_until(squads_dead([sq_boss_devils, sq_boss_wolves, sq_boss_kings], []))
    bosses_done = true

def bosses_dead():
    return bosses_done

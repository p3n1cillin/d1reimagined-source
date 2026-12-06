# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_pitbull\mission_pitbull\bundle_e45dbdc3.es
#
# The atrium: the bundle 0xe45dbdc3 (slice set 0; no name found for it). Written: its 16 squads
# (the surprise squad, the top, centre platform and door defence squads and the engineering
# squads, in the order of the names) and the two placements (pitbull_atrium_open_door_placement
# and pitbull_atrium_get_data_placement). The split into the phases' steps is inferred from the
# names (ours). Not written: the elevator door devices, the three screens, the alert trigger and
# the fallback and quarantine volumes, the two objectives.

@activity_bundle(0xe45dbdc3)
bool clear_done = false
bool waves_done = false
squad surprise_squad
squad top_inf01_squad
squad center_platform_inf01_squad
squad door_defence_inf01_squad
squad door_defence_anchor01_squad
squad engineering_front_ffc1_squad
squad engineering_front_heavy1_squad
squad engineering_lower_inf1_squad
squad engineering_lower_inf2_squad
squad engineering_anchor_squad
squad engineering_wave1_inf1_squad
squad engineering_wave1_inf2_squad
squad engineering_wave1_inf3_squad
squad engineering_wave2_inf1_squad
squad engineering_wave3_inf1_squad
squad engineering_wave3_inf2_squad
mission_pitbull_placement pitbull_atrium_open_door_placement
mission_pitbull_placement pitbull_atrium_get_data_placement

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

def begin_door():
    pitbull_atrium_open_door_placement.place()
    sc_door.wake()

script sc_door():
    place_squads([surprise_squad, top_inf01_squad], [])

def begin_platform():
    sc_platform.wake()

script sc_platform():
    place_squads([center_platform_inf01_squad, door_defence_inf01_squad, door_defence_anchor01_squad], [])

def arm_data():
    pitbull_atrium_get_data_placement.place()

def begin_clear():
    sc_clear.wake()

script sc_clear():
    place_squads([engineering_front_ffc1_squad, engineering_front_heavy1_squad], [])
    sleep_until(squads_dead([engineering_front_ffc1_squad, engineering_front_heavy1_squad], []))
    place_squads([engineering_lower_inf1_squad, engineering_lower_inf2_squad], [])
    sleep_until(squads_dead([engineering_lower_inf1_squad, engineering_lower_inf2_squad], []))
    place_squads([engineering_anchor_squad], [])
    sleep_until(squads_dead([engineering_anchor_squad], []))
    clear_done = true

def clear_cleared():
    return clear_done

def begin_waves():
    sc_waves.wake()

script sc_waves():
    place_squads([engineering_wave1_inf1_squad, engineering_wave1_inf2_squad, engineering_wave1_inf3_squad], [])
    sleep_until(squads_dead([engineering_wave1_inf1_squad, engineering_wave1_inf2_squad, engineering_wave1_inf3_squad], []))
    place_squads([engineering_wave2_inf1_squad], [])
    sleep_until(squads_dead([engineering_wave2_inf1_squad], []))
    place_squads([engineering_wave3_inf1_squad, engineering_wave3_inf2_squad], [])
    sleep_until(squads_dead([engineering_wave3_inf1_squad, engineering_wave3_inf2_squad], []))
    waves_done = true

def waves_cleared():
    return waves_done

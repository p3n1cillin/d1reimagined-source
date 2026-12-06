# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_pitbull\mission_pitbull\bundle_88fb49f0.es
#
# The penthouse: the bundle 0x88fb49f0 (slice set 136; no name found for it). Written: its 15
# squads (the breadcrumb squads, the upper chokepoint squads, the middle anchor, the courtyard
# dummy and the lower anchor, front and window squads) and the two placements
# (pitbull_penthouse_interactable_placement and pitbull_penthouse_terminal_placement). The split
# into upper and lower is inferred from the names (ours). Not written: the dummy door, door
# interactable and control-panel objects, the spawn trigger and the five fallback volumes, the two
# objectives.

@activity_bundle(0x88fb49f0)
bool upper_squads_done = false
bool lower_squads_done = false
squad breadcrumbs_inf01_squad
squad breadcrumbs_inf02_squad
squad breadcrumbs_inf03_squad
squad breadcrumbs_kiosk01_squad
squad breadcrumbs_planters01_squad
squad upper_chokepoint_inf01_squad
squad upper_chokepoint_inf02_squad
squad upper_chokepoint_phalanx01_squad
squad upper_chokepoint_phalanx02_squad
squad middle_anchor01_squad
squad courtyard_dummy_squad
squad lower_anchor01_squad
squad lower_front_inf01_squad
squad lower_windows_inf01_squad
squad lower_windows_phalanx01_squad
mission_pitbull_placement pitbull_penthouse_interactable_placement
mission_pitbull_placement pitbull_penthouse_terminal_placement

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

def begin_upper_squads():
    sc_upper_squads.wake()

script sc_upper_squads():
    place_squads([breadcrumbs_inf01_squad, breadcrumbs_inf02_squad, breadcrumbs_inf03_squad, breadcrumbs_kiosk01_squad, breadcrumbs_planters01_squad], [])
    place_squads([upper_chokepoint_inf01_squad, upper_chokepoint_inf02_squad, upper_chokepoint_phalanx01_squad, upper_chokepoint_phalanx02_squad, middle_anchor01_squad, courtyard_dummy_squad], [])
    upper_squads_done = true

def upper_squads_cleared():
    return upper_squads_done

def begin_lower_squads():
    sc_lower_squads.wake()

script sc_lower_squads():
    place_squads([lower_anchor01_squad, lower_front_inf01_squad, lower_windows_inf01_squad, lower_windows_phalanx01_squad], [])
    lower_squads_done = true

def lower_squads_cleared():
    return lower_squads_done

def begin_upper():
    pitbull_penthouse_interactable_placement.place()
    begin_upper_squads()

def begin_lower():
    pitbull_penthouse_terminal_placement.place()
    begin_lower_squads()

# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_pitbull\mission_pitbull\bundle_b3107af0.es
#
# The courtyard: the bundle 0xb3107af0 (slice set 40; no name found for it). Written: its eight
# squads (the two legionary ambush squads, the helipad psions, the two first-contact squads and
# the three transition squads). Not written: the dummy door and control-panel objects, the
# spawn-ambush monitor and volume and the objective.

@activity_bundle(0xb3107af0)
bool courtyard_done = false
squad ambush_legionary1_squad
squad ambush_legionary2_squad
squad helipad_psions_squad
squad first_contact1_squad
squad first_contact2_squad
squad transition_entrance_squad
squad transition_entrance_anchor_squad
squad transition_phalanx_squad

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

def begin_courtyard():
    sc_courtyard.wake()

script sc_courtyard():
    place_squads([ambush_legionary1_squad, ambush_legionary2_squad], [])
    place_squads([helipad_psions_squad], [])
    place_squads([first_contact1_squad, first_contact2_squad], [])
    place_squads([transition_entrance_squad, transition_entrance_anchor_squad, transition_phalanx_squad], [])
    courtyard_done = true

def courtyard_cleared():
    return courtyard_done

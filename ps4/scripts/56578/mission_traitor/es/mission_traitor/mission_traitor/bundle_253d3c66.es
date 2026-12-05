# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_traitor\mission_traitor\bundle_253d3c66.es
#
# The lower tower: the bundle 0x253d3c66 (slice set 96; no name found for it). Written: the squads
# one run of the live capture shows change, in that order: the Vex bottom squad 2; the Fallen
# sniper, the two Fallen reinforcement squads, the Vex bottom squad 3 and the cloud squad; the
# major Vandal blade squad. Not written: the other Vex and Fallen bottom squads, the major captain
# and the entrance squad, the gravity lift shield, the bridge lock cage, the dynamic and explosive
# objects, the elevator's object and filter, the three triggers, the blade-vandal monitor and the
# volumes and the firing areas: one run of the live capture does not show them change and what
# places them is not in the rows.

@activity_bundle(0x253d3c66)
bool vanguard_done = false
bool elevator_done = false
bool ascend_done = false
squad sq_vex_btm02
squad sq_fallen_sniper
squad sq_fallen_reinf_left
squad sq_fallen_reinf_right
squad sq_vex_btm03
squad sq_cloud
squad sq_major_vandal_blade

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

def begin_vanguard():
    sc_vanguard.wake()

script sc_vanguard():
    place_squads([sq_vex_btm02], [])
    place_squads([sq_fallen_sniper, sq_fallen_reinf_left, sq_fallen_reinf_right], [])
    sleep_until(squads_dead([sq_vex_btm02, sq_fallen_sniper, sq_fallen_reinf_left, sq_fallen_reinf_right], []))
    vanguard_done = true

def vanguard_cleared():
    return vanguard_done

def begin_elevator():
    sc_elevator.wake()

script sc_elevator():
    place_squads([sq_vex_btm03, sq_cloud], [])
    sleep_until(squads_dead([sq_vex_btm03, sq_cloud], []))
    elevator_done = true

def elevator_cleared():
    return elevator_done

def begin_ascend():
    sc_ascend.wake()

script sc_ascend():
    place_squads([sq_major_vandal_blade], [])
    ascend_done = true

def ascend_cleared():
    return ascend_done

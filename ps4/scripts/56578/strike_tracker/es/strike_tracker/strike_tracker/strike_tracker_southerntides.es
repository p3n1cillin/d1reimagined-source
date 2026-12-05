# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_tracker\strike_tracker\strike_tracker_southerntides.es
#
# The Southern Tides: the encounter of gates_southerntides_phase, in the bundle
# strike_tracker_southerntides (slice set 168). The campus squads with their drops and snipers and
# the campus skiff, the charge zone's guards, Fallen and extras and the three charge skiffs, the
# timotaurs and the wanderer, and the three carry prefabs (the charge, then two sets of four
# delivery points). Authored from the row names; the order is ours. The campus, charge-zone and
# extras squads exist in three variants (no suffix or _fallen, _vex and _taken): the Fallen set is
# placed and the other two are not written (which one a run uses is not in the rows). Not written:
# the Vex clouds, the warpgates, the Blight prefabs, the doors (devices), the polyps, the ammo
# drops, the monitors, the firing areas and squad groups (the rows list no children).

@activity_bundle("strike_tracker_southerntides")
bool charge_done = false
bool timotaurs_done = false
static_array<squad, 5> sq_campus
squad sq_skiff_campus
static_array<squad, 5> sq_campus_drop
static_array<squad, 4> sq_campus_sniper
static_array<squad, 5> sq_charge_guard
static_array<squad, 12> sq_charge_zone_fallen
static_array<squad, 3> sq_extras_fallen
squad sq_skiff_charge0
squad sq_skiff_charge1
squad sq_skiff_charge2
static_array<squad, 3> sq_timotaur
squad sq_wanderer
strike_tracker_carry pf_carry_object0
static_array<strike_tracker_carry, 4> pf_carry_object1
static_array<strike_tracker_carry, 4> pf_carry_object2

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

def begin_campus():
    sc_campus.wake()

script sc_campus():
    fight([sq_skiff_campus], [sq_campus])
    fight([], [sq_campus_drop, sq_campus_sniper])

def begin_charge():
    sc_charge.wake()

script sc_charge():
    fight([], [sq_charge_guard, sq_charge_zone_fallen])
    fight([sq_skiff_charge0, sq_skiff_charge1, sq_skiff_charge2], [sq_extras_fallen])
    charge_done = true

def arm_charge():
    pf_carry_object0.arm()

def charge_taken():
    return pf_carry_object0.used()

def arm_deliver():
    for c in pf_carry_object1:
        c.arm()
    for c in pf_carry_object2:
        c.arm()

def delivered():
    for c in pf_carry_object1:
        if not c.used():
            return false
    for c in pf_carry_object2:
        if not c.used():
            return false
    return true

def begin_timotaurs():
    sc_timotaurs.wake()

script sc_timotaurs():
    sleep_until(charge_done)
    fight([sq_wanderer], [sq_timotaur])
    timotaurs_done = true

def timotaurs_cleared():
    return timotaurs_done

# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_moon_m5_strength\act_moon_m5_strength\bundle_d53aaa20.es
#
# The ritual: the bundle 0xd53aaa20 (slice set 88; no name found for it). Written: the four gate
# objects (o_gate_rush, o_gate_intro, o_gate_selection, o_gate_swords), the dark ritual squad
# (sq_dark_ritual) and the anomaly prefab (specops_moon_anomaly: o_darkness, o_traveler_shard,
# o_wizard_aura), and the waves one run of the live capture shows change, in that order: the first
# exploders, knights and troopers, the second exploders, knights and troopers, the minibosses, the
# third troopers and the thrall miniboss. Not written: sq_thrall, sq_thrall_intro,
# sq_thrall_exploders_a2 and _b3, sq_minibosses_tier2, the lasers, ghosts and the damage void, the
# Void hop-on (ho_void_t01) and the anomaly's wizard-cast hop-on and filter, the hazard filter,
# the wave announcement sequences and action points, the gate triggers and the squad groups: one
# run of the live capture does not show them change and what places them is not in the rows.

@activity_bundle(0xd53aaa20)
bool first_wave_done = false
bool ritual_done = false
object o_gate_rush
object o_gate_intro
object o_gate_selection
object o_gate_swords
squad sq_dark_ritual
squad sq_thrall_exploders_a1
squad sq_knights_a
squad sq_troopers_a
squad sq_thrall_exploders_b1
squad sq_thrall_exploders_b2
squad sq_knights_b
squad sq_troopers_b
squad sq_minibosses
squad sq_troopers_c
squad sq_thrall_miniboss
act_moon_m5_strength_anomaly specops_moon_anomaly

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

def begin_ritual():
    sc_ritual.wake()

# The order one run of the live capture shows the rows change; the placement is ours, the order is capture.
script sc_ritual():
    o_gate_rush.create()
    place_squads([sq_dark_ritual], [])
    specops_moon_anomaly.arm()
    o_gate_intro.create()
    o_gate_selection.create()
    fight([sq_thrall_exploders_a1, sq_knights_a, sq_troopers_a], [])
    first_wave_done = true
    fight([sq_thrall_exploders_b1, sq_thrall_exploders_b2, sq_knights_b, sq_troopers_b], [])
    fight([sq_minibosses, sq_troopers_c, sq_thrall_miniboss], [])
    o_gate_swords.create()
    sleep_until(squads_dead([sq_dark_ritual], []))
    ritual_done = true

def first_wave_cleared():
    return first_wave_done

def ritual_cleared():
    return ritual_done

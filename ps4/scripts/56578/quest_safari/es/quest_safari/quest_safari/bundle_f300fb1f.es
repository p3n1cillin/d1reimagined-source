# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\quest_safari\quest_safari\bundle_f300fb1f.es
#
# The bridge: the bundle 0xf300fb1f (slice set 128; no name found for it). Written: the squads one
# run of the live capture shows change after the party enters slice 128, in that order: the intro
# wave prefab's six squads and the intro snipe prefab's two; the guards of the first, second and
# third outposts (a and b), the fourth outpost's guard a; the spear captain and his second squad;
# the three captains' add squads (a and b); the left captain with the first rush squad, the right
# captain with the second, the intro captain with the third; and the second squads of the intro,
# left and right captains; and the outer trigger with its volume (pt_outer), declared and not
# waited on (what it gates is not observed). Which objective each belongs to is ours. Not written:
# the dreg squads and the captain squad, the finale objective, the six vex security prefabs
# (destruct objects, sounds, hop-ons and filters), the damage hop-on, the two filters, the main
# trigger and the kill volumes, the prefabs' objectives and monitors: one run of the live capture
# does not show them change and what places them is not in the rows.

@activity_bundle(0xf300fb1f)
bool captains_done = false
bool last_done = false
trigger_volume tv_outer
player_trigger pt_outer bind(tv_outer)
squad sq_or_1_guard_a
squad sq_or_1_guard_b
squad sq_or_2_guard_a
squad sq_or_2_guard_b
squad sq_or_3_guard_a
squad sq_or_3_guard_b
squad sq_or_4_guard_a
squad sq_spear_cap
squad sq_spear_cap_a
squad sq_cap_add_1_a
squad sq_cap_add_1_b
squad sq_cap_add_2_a
squad sq_cap_add_2_b
squad sq_cap_add_3_a
squad sq_cap_add_3_b
squad sq_cap_left
squad sq_cap_add_1_rush
squad sq_cap_right
squad sq_cap_add_2_rush
squad sq_intro_cap
squad sq_cap_add_3_rush
squad sq_intro_cap_a
squad sq_cap_left_a
squad sq_cap_right_a
quest_safari_prefab6 enc_intro_wave
quest_safari_prefab2 enc_intro_snipe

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

def begin_approach():
    sc_approach.wake()

# The order is the one run of the live capture shows; that the squads are not waited on is ours.
script sc_approach():
    enc_intro_wave.place_all()
    enc_intro_snipe.place_all()
    place_squads([sq_or_1_guard_a], [])
    place_squads([sq_or_1_guard_b], [])
    place_squads([sq_or_2_guard_a], [])
    place_squads([sq_or_2_guard_b], [])
    place_squads([sq_or_3_guard_a], [])
    place_squads([sq_or_3_guard_b], [])
    place_squads([sq_or_4_guard_a], [])

def begin_spear():
    sc_spear.wake()

script sc_spear():
    place_squads([sq_spear_cap], [])
    place_squads([sq_spear_cap_a], [])
    place_squads([sq_cap_add_1_a, sq_cap_add_1_b], [])
    place_squads([sq_cap_add_2_a, sq_cap_add_2_b], [])
    place_squads([sq_cap_add_3_a, sq_cap_add_3_b], [])

def begin_captains():
    sc_captains.wake()

script sc_captains():
    place_squads([sq_cap_left, sq_cap_add_1_rush], [])
    place_squads([sq_cap_right, sq_cap_add_2_rush], [])
    place_squads([sq_intro_cap, sq_cap_add_3_rush], [])
    sleep_until(squads_dead([sq_cap_left, sq_cap_right, sq_intro_cap], []))
    captains_done = true

def captains_cleared():
    return captains_done

def begin_last():
    sc_last.wake()

script sc_last():
    place_squads([sq_intro_cap_a, sq_cap_left_a, sq_cap_right_a], [])
    sleep_until(squads_dead([sq_intro_cap_a, sq_cap_left_a, sq_cap_right_a], []))
    last_done = true

def last_cleared():
    return last_done

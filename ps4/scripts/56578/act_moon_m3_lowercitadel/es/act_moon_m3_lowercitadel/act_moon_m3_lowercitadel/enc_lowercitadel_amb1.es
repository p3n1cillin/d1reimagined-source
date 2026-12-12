# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_moon_m3_lowercitadel\act_moon_m3_lowercitadel\enc_lowercitadel_amb1.es
#
# The Lower Citadel: the bundle enc_lowercitadel_amb1 (slice set 40). Written: the eight steps one
# run of the live capture shows activate, in order: the Wisdom drop's cutter
# (sq_drop_wisdom_cutter, with its pilot), the Strength transport, the Wisdom drop, the Strength
# drop, the arena with its minions, the Wisdom transport, the second arena minions and the second
# Strength wave. Not written: the wormway, the halls, the first waves, the Strength cutter's drop,
# the loot, the triggers and monitors, the dynamic objects, the control point paths of the
# dropships (so the cutter and the two transports are placed but the clear does not wait on them:
# a stand-in of ours until the paths are written) and the kill volumes: one run of the live
# capture does not show them change and what places them is not in the rows.

@activity_bundle("enc_lowercitadel_amb1")
bool citadel_done = false
squad sq_drop_wisdom_cutter
squad sq_strength_trans
squad sq_drop_wisdom
squad sq_drop_strength
squad sq_arena
squad sq_arena_minions
squad sq_wisdom_trans
squad sq_arena_minions_2
squad sq_strength_wave2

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

def begin_citadel():
    sc_citadel.wake()

# The squads in the order one run of the live capture shows them activate; the placement is ours, the order is capture.
script sc_citadel():
    place_squads([sq_drop_wisdom_cutter], [])
    place_squads([sq_strength_trans], [])
    place_squads([sq_drop_wisdom], [])
    place_squads([sq_drop_strength], [])
    place_squads([sq_arena, sq_arena_minions], [])
    place_squads([sq_wisdom_trans], [])
    place_squads([sq_arena_minions_2], [])
    place_squads([sq_strength_wave2], [])
    # Stand-in (ours): the cutter and the two transports (sq_drop_wisdom_cutter, sq_strength_trans, sq_wisdom_trans) are placed but not waited on, as
    # they leave on dropship control-point paths that are not scripted and would never reach 0 live members.
    sleep_until(squads_dead([sq_drop_wisdom, sq_drop_strength, sq_arena, sq_arena_minions, sq_arena_minions_2, sq_strength_wave2], []))
    citadel_done = true

def citadel_cleared():
    return citadel_done

# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_moon_m3_lowercitadel\act_moon_m3_lowercitadel\enc_wisdom_amb1.es
#
# The Wisdom landing and bridge: the bundle enc_wisdom_amb1 (slice set 104). Written: the bridge's
# thrall and wizard squads (sq_bridge_thrall, sq_bridge_wizard), the two squads one run of the
# live capture shows activate, in that order. Not written: the landing, hub and reactor squads,
# the rest of the bridge (thrall_b, trooper, nightmask), the cutter, the spawn triggers and the
# reactor despawn monitor and filter, the firing areas and the squad groups (the rows list no
# children): one run of the live capture does not show them change and what places them is not in
# the rows.

@activity_bundle("enc_wisdom_amb1")
squad sq_bridge_thrall
squad sq_bridge_wizard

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

def place_bridge():
    place_squads([sq_bridge_thrall], [])
    place_squads([sq_bridge_wizard], [])

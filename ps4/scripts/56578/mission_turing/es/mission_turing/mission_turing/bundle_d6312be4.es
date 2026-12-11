# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_turing\mission_turing\bundle_d6312be4.es
#
# Rasputin's hall: the encounter of goto_mind_a_phase, in the bundle 0xd6312be4 (no name found for
# it). Written: the squads one run of the live capture spawns, by the bundle's startup thread once
# slice 136 is loaded: the mid, stairs and back snipers, the mid and back anchors and the first
# thrall squad (capture: all are served 0.5 s after the load, and those six spawn about 7 s
# later), then the second and third thrall squads, after the gaps that run shows between their
# spawns (the three waits are open values of ours: the runtime only places a squad, so it places
# each at the moment the capture spawns it; one run, test targets). The front sniper
# (sniper_front_squad) is served and never spawned in that run, so it is not placed. Not written:
# the squads' triggers, the void hop-on, the hazard filter, the doors and the crypt lights.
# Authored from the row names.

@activity_bundle(0xd6312be4)
squad sniper_mid_squad
squad sniper_stairs_squad
squad sniper_back_squad
squad mid_anchor_squad
squad back_anchor_squad
squad thrall_squad01
squad thrall_squad02
squad thrall_squad03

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

# The bundle's own thread: it runs once slice 136 is loaded (capture: the rows are first served then).
@startup()
script ss_place_hall():
    sleep(7)  # open value: ours (capture, one run: the first six spawn about 7 s after the load)
    place_squads([sniper_mid_squad, sniper_stairs_squad, sniper_back_squad, mid_anchor_squad, back_anchor_squad, thrall_squad01], [])
    sleep(26)  # open value: ours (capture, one run: thrall_squad02 spawns 26 s later)
    place_squads([thrall_squad02], [])
    sleep(21)  # open value: ours (capture, one run: thrall_squad03 spawns 21 s later)
    place_squads([thrall_squad03], [])

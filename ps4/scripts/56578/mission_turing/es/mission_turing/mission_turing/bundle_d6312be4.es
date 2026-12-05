# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_turing\mission_turing\bundle_d6312be4.es
#
# Rasputin's hall: the encounter of goto_mind_a_phase, in the bundle 0xd6312be4 (no name found for
# it). Written: the front and mid snipers (sniper_front_squad, sniper_mid_squad), the squads one
# run of the live capture serves. Not written: the back snipers and anchors, the stairs sniper,
# the thrall squads and their triggers, the void hop-on, the hazard filter, the doors and the
# crypt lights. Authored from the row names.

@activity_bundle(0xd6312be4)
squad sniper_front_squad
squad sniper_mid_squad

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

def place_snipers():
    place_squads([sniper_front_squad, sniper_mid_squad], [])

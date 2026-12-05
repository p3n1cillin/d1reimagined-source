# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mars_portal_1\mars_portal_1\enc_atrium_portal1.es
#
# The atrium: the encounter of phase00 to phase03, in the bundle enc_atrium_portal1.
# Four office squads, two gates each with Cabal squads and a mini-boss (a psion
# major with two helper squads), the lower and upper atrium squads, two doors the party
# hacks (pf_io_door1 and pf_io_door2) and the atrium's trigger. Authored from the
# row names; which squads belong to which kill objective, and the order inside it,
# are ours. Not written: the scenery doors (o_dummy_*, nine), the Cabal drop path (cps),
# the AI objectives, the squad groups (the rows list no children), the firing areas
# and the kill volume.

@activity_bundle("enc_atrium_portal1")
mars_portal_1_door pf_io_door1
mars_portal_1_door pf_io_door2
bool first_done = false
bool second_done = false
squad sq_office_cabal01
squad sq_office_cabal02
squad sq_office_cabal03
squad sq_office_cabal04
squad sq_gate01_cabal01a
squad sq_gate01_cabal01b
squad sq_gate01_cabal02
squad sq_gate01_cabal03a
squad sq_gate01_cabal03b
squad sq_gate01_miniboss
squad sq_gate01_miniboss_helper01
squad sq_gate01_miniboss_helper02
squad sq_atriumlower_cabal01a
squad sq_atriumlower_cabal01b
squad sq_atriumlower_cabal02a
squad sq_atriumlower_cabal02b
squad sq_atriumupper_cabal01
squad sq_atriumupper_cabal02
squad sq_gate02_cabal01
squad sq_gate02_cabal02a
squad sq_gate02_cabal02b
squad sq_gate02_cabal03
squad sq_gate02_cabal04
squad sq_gate02_miniboss
squad sq_gate02_miniboss_helper01
squad sq_gate02_miniboss_helper02

def place_group(squads):
    for sq in squads:
        sq.place()

def group_dead(squads):
    for sq in squads:
        if sq.alive_count() > 0:
            return false
    return true

# Place a group and wait for it to be dead.
def fight(squads):
    place_group(squads)
    sleep_until(group_dead(squads))

def begin_first():
    sc_first.wake()

# The office, then the first gate and its mini-boss, then the first lower squads.
script sc_first():
    fight([sq_office_cabal01, sq_office_cabal02])
    fight([sq_office_cabal03, sq_office_cabal04])
    fight([sq_gate01_cabal01a, sq_gate01_cabal01b, sq_gate01_cabal02])
    fight([sq_gate01_cabal03a, sq_gate01_cabal03b, sq_gate01_miniboss, sq_gate01_miniboss_helper01, sq_gate01_miniboss_helper02])
    fight([sq_atriumlower_cabal01a, sq_atriumlower_cabal01b])
    first_done = true

def first_cleared():
    return first_done

def arm_door1():
    pf_io_door1.arm()

def door1_used():
    return pf_io_door1.used()

def open_door1():
    pf_io_door1.open()

def begin_second():
    sc_second.wake()

# The second lower pair, the upper atrium, then the second gate and its mini-boss.
script sc_second():
    fight([sq_atriumlower_cabal02a, sq_atriumlower_cabal02b])
    fight([sq_atriumupper_cabal01, sq_atriumupper_cabal02])
    fight([sq_gate02_cabal01, sq_gate02_cabal02a, sq_gate02_cabal02b])
    fight([sq_gate02_cabal03, sq_gate02_cabal04, sq_gate02_miniboss, sq_gate02_miniboss_helper01, sq_gate02_miniboss_helper02])
    second_done = true

def second_cleared():
    return second_done

def arm_door2():
    pf_io_door2.arm()

def door2_used():
    return pf_io_door2.used()

def open_door2():
    pf_io_door2.open()

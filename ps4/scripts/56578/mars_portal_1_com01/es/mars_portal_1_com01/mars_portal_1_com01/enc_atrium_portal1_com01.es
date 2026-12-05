# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mars_portal_1_com01\mars_portal_1_com01\enc_atrium_portal1_com01.es
#
# The atrium: the encounter of phase00 to phase03, in the bundle enc_atrium_portal1_com01.
# Four office squads, two gates each with Cabal squads and a mini-boss (a psion
# major with two helper squads), the lower and upper atrium squads, two doors the party
# hacks (pf_io_door1 and pf_io_door2) and the atrium's trigger. Authored from the
# row names; which squads belong to which kill objective, and the order inside it,
# are ours. Not written: the scenery doors (o_dummy_*, nine), the Cabal drop path (cps),
# the AI objectives, the squad groups (the rows list no children), the firing areas
# and the kill volume.

@activity_bundle("enc_atrium_portal1_com01")
mars_portal_1_com01_door pf_io_door1
mars_portal_1_com01_door pf_io_door2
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
squad sq_office_intro_faction_fight_taken
squad sq_office_intro_faction_fight_cabal
squad sq_office_intro_named_major
squad sq_office_post_faction_fight_taken
squad sq_office_gate_rusher_taken_1
squad sq_office_gate_rusher_taken_2
squad sq_office_gate_mini_boss_taken
squad sq_atrium_door_blocker_taken
squad sq_atrium_snipers_taken
squad sq_atrium_intro_cabal
squad sq_atrium_upstairs_guards_taken_1
squad sq_atrium_upstairs_guards_taken_2
squad sq_atrium_upstairs_fodder_taken
squad sq_atrium_upstairs_rusher_taken_1
squad sq_atrium_upstairs_rusher_taken_2
squad sq_atrium_downstairs_snipers_taken
squad sq_atrium_named_major
squad sq_atrium_downstairs_rusher_taken_1
squad sq_atrium_downstairs_rusher_taken_2
squad sq_atrium_upstairs_snipers_taken
squad sq_atrium_miniboss_taken
static_array<squad, 2> sq_atrium_miniboss_support_taken
squad sq_atrium_turret_vex
bool turrets_done = false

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
    fight([sq_office_intro_faction_fight_taken, sq_office_intro_faction_fight_cabal, sq_office_intro_named_major])
    fight([sq_office_cabal01, sq_office_cabal02])
    fight([sq_office_cabal03, sq_office_cabal04])
    fight([sq_gate01_cabal01a, sq_gate01_cabal01b, sq_gate01_cabal02])
    fight([sq_gate01_cabal03a, sq_gate01_cabal03b, sq_gate01_miniboss, sq_gate01_miniboss_helper01, sq_gate01_miniboss_helper02])
    fight([sq_office_post_faction_fight_taken, sq_office_gate_rusher_taken_1, sq_office_gate_rusher_taken_2, sq_office_gate_mini_boss_taken])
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
    fight([sq_atrium_intro_cabal, sq_atrium_snipers_taken, sq_atrium_door_blocker_taken])
    fight([sq_atrium_downstairs_snipers_taken, sq_atrium_downstairs_rusher_taken_1, sq_atrium_downstairs_rusher_taken_2])
    fight([sq_atriumlower_cabal02a, sq_atriumlower_cabal02b])
    fight([sq_atriumupper_cabal01, sq_atriumupper_cabal02])
    fight([sq_atrium_upstairs_guards_taken_1, sq_atrium_upstairs_guards_taken_2, sq_atrium_upstairs_fodder_taken, sq_atrium_upstairs_rusher_taken_1, sq_atrium_upstairs_rusher_taken_2, sq_atrium_upstairs_snipers_taken])
    fight([sq_gate02_cabal01, sq_gate02_cabal02a, sq_gate02_cabal02b])
    fight([sq_gate02_cabal03, sq_gate02_cabal04, sq_gate02_miniboss, sq_gate02_miniboss_helper01, sq_gate02_miniboss_helper02])
    fight([sq_atrium_named_major, sq_atrium_miniboss_taken, sq_atrium_miniboss_support_taken[0], sq_atrium_miniboss_support_taken[1]])
    second_done = true

def second_cleared():
    return second_done

def arm_door2():
    pf_io_door2.arm()

def door2_used():
    return pf_io_door2.used()

def open_door2():
    pf_io_door2.open()

# The second kill objective's own extra (pf_atrium_kill_vex_turrets, a row the
# reworked phase03 adds): the Vex turret squad. Which squad its encounter binding
# (_squad) names is inferred from the squad's name.
def begin_turrets():
    sc_turrets.wake()

script sc_turrets():
    fight([sq_atrium_turret_vex])
    turrets_done = true

def turrets_cleared():
    return turrets_done

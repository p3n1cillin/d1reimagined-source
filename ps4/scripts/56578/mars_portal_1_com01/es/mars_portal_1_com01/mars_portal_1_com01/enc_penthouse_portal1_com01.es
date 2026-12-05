# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mars_portal_1_com01\mars_portal_1_com01\enc_penthouse_portal1_com01.es
#
# The penthouse: the encounter of phase04 and phase05, in the bundle
# enc_penthouse_portal1_com01. A door the party hacks (pf_io_door3, with the scenery door
# o_dummy_door3), the foyer's psions and Cabal and the third gate with its mini-boss
# (a psion major and a helper squad). Authored from the row names; the order is
# ours. Not written: the AI objectives, the squad groups (the rows list no
# children) and the kill volume.

@activity_bundle("enc_penthouse_portal1_com01")
mars_portal_1_com01_door pf_io_door3
bool penthouse_done = false
object o_dummy_door3
squad sq_foyer_psion01
squad sq_foyer_psion02
squad sq_foyer_cabal03
squad sq_foyer_cabal04
squad sq_foyer_cabal05
squad sq_gate03_cabal01
squad sq_gate03_cabal02
squad sq_gate03_psion03
squad sq_gate03_psion04
squad sq_gate03_miniboss
squad sq_gate03_miniboss_helpers
squad sq_foyer_taken_snipers_right
squad sq_foyer_taken_snipers_left
squad sq_foyer_taken_snipers_exit
squad sq_foyer_taken_replicant_1
squad sq_foyer_cabal_intro
squad sq_foyer_taken_door_blockers
squad sq_foyer_taken_door_major_blocker
squad sq_foyer_taken_door_major_blocker_support
squad sq_gate_taken_miniboss_1
squad sq_gate_taken_miniboss_2
squad sq_gate_taken_miniboss_support_1
squad sq_gate_taken_miniboss_support_2
squad sq_gate_taken_miniboss_support_3
squad sq_gate_taken_named_major
squad sq_gate_taken_named_major_support
static_array<squad, 3> sq_gate_taken_turrets
squad sq_foyer_vex_faction_fight
squad sq_foyer_cabal_faction_fight
squad sq_foyer_vex_anchor_1
squad sq_foyer_vex_anchor_2
squad sq_foyer_vex_anchor_3
squad sq_foyer_vex_support
squad sq_reactor_vex_intro
squad sq_reactor_vex_boss
static_array<squad, 3> sq_reactor_vex_reinforcements
static_array<squad, 2> sq_reactor_vex_boss_support
bool taken_done = false
bool vex_done = false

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

def arm_door3():
    o_dummy_door3.create()
    pf_io_door3.arm()

def door3_used():
    return pf_io_door3.used()

def open_door3():
    pf_io_door3.open()
    o_dummy_door3.delete_object()

def begin_penthouse():
    sc_penthouse.wake()

script sc_penthouse():
    fight([sq_foyer_psion01, sq_foyer_psion02])
    fight([sq_foyer_cabal03, sq_foyer_cabal04, sq_foyer_cabal05])
    fight([sq_gate03_cabal01, sq_gate03_cabal02, sq_gate03_psion03, sq_gate03_psion04])
    fight([sq_gate03_miniboss, sq_gate03_miniboss_helpers])
    penthouse_done = true

def penthouse_cleared():
    return penthouse_done

# The reworked phase05's two further kill objectives (pf_kill_taken_penthouse and
# pf_kill_vex_penthouse, rows the base world does not have). The Taken squads (the
# foyer, the third gate's Taken, its mini-bosses and turrets) go with the first,
# the Vex squads (the foyer fight and the reactor room) with the second; that split
# is read from the squad and AI objective names (obj_foyer_taken, obj_gate_taken,
# obj_foyer_vex, obj_reactor_vex) and is inferred.
def begin_taken():
    sc_taken.wake()

script sc_taken():
    fight([sq_foyer_cabal_intro, sq_foyer_taken_snipers_right, sq_foyer_taken_snipers_left, sq_foyer_taken_snipers_exit, sq_foyer_taken_replicant_1])
    fight([sq_foyer_taken_door_blockers, sq_foyer_taken_door_major_blocker, sq_foyer_taken_door_major_blocker_support])
    fight([sq_gate_taken_turrets[0], sq_gate_taken_turrets[1], sq_gate_taken_turrets[2]])
    fight([sq_gate_taken_miniboss_1, sq_gate_taken_miniboss_support_1, sq_gate_taken_miniboss_support_2])
    fight([sq_gate_taken_miniboss_2, sq_gate_taken_miniboss_support_3, sq_gate_taken_named_major, sq_gate_taken_named_major_support])
    taken_done = true

def taken_cleared():
    return taken_done

def begin_vex():
    sc_vex.wake()

script sc_vex():
    fight([sq_foyer_vex_faction_fight, sq_foyer_cabal_faction_fight])
    fight([sq_foyer_vex_anchor_1, sq_foyer_vex_anchor_2, sq_foyer_vex_anchor_3, sq_foyer_vex_support])
    fight([sq_reactor_vex_intro, sq_reactor_vex_reinforcements[0], sq_reactor_vex_reinforcements[1], sq_reactor_vex_reinforcements[2]])
    fight([sq_reactor_vex_boss, sq_reactor_vex_boss_support[0], sq_reactor_vex_boss_support[1]])
    vex_done = true

def vex_cleared():
    return vex_done

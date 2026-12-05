# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mars_portal_1_com01\mars_portal_1_com01\enc_courtyard_portal1_com01.es
#
# The courtyard: the encounter of phase06 to phase08, in the bundle
# enc_courtyard_portal1_com01. The courtyard Cabal, the fourth gate (Cabal, psions, four
# boss squads and three flayers, each with minions), a drop ship, four
# reinforcement squads, the psion AI the party destroys with its phase-in
# devices, and the door the party hacks (pf_io_door4). Authored from the row names
# (the flayers carry an arc, a thermal and a void member, and three minion squads
# each); which squads come with which objective, and the order, are ours. Not
# written: the drop ship's flight (its pilot and paths), the anti-camp squad and
# monitor, the music sequences, the AI objectives, the squad groups (the rows list
# no children) and the kill volumes.

@activity_bundle("enc_courtyard_portal1_com01")
mars_portal_1_com01_door pf_io_door4
mars_portal_1_com01_target pf_destroy_psionai
bool preboss_done = false
bool courtyard_done = false
bool boss_done = false
squad sq_courtyard_cabal01a
squad sq_courtyard_cabal01b
squad sq_courtyard_cabal02
squad sq_gate04_cabal01
squad sq_gate04_cabal02
squad sq_gate04_psion03
squad sq_gate04_psion04
squad sq_gate04_ammo_psions
squad sq_dropship_cabal01
squad sq_reinf_cabal01
squad sq_reinf_cabal02
squad sq_reinf_cabal03
squad sq_reinf_cabal04
object o_psion_phase_in_device1
object o_psion_phase_in_device2
object o_psion_phase_in_device3
squad sq_gate04_boss01
squad sq_gate04_boss02
squad sq_gate04_boss03
squad sq_gate04_boss04
squad sq_gate04_flayer1
squad sq_gate04_flayer1_minions
squad sq_gate04_flayer1_minions_1
squad sq_gate04_flayer1_minions_2
squad sq_gate04_flayer2
squad sq_gate04_flayer2_minions
squad sq_gate04_flayer2_minions_1
squad sq_gate04_flayer2_minions_2
squad sq_gate04_flayer3
squad sq_gate04_flayer3_minions
squad sq_gate04_flayer3_minions_1
squad sq_gate04_flayer3_minions_2
squad sq_courtyard_faction_fight_taken
squad sq_courtyard_faction_fight_cabal
squad sq_courtyard_faction_fight_psions
squad sq_courtyard_taken_blockers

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

def begin_preboss():
    sc_preboss.wake()

script sc_preboss():
    fight([sq_courtyard_faction_fight_taken, sq_courtyard_faction_fight_cabal, sq_courtyard_faction_fight_psions])
    fight([sq_courtyard_cabal01a, sq_courtyard_cabal01b, sq_courtyard_cabal02])
    fight([sq_courtyard_taken_blockers])
    fight([sq_gate04_cabal01, sq_gate04_cabal02])
    preboss_done = true

def preboss_cleared():
    return preboss_done

def arm_door4():
    pf_io_door4.arm()

def door4_used():
    return pf_io_door4.used()

def open_door4():
    pf_io_door4.open()

def begin_courtyard():
    sc_courtyard.wake()

script sc_courtyard():
    fight([sq_gate04_psion03, sq_gate04_psion04, sq_gate04_ammo_psions])
    fight([sq_dropship_cabal01, sq_reinf_cabal01, sq_reinf_cabal02])
    fight([sq_reinf_cabal03, sq_reinf_cabal04])
    courtyard_done = true

def courtyard_cleared():
    return courtyard_done

def begin_boss():
    sc_boss.wake()

# The phase-in devices stand, the boss squads come, then each flayer with its
# minions in turn, and the psion AI the party destroys is placed last. Its
# destruction is not waited on: the lab assist answers no destructible by default,
# and nothing in the rows says the strike waits for it.
script sc_boss():
    o_psion_phase_in_device1.create()
    o_psion_phase_in_device2.create()
    o_psion_phase_in_device3.create()
    fight([sq_gate04_boss01, sq_gate04_boss02])
    fight([sq_gate04_boss03, sq_gate04_boss04])
    fight([sq_gate04_flayer1, sq_gate04_flayer1_minions, sq_gate04_flayer1_minions_1, sq_gate04_flayer1_minions_2])
    fight([sq_gate04_flayer2, sq_gate04_flayer2_minions, sq_gate04_flayer2_minions_1, sq_gate04_flayer2_minions_2])
    fight([sq_gate04_flayer3, sq_gate04_flayer3_minions, sq_gate04_flayer3_minions_1, sq_gate04_flayer3_minions_2])
    pf_destroy_psionai.raise()
    boss_done = true

def boss_dead():
    return boss_done

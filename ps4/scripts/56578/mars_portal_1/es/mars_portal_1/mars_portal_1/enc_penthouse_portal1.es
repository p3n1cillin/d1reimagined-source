# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mars_portal_1\mars_portal_1\enc_penthouse_portal1.es
#
# The penthouse: the encounter of phase04 and phase05, in the bundle
# enc_penthouse_portal1. A door the party hacks (pf_io_door3, with the scenery door
# o_dummy_door3), the foyer's psions and Cabal and the third gate with its mini-boss
# (a psion major and a helper squad). Authored from the row names; the order is
# ours. Not written: the AI objectives, the squad groups (the rows list no
# children) and the kill volume.

@activity_bundle("enc_penthouse_portal1")
mars_portal_1_door pf_io_door3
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

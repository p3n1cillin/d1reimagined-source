# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\venus_portal_2_redux\venus_portal_2_redux\enc_baby_dock_portal2_redux.es
#
# The back of the dock: the encounter of phase_technogod_goto_redux, in the bundle
# enc_baby_dock_portal2_redux. Structure and flow are our base world's (venus_portal_2:
# the back at the ledge and the bottom, the mid squads); the rows differ: the
# reworked world has the back in Fallen and Taken variants (and no Vex here), the
# mid squads in plain and Taken variants, and six hover bikes (sq_pike[0..5]) the base
# lacks. The base's sq_center is gone. Both the plain (Fallen, as the base) and the
# Taken squads are played; the order is ours. Not written: the AI objective, the
# squad group (the row lists no children), the props, the pikes (the rows give no
# flow for them: placed with the mid squads).

@activity_bundle("enc_baby_dock_portal2_redux")
bool back_done = false
squad sq_back_anchor_ledge
squad sq_back_ledge
squad sq_back_anchor_bottom
squad sq_back_bottom
squad sq_mid_snipers
squad sq_mid01
squad sq_mid02
squad sq_mid_anchor
squad sq_back_taken_anchor_ledge
squad sq_back_taken_ledge
squad sq_back_taken_anchor_bottom
squad sq_back_taken_bottom
squad sq_back_fallen_anchor_ledge
squad sq_back_fallen_ledge
squad sq_back_fallen_anchor_bottom
squad sq_back_fallen_bottom
squad sq_mid_taken_snipers
squad sq_mid_taken01
squad sq_mid_taken02
squad sq_mid_taken_anchor
static_array<squad, 6> sq_pike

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

# A boss killed before it is seen standing must not hang the phase: wait
# briefly for it to stand, then for it to fall.
def wait_fall(boss):
    sleep_until_timeout(boss.is_alive(), 30)  # open value: ours
    sleep_until(not boss.is_alive())

def begin_back():
    sc_back.wake()

script sc_back():
    fight([sq_back_anchor_ledge, sq_back_ledge, sq_back_taken_anchor_ledge, sq_back_taken_ledge, sq_back_fallen_anchor_ledge, sq_back_fallen_ledge])
    fight([sq_back_anchor_bottom, sq_back_bottom, sq_back_taken_anchor_bottom, sq_back_taken_bottom, sq_back_fallen_anchor_bottom, sq_back_fallen_bottom])
    fight([sq_mid_snipers, sq_mid_taken_snipers])
    fight([sq_mid01, sq_mid02, sq_mid_anchor, sq_mid_taken01, sq_mid_taken02, sq_mid_taken_anchor])
    place_group([sq_pike[0], sq_pike[1], sq_pike[2], sq_pike[3], sq_pike[4], sq_pike[5]])
    back_done = true

def back_cleared():
    return back_done

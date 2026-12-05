# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\venus_portal_2\venus_portal_2\enc_baby_dock_portal2.es
#
# The back of the dock: the encounter of phase_technogod_goto, in the bundle
# enc_baby_dock_portal2 (slice set 8). Nine squads (the back at the ledge and at the
# bottom, the centre, the mid snipers and the mid squads with an anchor) and the
# props. Authored from the row names; the order is ours. Not written: the AI
# objective, the squad group (the row lists no children) and the props.

@activity_bundle("enc_baby_dock_portal2")
bool back_done = false
squad sq_back_anchor_ledge
squad sq_back_ledge
squad sq_back_anchor_bottom
squad sq_back_bottom
squad sq_center
squad sq_mid_snipers
squad sq_mid01
squad sq_mid02
squad sq_mid_anchor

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
    fight([sq_back_anchor_ledge, sq_back_ledge])
    fight([sq_back_anchor_bottom, sq_back_bottom])
    fight([sq_center, sq_mid_snipers])
    fight([sq_mid01, sq_mid02, sq_mid_anchor])
    back_done = true

def back_cleared():
    return back_done

# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\venus_portal_2_redux\venus_portal_2_redux\enc_thieves_den_portal2_redux.es
#
# The Thieves' Den: the encounter of phase_dock_goto_redux, in the bundle
# enc_thieves_den_portal2_redux. Structure and flow are our base world's
# (venus_portal_2: entrance, bottom, the bottom's cloud, ledge); the rows differ:
# the reworked world has each room in three faction variants (_fallen, _vex,
# _taken; the base's plain sq_bottom01, sq_snipers, sq_bottom_hydra, sq_ledge_hydra
# and sq_ledge_cloud are gone) and two new triggers (pt_big_bottom, pt_spawn_hall).
# The phase rows name only Fallen and Taken objectives (pf_kill_fallen and
# pf_kill_taken in the technogod phase), so the Fallen and the Taken variants are
# played and the Vex ones are not written (open: whether the variant is chosen per
# run). The order inside the room is ours. Not written: the AI objective, the squad
# groups (the rows list no children), the props.

@activity_bundle("enc_thieves_den_portal2_redux")
bool den_done = false
squad sq_entrance_fallen
squad sq_bottom_fallen
squad sq_ledge_fallen
squad sq_entrance_taken
squad sq_taken_bottom01
squad sq_taken_bottom02
squad sq_bottom_taken_big
squad sq_taken_snipers
squad sq_taken_hall
squad sq_ledge_taken
squad sq_ledge_taken_snipers
squad sq_bottom_cloud
squad_member sq_bottom_cloud__cloud
trigger_volume tv_big_bottom
player_trigger pt_big_bottom bind(tv_big_bottom)
trigger_volume tv_spawn_hall
player_trigger pt_spawn_hall bind(tv_spawn_hall)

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

def begin_den():
    sc_den.wake()

script sc_den():
    fight([sq_entrance_fallen, sq_entrance_taken])
    fight([sq_bottom_fallen, sq_taken_bottom01, sq_taken_bottom02, sq_taken_snipers])
    sleep_until(pt_big_bottom.is_triggered())
    fight([sq_bottom_taken_big])
    place_group([sq_bottom_cloud])
    wait_fall(sq_bottom_cloud__cloud)
    sleep_until(pt_spawn_hall.is_triggered())
    fight([sq_taken_hall])
    fight([sq_ledge_fallen, sq_ledge_taken, sq_ledge_taken_snipers])
    den_done = true

def den_cleared():
    return den_done

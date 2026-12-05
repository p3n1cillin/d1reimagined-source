# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\venus_portal_2\venus_portal_2\enc_thieves_den_portal2.es
#
# The Thieves' Den: the encounter of phase_dock_goto, in the bundle
# enc_thieves_den_portal2 (slice set 184). Fourteen squads: the entrance (Fallen and
# Vex), the bottom (Fallen, two squads, a hydra, a second anchor, a cloud), the
# snipers and the ledge (Fallen, Vex, snipers, hydra, a cloud), and the five
# explosive props. Authored from the row names; the order is ours. Not written: the
# AI objective, the squad groups (the rows list no children), the bottom monitor
# (pm_bottom) and the hydra volume (the hydra comes on its trigger, pt_bottom_hydra).

@activity_bundle("enc_thieves_den_portal2")
bool den_done = false
squad sq_entrance_fallen
squad sq_entrance_vex
squad sq_bottom_fallen
squad sq_bottom01
squad sq_bottom02
squad sq_snipers
trigger_volume tv_bottom_hydra
player_trigger pt_bottom_hydra bind(tv_bottom_hydra)
squad sq_bottom_hydra
squad sq_bottom_anchor02
squad_member sq_bottom_cloud__cloud
squad sq_ledge_fallen
squad sq_ledge_vex
squad sq_ledge_snipers
squad sq_ledge_hydra
squad sq_ledge_cloud
squad_member sq_ledge_cloud__cloud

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
    fight([sq_entrance_fallen, sq_entrance_vex])
    fight([sq_bottom_fallen, sq_bottom01, sq_bottom02, sq_snipers])
    sleep_until(pt_bottom_hydra.is_triggered())
    fight([sq_bottom_hydra, sq_bottom_anchor02])
    wait_fall(sq_bottom_cloud__cloud)
    fight([sq_ledge_fallen, sq_ledge_vex, sq_ledge_snipers])
    fight([sq_ledge_hydra])
    place_group([sq_ledge_cloud])
    wait_fall(sq_ledge_cloud__cloud)
    den_done = true

def den_cleared():
    return den_done

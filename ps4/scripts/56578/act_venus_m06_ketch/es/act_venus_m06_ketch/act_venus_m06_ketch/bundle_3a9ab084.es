# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_venus_m06_ketch\act_venus_m06_ketch\bundle_3a9ab084.es
#
# The dock: the encounter of phase_ketch_infiltrate, in the bundle 0x3a9ab084 (slice set 48; no
# name found for it). The den's entrance squad, the dock's four squads, anchor and snipers, the
# bridge's squads and snipers, the bay's squads, captain, vandals and snipers, and the skiff (with
# its pilot). Authored from the row names; the order, and which squads come at which volume, are
# ours (the rows say neither). Not written: the candy objects (dynamic and explosive), the firing
# areas, the skiff's control-point sets, the kill volumes, the squad groups (the rows list no
# children) and the encounter's AI objective.

@activity_bundle(0x3a9ab084)
bool fight_done = false
trigger_volume tv_dock01
player_trigger pt_dock01 bind(tv_dock01)
trigger_volume tv_dock02
player_trigger pt_dock02 bind(tv_dock02)
trigger_volume tv_dock03
player_trigger pt_dock03 bind(tv_dock03)
trigger_volume tv_bay01
player_trigger pt_bay01 bind(tv_bay01)
trigger_volume tv_skiff
player_trigger pt_skiff bind(tv_skiff)
squad sq_den_entrance
squad sq_dock01
squad sq_dock02
squad sq_dock_sniper01
squad sq_dock03
squad sq_dock04
squad sq_dock_anchor
squad sq_dock_sniper02
squad sq_bridge01
squad sq_bridge02
squad sq_bridge03
squad sq_bridge_sniper01
squad sq_bridge_sniper02
squad sq_bay01
squad sq_bay02
squad sq_bay_captain
squad sq_bay_vandals
squad sq_bay_sniper01
squad sq_bay_sniper02
squad sq_skiff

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

def begin_fight():
    sc_fight.wake()

script sc_fight():
    fight([sq_den_entrance], [])
    sleep_until(pt_dock01.is_triggered())
    fight([sq_dock01, sq_dock02, sq_dock_sniper01], [])
    sleep_until(pt_dock02.is_triggered())
    fight([sq_dock03, sq_dock04, sq_dock_anchor, sq_dock_sniper02], [])
    sleep_until(pt_dock03.is_triggered())
    fight([sq_bridge01, sq_bridge02, sq_bridge03, sq_bridge_sniper01, sq_bridge_sniper02], [])
    sleep_until(pt_bay01.is_triggered())
    fight([sq_bay01, sq_bay02, sq_bay_captain, sq_bay_vandals, sq_bay_sniper01, sq_bay_sniper02], [])
    sleep_until(pt_skiff.is_triggered())
    fight([sq_skiff], [])
    fight_done = true

def cleared():
    return fight_done

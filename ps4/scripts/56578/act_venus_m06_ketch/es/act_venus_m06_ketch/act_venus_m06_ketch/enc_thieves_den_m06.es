# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_venus_m06_ketch\act_venus_m06_ketch\enc_thieves_den_m06.es
#
# The thieves' den: the encounter of phase_thieves_den_hunt_kell, in the bundle
# enc_thieves_den_m06 (slice set 184). The caldera entry squad, the den's bottom, ledge and top
# squads, the major vandals (rifle and blade), the vandal shanks and the ledge snipers. Authored
# from the row names; the order, and which squads come at which volume, are ours (the rows say
# neither). Not written: the candy objects (explosive), the squad groups (the rows list no
# children) and the encounter's AI objective.

@activity_bundle("enc_thieves_den_m06")
bool fight_done = false
trigger_volume tv_bottom
player_trigger pt_bottom bind(tv_bottom)
trigger_volume tv_top
player_trigger pt_top bind(tv_top)
trigger_volume tv_vandals_advance
player_trigger pt_vandals_advance bind(tv_vandals_advance)
squad sq_caldera_ent01
squad sq_den_bottom01
squad sq_den_bottom02
squad sq_den_bottom03
squad sq_den_ledge01
squad sq_den_ledge02
squad sq_den_ledge03
squad sq_ledge_sniper01
squad sq_ledge_sniper02
squad sq_vandal_shank_support
squad sq_major_vandals_rifle
squad sq_major_vandals_blade
squad sq_den_top01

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

# The party's presence at the den's bottom volume (ours: the phase has no trigger of its own).
def arrived():
    return pt_bottom.is_triggered()

def begin_fight():
    sc_fight.wake()

script sc_fight():
    fight([sq_caldera_ent01, sq_den_bottom01, sq_den_bottom02, sq_den_bottom03], [])
    fight([sq_den_ledge01, sq_den_ledge02, sq_den_ledge03, sq_ledge_sniper01, sq_ledge_sniper02, sq_vandal_shank_support], [])
    sleep_until(pt_vandals_advance.is_triggered())
    fight([sq_major_vandals_rifle, sq_major_vandals_blade], [])
    sleep_until(pt_top.is_triggered())
    fight([sq_den_top01], [])
    fight_done = true

def cleared():
    return fight_done

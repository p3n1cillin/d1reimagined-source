# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_moon_m6_reactor\act_moon_m6_reactor\enc_reactor_m6.es
#
# The reactor: the encounter of phase_reactor, phase_reactor_darkness and phase_reactor_final, in
# the bundle enc_reactor_m6 (slice set 72). The entry, foyer and storage squads (the foyer's
# knight and thralls, the storage's ogre, thralls and troopers), the ledge's dregs, the three
# minion groups, the chamber's troopers and the boss (squad sq_boss, member __knight_ultra), the
# button (sp_placement_button) and the reactor prefab (sp_specops_reactor). Authored from the row
# names; the order is ours. Not written: the capacitors, the door (objects), the knight's intro
# performance (per_knight_ultra_intro) and the invincible hop-ons (ho_invincible_boss,
# sp_specops_reactor.ho_invincible) and their filters, the three minion attack objectives, the
# boss and clear filters, the action points, the kill volume, the announce sequences and the squad
# groups (the rows list no children).

@activity_bundle("enc_reactor_m6")
bool kill_done = false
bool boss_done = false
trigger_volume tv_entry
player_trigger pt_entry bind(tv_entry)
trigger_volume tv_foyer
player_trigger pt_foyer bind(tv_foyer)
trigger_volume tv_storage
player_trigger pt_storage bind(tv_storage)
trigger_volume tv_chamber_approach
player_trigger pt_chamber_approach bind(tv_chamber_approach)
trigger_volume tv_chamber
player_trigger pt_chamber bind(tv_chamber)
squad_member sq_boss__knight_ultra
squad sq_entry_trooper_a
squad sq_entry_trooper_b
squad sq_entry_trooper_c
squad sq_entry_trooper_d
squad sq_ledge_dreg_a
squad sq_ledge_dreg_b
squad sq_foyer_thrall_a
squad sq_foyer_thrall_b
squad sq_foyer_thrall_c
squad sq_foyer_knight
squad sq_storage_trooper_a
squad sq_storage_trooper_b
squad sq_storage_trooper_c
squad sq_storage_thrall_a
squad sq_storage_thrall_b
squad sq_storage_ogre
squad sq_chamber_trooper_a
squad sq_chamber_trooper_b
squad sq_minions_a_trooper_a
squad sq_minions_a_trooper_b
squad sq_minions_a_thrall_a
squad sq_minions_a_thrall_b
squad sq_minions_b_trooper_a
squad sq_minions_b_trooper_b
squad sq_minions_b_wizard_a
squad sq_minions_c_trooper_a
squad sq_minions_c_trooper_b
squad sq_minions_c_knight_a
squad sq_minions_c_knight_b
squad sq_boss
act_moon_m6_reactor_interact sp_placement_button
act_moon_m6_reactor_specops sp_specops_reactor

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

def begin_kill():
    sc_kill.wake()

script sc_kill():
    sleep_until(pt_entry.is_triggered())
    fight([sq_entry_trooper_a, sq_entry_trooper_b, sq_entry_trooper_c, sq_entry_trooper_d, sq_ledge_dreg_a, sq_ledge_dreg_b], [])
    sleep_until(pt_foyer.is_triggered())
    fight([sq_foyer_thrall_a, sq_foyer_thrall_b, sq_foyer_thrall_c, sq_foyer_knight], [])
    sleep_until(pt_storage.is_triggered())
    fight([sq_storage_trooper_a, sq_storage_trooper_b, sq_storage_trooper_c, sq_storage_thrall_a, sq_storage_thrall_b, sq_storage_ogre], [])
    kill_done = true

def kill_cleared():
    return kill_done

def arm_button():
    sp_placement_button.arm()

def button_used():
    return sp_placement_button.used()

def begin_boss():
    sc_boss.wake()

script sc_boss():
    sleep_until(pt_chamber_approach.is_triggered())
    fight([sq_chamber_trooper_a, sq_chamber_trooper_b], [])
    sleep_until(pt_chamber.is_triggered())
    place_squads([sq_minions_a_trooper_a, sq_minions_a_trooper_b, sq_minions_a_thrall_a, sq_minions_a_thrall_b, sq_minions_b_trooper_a, sq_minions_b_trooper_b, sq_minions_b_wizard_a, sq_minions_c_trooper_a, sq_minions_c_trooper_b, sq_minions_c_knight_a, sq_minions_c_knight_b, sq_boss], [])
    wait_fall(sq_boss__knight_ultra)
    sleep_until(squads_dead([sq_minions_a_trooper_a, sq_minions_a_trooper_b, sq_minions_a_thrall_a, sq_minions_a_thrall_b, sq_minions_b_trooper_a, sq_minions_b_trooper_b, sq_minions_b_wizard_a, sq_minions_c_trooper_a, sq_minions_c_trooper_b, sq_minions_c_knight_a, sq_minions_c_knight_b], []))
    boss_done = true

def boss_cleared():
    return boss_done

def arm_reactor():
    sp_specops_reactor.arm()

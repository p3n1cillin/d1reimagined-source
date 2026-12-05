# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mars_portal_2_com01\mars_portal_2_com01\enc_tank_portal2_com01.es
#
# The tank: the encounter of phase05_tank_commander, in the bundle enc_tank_portal2_com01
# (slice set 184). Four staging squads, the repair bay's resident squads, an ultra
# gladiator (its member __ultra_gladiator) with supports and four waves of
# reinforcements, the tank door and the party-damage zones. Authored from the row
# names; the order is ours. Not written: the sixteen danger-zone objects, their
# volumes, hop-ons and filters, the stim and the smoke, the anti-camp squad and
# monitor, the AI objectives and the squad groups (the rows list no children).

@activity_bundle("enc_tank_portal2_com01")
bool staging_done = false
bool repair_done = false
squad sq_tank_taken_upper
squad sq_tank_taken_middle_right
squad sq_tank_taken_middle_center
squad sq_tank_taken_middle_left
squad sq_tank_taken_middle_back
squad sq_tank_taken_middle_back_right
squad sq_tank_taken_middle_center_hold
squad sq_tank_taken_middle_center_hold_named
squad sq_tank_taken_exit
squad sq_tank_taken_bossroom_anchor
squad sq_tank_taken_bossroom_fodder
squad sq_tank_cabal_bossroom_defenders
object o_tank_door
squad sq_staging_anchor1
squad sq_staging_support1
squad sq_staging_support2
squad sq_staging_support3
trigger_volume tv_staging_repair_trans
player_trigger pt_staging_repair_trans bind(tv_staging_repair_trans)
squad sq_repair_resident_anchor1
squad sq_repair_resident_support1
squad sq_repair_resident_support2
squad sq_repair_ultra_gladiator
squad sq_repair_ultra_support1
squad sq_repair_ultra_support1a
squad sq_repair_reinforce_support1
squad sq_repair_ultra_reinf_anchor1
squad sq_repair_ultra_reinf_support1
squad sq_repair_ultra_reinf_support1a
squad sq_repair_ultra_reinf_support2
squad sq_repair_ultra_reinf_support2a
squad sq_repair_ultra_reinf_support3
squad sq_repair_ultra_reinf_support3a
squad sq_repair_ultra_reinf_ammo
squad_member sq_repair_ultra_gladiator__ultra_gladiator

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

def begin_staging():
    o_tank_door.create()
    sc_staging.wake()

script sc_staging():
    fight([sq_staging_anchor1, sq_staging_support1])
    fight([sq_staging_support2, sq_staging_support3])
    fight([sq_tank_taken_upper, sq_tank_taken_middle_right, sq_tank_taken_middle_center])
    fight([sq_tank_taken_middle_left, sq_tank_taken_middle_back, sq_tank_taken_middle_back_right])
    staging_done = true

def staging_cleared():
    return staging_done

def in_repair():
    return pt_staging_repair_trans.is_triggered()

def begin_repair():
    o_tank_door.delete_object()
    sc_repair.wake()

# The resident squads, the ultra gladiator with its supports, then the
# reinforcement waves in turn; the phase ends when the gladiator is down and the
# last wave is dead.
script sc_repair():
    fight([sq_repair_resident_anchor1, sq_repair_resident_support1, sq_repair_resident_support2])
    place_group([sq_repair_ultra_gladiator, sq_repair_ultra_support1, sq_repair_ultra_support1a, sq_repair_reinforce_support1])
    sleep_until(group_dead([sq_repair_ultra_support1, sq_repair_ultra_support1a, sq_repair_reinforce_support1]))
    fight([sq_repair_ultra_reinf_anchor1, sq_repair_ultra_reinf_support1, sq_repair_ultra_reinf_support1a])
    fight([sq_repair_ultra_reinf_support2, sq_repair_ultra_reinf_support2a])
    fight([sq_repair_ultra_reinf_support3, sq_repair_ultra_reinf_support3a, sq_repair_ultra_reinf_ammo])
    fight([sq_tank_taken_middle_center_hold, sq_tank_taken_middle_center_hold_named, sq_tank_taken_exit])
    fight([sq_tank_taken_bossroom_anchor, sq_tank_taken_bossroom_fodder, sq_tank_cabal_bossroom_defenders])
    wait_fall(sq_repair_ultra_gladiator__ultra_gladiator)
    repair_done = true

def repair_cleared():
    return repair_done

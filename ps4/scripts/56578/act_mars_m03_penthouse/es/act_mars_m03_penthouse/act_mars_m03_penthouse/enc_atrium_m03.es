# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_mars_m03_penthouse\act_mars_m03_penthouse\enc_atrium_m03.es
#
# The office and atrium: the encounter of phase_m03_atrium_goto and phase_m03_atrium, in the
# bundle enc_atrium_m03 (slice set 0). Six office Cabal squads, the atrium's lower Cabal and Vex
# squads (with the Vex clouds and a minotaur) and its upper Cabal squads (with a centurion).
# Authored from the row names; the order, and which squads come at which volume, are ours (the
# rows say neither). Not written: the dummy doors (objects), the squad groups (the rows list no
# children), the third office volume (pt_office_third), the atrium's landing, balcony and up
# volumes and the encounter's AI objectives.

@activity_bundle("enc_atrium_m03")
bool office_done = false
bool atrium_done = false
trigger_volume tv_office_entry
player_trigger pt_office_entry bind(tv_office_entry)
trigger_volume tv_office_mid
player_trigger pt_office_mid bind(tv_office_mid)
trigger_volume tv_office_exit
player_trigger pt_office_exit bind(tv_office_exit)
trigger_volume tv_atrium_entry
player_trigger pt_atrium_entry bind(tv_atrium_entry)
trigger_volume tv_atrium_mid
player_trigger pt_atrium_mid bind(tv_atrium_mid)
squad sq_office_cabal_support1
squad sq_office_cabal_support2
squad sq_office_cabal_support3
squad sq_office_cabal_support4
squad sq_office_cabal_support5
squad sq_office_cabal_support6
squad sq_atrium_dn_cabal_support1
squad sq_atrium_dn_cabal_support2
squad sq_atrium_dn_cabal_support3
squad sq_atrium_dn_cabal_support4
squad sq_atrium_dn_vex_cloud1
squad sq_atrium_dn_vex_cloud2
squad sq_atrium_dn_vex_anchor1
squad sq_atrium_dn_vex_support1
squad sq_atrium_dn_vex_support2
squad sq_atrium_up_cabal_anchor1
squad sq_atrium_up_cabal_support1
squad sq_atrium_up_cabal_support2
squad sq_atrium_up_cabal_support3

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

def begin_office():
    sc_office.wake()

script sc_office():
    sleep_until(pt_office_entry.is_triggered())
    fight([sq_office_cabal_support1, sq_office_cabal_support2], [])
    sleep_until(pt_office_mid.is_triggered())
    fight([sq_office_cabal_support3, sq_office_cabal_support4], [])
    sleep_until(pt_office_exit.is_triggered())
    fight([sq_office_cabal_support5, sq_office_cabal_support6], [])
    office_done = true

def begin_atrium():
    sc_atrium.wake()

script sc_atrium():
    sleep_until(pt_atrium_entry.is_triggered())
    fight([sq_atrium_dn_cabal_support1, sq_atrium_dn_cabal_support2, sq_atrium_dn_cabal_support3, sq_atrium_dn_cabal_support4, sq_atrium_dn_vex_cloud1, sq_atrium_dn_vex_cloud2, sq_atrium_dn_vex_anchor1, sq_atrium_dn_vex_support1, sq_atrium_dn_vex_support2], [])
    sleep_until(pt_atrium_mid.is_triggered())
    fight([sq_atrium_up_cabal_anchor1, sq_atrium_up_cabal_support1, sq_atrium_up_cabal_support2, sq_atrium_up_cabal_support3], [])
    atrium_done = true

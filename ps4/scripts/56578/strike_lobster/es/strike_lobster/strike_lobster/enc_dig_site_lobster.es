# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_lobster\strike_lobster\enc_dig_site_lobster.es
#
# The dig site: the encounter of dig_site_phase, in the bundle enc_dig_site_lobster (slice set
# 40). Ten strike squads (sq_strike01 to 10, with the three parts of the fifth), the three pad
# counter squads and the carry prefab (pf_vex_carry_digsite). Every squad also has a _taken copy
# (the Taken set; the rows hold both and no rule picking one); the plain set is placed, ours.
# Authored from the row names; the order, and which squad belongs to which volume, are ours. Not
# written: the three Vex clouds (cloud squads with their cloud members), the Taken polyps and
# Blight prefabs, the pad prefab (altar, volume, monitor, AI objective), the turret prefab, the
# mines, the ammo drops, the Vex shield, the door device, the candy objects, the bubble monitor,
# the shenanigans volume and monitor, the kill volumes and the AI objectives.

@activity_bundle("enc_dig_site_lobster")
bool approach_done = false
bool pad_done = false
trigger_volume tv_dig_site_suicide
player_trigger pt_dig_site_suicide bind(tv_dig_site_suicide)
trigger_volume tv_dig_site_hydra
player_trigger pt_dig_site_hydra bind(tv_dig_site_hydra)
trigger_volume tv_dig_site_music
player_trigger pt_dig_site_music bind(tv_dig_site_music)
squad sq_strike01
squad sq_strike02
squad sq_strike03
squad sq_strike04
squad sq_strike05a
squad sq_strike05b
squad sq_strike05c
squad sq_strike06
squad sq_strike07
squad sq_strike08
squad sq_strike09
squad sq_strike10
squad sq_pad_counter1
squad sq_pad_counter2
squad sq_pad_counter3
strike_lobster_carry pf_vex_carry_digsite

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

def begin_approach():
    sc_approach.wake()

# The first waves, the suicide volume's, then the hydra volume's and the last ones.
script sc_approach():
    fight([sq_strike01, sq_strike02, sq_strike03, sq_strike04], [])
    sleep_until(pt_dig_site_suicide.is_triggered())
    fight([sq_strike05a, sq_strike05b, sq_strike05c, sq_strike06, sq_strike07], [])
    sleep_until(pt_dig_site_hydra.is_triggered())
    fight([sq_strike08, sq_strike09, sq_strike10], [])
    approach_done = true

def approach_cleared():
    return approach_done

def arm_carry():
    pf_vex_carry_digsite.arm()

def carry_used():
    return pf_vex_carry_digsite.used()

def begin_pad():
    sc_pad.wake()

script sc_pad():
    fight([sq_pad_counter1, sq_pad_counter2, sq_pad_counter3], [])
    pad_done = true

def pad_cleared():
    return pad_done

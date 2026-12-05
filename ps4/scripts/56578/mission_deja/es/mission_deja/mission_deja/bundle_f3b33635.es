# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_deja\mission_deja\bundle_f3b33635.es
#
# The launch tubes: the bundle 0xf3b33635 (slice set 24; no name found for it). Written: the
# squads one run of the live capture shows change, in that order: the D ambush's first-wave
# anchors 0 and 2, then 1; the second wave's anchors and skirmishers; the third wave's Hive
# anchors 0 and 1 with Hive assault 0; Hive assault 1; the first-wave snipers, the third wave's
# Fallen anchor and snipers, Hive assault 2; the E ambush's snipers, skirmishers and turret squad;
# the F ambush's wizard 0 with hunter 0. Not written: the F ambush's suppressor, the E ambush's
# suppressors, the E and F triggers and volumes, the third and fourth door devices and locks, the
# Taken fx object, the kill volumes, the trooper utility objects and the squad groups: one run of
# the live capture does not show them change and what places them is not in the rows.

@activity_bundle(0xf3b33635)
bool d_done = false
bool e_done = false
bool f_done = false
static_array<squad, 3> ambush_d_wave_1_anchor_squads
static_array<squad, 2> ambush_d_wave_2_anchor_squads
static_array<squad, 4> ambush_d_wave_2_skirmisher_squads
static_array<squad, 2> ambush_d_wave_3_hive_anchor_squads
static_array<squad, 3> ambush_d_wave_3_hive_assault_squads
static_array<squad, 4> ambush_d_wave_1_sniper_squads
static_array<squad, 1> ambush_d_wave_3_fallen_anchor_squads
static_array<squad, 6> ambush_d_wave_3_fallen_sniper_squads
static_array<squad, 3> ambush_e_sniper_squads
static_array<squad, 3> ambush_e_skirmisher_squads
static_array<squad, 1> ambush_f_wizard_squads
static_array<squad, 1> ambush_f_hunter_squads
squad ambush_e_turret_squad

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

def begin_d():
    sc_d.wake()

script sc_d():
    place_squads([ambush_d_wave_1_anchor_squads[0], ambush_d_wave_1_anchor_squads[2]], [])
    sleep_until(squads_dead([ambush_d_wave_1_anchor_squads[0], ambush_d_wave_1_anchor_squads[2]], []))
    place_squads([ambush_d_wave_1_anchor_squads[1]], [])
    sleep_until(squads_dead([ambush_d_wave_1_anchor_squads[1]], []))
    place_squads([ambush_d_wave_2_anchor_squads[0], ambush_d_wave_2_anchor_squads[1], ambush_d_wave_2_skirmisher_squads[0], ambush_d_wave_2_skirmisher_squads[1], ambush_d_wave_2_skirmisher_squads[2], ambush_d_wave_2_skirmisher_squads[3]], [])
    sleep_until(squads_dead([ambush_d_wave_2_anchor_squads[0], ambush_d_wave_2_anchor_squads[1], ambush_d_wave_2_skirmisher_squads[0], ambush_d_wave_2_skirmisher_squads[1], ambush_d_wave_2_skirmisher_squads[2], ambush_d_wave_2_skirmisher_squads[3]], []))
    place_squads([ambush_d_wave_3_hive_anchor_squads[0], ambush_d_wave_3_hive_anchor_squads[1], ambush_d_wave_3_hive_assault_squads[0]], [])
    sleep_until(squads_dead([ambush_d_wave_3_hive_anchor_squads[0], ambush_d_wave_3_hive_anchor_squads[1], ambush_d_wave_3_hive_assault_squads[0]], []))
    place_squads([ambush_d_wave_3_hive_assault_squads[1]], [])
    sleep_until(squads_dead([ambush_d_wave_3_hive_assault_squads[1]], []))
    d_done = true

def d_cleared():
    return d_done

def begin_e():
    sc_e.wake()

script sc_e():
    place_squads([ambush_d_wave_1_sniper_squads[0], ambush_d_wave_1_sniper_squads[1], ambush_d_wave_1_sniper_squads[2], ambush_d_wave_1_sniper_squads[3]], [])
    sleep_until(squads_dead([ambush_d_wave_1_sniper_squads[0], ambush_d_wave_1_sniper_squads[1], ambush_d_wave_1_sniper_squads[2], ambush_d_wave_1_sniper_squads[3]], []))
    place_squads([ambush_d_wave_3_fallen_anchor_squads[0], ambush_d_wave_3_fallen_sniper_squads[0], ambush_d_wave_3_fallen_sniper_squads[1], ambush_d_wave_3_fallen_sniper_squads[2], ambush_d_wave_3_fallen_sniper_squads[3], ambush_d_wave_3_fallen_sniper_squads[4], ambush_d_wave_3_fallen_sniper_squads[5]], [])
    sleep_until(squads_dead([ambush_d_wave_3_fallen_anchor_squads[0], ambush_d_wave_3_fallen_sniper_squads[0], ambush_d_wave_3_fallen_sniper_squads[1], ambush_d_wave_3_fallen_sniper_squads[2], ambush_d_wave_3_fallen_sniper_squads[3], ambush_d_wave_3_fallen_sniper_squads[4], ambush_d_wave_3_fallen_sniper_squads[5]], []))
    place_squads([ambush_d_wave_3_hive_assault_squads[2]], [])
    sleep_until(squads_dead([ambush_d_wave_3_hive_assault_squads[2]], []))
    place_squads([ambush_e_sniper_squads[0], ambush_e_sniper_squads[1], ambush_e_sniper_squads[2]], [])
    sleep_until(squads_dead([ambush_e_sniper_squads[0], ambush_e_sniper_squads[1], ambush_e_sniper_squads[2]], []))
    place_squads([ambush_e_skirmisher_squads[0], ambush_e_skirmisher_squads[1], ambush_e_skirmisher_squads[2]], [])
    sleep_until(squads_dead([ambush_e_skirmisher_squads[0], ambush_e_skirmisher_squads[1], ambush_e_skirmisher_squads[2]], []))
    place_squads([ambush_e_turret_squad], [])
    sleep_until(squads_dead([ambush_e_turret_squad], []))
    e_done = true

def e_cleared():
    return e_done

def begin_f():
    sc_f.wake()

script sc_f():
    place_squads([ambush_f_wizard_squads[0], ambush_f_hunter_squads[0]], [])
    sleep_until(squads_dead([ambush_f_wizard_squads[0], ambush_f_hunter_squads[0]], []))
    f_done = true

def f_cleared():
    return f_done

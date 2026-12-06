# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_hound\mission_hound\bundle_7aae6008.es
#
# The bunker: the bundle 0x7aae6008 (slice set 32; no name found for it). Written: its 27 squads,
# in three groups by the names (nine exterior squads, 13 interior squads, four top squads and the
# second interior's left-front squad). The groups are ours. Not written: the shield barriers, the
# four enemy objectives and the four triggers (their volumes carry other names).

@activity_bundle(0x7aae6008)
bool exterior_done = false
bool interior_done = false
bool top_done = false
squad hound_bunker_ext_vandal_1_squad
squad hound_bunker_ext_serv_1_vandal_2_squad
squad hound_bunker_ext_vandal_1_shank_3_squad
squad hound_bunker_ext_capt_2_squad
squad hound_bunker_ext_skiff_squad
squad hound_bunker_ext_dreg_2_squad
squad hound_bunker_ext_dreg_2_squad_2
squad hound_bunker_ext_vand_1_squad_2
squad hound_bunker_ext_dreg_1_vand_1_squad
squad hound_bunker_int_dreg_2_squad
squad hound_bunker_int_vandal_1_dreg_2_squad
squad hound_bunker_int_capt_1_squad
squad hound_bunker_int_vandal_1_squad
squad hound_bunker_int_shank_1_dreg_1_squad
squad hound_bunker_int_vandal_2_squad_2
squad hound_bunker_int_vandal_2_squad
squad hound_bunker_int_shank_5_squad
squad hound_bunker_int_shank_3_squad
squad hound_bunker_int_dreg_2_shank_1_squad
squad hound_bunker_int_dreg_3_squad
squad hound_bunker_int_vandal_1_squad_2
squad hound_bunker_int_dreg_2_squad_2
squad hound_bunker_top_serv_1_squad
squad hound_bunker_top_shank_3_squad
squad hound_bunker_top_vandal_2_squad
squad hound_bunker_top_vandal_3_squad
squad hound_bunker_int2_leftfront_squad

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

def begin_exterior():
    sc_exterior.wake()

script sc_exterior():
    place_squads([hound_bunker_ext_vandal_1_squad, hound_bunker_ext_serv_1_vandal_2_squad, hound_bunker_ext_vandal_1_shank_3_squad, hound_bunker_ext_capt_2_squad, hound_bunker_ext_skiff_squad, hound_bunker_ext_dreg_2_squad, hound_bunker_ext_dreg_2_squad_2, hound_bunker_ext_vand_1_squad_2, hound_bunker_ext_dreg_1_vand_1_squad], [])
    exterior_done = true

def exterior_cleared():
    return exterior_done

def begin_interior():
    sc_interior.wake()

script sc_interior():
    place_squads([hound_bunker_int_dreg_2_squad, hound_bunker_int_vandal_1_dreg_2_squad, hound_bunker_int_capt_1_squad, hound_bunker_int_vandal_1_squad, hound_bunker_int_shank_1_dreg_1_squad, hound_bunker_int_vandal_2_squad_2, hound_bunker_int_vandal_2_squad, hound_bunker_int_shank_5_squad, hound_bunker_int_shank_3_squad, hound_bunker_int_dreg_2_shank_1_squad, hound_bunker_int_dreg_3_squad, hound_bunker_int_vandal_1_squad_2, hound_bunker_int_dreg_2_squad_2], [])
    sleep_until(squads_dead([hound_bunker_int_dreg_2_squad, hound_bunker_int_vandal_1_dreg_2_squad, hound_bunker_int_capt_1_squad, hound_bunker_int_vandal_1_squad, hound_bunker_int_shank_1_dreg_1_squad, hound_bunker_int_vandal_2_squad_2, hound_bunker_int_vandal_2_squad, hound_bunker_int_shank_5_squad, hound_bunker_int_shank_3_squad, hound_bunker_int_dreg_2_shank_1_squad, hound_bunker_int_dreg_3_squad, hound_bunker_int_vandal_1_squad_2, hound_bunker_int_dreg_2_squad_2], []))
    interior_done = true

def interior_cleared():
    return interior_done

def begin_top():
    sc_top.wake()

script sc_top():
    place_squads([hound_bunker_top_serv_1_squad, hound_bunker_top_shank_3_squad, hound_bunker_top_vandal_2_squad, hound_bunker_top_vandal_3_squad, hound_bunker_int2_leftfront_squad], [])
    sleep_until(squads_dead([hound_bunker_top_serv_1_squad, hound_bunker_top_shank_3_squad, hound_bunker_top_vandal_2_squad, hound_bunker_top_vandal_3_squad, hound_bunker_int2_leftfront_squad], []))
    top_done = true

def top_cleared():
    return top_done

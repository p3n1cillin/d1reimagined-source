# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_hound\mission_hound\bundle_9d3694b6.es
#
# The foundry: the bundle 0x9d3694b6 (slice set 168; no name found for it). Written: its 16 squads
# (a skiff squad, 14 interior squads and the explosive shank squad). The split into outside and
# interior is inferred from the names (ours). Not written: the six progress, encounter and shank
# triggers (their volumes carry other names), the interior enemy objective: nothing says what
# places them.

@activity_bundle(0x9d3694b6)
bool outside_done = false
bool interior_done = false
squad hound_foundry_skiff_1_squad
squad hound_foundry_int_dreg_2_vandal_1_squad
squad hound_foundry_int_vandal_1_squad
squad hound_foundry_int_dreg_2_squad
squad hound_foundry_int_vandal_sniper_squad
squad hound_foundry_int_vandal_1_squad_1
squad hound_foundry_int_vandal_2_squad
squad hound_foundry_int_dreg_2_squad_1
squad hound_foundry_int_dreg_2_squad_2
squad hound_foundry_int_dreg_2_squad_3
squad hound_foundry_int_shank_2_squad
squad hound_foundry_int_shank_3_squad
squad hound_foundry_int_vandal_1_dreg_2_squad
squad hound_foundry_int_vandal_1_squad_2
squad hound_foundry_int_vandal_1_squad_3
squad hound_foundry_int_expl_shank_3_squad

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

def begin_outside():
    sc_outside.wake()

script sc_outside():
    place_squads([hound_foundry_skiff_1_squad], [])
    outside_done = true

def outside_cleared():
    return outside_done

def begin_interior():
    sc_interior.wake()

script sc_interior():
    place_squads([hound_foundry_int_dreg_2_vandal_1_squad, hound_foundry_int_vandal_1_squad, hound_foundry_int_dreg_2_squad, hound_foundry_int_vandal_sniper_squad, hound_foundry_int_vandal_1_squad_1, hound_foundry_int_vandal_2_squad, hound_foundry_int_dreg_2_squad_1, hound_foundry_int_dreg_2_squad_2, hound_foundry_int_dreg_2_squad_3, hound_foundry_int_shank_2_squad, hound_foundry_int_shank_3_squad, hound_foundry_int_vandal_1_dreg_2_squad, hound_foundry_int_vandal_1_squad_2, hound_foundry_int_vandal_1_squad_3, hound_foundry_int_expl_shank_3_squad, hound_foundry_int_expl_shank_3_squad], [])
    sleep_until(squads_dead([hound_foundry_int_dreg_2_vandal_1_squad, hound_foundry_int_vandal_1_squad, hound_foundry_int_dreg_2_squad, hound_foundry_int_vandal_sniper_squad, hound_foundry_int_vandal_1_squad_1, hound_foundry_int_vandal_2_squad, hound_foundry_int_dreg_2_squad_1, hound_foundry_int_dreg_2_squad_2, hound_foundry_int_dreg_2_squad_3, hound_foundry_int_shank_2_squad, hound_foundry_int_shank_3_squad, hound_foundry_int_vandal_1_dreg_2_squad, hound_foundry_int_vandal_1_squad_2, hound_foundry_int_vandal_1_squad_3, hound_foundry_int_expl_shank_3_squad, hound_foundry_int_expl_shank_3_squad], []))
    interior_done = true

def interior_cleared():
    return interior_done

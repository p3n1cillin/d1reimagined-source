# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\venus_raid_1\venus_raid_1\enc_raid_bridge_defense.es
#
# The Confluxes: the encounter of bridge_phase01, in the bundle
# enc_raid_bridge_defense. Three Confluxes (left, right, centre), three levels of
# wave squads (sq_bridge_lvl0_*, lvl1_*, lvl2_*, each with a second copy
# suffixed _1), five panic squads a side, two panic harpies and a death squad a
# side. Authored from the row names and the community's description of the D1
# raid (Destinypedia, unverified): the front Conflux first, then the left and
# right, then all three, each defended against a wave, and "the Templar
# summons its legions" after the waves. Our arrangement: the three levels are
# the three stages (inferred: three levels, three stages), a stage places its
# level's six squads and then the level's copies, a panic squad (and its
# harpies after the last) follows each of the first six waves, and the death
# squads come when the party reaches each monitor. Not written: the Expulsion
# hydra (venus_raid_expulsion), the pit wells (venus_raid_pit_p1), the sacrifice
# counts, the hostile objects, the firing areas and the p_timer.

@activity_bundle("enc_raid_bridge_defense")
objective obj_raid_bridge_defense
venus_raid_1_conflux venus_raid_defense_left
venus_raid_1_conflux venus_raid_defense_right
venus_raid_1_conflux_center venus_raid_defense_center
squad sq_bridge_lvl0_f_left
squad sq_bridge_lvl0_f_right
squad sq_bridge_lvl0_n_left
squad sq_bridge_lvl0_n_right
squad sq_bridge_lvl0_c_left
squad sq_bridge_lvl0_c_right
squad sq_bridge_lvl1_f_left
squad sq_bridge_lvl1_f_right
squad sq_bridge_lvl1_n_left
squad sq_bridge_lvl1_n_right
squad sq_bridge_lvl1_c_left
squad sq_bridge_lvl1_c_right
squad sq_bridge_lvl2_f_left
squad sq_bridge_lvl2_f_right
squad sq_bridge_lvl2_n_left
squad sq_bridge_lvl2_n_right
squad sq_bridge_lvl2_c_left
squad sq_bridge_lvl2_c_right
squad sq_bridge_lvl0_f_left_1
squad sq_bridge_lvl0_f_right_1
squad sq_bridge_lvl0_n_left_1
squad sq_bridge_lvl0_n_right_1
squad sq_bridge_lvl0_c_left_1
squad sq_bridge_lvl0_c_right_1
squad sq_bridge_lvl1_f_left_1
squad sq_bridge_lvl1_f_right_1
squad sq_bridge_lvl1_n_left_1
squad sq_bridge_lvl1_n_right_1
squad sq_bridge_lvl1_c_left_1
squad sq_bridge_lvl1_c_right_1
squad sq_bridge_lvl2_f_left_1
squad sq_bridge_lvl2_f_right_1
squad sq_bridge_lvl2_n_left_1
squad sq_bridge_lvl2_n_right_1
squad sq_bridge_lvl2_c_left_1
squad sq_bridge_lvl2_c_right_1
static_array<squad, 5> sq_panic_left
static_array<squad, 5> sq_panic_right
squad sq_panic_harpy_left
squad sq_panic_harpy_right
squad sq_deathsquad_left
squad sq_deathsquad_right
squad sq_cloud
trigger_volume tv_defense_start
player_trigger pt_defense_start bind(tv_defense_start)
trigger_volume tv_defense_deathsquad_left
player_monitor pm_defense_deathsquad_left bind(tv_defense_deathsquad_left)
trigger_volume tv_defense_deathsquad_right
player_monitor pm_defense_deathsquad_right bind(tv_defense_deathsquad_right)
int stages_done = 0

def begin():
    sc_defense.wake()
    sc_deathsquad_left.wake()
    sc_deathsquad_right.wake()

def place_group(squads):
    for sq in squads:
        sq.set_objective(obj_raid_bridge_defense)
        sq.place()

def group_dead(squads):
    for sq in squads:
        if sq.alive_count() > 0:
            return false
    return true

def level0():
    return [sq_bridge_lvl0_f_left, sq_bridge_lvl0_f_right, sq_bridge_lvl0_n_left, sq_bridge_lvl0_n_right, sq_bridge_lvl0_c_left, sq_bridge_lvl0_c_right]

def level0_copies():
    return [sq_bridge_lvl0_f_left_1, sq_bridge_lvl0_f_right_1, sq_bridge_lvl0_n_left_1, sq_bridge_lvl0_n_right_1, sq_bridge_lvl0_c_left_1, sq_bridge_lvl0_c_right_1]

def level1():
    return [sq_bridge_lvl1_f_left, sq_bridge_lvl1_f_right, sq_bridge_lvl1_n_left, sq_bridge_lvl1_n_right, sq_bridge_lvl1_c_left, sq_bridge_lvl1_c_right]

def level1_copies():
    return [sq_bridge_lvl1_f_left_1, sq_bridge_lvl1_f_right_1, sq_bridge_lvl1_n_left_1, sq_bridge_lvl1_n_right_1, sq_bridge_lvl1_c_left_1, sq_bridge_lvl1_c_right_1]

def level2():
    return [sq_bridge_lvl2_f_left, sq_bridge_lvl2_f_right, sq_bridge_lvl2_n_left, sq_bridge_lvl2_n_right, sq_bridge_lvl2_c_left, sq_bridge_lvl2_c_right]

def level2_copies():
    return [sq_bridge_lvl2_f_left_1, sq_bridge_lvl2_f_right_1, sq_bridge_lvl2_n_left_1, sq_bridge_lvl2_n_right_1, sq_bridge_lvl2_c_left_1, sq_bridge_lvl2_c_right_1]

def panic_wave(n):
    return [sq_panic_left[n], sq_panic_right[n]]

def stage_done(n):
    return stages_done >= n

# One wave of a stage: the level's squads (or its copies) with the panic
# squads that follow it, all down before the next.
def wave(squads, panic_index):
    place_group(squads)
    if panic_index < 5:
        place_group(panic_wave(panic_index))
    sleep_until(group_dead(squads) and (panic_index >= 5 or group_dead(panic_wave(panic_index))))

script sc_deathsquad_left():
    sleep_until(pm_defense_deathsquad_left.test_any_inside())
    place_group([sq_deathsquad_left])

script sc_deathsquad_right():
    sleep_until(pm_defense_deathsquad_right.test_any_inside())
    place_group([sq_deathsquad_right])

script sc_defense():
    sleep_until(pt_defense_start.is_triggered())
    # Stage 1: the front Conflux.
    venus_raid_defense_center.raise()
    wave(level0(), 0)
    wave(level0_copies(), 1)
    stages_done = 1
    # Stage 2: the left and right Confluxes.
    venus_raid_defense_left.raise()
    venus_raid_defense_right.raise()
    wave(level1(), 2)
    wave(level1_copies(), 3)
    stages_done = 2
    # Stage 3: all three, the cloud with them, and the panic harpies after the
    # last wave.
    place_group([sq_cloud])
    wave(level2(), 4)
    wave(level2_copies(), 5)
    place_group([sq_panic_harpy_left, sq_panic_harpy_right])
    sleep_until(group_dead([sq_panic_harpy_left, sq_panic_harpy_right]))
    stages_done = 3

# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\moon_raid_1\moon_raid_1\raid1_lens_council.es
#
# The council hall: the encounter of raid1_lens_council_phase, in bundle
# 1372727977 (fnv1("raid1_lens_council")). Kneeling knights, intro acolytes,
# knights and boomers, the top cleavers, a left and a right side (each with a
# wizard), thrall, a left and a right hall, and the boss room with the boss
# squad (sq_boss), its two knights, two turrets, three ogres with their
# acolytes and a red knight. Who the boss is, is INFERRED (Ir Yut, the
# Deathsinger, from the wizards and kneeling knights around a boss squad; no
# row names her). The community (unverified) has her sing a death song the
# party must outlast by killing her; no song row exists, so none is written.
# The order is ours, from the objectives' names (intro, top cleavers, left and
# right side, left and right hall, boss room) and the three player triggers;
# the capture has no trigger for this phase that resolves (README). Not
# written: the invulnerability filter (ho_invulnerable, of_invulnerable) and
# the record timer.

@activity_bundle("raid1_lens_council")
objective obj_intro
objective obj_top_cleavers
objective obj_left_side
objective obj_right_side
objective obj_left_hall
objective obj_right_hall
objective obj_boss_room
squad sq_kneeling_knight_1
squad_member sq_kneeling_knight_1__cell_1
squad sq_kneeling_knight_2
squad_member sq_kneeling_knight_2__cell_1
static_array<squad, 3> sq_intro_acolytes
squad sq_intro_knight_1
squad sq_intro_knight_2
static_array<squad, 3> sq_intro_knight_right
static_array<squad, 3> sq_intro_knight_left
squad sq_intro_boomer_1
squad sq_intro_boomer_2
squad sq_top_cleaver_left
squad sq_top_cleaver_right
squad sq_left_wizard
squad_member sq_left_wizard__cell_1
squad sq_left_acolytes_1
squad sq_left_acolytes_2
squad sq_left_acolytes
squad sq_left_cleaver_1
squad sq_left_cleaver_2
squad sq_right_wizard
squad_member sq_right_wizard__cell_1
squad sq_right_acolytes_1
squad sq_right_acolytes_2
squad sq_right_acolytes
squad sq_right_cleaver_1
squad sq_right_cleaver_2
squad sq_thrall_left_1
squad sq_thrall_left_2
squad sq_thrall_left_3
squad sq_thrall_right_1
squad sq_thrall_right_2
squad sq_thrall_right_3
squad sq_left_hall_acolytes_1
squad sq_left_hall_acolytes_2
squad sq_left_hall_knight
squad sq_left_hall_cleaver_1
squad sq_left_hall_cleaver_2
squad sq_right_hall_acolytes_1
squad sq_right_hall_acolytes_2
squad sq_right_hall_knight
squad sq_right_hall_cleaver_1
squad sq_right_hall_cleaver_2
squad sq_boss
squad_member sq_boss__cell_1
squad sq_boss_knight_1
squad sq_boss_knight_2
squad sq_turret_left
squad_member sq_turret_left__cell_1
squad sq_turret_right
squad_member sq_turret_right__cell_1
static_array<squad, 3> sq_ogres
static_array<squad, 3> sq_ogre_acolytes
squad sq_red_knight
trigger_volume tv_start_encounter
player_trigger pt_start_encounter bind(tv_start_encounter)
trigger_volume tv_left_hall
player_trigger pt_left_hall bind(tv_left_hall)
trigger_volume tv_right_hall
player_trigger pt_right_hall bind(tv_right_hall)
bool council_done = false

def begin():
    sc_council.wake()

def place_group(squads, objective_row):
    for sq in squads:
        sq.set_objective(objective_row)
        sq.place()

def group_dead(squads):
    for sq in squads:
        if sq.alive_count() > 0:
            return false
    return true

def intro_squads():
    return [sq_kneeling_knight_1, sq_kneeling_knight_2, sq_intro_knight_1, sq_intro_knight_2, sq_intro_boomer_1, sq_intro_boomer_2]

def thrall_squads():
    return [sq_thrall_left_1, sq_thrall_left_2, sq_thrall_left_3, sq_thrall_right_1, sq_thrall_right_2, sq_thrall_right_3]

def left_side_squads():
    return [sq_left_wizard, sq_left_acolytes_1, sq_left_acolytes_2, sq_left_acolytes, sq_left_cleaver_1, sq_left_cleaver_2]

def right_side_squads():
    return [sq_right_wizard, sq_right_acolytes_1, sq_right_acolytes_2, sq_right_acolytes, sq_right_cleaver_1, sq_right_cleaver_2]

def left_hall_squads():
    return [sq_left_hall_acolytes_1, sq_left_hall_acolytes_2, sq_left_hall_knight, sq_left_hall_cleaver_1, sq_left_hall_cleaver_2]

def right_hall_squads():
    return [sq_right_hall_acolytes_1, sq_right_hall_acolytes_2, sq_right_hall_knight, sq_right_hall_cleaver_1, sq_right_hall_cleaver_2]

def boss_room_squads():
    return [sq_boss_knight_1, sq_boss_knight_2, sq_turret_left, sq_turret_right, sq_red_knight]

script sc_council():
    sleep_until(pt_start_encounter.is_triggered())
    # The intro: the kneeling knights stand, the acolytes, knights and boomers
    # come in.
    place_group(intro_squads(), obj_intro)
    place_group(sq_intro_acolytes, obj_intro)
    place_group(sq_intro_knight_right, obj_intro)
    place_group(sq_intro_knight_left, obj_intro)
    sleep_until(group_dead(intro_squads()) and group_dead(sq_intro_acolytes) and group_dead(sq_intro_knight_right) and group_dead(sq_intro_knight_left))
    place_group([sq_top_cleaver_left, sq_top_cleaver_right], obj_top_cleavers)
    sleep_until(group_dead([sq_top_cleaver_left, sq_top_cleaver_right]))
    # The two sides, each with its wizard, and the thrall behind them.
    place_group(left_side_squads(), obj_left_side)
    place_group(right_side_squads(), obj_right_side)
    place_group([sq_thrall_left_1, sq_thrall_left_2, sq_thrall_left_3], obj_left_side)
    place_group([sq_thrall_right_1, sq_thrall_right_2, sq_thrall_right_3], obj_right_side)
    sleep_until(group_dead(left_side_squads()) and group_dead(right_side_squads()) and group_dead(thrall_squads()))
    # The halls open as the party reaches them.
    sleep_until(pt_left_hall.is_triggered())
    place_group(left_hall_squads(), obj_left_hall)
    sleep_until(pt_right_hall.is_triggered())
    place_group(right_hall_squads(), obj_right_hall)
    sleep_until(group_dead(left_hall_squads()) and group_dead(right_hall_squads()))
    # The boss room: the boss squad with its knights and turrets, the ogres
    # and their acolytes (our arrangement; the capture's ogre triggers are
    # unresolved).
    place_group([sq_boss], obj_boss_room)
    place_group(boss_room_squads(), obj_boss_room)
    place_group(sq_ogres, obj_boss_room)
    place_group(sq_ogre_acolytes, obj_boss_room)
    sleep_until_timeout(sq_boss__cell_1.is_alive(), 30)  # open value: a boss killed before it is seen standing must not hang the phase
    sleep_until(not sq_boss__cell_1.is_alive())
    council_done = true

def cleared():
    return council_done

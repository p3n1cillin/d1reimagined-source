# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\raid_promise\raid_promise\raid_promise_horizon.es
#
# The war rig: the encounter of horizon_phase (and the cutscene of
# horizon_cinematic_phase, whose row is in this bundle), in bundle 2314113959
# (fnv1("raid_promise_horizon")). The community's Siege Engine fight
# (Destinypedia, unverified): a wall walk, the Engine's advance, skiffs that
# drop its parts, and the drop-off. Authored from the row names and the
# community description. Ours, not data: the seven progress triggers of the
# first stage wake the first stage's squads one step at a time (six melee
# squads, the snipers at the second and fourth step, the final wave at the
# seventh); the web mines stand from the start; the skiffs come at the fourth
# step. The second stage brings the small squads and the carry skiff, then the
# drop squad with the rig's captain, the large squads, the exploder shanks, the
# reinforcements, the rig skiff, the return skiff and the final rig squads; the
# stage ends when the party reaches the encounter-complete trigger. The seven
# progress triggers are declared without their volumes (the rows pair them by
# index, but an array member cannot be bound here). Not written:
# the hard-mode squads and carry objects, the war rig's repair and record
# timers (no length in the rows, no source), the carry-object monitors and
# boundaries (no player-readable state), the cinematic teleports, the
# resurrection prototype, the skiff flight paths (README, open items).

@activity_bundle("raid_promise_horizon")
objective obj_p1
objective obj_p2
object o_war_rig
static_array<object, 10> o_p1_web_mine
static_array<squad, 6> sq_p1_melee
static_array<squad, 2> sq_p1_vandal_snipers
squad sq_p1_final_wave
squad sq_p1_skiff_left
squad sq_p1_skiff_right
squad sq_p2_vandal_snipers
squad sq_p2_captain_sm
squad sq_p2_captain_lg
squad sq_p2_dreg_shrapnel_sm
squad sq_p2_dreg_shrapnel_lg
squad sq_p2_vandal_shock_sm
squad sq_p2_vandal_shock_lg
squad sq_p2_skiff_carry_object
squad sq_p2_skiff_war_rig
squad sq_p2_drop_squad_war_rig_cpt
squad_member sq_p2_drop_squad_war_rig_cpt__captain
squad sq_p2_drop_squad_war_rig_vandals
static_array<squad, 3> sq_p2_exploder_shanks
static_array<squad, 2> sq_p2_final_rig_seq
squad sq_p2_skiff_carry_object_return
static_array<squad, 4> sq_p2_reinforcements
raid_promise_cutscene war_rig_intro_cinematic
static_array<player_trigger, 7> pt_p1_player_progress
trigger_volume tv_encounter_complete
player_trigger pt_encounter_complete bind(tv_encounter_complete)
bool first_stage_done = false
bool encounter_done = false

def play_intro():
    war_rig_intro_cinematic.play()

def intro_done():
    return war_rig_intro_cinematic.done()

def begin():
    sc_war_rig.wake()

def place_group(squads, objective_row):
    for sq in squads:
        sq.set_objective(objective_row)
        sq.place()

def group_dead(squads):
    for sq in squads:
        if sq.alive_count() > 0:
            return false
    return true

def second_stage_small():
    return [sq_p2_vandal_snipers, sq_p2_captain_sm, sq_p2_dreg_shrapnel_sm, sq_p2_vandal_shock_sm, sq_p2_skiff_carry_object]

def second_stage_large():
    return [sq_p2_captain_lg, sq_p2_dreg_shrapnel_lg, sq_p2_vandal_shock_lg, sq_p2_exploder_shanks[0], sq_p2_exploder_shanks[1], sq_p2_exploder_shanks[2]]

def second_stage_last():
    return [sq_p2_skiff_war_rig, sq_p2_skiff_carry_object_return, sq_p2_final_rig_seq[0], sq_p2_final_rig_seq[1], sq_p2_reinforcements[0], sq_p2_reinforcements[1], sq_p2_reinforcements[2], sq_p2_reinforcements[3]]

# The first stage: one progress trigger at a time.
script sc_first_stage():
    o_war_rig.create()
    for mine in o_p1_web_mine:
        mine.create()
    for step in range(0, 7):
        sleep_until(pt_p1_player_progress[step].is_triggered())
        if step < 6:
            place_group([sq_p1_melee[step]], obj_p1)
        if step == 1:
            place_group([sq_p1_vandal_snipers[0]], obj_p1)
        if step == 3:
            place_group([sq_p1_vandal_snipers[1], sq_p1_skiff_left, sq_p1_skiff_right], obj_p1)
        if step == 6:
            place_group([sq_p1_final_wave], obj_p1)
    sleep_until(group_dead([sq_p1_final_wave]))
    first_stage_done = true

script sc_war_rig():
    sc_first_stage.wake()
    sleep_until(first_stage_done)
    place_group(second_stage_small(), obj_p2)
    sleep_until(group_dead(second_stage_small()))
    place_group([sq_p2_drop_squad_war_rig_cpt, sq_p2_drop_squad_war_rig_vandals], obj_p2)
    sleep_until_timeout(sq_p2_drop_squad_war_rig_cpt__captain.is_alive(), 30)  # open value: a boss killed before it is seen standing must not hang the phase
    sleep_until(not sq_p2_drop_squad_war_rig_cpt__captain.is_alive())
    place_group(second_stage_large(), obj_p2)
    sleep_until(group_dead(second_stage_large()))
    place_group(second_stage_last(), obj_p2)
    sleep_until(group_dead(second_stage_last()))
    sleep_until(pt_encounter_complete.is_triggered())
    encounter_done = true

def cleared():
    return encounter_done

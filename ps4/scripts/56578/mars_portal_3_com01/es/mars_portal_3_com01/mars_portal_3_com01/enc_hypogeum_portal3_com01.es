# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es$W$W\enc_hypogeum_portal3_com01.es
#
# The Hypogeum: the encounter of phase_hypogeum and phase_boss, in the bundle
# enc_hypogeum_portal3_com01 (slice set 88). Authored from the row names alone (no
# capture, no script of ours for the base world): the entry squads, the warped-in
# Vex, the bouncers, the sacrifice squads, the Vex and Taken at the gate, the
# boss's intro and named knight, five polyp groups (each a Vex squad with a
# minotaur member and a Taken squad) and the boss with its hydra member. The
# order inside each phase is ours (the rows give none); the boss's triggers
# (pt_approach_boss_1 and 2, pt_start_boss) are waited on in the order of their
# names. Not written: the Vex clouds and warp gate (vexcloud_adds*, vex_warp_gate),
# the titan spawn-in, the hop-ons, the filters, the containment wall and Vex
# blocks, the turrets, the blight and polyp prefabs, the cheese test monitor,
# the AI objectives, the kill volumes and the props.

@activity_bundle("enc_hypogeum_portal3_com01")
bool entry_done = false
bool boss_done = false
squad sq_entry_probe
squad sq_entry_anchor
squad sq_entry_upper
squad sq_bouncer360
squad sq_initial_sac
squad sq_sac_1
squad sq_sac_2
squad sq_ammo
squad sq_ammo_1
squad sq_vex_warped
squad sq_vex_warped_1
squad sq_vex_warped_2
squad sq_vex_warped_3
squad sq_vex_warped_4
squad sq_vex_warped_5
squad sq_back_bouncer
squad sq_hypo_vex_intro
squad sq_hypo_vex_gate
squad sq_hypo_taken_mid
squad sq_hypo_taken_right
squad sq_hypo_taken_left
squad sq_hypo_taken_sniper
squad sq_boss_intro01
squad sq_boss_intro02
squad sq_named_knight
squad sq_boss
squad sq_polyp_hypo_vex_a
squad_member sq_polyp_hypo_vex_a__minotaur
squad sq_polyp_hypo_taken_a
squad sq_polyp_hypo_vex_b_1
squad_member sq_polyp_hypo_vex_b_1__minotaur
squad sq_polyp_hypo_taken_b_1
squad sq_polyp_hypo_vex_b_2
squad_member sq_polyp_hypo_vex_b_2__minotaur
squad sq_polyp_hypo_taken_b_2
squad sq_polyp_hypo_vex_c_1
squad_member sq_polyp_hypo_vex_c_1__minotaur
squad sq_polyp_hypo_taken_c_1
squad sq_polyp_hypo_vex_c_2
squad_member sq_polyp_hypo_vex_c_2__minotaur
squad sq_polyp_hypo_taken_c_2
squad sq_polyp_hypo_vex_d_1
squad_member sq_polyp_hypo_vex_d_1__minotaur
squad sq_polyp_hypo_taken_d_1
squad sq_polyp_hypo_vex_d_2
squad_member sq_polyp_hypo_vex_d_2__minotaur
squad sq_polyp_hypo_taken_d_2
squad sq_polyp_hypo_vex_e
squad_member sq_polyp_hypo_vex_e__minotaur
squad sq_polyp_hypo_taken_e
squad_member sq_boss__ultra_hydra
trigger_volume tv_start_boss
player_trigger pt_start_boss bind(tv_start_boss)
trigger_volume tv_approach_boss_1
player_trigger pt_approach_boss_1 bind(tv_approach_boss_1)
trigger_volume tv_approach_boss_2
player_trigger pt_approach_boss_2 bind(tv_approach_boss_2)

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

def begin_entry():
    sc_entry.wake()

script sc_entry():
    fight([sq_entry_probe, sq_entry_anchor, sq_entry_upper])
    fight([sq_bouncer360, sq_initial_sac, sq_sac_1, sq_sac_2, sq_ammo, sq_ammo_1])
    fight([sq_vex_warped, sq_vex_warped_1, sq_vex_warped_2, sq_vex_warped_3, sq_vex_warped_4, sq_vex_warped_5])
    fight([sq_back_bouncer, sq_hypo_vex_intro, sq_hypo_vex_gate])
    fight([sq_hypo_taken_mid, sq_hypo_taken_right, sq_hypo_taken_left, sq_hypo_taken_sniper])
    entry_done = true

def entry_cleared():
    return entry_done

def begin_boss():
    sc_boss.wake()

# The party approaches (two volumes), the intro squads and the named knight come,
# the polyp groups fall one after another, then the boss is placed on its start
# volume and waited on through its hydra member.
script sc_boss():
    sleep_until(pt_approach_boss_1.is_triggered())
    fight([sq_boss_intro01, sq_boss_intro02])
    sleep_until(pt_approach_boss_2.is_triggered())
    fight([sq_named_knight])
    fight([sq_polyp_hypo_vex_a, sq_polyp_hypo_taken_a])
    fight([sq_polyp_hypo_vex_b_1, sq_polyp_hypo_taken_b_1, sq_polyp_hypo_vex_b_2, sq_polyp_hypo_taken_b_2])
    fight([sq_polyp_hypo_vex_c_1, sq_polyp_hypo_taken_c_1, sq_polyp_hypo_vex_c_2, sq_polyp_hypo_taken_c_2])
    fight([sq_polyp_hypo_vex_d_1, sq_polyp_hypo_taken_d_1, sq_polyp_hypo_vex_d_2, sq_polyp_hypo_taken_d_2])
    fight([sq_polyp_hypo_vex_e, sq_polyp_hypo_taken_e])
    sleep_until(pt_start_boss.is_triggered())
    place_group([sq_boss])
    wait_fall(sq_boss__ultra_hydra)
    boss_done = true

def boss_dead():
    return boss_done

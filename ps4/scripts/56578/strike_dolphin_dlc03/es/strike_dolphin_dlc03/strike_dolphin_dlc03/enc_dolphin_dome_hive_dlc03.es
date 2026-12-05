# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_dolphin_dlc03\strike_dolphin_dlc03\enc_dolphin_dome_hive_dlc03.es
#
# The Hive dome: the encounter of phase05 and phase06, in the bundle enc_dolphin_dome_hive_dlc03
# (slice set 80). Ground Hive (three squads and their reinforcements), the hillside (Hive,
# wizards, six exploder thralls, a boomer, cleavers), the Fallen of the hill (four initial squads,
# four hall ambushes, the ledge, four skirmish squads, two ogres, two Hive squads and a skiff with
# its pilot), the witch (sq_bossbattle_boss01, her member wizard01) with five doppelgangers
# (boss02 to boss06) and the squads that come with each round, the three waves of adds (with their
# anchors), the thralls and exploder thralls, and the last boss (sq_finalboss). Authored from the
# row names (a wizard member and members named doppleganger); which squads come with which round,
# and the order, are ours. Not written: the skiff's four commands, the reinforcement timer, the
# pheromone and tendril clouds, the Hive lock and arena door controller objects, the boss's heavy
# and special ammo drops, the invincibility and debuff-removal hop-ons, the Ghost prefab, the boss
# room's volume, the teleport, the AI objectives (the witch intro, battle and doppelganger
# objectives, the hill's, the adds' and the boss's), the debuff filter, the squad groups (the rows
# list no children).

@activity_bundle("enc_dolphin_dome_hive_dlc03")
bool hillside_done = false
bool boss_done = false
trigger_volume tv_fallen_hill_spawn
player_trigger pt_fallen_hill_spawn bind(tv_fallen_hill_spawn)
trigger_volume tv_fallen_hill_start_skirmish
player_trigger pt_fallen_hill_start_skirmish bind(tv_fallen_hill_start_skirmish)
trigger_volume tv_fallen_hill_skiff_drop
player_trigger pt_fallen_hill_skiff_drop bind(tv_fallen_hill_skiff_drop)
trigger_volume tv_spawn_boss_init
player_trigger pt_spawn_boss_init bind(tv_spawn_boss_init)
trigger_volume tv_spawn_boss_attack01
player_trigger pt_spawn_boss_attack01 bind(tv_spawn_boss_attack01)
trigger_volume tv_hill01
player_trigger pt_hill01 bind(tv_hill01)
trigger_volume tv_final_hillside
player_trigger pt_final_hillside bind(tv_final_hillside)
trigger_volume tv_spawn_boss_attack02
player_trigger pt_spawn_boss_attack02 bind(tv_spawn_boss_attack02)
trigger_volume tv_boss_fight
player_trigger pt_boss_fight bind(tv_boss_fight)
squad_member sq_bossbattle_boss01__wizard01
squad_member sq_bossbattle_boss02__doppleganger
squad_member sq_bossbattle_boss03__doppleganger
squad_member sq_bossbattle_boss04__doppleganger
squad_member sq_bossbattle_boss05__doppleganger
squad_member sq_bossbattle_boss06__doppleganger
squad_member sq_finalboss__boss
squad sq_ground_hive01
squad sq_ground_hive02
squad sq_ground_hive03
squad sq_ground_reinforce
static_array<squad, 4> sq_hill_fallen_initial
static_array<squad, 4> sq_hill_fallen_hall_ambush
squad sq_hill_fallen_ledge
static_array<squad, 4> sq_hill_fallen_skirmish
static_array<squad, 2> sq_hill_fallen_hive
squad sq_hill_fallen_ogre
squad sq_hill_fallen_ogre_1
squad sq_hill_fallen_skiff
squad sq_hillside_hive01
squad sq_hillside_hive02
squad sq_hillside_hive03
squad sq_hillside_hive04
squad sq_hillside_thrall01
squad sq_hillside_thrall02
squad sq_hillside_thrall03
squad sq_hillside_cleavers
squad sq_hillside_wizards
squad sq_hillside_thrall04
squad sq_hillside_thrall05
squad sq_hillside_thrall06
squad sq_hillside_boomer01
squad sq_hillside_reinforce
squad sq_bossbattle_boss01
squad sq_bossbattle_knight01
squad sq_bossbattle_knight01x2
squad sq_bossbattle_hive01
squad sq_bossbattle_exploder1
squad sq_bossbattle_melee1
squad sq_bossbattle_boomer1
squad sq_bossbattle_boomer1_major
squad sq_bossbattle_wizard1
squad sq_boss_add_wave1
squad sq_boss_add_wave1_1
squad sq_boss_add_wave1_2
squad sq_boss_add_wave1_3
squad sq_boss_add_wave1_4
squad sq_boss_add_wave1_5
squad sq_boss_add_wave1_6
squad sq_boss_add_wave1_7
squad sq_boss_add_wave1_8
squad sq_boss_add_wave1_9
squad sq_boss_anchor_wave1
squad sq_boss_anchor_wave1_1
squad sq_boss_anchor_wave1_2
squad sq_boss_anchor_wave1_3
squad sq_boss_anchor_wave1_4
squad sq_bossbattle_boss02
squad sq_bossbattle_knight02
squad sq_bossbattle_knight02x2
squad sq_bossbattle_hive02
squad sq_bossbattle_exploder2
squad sq_bossbattle_melee2
squad sq_bossbattle_boomer2
squad sq_acolytes1
squad sq_bossbattle_boss03
squad sq_bossbattle_knight03
squad sq_bossbattle_knight03x2
squad sq_bossbattle_hive03
squad sq_bossbattle_exploder3
squad sq_bossbattle_melee3
squad sq_bossbattle_boomer3
squad sq_bossbattle_boomer4
squad sq_bossbattle_boomer4_major
squad sq_bossbattle_wizard1_major
squad sq_acolytes2
squad sq_boss_add_wave2
squad sq_boss_add_wave2_1
squad sq_boss_add_wave2_2
squad sq_boss_add_wave2_3
squad sq_boss_add_wave2_4
squad sq_boss_add_wave2_5
squad sq_boss_add_wave2_6
squad sq_boss_add_wave2_7
squad sq_boss_add_wave2_8
squad sq_boss_add_wave2_9
squad sq_boss_add_wave2_10
squad sq_boss_add_wave2_11
squad sq_boss_add_wave2_12
squad sq_boss_add_wave2_13
squad sq_boss_add_wave2_14
squad sq_boss_anchor_wave2
squad sq_boss_anchor_wave2_1
squad sq_boss_anchor_wave2_2
squad sq_bossbattle_boss04
squad sq_bossbattle_knight04
squad sq_bossbattle_knight04x2
squad sq_bossbattle_hive04
squad sq_bossbattle_exploder4
squad sq_bossbattle_boomer5
squad sq_bossbattle_boomer5_major
squad sq_bossbattle_wizard2
squad sq_acolytes3
squad sq_boss_thrall
squad sq_boss_thrall_1
squad sq_boss_thrall_2
squad sq_boss_thrall_3
squad sq_boss_thrall_4
squad sq_boss_thrall_5
squad sq_boss_thrall_6
squad sq_boss_thrall_7
squad sq_boss_thrall_8
squad sq_boss_thrall_9
squad sq_boss_thrall_10
squad sq_boss_expl_thrall
squad sq_boss_expl_thrall_1
squad sq_boss_expl_thrall_2
squad sq_boss_expl_thrall_3
squad sq_boss_expl_thrall_4
squad sq_boss_expl_thrall_5
squad sq_boss_expl_thrall_6
squad sq_boss_expl_thrall_7
squad sq_boss_expl_thrall_8
squad sq_boss_expl_thrall_9
squad sq_boss_expl_thrall_10
squad sq_bossbattle_boss05
squad sq_bossbattle_boomer6
squad sq_bossbattle_boomer7
squad sq_bossbattle_wizard2_major
static_array<squad, 6> sq_boss_add_wave3
static_array<squad, 3> sq_boss_anchor_wave3
squad sq_bossbattle_boss06
squad sq_finalboss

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

def begin_ground():
    sc_ground.wake()

script sc_ground():
    fight([sq_ground_hive01], [])
    fight([sq_ground_hive02, sq_ground_hive03], [])
    fight([sq_ground_reinforce], [])

def begin_hillside():
    sc_hillside.wake()

# The Fallen of the hill at their volumes; the Hive of the hillside at the attack volumes in the order
# of their names (ours).
script sc_hillside():
    sleep_until(pt_fallen_hill_spawn.is_triggered())
    fight([sq_hill_fallen_ledge], [sq_hill_fallen_initial, sq_hill_fallen_hall_ambush])
    sleep_until(pt_fallen_hill_start_skirmish.is_triggered())
    fight([sq_hill_fallen_ogre, sq_hill_fallen_ogre_1], [sq_hill_fallen_skirmish, sq_hill_fallen_hive])
    sleep_until(pt_fallen_hill_skiff_drop.is_triggered())
    fight([sq_hill_fallen_skiff], [])
    sleep_until(pt_spawn_boss_attack01.is_triggered())
    fight([sq_hillside_hive01, sq_hillside_hive02], [])
    sleep_until(pt_hill01.is_triggered())
    fight([sq_hillside_hive03, sq_hillside_hive04, sq_hillside_thrall01, sq_hillside_thrall02, sq_hillside_thrall03, sq_hillside_cleavers], [])
    sleep_until(pt_spawn_boss_attack02.is_triggered())
    fight([sq_hillside_wizards, sq_hillside_thrall04, sq_hillside_thrall05, sq_hillside_thrall06, sq_hillside_boomer01, sq_hillside_reinforce], [])
    sleep_until(pt_final_hillside.is_triggered())
    hillside_done = true

def hillside_cleared():
    return hillside_done

def begin_boss():
    sc_boss.wake()

# The witch first, then the five doppelgangers in rounds, each with the squads that come with it, then
# the last boss.
script sc_boss():
    place_squads([sq_bossbattle_boss01], [])
    wait_fall(sq_bossbattle_boss01__wizard01)
    # round 1: the doppelganger sq_bossbattle_boss02 with its squads
    place_squads([sq_bossbattle_knight01, sq_bossbattle_knight01x2, sq_bossbattle_hive01, sq_bossbattle_exploder1, sq_bossbattle_melee1, sq_bossbattle_boomer1, sq_bossbattle_boomer1_major, sq_bossbattle_wizard1, sq_boss_add_wave1, sq_boss_add_wave1_1, sq_boss_add_wave1_2, sq_boss_add_wave1_3, sq_boss_add_wave1_4, sq_boss_add_wave1_5, sq_boss_add_wave1_6, sq_boss_add_wave1_7, sq_boss_add_wave1_8, sq_boss_add_wave1_9, sq_boss_anchor_wave1, sq_boss_anchor_wave1_1, sq_boss_anchor_wave1_2, sq_boss_anchor_wave1_3, sq_boss_anchor_wave1_4], [])
    place_squads([sq_bossbattle_boss02], [])
    wait_fall(sq_bossbattle_boss02__doppleganger)
    sleep_until(squads_dead([sq_bossbattle_knight01, sq_bossbattle_knight01x2, sq_bossbattle_hive01, sq_bossbattle_exploder1, sq_bossbattle_melee1, sq_bossbattle_boomer1, sq_bossbattle_boomer1_major, sq_bossbattle_wizard1, sq_boss_add_wave1, sq_boss_add_wave1_1, sq_boss_add_wave1_2, sq_boss_add_wave1_3, sq_boss_add_wave1_4, sq_boss_add_wave1_5, sq_boss_add_wave1_6, sq_boss_add_wave1_7, sq_boss_add_wave1_8, sq_boss_add_wave1_9, sq_boss_anchor_wave1, sq_boss_anchor_wave1_1, sq_boss_anchor_wave1_2, sq_boss_anchor_wave1_3, sq_boss_anchor_wave1_4], []))
    # round 2: the doppelganger sq_bossbattle_boss03 with its squads
    place_squads([sq_bossbattle_knight02, sq_bossbattle_knight02x2, sq_bossbattle_hive02, sq_bossbattle_exploder2, sq_bossbattle_melee2, sq_bossbattle_boomer2, sq_acolytes1], [])
    place_squads([sq_bossbattle_boss03], [])
    wait_fall(sq_bossbattle_boss03__doppleganger)
    sleep_until(squads_dead([sq_bossbattle_knight02, sq_bossbattle_knight02x2, sq_bossbattle_hive02, sq_bossbattle_exploder2, sq_bossbattle_melee2, sq_bossbattle_boomer2, sq_acolytes1], []))
    # round 3: the doppelganger sq_bossbattle_boss04 with its squads
    place_squads([sq_bossbattle_knight03, sq_bossbattle_knight03x2, sq_bossbattle_hive03, sq_bossbattle_exploder3, sq_bossbattle_melee3, sq_bossbattle_boomer3, sq_bossbattle_boomer4, sq_bossbattle_boomer4_major, sq_bossbattle_wizard1_major, sq_acolytes2, sq_boss_add_wave2, sq_boss_add_wave2_1, sq_boss_add_wave2_2, sq_boss_add_wave2_3, sq_boss_add_wave2_4, sq_boss_add_wave2_5, sq_boss_add_wave2_6, sq_boss_add_wave2_7, sq_boss_add_wave2_8, sq_boss_add_wave2_9, sq_boss_add_wave2_10, sq_boss_add_wave2_11, sq_boss_add_wave2_12, sq_boss_add_wave2_13, sq_boss_add_wave2_14, sq_boss_anchor_wave2, sq_boss_anchor_wave2_1, sq_boss_anchor_wave2_2], [])
    place_squads([sq_bossbattle_boss04], [])
    wait_fall(sq_bossbattle_boss04__doppleganger)
    sleep_until(squads_dead([sq_bossbattle_knight03, sq_bossbattle_knight03x2, sq_bossbattle_hive03, sq_bossbattle_exploder3, sq_bossbattle_melee3, sq_bossbattle_boomer3, sq_bossbattle_boomer4, sq_bossbattle_boomer4_major, sq_bossbattle_wizard1_major, sq_acolytes2, sq_boss_add_wave2, sq_boss_add_wave2_1, sq_boss_add_wave2_2, sq_boss_add_wave2_3, sq_boss_add_wave2_4, sq_boss_add_wave2_5, sq_boss_add_wave2_6, sq_boss_add_wave2_7, sq_boss_add_wave2_8, sq_boss_add_wave2_9, sq_boss_add_wave2_10, sq_boss_add_wave2_11, sq_boss_add_wave2_12, sq_boss_add_wave2_13, sq_boss_add_wave2_14, sq_boss_anchor_wave2, sq_boss_anchor_wave2_1, sq_boss_anchor_wave2_2], []))
    # round 4: the doppelganger sq_bossbattle_boss05 with its squads
    place_squads([sq_bossbattle_knight04, sq_bossbattle_knight04x2, sq_bossbattle_hive04, sq_bossbattle_exploder4, sq_bossbattle_boomer5, sq_bossbattle_boomer5_major, sq_bossbattle_wizard2, sq_acolytes3, sq_boss_thrall, sq_boss_thrall_1, sq_boss_thrall_2, sq_boss_thrall_3, sq_boss_thrall_4, sq_boss_thrall_5, sq_boss_thrall_6, sq_boss_thrall_7, sq_boss_thrall_8, sq_boss_thrall_9, sq_boss_thrall_10, sq_boss_expl_thrall, sq_boss_expl_thrall_1, sq_boss_expl_thrall_2, sq_boss_expl_thrall_3, sq_boss_expl_thrall_4, sq_boss_expl_thrall_5, sq_boss_expl_thrall_6, sq_boss_expl_thrall_7, sq_boss_expl_thrall_8, sq_boss_expl_thrall_9, sq_boss_expl_thrall_10], [])
    place_squads([sq_bossbattle_boss05], [])
    wait_fall(sq_bossbattle_boss05__doppleganger)
    sleep_until(squads_dead([sq_bossbattle_knight04, sq_bossbattle_knight04x2, sq_bossbattle_hive04, sq_bossbattle_exploder4, sq_bossbattle_boomer5, sq_bossbattle_boomer5_major, sq_bossbattle_wizard2, sq_acolytes3, sq_boss_thrall, sq_boss_thrall_1, sq_boss_thrall_2, sq_boss_thrall_3, sq_boss_thrall_4, sq_boss_thrall_5, sq_boss_thrall_6, sq_boss_thrall_7, sq_boss_thrall_8, sq_boss_thrall_9, sq_boss_thrall_10, sq_boss_expl_thrall, sq_boss_expl_thrall_1, sq_boss_expl_thrall_2, sq_boss_expl_thrall_3, sq_boss_expl_thrall_4, sq_boss_expl_thrall_5, sq_boss_expl_thrall_6, sq_boss_expl_thrall_7, sq_boss_expl_thrall_8, sq_boss_expl_thrall_9, sq_boss_expl_thrall_10], []))
    # round 5: the doppelganger sq_bossbattle_boss06 with its squads
    place_squads([sq_bossbattle_boomer6, sq_bossbattle_boomer7, sq_bossbattle_wizard2_major], [sq_boss_add_wave3, sq_boss_anchor_wave3])
    place_squads([sq_bossbattle_boss06], [])
    wait_fall(sq_bossbattle_boss06__doppleganger)
    sleep_until(squads_dead([sq_bossbattle_boomer6, sq_bossbattle_boomer7, sq_bossbattle_wizard2_major], [sq_boss_add_wave3, sq_boss_anchor_wave3]))
    place_squads([sq_finalboss], [])
    wait_fall(sq_finalboss__boss)
    boss_done = true

def boss_dead():
    return boss_done

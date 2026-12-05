# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\cosmo_portal_2\cosmo_portal_2\enc_dome_hive_portal2.es
#
# The Hive dome: the encounter of phase05 and phase06, in the bundle
# enc_dome_hive_portal2 (slice set 80). Ground Hive (three squads and their
# reinforcements), the hillside (Hive, wizards, six exploder thralls, a boomer,
# cleavers), the witch (sq_bossbattle_boss01, her member wizard01) with five
# doppelgangers (boss02 to boss06) and the squads that come with each round,
# and the last boss (sq_finalboss). Authored from the row names (a wizard
# member and members named doppleganger). Our arrangement: which squads
# come with which round, and the order. Not written: the flame sequences and
# their nav points (the rows name twenty-seven), the fog horn and laugh cues,
# the reinforcement timer, the Ghost prefab, the squad groups (the rows list no
# children), the AI objectives, the firing areas.

@activity_bundle("enc_dome_hive_portal2")
bool boss_done = false
bool hillside_done = false
trigger_volume tv_spawn_boss_init
player_trigger pt_spawn_boss_init bind(tv_spawn_boss_init)
trigger_volume tv_boss_fight
player_trigger pt_boss_fight bind(tv_boss_fight)
squad sq_ground_hive01
squad sq_ground_hive02
squad sq_ground_hive03
squad sq_ground_reinforce
trigger_volume tv_spawn_boss_attack01
player_trigger pt_spawn_boss_attack01 bind(tv_spawn_boss_attack01)
squad sq_hillside_hive01
squad sq_hillside_hive02
trigger_volume tv_hill01
player_trigger pt_hill01 bind(tv_hill01)
squad sq_hillside_hive03
squad sq_hillside_hive04
squad sq_hillside_thrall01
squad sq_hillside_thrall02
squad sq_hillside_thrall03
squad sq_hillside_cleavers
trigger_volume tv_spawn_boss_attack02
player_trigger pt_spawn_boss_attack02 bind(tv_spawn_boss_attack02)
squad sq_hillside_wizards
squad sq_hillside_thrall04
squad sq_hillside_thrall05
squad sq_hillside_thrall06
squad sq_hillside_boomer01
squad sq_hillside_reinforce
trigger_volume tv_final_hillside
player_trigger pt_final_hillside bind(tv_final_hillside)
squad sq_bossbattle_knight01
squad sq_bossbattle_knight01x2
squad sq_bossbattle_hive01
squad sq_bossbattle_exploder1
squad sq_bossbattle_melee1
squad sq_bossbattle_boomer1
squad sq_bossbattle_boomer1_major
squad sq_bossbattle_wizard1
squad sq_bossbattle_knight02
squad sq_bossbattle_knight02x2
squad sq_bossbattle_hive02
squad sq_bossbattle_exploder2
squad sq_bossbattle_melee2
squad sq_bossbattle_boomer2
squad sq_acolytes1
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
squad sq_bossbattle_knight04
squad sq_bossbattle_knight04x2
squad sq_bossbattle_hive04
squad sq_bossbattle_exploder4
squad sq_bossbattle_boomer5
squad sq_bossbattle_boomer5_major
squad sq_bossbattle_wizard2
squad sq_acolytes3
squad sq_bossbattle_boomer6
squad sq_bossbattle_boomer7
squad sq_bossbattle_wizard2_major
squad_member sq_bossbattle_boss02__doppleganger
squad_member sq_bossbattle_boss03__doppleganger
squad_member sq_bossbattle_boss04__doppleganger
squad_member sq_bossbattle_boss05__doppleganger
squad_member sq_bossbattle_boss06__doppleganger
sequence seq_wizard_laugh
squad sq_bossbattle_boss01
squad_member sq_bossbattle_boss01__wizard01
squad sq_finalboss
squad_member sq_finalboss__boss
squad sq_bossbattle_boss02
squad sq_bossbattle_boss03
squad sq_bossbattle_boss04
squad sq_bossbattle_boss05
squad sq_bossbattle_boss06

def place_group(squads):
    for sq in squads:
        sq.place()

def group_dead(squads):
    for sq in squads:
        if sq.alive_count() > 0:
            return false
    return true

# A boss killed before it is seen standing must not hang the phase: wait
# briefly for it to stand, then for it to fall.
def wait_fall(boss):
    sleep_until_timeout(boss.is_alive(), 30)  # open value: ours
    sleep_until(not boss.is_alive())

def arrived():
    return pt_spawn_boss_init.is_triggered()

def in_boss_arena():
    return pt_boss_fight.is_triggered()

def begin_ground():
    sc_ground.wake()

script sc_ground():
    place_group([sq_ground_hive01])
    sleep_until(group_dead([sq_ground_hive01]))
    place_group([sq_ground_hive02, sq_ground_hive03])
    sleep_until(group_dead([sq_ground_hive02, sq_ground_hive03]))
    place_group([sq_ground_reinforce])
    sleep_until(group_dead([sq_ground_reinforce]))

def begin_hillside():
    sc_hillside.wake()

script sc_hillside():
    sleep_until(pt_spawn_boss_attack01.is_triggered())
    place_group([sq_hillside_hive01, sq_hillside_hive02])
    sleep_until(group_dead([sq_hillside_hive01, sq_hillside_hive02]))
    sleep_until(pt_hill01.is_triggered())
    place_group([sq_hillside_hive03, sq_hillside_hive04, sq_hillside_thrall01, sq_hillside_thrall02, sq_hillside_thrall03, sq_hillside_cleavers])
    sleep_until(group_dead([sq_hillside_hive03, sq_hillside_hive04, sq_hillside_thrall01, sq_hillside_thrall02, sq_hillside_thrall03, sq_hillside_cleavers]))
    sleep_until(pt_spawn_boss_attack02.is_triggered())
    place_group([sq_hillside_wizards, sq_hillside_thrall04, sq_hillside_thrall05, sq_hillside_thrall06, sq_hillside_boomer01, sq_hillside_reinforce])
    sleep_until(group_dead([sq_hillside_wizards, sq_hillside_thrall04, sq_hillside_thrall05, sq_hillside_thrall06, sq_hillside_boomer01, sq_hillside_reinforce]))
    sleep_until(pt_final_hillside.is_triggered())
    hillside_done = true

def hillside_cleared():
    return hillside_done

def begin_boss():
    sc_boss.wake()

# One round: the squads that come with it, then the doppelganger; the round ends
# when the doppelganger is down.
def round_squads(n):
    if n == 1:
        return [sq_bossbattle_knight01, sq_bossbattle_knight01x2, sq_bossbattle_hive01, sq_bossbattle_exploder1, sq_bossbattle_melee1, sq_bossbattle_boomer1, sq_bossbattle_boomer1_major, sq_bossbattle_wizard1]
    elif n == 2:
        return [sq_bossbattle_knight02, sq_bossbattle_knight02x2, sq_bossbattle_hive02, sq_bossbattle_exploder2, sq_bossbattle_melee2, sq_bossbattle_boomer2, sq_acolytes1]
    elif n == 3:
        return [sq_bossbattle_knight03, sq_bossbattle_knight03x2, sq_bossbattle_hive03, sq_bossbattle_exploder3, sq_bossbattle_melee3, sq_bossbattle_boomer3, sq_bossbattle_boomer4, sq_bossbattle_boomer4_major, sq_bossbattle_wizard1_major, sq_acolytes2]
    elif n == 4:
        return [sq_bossbattle_knight04, sq_bossbattle_knight04x2, sq_bossbattle_hive04, sq_bossbattle_exploder4, sq_bossbattle_boomer5, sq_bossbattle_boomer5_major, sq_bossbattle_wizard2, sq_acolytes3]
    return [sq_bossbattle_boomer6, sq_bossbattle_boomer7, sq_bossbattle_wizard2_major]

def round_boss(n):
    if n == 1:
        return sq_bossbattle_boss02__doppleganger
    elif n == 2:
        return sq_bossbattle_boss03__doppleganger
    elif n == 3:
        return sq_bossbattle_boss04__doppleganger
    elif n == 4:
        return sq_bossbattle_boss05__doppleganger
    return sq_bossbattle_boss06__doppleganger

script sc_boss():
    seq_wizard_laugh.start()
    place_group([sq_bossbattle_boss01])
    wait_fall(sq_bossbattle_boss01__wizard01)
    for n in range(1, 6):
        place_group(round_squads(n))
        place_group([round_boss_squad(n)])
        wait_fall(round_boss(n))
        sleep_until(group_dead(round_squads(n)))
    place_group([sq_finalboss])
    wait_fall(sq_finalboss__boss)
    boss_done = true

def round_boss_squad(n):
    if n == 1:
        return sq_bossbattle_boss02
    elif n == 2:
        return sq_bossbattle_boss03
    elif n == 3:
        return sq_bossbattle_boss04
    elif n == 4:
        return sq_bossbattle_boss05
    return sq_bossbattle_boss06

def boss_dead():
    return boss_done

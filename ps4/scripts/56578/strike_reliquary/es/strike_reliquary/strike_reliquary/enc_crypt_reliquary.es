# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_reliquary\strike_reliquary\enc_crypt_reliquary.es
#
# The crypt: the encounter of fodder_crypt and kill_crypt, in the bundle whose group id is
# 0xd420fc29 (slice set 40, region crypt; its name was not found, so the file name is ours).
# Three stages of Fallen fodder (minigunners, exploders, snipers), the two servitors of the
# intro, and the boss fight: the Fallen variable squads, then the anchor squad with its ultra
# (the row is named test_squad_anchor in the content; that it is the boss is our reading and
# stays open: it has the only ultra of the bundle). The Taken variable squads (names with taken)
# are not placed. Authored from the row names; the order of the squads is ours. Not written: the
# shank spawn machines, the covers, shank doors, capacitors and arcs, the slide and freeze
# hop-ons, the boss arena monitor, the blight prefab and the Taken mines.

@activity_bundle(0xD420FC29)
bool fodder_done = false
bool intro_done = false
bool boss_done = false
squad sq_stage1_minigunners
squad sq_stage1_minigunners_1
squad sq_stage1_minigunners_2
squad sq_stage1_minigunners_3
squad sq_stage1_minigunners_4
squad sq_stage1_minigunners_5
squad sq_stage1_minigunners_6
squad sq_stage1_minigunners_7
squad sq_stage2_exploders
squad sq_stage2_exploders_1
squad sq_stage2_exploders_2
squad sq_stage2_exploders_3
squad sq_stage2_exploders_4
squad sq_stage2_exploders_5
squad sq_stage2_exploders_6
squad sq_stage2_exploders_7
squad sq_stage3_snipers
squad sq_stage3_snipers_1
squad sq_stage3_snipers_2
squad sq_stage3_snipers_3
squad sq_stage3_snipers_4
squad sq_stage3_snipers_5
squad test_squad_anchor
squad_member test_squad_anchor__ultra
squad sq_fallen_variable
squad sq_fallen_variable_1
squad sq_fallen_variable_2
squad sq_fallen_variable_2a
squad sq_intro_servitor_1
squad sq_intro_servitor_2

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

def begin_fodder():
    sc_fodder.wake()

script sc_fodder():
    fight([sq_stage1_minigunners, sq_stage1_minigunners_1, sq_stage1_minigunners_2, sq_stage1_minigunners_3, sq_stage1_minigunners_4, sq_stage1_minigunners_5, sq_stage1_minigunners_6, sq_stage1_minigunners_7])
    fight([sq_stage2_exploders, sq_stage2_exploders_1, sq_stage2_exploders_2, sq_stage2_exploders_3, sq_stage2_exploders_4, sq_stage2_exploders_5, sq_stage2_exploders_6, sq_stage2_exploders_7])
    fight([sq_stage3_snipers, sq_stage3_snipers_1, sq_stage3_snipers_2, sq_stage3_snipers_3, sq_stage3_snipers_4, sq_stage3_snipers_5])
    fodder_done = true

def fodder_cleared():
    return fodder_done

def begin_intro():
    sc_intro.wake()

script sc_intro():
    fight([sq_intro_servitor_1, sq_intro_servitor_2])
    intro_done = true

def intro_cleared():
    return intro_done

def begin_boss():
    sc_boss.wake()

script sc_boss():
    fight([sq_fallen_variable, sq_fallen_variable_1, sq_fallen_variable_2, sq_fallen_variable_2a])
    place_group([test_squad_anchor])
    wait_fall(test_squad_anchor__ultra)
    boss_done = true

def boss_dead():
    return boss_done

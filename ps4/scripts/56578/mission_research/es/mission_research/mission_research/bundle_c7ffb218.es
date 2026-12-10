# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_research\mission_research\bundle_c7ffb218.es
#
# The research lab: the bundle 0xc7ffb218 (the world's one slice set; no name found for it).
# Written: the five turret objects, the two salvage bombs and the alarm, and the squads in groups
# by their names (the ambush: three waves, the first hawk and three skiffs; the first bomb: the
# left side and two skiffs; the second bomb: the right side and two skiffs; the boss: the boss,
# four fodder and the second hawk). The groups, the order and which phase places which are ours
# (inferred from the names). Not written: the four enemy objectives (ambush, left, right and
# boss), the squad members (pilots and the boss), the path points of the skiffs and hawks (cps_*),
# the squad group, the firing areas and influencer sets: nothing says what places them.

@activity_bundle(0xc7ffb218)
bool ambush_done = false
bool bomb1_done = false
bool bomb2_done = false
bool boss_done = false
object o_turret_1
object o_turret_2
object o_turret_3
object o_turret_4
object o_turret_5
object o_alarm_1
squad sq_hawk_1
squad sq_wave1_frontleft
squad sq_wave1_frontright
squad sq_wave1_back
squad sq_skiff_front
squad sq_wave2_back
squad sq_wave2_frontright
squad sq_wave2_frontleft
squad sq_skiff_front2
squad sq_skiff_back
squad sq_wave3_frontright
squad sq_wave3_frontleft
squad sq_wave3_back
object o_salvage_bomb_1
squad sq_skiff_bomb1
squad sq_skiff2_bomb1
squad sq_left_arch
squad sq_left_ledge
squad sq_left_courtyard
squad sq_left_catwalk
squad sq_left_hallway
squad sq_left_fodder
squad sq_left_bomb_guards
squad sq_left_upper
squad sq_left_rooftop
squad sq_left_back_rooftop_1
squad sq_left_back_rooftop_2
squad sq_left_back_hallway
object o_salvage_bomb_2
squad sq_skiff_bomb2
squad sq_skiff2_bomb2
squad sq_right_arch
squad sq_right_ledge
squad sq_right_courtyard
squad sq_right_catwalk
squad sq_right_hallway
squad sq_right_fodder
squad sq_right_bomb_guards
squad sq_right_upper
squad sq_right_rooftop
squad sq_right_back_rooftop_1
squad sq_right_back_rooftop_2
squad sq_right_back_hallway
squad sq_hawk_2
squad sq_boss
squad sq_boss_fodder1
squad sq_boss_fodder2
squad sq_boss_fodder3
squad sq_boss_fodder4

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

def raise_turrets():
    o_turret_1.create()
    o_turret_2.create()
    o_turret_3.create()
    o_turret_4.create()
    o_turret_5.create()

def begin_ambush():
    sc_ambush.wake()

script sc_ambush():
    o_alarm_1.create()
    place_squads([sq_hawk_1, sq_wave1_frontleft, sq_wave1_frontright, sq_wave1_back, sq_skiff_front], [])
    sleep_until(squads_dead([sq_hawk_1, sq_wave1_frontleft, sq_wave1_frontright, sq_wave1_back, sq_skiff_front], []))
    place_squads([sq_wave2_back, sq_wave2_frontright, sq_wave2_frontleft, sq_skiff_front2, sq_skiff_back], [])
    sleep_until(squads_dead([sq_wave2_back, sq_wave2_frontright, sq_wave2_frontleft, sq_skiff_front2, sq_skiff_back], []))
    place_squads([sq_wave3_frontright, sq_wave3_frontleft, sq_wave3_back], [])
    sleep_until(squads_dead([sq_wave3_frontright, sq_wave3_frontleft, sq_wave3_back], []))
    ambush_done = true

def ambush_cleared():
    return ambush_done

def begin_bomb1():
    sc_bomb1.wake()

script sc_bomb1():
    o_salvage_bomb_1.create()
    place_squads([sq_skiff_bomb1, sq_skiff2_bomb1], [])
    sleep_until(squads_dead([sq_skiff_bomb1, sq_skiff2_bomb1], []))
    place_squads([sq_left_arch, sq_left_ledge, sq_left_courtyard, sq_left_catwalk, sq_left_hallway, sq_left_fodder], [])
    sleep_until(squads_dead([sq_left_arch, sq_left_ledge, sq_left_courtyard, sq_left_catwalk, sq_left_hallway, sq_left_fodder], []))
    place_squads([sq_left_bomb_guards, sq_left_upper, sq_left_rooftop, sq_left_back_rooftop_1, sq_left_back_rooftop_2, sq_left_back_hallway], [])
    sleep_until(squads_dead([sq_left_bomb_guards, sq_left_upper, sq_left_rooftop, sq_left_back_rooftop_1, sq_left_back_rooftop_2, sq_left_back_hallway], []))
    bomb1_done = true

def bomb1_cleared():
    return bomb1_done

def begin_bomb2():
    sc_bomb2.wake()

script sc_bomb2():
    o_salvage_bomb_2.create()
    place_squads([sq_skiff_bomb2, sq_skiff2_bomb2], [])
    sleep_until(squads_dead([sq_skiff_bomb2, sq_skiff2_bomb2], []))
    place_squads([sq_right_arch, sq_right_ledge, sq_right_courtyard, sq_right_catwalk, sq_right_hallway, sq_right_fodder], [])
    sleep_until(squads_dead([sq_right_arch, sq_right_ledge, sq_right_courtyard, sq_right_catwalk, sq_right_hallway, sq_right_fodder], []))
    place_squads([sq_right_bomb_guards, sq_right_upper, sq_right_rooftop, sq_right_back_rooftop_1, sq_right_back_rooftop_2, sq_right_back_hallway], [])
    sleep_until(squads_dead([sq_right_bomb_guards, sq_right_upper, sq_right_rooftop, sq_right_back_rooftop_1, sq_right_back_rooftop_2, sq_right_back_hallway], []))
    bomb2_done = true

def bomb2_cleared():
    return bomb2_done

def begin_boss():
    sc_boss.wake()

script sc_boss():
    place_squads([sq_hawk_2, sq_boss, sq_boss_fodder1, sq_boss_fodder2, sq_boss_fodder3, sq_boss_fodder4], [])
    sleep_until(squads_dead([sq_hawk_2, sq_boss, sq_boss_fodder1, sq_boss_fodder2, sq_boss_fodder3, sq_boss_fodder4], []))
    boss_done = true

def boss_cleared():
    return boss_done

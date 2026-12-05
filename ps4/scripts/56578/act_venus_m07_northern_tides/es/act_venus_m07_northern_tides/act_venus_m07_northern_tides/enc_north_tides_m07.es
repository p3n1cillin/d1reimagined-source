# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_venus_m07_northern_tides\act_venus_m07_northern_tides\enc_north_tides_m07.es
#
# The boss group: the bundle enc_north_tides_m07 (slice set 104). Written: the squads one run of
# the live capture shows activate, in that order (the first transition squad, the middle hill and
# its cloud, the top hill and its cloud, the boss, the adds' cloud and the three boss goblin
# squads, the left hobgoblin and the two right hobgoblins with their clouds), the stairs, hill and
# transition triggers with their volumes (pt_btm_stairs, pt_mid_stairs, pt_top_hill,
# pt_transition) and the mega warpgate prefab (vex_mega_warpgate: the animated object). Not
# written: the harpies and snipers of the boss and the hills, the fourth boss goblin squad, the
# back transition squad, the bottom hill squad, the roar sequence and the object, the invincible
# hop-on and the boss and clear filters, the warpgate's squad and its member, the kill volume, the
# squad groups (the rows list no children) and the candy objects: one run of the live capture does
# not show them change and what places them is not in the rows.

@activity_bundle("enc_north_tides_m07")
bool boss_done = false
trigger_volume tv_btm_stairs
player_trigger pt_btm_stairs bind(tv_btm_stairs)
trigger_volume tv_mid_stairs
player_trigger pt_mid_stairs bind(tv_mid_stairs)
trigger_volume tv_top_hill
player_trigger pt_top_hill bind(tv_top_hill)
trigger_volume tv_transition
player_trigger pt_transition bind(tv_transition)
squad_member sq_boss__ultra_minotaur
squad sq_transition_front
squad sq_cloud_mid_hill
squad sq_mid_hill01
squad sq_mid_hill02
squad sq_cloud_top_hill
squad sq_top_hill01
squad sq_top_hill02
squad sq_boss
squad sq_cloud_adds
squad sq_boss_goblins01
squad sq_boss_goblins02
squad sq_boss_goblins03
squad sq_boss_hobgoblin_left
squad sq_boss_hobgoblin_right01
squad sq_boss_hobgoblin_right02
squad sq_cloud_left_hobgoblin
squad sq_cloud_right_hobgoblin01
squad sq_cloud_right_hobgoblin02
act_venus_m07_northern_tides_warpgate vex_mega_warpgate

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

def begin_ascent():
    sc_ascent.wake()

# The squads in the order one run of the live capture shows them activate; which trigger starts which hill is ours.
script sc_ascent():
    place_squads([sq_transition_front], [])
    sleep_until(pt_mid_stairs.is_triggered())
    place_squads([sq_cloud_mid_hill, sq_mid_hill01, sq_mid_hill02], [])
    sleep_until(pt_top_hill.is_triggered())
    place_squads([sq_cloud_top_hill, sq_top_hill01, sq_top_hill02], [])

def begin_boss():
    sc_boss.wake()

script sc_boss():
    place_squads([sq_boss], [])
    place_squads([sq_cloud_adds, sq_boss_goblins01, sq_boss_goblins02, sq_boss_goblins03], [])
    place_squads([sq_boss_hobgoblin_left, sq_boss_hobgoblin_right01, sq_boss_hobgoblin_right02, sq_cloud_left_hobgoblin, sq_cloud_right_hobgoblin01, sq_cloud_right_hobgoblin02], [])
    sleep_until(squads_dead([sq_boss], []))
    boss_done = true

def boss_cleared():
    return boss_done

def arm_warpgate():
    vex_mega_warpgate.arm()

# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\quest_scissors\quest_scissors\bundle_e33925e9.es
#
# The Northern Tides: the bundle 0xe33925e9 (slice set 104; no name found for it). Written: the 4
# steps squads, the six ambush squads with their six cloud squads, the dead Ghost and its
# interaction (pf_placement_gate_ghost, an object with an interactable) and the monitor
# pm_ambush06_spawn with its volume. The groups, their order and which monitor the last waits for
# (the one of its own name) are ours (inferred from the names). Not written: the enemy objective
# (obj_main and its side gate), the Vex warpgate prefab (vex_mega_warpgate: a squad, its gate
# squad and an animated object), the guards fallback volume, the kill volumes, the clouds'
# members, the firing areas and influencer sets.

@activity_bundle(0xe33925e9)
bool ambush_done = false
bool steps_done = false
object o_dead_ghost
squad sq_steps_alt01
squad sq_steps_alt02
squad sq_steps_fork01
squad sq_steps_choke01
squad sq_ambush01
squad sq_ambush02
squad sq_ambush03
squad sq_ambush04
squad sq_ambush_cloud01
squad sq_ambush_cloud02
squad sq_ambush_cloud03
squad sq_ambush_cloud04
squad sq_ambush05
squad sq_ambush_cloud05
squad sq_ambush06
squad sq_ambush_cloud06
quest_scissors_interact pf_placement_gate_ghost
trigger_volume tv_ambush06_spawn
player_monitor pm_ambush06_spawn bind(tv_ambush06_spawn)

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

def arm_ghost():
    o_dead_ghost.create()
    pf_placement_gate_ghost.arm()

def ghost_used():
    return pf_placement_gate_ghost.used()

def begin_steps():
    sc_steps.wake()

script sc_steps():
    place_squads([sq_steps_alt01, sq_steps_alt02], [])
    sleep_until(squads_dead([sq_steps_alt01, sq_steps_alt02], []))
    place_squads([sq_steps_fork01, sq_steps_choke01], [])
    sleep_until(squads_dead([sq_steps_fork01, sq_steps_choke01], []))
    steps_done = true

def steps_cleared():
    return steps_done

def begin_ambush():
    sc_ambush.wake()

script sc_ambush():
    fight([sq_ambush01, sq_ambush02, sq_ambush03, sq_ambush04, sq_ambush_cloud01, sq_ambush_cloud02, sq_ambush_cloud03, sq_ambush_cloud04], [])
    fight([sq_ambush05, sq_ambush_cloud05], [])
    sleep_until(pm_ambush06_spawn.test_any_inside())
    fight([sq_ambush06, sq_ambush_cloud06], [])
    ambush_done = true

def ambush_cleared():
    return ambush_done

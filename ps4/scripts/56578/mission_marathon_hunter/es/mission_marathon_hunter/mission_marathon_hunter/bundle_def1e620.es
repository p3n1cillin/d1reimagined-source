# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_marathon_hunter\mission_marathon_hunter\bundle_def1e620.es
#
# The push to Tevis: the bundle 0xdef1e620 (slice set 0; no name found for it). Written: the 19
# squads (sq_push_*), Tevis's interaction (pf_placement_tevis_interact, an object with an
# interactable), the objects o_tavis_cinematic, o_tavis_interact and o_hunter_bow_orb and the nine
# spawn triggers and the guards trigger with their volumes. The order of the squads, the groups
# and which squad waits for which trigger (the one of its own name) are ours (inferred from the
# names). Not written: the disable triggers and volumes, the three enemy objectives (obj_push_*),
# the squad group, the firing areas and influencer sets, the kill volume and the globals: nothing
# says what places them.

@activity_bundle(0xdef1e620)
bool push_done = false
trigger_volume tv_push_snipers01_spawn
player_trigger pt_push_snipers01_spawn bind(tv_push_snipers01_spawn)
trigger_volume tv_push_mid01_spawn
player_trigger pt_push_mid01_spawn bind(tv_push_mid01_spawn)
trigger_volume tv_push_ledge04_spawn
player_trigger pt_push_ledge04_spawn bind(tv_push_ledge04_spawn)
trigger_volume tv_push_ledge05_spawn
player_trigger pt_push_ledge05_spawn bind(tv_push_ledge05_spawn)
trigger_volume tv_push_gate_b_front01_spawn
player_trigger pt_push_gate_b_front01_spawn bind(tv_push_gate_b_front01_spawn)
trigger_volume tv_push_gate_b_back01_spawn
player_trigger pt_push_gate_b_back01_spawn bind(tv_push_gate_b_back01_spawn)
trigger_volume tv_push_back01_spawn
player_trigger pt_push_back01_spawn bind(tv_push_back01_spawn)
trigger_volume tv_push_back02_spawn
player_trigger pt_push_back02_spawn bind(tv_push_back02_spawn)
trigger_volume tv_push_back04_spawn
player_trigger pt_push_back04_spawn bind(tv_push_back04_spawn)
trigger_volume tv_tevis_guards01
player_trigger pt_tevis_guards01 bind(tv_tevis_guards01)
object o_tavis_cinematic
object o_tavis_interact
object o_hunter_bow_orb
squad sq_push_gate_a01
squad sq_push_ledge01
squad sq_push_ledge02
squad sq_push_ledge03
squad sq_push_snipers01
squad sq_push_snipers_cloud01
squad sq_push_mid01
squad sq_push_mid_cloud01
squad sq_push_ledge04
squad sq_push_ledge05
squad sq_push_gate_b_front01
squad sq_push_gate_b_back01
squad sq_push_back01
squad sq_push_back02
squad sq_push_back03
squad sq_push_back04
squad sq_push_back05
squad sq_push_tevis01
squad sq_push_tevis02
mission_marathon_hunter_interact pf_placement_tevis_interact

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

def begin_push():
    sc_push.wake()

script sc_push():
    place_squads([sq_push_gate_a01, sq_push_ledge01, sq_push_ledge02, sq_push_ledge03], [])
    sleep_until(squads_dead([sq_push_gate_a01, sq_push_ledge01, sq_push_ledge02, sq_push_ledge03], []))
    sleep_until(pt_push_snipers01_spawn.is_triggered())
    place_squads([sq_push_snipers01, sq_push_snipers_cloud01], [])
    sleep_until(squads_dead([sq_push_snipers01, sq_push_snipers_cloud01], []))
    sleep_until(pt_push_mid01_spawn.is_triggered())
    place_squads([sq_push_mid01, sq_push_mid_cloud01], [])
    sleep_until(squads_dead([sq_push_mid01, sq_push_mid_cloud01], []))
    sleep_until(pt_push_ledge04_spawn.is_triggered())
    place_squads([sq_push_ledge04], [])
    sleep_until(squads_dead([sq_push_ledge04], []))
    sleep_until(pt_push_ledge05_spawn.is_triggered())
    place_squads([sq_push_ledge05], [])
    sleep_until(squads_dead([sq_push_ledge05], []))
    sleep_until(pt_push_gate_b_front01_spawn.is_triggered())
    place_squads([sq_push_gate_b_front01], [])
    sleep_until(squads_dead([sq_push_gate_b_front01], []))
    sleep_until(pt_push_gate_b_back01_spawn.is_triggered())
    place_squads([sq_push_gate_b_back01], [])
    sleep_until(squads_dead([sq_push_gate_b_back01], []))
    sleep_until(pt_push_back01_spawn.is_triggered())
    place_squads([sq_push_back01], [])
    sleep_until(squads_dead([sq_push_back01], []))
    sleep_until(pt_push_back02_spawn.is_triggered())
    place_squads([sq_push_back02, sq_push_back03], [])
    sleep_until(squads_dead([sq_push_back02, sq_push_back03], []))
    sleep_until(pt_push_back04_spawn.is_triggered())
    place_squads([sq_push_back04, sq_push_back05], [])
    sleep_until(squads_dead([sq_push_back04, sq_push_back05], []))
    sleep_until(pt_tevis_guards01.is_triggered())
    place_squads([sq_push_tevis01, sq_push_tevis02], [])
    sleep_until(squads_dead([sq_push_tevis01, sq_push_tevis02], []))
    push_done = true

def push_cleared():
    return push_done

def arm_tevis():
    o_tavis_interact.create()
    pf_placement_tevis_interact.arm()

def tevis_used():
    return pf_placement_tevis_interact.used()

def raise_bow():
    o_tavis_cinematic.create()
    o_hunter_bow_orb.create()

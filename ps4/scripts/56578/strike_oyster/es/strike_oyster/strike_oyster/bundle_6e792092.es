# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_oyster\strike_oyster\bundle_6e792092.es
#
# The launch tubes: the encounter of phase_launchtubes_main, in the bundle 0x6e792092 (slice set
# 24; no name found for it). The gateway (a Hive drop with its pilot, a turret, ranged and melee
# squads, thralls), the court, the tube (Fallen and Hive) and the tube objective squads, and the
# pods (boomers and acolytes, knights, wizard). Every squad also has an _alt copy (the other
# variant: the rows hold both and no rule picking one); the plain set is placed, ours. Authored
# from the row names; the order, and which squad belongs to which volume, are ours. Not written:
# the three siva turrets with their power nodes, generators and destruction hop-ons, the six
# tendril clouds, the eighteen bone traps, the ammo drops, the two control-point sets, the kill
# volumes and the AI objectives (obj_launchtubes_hive and its _alt).

@activity_bundle(0x6e792092)
bool gateway_done = false
bool bowl_done = false
trigger_volume tv_launchtubes_start01
player_trigger pt_launchtubes_start01 bind(tv_launchtubes_start01)
trigger_volume tv_court
player_trigger pt_court bind(tv_court)
trigger_volume tv_descent
player_trigger pt_descent bind(tv_descent)
trigger_volume tv_tube
player_trigger pt_tube bind(tv_tube)
trigger_volume tv_objective
player_trigger pt_objective bind(tv_objective)
trigger_volume tv_arena_end
player_trigger pt_arena_end bind(tv_arena_end)
trigger_volume tv_exit_launchtubes
player_trigger pt_exit_launchtubes bind(tv_exit_launchtubes)
squad_member sq_gateway_hive_drop__pilot
squad sq_gateway_hive_drop
squad sq_gateway_turret
squad sq_gateway_ranged01
squad sq_gateway_thrall01
squad sq_gateway_thrall02
squad sq_gateway_hive_melee
squad sq_court_hive01
squad sq_pod_boomer_acolytes
squad sq_pod_knights
squad sq_pod_wizard
squad sq_tube_fallen01
squad sq_tube_hive01
squad sq_tube_obj_hive01
squad sq_tube_obj_hive02
squad sq_tube_obj_hive03
squad sq_tube_obj_fallen01
squad sq_tube_obj_fallen02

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

def begin_gateway():
    sc_gateway.wake()

# The gateway at the start volume, then the court at its own.
script sc_gateway():
    sleep_until(pt_launchtubes_start01.is_triggered())
    fight([sq_gateway_hive_drop, sq_gateway_turret, sq_gateway_ranged01, sq_gateway_thrall01, sq_gateway_thrall02, sq_gateway_hive_melee], [])
    sleep_until(pt_court.is_triggered())
    fight([sq_court_hive01], [])
    gateway_done = true

def gateway_cleared():
    return gateway_done

def begin_bowl():
    sc_bowl.wake()

# The pods on the descent, the tube at its volume, the tube objective squads at the objective's.
script sc_bowl():
    sleep_until(pt_descent.is_triggered())
    fight([sq_pod_boomer_acolytes, sq_pod_knights, sq_pod_wizard], [])
    sleep_until(pt_tube.is_triggered())
    fight([sq_tube_fallen01, sq_tube_hive01], [])
    sleep_until(pt_objective.is_triggered())
    fight([sq_tube_obj_hive01, sq_tube_obj_hive02, sq_tube_obj_hive03, sq_tube_obj_fallen01, sq_tube_obj_fallen02], [])
    sleep_until(pt_arena_end.is_triggered())
    bowl_done = true

def bowl_cleared():
    return bowl_done

def exit_reached():
    return pt_exit_launchtubes.is_triggered()

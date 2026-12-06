# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\quest_bonzo_dlc01\quest_bonzo_dlc01\bundle_478ee338.es
#
# The refinery: the bundle 0x478ee338 (slice set 152; no name found for it). Written: the squads
# one run of the live capture shows change after the party enters slice 152, in that order: the
# ritual's acolytes, the spawn of Crota and the wave spawns of the ritual prefab, then the five
# wave squads (the third and fourth together); and the six triggers with volumes it crosses
# (pt_init, pt_ramp, pt_ramp_1, pt_ramp_2, pt_railyard and pt_knights), declared and not waited on
# (what they gate is not observed). The squads are placed one after the other, not waited on
# (ours). Not written: the ritual's spawner object, objective, firing areas, timer, monitor and
# volume, the main objective, the kill volume and the player monitor: one run of the live capture
# does not show them change and what places them is not in the rows.

@activity_bundle(0x478ee338)
trigger_volume tv_init
player_trigger pt_init bind(tv_init)
trigger_volume tv_ramp
player_trigger pt_ramp bind(tv_ramp)
trigger_volume tv_ramp_1
player_trigger pt_ramp_1 bind(tv_ramp_1)
trigger_volume tv_ramp_2
player_trigger pt_ramp_2 bind(tv_ramp_2)
trigger_volume tv_railyard
player_trigger pt_railyard bind(tv_railyard)
trigger_volume tv_knights
player_trigger pt_knights bind(tv_knights)
squad sq_wave01
squad sq_wave02
squad sq_wave03
squad sq_wave04
squad sq_wave05
quest_bonzo_dlc01_ritual ritual_spawn_of_crota_prefab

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

def begin_ritual():
    sc_ritual.wake()

# The order is the one run of the live capture shows; that they are not waited on is ours.
script sc_ritual():
    ritual_spawn_of_crota_prefab.place_acolytes()
    ritual_spawn_of_crota_prefab.place_spawn()
    ritual_spawn_of_crota_prefab.place_waves()
    place_squads([sq_wave01], [])
    place_squads([sq_wave02], [])
    place_squads([sq_wave03, sq_wave04], [])
    place_squads([sq_wave05], [])

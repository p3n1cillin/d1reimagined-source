# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_mars_m07_lowergarden\act_mars_m07_lowergarden\enc_uppergarden_m07.es
#
# The upper garden: the bundle enc_uppergarden_m07 (slice set 200). Written: the squads one run of
# the live capture shows activate on the entry to 200, in that order (the overlook's hobgoblin;
# the gulch's cyclops, the landing's harpies and the gulch goblins; the overlook goblin and the
# pit's goblins; the boss with its cloud; the pit's last goblins; the stairs; the bottom), and the
# four triggers (pt_gulch, pt_pit, pt_stair, pt_bottom, each behind a volume; read from the names,
# ours). Written besides: the door to the lower garden (o_door_lowergarden), created shut as the
# upper garden begins and set to device position 1 1 s after the boss is dead (the 56578 reference
# script's value and timing). Not written: the squads that never changed in that run (the gulch
# minotaur, the pit hobgoblins), the members, the kill volumes and nav points.

@activity_bundle("enc_uppergarden_m07")
bool upper_done = false
bool boss_placed = false
bool pit_door_done = false
object o_door_lowergarden
trigger_volume tv_gulch
player_trigger pt_gulch bind(tv_gulch)
trigger_volume tv_pit
player_trigger pt_pit bind(tv_pit)
trigger_volume tv_stair
player_trigger pt_stair bind(tv_stair)
trigger_volume tv_bottom
player_trigger pt_bottom bind(tv_bottom)
squad sq_boss
squad sq_overlook_hobgoblin
squad sq_gulch_cyclops
squad sq_cloud_gulch_cyclops
squad sq_landing_harpy_a
squad sq_landing_harpy_b
squad sq_landing_harpy_c
squad sq_gulch_goblin_a_a
squad sq_gulch_goblin_a_b
squad sq_cloud_gulch
squad sq_gulch_goblin_b_a
squad sq_overlook_goblin
squad sq_pit_goblin_a
squad sq_pit_goblin_b
squad sq_cloud_boss
squad sq_pit_goblin_c
squad sq_stair_goblin
squad sq_stair_hobgoblin_a
squad sq_stair_hobgoblin_b
squad sq_bottom_minotaur
squad sq_bottom_harpy_a
squad sq_bottom_harpy_b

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

def begin_upper():
    o_door_lowergarden.create()
    sc_pit_door.wake()
    sc_upper.wake()

# the door to the lower garden opens 1 s after the boss is dead (the 56578 reference script's timing; it stands shut from the start)
script sc_pit_door():
    sleep_until(boss_placed)
    sleep_until(squads_dead([sq_boss], []))
    sleep(1)
    o_door_lowergarden.set_device_position(1)
    pit_door_done = true

# The squads in the order one run of the live capture shows them activate; the triggers are read from the names (ours).
script sc_upper():
    place_squads([sq_overlook_hobgoblin], [])
    sleep_until(pt_gulch.is_triggered())
    place_squads([sq_gulch_cyclops, sq_cloud_gulch_cyclops], [])
    place_squads([sq_landing_harpy_a, sq_landing_harpy_b, sq_landing_harpy_c], [])
    place_squads([sq_gulch_goblin_a_a, sq_gulch_goblin_a_b, sq_cloud_gulch], [])
    place_squads([sq_gulch_goblin_b_a], [])
    sleep_until(pt_pit.is_triggered())
    place_squads([sq_overlook_goblin, sq_pit_goblin_a, sq_pit_goblin_b], [])
    place_squads([sq_boss, sq_cloud_boss], [])
    boss_placed = true
    place_squads([sq_pit_goblin_c], [])
    sleep_until(pt_stair.is_triggered())
    place_squads([sq_stair_goblin, sq_stair_hobgoblin_a, sq_stair_hobgoblin_b], [])
    sleep_until(pt_bottom.is_triggered())
    place_squads([sq_bottom_minotaur, sq_bottom_harpy_a, sq_bottom_harpy_b], [])
    sleep_until(squads_dead([sq_overlook_hobgoblin, sq_gulch_cyclops, sq_cloud_gulch_cyclops, sq_landing_harpy_a, sq_landing_harpy_b, sq_landing_harpy_c, sq_gulch_goblin_a_a, sq_gulch_goblin_a_b, sq_cloud_gulch, sq_gulch_goblin_b_a, sq_overlook_goblin, sq_pit_goblin_a, sq_pit_goblin_b, sq_boss, sq_cloud_boss, sq_pit_goblin_c, sq_stair_goblin, sq_stair_hobgoblin_a, sq_stair_hobgoblin_b, sq_bottom_minotaur, sq_bottom_harpy_a, sq_bottom_harpy_b], []))
    upper_done = true

def upper_cleared():
    return upper_done and pit_door_done

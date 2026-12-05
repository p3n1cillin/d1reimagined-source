# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_mars_m07_lowergarden\act_mars_m07_lowergarden\enc_catacombs_m07.es
#
# The catacombs: the bundle enc_catacombs_m07 (slice set 32). Written: the squads one run of the
# live capture shows activate on the entry to 32, in that order (the hall's goblins and anchors,
# the pit's harpies and cloud, the foyer's minotaur, goblin and hobgoblin), and the four triggers
# (pt_hall, pt_pit, pt_foyer, pt_foyer_rear, each behind a volume; the hall, pit and foyer
# triggers start groups, read from the names, ours; pt_foyer_rear is declared and not waited on).
# Not written: the squads that never changed in that run (the pit minotaur, the first foyer
# goblin), the members, the announce sequence and the encounter utility rows.

@activity_bundle("enc_catacombs_m07")
trigger_volume tv_hall
player_trigger pt_hall bind(tv_hall)
trigger_volume tv_pit
player_trigger pt_pit bind(tv_pit)
trigger_volume tv_foyer
player_trigger pt_foyer bind(tv_foyer)
trigger_volume tv_foyer_rear
player_trigger pt_foyer_rear bind(tv_foyer_rear)
squad sq_hall_goblin_a
squad sq_hall_goblin_b
squad sq_hall_goblin_c
squad sq_hall_anchor_minotaur
squad sq_hall_anchor_harpy
squad sq_pit_harpy_a
squad sq_pit_harpy_b
squad sq_pit_harpy_c
squad sq_pit_cloud
squad sq_foyer_minotaur_a
squad sq_foyer_goblin_b
squad sq_foyer_hobgoblin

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

def begin_catacombs():
    sc_catacombs.wake()

# The squads in the order one run of the live capture shows them activate; the triggers are read from the names (ours).
script sc_catacombs():
    sleep_until(pt_hall.is_triggered())
    place_squads([sq_hall_goblin_a, sq_hall_goblin_b, sq_hall_goblin_c], [])
    place_squads([sq_hall_anchor_minotaur, sq_hall_anchor_harpy], [])
    sleep_until(pt_pit.is_triggered())
    place_squads([sq_pit_harpy_a, sq_pit_harpy_b, sq_pit_harpy_c], [])
    place_squads([sq_pit_cloud], [])
    sleep_until(pt_foyer.is_triggered())
    place_squads([sq_foyer_minotaur_a, sq_foyer_goblin_b, sq_foyer_hobgoblin], [])

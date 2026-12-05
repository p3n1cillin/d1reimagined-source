# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_venus_m07_northern_tides\act_venus_m07_northern_tides\enc_south_tides_m07.es
#
# The vex-gate pocket: the bundle enc_south_tides_m07 (slice set 168). Written: the squads one run
# of the live capture shows activate on the entry to 168, in that order (the pocket's goblins, the
# first gate's goblins and anchor, the second gate's harpies and goblins and the third gate's
# goblins, the later goblins, the fifth gate and the sixth gate's harpies) and the pocket and gate
# triggers with their volumes (pt_pocket, pt_gate01 to pt_gate03). Not written: the snipers, the
# reinforcements, the north tides snipers and hydra, the warp gate prefabs and their squads, the
# pocket monitor, the kill volumes, the squad groups (the rows list no children) and the candy
# objects: one run of the live capture does not show them change and what places them is not in
# the rows.

@activity_bundle("enc_south_tides_m07")
bool pocket_done = false
trigger_volume tv_pocket
player_trigger pt_pocket bind(tv_pocket)
trigger_volume tv_gate01
player_trigger pt_gate01 bind(tv_gate01)
trigger_volume tv_gate02
player_trigger pt_gate02 bind(tv_gate02)
trigger_volume tv_gate03
player_trigger pt_gate03 bind(tv_gate03)
squad sq_hco_goblins
squad sq_pocket_goblins01
squad sq_pocket_goblins02
squad sq_gate01_goblins
squad sq_gate01_anchor
squad sq_gate02_harpies
squad sq_gate03_goblins
squad sq_gate02_goblins
squad sq_gate03_goblins_a
squad sq_gate05_anchor
squad sq_gate05_goblins
squad sq_gate06_harpies
squad sq_gate03_goblins_b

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

def begin_pocket():
    sc_pocket.wake()

# The groups in the order one run of the live capture shows them activate; which trigger starts which group is ours.
script sc_pocket():
    sleep_until(pt_pocket.is_triggered())
    place_squads([sq_hco_goblins, sq_pocket_goblins01, sq_pocket_goblins02], [])
    sleep_until(pt_gate01.is_triggered())
    place_squads([sq_gate01_goblins, sq_gate01_anchor], [])
    sleep_until(pt_gate02.is_triggered())
    place_squads([sq_gate02_harpies, sq_gate03_goblins, sq_gate02_goblins], [])
    sleep_until(pt_gate03.is_triggered())
    place_squads([sq_gate03_goblins_a, sq_gate05_anchor, sq_gate05_goblins, sq_gate06_harpies], [])
    place_squads([sq_gate03_goblins_b], [])
    pocket_done = true

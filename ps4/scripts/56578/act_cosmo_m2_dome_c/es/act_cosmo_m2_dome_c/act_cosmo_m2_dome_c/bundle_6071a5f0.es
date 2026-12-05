# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_cosmo_m2_dome_c\act_cosmo_m2_dome_c\bundle_6071a5f0.es
#
# The road's Fallen and Hive: in the bundle 0x6071a5f0 (no name found for it), served by one run
# of the live capture from the start until slice 72 is entered. Written: the Fallen and Hive road
# squads (sq_fallen_road01, sq_hive_road01), the Hive sea surface squads (sq_hive_sea_surface01 to
# 03) and the first three sea cave squads (sq_hive_sea_cave01 to 03). Not written: the fourth cave
# squad and the exploratory squad, which that run does not serve, the small cave ambient, the
# shore door device and the monitors. Authored from the row names.

@activity_bundle(0x6071a5f0)
squad sq_fallen_road01
squad sq_hive_road01
squad sq_hive_sea_surface01
squad sq_hive_sea_surface02
squad sq_hive_sea_surface03
squad sq_hive_sea_cave01
squad sq_hive_sea_cave02
squad sq_hive_sea_cave03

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

def place_road():
    place_squads([sq_fallen_road01, sq_hive_road01, sq_hive_sea_surface01, sq_hive_sea_surface02, sq_hive_sea_surface03, sq_hive_sea_cave01, sq_hive_sea_cave02, sq_hive_sea_cave03], [])

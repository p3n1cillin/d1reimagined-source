# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\raid_epiphany\raid_epiphany\raid_epiphany_control.es
#
# Totems: the encounter of control_phase, in bundle 1056764668
# (fnv1("raid_epiphany_control")): the Hive on the light and the dark side,
# the aura monitors the party's Brands show on, and the chest. The deposits
# themselves are counted by the phase, which owns the middle plate. Authored
# from the row names and the community description of the D1 raid.

@activity_bundle(0x3EFCF2FC)
objective obj_main
static_array<squad, 1> sq_light_acolytes
static_array<squad, 1> sq_dark_acolytes
static_array<squad, 2> sq_dark_mid_top
squad sq_light_top
squad sq_dark_top
squad sq_worshippers_1
squad sq_worshippers_2
raid_epiphany_hive_spawner light_spawner_thrall
raid_epiphany_hive_spawner light_spawner_knights
raid_epiphany_hive_spawner_elite light_spawner_maj_knight
raid_epiphany_hive_spawner dark_spawner_thrall
raid_epiphany_hive_spawner dark_spawner_knights
raid_epiphany_hive_spawner_elite dark_spawner_maj_knight
object no_light_sphere
object no_dark_sphere
object no_aura_light_monitor
object no_aura_dark_monitor
player_monitor pm_aura_light
player_monitor pm_aura_dark
player_monitor pm_aura_light_check
player_monitor pm_aura_dark_check
player_monitor pm_objective
raid_epiphany_chest chest_reward

@startup()
script ss_control():
    for sq in [sq_light_top, sq_dark_top, sq_worshippers_1, sq_worshippers_2]:
        sq.set_objective(obj_main)
    for sq in sq_light_acolytes:
        sq.set_objective(obj_main)
    for sq in sq_dark_acolytes:
        sq.set_objective(obj_main)
    for sq in sq_dark_mid_top:
        sq.set_objective(obj_main)

# The Acolytes and Adepts in the middle, the worshippers, and the Hive that
# stand on each side (community (Destinypedia), unverified).
def begin():
    no_light_sphere.create()
    no_dark_sphere.create()
    no_aura_light_monitor.create()
    no_aura_dark_monitor.create()
    sq_worshippers_1.place()
    sq_worshippers_2.place()
    sq_light_acolytes[0].place()
    sq_dark_acolytes[0].place()
    sq_light_top.place()
    sq_dark_top.place()
    for sq in sq_dark_mid_top:
        sq.place()
    light_spawner_thrall.spawn()
    light_spawner_knights.spawn()
    light_spawner_maj_knight.spawn()
    dark_spawner_thrall.spawn()
    dark_spawner_knights.spawn()
    dark_spawner_maj_knight.spawn()

# A player holding the light (the dark) Brand is inside its aura volume.
def light_brand_held():
    return pm_aura_light.test_any_inside()

def dark_brand_held():
    return pm_aura_dark.test_any_inside()

def reveal_chest():
    chest_reward.reveal()

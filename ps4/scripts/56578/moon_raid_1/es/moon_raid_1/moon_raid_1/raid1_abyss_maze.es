# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\moon_raid_1\moon_raid_1\raid1_abyss_maze.es
#
# The Abyss: the encounter of raid1_abyss_maze_phase, in bundle 4146782079
# (fnv1("raid1_abyss_maze")). A dark pit crossed in stages (three grid
# levels, a jump puzzle, a bridge), thrall that wake on triggers, shriekers,
# knights and wizards on the far side and a finale at the sigil that builds
# the last bridge. Authored from the row names and the community's
# description of the D1 raid (darkness, lamps, a bridge, community,
# unverified); the order of the stages is ours: the rows give the pieces
# (grid levels 1 to 3, bridge, finale) but not their order, and the capture
# reports nothing between the Hellmouth's end and the Bridge's start. The
# seven chests are created with the maze (our reading: the chests are in it).
# The grid triggers and the thrall triggers are declared without a volume: the
# rows name the volumes (tv_grid_upper_level, tv_grid_mid_level, ...) but not
# which belongs to which trigger.
# Not written: the darkness snare's hostile object, the shrieker timer's
# length (the rows have none), the thrall spawn machines and the ho_ rows.

@activity_bundle("raid1_abyss_maze")
objective obj_grid
objective obj_knights
objective obj_finale
static_array<squad, 4> sq_thrall
static_array<squad, 6> sq_thrall_triggered
static_array<squad, 4> sq_shrieker
squad sq_thrall_bridge
squad sq_thrall_bridge_farside
squad sq_shrieker_finale
squad_member sq_shrieker_finale__left
squad_member sq_shrieker_finale__right
squad sq_ogres
squad sq_ogre_farside
squad_member sq_ogre_farside__cell_1
static_array<squad, 2> sq_knights
squad sq_knights_finale
static_array<squad, 2> sq_final_wizards
static_array<object, 7> o_chest
static_array<object, 7> o_chest_device_controller
object o_door_device_controller
object o_darkness_snare_protection
static_array<object, 6> o_darkness_snare_protection_bridge
moon_raid_1_abyss_sigil finale_sigil
trigger_volume tv_bridge
player_monitor pm_bridge bind(tv_bridge)
trigger_volume tv_finale_finished
player_trigger pt_finale_finished bind(tv_finale_finished)
player_trigger pt_grid_level_1
player_trigger pt_grid_level_2
player_trigger pt_grid_level_3
static_array<player_trigger, 6> pt_thrall_trigger
bool abyss_done = false

@startup()
script ss_abyss():
    for i in range(0, 4):
        sq_thrall[i].set_objective(obj_grid)
    for sq in sq_thrall_triggered:
        sq.set_objective(obj_grid)
    for sq in sq_knights:
        sq.set_objective(obj_knights)
    sq_knights_finale.set_objective(obj_finale)
    sq_shrieker_finale.set_objective(obj_finale)
    sq_ogres.set_objective(obj_finale)

def begin():
    sc_abyss.wake()
    sc_triggered.wake()

# The Abyss has four sq_thrall rows, the hall six and the finale five: the
# host's array of a name can run past this bundle's rows, so the four are
# listed by index.
def grid_thrall():
    return [sq_thrall[0], sq_thrall[1], sq_thrall[2], sq_thrall[3]]

def group_dead(squads):
    for sq in squads:
        if sq.alive_count() > 0:
            return false
    return true

# The thrall that wake as the party passes each trigger (six triggers, six
# squads: paired by index, ours).
script sc_triggered():
    for i in range(0, 6):
        sleep_until(pt_thrall_trigger[i].is_triggered())
        sq_thrall_triggered[i].place()

script sc_abyss():
    o_darkness_snare_protection.create()
    for i in range(0, 7):
        o_chest_device_controller[i].create()
        o_chest[i].create()
    # The grid: three levels, thrall squads placed as the party reaches the
    # level (four squads over three levels: the first level has two).
    sleep_until(pt_grid_level_1.is_triggered())
    sq_thrall[0].place()
    sq_thrall[1].place()
    sleep_until(pt_grid_level_2.is_triggered())
    sq_thrall[2].place()
    sleep_until(pt_grid_level_3.is_triggered())
    sq_thrall[3].place()
    for sq in sq_shrieker:
        sq.place()
    sleep_until(group_dead(grid_thrall()) and group_dead(sq_shrieker))
    # The bridge over the dark: its thrall, with the snare protected along it.
    sleep_until(pm_bridge.test_any_inside())
    for obj in o_darkness_snare_protection_bridge:
        obj.create()
    sq_thrall_bridge.place()
    sleep_until(sq_thrall_bridge.alive_count() == 0)
    # The far side: thrall, an ogre, the knights and the two wizards.
    sq_thrall_bridge_farside.place()
    sq_ogre_farside.place()
    for sq in sq_knights:
        sq.place()
    for sq in sq_final_wizards:
        sq.place()
    sleep_until(sq_thrall_bridge_farside.alive_count() == 0 and sq_ogre_farside.alive_count() == 0 and group_dead(sq_knights) and group_dead(sq_final_wizards))
    # The finale: the party on the sigil builds the last bridge while the
    # shriekers and knights attack.
    finale_sigil.raise()
    sleep_until(finale_sigil.stood_on())
    sq_shrieker_finale.place()
    sq_knights_finale.place()
    sq_ogres.place()
    sleep_until(finale_sigil.specops_abyss_bridge.party_in_place())
    finale_sigil.specops_abyss_bridge.build()
    sleep_until(sq_shrieker_finale.alive_count() == 0 and sq_knights_finale.alive_count() == 0 and sq_ogres.alive_count() == 0)
    o_door_device_controller.create()
    sleep_until(pt_finale_finished.is_triggered())
    abyss_done = true

def cleared():
    return abyss_done

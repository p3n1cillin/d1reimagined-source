# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_microwave\mission_microwave\bundle_6bb0c6e1.es
#
# The base: the bundle 0x6bb0c6e1 (slice set 8; no name found for it). Written: encounter c (two
# wizard squads, the shadow squad, two psion squads, the centurion squad, the four polyps and the
# encounter's own polyp, its trigger with its volume), encounter d (primary, anchor and secondary
# squads and the spawn owner), and the boss (the boss squad, its minions, the three waves, the
# quest, shadow, turret and ammo owner squads, the mines, the thermal vents, the darkness pools
# and the shade spawner). The order of the encounters (c, d, then the boss), the waves one after
# the other and what is placed with the boss are ours (inferred from the names). Not written: the
# floor toggles and volumes, the boss's teleport points and performance, the hop-on and its
# filter, the firing areas and influencer sets, the squad groups, the utility rows and the
# objectives: nothing says what places them.

@activity_bundle(0x6bb0c6e1)
bool c_done = false
bool d_done = false
bool boss_done = false
trigger_volume encounter_c_trigger_volume
player_trigger encounter_c_trigger bind(encounter_c_trigger_volume)
object taken_fx_object
static_array<object, 12> thermal_vent_objects
static_array<object, 12> mine_objects
object darkness_pool_high_object
object darkness_pool_low_object
object shade_spawner_object
static_array<squad, 2> encounter_c_wizard_squads
squad encounter_c_shadow_squad
static_array<squad, 2> encounter_c_psion_squads
squad encounter_c_centurion_squad
static_array<squad, 4> encounter_d_primary_squads
squad encounter_d_spawn_owner_squad
static_array<squad, 3> encounter_d_secondary_squads
static_array<squad, 2> encounter_d_anchor_squads
squad boss_squad
squad boss_shadow_squad
squad boss_turret_squad
squad boss_ammo_spawn_owner_squad
static_array<squad, 3> boss_minion_squads
static_array<squad, 2> boss_wave_1_squads
static_array<squad, 3> boss_wave_2_squads
static_array<squad, 2> boss_wave_3_squads
squad boss_quest_squad
static_array<mission_microwave_polyp, 3> polyps
mission_microwave_polyp encounter_c_polyp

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

def create_all(objs):
    for o in objs:
        o.create()

def begin_c():
    sc_c.wake()

script sc_c():
    taken_fx_object.create()
    sleep_until(encounter_c_trigger.is_triggered())
    place_squads([encounter_c_shadow_squad, encounter_c_centurion_squad], [encounter_c_wizard_squads, encounter_c_psion_squads])
    sleep_until(squads_dead([encounter_c_shadow_squad, encounter_c_centurion_squad], [encounter_c_wizard_squads, encounter_c_psion_squads]))
    for p in polyps:
        p.raise()
    encounter_c_polyp.raise()
    sleep_until(polyps_dead())
    c_done = true

def polyps_dead():
    for p in polyps:
        if not p.dead():
            return false
    return encounter_c_polyp.dead()

def c_cleared():
    return c_done

def begin_d():
    sc_d.wake()

script sc_d():
    place_squads([encounter_d_spawn_owner_squad], [encounter_d_primary_squads])
    sleep_until(squads_dead([encounter_d_spawn_owner_squad], [encounter_d_primary_squads]))
    place_squads([], [encounter_d_secondary_squads])
    sleep_until(squads_dead([], [encounter_d_secondary_squads]))
    place_squads([], [encounter_d_anchor_squads])
    sleep_until(squads_dead([], [encounter_d_anchor_squads]))
    d_done = true

def d_cleared():
    return d_done

def begin_boss():
    sc_boss.wake()

script sc_boss():
    create_all(mine_objects)
    create_all(thermal_vent_objects)
    darkness_pool_high_object.create()
    darkness_pool_low_object.create()
    shade_spawner_object.create()
    place_squads([boss_squad, boss_shadow_squad, boss_turret_squad, boss_ammo_spawn_owner_squad], [boss_minion_squads])
    place_squads([], [boss_wave_1_squads])
    sleep_until(squads_dead([], [boss_wave_1_squads]))
    place_squads([], [boss_wave_2_squads])
    sleep_until(squads_dead([], [boss_wave_2_squads]))
    place_squads([boss_quest_squad], [boss_wave_3_squads])
    sleep_until(squads_dead([boss_quest_squad], [boss_wave_3_squads]))
    sleep_until(squads_dead([boss_squad, boss_shadow_squad], [boss_minion_squads]))
    boss_done = true

def boss_cleared():
    return boss_done

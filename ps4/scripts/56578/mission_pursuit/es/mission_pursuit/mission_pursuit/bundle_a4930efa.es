# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_pursuit\mission_pursuit\bundle_a4930efa.es
#
# The thieves' den: the bundle 0xa4930efa (slice set 184; no name found for it). Written: the
# squads one run of the live capture shows change, in that order: Skolas's squad, the ledge skiff,
# the ledge Dreg 0; the pit's first wave (Shank snipers 0 and 1, Dregs 0 and 1, Vandals 0 and 1,
# the blade captain, major captains 0 and 1), second wave (Shank exploders 0 and 1, the stealth
# Vandal, the major servitor) and third wave (Shank turrets 0 and 1, major Vandals 0 and 1, the
# spear captain); the mesa captain and Dregs 0 and 1; and the three triggers with volumes it
# crosses (intro_spawn_player_trigger, ledge_player_trigger, skolas_flee_player_trigger). Not
# written: the flee performance, the pit announce audio and nav point, the skiff's entry and exit
# points, the firing areas and the squad groups: one run of the live capture does not show them
# change and what places them is not in the rows.

@activity_bundle(0xa4930efa)
bool ledge_done = false
bool mesa_done = false
bool pit_done = false
trigger_volume intro_spawn_trigger_volume
player_trigger intro_spawn_player_trigger bind(intro_spawn_trigger_volume)
trigger_volume ledge_trigger_volume
player_trigger ledge_player_trigger bind(ledge_trigger_volume)
trigger_volume skolas_flee_trigger_volume
player_trigger skolas_flee_player_trigger bind(skolas_flee_trigger_volume)
static_array<squad, 1> ledge_dreg_squads
static_array<squad, 2> mesa_dreg_squads
static_array<squad, 2> pit_shank_sniper_squads
static_array<squad, 2> pit_dreg_squads
static_array<squad, 2> pit_vandal_squads
static_array<squad, 1> pit_captain_blade_squads
static_array<squad, 2> pit_captain_major_squads
static_array<squad, 2> pit_shank_exploder_squads
static_array<squad, 1> pit_vandal_stealth_squads
static_array<squad, 1> pit_servitor_major_squads
static_array<squad, 2> pit_shank_turret_squads
static_array<squad, 2> pit_vandal_major_squads
static_array<squad, 1> pit_captain_spear_squads
squad skolas_squad
squad ledge_skiff_squad
squad mesa_captain_spear_squad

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

def begin_ledge():
    sc_ledge.wake()

script sc_ledge():
    sleep_until(intro_spawn_player_trigger.is_triggered())
    place_squads([skolas_squad, ledge_skiff_squad, ledge_dreg_squads[0]], [])
    sleep_until(squads_dead([ledge_skiff_squad, ledge_dreg_squads[0]], []))
    sleep_until(ledge_player_trigger.is_triggered())
    sleep_until(skolas_flee_player_trigger.is_triggered())
    ledge_done = true

def ledge_cleared():
    return ledge_done

def begin_mesa():
    sc_mesa.wake()

script sc_mesa():
    place_squads([mesa_captain_spear_squad, mesa_dreg_squads[0], mesa_dreg_squads[1]], [])
    sleep_until(squads_dead([mesa_captain_spear_squad, mesa_dreg_squads[0], mesa_dreg_squads[1]], []))
    mesa_done = true

def mesa_cleared():
    return mesa_done

def begin_pit():
    sc_pit.wake()

script sc_pit():
    place_squads([pit_shank_sniper_squads[0], pit_shank_sniper_squads[1], pit_dreg_squads[0], pit_dreg_squads[1], pit_vandal_squads[0], pit_vandal_squads[1], pit_captain_blade_squads[0], pit_captain_major_squads[0], pit_captain_major_squads[1]], [])
    sleep_until(squads_dead([pit_shank_sniper_squads[0], pit_shank_sniper_squads[1], pit_dreg_squads[0], pit_dreg_squads[1], pit_vandal_squads[0], pit_vandal_squads[1], pit_captain_blade_squads[0], pit_captain_major_squads[0], pit_captain_major_squads[1]], []))
    place_squads([pit_shank_exploder_squads[0], pit_shank_exploder_squads[1], pit_vandal_stealth_squads[0], pit_servitor_major_squads[0]], [])
    sleep_until(squads_dead([pit_shank_exploder_squads[0], pit_shank_exploder_squads[1], pit_vandal_stealth_squads[0], pit_servitor_major_squads[0]], []))
    place_squads([pit_shank_turret_squads[0], pit_shank_turret_squads[1], pit_vandal_major_squads[0], pit_vandal_major_squads[1], pit_captain_spear_squads[0]], [])
    sleep_until(squads_dead([pit_shank_turret_squads[0], pit_shank_turret_squads[1], pit_vandal_major_squads[0], pit_vandal_major_squads[1], pit_captain_spear_squads[0]], []))
    pit_done = true

def pit_cleared():
    return pit_done

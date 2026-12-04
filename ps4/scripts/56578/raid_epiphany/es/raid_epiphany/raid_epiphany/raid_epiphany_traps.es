# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\raid_epiphany\raid_epiphany\raid_epiphany_traps.es
#
# The Transept: the encounter of traps_phase, in bundle 1994771607
# (fnv1("raid_epiphany_traps")). Six platforms along the spine, four ram-rod
# traps, the notch boss, three lure triggers, and three ziggurat plates; the whole
# party on the last plate opens the door. The bundle's name is "traps"; that it
# is the Transept is our reading (README). Not written: the secret platforms,
# the lure objects (o_lure[] is shadowed by Oryx's own o_lure row, see the
# README), the slam dunk, the lure doors and the dark-artifact scoreboard.

@activity_bundle(0x76E5CC97)
static_array<object, 6> o_platform
object o_notch_boss
object no_ram_rod_a
object no_ram_rod_b_a
object no_ram_rod_b_b
object no_ram_rod_b_c
object no_ram_rod_c_a
object no_ram_rod_c_b
object no_ram_rod_c_c
object no_ram_rod_d_a
object no_ram_rod_d_b
object no_ram_rod_d_c
object no_ram_rod_d_d
static_array<player_monitor, 6> pm_spine
player_monitor pm_ziggurat_0
player_monitor pm_ziggurat_1
player_monitor pm_ziggurat_2
static_array<player_trigger, 3> pt_lure
player_trigger pt_start_notch_boss
player_trigger pt_start_ram_rod_a
player_trigger pt_start_ram_rod_b
player_trigger pt_start_ram_rod_c
player_trigger pt_start_ram_rod_d
player_monitor pm_door_to_transition_complete
bool spine_done = false

def begin():
    sc_transept.wake()

script sc_transept():
    # Along the spine, a platform at a time.
    for i in range(0, 6):
        o_platform[i].create()
        sleep_until(pm_spine[i].test_any_inside())
        if i == 1:
            sleep_until(pt_start_ram_rod_a.is_triggered())
            no_ram_rod_a.create()
        elif i == 2:
            sleep_until(pt_start_ram_rod_b.is_triggered())
            for rod in [no_ram_rod_b_a, no_ram_rod_b_b, no_ram_rod_b_c]:
                rod.create()
        elif i == 3:
            sleep_until(pt_start_ram_rod_c.is_triggered())
            for rod in [no_ram_rod_c_a, no_ram_rod_c_b, no_ram_rod_c_c]:
                rod.create()
        elif i == 4:
            sleep_until(pt_start_ram_rod_d.is_triggered())
            for rod in [no_ram_rod_d_a, no_ram_rod_d_b, no_ram_rod_d_c, no_ram_rod_d_d]:
                rod.create()
    sleep_until(pt_start_notch_boss.is_triggered())
    o_notch_boss.create()
    # Three plates (community (Destinypedia), unverified: three plates make the
    # invisible platforms permanent), each after its lure trigger.
    for i in range(0, 3):
        sleep_until(pt_lure[i].is_triggered())
        if i == 0:
            sleep_until(pm_ziggurat_0.test_any_inside())
        elif i == 1:
            sleep_until(pm_ziggurat_1.test_any_inside())
        else:
            sleep_until(pm_ziggurat_2.test_any_inside())
    # The last platform: the door opens when the fireteam is on it (the bundle
    # has no count; any player stands for the party here).
    sleep_until(pm_door_to_transition_complete.test_any_inside())
    spine_done = true

def cleared():
    return spine_done

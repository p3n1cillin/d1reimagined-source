# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\venus_raid_1\venus_raid_1\enc_raid_cavern.es
#
# The Gorgons' Labyrinth: the encounter of pit_phase00 and, for its floor
# trigger, of pit_phase01, in the bundle enc_raid_cavern. Twelve harpy
# patrols, three chests (hidden, in the vault and obvious) with the vault and
# obvious doors and monitors, twenty pieces of scenery and the trigger the
# party crosses on the cavern's floor. Authored from the row names and the
# community's description of the D1 raid (Destinypedia, unverified): nine
# Gorgons that must not see the party (seen, it is a wipe in five seconds) and an
# exit hole. Our arrangement: the patrols come in two halves, the first six
# with the first monitor and the last six with the second; the three chests
# stand when their monitor is reached and the hidden one at the end. The
# Gorgons are never waited on: none is to be killed. Not written: the gaze
# and shield hostile objects, the patrol action points, the harpy filters, the
# detection cue, the kill triggers and volumes, the hard-mode block.

@activity_bundle("enc_raid_cavern")
static_array<venus_raid_1_harpy_patrol, 12> venus_raid_cavern_harpy_patrol
object reward_hidden
object reward_vault
object reward_obvious
object o_vault_door
object o_obvious_door
static_array<object, 20> dynamic_object_candy
trigger_volume tv_cavern_floor
player_trigger pt_cavern_floor bind(tv_cavern_floor)
trigger_volume tv_vault
player_monitor pm_vault bind(tv_vault)
trigger_volume tv_obvious
player_monitor pm_obvious bind(tv_obvious)
bool cavern_done = false

def begin():
    for i in range(0, 20):
        dynamic_object_candy[i].create()
    o_vault_door.create()
    o_obvious_door.create()
    sc_chests.wake()

def on_floor():
    return pt_cavern_floor.is_triggered()

def first_half():
    for i in range(0, 6):
        venus_raid_cavern_harpy_patrol[i].start()

def second_half():
    for i in range(6, 12):
        venus_raid_cavern_harpy_patrol[i].start()
    reward_hidden.create()
    cavern_done = true

script sc_chests():
    sleep_until(pm_obvious.test_any_inside())
    o_obvious_door.delete_object()
    reward_obvious.create()
    sleep_until(pm_vault.test_any_inside())
    o_vault_door.delete_object()
    reward_vault.create()

def cleared():
    return cavern_done

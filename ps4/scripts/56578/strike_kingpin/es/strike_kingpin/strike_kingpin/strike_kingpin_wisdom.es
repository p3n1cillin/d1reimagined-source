# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_kingpin\strike_kingpin\strike_kingpin_wisdom.es
#
# The Hall of Wisdom: the encounter of goto_wisdom, in the bundle strike_kingpin_wisdom (group
# id 0xfd4a8ee2, slice set 104, region wisdom). The entrance squads at the entrance volume
# (pt_enter), the centre, accelerator, sniper and ramp squads at the centre volume (pt_center),
# and the reactor squads at the reactor volume (pt_center_reactor). Only the Taken squads are
# placed; the bundle holds a Hive twin of each (sq_reactor_hive_*, sq_entrance_hive_*,
# sq_hive_center and so on) and a second objective for it (obj_hive_wisdom), which of the two
# the strike plays is open. Authored from the row names; the order of the squads is ours. Not
# written: the twenty-four blight polyp prefabs, the accelerator monitor and volume
# (pm_accelerator, tv_accelerator), the kill volumes and the Taken effect object.

@activity_bundle("strike_kingpin_wisdom")
bool fight_done = false
squad sq_reactor_revenant
squad sq_reactor_ripper
static_array<squad, 2> sq_reactor_necromancer
static_array<squad, 2> sq_reactor_shadow_thrall
squad sq_entrance_anchor
squad sq_entrance_shadow_thrall
static_array<squad, 2> sq_entrance_side
static_array<squad, 2> sq_entrance_forward
static_array<squad, 2> sq_accelerator
static_array<squad, 2> sq_sneaky_sniper
squad sq_center
squad sq_center_door
static_array<squad, 2> sq_ramp
trigger_volume tv_enter
player_trigger pt_enter bind(tv_enter)
trigger_volume tv_center
player_trigger pt_center bind(tv_center)
trigger_volume tv_center_reactor
player_trigger pt_center_reactor bind(tv_center_reactor)

def place_group(squads):
    for sq in squads:
        sq.place()

def group_dead(squads):
    for sq in squads:
        if sq.alive_count() > 0:
            return false
    return true

# Place a group and wait for it to be dead.
def fight(squads):
    place_group(squads)
    sleep_until(group_dead(squads))

def begin_fight():
    sc_fight.wake()

script sc_fight():
    sleep_until(pt_enter.is_triggered())
    fight([sq_entrance_anchor, sq_entrance_shadow_thrall, sq_entrance_side[0], sq_entrance_side[1], sq_entrance_forward[0], sq_entrance_forward[1]])
    sleep_until(pt_center.is_triggered())
    fight([sq_accelerator[0], sq_accelerator[1], sq_sneaky_sniper[0], sq_sneaky_sniper[1], sq_center, sq_center_door, sq_ramp[0], sq_ramp[1]])
    sleep_until(pt_center_reactor.is_triggered())
    fight([sq_reactor_revenant, sq_reactor_ripper, sq_reactor_necromancer[0], sq_reactor_necromancer[1], sq_reactor_shadow_thrall[0], sq_reactor_shadow_thrall[1]])
    fight_done = true

def fight_cleared():
    return fight_done

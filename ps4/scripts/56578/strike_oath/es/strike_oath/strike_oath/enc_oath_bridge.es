# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_oath\strike_oath\enc_oath_bridge.es
#
# The bridge: the encounter of phase_gotobunker, in the bundle enc_oath_bridge (slice set 24). The
# Fallen set (defenders, attackers, a landing squad, reinforcements and the skiff drop) and, not
# written, the Hive set (sq_oath_h_*: attackers, eight defenders, reinforcements and six
# many-thrall squads). Authored from the row names; the order is ours. Not written: the squad
# groups (the rows list no children) and the bridge objective.

@activity_bundle("enc_oath_bridge")
bool bridge_done = false
trigger_volume tv_reinforce
player_trigger pt_reinforce bind(tv_reinforce)
static_array<squad, 4> sq_oath_bridgedef
squad sq_oath_bridge_land
static_array<squad, 2> sq_oath_bridgeatk
static_array<squad, 3> sq_oath_bridgereinf
squad sq_oath_bridge_drop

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

def begin_bridge():
    sc_bridge.wake()

# The defenders and the landing squad stand; the attackers and the reinforcement
# drop come when the party reaches the reinforcement volume.
script sc_bridge():
    fight([sq_oath_bridge_land], [sq_oath_bridgedef, sq_oath_bridgeatk])
    sleep_until(pt_reinforce.is_triggered())
    fight([sq_oath_bridge_drop], [sq_oath_bridgereinf])
    bridge_done = true

def bridge_cleared():
    return bridge_done

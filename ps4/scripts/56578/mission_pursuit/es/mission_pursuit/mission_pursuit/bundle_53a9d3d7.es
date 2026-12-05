# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_pursuit\mission_pursuit\bundle_53a9d3d7.es
#
# The cliff: the bundle 0x53a9d3d7 (slice set 48; no name found for it). Written: the squads one
# run of the live capture shows change, in that order: the flat Dregs 0 to 2, the cliff Shank
# exploders 0 to 3, the cliff skiff, the cliff Dreg 0, the cliff servitors 0 and 1, the cliff
# Dregs 1 and 2, then the nine laser web objects; the two cliff triggers with volumes it crosses
# (cliff_shank_exploder_player_trigger and cliff_skiff_player_trigger); and the flee performance
# of Skolas, declared and not driven (its verbs are not in the rows). Not written: Skolas's squad
# and the flee trigger of this bundle, the cliff Shank snipers, the summit Vandals and captain,
# the skiff's entry and exit points, the teleport point, the kill volumes, the dock monitor, the
# firing areas and the squad groups: one run of the live capture does not show them change and
# what places them is not in the rows.

@activity_bundle(0x53a9d3d7)
bool flat_done = false
bool cliff_done = false
bool summit_done = false
trigger_volume cliff_shank_exploder_trigger_volume
player_trigger cliff_shank_exploder_player_trigger bind(cliff_shank_exploder_trigger_volume)
trigger_volume cliff_skiff_trigger_volume
player_trigger cliff_skiff_player_trigger bind(cliff_skiff_trigger_volume)
performance skolas_flee_performance
static_array<squad, 3> flat_dreg_squads
static_array<squad, 4> cliff_shank_exploder_squads
static_array<squad, 3> cliff_dreg_squads
static_array<squad, 2> cliff_servitor_squads
squad cliff_skiff_squad
object laserweb_object
object laserweb_pusher_1_object
object laserweb_pusher_2_object
object laserweb_nutblock_1_object
object laserweb_nutblock_2_object
object laserweb_nutblock_3_object
object laserweb_nutblock_4_object
object laserweb_nutblock_5_object
object laserweb_nutblock_6_object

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

def begin_flat():
    sc_flat.wake()

script sc_flat():
    place_squads([flat_dreg_squads[0], flat_dreg_squads[1], flat_dreg_squads[2]], [])
    sleep_until(squads_dead([flat_dreg_squads[0], flat_dreg_squads[1], flat_dreg_squads[2]], []))
    flat_done = true

def flat_cleared():
    return flat_done

def begin_cliff():
    sc_cliff.wake()

script sc_cliff():
    sleep_until(cliff_shank_exploder_player_trigger.is_triggered())
    place_squads([cliff_shank_exploder_squads[0], cliff_shank_exploder_squads[1], cliff_shank_exploder_squads[2], cliff_shank_exploder_squads[3]], [])
    sleep_until(cliff_skiff_player_trigger.is_triggered())
    place_squads([cliff_skiff_squad], [])
    place_squads([cliff_dreg_squads[0]], [])
    place_squads([cliff_servitor_squads[0], cliff_servitor_squads[1]], [])
    sleep_until(squads_dead([cliff_shank_exploder_squads[0], cliff_shank_exploder_squads[1], cliff_shank_exploder_squads[2], cliff_shank_exploder_squads[3], cliff_skiff_squad, cliff_dreg_squads[0], cliff_servitor_squads[0], cliff_servitor_squads[1]], []))
    cliff_done = true

def cliff_cleared():
    return cliff_done

def begin_summit():
    sc_summit.wake()

script sc_summit():
    place_squads([cliff_dreg_squads[1]], [])
    sleep_until(squads_dead([cliff_dreg_squads[1]], []))
    place_squads([cliff_dreg_squads[2]], [])
    sleep_until(squads_dead([cliff_dreg_squads[2]], []))
    laserweb_object.create()
    laserweb_pusher_1_object.create()
    laserweb_pusher_2_object.create()
    laserweb_nutblock_1_object.create()
    laserweb_nutblock_2_object.create()
    laserweb_nutblock_3_object.create()
    laserweb_nutblock_4_object.create()
    laserweb_nutblock_5_object.create()
    laserweb_nutblock_6_object.create()
    summit_done = true

def summit_cleared():
    return summit_done

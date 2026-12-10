# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_memory\mission_memory\bundle_3d46de1e.es
#
# The highway: the bundle 0x3d46de1e (slice set 88; no name found for it). Written: the 17 squads
# in three sections (the way to the rail, in five groups; the reinforcements and their dropship,
# on pt_dropship; the jumpers, the originals and the ketch's four squads, on pt_gangplank) and the
# two player triggers with their volumes (that each gates the squads of its section is inferred
# from the names). The order is ours. Not written: the two enemy objectives (main and highway),
# the ketch door device, the dropships' pilots and entry and exit points, the monitor pm_highway,
# the firing areas and influencer sets: nothing says what places them.

@activity_bundle(0x3d46de1e)
bool approach_done = false
bool reinforcements_done = false
bool ketch_done = false
trigger_volume tv_dropship
player_trigger pt_dropship bind(tv_dropship)
trigger_volume tv_gangplank
player_trigger pt_gangplank bind(tv_gangplank)
squad sq_snowpit
squad sq_busstop
squad sq_wallcliff
squad sq_carchannel
squad sq_cliffrock
squad sq_ramp
squad sq_pedestal
squad sq_pedestaldropship
squad sq_lake
squad sq_reinforcementsdropship
squad sq_reinforcements
squad sq_gangplank_jumpers
squad sq_the_originals
squad sq_ketch_sniper
squad sq_ketch_gang
squad sq_ketch_cargo_snipers
squad sq_ketch_melee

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

def begin_approach():
    sc_approach.wake()

script sc_approach():
    place_squads([sq_snowpit, sq_busstop], [])
    sleep_until(squads_dead([sq_snowpit, sq_busstop], []))
    place_squads([sq_wallcliff, sq_carchannel], [])
    sleep_until(squads_dead([sq_wallcliff, sq_carchannel], []))
    place_squads([sq_cliffrock, sq_ramp], [])
    sleep_until(squads_dead([sq_cliffrock, sq_ramp], []))
    place_squads([sq_pedestal, sq_pedestaldropship], [])
    sleep_until(squads_dead([sq_pedestal, sq_pedestaldropship], []))
    place_squads([sq_lake], [])
    sleep_until(squads_dead([sq_lake], []))
    approach_done = true

def approach_cleared():
    return approach_done

def begin_reinforcements():
    sc_reinforcements.wake()

script sc_reinforcements():
    sleep_until(pt_dropship.is_triggered())
    place_squads([sq_reinforcementsdropship, sq_reinforcements], [])
    sleep_until(squads_dead([sq_reinforcementsdropship, sq_reinforcements], []))
    reinforcements_done = true

def reinforcements_cleared():
    return reinforcements_done

def begin_ketch():
    sc_ketch.wake()

script sc_ketch():
    sleep_until(pt_gangplank.is_triggered())
    place_squads([sq_gangplank_jumpers, sq_the_originals], [])
    sleep_until(squads_dead([sq_gangplank_jumpers, sq_the_originals], []))
    place_squads([sq_ketch_sniper, sq_ketch_gang, sq_ketch_cargo_snipers, sq_ketch_melee], [])
    sleep_until(squads_dead([sq_ketch_sniper, sq_ketch_gang, sq_ketch_cargo_snipers, sq_ketch_melee], []))
    ketch_done = true

def ketch_cleared():
    return ketch_done

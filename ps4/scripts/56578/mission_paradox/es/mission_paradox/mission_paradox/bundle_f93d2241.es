# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_paradox\mission_paradox\bundle_f93d2241.es
#
# The bridge: the bundle 0xf93d2241 (slice set 128; no name found for it). Written: the squads one
# run of the live capture shows change, in six steps in that order: the first wave's skirmishers 0
# to 2; the hunter, skirmisher 3 and the wave's boss squad; the second wave's snipers and anchors;
# the third wave's first primaries, anchors and snipers; its second primaries, anchor, secondary
# and snipers; and the last secondary. Not written: the blight spawners and their spawn points,
# the wall, blocker and blight objects, the bridge door and the Taken area device, the monitor,
# the volumes, the AI objective: one run of the live capture does not show them change and what
# places them is not in the rows.

@activity_bundle(0xf93d2241)
bool waves_done = false
static_array<squad, 4> wave_1_skirmisher_squads
static_array<squad, 1> wave_1_hunter_squads
squad wave_1_boss_squad
static_array<squad, 3> wave_2_sniper_squads
static_array<squad, 3> wave_2_anchor_squads
static_array<squad, 6> wave_3_primary_squads
static_array<squad, 4> wave_3_anchor_squads
static_array<squad, 4> wave_3_sniper_squads
static_array<squad, 2> wave_3_secondary_squads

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

def begin_waves():
    sc_waves.wake()

# The squads in the six steps one run of the live capture shows them change; the placement and the wait between steps are ours, the order is capture.
script sc_waves():
    wave_1_skirmisher_squads[0].place()
    wave_1_skirmisher_squads[1].place()
    wave_1_skirmisher_squads[2].place()
    sleep_until(squads_dead([wave_1_skirmisher_squads[0], wave_1_skirmisher_squads[1], wave_1_skirmisher_squads[2]], []))
    wave_1_hunter_squads[0].place()
    wave_1_skirmisher_squads[3].place()
    wave_1_boss_squad.place()
    sleep_until(squads_dead([wave_1_hunter_squads[0], wave_1_skirmisher_squads[3], wave_1_boss_squad], []))
    wave_2_sniper_squads[0].place()
    wave_2_sniper_squads[1].place()
    wave_2_sniper_squads[2].place()
    wave_2_anchor_squads[0].place()
    wave_2_anchor_squads[1].place()
    wave_2_anchor_squads[2].place()
    sleep_until(squads_dead([wave_2_sniper_squads[0], wave_2_sniper_squads[1], wave_2_sniper_squads[2], wave_2_anchor_squads[0], wave_2_anchor_squads[1], wave_2_anchor_squads[2]], []))
    wave_3_primary_squads[0].place()
    wave_3_primary_squads[1].place()
    wave_3_primary_squads[2].place()
    wave_3_anchor_squads[0].place()
    wave_3_anchor_squads[1].place()
    wave_3_anchor_squads[2].place()
    wave_3_sniper_squads[0].place()
    wave_3_sniper_squads[1].place()
    sleep_until(squads_dead([wave_3_primary_squads[0], wave_3_primary_squads[1], wave_3_primary_squads[2], wave_3_anchor_squads[0], wave_3_anchor_squads[1], wave_3_anchor_squads[2], wave_3_sniper_squads[0], wave_3_sniper_squads[1]], []))
    wave_3_primary_squads[3].place()
    wave_3_primary_squads[4].place()
    wave_3_primary_squads[5].place()
    wave_3_anchor_squads[3].place()
    wave_3_secondary_squads[0].place()
    wave_3_sniper_squads[2].place()
    wave_3_sniper_squads[3].place()
    sleep_until(squads_dead([wave_3_primary_squads[3], wave_3_primary_squads[4], wave_3_primary_squads[5], wave_3_anchor_squads[3], wave_3_secondary_squads[0], wave_3_sniper_squads[2], wave_3_sniper_squads[3]], []))
    wave_3_secondary_squads[1].place()
    sleep_until(squads_dead([wave_3_secondary_squads[1]], []))
    waves_done = true

def waves_cleared():
    return waves_done

# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_topknot\mission_topknot\bundle_d07a6888.es
#
# The orb: the bundle 0xd07a6888 (slice set 104; no name found for it). Written: the squads one
# run of the live capture shows change after the party enters slice 104, in that order (the first
# stage's first two minions with two turrets, the Dead King's squad, the first anchor; the second
# stage's minion and anchor; the third stage's two minions and anchor; three nodes of the fourth
# stage's first minion). Which turret squads the first stage's turrets are is read from the names
# (the first two minions'): open. Not written: the other minions, anchors and nodes, the blight
# spawners, the veil, the Dead King's camouflage and teleport destinations, the intro prefab, the
# hop-ons and filters, the inner door device, the monitor, the kickoff trigger and the objectives:
# one run of the live capture does not show them change and what places them is not in the rows.

@activity_bundle(0xd07a6888)
bool opening_done = false
bool closing_done = false
squad stage1_minion1_squad
squad stage1_minion2_squad
squad stage1_minion1_turret_squad
squad stage1_minion2_turret_squad
squad deadking_squad
squad stage1_anchor1_squad
squad stage2_minion1_squad
squad stage2_anchor1_squad
squad stage3_minion1_squad
squad stage3_minion2_squad
squad stage3_anchor1_squad
squad stage4_minion1_node5_squad
squad stage4_minion1_node3_squad
squad stage4_minion1_node2_squad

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

def begin_opening():
    sc_opening.wake()

# The first stage in the order one run of the live capture shows it change; the placement and the wait between steps are ours, the order is capture.
script sc_opening():
    place_squads([stage1_minion1_squad, stage1_minion2_squad, stage1_minion1_turret_squad, stage1_minion2_turret_squad], [])
    sleep_until(squads_dead([stage1_minion1_squad, stage1_minion2_squad, stage1_minion1_turret_squad, stage1_minion2_turret_squad], []))
    place_squads([deadking_squad], [])
    place_squads([stage1_anchor1_squad], [])
    sleep_until(squads_dead([stage1_anchor1_squad], []))
    opening_done = true

def opening_cleared():
    return opening_done

def begin_closing():
    sc_closing.wake()

# The later stages in the six steps that run shows them change; the placement and the wait between steps are ours, the order is capture.
script sc_closing():
    place_squads([stage2_minion1_squad, stage2_anchor1_squad], [])
    sleep_until(squads_dead([stage2_minion1_squad, stage2_anchor1_squad], []))
    place_squads([stage3_minion1_squad, stage3_minion2_squad], [])
    sleep_until(squads_dead([stage3_minion1_squad, stage3_minion2_squad], []))
    place_squads([stage3_anchor1_squad], [])
    sleep_until(squads_dead([stage3_anchor1_squad], []))
    place_squads([stage4_minion1_node5_squad], [])
    sleep_until(squads_dead([stage4_minion1_node5_squad], []))
    place_squads([stage4_minion1_node3_squad], [])
    sleep_until(squads_dead([stage4_minion1_node3_squad], []))
    place_squads([stage4_minion1_node2_squad], [])
    sleep_until(squads_dead([stage4_minion1_node2_squad], []))
    sleep_until(squads_dead([deadking_squad], []))
    closing_done = true

def closing_cleared():
    return closing_done

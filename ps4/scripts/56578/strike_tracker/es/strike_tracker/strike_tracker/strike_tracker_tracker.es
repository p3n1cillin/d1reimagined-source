# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_tracker\strike_tracker\strike_tracker_tracker.es
#
# The Tracker: the encounter of boss_tracker_phase, in the bundle strike_tracker_tracker (slice
# set 200). The two initial harpies, the pickup guards and adds, three snipers, the pickup,
# third-stage and delivery adds, the ultra harpy (squad sq_boss, member __ultra_harpy), the six
# relay carries (pf_carry_90_270 and its five siblings) and the reveal volume. Authored from the
# row names; the order is ours. Not written: the pickup, delivery and Vex clouds, the walls and
# centre avoidance object, the doors and the beam (devices), the boss's invulnerability hop-on,
# the kill volumes (a trigger group of twenty-nine and their volumes), the firing areas and squad
# groups (the rows list no children), the machine and the sniper influencer.

@activity_bundle("strike_tracker_tracker")
bool pickup_done = false
bool deliver_done = false
bool boss_done = false
trigger_volume tv_reveal_boss
player_trigger pt_reveal_boss bind(tv_reveal_boss)
squad_member sq_boss__ultra_harpy
static_array<squad, 2> sq_initial_harpies
squad sq_initial_pickup_adds
squad sq_sniper0
squad sq_sniper1
squad sq_sniper2
static_array<squad, 12> sq_pickup_adds
static_array<squad, 12> sq_deliver_adds
static_array<squad, 5> sq_third_stage_adds
squad sq_boss
strike_tracker_carry pf_carry_90_270
strike_tracker_carry pf_carry_90_180
strike_tracker_carry pf_carry_180_90
strike_tracker_carry pf_carry_180_270
strike_tracker_carry pf_carry_270_90
strike_tracker_carry pf_carry_270_180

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

def revealed():
    return pt_reveal_boss.is_triggered()

def begin_pickup():
    sc_pickup.wake()

script sc_pickup():
    fight([sq_initial_pickup_adds, sq_sniper0, sq_sniper1, sq_sniper2], [sq_initial_harpies])
    fight([], [sq_pickup_adds])
    pickup_done = true

def pickup_cleared():
    return pickup_done

def arm_relays():
    for c in [pf_carry_90_270, pf_carry_90_180, pf_carry_180_90, pf_carry_180_270, pf_carry_270_90, pf_carry_270_180]:
        c.arm()

def relays_used():
    for c in [pf_carry_90_270, pf_carry_90_180, pf_carry_180_90, pf_carry_180_270, pf_carry_270_90, pf_carry_270_180]:
        if not c.used():
            return false
    return true

def begin_deliver():
    sc_deliver.wake()

script sc_deliver():
    fight([], [sq_deliver_adds])
    fight([], [sq_third_stage_adds])
    deliver_done = true

def deliver_cleared():
    return deliver_done

def begin_boss():
    sc_boss.wake()

script sc_boss():
    place_squads([sq_boss], [])
    wait_fall(sq_boss__ultra_harpy)
    boss_done = true

def boss_cleared():
    return boss_done

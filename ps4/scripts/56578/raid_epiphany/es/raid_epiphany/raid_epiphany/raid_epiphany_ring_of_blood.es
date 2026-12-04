# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\raid_epiphany\raid_epiphany\raid_epiphany_ring_of_blood.es
#
# Hall of Souls: the encounter of ring_of_blood_phase, in bundle 1450980080
# (fnv1("raid_epiphany_ring_of_blood")). Six statue locks, ambient Hive,
# defenders per round, then the portal defenders; the portal and the chest
# follow. The Taken blights, the fire floor and the key relics are not
# written (README, open items). Authored from the bundle's row names and the
# community's description of the D1 raid; the pairing of squads with rounds is
# ours, not data.

@activity_bundle(0x567C32F0)
objective obj_ring_of_blood_lock_phase
static_array<squad, 1> sq_ambient_hallway_fodder
static_array<squad, 1> sq_ambient_circle_fodder
static_array<squad, 2> sq_statue_defenders
static_array<squad, 2> sq_statue_fodder
static_array<squad, 2> sq_statue_stair_guards
static_array<squad, 2> sq_constant_interference
static_array<squad, 4> sq_bridge_interference
static_array<squad, 4> sq_leap_of_faith_interference
static_array<squad, 4> sq_hallway_anchors
squad sq_statue_anchors
squad sq_statue_turret
squad sq_statue_summon
squad sq_portal_defenders_1
squad sq_portal_defenders_2
squad sq_portal_defenders_anchors
static_array<raid_epiphany_statue_lock, 6> epiphany_statue_lock
object no_enc_start
object o_hallway_door_end
object o_circle_door_end
object o_statue_barrier
static_array<object, 2> o_hallway_start_barriers
static_array<object, 2> o_hallway_end_barriers
object teleporter_source
object teleporter_source_extension
static_array<object, 6> teleporter_destination
raid_epiphany_chest chest_reward
bool portal_cleared = false

@startup()
script ss_ring_of_blood():
    for sq in [sq_statue_anchors, sq_statue_turret, sq_statue_summon, sq_portal_defenders_1, sq_portal_defenders_2, sq_portal_defenders_anchors]:
        sq.set_objective(obj_ring_of_blood_lock_phase)

def begin():
    sc_hall.wake()

script sc_hall():
    for barrier in o_hallway_start_barriers:
        barrier.create()
    o_statue_barrier.create()
    sq_ambient_hallway_fodder[0].place()
    sq_ambient_circle_fodder[0].place()
    sq_statue_anchors.place()
    sq_statue_turret.place()
    for sq in sq_constant_interference:
        sq.place()
    # The statues take their relics in pairs (three rounds of two, six statues
    # in all: community (Destinypedia), unverified). Which lock is which
    # statue, and which squad answers which round, is our arrangement.
    for lock in epiphany_statue_lock:
        lock.arm()
    for round in range(0, 3):
        sleep_until(epiphany_statue_lock[round * 2].is_open() and epiphany_statue_lock[round * 2 + 1].is_open())
        if round == 0:
            for sq in sq_statue_defenders:
                sq.place()
        elif round == 1:
            for sq in sq_statue_fodder:
                sq.place()
            for sq in sq_statue_stair_guards:
                sq.place()
        else:
            sq_statue_summon.place()
    # All six statues hum: the portal opens in the Court of Oryx and the
    # enemies come through (community (Destinypedia), unverified).
    teleporter_source.create()
    teleporter_source_extension.create()
    for dest in teleporter_destination:
        dest.create()
    sq_portal_defenders_1.place()
    sq_portal_defenders_2.place()
    sq_portal_defenders_anchors.place()
    sleep_until(sq_portal_defenders_1.alive_count() == 0 and sq_portal_defenders_2.alive_count() == 0 and sq_portal_defenders_anchors.alive_count() == 0)
    for barrier in o_hallway_end_barriers:
        barrier.delete_object()
    o_hallway_door_end.create()
    o_circle_door_end.create()
    portal_cleared = true

def cleared():
    return portal_cleared

def reveal_chest():
    chest_reward.reveal()

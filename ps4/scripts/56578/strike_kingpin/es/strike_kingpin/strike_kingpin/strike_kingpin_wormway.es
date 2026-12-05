# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_kingpin\strike_kingpin\strike_kingpin_wormway.es
#
# The wormway: the encounter of scan_wormway and locked_wormway, in the bundle
# strike_kingpin_wormway (group id 0xa773c623, slice set 112, region wormway). The thrall waves
# (the six thralls, the eight floor thralls and eight ceiling thralls), the exploders and the
# door ogre, the six upper anchors and the four shriekers, the Cabal drop, phalanx and gladiator
# squads with the upper, floor and psion squads, the goliath tank and the two harvesters, and
# the knight boss at the boss volume (pt_boss_intro). The objectives of the bundle are
# obj_wormway, obj_cabal and obj_taken, which are the phases' first three rounds here; which
# squad answers which objective, and putting the boss in the locked_wormway phase, are ours. Not
# written: the cheese guards (sq_harvester_cheese, sq_cabal_cheese, sq_cheese_gladiator, which
# read as protection against skipping the fight), the eight Taken polyp squads and the blight
# prefabs, the floor and ceiling thrall spawn machines, the cabal turret and doodad prefabs, the
# locks and keys, the monitors and the kill volume.

@activity_bundle("strike_kingpin_wormway")
bool floor_done = false
bool scan_done = false
bool cabal_done = false
bool goliath_done = false
bool boss_done = false
static_array<squad, 6> sq_thrall
static_array<squad, 8> sq_floor_thrall
static_array<squad, 8> sq_ceiling_thrall
static_array<squad, 2> sq_exploders
squad sq_door_ogre
static_array<squad, 6> sq_upper_anchor
squad sq_shrieker0
squad sq_shrieker1
squad sq_shrieker2
squad sq_shrieker3
squad sq_goliath
squad_member sq_goliath__tank
squad sq_harvester
squad sq_harvester_tank
squad sq_cabal_init_drop
squad sq_cabal_phalanx_drop
squad sq_cabal_phalanx
squad sq_cabal_gladiators
static_array<squad, 4> sq_cabal_upper
static_array<squad, 2> sq_cabal_floor
static_array<squad, 2> sq_cabal_psions
squad sq_boss
squad_member sq_boss__knight
trigger_volume tv_boss_intro
player_trigger pt_boss_intro bind(tv_boss_intro)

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

# A boss killed before it is seen standing must not hang the phase: wait
# briefly for it to stand, then for it to fall.
def wait_fall(boss):
    sleep_until_timeout(boss.is_alive(), 30)  # open value: ours
    sleep_until(not boss.is_alive())

def begin_floor():
    sc_floor.wake()

script sc_floor():
    fight([sq_thrall[0], sq_thrall[1], sq_thrall[2], sq_thrall[3], sq_thrall[4], sq_thrall[5]])
    fight([sq_floor_thrall[0], sq_floor_thrall[1], sq_floor_thrall[2], sq_floor_thrall[3], sq_floor_thrall[4], sq_floor_thrall[5], sq_floor_thrall[6], sq_floor_thrall[7]])
    fight([sq_ceiling_thrall[0], sq_ceiling_thrall[1], sq_ceiling_thrall[2], sq_ceiling_thrall[3], sq_ceiling_thrall[4], sq_ceiling_thrall[5], sq_ceiling_thrall[6], sq_ceiling_thrall[7]])
    floor_done = true

def floor_cleared():
    return floor_done

def begin_scan():
    sc_scan.wake()

script sc_scan():
    fight([sq_exploders[0], sq_exploders[1], sq_door_ogre])
    fight([sq_upper_anchor[0], sq_upper_anchor[1], sq_upper_anchor[2], sq_upper_anchor[3], sq_upper_anchor[4], sq_upper_anchor[5]])
    fight([sq_shrieker0, sq_shrieker1, sq_shrieker2, sq_shrieker3])
    scan_done = true

def scan_cleared():
    return scan_done

def begin_cabal():
    sc_cabal.wake()

script sc_cabal():
    fight([sq_cabal_init_drop, sq_cabal_phalanx_drop])
    fight([sq_cabal_phalanx, sq_cabal_gladiators])
    fight([sq_cabal_upper[0], sq_cabal_upper[1], sq_cabal_upper[2], sq_cabal_upper[3], sq_cabal_floor[0], sq_cabal_floor[1], sq_cabal_psions[0], sq_cabal_psions[1]])
    cabal_done = true

def cabal_cleared():
    return cabal_done

def begin_goliath():
    sc_goliath.wake()

script sc_goliath():
    place_group([sq_goliath])
    place_group([sq_harvester, sq_harvester_tank])
    wait_fall(sq_goliath__tank)
    sleep_until(group_dead([sq_harvester, sq_harvester_tank]))
    goliath_done = true

def goliath_dead():
    return goliath_done

def begin_boss():
    sc_boss.wake()

script sc_boss():
    sleep_until(pt_boss_intro.is_triggered())
    place_group([sq_boss])
    wait_fall(sq_boss__knight)
    boss_done = true

def boss_dead():
    return boss_done

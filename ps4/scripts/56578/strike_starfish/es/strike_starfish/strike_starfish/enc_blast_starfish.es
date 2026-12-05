# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_starfish\strike_starfish\enc_blast_starfish.es
#
# The blast furnace: the encounter of phase04, in the bundle enc_blast_starfish (slice set 0). The
# ground Fallen (left, right, middle, rear and door squads), two shank squads, the anti-cheese
# squad, the tank (squad sq_tank, member __tank) with its dropship and the turret dropship. Every
# squad also exists as an _althive variant (with three ogres, sq_ogre01 to 03): which a run gets
# is not in the rows, and the variants are not written. Authored from the row names; the order is
# ours. Not written: the eighty Hive objects, the bone traps, the tendril clouds, the turret
# prefabs (interact turret and seraph turret), the cheese-test monitor and volumes, the ammo
# drops, the AI objectives and the squad groups (the rows list no children).

@activity_bundle("enc_blast_starfish")
bool blast_done = false
squad_member sq_tank__tank
squad sq_fallen_left01
squad sq_fallen_left02
squad sq_fallen_right01
squad sq_fallen_right02
squad sq_fallen_mid01
squad sq_fallen_mid02
squad sq_fallen_mid03
squad sq_fallen_mid04
squad sq_fallen_mid05
squad sq_fallen_rear01
squad sq_fallen_door01
squad sq_fallen_shanks01
squad sq_fallen_shanks02
squad sq_fallen_anticheese01
squad sq_dropship_turret
squad sq_dropship_tank
squad sq_tank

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

def begin_blast():
    sc_blast.wake()

script sc_blast():
    fight([sq_fallen_left01, sq_fallen_left02, sq_fallen_right01, sq_fallen_right02, sq_fallen_mid01, sq_fallen_mid02, sq_fallen_mid03, sq_fallen_mid04, sq_fallen_mid05, sq_fallen_rear01, sq_fallen_door01], [])
    fight([sq_fallen_shanks01, sq_fallen_shanks02, sq_fallen_anticheese01, sq_dropship_turret], [])
    place_squads([sq_dropship_tank, sq_tank], [])
    wait_fall(sq_tank__tank)
    sleep_until(squads_dead([sq_dropship_tank, sq_tank], []))
    blast_done = true

def blast_cleared():
    return blast_done

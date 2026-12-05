# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_starfish\strike_starfish\enc_refinery_starfish.es
#
# The refinery: the encounter of phase01 and phase02, in the bundle enc_refinery_starfish (slice
# set 104). The playfight (two Fallen and two Hive squads), the trash (four squads at the first
# volume and three at the second) and the objective's rounds (fifteen Fallen squads in three
# rounds with a captain major, four Hive squads and five suppressor squads). Every squad also
# exists as an _althive variant (the same fight with the Hive standing in): which a run gets is
# not in the rows, and the variants are not written. Authored from the row names; the order, and
# which squads belong to which phase, are ours (the number in a name is the round). Not written:
# the laser webs, the ghost scan cage, the Hive objects and bone traps, the tendril clouds, the
# six seraph turrets, the doors (devices), the ammo drops, the AI objectives and the squad groups
# (the rows list no children).

@activity_bundle("enc_refinery_starfish")
bool trash_done = false
bool playfight_done = false
bool objective_done = false
squad_member sq_objective_fallen03c__captain_major
squad sq_trash01_hive01
squad sq_trash01_hive02
squad sq_trash01_hive03
squad sq_trash01_fallen01
squad sq_trash02_fallen01
squad sq_trash02_fallen02
squad sq_trash02_fallen03
squad sq_playfight_fallen01
squad sq_playfight_fallen02
squad sq_playfight_hive01
squad sq_playfight_hive02
squad sq_objective_fallen01a
squad sq_objective_fallen01b
squad sq_objective_fallen01c
squad sq_objective_fallen01d
squad sq_objective_fallen01e
squad sq_objective_fallen02a
squad sq_objective_fallen02b
squad sq_objective_fallen02c
squad sq_objective_fallen02d
squad sq_objective_fallen02e
squad sq_objective_fallen03a
squad sq_objective_fallen03b
squad sq_objective_fallen03c
squad sq_objective_hive01
squad sq_objective_hive02
squad sq_objective_hive03
squad sq_objective_hive04
squad sq_objective_suppressors01
squad sq_objective_suppressors02
squad sq_objective_suppressors03
squad sq_objective_suppressors04
squad sq_objective_suppressors05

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

def begin_trash():
    sc_trash.wake()

script sc_trash():
    fight([sq_trash01_hive01, sq_trash01_hive02, sq_trash01_hive03, sq_trash01_fallen01], [])
    fight([sq_trash02_fallen01, sq_trash02_fallen02, sq_trash02_fallen03], [])
    trash_done = true

def trash_cleared():
    return trash_done

def begin_playfight():
    sc_playfight.wake()

script sc_playfight():
    fight([sq_playfight_fallen01, sq_playfight_fallen02, sq_playfight_hive01, sq_playfight_hive02], [])
    playfight_done = true

def playfight_cleared():
    return playfight_done

def begin_objective():
    sc_objective.wake()

# Three Fallen rounds (the captain major is in the last); then the Hive and the suppressors.
script sc_objective():
    fight([sq_objective_fallen01a, sq_objective_fallen01b, sq_objective_fallen01c, sq_objective_fallen01d, sq_objective_fallen01e], [])
    fight([sq_objective_fallen02a, sq_objective_fallen02b, sq_objective_fallen02c, sq_objective_fallen02d, sq_objective_fallen02e], [])
    place_squads([sq_objective_fallen03a, sq_objective_fallen03b, sq_objective_fallen03c], [])
    wait_fall(sq_objective_fallen03c__captain_major)
    sleep_until(squads_dead([sq_objective_fallen03a, sq_objective_fallen03b, sq_objective_fallen03c], []))
    fight([sq_objective_hive01, sq_objective_hive02, sq_objective_hive03, sq_objective_hive04, sq_objective_suppressors01, sq_objective_suppressors02, sq_objective_suppressors03, sq_objective_suppressors04, sq_objective_suppressors05], [])
    objective_done = true

def objective_cleared():
    return objective_done

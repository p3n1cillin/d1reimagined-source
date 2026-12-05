# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_cosmo_m6_rasputin\act_cosmo_m6_rasputin\enc_rasputin_m6.es
#
# The boss: the bundle enc_rasputin_m6 (slice set 136). Written: the boss, which is the two
# wizards one run of the live capture serves (sq_omnigul, member __wizard, and sq_omnigul_watch).
# Not written: the minion waves (sq_minions_*, sq_ogre_minions_*), the enforcers
# (sq_rasputin_enforcer01 and 02), the spawn objects, the invulnerability hop-on and filter
# (ho_invulnerable, of_omnigul_invulnerable), the laugh and announce sequences and the vestige
# prefab: one run of the live capture does not serve them, and when the boss is hurt or the
# minions come is not in the rows.

@activity_bundle("enc_rasputin_m6")
bool boss_done = false
squad_member sq_omnigul__wizard
squad sq_omnigul
squad sq_omnigul_watch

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

def begin_boss():
    sc_boss.wake()

script sc_boss():
    fight([sq_omnigul, sq_omnigul_watch], [])
    boss_done = true

def boss_cleared():
    return boss_done
